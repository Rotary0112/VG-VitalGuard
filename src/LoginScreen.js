import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, Alert, ImageBackground, Image, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Input, Button } from 'react-native-elements';
import config from "./config.json";
export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    const loadStoredData = async () => {
      try {
        const storedEmail = await AsyncStorage.getItem('lastRegisteredEmail');
        const storedPassword = await AsyncStorage.getItem('lastRegisteredPassword');
        if (storedEmail) setEmail(storedEmail);
        if (storedPassword) setPassword(storedPassword);
      } catch (error) {
        console.error('❌ 讀取錯誤:', error);
      }
    };
    loadStoredData();
  }, []);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('錯誤', '請輸入 Email 和 Password');
      return;
    }

    try {
      const response = await fetch(`${config.api_url}:${config.port}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();

      if (response.ok && data.email) {
        await AsyncStorage.setItem('currentUserEmail', data.email);
        await AsyncStorage.setItem('currentUserName', data.username);
        Alert.alert('登入成功');
        navigation.replace('PersonalInfo');
      } else {
        Alert.alert('登入失敗', data.detail || '帳號或密碼錯誤');
      }
    } catch (error) {
      console.error('❌ 登入錯誤:', error);
      Alert.alert('登入失敗', '伺服器連線失敗');
    }
  };

  return (
    <ImageBackground source={require('../assets/11.jpg')} style={styles.background}>
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>Sign In</Text>
          <Input
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            inputStyle={styles.inputStyle}
            leftIcon={<Image source={require('../assets/email.png')} style={styles.icon} />}
            containerStyle={styles.emailInputContainer}
          />
          <Input
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            inputStyle={styles.inputStyle}
            leftIcon={<Image source={require('../assets/Password.png')} style={styles.icon} />}
            containerStyle={styles.inputContainer}
          />
          <Button title="LOGIN" onPress={handleLogin} buttonStyle={styles.loginButton} />
          <TouchableOpacity onPress={() => navigation.navigate('RegisterScreen')}>
            <Text style={styles.registerText}>Register</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1, resizeMode: 'cover' },
  container: { flex: 1, justifyContent: 'flex-end', paddingBottom: 0 },
  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    padding: 20,
    paddingBottom: 40,
    paddingTop: 60,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 5,
    minHeight: '60%',
  },
  title: {
    textAlign: 'left',
    fontWeight: 'bold',
    fontSize: 32,
    color: '#333',
    lineHeight: 40,
    marginBottom: 10,
    marginLeft: 20,
  },
  inputStyle: { fontSize: 16, color: '#333' },
  emailInputContainer: { marginTop: 20, marginBottom: -5 },
  inputContainer: { marginBottom: -5 },
  icon: { width: 24, height: 24, marginRight: 10 },
  loginButton: {
    backgroundColor: 'orange',
    borderRadius: 20,
    paddingVertical: 15,
    marginTop: 20,
    width: '100%',
  },
  registerText: {
    color: 'gray',
    textAlign: 'center',
    marginTop: 20,
    fontSize: 16,
  },
});
