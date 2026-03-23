// PdfPreviewScreen.js  —— 純 JS 版（無 TypeScript 註解）
import React, { useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Alert,
  TouchableOpacity,
  ImageBackground,
  Dimensions,
  SafeAreaView,
  ScrollView,
} from "react-native";
import ViewShot from "react-native-view-shot";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import PdfContent from "./pdfcontent";

// A4 in CSS px (96dpi)
const A4_WIDTH_PX = 794;   // 8.27in * 96
const A4_HEIGHT_PX = 1123; // 11.69in * 96
const A4_HEIGHT_PRINT = A4_HEIGHT_PX -50;
const screenWidth = Dimensions.get("window").width;

export default function PdfPreviewScreen() {
  const viewShotRef = useRef(null);
  const [isLoadingPdf, setIsLoadingPdf] = useState(false);
  const [ready, setReady] = useState(false); // FittingCanvas 回報「已量完並縮放」

  const wait = (ms) => new Promise((res) => setTimeout(res, ms));

  const generateAndSharePdf = async () => {
    try {
      if (!ready) {
        Alert.alert("提示", "內容還在排版，請稍候 1 秒再試。");
        return;
      }
      setIsLoadingPdf(true);

      // 等縮放完成
      await wait(200);

      // 2x 像素擷取，確保清晰
      const scaleFactor = 2;
      const base64 = await viewShotRef.current?.capture?.({
        format: "png",
        quality: 1.0,
        result: "base64",
        width: A4_WIDTH_PX * scaleFactor,
        height: A4_HEIGHT_PX * scaleFactor,
      });
      if (!base64) throw new Error("擷取失敗");

      const html = `
  <html>
    <head>
      <meta charset="utf-8" />
      <style>
        @page {
          size: ${A4_WIDTH_PX}px ${A4_HEIGHT_PRINT}px;
          margin: 0;
        }
        html, body {
          margin: 0;
          padding: 0;
          background: #fff;
          width: ${A4_WIDTH_PX}px;
          height: ${A4_HEIGHT_PRINT}px;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        /* 單頁容器，嚴禁自動分頁 */
        .page {
          width: ${A4_WIDTH_PX}px;
          height: ${A4_HEIGHT_PRINT}px;
          overflow: hidden;
          page-break-before: avoid;
          page-break-after: avoid;
          page-break-inside: avoid;
        }
        /* 圖片完全填滿單頁，無邊距 */
        .page > img {
          display: block;
          width: ${A4_WIDTH_PX}px;
          height: ${A4_HEIGHT_PRINT}px;
          object-fit: fill;
          border: 0;
          margin: 0;
          padding: 0;
          page-break-inside: avoid;
        }
      </style>
    </head>
    <body>
      <div class="page">
        <img src="data:image/png;base64,${base64}" />
      </div>
    </body>
  </html>
`;

      const ts = new Date().toISOString().replace(/[-:T]/g, "_").split(".")[0];
      const { uri } = await Print.printToFileAsync({
        html,
        fileName: `HealthReport_${ts}.pdf`,
      });
      await Sharing.shareAsync(uri, { mimeType: "application/pdf" });
    } catch (e) {
      Alert.alert("錯誤", "PDF 匯出失敗：" + (e?.message ?? String(e)));
    } finally {
      setIsLoadingPdf(false);
    }
  };

  // 螢幕上的 A4 預覽（等比例顯示）
  const a4PreviewWidth = screenWidth * 0.9;
  const a4PreviewHeight = a4PreviewWidth * (A4_HEIGHT_PX / A4_WIDTH_PX);

  return (
    <ImageBackground
      source={require("../assets/12.jpg")}
      style={styles.container}
      resizeMode="cover"
    >
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.mainScrollContent}>
          <Text style={styles.sectionTitle}>您的健康報告預覽</Text>

          {/* 預覽用 A4 白紙 */}
          <View
            style={[
              styles.a4Wrapper,
              { width: a4PreviewWidth, height: a4PreviewHeight },
            ]}
          >
            <View
              style={{
                width: A4_WIDTH_PX,
                height: A4_HEIGHT_PX,
                transform: [{ scale: a4PreviewWidth / A4_WIDTH_PX }],
              }}
            >
              {/* 預覽內容（與輸出一致） */}
              <FittingCanvas onReady={setReady}>
                <PdfContent /* 盡量不要在 PdfContent 內用 ScrollView */ />
              </FittingCanvas>
            </View>
          </View>

          <Text style={styles.footerText}>
            此報告僅供參考，不應用於診斷或治療。如有任何健康疑慮，請諮詢專業醫療人員。
          </Text>

          <TouchableOpacity
            style={[styles.shareButton, isLoadingPdf && styles.shareButtonDisabled]}
            onPress={generateAndSharePdf}
            disabled={isLoadingPdf}
          >
            <Text style={styles.shareButtonText}>
              {isLoadingPdf ? "生成中..." : "📥 下載健康報告 (PDF)"}
            </Text>
          </TouchableOpacity>

          {/* 隱藏 A4 畫布：把內容等比縮到 A4 內，再截圖 */}
          <View
            style={{
              width: A4_WIDTH_PX,
              height: A4_HEIGHT_PX,
              position: "absolute",
              left: -9999,
              top: -9999,
              backgroundColor: "#fff",
            }}
          >
            <ViewShot
              ref={viewShotRef}
              options={{
                format: "png",
                quality: 1.0,
                result: "base64",
                width: A4_WIDTH_PX,
                height: A4_HEIGHT_PX,
              }}
            >
              <View
                style={{
                  width: A4_WIDTH_PX,
                  height: A4_HEIGHT_PX,
                  backgroundColor: "#fff",
                }}
              >
                <FittingCanvas onReady={setReady}>
                  <PdfContent hideFooter />
                </FittingCanvas>
              </View>
            </ViewShot>
          </View>
        </ScrollView>
      </SafeAreaView>
    </ImageBackground>
  );
}

