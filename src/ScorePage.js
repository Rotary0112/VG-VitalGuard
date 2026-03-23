import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ImageBackground,
  Alert,
} from "react-native";
import config from "./config.json";
import CircularProgress from "./components/CircularProgress";
import SaO2circle from "./components/SaO2circle";
import Heartcircle from "./components/Heartcircle";

const apiUrl = `${config.api_url}:${config.port}`;

export default function ScorePage({ navigation }) {
  const [averageScore, setAverageScore] = useState(0);
  const [spo2Score, setSpo2Score] = useState(0);
  const [heartRateScore, setHeartRateScore] = useState(0);

  useEffect(() => {
    const fetchScores = async () => {
      try {
        const [avgRes, spo2Res, hrRes] = await Promise.all([
          fetch(`${apiUrl}/predict/score/average`),
          fetch(`${apiUrl}/predict/score/spo2`),
          fetch(`${apiUrl}/predict/score/heart_rate`),
        ]);

        const avgData = await avgRes.json();
        const spo2Data = await spo2Res.json();
        const hrData = await hrRes.json();

        setAverageScore(avgData.average_score || 0);
        setSpo2Score(spo2Data.score || 0);
        setHeartRateScore(hrData.score || 0);
      } catch (error) {
        Alert.alert("錯誤", "無法取得健康評估數據，請稍後再試。");
        console.error("API 錯誤:", error);
      }
    };

    fetchScores();
  }, []);

  return (
    <ImageBackground
      source={require("../assets/50.jpg")}
      style={styles.container}
      resizeMode="cover"
    >
      <View style={styles.healthScoreContainer}>
        <Text style={styles.title}>🏥 健康評分</Text>
        <CircularProgress percentage={averageScore} />
      </View>

      <View style={styles.rowWrapper}>
        <View style={styles.circleContainer}>
          <Text style={styles.circleText}>血氧</Text>
          <SaO2circle percentage={spo2Score}/>
          <TouchableOpacity
            style={styles.analysisButton}
            onPress={() => navigation.navigate("SaO2Analysis")}
          >
            <Text style={styles.analysisButtonText}>分析</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.circleContainer}>
          <Text style={styles.circleText}>心率</Text>
          <Heartcircle percentage={heartRateScore} />
          <TouchableOpacity
            style={styles.analysisButton}
            onPress={() => navigation.navigate("HeartRateAnalysis")}
          >
            <Text style={styles.analysisButtonText}>分析</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ alignItems: 'center', width: '100%' }}>
        <TouchableOpacity
          style={styles.pdfButton}
          onPress={() => navigation.navigate("PdfPreviewScreen")}
        >
          <Text style={styles.pdfButtonText}>📄 PDF 分析報告</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.suggestionContainer}>
        <TouchableOpacity
          style={styles.historyButton}
          onPress={() => navigation.navigate("Report")}
        >
          <Text style={styles.historyButtonText}>血氧資訊</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.historyButton}
          onPress={() => navigation.navigate("BP")}
        >
          <Text style={styles.historyButtonText}>心律資訊</Text>
        </TouchableOpacity>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E0E0E0",
  },
  healthScoreContainer: {
    alignItems: "center",
    justifyContent: "flex-start", // ✅ 讓內容靠上對齊
    backgroundColor: "#fff",
    borderRadius: 15,
    paddingVertical: 10, 
    paddingHorizontal: 30,
    shadowColor: "#000",
    elevation: 8,
    width: "75%",
    marginTop: 5,
    height: 560, // ✅ 縮短高度
    marginBottom: 15, // ✅ 負值讓它更貼近血氧/心律
  },
  
  title: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#000",
    marginBottom: 10,
  },
  rowWrapper: {
    flexDirection: "row",
    justifyContent: "center", // ✅ 讓兩個 circle 靠近但不重疊
    alignItems: "center",
    width: "85%",
    position: "absolute",
    top: 270,  
    gap: 20, // ✅ 調整數值讓間距變小，但不重疊
  },
  
  
  circleContainer: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 15,
    paddingVertical: 15,
    paddingHorizontal: 20,
    width: "35%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 8,
    marginTop: 15,
  },
  circleText: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#000",
    marginBottom: 10,
  },
  analysisButton: {
    marginTop: 10,
    width: 50,
    height: 40,
    backgroundColor: "#014421",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  analysisButtonText: {
    fontSize: 12,
    color: "#fff",
    fontWeight: "bold",
  },
  suggestionContainer: {
    backgroundColor: "#fff",
    borderRadius: 15,
    paddingVertical: 15,
    paddingHorizontal: 25,
    width: "75%",
    marginTop: 5,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 8,
  },
  historyButton: {
  alignSelf: 'center', // 加這行 ✅
  marginTop: 5,
  width: 250,
  height: 50,
  backgroundColor: "#C1E1C1",
  borderRadius: 10,
  alignItems: "center",
  justifyContent: "center",
  elevation: 5,
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.2,
  shadowRadius: 4,
},
 historyButtonText: {
    fontSize: 18,
    color: "#000",
    fontWeight: "bold",
  },

  pdfButton: {
  alignSelf: 'center', // 加這行 ✅
  marginTop: -80,
  width: 240,
  height: 50,
  backgroundColor: "#C1E1C1",
  borderRadius: 10,
  alignItems: "center",
  justifyContent: "center",
  elevation: 5,
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.2,
  shadowRadius: 4,
},

  pdfButtonText: {
    fontSize: 18,
    color: "#000",
    fontWeight: "bold",
  },
  modalBackground: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContainer: {
    backgroundColor: "#fff",
    borderRadius: 15,
    padding: 25,
    width: "80%",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 15,
  },
  modalCloseButton: {
    marginTop: 20,
    backgroundColor: "#2196F3",
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  modalCloseText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
 

});