// SpO2Graph.js
// 血氧數據（自動上傳兩張圖，PNG；運動狀態「更不敏感」+ 動態預警 + 前/背景各自節流 + 中文(China)優先語音 + 測試語音三按鈕）

import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  Alert,
  TouchableOpacity,
  AppState,
  Platform,
  Vibration,
  StyleSheet,
} from "react-native";
import * as Notifications from "expo-notifications";
import * as Speech from "expo-speech";
import * as Haptics from "expo-haptics";
import { Audio } from "expo-av";
import {
  CaptureBox,
  captureAndUploadPNG,
  API_URL, 
} from "./utils/capture";
import { getAllSensorData } from "./LocalStorage";
import {
  VictoryChart,
  VictoryAxis,
  VictoryZoomContainer,
  VictoryGroup,
  VictoryBar,
  VictoryPie,
  VictoryTheme,
} from "victory-native";

// ========== 通知處理（新版屬性） ==========
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// ========== 常數設定 ==========
const WARN_INTERVAL_MS = 30_000; // 前景 Alert 與背景通知各自一組冷卻（30秒）
const SPO2_HARD_FLOOR = 60;      // 絕對下限，避免過度敏感

// 「更不敏感」運動模式前端閘門（hysteresis）
const ACT_MIN_LEVEL = 1;  // 後端 activity_level 需 ≥ 1 才視為「有在動」(可調 1/2/3)
const ACT_CONFIRM_N = 3;  // 連續 N 次「有在動」才進入運動模式
const ACT_CLEAR_N  = 3;   // 連續 N 次「沒在動」才退出運動模式

// 活動狀態估算輪詢
const ACTIVITY_POLL_MS = 2000;     // 2 秒估一次
const ACTIVITY_WINDOW_MIN = 1;     // window_minutes
const ACTIVITY_BASELINE_MIN = 20;  // baseline_minutes

// ========== TTS 偏好：優先「Chinese (China) / cmn-Hans-CN」 ==========
const PREFERRED_VOICE_KEYWORDS = [
  "cmn-Hans-CN",
  "Ting-Ting",
  "Tingting",
  "简体",
  "Mainland",
  "China",
];

