// SaO2AnalysisCanvas.js
// WebView + Canvas 產圖（不含標題、無圖例）→ App 用 <Image/> 顯示；背景上傳只 console
// 趨勢圖：當日實際（/manual/full_spo2_data?date=today）+ 從「現在時間」往後接的預測（/predict/next/spo2）
// 保底：資料太少也會畫出線（使用 latest/pred），並在終端提醒
// 樣式與版面：採用白底圖卡（卡內有標題），截圖不含標題；圖寬度與上方卡片一致

import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, ActivityIndicator, Dimensions, Alert, Image } from "react-native";
import { WebView } from "react-native-webview";
import config from "./config.json";

const apiUrl = `${config.api_url}:${config.port}`;
const screenWidth = Dimensions.get("window").width;

// 與 HeartRateAnalysis 一致的卡片寬度做法
const CARD_W = Math.round(screenWidth * 0.92);
const CANVAS_W = CARD_W - 16; // 白底圖卡左右 padding 8 + 8
const BAR_H = 200;
const LINE_H = 160;

// x 軸刻度
const TICKS = ["00", "06", "12", "18", "24"];

/* =========================
   可重用：WebView Canvas 截圖（不畫標題，無圖例）
   ========================= */
function HtmlChartShot({
  width,
  height,
  filename,
  payload,
  minBytes = 1000,
  retries = 3,
  onImage,
  includeTitle = false, // 依需求：截圖時不包含外部標題
}) {
  const [attempt, setAttempt] = useState(1);

  const html = `
<!doctype html>
<html>
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
<style>
  html,body { margin:0; padding:0; background:#fff; }
  #c { display:block; }
</style>
</head>
<body>
<canvas id="c" width="${width}" height="${height}"></canvas>
<script>
(function(){
  const payload = ${JSON.stringify(payload)};
  const W=${width}, H=${height};
  const includeTitle=${includeTitle ? "true" : "false"};
  const P={t: includeTitle?36:16, r: 20, b: 40, l: 46};
  const ctx=document.getElementById('c').getContext('2d');

  function clear(){ ctx.fillStyle='#fff'; ctx.fillRect(0,0,W,H); }
  function title(txt){
    if(!includeTitle||!txt) return;
    ctx.fillStyle='#000'; ctx.font='bold 16px system-ui,-apple-system,Segoe UI,Roboto';
    ctx.textAlign='center'; ctx.fillText(txt, W/2, 22);
  }
  function yRange(series, yMinOpt, yMaxOpt){
    if (typeof yMinOpt==='number' && typeof yMaxOpt==='number') return [yMinOpt,yMaxOpt];
    let mn=Infinity, mx=-Infinity;
    (series||[]).forEach(s => (s.data||[]).forEach(v => {
      if(typeof v==='number' && isFinite(v)){ if(v<mn) mn=v; if(v>mx) mx=v; }
    }));
    if(!isFinite(mn)){ mn=0; mx=1; }
    if(mn===mx){ mn-=1; mx+=1; }
    return [Math.floor(mn), Math.ceil(mx)];
  }
  function axes(xLabels, yMin, yMax){
    const x0=P.l, y0=H-P.b, x1=W-P.r, y1=P.t+6;
    ctx.strokeStyle='#999'; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y0); ctx.moveTo(x0,y0); ctx.lineTo(x0,y1); ctx.stroke();

    ctx.fillStyle='#333'; ctx.font='11px system-ui,-apple-system,Segoe UI,Roboto';
    ctx.textAlign='center';
    const n=Math.max(1, xLabels.length);
    const step=(x1-x0)/n;
    for(let i=0;i<n;i++){
      const xc=x0 + step*(i+0.5);
      ctx.fillText(xLabels[i]||'', xc, y0+16);
      ctx.strokeStyle='#eee'; ctx.beginPath(); ctx.moveTo(xc,y0); ctx.lineTo(xc,y1); ctx.stroke();
    }

    ctx.textAlign='right';
    const yt=5;
    for(let i=0;i<=yt;i++){
      const t=i/yt, yVal=yMin+(yMax-yMin)*(1-t), y=y1+(y0-y1)*t;
      ctx.fillText(Math.round(yVal), x0-6, y+3);
      ctx.strokeStyle='#f2f2f2'; ctx.beginPath(); ctx.moveTo(x0,y); ctx.lineTo(x1,y); ctx.stroke();
    }
    return {x0,y0,x1,y1,step};
  }
  function plot(payload){
    clear(); title(payload.title);
    const { series=[], xLabels=[], type='line' } = payload;
    const [yMin,yMax] = yRange(series, payload.yMin, payload.yMax);
    const A=axes(xLabels, yMin, yMax);

    // SaO2 使用藍系
    const colors=['#4682B4','#1E90FF','#5F9EA0','#87CEFA','#7FB3D5','#2E86C1'];
    const xN=Math.max(1, xLabels.length || (series[0]?.data?.length || 0));
    const xPos=(i)=> A.x0 + A.step*(i+0.5);
    const yPos=(v)=> { const t=(v-yMin)/(yMax-yMin); return A.y1 + (A.y0-A.y1)*(1-t); };

    ctx.save(); ctx.beginPath(); ctx.rect(A.x0, A.y1, A.x1-A.x0, A.y0-A.y1); ctx.clip();

    if(type==='bar'){
      const g=Math.max(1, series.length);
      const barW=Math.min(18, Math.max(6, (A.step*0.66)/g));
      for(let s=0;s<series.length;s++){
        const color=(series[s] && series[s].color) || colors[s%colors.length];
        ctx.fillStyle=color;
        for(let i=0;i<xN;i++){
          const v=series[s].data[i]; if(typeof v!=='number' || !isFinite(v)) continue;
          const xc=xPos(i) + (s-(g-1)/2)*(barW+2);
          const y=yPos(v);
          ctx.fillRect(xc-barW/2, y, barW, A.y0-y);
        }
      }
    }else{
      // 線圖：支援每條線 color / dash / width
      for(let s=0;s<series.length;s++){
        const conf  = series[s] || {};
        const color = conf.color || colors[s % colors.length];
        const dash  = Array.isArray(conf.dash) ? conf.dash : []; // 例：[8,4]
        const width = Number.isFinite(conf.width) ? conf.width : 2;

        ctx.strokeStyle = color;
        ctx.lineWidth   = width;
        ctx.setLineDash(dash);
        ctx.beginPath();

        let first=true;
        for(let i=0;i<xN;i++){
          const v=conf.data?.[i];
          if(typeof v!=='number' || !isFinite(v)){ first=true; continue; }
          const x=xPos(i), y=yPos(v);
          if(first){ ctx.moveTo(x,y); first=false; } else { ctx.lineTo(x,y); }
        }
        ctx.stroke();
        ctx.setLineDash([]); // 重置，避免影響下一條線
      }
    }
    ctx.restore();
  }

  function emit(){
    try{
      const png=document.getElementById('c').toDataURL('image/png');
      const b64=(png.split(',')[1]||'');
      window.ReactNativeWebView.postMessage(JSON.stringify({ok:true,b64}));
    }catch(e){
      window.ReactNativeWebView.postMessage(JSON.stringify({ok:false,error:String(e)}));
    }
  }
  function go(){ try{ plot(payload); }catch(e){} setTimeout(emit, 220); }
  requestAnimationFrame(go);
})();
</script>
</body>
</html>
  `;

  const handleMessage = async (e) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data);
      if (!msg.ok) throw new Error(msg.error || "webview error");
      if (!msg.b64 || msg.b64.length < minBytes) throw new Error("內容過短");

      onImage?.(msg.b64);

      try {
        const res = await fetch(`${apiUrl}/upload-image/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename, image: msg.b64 }),
        });
        if (!res.ok) {
          const t = await res.text().catch(() => "");
          throw new Error(`HTTP ${res.status} ${t}`);
        }
        console.log(`[UPLOAD OK] ${filename}`);
      } catch (upErr) {
        console.warn(`[UPLOAD FAIL] ${filename}:`, upErr?.message || upErr);
      }
    } catch (err) {
      if (attempt < retries) setTimeout(() => setAttempt((n) => n + 1), 300);
      else console.warn(`${filename} 截圖失敗：`, err?.message || err);
    }
  };

  // 隱形渲染（離畫面外，不影響版面）
  return (
    <WebView
      key={`${filename}-${attempt}`}
      originWhitelist={["*"]}
      source={{ html }}
      onMessage={handleMessage}
      style={{ width: 1, height: 1, position: "absolute", left: -9999, opacity: 0 }}
    />
  );
}

/* =========================
   頁面
   ========================= */
export default function SaO2AnalysisCanvas() {
  const [loading, setLoading] = useState(true);
  const [advice, setAdvice] = useState("載入中...");

  // 當日 5 桶平均（00,06,12,18,24）
  const [todayBuckets, setTodayBuckets] = useState([null, null, null, null, null]);
  // 單點預測（夾在 80~100）
  const [pred, setPred] = useState(null);

  // base64 圖片
  const [b64Compare, setB64Compare] = useState(null);
  const [b64Trend, setB64Trend] = useState(null);

  // 防重複提醒
  const warnedCompareRef = useRef(false);
  const warnedTrendRef = useRef(false);

  // ① 載入建議、今日實際、預測
  useEffect(() => {
    (async () => {
      try {
        // 建議
        const adviceRes = await fetch(`${apiUrl}/predict/ai/advice?mode=spo2_score`);
        const adviceJson = await adviceRes.json().catch(() => ({}));
        setAdvice(adviceJson?.advice || "目前無法取得建議內容。");

        // 今日實際 SpO2
        const todayRes = await fetch(`${apiUrl}/manual/full_spo2_data?date=today`);
        const today = await todayRes.json().catch(() => []);

        const buckets = [[], [], [], []]; // 00-06, 06-12, 12-18, 18-24
        for (const row of today) {
          const ts = row?.timestamp;
          const v = Number(row?.spo2);
          if (!ts || !Number.isFinite(v)) continue;
          const hour = parseInt(ts.slice(11, 13), 10);
          if (hour >= 0 && hour < 6) buckets[0].push(v);
          else if (hour >= 6 && hour < 12) buckets[1].push(v);
          else if (hour >= 12 && hour < 18) buckets[2].push(v);
          else if (hour >= 18 && hour < 24) buckets[3].push(v);
        }
        const avg = (arr) => {
          const xs = arr.filter((z) => Number.isFinite(z));
          if (!xs.length) return null;
          return xs.reduce((a, b) => a + b, 0) / xs.length;
        };
        const b0 = avg(buckets[0]);
        const b1 = avg(buckets[1]);
        const b2 = avg(buckets[2]);
        const b3 = avg(buckets[3]);
        const fallback24 = [b3, b2, b1, b0].find((z) => z != null) ?? null;
        setTodayBuckets([b0, b1, b2, b3, fallback24]);

        // 資料量提醒
        const actualCount = [b0, b1, b2, b3].filter((z) => typeof z === "number").length;
        if (actualCount === 0) {
          console.warn("[SpO2] 今日實際資料為 0，將以最新值/預測作保底接線");
        } else if (actualCount <= 2) {
          console.warn(`[SpO2] 今日實際資料過少（${actualCount} 段），趨勢可能較不平滑`);
        }

        // 預測 SpO2
        const predictionRes = await fetch(`${apiUrl}/predict/next/spo2`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const predJson = await predictionRes.json().catch(() => ({}));
        const raw = predJson?.next_spo2 ?? predJson?.predicted_spo2;
        const p = raw !== "N/A" && raw !== undefined ? Number(raw) : null;
        setPred(Number.isFinite(p) ? Math.min(100, Math.max(80, p)) : null);
        if (!Number.isFinite(p)) console.warn("[SpO2] 預測 API 無有效數值（next_spo2/predicted_spo2）");

        // 若當日完全沒資料，用最新值保底
        if (actualCount === 0) {
          try {
            const latestRes = await fetch(`${apiUrl}/sensor-data/spo2/latest`);
            const latestTxt = await latestRes.text();
            const latest = Number(latestTxt);
            if (Number.isFinite(latest)) {
              const stub24 = fallback24 ?? latest;
              setTodayBuckets([null, null, null, latest, stub24]);
              console.log("[SpO2] 已以最新值補為起點：", latest);
            } else {
              console.warn("[SpO2] /sensor-data/spo2/latest 也無有效數值");
            }
          } catch (e) {
            console.warn("[SpO2] 取得最新 SpO2 作保底失敗：", e?.message || e);
          }
        }
      } catch (e) {
        console.warn("載入血氧資料失敗：", e?.message || e);
        Alert.alert("錯誤", "無法取得血氧資料");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // ② Watchdog：給終端提醒
  useEffect(() => {
    if (loading) return;
    const t = setTimeout(() => {
      if (!b64Compare && !warnedCompareRef.current) {
        console.warn("[SpO2] Compare 圖片仍為 null（可能 WebView 尚未成功繪製或截圖長度不足）");
        warnedCompareRef.current = true;
      }
      if (!b64Trend && !warnedTrendRef.current) {
        console.warn("[SpO2] Trend 圖片仍為 null（可能資料不足或 WebView 未回傳 base64）");
        warnedTrendRef.current = true;
      }
    }, 2500);
    return () => clearTimeout(t);
  }, [loading, b64Compare, b64Trend]);

  // ====== 載入中畫面 ======
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#4682B4" />
        <Text style={{ marginTop: 12 }}>載入中，請稍候...</Text>
      </View>
    );
  }

  // === 畫趨勢：從「現在時間」所在桶往後接水平預測線 ===
  const now = new Date();

  const nowBucketIdx = Math.min(4, Math.floor(now.getHours() / 6)); // 0..4

  // 實際線：只保留到 nowBucketIdx，其後設為 null
  const actualLine = todayBuckets.map((v, i) => (i <= nowBucketIdx ? v : null));

  // 最後一個實際點
  const lastActualIdx = [...actualLine]
    .map((v, i) => ({ v, i }))
    .filter((o) => o.i <= nowBucketIdx && typeof o.v === "number" && Number.isFinite(o.v))
    .map((o) => o.i)
    .pop();

  // 起點（無實際用 pred，再不行用回退）
  let startY = null;
  if (typeof lastActualIdx === "number") startY = actualLine[lastActualIdx];
  else if (pred != null) startY = pred;
  else startY = actualLine[3] ?? actualLine[2] ?? actualLine[1] ?? actualLine[0] ?? null;

  // 預測線：水平線（不結尾歸 0）
  let forecastLine = [null, null, null, null, null];
  if (startY != null) {
    const forecastValue = pred != null ? pred : startY;
    forecastLine[nowBucketIdx] = startY;
    for (let j = nowBucketIdx + 1; j < 5; j++) forecastLine[j] = forecastValue;
  } else {
    console.warn("[SpO2] 無可用的起點（實際/預測皆無），預測線缺席");
  }

  const hasAnyActual = todayBuckets.some((v) => typeof v === "number");
  const hasAnyForecast = forecastLine.some((v) => typeof v === "number");
  if (!hasAnyActual) console.warn("[SpO2] 趨勢圖：今日實際線沒有任何點");
  if (!hasAnyForecast) console.warn("[SpO2] 趨勢圖：未來預測線沒有任何點");

  // 對比圖（固定示例；顏色藍系，與心率紅系區隔）
  const barSeries = [
    { label: "你", data: [96, 97, 94, 95, 96] },
    { label: "同年齡平均", data: [98, 97, 98, 97, 98] },
  ];

  // 趨勢圖資料（實際＝藍色實線；預測＝綠色虛線）
  // 趨勢圖資料（實際＝藍色實線；預測＝綠色虛線）
const lineSeries = [
  { label: "實際", data: actualLine, color: "#1E90FF", width: 3, dash: [] },
  ...(hasAnyForecast
    ? [{ label: "預測", data: forecastLine, color: "#45a0fcff", width: 2, dash: [8, 4] }]
    : []
  ),
];


  return (
    <View style={styles.container}>
      {/* 白底卡片（文字，不進截圖） */}
      <View style={styles.headerCard}>
        <Text style={styles.title}>血氧分析報告</Text>
        <Text style={styles.desc}>{advice}</Text>
      </View>

      {/* ===== 白底圖卡：同年紀對比（標題在白底內，截圖不含標題） ===== */}
      <View style={styles.figureCard}>
        <Text style={styles.figureTitle}>同年紀對比圖</Text>
        <HtmlChartShot
          width={CANVAS_W}
          height={BAR_H}
          filename="SpO2_Compare.png"
          payload={{
            title: "",
            type: "bar",
            xLabels: TICKS,
            series: barSeries,
            yMin: 80,
            yMax: 100,
          }}
          includeTitle={false}
          onImage={setB64Compare}
        />
        {b64Compare ? (
          <Image
            style={[styles.figureImage, { height: BAR_H }]}
            resizeMode="contain"
            source={{ uri: `data:image/png;base64,${b64Compare}` }}
          />
        ) : (
          <Text style={styles.sub}>⏳ 圖片生成中...</Text>
        )}
      </View>

      {/* ===== 白底圖卡：血氧趨勢（今日實際 + 從現在起的水平預測） ===== */}
      <View style={styles.figureCard}>
        <Text style={styles.figureTitle}>血氧趨勢圖</Text>
        <HtmlChartShot
          width={CANVAS_W}
          height={LINE_H}
          filename="SpO2_Trend.png"
          payload={{
            title: "",
            type: "line",
            xLabels: TICKS,
            series: lineSeries,
            yMin: 80,
            yMax: 100,
          }}
          includeTitle={false}
          onImage={setB64Trend}
        />
        {b64Trend ? (
          <Image
            style={[styles.figureImage, { height: LINE_H }]}
            resizeMode="contain"
            source={{ uri: `data:image/png;base64,${b64Trend}` }}
          />
        ) : (
          <Text style={styles.sub}>⏳ 圖片生成中...</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // 維持你原本的薄荷綠背景
  container: { flex: 1, backgroundColor: "#E0F2F1", alignItems: "center", paddingTop: 16, paddingBottom: 24 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#E0F2F1" },

  // 與 HeartRateAnalysis 相同的白底卡片樣式（文字）
  headerCard: {
    width: CARD_W, backgroundColor: "#FFF", borderRadius: 12, padding: 16, marginBottom: 10,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 3, elevation: 4,
  },
  title: { fontSize: 20, fontWeight: "bold", textAlign: "center", marginBottom: 8, color: "#000" },
  desc: { fontSize: 14, color: "#333", lineHeight: 20, textAlign: "justify" },

  // 白底圖卡：標題在白底內（截圖時不包含）
  figureCard: {
    width: CARD_W, backgroundColor: "#FFF", borderRadius: 12,
    paddingTop: 10, paddingHorizontal: 8, paddingBottom: 8,
    marginBottom: 14,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 3, elevation: 4,
  },
  figureTitle: { fontSize: 16, fontWeight: "700", color: "#000", textAlign: "center", marginBottom: 6 },
  figureImage: { width: "100%", borderRadius: 8 },
  sub: { textAlign: "center", fontSize: 12, color: "#666", marginTop: 6 },
});
