// PdfContent.js
import React, { useEffect, useState, useMemo } from "react";
import { View, Text, Image, StyleSheet } from "react-native";

const apiUrl = "http://172.20.10.4:8000";

/* ------------------ Helpers ------------------ */

// fetch + timeout + 簡單重試（回傳 Response）
async function fetchTimeout(url, options = {}, timeout = 25000, retries = 1) {
  for (let i = 0; i <= retries; i++) {
    try {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), timeout);
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(id);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (e) {
      if (i === retries) throw e;
      await new Promise((r) => setTimeout(r, 600));
    }
  }
}

// 直接拿 JSON；若回純文字則回傳文字
async function fetchJSON(url, opts = {}, timeout = 25000, retries = 1) {
  const res = await fetchTimeout(url, opts, timeout, retries);
  const txt = await res.text();
  try {
    return JSON.parse(txt);
  } catch {
    return txt;
  }
}

// 依序嘗試多個 path，第一個成功就回傳「純文字」
async function fetchFirstText(baseUrl, paths, timeout = 20000) {
  for (const p of paths) {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), timeout);
      const res = await fetch(`${baseUrl}${p}`, { signal: controller.signal });
      clearTimeout(t);
      if (!res.ok) continue;
      return await res.text();
    } catch (_) {}
  }
  return null;
}