/**
 * FittingCanvas（純 JS）
 * - 先渲染一次子內容取得自然尺寸
 * - 自動等比縮小到 794×1123 內
 * - 完成後呼叫 onReady(true)
 */
function FittingCanvas({ children, onReady }) {
  const [measured, setMeasured] = useState(null);
  const [scale, setScale] = useState(1);

  return (
    <View
      style={{
        width: A4_WIDTH_PX,
        height: A4_HEIGHT_PX,
        overflow: "hidden",
        alignItems: "flex-start",
        justifyContent: "flex-start",
      }}
    >
      {/* 隱形量尺寸 */}
      {!measured && (
        <View
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            const w = Math.max(1, width || 0);
            const h = Math.max(1, height || 0);
            const s = Math.min(A4_WIDTH_PX / w, A4_HEIGHT_PX / h, 1);
            setMeasured({ w, h });
            setScale(s);
            onReady && onReady(true);
          }}
          style={{ position: "absolute", opacity: 0 }}
        >
          <View>{children}</View>
        </View>
      )}

      {/* 顯示用（等比縮小後） */}
      {measured && (
        <View style={{ transform: [{ scale }] }}>
          <View style={{ width: measured.w, height: measured.h }}>{children}</View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  mainScrollContent: { flexGrow: 1, alignItems: "center", paddingBottom: 30 },
  sectionTitle: { fontSize: 20, fontWeight: "bold", marginVertical: 15, color: "#333" },
  a4Wrapper: {
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  footerText: {
    textAlign: "center",
    fontSize: 12,
    color: "#444",
    marginTop: 15,
    marginHorizontal: 20,
    lineHeight: 18,
  },
  shareButton: {
    backgroundColor: "#93C572",
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 25,
  },
  shareButtonText: { color: "white", fontSize: 16, fontWeight: "bold" },
  shareButtonDisabled: { opacity: 0.6 },
});
