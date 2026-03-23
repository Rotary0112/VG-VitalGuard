import React, { useState } from 'react';
import config from './config.json';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  SafeAreaView,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import Slider from '@react-native-community/slider';
import * as DocumentPicker from 'expo-document-picker';

const apiUrl = `${config.api_url}:${config.port}`;

const maleImage = require('../assets/input/5.png');
const femaleImage = require('../assets/input/6.png');

export default function PersonalInfo({ navigation }) {
  const [age, setAge] = useState('18');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [gender, setGender] = useState('');
  const [spo2, setSpo2] = useState('');
  const [heartRate, setHeartRate] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const sendDataToBackend = async () => {
    try {
      const timestamp = new Date().toISOString();
      const payload = {
        gender: gender === '男' ? 'male' : 'female',
        age: parseInt(age),
        height: parseFloat(height),
        weight: parseFloat(weight),
        spo2: parseFloat(spo2),
        heart_rate: parseFloat(heartRate),
        timestamp: timestamp
      };

      const response = await fetch(`${apiUrl}/personal_info/manual_upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await response.text();
      console.log('✅ 個別資料傳送成功:', result);
      Alert.alert('傳送成功', '個人資料已成功送出！');
      navigation.navigate('ScorePage');
    } catch (error) {
      console.error('❌ 個別資料傳送失敗:', error);
      Alert.alert('傳送失敗', '個人資料傳送失敗！');
    }
  };

  const uploadCsvFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'text/csv',
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.length) {
        Alert.alert('選取失敗', '您未選擇任何檔案或取消了選取。');
        return;
      }

      setIsUploading(true);
      const file = result.assets[0];

      const formData = new FormData();
      formData.append('file', {
        uri: file.uri,
        name: file.name || 'upload.csv',
        type: 'text/csv',
      });

      const response = await fetch(`${apiUrl}/personal_info/csv_upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/form-data' },
        body: formData
      });

      const resultText = await response.text();
      console.log('✅ CSV 傳送成功:', resultText);

      setIsUploading(false);
      if (response.ok) {
        Alert.alert('CSV 傳送成功', 'CSV 檔案已成功上傳！', [
          { text: '確定', onPress: () => navigation.navigate('ScorePage') }
        ]);
      } else {
        throw new Error(resultText);
      }
    } catch (error) {
      console.error('❌ CSV 傳送失敗:', error);
      setIsUploading(false);
      Alert.alert('CSV 傳送失敗', '檔案格式錯誤或網路問題，請重新上傳。');
    }
  };

  return (
    <View style={styles.background}>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          <View style={styles.formContainer}>
            <Text style={styles.header}>完善資料</Text>

            <View style={styles.sliderSection}>
              <Text style={styles.subHeader}>1. 性別</Text>
              <View style={styles.genderButtonsContainer}>
                <TouchableOpacity
                  style={[styles.genderImageWrapper, gender === '女' && styles.genderSelectedWrapper]}
                  onPress={() => setGender('女')}
                >
                  <Image source={maleImage} style={styles.genderImage} resizeMode="contain" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.genderImageWrapper, gender === '男' && styles.genderSelectedWrapper]}
                  onPress={() => setGender('男')}
                >
                  <Image source={femaleImage} style={styles.genderImage} resizeMode="contain" />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.sliderSection}>
              <Text style={styles.subHeader}>2. 年齡</Text>
              <Slider
                style={{ width: '100%', height: 40 }}
                minimumValue={0}
                maximumValue={100}
                step={1}
                value={parseInt(age)}
                minimumTrackTintColor="#6eaa5e"
                maximumTrackTintColor="#ddd"
                thumbTintColor="#6eaa5e"
                onValueChange={(value) => setAge(String(value))}
              />
              <Text style={styles.ageValue}>{age} 歲</Text>
            </View>

            <View style={styles.sliderSection}>
              <Text style={styles.subHeader}>3. 身高（cm）</Text>
              <TextInput
                style={styles.underlineInput}
                placeholder="請輸入身高"
                placeholderTextColor="#777"
                value={height}
                onChangeText={setHeight}
                keyboardType="numeric"
              />
            </View>

            <View style={styles.sliderSection}>
              <Text style={styles.subHeader}>4. 體重（kg）</Text>
              <TextInput
                style={styles.underlineInput}
                placeholder="請輸入體重"
                placeholderTextColor="#777"
                value={weight}
                onChangeText={setWeight}
                keyboardType="numeric"
              />
            </View>
          </View>

          <View style={styles.sliderSection}>
            <TouchableOpacity style={styles.button} onPress={sendDataToBackend}>
              <Text style={styles.buttonText}>提交個人資料</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.button} onPress={uploadCsvFile}>
              <Text style={styles.buttonText}>上傳CSV檔案</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.button} onPress={() => navigation.navigate('Altitude')}>
              <Text style={styles.buttonText}>查看海拔與心律分析</Text>
            </TouchableOpacity>

            {isUploading && (
              <Text style={{ textAlign: 'center', marginTop: 10, color: '#666' }}>🔄 上傳中...</Text>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: '#d4f5dc' },
  header: {
    fontSize: 24,
    fontWeight: '800',
    color: '#222',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  formContainer: {
    width: '90%',
    alignSelf: 'center',
    backgroundColor: '#fff',
    padding: 10,
    borderRadius: 10,
    marginTop: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 5,
  },
  extraContainer: {
    width: '90%',
    alignSelf: 'center',
    backgroundColor: '#fff',
    padding: 10,
    borderRadius: 10,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 5,
  },
  subHeader: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
    marginLeft: 10,
  },
  genderButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 10,
  },
  genderImageWrapper: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#e0e0e0',
    borderWidth: 0,
  },
  genderSelectedWrapper: {
    borderWidth: 3,
    borderColor: '#6eaa5e',
  },
  genderImage: {
    width: 70,
    height: 70,
  },
  sliderSection: {
    width: '90%',
    alignSelf: 'center',
    marginBottom: 20,
  },
  ageValue: {
    textAlign: 'center',
    fontSize: 16,
    color: '#333',
    marginTop: 5,
  },
  underlineInput: {
    width: '100%',
    height: 40,
    fontSize: 16,
    color: '#000',
    borderBottomWidth: 1.5,
    borderBottomColor: '#000',
    paddingHorizontal: 5,
  },
  button: {
    backgroundColor: '#6eaa5e',
    width: '100%',
    alignSelf: 'center',
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    paddingHorizontal: 12,
    borderRadius: 5,
    alignItems: 'center',
    marginTop: 5,
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
  },
});