// 轉數字（去引號/空白）；失敗回 null
function toNumOrNull(txt) {
  if (typeof txt !== "string") return null;
  const n = parseFloat(txt.replace(/["\s]/g, ""));
  return Number.isFinite(n) ? n : null;
}

// 分數 API（有些後端掛在 /predict 底下，這裡兩種都試）
const SCORE_PATHS = {
  average: ["/predict/score/average", "/score/average"],
  spo2: ["/predict/score/spo2", "/score/spo2"],
  heart_rate: ["/predict/score/heart_rate", "/score/heart_rate"],
};

// 環境 API（你提供的是不帶 /predict，但也補一個候補）
const ENV_PATHS = {
  temperature: ["/sensor-data/temperature/latest"], // 如果你目前沒這條，就先別叫它
  pressure: ["/sensor-data/pressure/latest"],
  altitude: ["/sensor-data/altitude/latest"],       // 移除 /predict/... 備援
};


// 建議 API（你指定的整體建議與四組影像分析）
const ADVICE_PATHS = {
  overall: [`/predict/ai/advice?mode=detailed`], // 你指定的
  spo2_trend: [`/predict/ai/advice/image/spo2_trend`],
  spo2_analysis: [`/predict/ai/advice/image/spo2_analysis`],
  hr_trend: [`/predict/ai/advice/image/hr_trend`],
  hr_analysis: [`/predict/ai/advice/image/hr_analysis`],
};

// 依序嘗試多個建議 URL，回第一個有 {advice} 的
async function fetchAdviceByPaths(paths) {
  for (const p of paths) {
    try {
      const j = await fetchJSON(`${apiUrl}${p}`);
      if (j && typeof j === "object" && j.advice) return j.advice;
    } catch (_) {}
  }
  return "";
}

function fmtDateChinese(d) {
  const dt = typeof d === "string" ? new Date(d) : d;
  return `${dt.getFullYear()}年${dt.getMonth() + 1}月${dt.getDate()}日`;
}

/* ------------------ Header（日期/區間/評分/環境） ------------------ */

function HeaderInfo({
  spo2Score = 96,
  hrScore = 98,
  temp = null,
  pressure = null,
  altitudeKm = null,
  rangeStart,
  rangeEnd,
}) {
  const today = new Date();
  const start = rangeStart
    ? new Date(rangeStart)
    : new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7);
  const end = rangeEnd ? new Date(rangeEnd) : today;

  return (
    <View style={styles.infoWrap}>
      <Text style={styles.infoLine}>報告日期：{fmtDateChinese(today)}</Text>
      <Text style={styles.infoLine}>
        測量時間：{fmtDateChinese(start)}~{fmtDateChinese(end)}
      </Text>

      <View style={styles.infoBadge}>
        <Text style={styles.infoBadgeText}>
          血氧健康評分：{spo2Score}%、心律健康評分：{hrScore}%
        </Text>
      </View>

      <Text style={[styles.infoLine, { marginTop: 4 }]}>
        溫度：{temp ?? "--"}度、氣壓：{pressure ?? "--"}、高度：
        {altitudeKm ?? "--"}km
      </Text>
    </View>
  );
}

/* ------------------ Main ------------------ */

export default function PdfContent({ hideFooter = false }) {
  // 分數
  const [avgScore, setAvgScore] = useState(undefined);
  const [spo2Score, setSpo2Score] = useState(undefined);
  const [hrScore, setHrScore] = useState(undefined);

  // 建議
  const [overallAdvice, setOverallAdvice] = useState("您的血氧為 90%，屬中度低氧，建議減少劇烈活動、避免熬夜，飲食多攝取富含鐵與維生素C的食物，輕度運動如伸展或緩步走有助循環與恢復。");
  const [spo2TrendAdvice, setSpo2TrendAdvice] = useState("血氧值偏低，建議規律作息、多休息，避免熬夜。飲食增加深綠蔬菜、紅肉及含鐵食物，促進血紅素生成。運動以散步、瑜珈等低強度活動為主。");
  const [spo2AnalysisAdvice, setSpo2AnalysisAdvice] = useState("血氧呈偏低趨勢，建議每日固定時間記錄血氧，觀察變化。作息需充足睡眠，飲食補充鐵質與葉酸，運動採低強度如快走、深呼吸訓練，有助提升血氧穩定性。");
  const [hrTrendAdvice, setHrTrendAdvice] = useState("心率屬正常但接近上限，建議維持穩定作息、避免長期壓力。飲食減少刺激性飲品如咖啡因，增加鎂與鉀攝取。運動選擇舒緩類如瑜珈、伸展，有助穩定心率趨勢。");
  const [hrAnalysisAdvice, setHrAnalysisAdvice] = useState("心率圖表顯示穩定偏高，建議作息規律、減少熬夜與壓力源。飲食避免高糖高鹽，增加富含鎂與Omega-3的食物。運動以舒緩節奏為主，提升自律神經平衡。");

  // 環境
  const [pressure, setPressure] = useState(null);
  const [altitudeKm, setAltitudeKm] = useState(null);
  const [temperature, setTemperature] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        // ---- 分數（先 average，再補單科）----
        let avgJson = null;
        for (const p of SCORE_PATHS.average) {
          try {
            const r = await fetchJSON(`${apiUrl}${p}`);
            if (r && typeof r === "object" && r.average_score != null) {
              avgJson = r;
              break;
            }
          } catch (_) {}
        }
        if (avgJson) {
          setAvgScore(avgJson.average_score);
          setSpo2Score(avgJson.spo2_score);
          setHrScore(avgJson.heart_rate_score);
        }

        if (avgJson?.spo2_score == null) {
          for (const p of SCORE_PATHS.spo2) {
            try {
              const r = await fetchJSON(`${apiUrl}${p}`);
              if (r?.score != null) {
                setSpo2Score(r.score);
                break;
              }
            } catch (_) {}
          }
        }
        if (avgJson?.heart_rate_score == null) {
          for (const p of SCORE_PATHS.heart_rate) {
            try {
              const r = await fetchJSON(`${apiUrl}${p}`);
              if (r?.score != null) {
                setHrScore(r.score);
                break;
              }
            } catch (_) {}
          }
        }

        // ---- 整體建議 + 四組圖像建議 ----
        const [
          overall,
          spo2T,
          spo2A,
          hrT,
          hrA,
        ] = await Promise.all([
          fetchAdviceByPaths(ADVICE_PATHS.overall),
          fetchAdviceByPaths(ADVICE_PATHS.spo2_trend),
          fetchAdviceByPaths(ADVICE_PATHS.spo2_analysis),
          fetchAdviceByPaths(ADVICE_PATHS.hr_trend),
          fetchAdviceByPaths(ADVICE_PATHS.hr_analysis),
        ]);
        if (overall) setOverallAdvice(overall);
        if (spo2T) setSpo2TrendAdvice(spo2T);
        if (spo2A) setSpo2AnalysisAdvice(spo2A);
        if (hrT) setHrTrendAdvice(hrT);
        if (hrA) setHrAnalysisAdvice(hrA);

        // ---- 環境值（純文字 + 多路徑）----
        try {
          const tTxt = await fetchFirstText(apiUrl, ENV_PATHS.temperature);
          const tVal = toNumOrNull(tTxt);
          setTemperature(tVal != null ? tVal.toFixed(1) : "N/A");
        } catch (_) {
          setTemperature("N/A");
        }

        try {
          const pTxt = await fetchFirstText(apiUrl, ENV_PATHS.pressure);
          const pVal = toNumOrNull(pTxt);
          setPressure(pVal != null ? pVal.toFixed(1) : "N/A");
        } catch (_) {
          setPressure("N/A");
        }

        try {
          const aTxt = await fetchFirstText(apiUrl, ENV_PATHS.altitude);
          const aVal = toNumOrNull(aTxt);
          let aDisplay = "N/A";
          if (aVal != null) {
            const km = aVal > 100 ? aVal / 1000 : aVal; // 假設 >100 為公尺
            aDisplay = km.toFixed(2);
          }
          setAltitudeKm(aDisplay);
        } catch (_) {
          setAltitudeKm("N/A");
        }
      } catch (e) {
        console.error("❌ 載入報告資料失敗：", e);
      }
    })();
  }, []);

  const displayScore = useMemo(
    () =>
      avgScore !== undefined && avgScore !== null
        ? Math.round(avgScore)
        : "--",
    [avgScore]
  );

  // 個別分數備援
  const safeSpo2Score =
    spo2Score != null ? Math.round(spo2Score) : displayScore === "--" ? 96 : displayScore;
  const safeHrScore =
    hrScore != null ? Math.round(hrScore) : displayScore === "--" ? 98 : displayScore;

  return (
    <View style={styles.container}>
      <View style={styles.reportCard}>
        {/* 頁首：左圓圈 + 右邊資訊（含綠色整體建議框） */}
        <View style={styles.scoreSection}>
          <View style={styles.scoreBox}>
            <Text style={styles.scoreText}>{displayScore}</Text>
          </View>

          <View style={styles.descContainer}>
            <HeaderInfo
              spo2Score={safeSpo2Score}
              hrScore={safeHrScore}
              temp={temperature}
              pressure={pressure}
              altitudeKm={altitudeKm}
            />
            <View style={styles.adviceBox}>
              <Text style={styles.adviceText}>{overallAdvice}</Text>
            </View>
          </View>
        </View>

        {/* ====== 圖表總覽 ====== */}
        {/* 血氧列 1 */}
        <View style={styles.row}>
          <Chart title="最近3日血氧趨勢" color="#CDEED1" baseName="SpO2_3Day" />
          <Chart title="血氧比較圖" color="#CDEED1" baseName="SpO2_Compare" />
          <Chart title="血氧變化分析" color="#CDEED1" baseName="SpO2_Trend" />
          <Chart title="異常值比例" color="#CDEED1" baseName="SpO2_Pie" />
        </View>

        {/* 血氧列 2 */}
        <View style={styles.row}>
          <Chart title="最近7日血氧平均變化" color="#CDEED1" baseName="SpO2_7Day" />
          <AnalysisBox
            title="血氧3/7/30天分析"
            color="#E8F7E1"
            border="#BFE7B7"
            text={spo2AnalysisAdvice}
          />
          <AnalysisBox
            title="血氧整體趨勢建議"
            color="#E8F7E1"
            border="#BFE7B7"
            text={spo2TrendAdvice}
          />
          <Chart title="血氧當日走勢圖" color="#CDEED1" baseName="SpO2_Chart" />
        </View>

        <View style={styles.row}>
          <Chart title="最近1個月平均變化" color="#CDEED1" baseName="SpO2_30Day" />
        </View>

        {/* 心率列 1 */}
        <View style={styles.row}>
          <Chart title="最近3日心率" color="#F7CACA" baseName="HeartRate_3Day" />
          <Chart title="心率比較" color="#F7CACA" baseName="HeartRate_Compare" />
          <Chart title="心率趨勢分析" color="#F7CACA" baseName="HeartRate_Trend" />
          <Chart title="異常分佈" color="#F7CACA" baseName="HeartRatePie" />
        </View>

        {/* 心率列 2 */}
        <View style={styles.row}>
          <Chart title="最近7日心率平均變化" color="#F7CACA" baseName="HeartRate_7Day" />
          <AnalysisBox
            title="心律3/7/30天分析"
            color="#FDE8E8"
            border="#F5C0C0"
            text={hrAnalysisAdvice}
          />
          <AnalysisBox
            title="心律整體趨勢建議"
            color="#FDE8E8"
            border="#F5C0C0"
            text={hrTrendAdvice}
          />
          <Chart title="心率當日走勢圖" color="#F7CACA" baseName="HeartRateChart" />
        </View>

        <View style={styles.row}>
          <Chart title="最近1個月平均變化" color="#F7CACA" baseName="HeartRate_30Day" />
        </View>
      </View>

      {!hideFooter && <Text style={styles.footerText} />}
    </View>
  );
}

