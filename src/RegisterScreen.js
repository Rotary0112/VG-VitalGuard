import React, { useState } from 'react'; 
import { View, StyleSheet, ImageBackground, TouchableOpacity, Image, Alert, Text, Modal, Pressable } from 'react-native';
import { Input, Button } from 'react-native-elements';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import config from "./config.json";


export default function RegisterScreen() {
  const navigation = useNavigation();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [profileImage, setProfileImage] = useState(null);

  const [isModalVisible, setIsModalVisible] = useState(false);
  
  const handleRegister = async () => {
  if (!email || !username || !password) {
    Alert.alert('註冊錯誤', '請填寫所有欄位!');
    return;
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    Alert.alert('Email 錯誤', '請輸入有效的 Email 地址!');
    return;
  }

  try {
    const response = await fetch(`${config.api_url}:${config.port}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, username, password, profileImage }),
    });
    const data = await response.json();

    if (!response.ok) {
      Alert.alert('註冊失敗', data.message || '發生錯誤');
    } else {
      Alert.alert('註冊成功', '請登入您的帳戶', [
        { text: 'OK', onPress: () => navigation.navigate('LoginScreen') },
      ]);
    }
  } catch (error) {
    Alert.alert('註冊失敗', '伺服器無法連線');
  }
};


  const selectImage = () => {
    setIsModalVisible(true);
  };

  const pickImage = async () => {
    setIsModalVisible(false);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });

    if (!result.canceled) {
      setProfileImage(result.assets[0].uri);
    }
  };

  const takePhoto = async () => {
    setIsModalVisible(false);
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissionResult.granted) {
      Alert.alert('權限被拒絕', '需要相機權限才能拍照。');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });

    if (!result.canceled) {
      setProfileImage(result.assets[0].uri);
    }
  };

  return (
    <ImageBackground
      source={require('../assets/Register/2.jpg')}
      style={styles.background}
    >
      <View style={styles.container}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>
              New{'\n'}Account
            </Text>
            <TouchableOpacity onPress={selectImage} style={styles.avatarContainer}>
              {profileImage ? (
                <Image source={{ uri: profileImage }} style={styles.avatar} />
              ) : (
                <Image source={require('../assets/Register/32.png')} style={styles.avatar} />
              )}
            </TouchableOpacity>
          </View>
          <Input
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            inputStyle={styles.inputStyle}
            leftIcon={<Image source={require('../assets/email.png')} style={styles.icon} />}
          />
          <Input
            placeholder="Username"
            value={username}
            onChangeText={setUsername}
            inputStyle={styles.inputStyle}
            leftIcon={<Image source={require('../assets/Username.png')} style={styles.icon} />}
          />
          <Input
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            inputStyle={styles.inputStyle}
            leftIcon={<Image source={require('../assets/Password.png')} style={styles.icon} />}
          />
          <Button title="Sign up" onPress={handleRegister} buttonStyle={styles.button} />
        </View>
      </View>

      {/* **Modal 選擇圖片方式** */}
      <Modal visible={isModalVisible} transparent animationType="slide">
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>選擇圖片來源</Text>
            <Pressable style={styles.modalButton} onPress={pickImage}>
              <Text style={styles.modalButtonText}>從相簿選擇</Text>
            </Pressable>
            <Pressable style={styles.modalButton} onPress={takePhoto}>
              <Text style={styles.modalButtonText}>拍照</Text>
            </Pressable>
            <Pressable style={[styles.modalButton, styles.cancelButton]} onPress={() => setIsModalVisible(false)}>
              <Text style={styles.modalButtonText}>取消</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ImageBackground>
  );
}


const styles = StyleSheet.create({
  
    icon: { 
      width: 20, // 設定較小的寬度
      height: 20, // 設定較小的高度
      marginRight: 10, // 確保文字不被圖片擠壓
      resizeMode: 'contain' // 確保圖片完整顯示
    },
  background: { flex: 1, resizeMode: 'cover' },
  container: { flex: 1, justifyContent: 'flex-end' },
  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    padding: 20,
    paddingBottom: 40,
    paddingTop: 70,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 40 },
  avatarContainer: { marginRight: 20 },
  avatar: { width: 80, height: 80, borderRadius: 40 },
  avatarPlaceholder: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 30, color: '#888' },
  title: { fontSize: 32, fontWeight: 'bold',marginLeft: 5},
  button: { backgroundColor: '#FF6B6B', borderRadius: 5, paddingVertical: 10, marginTop: 20 },

  // **Modal 樣式**
  modalContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalContent: { width: 300, backgroundColor: 'white', padding: 20, borderRadius: 10, alignItems: 'center' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 20 },
  modalButton: { width: '100%', padding: 10, alignItems: 'center', backgroundColor: '#FF6B6B', borderRadius: 5, marginBottom: 10 },
  modalButtonText: { color: 'white', fontSize: 16 },
  cancelButton: { backgroundColor: '#ccc' },
});
