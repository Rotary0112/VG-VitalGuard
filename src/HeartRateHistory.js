import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Image,
  Dimensions,
  Alert,
} from "react-native";
import { WebView } from "react-native-webview";
import { Picker } from "@react-native-picker/picker";
import config from "./config.json";

const API_URL = `${config.api_url}:${config.port}`;
const screenWidth = Dimensions.get("window").width;

const CARD_W = Math.round(screenWidth * 0.92);
const CANVAS_W = CARD_W - 16; 
const H3 = 200;
const H7 = 200;
const H30 = 220;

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
  const P={t: includeTitle?36:16, r: 28, b: 46, l: 46};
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
    (series||[]).forEach(s => {
      const arr = s.data || s.points || [];
      arr.forEach(v => {
        const val = (typeof v==='number') ? v : (v && v.y);
        if(typeof val==='number' && isFinite(val)){ if(val<mn) mn=val; if(val>mx) mx=val; }
      });
    });
    if(!isFinite(mn)){ mn=0; mx=1; }
    if(mn===mx){ mn-=1; mx+=1; }
    return [Math.floor(mn), Math.ceil(mx)];
  }

  function axesRect(){
    const x0=P.l, y0=H-P.b, x1=W-P.r, y1=P.t+6;
    ctx.strokeStyle='#999'; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y0); ctx.moveTo(x0,y0); ctx.lineTo(x0,y1); ctx.stroke();
    return {x0,y0,x1,y1};
  }

  function drawYTicks(A, yMin, yMax){
    ctx.textAlign='right';
    ctx.fillStyle='#333'; ctx.font='11px system-ui,-apple-system,Segoe UI,Roboto';
    const yt=5;
    for(let i=0;i<=yt;i++){
      const t=i/yt, yVal=yMin+(yMax-yMin)*(1-t), y=A.y1+(A.y0-A.y1)*t;
      ctx.fillText(Math.round(yVal), A.x0-6, y+3);
      ctx.strokeStyle='#f2f2f2'; ctx.beginPath(); ctx.moveTo(A.x0,y); ctx.lineTo(A.x1,y); ctx.stroke();
    }
  }

  function plotXY(A, xMin, xMax, xTicks, series, yMin, yMax){
    const palette=['#1E88E5','#43A047','#E53935','#FB8C00','#8E24AA','#00897B'];
    const xPos=(x)=> {
      const t=(x - xMin) / Math.max(1e-9, (xMax - xMin));
      return A.x0 + (A.x1-A.x0)*t;
    };
    const yPos=(v)=> { const t=(v-yMin)/(yMax-yMin); return A.y1 + (A.y0-A.y1)*(1-t); };

    ctx.save();
    ctx.fillStyle='#333'; ctx.font='11px system-ui,-apple-system,Segoe UI,Roboto';
    ctx.textAlign='center';
    const n=Math.max(1, xTicks.length);
    const step=(A.x1-A.x0)/n;
    for(let i=0;i<n;i++){
      const xc=A.x0 + step*(i+0.5);
      const lab = xTicks[i]?.label ?? '';
      const ang = Number(xTicks[i]?.angle)||0;
      ctx.save();
      ctx.translate(xc, A.y0+16);
      if(ang){ ctx.rotate(ang * Math.PI/180); ctx.textAlign='right'; }
      ctx.fillText(lab, 0, 0);
      ctx.restore();

      ctx.strokeStyle='#eee'; ctx.beginPath(); ctx.moveTo(xc,A.y0); ctx.lineTo(xc,A.y1); ctx.stroke();
    }
    ctx.restore();

    ctx.save(); ctx.beginPath(); ctx.rect(A.x0, A.y1, A.x1-A.x0, A.y0-A.y1); ctx.clip();
    for(let s=0;s<series.length;s++){
      const obj = series[s] || {};
      const pts = obj.points || [];
      if(!pts.length) continue;
      ctx.strokeStyle = (typeof obj.color==='string' && obj.color) || palette[s%palette.length];
      ctx.lineWidth=2; ctx.beginPath();
      let first=true;
      for(let k=0;k<pts.length;k++){
        const p=pts[k]; const xv=p && p.x; const yv=p && p.y;
        if(!isFinite(xv) || !isFinite(yv)){ first=true; continue; }
        const X=xPos(xv), Y=yPos(yv);
        if(first){ ctx.moveTo(X,Y); first=false; } else { ctx.lineTo(X,Y); }
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function plot(payload){
    clear(); title(payload.title);
    const series = payload.series || [];
    const [yMin,yMax] = yRange(series, payload.yMin, payload.yMax);

    const A = axesRect();
    drawYTicks(A, yMin, yMax);

    const xMin = (typeof payload.xMin==='number') ? payload.xMin : 0;
    const xMax = (typeof payload.xMax==='number') ? payload.xMax : 1;
    const xTicks = Array.isArray(payload.xTicks) ? payload.xTicks : [{value:xMin,label:String(xMin)},{value:xMax,label:String(xMax)}];

    plotXY(A, xMin, xMax, xTicks, series, yMin, yMax);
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
  function go(){ try{ plot(payload); }catch(e){} setTimeout(emit, 260); }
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
        const res = await fetch(`${API_URL}/upload-image/`, {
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


export default function HeartRateHistory() {
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [selectedMonth, setSelectedMonth] = useState(String(new Date().getMonth() + 1).padStart(2, "0"));
  const [selectedDay, setSelectedDay] = useState(String(new Date().getDate()).padStart(2, "0"));
  const [visiblePicker, setVisiblePicker] = useState(false);
  const [pickerType, setPickerType] = useState("year");

  const [filteredData, setFilteredData] = useState([]);
  const [previousDayData, setPreviousDayData] = useState([]);
  const [nextDayData, setNextDayData] = useState([]);
  const [sevenDayAverage, setSevenDayAverage] = useState([]);
  const [thirtyDayAverage, setThirtyDayAverage] = useState([]);

  const [b64Three, setB64Three] = useState(null);
  const [b64Seven, setB64Seven] = useState(null);
  const [b64Thirty, setB64Thirty] = useState(null);

  const selectedDate = `${selectedYear}-${selectedMonth}-${selectedDay}`;

  useEffect(() => {
    fetchChartData(selectedDate);
    setB64Three(null);
    setB64Seven(null);
    setB64Thirty(null);
  }, [selectedYear, selectedMonth, selectedDay]);

  const fetchChartData = async (date) => {
    const getDateKey = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;

    const fetchData = async (d) => {
      const key = getDateKey(d);
      const response = await fetch(`${API_URL}/sensor-data/heart-rate/by-date?date=${key}`);
      const json = await response.json();
      if (!Array.isArray(json)) return [];
      return json || [];
    };

    try {
      const current = new Date(date);
      const prev = new Date(current);
      const next = new Date(current);
      prev.setDate(prev.getDate() - 1);
      next.setDate(next.getDate() + 1);

      const [today, before, after] = await Promise.all([
        fetchData(current),
        fetchData(prev),
        fetchData(next),
      ]);

      setFilteredData(formatDayData(today));
      setPreviousDayData(formatDayData(before));
      setNextDayData(formatDayData(after));

      const history = {};
      for (let i = 0; i < 30; i++) {
        const d = new Date(current);
        d.setDate(d.getDate() - i);
        const key = getDateKey(d);
        history[key] = await fetchData(d);
      }

      setSevenDayAverage(computeAvg(history, current, 7));
      setThirtyDayAverage(computeAvg(history, current, 30));
    } catch (error) {
      console.error("心率資料載入錯誤:", error);
      Alert.alert("錯誤", "無法取得心率資料");
    }
  };

  const formatDayData = (data) =>
    data
      .filter((entry) => entry && entry.timestamp && entry.heart_rate !== null)
      .map((entry) => {
        const timePart = entry.timestamp.split(" ")[1] || "00:00:00";
        const [h, m] = timePart.slice(0, 5).split(":").map(Number);
        return {
          time: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
          value: entry.heart_rate,
        };
      });

  const computeAvg = (history, currentDate, days) => {
    const result = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(currentDate);
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
      const dayData = history[key];
      if (dayData?.length) {
        const values = dayData.map((e) => e.heart_rate).filter((v) => typeof v === "number");
        const avg = values.reduce((sum, val) => sum + val, 0) / values.length;
        result.push({ x: key.slice(5), y: avg });
      }
    }
    return result;
  };


  const mapToPoints = (rows) =>
    rows.map(({ time, value }) => {
      const [h, m] = time.split(":").map(Number);
      return { x: h * 60 + m, y: value };
    });

  const prevPoints = mapToPoints(previousDayData);
  const currPoints = mapToPoints(filteredData);
  const nextPoints = mapToPoints(nextDayData);

  const threeSeries = [
    { points: prevPoints, color: "#DC143C" }, 
    { points: currPoints, color: "#FF4500" }, 
    { points: nextPoints, color: "#CD5C5C" }, 
  ];


  const avg7Points = sevenDayAverage.map((o, i) => ({ x: i, y: o.y }));
  const ticks7 = sevenDayAverage.map((o, i) => ({ value: i, label: o.x }));


  const avg30Points = thirtyDayAverage.map((o, i) => ({ x: i, y: o.y }));
  const ticks30 = thirtyTicksForPayload(thirtyDayAverage);

  const isToday = (() => {
    const t = new Date();
    const todayStr = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
    return selectedDate === todayStr;
  })();

  const has3 = prevPoints.length || currPoints.length || nextPoints.length;
  const has7 = avg7Points.length > 0;
  const has30 = avg30Points.length > 0;


  return (
    <View style={styles.container}>
      <Text style={styles.pageTitle}>心率歷史數據</Text>

      <View style={styles.filterWrapper}>
        <View style={styles.filterContainer}>
          {["year", "month", "day"].map((type) => (
            <TouchableOpacity
              key={type}
              style={styles.filterButton}
              onPress={() => {
                setPickerType(type);
                setVisiblePicker(true);
              }}
            >
              <Text style={styles.filterButtonText}>
                {type === "year" && `${selectedYear} 年`}
                {type === "month" && `${selectedMonth} 月`}
                {type === "day" && `${selectedDay} 日`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <Modal visible={visiblePicker} transparent animationType="slide">
        <View style={styles.modalContainer}>
          <View style={styles.pickerModal}>
            <Picker
              selectedValue={
                pickerType === "year"
                  ? selectedYear
                  : pickerType === "month"
                  ? selectedMonth
                  : selectedDay
              }
              onValueChange={(val) => {
                if (pickerType === "year") setSelectedYear(val);
                else if (pickerType === "month") setSelectedMonth(val);
                else setSelectedDay(val);
              }}
              style={styles.picker}
              itemStyle={styles.pickerItem}
            >
              {pickerType === "year" &&
                ["2024", "2025", "2026"].map((y) => (
                  <Picker.Item key={y} label={`${y} 年`} value={y} />
                ))}
              {pickerType === "month" &&
                Array.from({ length: 12 }, (_, i) => {
                  const m = String(i + 1).padStart(2, "0");
                  return <Picker.Item key={m} label={`${m} 月`} value={m} />;
                })}
              {pickerType === "day" &&
                Array.from({ length: 31 }, (_, i) => {
                  const d = String(i + 1).padStart(2, "0");
                  return <Picker.Item key={d} label={`${d} 日`} value={d} />;
                })}
            </Picker>
            <TouchableOpacity
              onPress={() => setVisiblePicker(false)}
              style={styles.closeButton}
            >
              <Text style={styles.closeButtonText}>關閉</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>最近 3 日 心率比較</Text>
          {has3 && (
            <HtmlChartShot
              width={CANVAS_W}
              height={H3}
              filename="HeartRate_3Day.png"
              payload={{
                type: "xyline",
                series: threeSeries,
                xMin: 0,
                xMax: 1440,
                xTicks: [0, 360, 720, 1080, 1440].map((v) => ({
                  value: v,
                  label: String(v === 1440 ? 24 : v / 60).padStart(2, "0"),
                })),
              }}
              includeTitle={false}
              shouldUpload={isToday}
              onImage={setB64Three}
            />
          )}
          {b64Three ? (
            <Image
              style={[styles.figureImage, { height: H3 }]}
              resizeMode="contain"
              source={{ uri: `data:image/png;base64,${b64Three}` }}
            />
          ) : (
            <Text style={styles.noDataText}>
              {has3 ? "圖片生成中…" : "最近 3 日沒有有效點"}
            </Text>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>最近 7 日平均變化</Text>
          {has7 && (
            <HtmlChartShot
              width={CANVAS_W}
              height={H7}
              filename="HeartRate_7Day.png"
              payload={{
                type: "xyline",
                series: [{ points: avg7Points, color: "#FF6347" }],
                xMin: 0,
                xMax: Math.max(0, (avg7Points.length || 1) - 1),
                xTicks: ticks7,
              }}
              includeTitle={false}
              shouldUpload={isToday}
              onImage={setB64Seven}
            />
          )}
          {b64Seven ? (
            <Image
              style={[styles.figureImage, { height: H7 }]}
              resizeMode="contain"
              source={{ uri: `data:image/png;base64,${b64Seven}` }}
            />
          ) : (
            <Text style={styles.noDataText}>
              {has7 ? "圖片生成中…" : "最近 7 日平均沒有有效資料"}
            </Text>
          )}
        </View>


        <View style={styles.card}>
          <Text style={styles.cardTitle}>最近 1 個月平均變化</Text>
          {has30 && (
            <HtmlChartShot
              width={CANVAS_W}
              height={H30}
              filename="HeartRate_30Day.png"
              payload={{
                type: "xyline",
                series: [{ points: avg30Points, color: "#B22222" }],
                xMin: 0,
                xMax: Math.max(0, (avg30Points.length || 1) - 1),
                xTicks: ticks30,
              }}
              includeTitle={false}
              shouldUpload={isToday}
              onImage={setB64Thirty}
            />
          )}
          {b64Thirty ? (
            <Image
              style={[styles.figureImage, { height: H30 }]}
              resizeMode="contain"
              source={{ uri: `data:image/png;base64,${b64Thirty}` }}
            />
          ) : (
            <Text style={styles.noDataText}>
              {has30 ? "圖片生成中…" : "最近 30 日平均沒有有效資料"}
            </Text>
          )}
        </View>


        {filteredData.length > 0 ? (
          filteredData.map((entry, i) => (
            <View key={`${entry.time}-${i}`} style={styles.entryRow}>
              <Text style={styles.timeText}>時間 {entry.time}</Text>
              <Text style={styles.heartRateText}>{entry.value} bpm</Text>
            </View>
          ))
        ) : (
          <Text style={styles.noDataText}>該日期沒有記錄</Text>
        )}
      </ScrollView>
    </View>
  );
}


function thirtyTicksForPayload(avg30) {
  const n = avg30.length;
  if (!n) return [];
  const last = n - 1;
  return avg30
    .map((o, i) => ({ i, label: o.x }))
    .filter(({ i }) => i % 3 === 0 || i === last)
    .map(({ i, label }) => ({ value: i, label, angle: -55 }));
}


const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: "#fff5f5" },
  pageTitle: { fontSize: 18, fontWeight: "bold", textAlign: "center", marginBottom: 10 },
  filterWrapper: { backgroundColor: "#ffffff", padding: 15, borderRadius: 15, marginBottom: 20 },
  filterContainer: { flexDirection: "row", justifyContent: "space-around" },
  filterButton: { paddingVertical: 10, paddingHorizontal: 20, backgroundColor: "#ffe6e6", borderRadius: 10 },
  filterButtonText: { fontSize: 18, fontWeight: "bold", color: "#B22222" },

  modalContainer: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(0,0,0,0.5)" },
  pickerModal: { backgroundColor: "#fff", padding: 20, borderRadius: 10, width: "80%", alignItems: "center" },
  picker: { width: "100%", height: 200 },
  pickerItem: { fontSize: 20, color: "#000" },
  closeButton: { marginTop: 10, padding: 10, backgroundColor: "#ffcccc", borderRadius: 8 },
  closeButtonText: { fontSize: 16, fontWeight: "bold", color: "#B22222" },

  card: { backgroundColor: "#ffffff", padding: 12, borderRadius: 12, marginBottom: 20, elevation: 2 },
  cardTitle: { fontSize: 16, fontWeight: "bold", textAlign: "center", marginBottom: 8 },

  figureImage: { width: "100%", borderRadius: 8 },

  entryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#ffffff",
    padding: 15,
    marginVertical: 5,
    borderRadius: 10,
    elevation: 3,
  },
  timeText: { fontSize: 16, color: "#333" },
  heartRateText: { fontSize: 18, fontWeight: "bold", color: "#B22222" },
  noDataText: { fontSize: 14, textAlign: "center", color: "#666", marginTop: 6 },
});
