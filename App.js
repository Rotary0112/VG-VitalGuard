import 'react-native-gesture-handler'; // 必須放在最頂部
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { StatusBar } from 'react-native';
import { enableScreens } from 'react-native-screens';
import { SafeAreaView } from 'react-native-safe-area-context';
import 'react-native-gesture-handler';
import 'react-native-reanimated';
import { LogBox } from 'react-native';
LogBox.ignoreLogs(['Text strings must be rendered within a <Text> component']);


// 啟用原生屏幕效能優化
enableScreens();

// 匯入各個畫面組件
import Home from './src/Home';
import SaO2 from './src/SaO2';
import BP from './src/BP';
import PersonalInfo from './src/PersonalInfo';
import Report from './src/Report';
import Altitude from './src/Altitude';
import GPS from './src/GPS';
import WelcomeScreen from './src/WelcomeScreen';
import RegisterScreen from './src/RegisterScreen';
import LoginScreen from './src/LoginScreen';
import HistoryScreen from './src/HistoryScreen';
import HeartRateHistory from './src/HeartRateHistory'; // ✅ 使用新版 JSON 資料元件
import ScorePage from './src/ScorePage';
import SaO2Analysis from './src/SaO2Analysis';
import HeartRateAnalysis from './src/HeartRateAnalysis';
import PdfPreviewScreen from './src/PdfPreviewScreen';
import PdfExpoScreen from './src/PdfExpoScreen';
import pdfcontent from './src/pdfcontent';
const Stack = createStackNavigator();

function App() {

  return (
    <NavigationContainer>
      <SafeAreaView style={{ flex: 1 }}>
        <StatusBar hidden={false} />
        <Stack.Navigator initialRouteName="WelcomeScreen">
          <Stack.Screen 
            name="WelcomeScreen" 
            component={WelcomeScreen} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="LoginScreen" 
            component={LoginScreen} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="RegisterScreen" 
            component={RegisterScreen} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="PersonalInfo" 
            component={PersonalInfo} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="Home" 
            component={Home} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="ScorePage" 
            component={ScorePage} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="SaO2" 
            component={SaO2} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="BP" 
            component={BP} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="Report" 
            component={Report} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="Altitude" 
            component={Altitude} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="GPS" 
            component={GPS} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="HistoryScreen" 
            component={HistoryScreen} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="HeartRateHistory" 
            component={HeartRateHistory} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="SaO2Analysis" 
            component={SaO2Analysis} 
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="HeartRateAnalysis" 
            component={HeartRateAnalysis} 
            options={{ headerShown: false }}
          />
          <Stack.Screen
           name="PdfPreviewScreen"
            component={PdfPreviewScreen}
             options={{ headerShown: false }}
           />
           <Stack.Screen
           name="PdfExpoScreen"
            component={PdfExpoScreen}
             options={{ headerShown: false }}
           />
           <Stack.Screen
           name="pdfcontent"
            component={pdfcontent}
             options={{ headerShown: false }}
           />
           
        </Stack.Navigator>
      </SafeAreaView>
    </NavigationContainer>
  );
}

export default App;
