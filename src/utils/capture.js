// src/utils/capture.js
import React from "react";
import { View } from "react-native";
import ViewShot from "react-native-view-shot";
import config from "../config.json";

export const API_URL = `${config.api_url}:${config.port}`;

/**
 * 只包住你要截圖的 UI；外層標題/按鈕不要放進來，就不會被截到
 * 預設輸出 PNG 的 base64（不含 data:image/... 前綴）
 */
export const CaptureBox = React.forwardRef(function CaptureBox(
  { children, style, shotOptions },
  ref
) {
  return (
    <ViewShot
      ref={ref}
      style={style}
      options={{
        format: "png",
        quality: 1,
        result: "base64", // 直接拿 base64，避免再用 FileSystem
        ...shotOptions,
      }}
    >
      <View pointerEvents="none">{children}</View>
    </ViewShot>
  );
});

/** 上傳 Base64 → PNG */
export async function uploadBase64Png(base64, filename) {
  if (!filename) throw new Error("filename is required");
  if (!base64 || base64.length < 1000) {
    throw new Error("base64 too short, capture not ready");
  }
  const url = `${API_URL}/upload-image/?filename=${encodeURIComponent(filename)}`;
  const body = JSON.stringify({ filename, image: base64 });

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status} ${text}`);
  }
  return res.json();
}

/** 先截圖，再上傳；內建重試 */
export async function captureAndUploadPNG(ref, filename, retries = 3, delayMs = 800) {
  for (let i = 0; i < retries; i++) {
    try {
      const base64 = await ref.current?.capture?.(); // 直接就是 base64（沒有 data:image 前綴）
      const json = await uploadBase64Png(base64, filename);
      console.log(`✅ 上傳成功: ${filename}`, json);
      return json;
    } catch (err) {
      console.warn(`⚠️ 截圖或上傳失敗（第 ${i + 1}/${retries} 次）：`, err?.message || err);
      if (i === retries - 1) throw new Error("截圖重試後仍失敗");
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}