export default function SpO2Graph({ navigation }) {
  const [spo2, setSpo2] = useState(95);
  const [todayData, setTodayData] = useState([]);
  const [yesterdayData, setYesterdayData] = useState([]);
  const [zoomDomain, setZoomDomain] = useState({ x: [0, 1440] });
  const [dataSource, setDataSource] = useState("雲端資料");

  // ===== 運動狀態 & 模型臨界 =====
  const [activityLevel, setActivityLevel] = useState(0); // 0 = 非運動中；1~3 = 運動中
  const [spo2Critical, setSpo2Critical] = useState(null); // 後端模型給的臨界

  // 最新讀值 refs
  const activityLevelRef = useRef(0);
  const spo2CriticalRef = useRef(null);
  useEffect(() => { activityLevelRef.current = activityLevel; }, [activityLevel]);
  useEffect(() => { spo2CriticalRef.current = spo2Critical; }, [spo2Critical]);

  // 截圖 refs（只包圖，不包標題）
  const pieRef = useRef(null);
  const chartRef = useRef(null);
  const [pieReady, setPieReady] = useState(false);
  const [chartReady, setChartReady] = useState(false);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ===== AppState & 冷卻計時（前景/背景各自節流）=====
  const appStateRef = useRef(AppState.currentState);
  const lastAlertRef = useRef(0); // 前景 Alert + TTS + 震動
  const lastNotifRef = useRef(0); // 背景 通知 + 震動
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      appStateRef.current = state;
    });
    return () => sub.remove();
  }, []);

  // ===== Audio 模式（iOS 靜音可播、Duck 其他音）=====
  useEffect(() => {
    (async () => {
      try {
        await Audio.setAudioModeAsync({
  allowsRecordingIOS: false,
  playsInSilentModeIOS: true,          // iOS 靜音鈕也能播
  staysActiveInBackground: false,
  shouldDuckAndroid: false,            // ❗ 不要壓低其他聲音 → 爭取完整音量
  playThroughEarpieceAndroid: false,   // ❗ 走擴音喇叭，不是聽筒
  interruptionModeAndroid: Audio.INTERRUPTION_MODE_ANDROID_DO_NOT_MIX, // ❗ 不與其他音源混音
  interruptionModeIOS: Audio.INTERRUPTION_MODE_IOS_DO_NOT_MIX,         // ❗ 不與其他音源混音
});

      } catch {}
    })();
  }, []);

  // ===== 語音：優先挑選「Chinese (China) / cmn-Hans-CN」=====
  const voiceIdRef = useRef(null);
  const [voiceLabel, setVoiceLabel] = useState("");

  const pickVoice = async () => {
    try {
      const voices = await Speech.getAvailableVoicesAsync();
      const score = (v) => {
        const hay = `${v?.identifier ?? ""} ${v?.name ?? ""} ${v?.language ?? ""}`.toLowerCase();
        for (let i = 0; i < PREFERRED_VOICE_KEYWORDS.length; i++) {
          const kw = PREFERRED_VOICE_KEYWORDS[i].toLowerCase();
          if (hay.includes(kw)) return 1000 - i;
        }
        if (/^zh([-_]|$)/i.test(v?.language || "")) return 100;
        return 0;
      };
      const sorted = [...voices].sort((a, b) => score(b) - score(a));
      const chosen = sorted[0];

      voiceIdRef.current = chosen?.identifier || null;
      setVoiceLabel(chosen ? `${chosen.name || ""} (${chosen.language || ""})` : "");
    } catch {
      voiceIdRef.current = null;
      setVoiceLabel("");
    }
  };

  const speak = async (text, extra = {}) => {
    try { if (await Speech.isSpeakingAsync()) await Speech.stop(); } catch {}
    const trials = [
      ...(voiceIdRef.current ? [{ voice: voiceIdRef.current, rate: 0.98, pitch: 1.0, ...extra }] : []),
      { language: "cmn-Hans-CN", rate: 0.98, pitch: 1.0, ...extra },
      { language: "zh-CN", rate: 0.98, pitch: 1.0, ...extra },
      { language: "zh", rate: 0.98, pitch: 1.0, ...extra },
      { ...extra },
    ];
    for (const opt of trials) {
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
          setTimeout(() => resolve(started), 600);
        } catch {
          resolve(false);
        }
      });
      if (ok) return true;
    }
    return false;
  };

  useEffect(() => { pickVoice(); }, []);

  // ===== 通知權限 & Android channel =====
  useEffect(() => {
    (async () => {
      const { status } = await Notifications.getPermissionsAsync();
      if (status !== "granted") await Notifications.requestPermissionsAsync();
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("spo2-alerts", {
          name: "SpO2 Alerts",
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 300, 200, 300],
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
          sound: true,
        });
      }
    })();
  }, []);

  // ===== 每秒最新 SpO2（防快取）=====
  useEffect(() => {
    const getLatest = async () => {
      try {
        const res = await fetch(`${API_URL}/sensor-data/spo2/latest?ts=${Date.now()}`, {
          headers: { Accept: "application/json, text/plain" },
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = await res.text();
        const val = parseFloat((() => {
          try { const j = JSON.parse(raw); return typeof j === "number" ? j : j?.spo2 ?? j?.value ?? j; }
          catch { return raw; }
        })());
        if (!isFinite(val)) throw new Error(`Bad payload: ${raw}`);
        setSpo2(val);
        setDataSource("雲端即時");
        checkAndWarn(val);
      } catch {
        try {
          const all = await getAllSensorData();
          if (all?.length) {
            const last = all[all.length - 1];
            const val = parseFloat(last?.spo2);
            if (isFinite(val)) {
              setSpo2(val);
              setDataSource("本地備援");
              checkAndWarn(val);
              return;
            }
          }
        } catch {}
        setDataSource("無資料");
      }
    };
    const t = setInterval(getLatest, 1000);
    return () => clearInterval(t);
  }, []); // 不依賴 state，避免重複註冊

  // ===== 初始化今日圖表資料 =====
  useEffect(() => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    const date = `${yyyy}-${mm}-${dd}`;

    fetch(`${API_URL}/sensor-data/spo2/by-date?date=${date}&ts=${Date.now()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!Array.isArray(data)) throw new Error("無效資料格式");
        setDataSource("雲端資料");
        process(data);
      })
      .catch(async () => {
        const all = await getAllSensorData();
        const localToday = all.filter(
          (it) => new Date(it.timestamp).toISOString().split("T")[0] === date
        );
        setDataSource("本地備援");
        process(localToday);
      });
  }, []);

  // ===== 每 ACTIVITY_POLL_MS 估算運動狀態（加入前端閘門）=====
  const isActiveRef = useRef(false);
  const consecActiveRef = useRef(0);
  const consecInactiveRef = useRef(0);
  const prevShownRef = useRef(0);

  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const res = await fetch(
          `${API_URL}/activity/estimate?window_minutes=${ACTIVITY_WINDOW_MIN}&baseline_minutes=${ACTIVITY_BASELINE_MIN}`,
          { cache: "no-store", headers: { Accept: "application/json" } }
        );
        const json = await res.json();
        const rawLevel = Number(json?.activity_level) || 0;

        const signalActive = rawLevel >= ACT_MIN_LEVEL;
        if (signalActive) {
          consecActiveRef.current += 1;
          consecInactiveRef.current = 0;
        } else {
          consecInactiveRef.current += 1;
          consecActiveRef.current = 0;
        }

        if (!isActiveRef.current && consecActiveRef.current >= ACT_CONFIRM_N) {
          isActiveRef.current = true;
          await speak("運動模式已開啟");
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
        if (isActiveRef.current && consecInactiveRef.current >= ACT_CLEAR_N) {
          isActiveRef.current = false;
          await speak("運動模式已關閉");
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }

        const shown = isActiveRef.current ? Math.max(rawLevel, ACT_MIN_LEVEL) : 0;
        if (shown !== prevShownRef.current) {
          prevShownRef.current = shown;
          setActivityLevel(shown);
        }
      } catch {
        consecInactiveRef.current += 1;
        if (isActiveRef.current && consecInactiveRef.current >= ACT_CLEAR_N) {
          isActiveRef.current = false;
          prevShownRef.current = 0;
          setActivityLevel(0);
        }
      }
    }, ACTIVITY_POLL_MS);
    return () => clearInterval(t);
  }, []);

  // ===== 每 5 秒抓模型臨界（只印 console，不顯示 UI）=====
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const res = await fetch(`${API_URL}/warnings/thresholds/spo2?p_cutoff=0.30`, { cache: "no-store" });
        const json = await res.json();
        if (typeof json?.spo2_critical === "number") {
          setSpo2Critical(json.spo2_critical);
          console.log(
            `[SPO2-TH] hr_now=${json.hr_now} BPM, spo2_now=${json.spo2_now}%, cutoff=${json.p_cutoff} -> spo2_critical=${json.spo2_critical}, margin=${json.spo2_margin}`
          );
        }
      } catch {}
    }, 5000);
    return () => clearInterval(t);
  }, []);

  // ===== 資料整理 =====
  const process = (data) => {
    const processed = data
      .map((item) => {
        const t = new Date(item.timestamp);
        const minutes = t.getHours() * 60 + t.getMinutes();
        const y = parseFloat(item.spo2);
        return !isNaN(y) ? { x: minutes, y } : null;
      })
      .filter(Boolean);

    const buckets = {};
    processed.forEach((d) => {
      const h = Math.floor(d.x / 60);
      (buckets[h] ||= []).push(d.y);
    });

    const hourlyAvg = Object.entries(buckets).map(([h, arr]) => {
      const avg = arr.reduce((s, v) => s + v, 0) / arr.length;
      return { x: h * 60, y: avg };
    });

    setTodayData(processed);
    setYesterdayData(hourlyAvg);
  };

  // ===== 動態預警（嚴格 <，等於不警告；使用最新 ref 值）=====
  const checkAndWarn = async (spo2Val) => {
    const act = activityLevelRef.current;
    const crit = spo2CriticalRef.current;

    // 依活動等級設定「基準下限」
    const BASE_FLOOR = {
      0: 95, // 非運動
      1: 94, // 輕度運動
      2: 93, // 中度運動
      3: 92, // 劇烈運動
    };
    let evalFloor = BASE_FLOOR[act] ?? BASE_FLOOR[0];
    if (typeof crit === "number") evalFloor = Math.max(evalFloor, Math.round(crit)+10);
    evalFloor = Math.max(evalFloor, SPO2_HARD_FLOOR); // 不得低於硬性下限

    const outOfRange = spo2Val < evalFloor; // 嚴格：< 才警告
    if (!outOfRange) return;

    const now = Date.now();
    const isActive = appStateRef.current === "active";
    const actLabel = act >= 1 ? "運動中" : "非運動中";

    if (isActive) {
      if (now - lastAlertRef.current > WARN_INTERVAL_MS) {
        lastAlertRef.current = now;
        try { Vibration.vibrate([0, 500, 200, 500]); } catch {}
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        const msg = `目前血氧 ${Math.round(spo2Val)}% 低於安全下限 ${evalFloor}%（${actLabel}）`;
        Alert.alert("⚠️ 血氧預警", msg);
        speak("血氧過低請注意。");
      }
    } else {
      if (now - lastNotifRef.current > WARN_INTERVAL_MS) {
        lastNotifRef.current = now;
        await Notifications.scheduleNotificationAsync({
          content: {
            title: "⚠️ 血氧預警",
            body: `目前血氧 ${Math.round(spo2Val)}% 低於 ${evalFloor}%（${actLabel}）`,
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

  // ===== 餅圖資料（四類）=====
  const percentageData = (() => {
    const total = todayData.length || 1;
    return [
      { x: "正常", y: (todayData.filter((d) => d.y >= 95).length / total) * 100 },
      { x: "偏低", y: (todayData.filter((d) => d.y >= 90 && d.y < 95).length / total) * 100 },
      { x: "危險", y: (todayData.filter((d) => d.y >= 80 && d.y < 90).length / total) * 100 },
      { x: "嚴重", y: (todayData.filter((d) => d.y < 80).length / total) * 100 },
    ];
  })();

  // ===== 截圖上傳（維持原邏輯）=====
  useEffect(() => {
    if ((!todayData.length && !yesterdayData.length) || !pieReady || !chartReady) return;
    (async () => {
      try {
        await sleep(5000); // 等 Victory 完整渲染
        await captureAndUploadPNG(pieRef, "SpO2Pie.png");
        await captureAndUploadPNG(chartRef, "SpO2Chart.png");
      } catch (e) {
        console.warn("❌ 截圖或上傳失敗：", e?.message ?? e);
      }
    })();
  }, [todayData, yesterdayData, pieReady, chartReady]);

  const adjustZoom = (type) => {
    setZoomDomain((prev) => {
      const range = prev.x[1] - prev.x[0];
      const factor = type === "zoomIn" ? 0.7 : 1.4;
      const newMin = Math.max(prev.x[0] + (range * (1 - factor)) / 2, 0);
      const newMax = Math.min(prev.x[1] - (range * (1 - factor)) / 2, 1440);
      return { x: [newMin, newMax] };
    });
  };

  const actLabel = activityLevel >= 1 ? "運動中" : "非運動中";

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>

        {/* 不截圖的資訊卡（加入運動狀態膠囊） */}
        <View style={styles.resultContainer}>
          <Text style={styles.resultLabel}>目前血氧（{dataSource}）</Text>
          <Text style={styles.resultText}>{Math.round(spo2)}%</Text>

          <View
            style={[
              styles.activityPill,
              activityLevel >= 1
                ? { backgroundColor: "#FFEAEA", borderColor: "#FFB5B5" } // 運動中
                : { backgroundColor: "#F1FFF6", borderColor: "#BEEBC9" }, // 非運動中
            ]}
          >
            <Text style={styles.activityPillText}>{actLabel}</Text>
          </View>
        </View>
        
        {/* 圖1：異常分佈（PNG）——只包住圖，不把標題一起截 */}
        <View style={styles.chartCard} onLayout={() => setPieReady(true)}>
          <Text style={styles.chartTitle}>異常值統計圖</Text>
          <CaptureBox ref={pieRef}>
            <View style={{ alignItems: "center" }}>
              <View style={styles.pieRow}>
                <VictoryPie
                  data={percentageData}
                  colorScale={["#e0f7fa", "#A7C7E7", "#87CEEB", "#4682B4"]}
                  innerRadius={0}
                  width={230}
                  height={230}
                  padAngle={0}
                  labelComponent={null}
                  style={{ parent: { marginLeft: -40 } }}
                />
                <View style={styles.legendBox}>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendColor, { backgroundColor: "#e0f7fa" }]} />
                    <Text style={styles.legendText}>95~100 正常</Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendColor, { backgroundColor: "#A7C7E7" }]} />
                    <Text style={styles.legendText}>90~94 偏低</Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendColor, { backgroundColor: "#87CEEB" }]} />
                    <Text style={styles.legendText}>80~89 危險</Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendColor, { backgroundColor: "#4682B4" }]} />
                    <Text style={styles.legendText}>0~79 嚴重</Text>
                  </View>
                </View>
              </View>
            </View>
          </CaptureBox>
        </View>

        {/* 圖2：當日走勢（PNG）——只包住圖，不把標題一起截 */}
        <View style={styles.chartCard} onLayout={() => setChartReady(true)}>
          <Text style={styles.chartTitle}>血氧當日走勢圖</Text>
          <CaptureBox ref={chartRef}>
            <VictoryChart
              key={JSON.stringify(zoomDomain)}
              theme={VictoryTheme.material}
              domainPadding={15}
              width={350}
              height={280}
              domain={{ x: [0, 1440], y: [75, 100] }}
              containerComponent={
                <VictoryZoomContainer
                  zoomDimension="x"
                  zoomDomain={zoomDomain}
                  onZoomDomainChange={setZoomDomain}
                />
              }
            >
              <VictoryAxis
                tickValues={[0, 360, 720, 1080, 1440]}
                tickFormat={["00:00", "06:00", "12:00", "18:00", "24:00"]}
                style={{ tickLabels: { fontSize: 10 } }}
              />
              <VictoryAxis
                dependentAxis
                tickValues={[90, 95, 100]}
                tickFormat={(t) => `${t}`}
                style={{ tickLabels: { fontSize: 10 } }}
              />
              <VictoryGroup offset={3}>
                <VictoryBar data={yesterdayData} barWidth={3} style={{ data: { fill: "#d3d3d3" } }} />
                <VictoryBar
                  data={todayData}
                  barWidth={3}
                  style={{
                    data: {
                      fill: ({ datum }) => {
                        const y = datum.y ?? 0;
                        if (y >= 95) return "#e0f7fa";      // 正常
                        if (y >= 90) return "#A7C7E7";      // 偏低
                        if (y >= 80) return "#87CEEB";      // 危險
                        return "#4682B4";                   // 嚴重
                      },
                    },
                  }}
                />
              </VictoryGroup>
            </VictoryChart>
          </CaptureBox>
        </View>

        <View style={{ height: 10 }} />

        <View style={{ flexDirection: "row", justifyContent: "center" }}>
          <TouchableOpacity style={styles.button} onPress={() => adjustZoom("zoomIn")}>
            <Text style={styles.buttonText}>+</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.button} onPress={() => adjustZoom("zoomOut")}>
            <Text style={styles.buttonText}>-</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.historyButton}
          onPress={() => navigation.navigate("BloodOxygenHistory")}
        >
          <Text style={styles.historyButtonText}>歷史數據</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 5, backgroundColor: "#ffffff" },
  scrollContainer: { alignItems: "center", paddingBottom: 20, flexGrow: 1 },

  resultContainer: {
    marginTop: 20,
    padding: 20,
    backgroundColor: "#e0f7fa",
    borderRadius: 20,
    width: 340,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#bfe8ef",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
  },
  resultLabel: {
    fontSize: 24,
    color: "#2c7d99",
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 8,
    marginTop: 15,
  },
  resultText: { fontSize: 36, color: "#000000", fontWeight: "bold", textAlign: "center" },

  // 運動狀態膠囊
  activityPill: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  activityPillText: { fontSize: 12, color: "#333", fontWeight: "600" },

  // 測試語音區塊
  ttsCard: {
    width: 340,
    marginTop: 15,
    padding: 14,
    backgroundColor: "#fff7f8",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#ffd6dc",
  },
  ttsTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#b94d5b",
    marginBottom: 10,
    textAlign: "center",
  },
  ttsBtnsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  ttsBtn: {
    flex: 1,
    marginHorizontal: 4,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#ffe6ea",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#ffc1c9",
  },
  ttsBtnText: { fontSize: 14, fontWeight: "700", color: "#b94d5b" },
  ttsPickBtn: {
    marginTop: 10,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ffd6dc",
    alignItems: "center",
    justifyContent: "center",
  },
  ttsPickBtnText: { fontSize: 13, fontWeight: "600", color: "#b94d5b" },

  chartCard: {
    width: 340,
    backgroundColor: "#ffffff",
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 15,
    marginTop: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
    alignItems: "center",
  },
  chartTitle: { fontSize: 20, fontWeight: "bold", textAlign: "center", marginBottom: 10, marginTop: 10 },
  pieRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-start", marginTop: -10 },
  legendBox: { marginLeft: -15 },
  legendItem: { flexDirection: "row", alignItems: "center", marginBottom: 5 },
  legendColor: { width: 13, height: 13, marginRight: 8, borderRadius: 8 },
  legendText: { fontSize: 12, color: "#333" },

  button: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  buttonText: { fontSize: 25, color: "#000", fontWeight: "bold" },

  historyButton: {
    marginTop: 15,
    width: 340,
    height: 50,
    backgroundColor: "#e0f7fa",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    elevation: 5,
    borderWidth: 1,
    borderColor: "#bfe8ef",
  },
  historyButtonText: { fontSize: 18, color: "#000000", fontWeight: "bold" },
});