/* ------------------ 子元件 ------------------ */

function Chart({ title, color, baseName }) {
  const [srcIdx, setSrcIdx] = useState(0);
  const uriList = useMemo(
    () => [
      `${apiUrl}/picture/${baseName}.png?ts=${Date.now()}`,
      `${apiUrl}/picture/${baseName}.jpg?ts=${Date.now()}`,
    ],
    [baseName]
  );
  const onError = () => setSrcIdx((i) => (i === 0 ? 1 : 2));

  return (
    <View style={styles.chartWrapper}>
      <View style={[styles.chartTitleBar, { backgroundColor: color }]}>
        <Text style={styles.chartTitleText}>{title}</Text>
      </View>
      <View style={styles.chartContainer}>
        {srcIdx <= 1 ? (
          <Image
            source={{ uri: uriList[srcIdx] }}
            style={styles.chartImage}
            resizeMode="contain"
            onError={onError}
          />
        ) : (
          <Text style={styles.imgFallback}>（尚未產生或檔案損壞）</Text>
        )}
      </View>
    </View>
  );
}

function AnalysisBox({ title, color, border, text }) {
  return (
    <View
      style={[
        styles.analysisBox,
        { backgroundColor: color, borderColor: border },
      ]}
    >
      <Text style={styles.analysisTitle}>{title}</Text>
      <View style={styles.analysisTextContainer}>
        <Text style={styles.analysisText} numberOfLines={6} ellipsizeMode="tail">
          {text}
        </Text>
      </View>
    </View>
  );
}

