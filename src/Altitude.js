//環境
import React, { useState, useEffect } from 'react'; 
import { View, Text, StyleSheet, ImageBackground, TouchableOpacity } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback } from 'react';
import config from './config.json'; // 根據你的路徑調整
const apiUrl = `${config.api_url}:${config.port}`;

const backgroundImage = require('../assets/13.jpg');

export default function AltitudeApp({ navigation }) {
  const [altitude, setAltitude] = useState(null);
  const [temperature, setTemperature] = useState(null);
  const [pressure, setPressure] = useState(null);
  const [date, setDate] = useState(""); // 🔹 日期狀態（預設為空）

  // **📌 設置今天的日期**
  useEffect(() => {
    const today = new Date();
    const options = { weekday: "short", year: "numeric", month: "short", day: "numeric" };
    const formattedDate = today.toLocaleDateString("en-US", options); // 🔹 例如：Sat, Mar 23, 2025
    setDate(formattedDate);
  }, []);

  // **📌 從 API 獲取最新數據**
const fetchSensorData = async () => {
  try {
    const tempResponse = await fetch(`${apiUrl}/sensor-data/temperature/latest`);
    const tempData = await tempResponse.text();
    setTemperature(parseFloat(tempData.replace(/"/g, "")) || "N/A");

    const pressureResponse = await fetch(`${apiUrl}/sensor-data/pressure/latest`);
    const pressureData = await pressureResponse.text();
    setPressure(parseFloat(pressureData.replace(/"/g, "")) || "N/A");

    const altitudeResponse = await fetch(`${apiUrl}/sensor-data/altitude/latest`);
    const altitudeData = await altitudeResponse.text();
    setAltitude(parseFloat(altitudeData.replace(/"/g, "")) || "N/A");

    console.log("✅ API 數據獲取成功:", {
      temperature: tempData,
      pressure: pressureData,
      altitude: altitudeData,
    });
  } catch (error) {
    console.error("❌ 無法獲取數據:", error);
  }
};

// ✅ 用 useFocusEffect 控制抓資料（進入畫面開始，離開自動清除）
useFocusEffect(
  useCallback(() => {
    fetchSensorData(); // 進入畫面立即執行一次
    const interval = setInterval(fetchSensorData, 1000); // 每 1 秒更新
    return () => clearInterval(interval); // 離開畫面時清除
  }, [])
);
  

  return (
    <ImageBackground source={backgroundImage} style={styles.background}>
      <View style={styles.overlay} /> 
      <View style={styles.container}>
       <TouchableOpacity
          style={[styles.gpsbutton, { alignSelf: 'flex-start', marginBottom: 0 }]}
          onPress={() => navigation.navigate('GPS')}
        >
          <Text style={styles.gpsbuttonText}>GPS</Text>

        </TouchableOpacity>
        <Text style={styles.date}>{date}</Text> 
        <Text style={styles.temp}>{temperature !== null ? `${temperature}°C` : "Loading..."}</Text>
        <Text style={styles.pressureLabel}>Pressure</Text>
        <Text style={styles.pressure}>
          {pressure !== null ? `${pressure} hPa` : "Loading..."}
        </Text>
        <Text style={styles.heightText}>Height</Text>
        <Text style={styles.altitude}>
          {altitude !== null ? `${(altitude / 1000).toFixed(2)} km` : "Calculating..."}
        </Text>
        
        {/* 🔹 跳轉按鈕 */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity style={styles.button} onPress={() => navigation.navigate('ScorePage')}>
            <Ionicons name="chevron-forward" size={22} color="#000" />
          </TouchableOpacity>
        </View>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
    resizeMode: 'cover',
    justifyContent: 'center',
    padding: 20,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  container: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
    padding: 20,
  },
  date: {
    fontSize: 16,
    color: '#fff',
    marginBottom: 5,
    marginTop: 200,
  },
  temp: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 10,
  },
  pressureLabel: {
    fontSize: 16,
    color: '#fff',
    marginBottom: 5,
  },
  pressure: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 10,
  },
  altitude: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 10,
  },
  heightText: {
    fontSize: 16,
    color: '#fff',
    marginBottom: 5,
  },
  buttonContainer: {
    position: 'absolute',
    bottom: 50,
    left: 0,
    right: 20,
    alignItems: 'flex-end'
  },
  button: {
    backgroundColor: 'rgba(255, 255, 255, 0.62)',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
    bottom: -40,
    right: 0,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
    marginRight: 8,
  },
  gpsbutton: {
    backgroundColor: 'rgba(255, 255, 255, 0.8)', // 白色背景 + 透明度
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 25,
    flexDirection: 'row', // 🔹 讓文字與圖示水平排列
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5, // Android 陰影
    bottom: -180,      // 距離底部30可自行調整
    right: 0,       // 距離右邊20
    left:-7
  },
  gpsbuttonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
    marginRight: 8, // 🔹 讓箭頭與文字有間距
  },
});
