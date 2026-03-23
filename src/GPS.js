import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';
import { useNavigation } from '@react-navigation/native';

const leafletHTML = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta
    name="viewport"
    content="width=device-width, initial-scale=1.0, maximum-scale=1.0"
  />
  <link
    rel="stylesheet"
    href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
  />
  <style>
    html, body, #map { height: 100%; margin: 0; padding: 0; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    let map = L.map('map').setView([25.033964, 121.564468], 16);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 20,
      attribution: '© OpenStreetMap'
    }).addTo(map);

    let marker = null;
    let polyline = L.polyline([], { color: 'blue' }).addTo(map);

    // 接收 RN 傳進來的位置
    document.addEventListener('message', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.type === 'location' && data.coords) {
          const { latitude, longitude } = data.coords;
          if (!marker) {
            marker = L.marker([latitude, longitude]).addTo(map);
          } else {
            marker.setLatLng([latitude, longitude]);
          }
          polyline.addLatLng([latitude, longitude]);
          map.setView([latitude, longitude]);
        }
      } catch (err) {}
    });
  </script>
</body>
</html>
`;

export default function GPSCityScreen() {
  const navigation = useNavigation();
  const webRef = useRef(null);
  const [granted, setGranted] = useState(false);

  useEffect(() => {
    let sub;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('需要定位權限', '請到系統設定開啟位置權限');
        return;
      }
      setGranted(true);
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 5 },
        (loc) => {
          const msg = JSON.stringify({ type: 'location', coords: loc.coords });
          webRef.current?.postMessage(msg);
        }
      );
    })();

    return () => { sub?.remove?.(); };
  }, []);

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
        <Text style={styles.backButtonText}>← 返回</Text>
      </TouchableOpacity>

      {!granted ? (
        <View style={styles.center}><Text>正在取得定位權限…</Text></View>
      ) : (
        <WebView
          ref={webRef}
          originWhitelist={['*']}
          source={{ html: leafletHTML }}
          javaScriptEnabled
          domStorageEnabled
          onMessage={() => {}}
          style={styles.web}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  web: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  backButton: {
    position: 'absolute', top: 40, left: 30, zIndex: 2,
    backgroundColor: 'rgba(255,255,255,0.7)', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6,
  },
  backButtonText: { color: '#000', fontSize: 16, fontWeight: 'bold' },
});
