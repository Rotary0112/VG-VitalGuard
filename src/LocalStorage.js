import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "sensor_fallback_data";
const MAX_ENTRIES = 100;

// 儲存單筆資料（最多保留100筆）
export const storeSensorData = async (data) => {
  try {
    const existingRaw = await AsyncStorage.getItem(KEY);
    let existing = existingRaw ? JSON.parse(existingRaw) : [];
    existing.push(data);

    if (existing.length > MAX_ENTRIES) {
      existing = existing.slice(existing.length - MAX_ENTRIES);
    }

    await AsyncStorage.setItem(KEY, JSON.stringify(existing));
  } catch (error) {
    console.error("❌ 儲存備援資料失敗:", error);
  }
};

// 批次儲存資料（雲端抓下來整批備援）
export const storeSensorDataBatch = async (dataArray) => {
  try {
    const existingRaw = await AsyncStorage.getItem(KEY);
    let existing = existingRaw ? JSON.parse(existingRaw) : [];

    const all = [...existing, ...dataArray];
    const uniqueMap = new Map();
    all.forEach(item => {
      if (item.timestamp) uniqueMap.set(item.timestamp, item);
    });

    let deduped = Array.from(uniqueMap.values());
    if (deduped.length > MAX_ENTRIES) {
      deduped = deduped.slice(deduped.length - MAX_ENTRIES);
    }

    await AsyncStorage.setItem(KEY, JSON.stringify(deduped));
  } catch (error) {
    console.error("❌ 批次儲存備援資料失敗:", error);
  }
};

// 取得最新一筆資料
export const getLatestSensorData = async () => {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const data = raw ? JSON.parse(raw) : [];
    return data.length > 0 ? data[data.length - 1] : null;
  } catch (error) {
    console.error("❌ 取得最新資料失敗:", error);
    return null;
  }
};

// 取得全部資料
export const getAllSensorData = async () => {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (error) {
    console.error("❌ 取得所有資料失敗:", error);
    return [];
  }
};

// 依照日期取得某天資料
export const getSensorDataByDate = async (targetDate = new Date()) => {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const all = raw ? JSON.parse(raw) : [];

    const targetStr = new Date(targetDate).toISOString().split("T")[0];
    return all.filter(item => {
      const itemDate = new Date(item.timestamp).toISOString().split("T")[0];
      return itemDate === targetStr;
    });
  } catch (error) {
    console.error("❌ 依日期取得資料失敗:", error);
    return [];
  }
};
