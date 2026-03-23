import React from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import { VictoryChart, VictoryLine, VictoryAxis, VictoryTheme } from 'victory-native';

export default function HeartRateHistoryScreen({ route }) {
  // 獲取從 HeartRateGraph 傳遞過來的歷史數據
  const { historyData } = route.params || { historyData: [] };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>心律歷史數據</Text>

      {/* 折線圖顯示歷史數據 */}
      <View style={styles.chartContainer}>
        <VictoryChart 
          theme={VictoryTheme.material} 
          domain={{ x: [0, historyData.length], y: [0, 220] }} 
          padding={{ top: 20, bottom: 50, left: 60, right: 30 }} 
          domainPadding={{ x: [20, 0] }} 
        >
          <VictoryAxis 
            tickFormat={(t) => `T${t}`} // 時間戳顯示為 T0, T1, T2, ...
            style={{
              axis: { stroke: "#666" },
              tickLabels: { fontSize: 12, padding: 5, fontWeight: "bold" },
              grid: { stroke: "#DDD", strokeDasharray: "4,4" }
            }} 
          />
          <VictoryAxis 
            dependentAxis 
            tickValues={[0, 60, 100, 220]} 
            tickFormat={(t) => t} 
            style={{
              axis: { stroke: "#A9A9A9" },
              tickLabels: { fontSize: 12, padding: 5, fontWeight: "bold" },
              grid: { stroke: "#D3D3D3", strokeDasharray: "4, 4" },
            }}
          />
          <VictoryLine 
            data={historyData} 
            style={{ data: { stroke: "#4caf50", strokeWidth: 3 } }} 
          />
        </VictoryChart>
      </View>

      {/* 列表顯示心率數據 */}
      <FlatList
        data={historyData}
        keyExtractor={(item, index) => index.toString()}
        renderItem={({ item, index }) => (
          <Text style={styles.historyItem}>時間: T{index}, BPM: {item.y}</Text>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: "#ffffff" },
  title: { fontSize: 24, fontWeight: "bold", color: "#d96a6a", marginBottom: 10 },
  chartContainer: { marginBottom: 20, backgroundColor: "#ffffff", borderRadius: 16, padding: 10, elevation: 3 },
  historyItem: { fontSize: 18, color: "#333", marginVertical: 5 },
});
