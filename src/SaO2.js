// 血氧數據（自動上傳兩張圖，PNG；運動狀態 + 動態預警）
// 依賴：expo-notifications、react-native-webview、expo-speech、expo-haptics、expo-av
import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
  TouchableOpacity,
  AppState,
  Platform,
  Image,
  Vibration,
} from "react-native";
import * as Notifications from "expo-notifications";
import * as Speech from "expo-speech";
import * as Haptics from "expo-haptics";
import { Audio } from "expo-av";
import { WebView } from "react-native-webview";
import config from "./config.json";
import { getAllSensorData } from "./LocalStorage";

const apiUrl = `${config.api_url}:${config.port}`;

// 「靜止」下的基準門檻；實際判斷會套活動強度與模型臨界
const BASE_SPO2_FLOOR = 95;
const WARN_INTERVAL_MS = 60_000; // 每分鐘最多一次

// 使用新版屬性（不再用 shouldShowAlert）
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/* ===== 隱藏 WebView 畫圖 → 回傳 base64（pie/bars） ===== */
function HtmlChartShot({
  width,
  height,
  filename,
  payload,
  minBytes = 1000,
  retries = 3,
  onImage,
  includeTitle = false,
  shouldUpload = true,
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
  const ctx=document.getElementById('c').getContext('2d');

  function clear(){ ctx.fillStyle='#fff'; ctx.fillRect(0,0,W,H); }
  function title(txt){
    if(!includeTitle||!txt) return;
    ctx.fillStyle='#000'; ctx.font='bold 16px system-ui,-apple-system,Segoe UI,Roboto';
    ctx.textAlign='center'; ctx.fillText(txt, W/2, 20);
  }

  function drawPie(series){
    const cx=W/2, cy=H/2, r=Math.min(W,H)/2 - 4;
    const total = series.reduce((s,o)=>s+(+o.value||0),0) || 1;
    let a0 = -Math.PI/2;
    for (let i=0;i<series.length;i++){
      const val = +series[i].value || 0;
      const a1 = a0 + (val/total) * Math.PI*2;
      ctx.beginPath();
      ctx.moveTo(cx,cy);
      ctx.fillStyle = series[i].color || '#888';
      ctx.arc(cx,cy,r,a0,a1,false);
      ctx.closePath();
      ctx.fill();
      a0 = a1;
    }
  }

  function drawBars({series, xMin, xMax, yMin, yMax}){
    const P={t:16, r:16, b:28, l:36};
    const A={x0:P.l, y0:H-P.b, x1:W-P.r, y1:P.t+4};
    ctx.strokeStyle='#999'; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(A.x0,A.y0); ctx.lineTo(A.x1,A.y0); ctx.moveTo(A.x0,A.y0); ctx.lineTo(A.x0,A.y1); ctx.stroke();

    const yticks = payload.yTicks || [90,95,100];
    ctx.fillStyle='#333'; ctx.font='11px system-ui,-apple-system,Segoe UI,Roboto'; ctx.textAlign='right';
    for (let i=0;i<yticks.length;i++){
      const yv = yticks[i];
      const t=(yv - yMin)/Math.max(1e-9, (yMax - yMin));
      const y = A.y0 - (A.y0-A.y1)*t;
      ctx.fillText(yv + '%', A.x0-6, y+3);
      ctx.strokeStyle='#f2f2f2'; ctx.beginPath(); ctx.moveTo(A.x0,y); ctx.lineTo(A.x1,y); ctx.stroke();
    }

    const xticks = payload.xTicks || [0,360,720,1080,1440].map(v=>({ value:v, label: (v===1440?'24:00':String(v/60).padStart(2,'0')+':00') }));
    ctx.textAlign='center';
    const step=(A.x1-A.x0)/xticks.length;
    for(let i=0;i<xticks.length;i++){
      const xc=A.x0 + step*(i+0.5);
      ctx.fillText(xticks[i].label, xc, A.y0+16);
      ctx.strokeStyle='#eee'; ctx.beginPath(); ctx.moveTo(xc,A.y0); ctx.lineTo(xc,A.y1); ctx.stroke();
    }

    const xPos=(x)=> A.x0 + (A.x1-A.x0) * ( (x - xMin) / Math.max(1e-9, (xMax - xMin)) );
    const yPos=(y)=> {
      const t=(y - yMin)/Math.max(1e-9,(yMax - yMin));
      return A.y0 - (A.y0-A.y1)*t;
    };

    ctx.save(); ctx.beginPath(); ctx.rect(A.x0, A.y1, A.x1-A.x0, A.y0-A.y1); ctx.clip();

    const groupCount = series.length;
    const baseBar = series[0]?.barWidth || 3;

    for (let s=0;s<series.length;s++){
      const { data=[], color='#888' } = series[s] || {};
      ctx.fillStyle = color;
      for (let k=0;k<data.length;k++){
        const d=data[k]; const xv=d?.x; const yv=d?.y;
        if (!isFinite(xv) || !isFinite(yv)) continue;
        const x=xPos(xv);
        const y=yPos(yv);
        const y0=yPos(yMin);
        const bw=baseBar;
        const dx = (s - (groupCount-1)/2) * baseBar;
        ctx.fillRect(x + dx - bw/2, y, bw, y0 - y);
      }
    }
    ctx.restore();
  }

  function plot(){
    clear(); title(payload.title);
    const { type='pie' } = payload;
    if (type==='pie'){ drawPie(payload.series||[]); }
    else if (type==='bars'){
      let yMin=Infinity, yMax=-Infinity;
      (payload.series||[]).forEach(s=>{
        (s.data||[]).forEach(p=>{
          if (isFinite(p?.y)) { if (p.y<yMin) yMin=p.y; if (p.y>yMax) yMax=p.y; }
        });
      });
      if (!isFinite(yMin)) { yMin=0; yMax=1; }
      if (yMin===yMax){ yMin-=1; yMax+=1; }
      if (typeof payload.yMin==='number') yMin=payload.yMin;
      if (typeof payload.yMax==='number') yMax=payload.yMax;
      const xMin = (typeof payload.xMin==='number') ? payload.xMin : 0;
      const xMax = (typeof payload.xMax==='number') ? payload.xMax : 1440;
      drawBars({series: payload.series||[], xMin, xMax, yMin, yMax});
    }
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
  function go(){ try{ plot(); }catch(e){} setTimeout(emit, 260); }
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

      if (!shouldUpload) return;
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
      if (attempt < retries) setTimeout(() => setAttempt((n) => n + 1), 320);
      else console.warn(`${filename} 截圖失敗：`, err?.message || err);
    }
  };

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

export default function Report({ navigation }) {
  const [bloodOxygen, setBloodOxygen] = useState(95);
  const [todayData, setTodayData] = useState([]);
  const [yesterdayData, setYesterdayData] = useState([]);
  const [zoomDomain, setZoomDomain] = useState({ x: [0, 1440] });
  const [dataSource, setDataSource] = useState("雲端資料");

  // 活動等級（0=非運動中, 1~3=運動中）
  const [activityLevel, setActivityLevel] = useState(0);

  // 模型臨界（不顯示 UI，只印 console）
  const [spo2Critical, setSpo2Critical] = useState(null);

  // 兩張圖的 base64
  const [pieB64, setPieB64] = useState(null);
  const [trendB64, setTrendB64] = useState(null);

  // 前/背景與節流
  const appStateRef = useRef(AppState.currentState);
  const lastAlertRef = useRef(0);
  const lastNotifRef = useRef(0);

  // ==== Audio / TTS：設定 + 聲音選擇 ====
  const ensureAudio = async () => {
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,     // 靜音鈕也能播
        staysActiveInBackground: false, // Speech 背景不支援
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });
    } catch (e) {
      console.warn("AudioMode error:", e?.message || e);
    }
  };

  const preferredVoiceRef = useRef(null);
  const pickVoice = async () => {
    try {
      const voices = await Speech.getAvailableVoicesAsync();
      const pick = (fn) => voices.find(fn);
      const meijia = pick(v => /zh-TW/i.test(v.language) && /Meijia/i.test(v.identifier));
      const zhTW   = pick(v => /zh-TW/i.test(v.language));
      const zhHK   = pick(v => /zh-HK/i.test(v.language));
      const zhCN   = pick(v => /zh-CN/i.test(v.language));
      const enUS   = pick(v => /en-US/i.test(v.language));
      preferredVoiceRef.current =
        (meijia || zhTW || zhHK || zhCN || enUS || voices[0])?.identifier || null;
    } catch {
      preferredVoiceRef.current = null;
    }
  };

  const speak = async (text) => {
    await ensureAudio();
    try { await Speech.stop(); } catch {}
    const tries = [
      preferredVoiceRef.current ? { voice: preferredVoiceRef.current, rate: 0.98, pitch: 1.0 } : null,
      { language: "zh-TW", rate: 0.98, pitch: 1.0 },
      { language: "en-US", rate: 0.98, pitch: 1.0 },
      {},
    ].filter(Boolean);

    for (const opt of tries) {
      let started = false;
      const ok = await new Promise((resolve) => {
        try {
          Speech.speak(text, {
            ...opt,
            onStart: () => { started = true; },
            onDone: () => resolve(true),
            onStopped: () => resolve(true),
            onError: () => resolve(started),
          });
          setTimeout(() => resolve(started), 600); // iOS: 保險
        } catch {
          resolve(false);
        }
      });
      if (ok) return true;
    }
    return false;
  };

  const speakWithRetry = async (text, delayMs = 350) => {
    const ok = await speak(text);
    if (!ok) setTimeout(() => { speak(text); }, delayMs);
  };

  // 權限與 channel
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Notifications.getPermissionsAsync();
        if (status !== "granted") await Notifications.requestPermissionsAsync();
      } catch {}
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("spo2-alerts", {
          name: "SpO2 Alerts",
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        });
      }
      await ensureAudio();
      await pickVoice();
    })();
  }, []);

  // 監聽 App 前/背景
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      appStateRef.current = state;
    });
    return () => sub.remove();
  }, []);

  // 每秒抓最新血氧
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${apiUrl}/sensor-data/spo2/latest`);
        const spo2 = await res.json();
        const val = parseFloat(spo2) || 0;
        setBloodOxygen(val);
        setDataSource("雲端即時");
        checkAndNotify(val);
      } catch {
        const fallbackData = await getAllSensorData();
        if (fallbackData.length > 0) {
          const last = fallbackData[fallbackData.length - 1];
          const val = parseFloat(last.spo2) || 0;
          setBloodOxygen(val);
          setDataSource("本地備援");
          checkAndNotify(val);
        }
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [activityLevel, spo2Critical]);

  // 初始化抓當日資料
  useEffect(() => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    const dateStr = `${yyyy}-${mm}-${dd}`;

    fetch(`${apiUrl}/sensor-data/spo2/by-date?date=${dateStr}`)
      .then((res) => res.json())
      .then((data) => {
        if (!Array.isArray(data)) throw new Error("無效資料格式");
        setDataSource("雲端資料");
        processData(data);
      })
      .catch(async () => {
        const fallbackData = await getAllSensorData();
        const sameDay = fallbackData.filter((item) => {
          const d = new Date(item.timestamp).toISOString().split("T")[0];
          return d === dateStr;
        });
        setDataSource("本地備援");
        processData(sameDay);
      });
  }, []);

  // 每 5 秒估算運動狀態（切換時語音播報 + 觸覺）
  const prevActivityRef = useRef(activityLevel);
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const res = await fetch(`${apiUrl}/activity/estimate?window_minutes=3&baseline_minutes=30`);
        const json = await res.json();
        if (typeof json?.activity_level === "number") {
          const nextLevel = json.activity_level;
          const prev = prevActivityRef.current ?? 0;
          if (prev !== nextLevel) {
            const nowIsActive = nextLevel >= 1;
            await speakWithRetry(nowIsActive ? "運動模式已開啟" : "運動模式已關閉", 300);
            Haptics.notificationAsync(
              nowIsActive
                ? Haptics.NotificationFeedbackType.Success
                : Haptics.NotificationFeedbackType.Warning
            );
            prevActivityRef.current = nextLevel;
          }
          setActivityLevel(nextLevel);
        }
      } catch {}
    }, 5000);
    return () => clearInterval(t);
  }, []);

  // 每 5 秒抓模型臨界（只印 console，不顯示 UI）
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const res = await fetch(`${apiUrl}/warnings/thresholds/spo2?p_cutoff=0.30`);
        const json = await res.json();
        if (typeof json?.spo2_critical === "number") {
          setSpo2Critical(json.spo2_critical);
          if (typeof json?.spo2_margin === "number") {
            console.log(
              `[SPO2-TH] hr_now=${json.hr_now} BPM, spo2_now=${json.spo2_now}%, cutoff=${json.p_cutoff} -> spo2_critical=${json.spo2_critical}, margin=${json.spo2_margin}`
            );
          }
        }
      } catch {}
    }, 5000);
    return () => clearInterval(t);
  }, []);

  // 動態門檻 + 警示
  // ✅ 嚴格「小於」門檻才提醒；「等於」不提醒
  const checkAndNotify = async (value) => {
    const FLOOR_BY_LEVEL = { 0: 95, 1: 94, 2: 93, 3: 92 };
    const dynamicFloor = FLOOR_BY_LEVEL[activityLevel] ?? BASE_SPO2_FLOOR;
    const evalFloor = Math.max(
      dynamicFloor,
      typeof spo2Critical === "number" ? Math.round(spo2Critical) : 0
    );

    if (value >= evalFloor) return; // 等於／大於門檻都不提醒（只針對小於）

    const now = Date.now();
    const isActive = appStateRef.current === "active";
    const actLabel = activityLevel >= 1 ? "運動中" : "非運動中";

    if (isActive) {
      if (now - lastAlertRef.current > WARN_INTERVAL_MS) {
        lastAlertRef.current = now;

        const voiceText = "血氧過低請注意！血氧過低請注意！";
        await speakWithRetry(voiceText, 350);

        try {
          Vibration.vibrate([0, 500, 200, 500]);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } catch {}

        const msg = `血氧過低請注意！目前 ${Math.round(value)}%，低於 ${evalFloor}%。`;
        Alert.alert("⚠️ 血氧預警", `${msg}（${actLabel}）`);
      }
    } else {
      if (now - lastNotifRef.current > WARN_INTERVAL_MS) {
        lastNotifRef.current = now;
        await Notifications.scheduleNotificationAsync({
          content: {
            title: "⚠️ 血氧預警",
            body: `目前血氧 ${Math.round(value)}% 低於 ${evalFloor}%（${actLabel}）`,
            sound: true,
          },
          trigger: Platform.select({
            android: { seconds: 1, channelId: "spo2-alerts" },
            default: null,
          }),
        });
        try { Vibration.vibrate([0, 400]); } catch {}
      }
    }
  };

  // 數據處理
  const processData = (data) => {
    const processed = data
      .map((item) => {
        const t = new Date(item.timestamp);
        const minutes = t.getHours() * 60 + t.getMinutes();
        const spo2 = parseFloat(item.spo2);
        return !isNaN(spo2) ? { x: minutes, y: spo2 } : null;
      })
      .filter(Boolean);

    const buckets = {};
    processed.forEach((d) => {
      const hour = Math.floor(d.x / 60);
      if (!buckets[hour]) buckets[hour] = [];
      buckets[hour].push(d.y);
    });
    const hourlyAvg = Object.entries(buckets).map(([hour, values]) => {
      const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
      return { x: hour * 60, y: avg };
    });

    setTodayData(processed);
    setYesterdayData(hourlyAvg);
  };

  // 餅圖資料
  const percentageData = (() => {
    const total = todayData.length || 1;
    return [
      { x: "正常", y: (todayData.filter((d) => d.y >= 95).length / total) * 100, color: "#e0f7fa" },
      { x: "偏低", y: (todayData.filter((d) => d.y >= 90 && d.y < 95).length / total) * 100, color: "#A7C7E7" },
      { x: "危險", y: (todayData.filter((d) => d.y >= 80 && d.y < 90).length / total) * 100, color: "#87CEEB" },
      { x: "嚴重", y: (todayData.filter((d) => d.y < 80).length / total) * 100, color: "#4682B4" },
    ];
  })();

  const isToday = true;
  const actLabel = activityLevel >= 1 ? "運動中" : "非運動中";

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        {/* 目前血氧 + 運動狀態 */}
        <View style={styles.resultContainer}>
          <Text style={styles.resultLabel}>目前血氧（{dataSource}）</Text>
          <Text style={styles.resultText}>{Math.round(bloodOxygen)}%</Text>

          <View
            style={[
              styles.activityPill,
              activityLevel >= 1
                ? { backgroundColor: "#FFEAEA", borderColor: "#FFB5B5" }
                : { backgroundColor: "#F1FFF6", borderColor: "#BEEBC9" },
            ]}
          >
            <Text style={styles.activityPillText}>{actLabel}</Text>
          </View>
        </View>

        {/* 異常值統計圖 */}
        <View style={styles.chartCard}>
          <Text style={styles.chartTitle}>異常值統計圖</Text>

          <HtmlChartShot
            width={150}
            height={150}
            filename="SpO2_Pie.png"
            payload={{
              type: "pie",
              series: percentageData.map((d) => ({ value: d.y, color: d.color })),
            }}
            includeTitle={false}
            shouldUpload={isToday}
            onImage={setPieB64}
          />

          <View style={styles.pieRow}>
            {pieB64 ? (
              <View style={styles.pieImgWrap}>
                <Image
                  source={{ uri: `data:image/png;base64,${pieB64}` }}
                  style={styles.pieImg}
                  resizeMode="contain"
                />
              </View>
            ) : (
              <View style={[styles.pieImgWrap, { justifyContent: "center", alignItems: "center" }]}>
                <Text style={{ color: "#999" }}>圖片生成中…</Text>
              </View>
            )}

            <View style={styles.legendBox}>
              <View style={styles.legendItem}>
                <View style={[styles.legendColor, { backgroundColor: "#e0f7fa" }]} />
                <Text style={styles.legendText}>95%~100% 正常</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendColor, { backgroundColor: "#A7C7E7" }]} />
                <Text style={styles.legendText}>90%~94% 偏低</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendColor, { backgroundColor: "#87CEEB" }]} />
                <Text style={styles.legendText}>80%~89% 危險</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendColor, { backgroundColor: "#4682B4" }]} />
                <Text style={styles.legendText}>0%~79% 嚴重</Text>
              </View>
            </View>
          </View>
        </View>

        {/* 當日走勢圖 */}
        <View style={styles.chartCard}>
          <Text style={styles.chartTitle}>血氧當日走勢圖</Text>

          <HtmlChartShot
            width={350}
            height={280}
            filename="SpO2_Chart.png"
            payload={{
              type: "bars",
              xMin: 0,
              xMax: 1440,
              yMin: 75,
              yMax: 100,
              series: [
                {
                  data: (yesterdayData || []).map((d) => ({ x: d.x, y: d.y })),
                  color: "#d3d3d3",
                  barWidth: 3,
                },
                {
                  data: (todayData || []).map((d) => ({ x: d.x, y: d.y })),
                  color: "#e0f7fa",
                  barWidth: 3,
                },
              ],
              yTicks: [90, 95, 100],
            }}
            includeTitle={false}
            shouldUpload={isToday}
            onImage={setTrendB64}
          />

          {trendB64 ? (
            <View style={styles.trendImgWrap}>
              <Image
                source={{ uri: `data:image/png;base64,${trendB64}` }}
                style={styles.trendImg}
                resizeMode="contain"
              />
            </View>
          ) : (
            <View style={[styles.trendImgWrap, { justifyContent: "center", alignItems: "center" }]}>
              <Text style={{ color: "#999" }}>圖片生成中…</Text>
            </View>
          )}
        </View>

        {/* 縮放控制（UI 保留，圖現為 PNG） */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={styles.button}
            onPress={() =>
              setZoomDomain((prev) => {
                const range = prev.x[1] - prev.x[0];
                const factor = 0.7;
                const newMin = Math.max(prev.x[0] + (range * (1 - factor)) / 2, 0);
                const newMax = Math.min(prev.x[1] - (range * (1 - factor)) / 2, 1440);
                return { x: [newMin, newMax] };
              })
            }
          >
            <Text style={styles.buttonText}>+</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.button}
            onPress={() =>
              setZoomDomain((prev) => {
                const range = prev.x[1] - prev.x[0];
                const factor = 1.4;
                const newMin = Math.max(prev.x[0] + (range * (1 - factor)) / 2, 0);
                const newMax = Math.min(prev.x[1] - (range * (1 - factor)) / 2, 1440);
                return { x: [newMin, newMax] };
              })
            }
          >
            <Text style={styles.buttonText}>-</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.historyButton}
          onPress={() => navigation.navigate("HistoryScreen")}
        >
          <Text style={styles.historyButtonText}>歷史數據</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

/* ====== Styles ====== */
const styles = StyleSheet.create({
  container: { flex: 1, padding: 5, backgroundColor: "#ffffff" },
  scrollContainer: { alignItems: "center", paddingBottom: 20, flexGrow: 1 },

  resultContainer: {
    marginTop: 20,
    padding: 16,
    backgroundColor: "#e0f7fa",
    borderRadius: 20,
    width: 340,
    alignItems: "center",
    justifyContent: "center",
  },
  resultLabel: { fontSize: 18, color: "#4682B4", fontWeight: "bold", marginBottom: 8 },
  resultText: { fontSize: 36, color: "#000", fontWeight: "bold" },

  activityPill: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  activityPillText: { fontSize: 12, color: "#333", fontWeight: "600" },

  chartCard: {
    width: 340,
    height: 240,
    backgroundColor: "#ffffff",
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 15,
    marginTop: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#eaeaea",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 4,
    overflow: "hidden",
  },
  chartTitle: { fontSize: 20, fontWeight: "bold", textAlign: "center", marginBottom: 10 },

  pieRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-start" },

  pieImgWrap: {
    width: 170,
    height: 170,
    borderRadius: 12,
    overflow: "hidden",
    marginLeft: 0,
    marginRight: 8,
  },
  pieImg: { width: "100%", height: "100%" },

  legendBox: { marginLeft: 20 },
  legendItem: { flexDirection: "row", alignItems: "center", marginBottom: 5 },
  legendColor: { width: 13, height: 13, marginRight: 8, borderRadius: 8 },
  legendText: { fontSize: 12, color: "#333" },

  trendImgWrap: {
    width: 270,
    height: 200,
    borderRadius: 12,
    overflow: "hidden",
  },
  trendImg: { width: "100%", height: "100%" },

  buttonContainer: { flexDirection: "row", justifyContent: "center" },
  button: {
    height: 50,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
    marginTop: 10,
    paddingHorizontal: 12,
    minWidth: 50,
  },
  buttonText: { fontSize: 16, color: "#000", fontWeight: "bold" },

  historyButton: {
    marginTop: 15,
    width: 340,
    height: 50,
    backgroundColor: "#e0f7fa",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  historyButtonText: { fontSize: 18, color: "#000", fontWeight: "bold" },
});