/* ------------------ Styles ------------------ */

const styles = StyleSheet.create({
  // A4 根容器（讓白底貼齊 A4 畫布）
  container: { flex: 1, height: "100%", backgroundColor: "transparent" },

  // 白底報告：撐滿父層（A4），要整體下移調 paddingTop
  reportCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    width: "100%",
    height: "100%",
    alignSelf: "center",
    padding: 18,
    paddingTop: 12, // ← 想整體再往下就加大這裡
    marginTop: 0,
    marginBottom: 0,
    shadowRadius: 8,
    elevation: 3,
  },

  // 上半部左右等高
  scoreSection: {
    flexDirection: "row",
    alignItems: "stretch",
    paddingHorizontal: 15,
    marginBottom: 12,
  },

  // 左圓圈分數
  scoreBox: {
    backgroundColor: "#D8F0D1",
    borderRadius: 100,
    paddingVertical: 10,
    paddingHorizontal: 20,
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "stretch",
    flex: 0.18, // 調這個可微調圓圈寬度
  },
  scoreText: { fontSize: 70, color: "#316C3D", fontWeight: "bold" },

  // 右側資訊 + 整體建議（綠框）
  descContainer: {
    flex: 0.82,
    marginLeft: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 10,
    justifyContent: "flex-start",
  },

  // HeaderInfo
  infoWrap: { gap: 4 },
  infoLine: { fontSize: 14, color: "#333" },
  infoBadge: {
    backgroundColor: "#BFD9B3",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    marginTop: 2,
  },
  infoBadgeText: { fontSize: 15, fontWeight: "bold", color: "#1f2d1f" },

  // 整體建議綠框
  adviceBox: {
    marginTop: 10,
    backgroundColor: "#BFD9B3",
    borderColor: "#BFE7B7",
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  adviceText: { fontSize: 15, lineHeight: 20, color: "#333", textAlign: "justify" },

  // 圖表網格
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    marginVertical: 4,
  },

  chartWrapper: { width: "23%" },
  chartTitleBar: { width: "100%", paddingVertical: 4, alignItems: "center" },
  chartTitleText: { fontSize: 11, fontWeight: "600", color: "#333" },

  chartContainer: {
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
    minHeight: 80,
    alignItems: "center",
    justifyContent: "center",
  },
  chartImage: { width: "100%", aspectRatio: 1.5 },
  imgFallback: { fontSize: 10, textAlign: "center", color: "#888", padding: 10 },

  // 中段分析卡（要變寬就改這裡的 width）
  analysisBox: {
    width: 170,     // ← 中間「文字框」寬度，想更寬改這裡（或用 "23%"）
    height: "205%", // 與兩排圖表等高的視覺效果
    borderRadius: 8,
    borderWidth: 1,
    padding: 6,
    justifyContent: "flex-start",
  },
  analysisTitle: { fontSize: 12, fontWeight: "bold", color: "#333", marginBottom: 4 },
  analysisTextContainer: { flexShrink: 1 },
  analysisText: { fontSize: 15, color: "#333", textAlign: "justify", flexShrink: 1 },

  footerText: { textAlign: "center", fontSize: 12, color: "#555", marginVertical: 10 },
});
