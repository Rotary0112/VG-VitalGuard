import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ImageBackground, ScrollView, StatusBar, Image } from 'react-native';

export default function Home({ navigation }) {
  const scrollViewRef = useRef(null);

  useEffect(() => {
    if (scrollViewRef.current) {
      scrollViewRef.current.scrollTo({ x: 0, y: 0, animated: true });
    }
  }, []);

  // 滾動到指定索引
  const scrollToIndex = (index) => {
    const buttonWidth = 270;
    const computedX = index * buttonWidth;
    scrollViewRef.current?.scrollTo({ x: computedX, y: 0, animated: true });
  };

  // 當滑動區域結束滾動時
  const handleScrollEnd = (event) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    const buttonWidth = 270;
    const index = Math.round(offsetX / buttonWidth);
    const computedX = index * buttonWidth;
    scrollViewRef.current?.scrollTo({ x: computedX, y: 0, animated: true });
  };

  // 當滑動區域按鈕點擊時導航到相應頁面
  const navigateToScreen = (screen) => {
    navigation.navigate(screen);
  };

  return (
    <View style={styles.container}>
      <StatusBar hidden={false} backgroundColor="#06373d" barStyle="light-content" />

      {/* 頭貼圖像 */}
      <Image
        source={require('../assets/Register/32.png')}// Make sure the path is correct
        style={styles.profileImage}
        resizeMode="cover" 
      />

      {/* 透明綠色遮罩 */}
      <View style={styles.overlay} />
      

      {/* 頂部標題 */}
      <Text style={styles.title}>
        Oxygen Saturation{"\n"}& Heart Rate
      </Text>

      
      <Text style={styles.subtitle}>Monitor Your Health , Anytime , Anywhere</Text>
      {/* 分隔線 */}
      <View style={styles.separator} />
      
      <View style={styles.mainContent}>
        {/* 左側縮小按鈕 */}
        <View style={styles.leftButtons}>
        <TouchableOpacity
  style={styles.sideButton}
  onPress={() => {
    scrollToIndex(0);
  }}
>
  <Image source={require('../assets/Home/5.png')} style={styles.sideButtonImage} />
</TouchableOpacity>

<TouchableOpacity
  style={styles.sideButton}
  onPress={() => {
    scrollToIndex(1);
  }}
>
  <Image source={require('../assets/Home/3.png')} style={styles.sideButtonImage} />
</TouchableOpacity>
{/* 左下角的三個點按鈕 */}
<TouchableOpacity style={styles.threeDots} onPress={() => alert("更多選項")}>
  <Text style={styles.threeDotsText}>⋮</Text>
</TouchableOpacity>

<TouchableOpacity
  style={styles.sideButton}
  onPress={() => {
    scrollToIndex(2);
  }}
>
  <Image source={require('../assets/Home/2.png')} style={styles.sideButtonImage} />
</TouchableOpacity>

<TouchableOpacity
  style={styles.sideButton}
  onPress={() => {
    scrollToIndex(3);
  }}
>
  <Image source={require('../assets/Home/4.png')} style={styles.sideButtonImage} />
</TouchableOpacity>


        </View>

        {/* 滑动区域 */}
        <View style={styles.scrollViewContainer}>
          <ScrollView
            ref={scrollViewRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.scrollContainer}
            snapToInterval={270}  // 每次顯示一個圖片
            snapToAlignment="center"
            decelerationRate="fast"
            onMomentumScrollEnd={handleScrollEnd}
          >
            {[ 
              { title: '', image: require('../assets/24.png'), screen: 'SaO2' }, // 1
              { title: '', image: require('../assets/Home/7.png'), screen: 'BP' }, // 2
              { title: '海拔', image: require('../assets/21.jpg'), screen: 'Altitude' }, // 3
              { title: '地圖', image: require('../assets/20.webp'), screen: 'GPS' }  // 4
            ].map((item, index) => (
              <TouchableOpacity
                key={index}
                style={styles.button}
                onPress={() => navigateToScreen(item.screen)} // 點擊後導航到對應頁面
              >
                <ImageBackground source={item.image} style={styles.image} resizeMode="cover" imageStyle={styles.imageRounded}>
                  <Text style={styles.buttonText}>{item.title}</Text>
                </ImageBackground>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: 'rgb(8, 73, 46)',
    paddingTop: 40,
    paddingHorizontal: 20,
    paddingBottom: 20,
    position: 'relative',
    
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'hsla(240, 2.80%, 14.10%, 0.00)',
    zIndex: 1,
  },
  profileImage: {
    position: 'absolute',
    top: 25,
    left: 20,
    width: 60,  // 設定寬度
    height: 60, // 設定高度
    borderRadius: 30,  // 圓形頭像，邊長的一半
    overflow: 'hidden' 
     // 添加圓角調整
  },
  
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#FFFFFF',
    
    marginBottom: 3, // 減小標題與分隔線之間的間距
    textAlign: 'left',
    marginTop: -19,
    textAlign: 'right',
    zIndex: 2,
  },
  subtitle: {
    fontSize: 12,  // 副標題字體更小
    fontWeight: '300', 
    color: '#FFFFFF',
    textAlign: 'center',
    textAlign: 'right',
    marginTop: 9, // 與主標題間距
  },
  separator: {
    height: 1, 
    backgroundColor: '#FFFFFF', // 白色的底部邊框
    marginBottom: 10, // 讓標題與內容間有一些間距
  },
  mainContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
    marginRight: 20, // 增加右邊距離以顯示到按鈕的右邊範圍
    
  },

  leftButtons: {
    flexDirection: 'column',
    alignItems: 'center',
    marginRight: 0,  // 讓按鈕左邊邊界與滑動區域的左邊邊界對齊
    marginTop: -310,  // 增加負的 marginTop 來將按鈕往上移動
  },
  
  sideButton: {
    width: 50, 
    height: 50,
    backgroundColor: 'rgba(255, 255, 255, 0.13)', 
    borderRadius: 12, 
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 6,
    
  },
  
  
  
  sideButtonImage: {
    width: 45,  // 调整图片大小
    height: 45,
    resizeMode: 'contain',
    borderRadius: 5, // 让图片变成圆弧
    overflow: 'hidden',
  },
  
  
  buttonTextContainer: {
    alignItems: 'center',
  },

  sideButtonText: {
    color: '#FFFFFF',
    fontSize:10, // 缩小字体
    fontWeight: 'bold',
    textAlign: 'center',
  },
  scrollViewContainer: {
    width: 270,  // 确保这个是正确的大小
    overflow: 'hidden',
    paddingLeft: 0,  // 移除内边距将滑动区域拉近
    marginRight: 20,  // 增加右边距，使其显示到按钮右边
  },
  scrollContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    marginTop: 20,
    marginBottom: 10,
    height: 550,
  },
  button: {
    width: 250,
    height: 550,
    borderRadius: 20,
    marginHorizontal: 10,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderRadius: 13, // 取消按钮圆角
    
    shadowColor: '#000', // 黑色阴影
    shadowOffset: { width: 10, height: 10 }, // 轻微向下偏移
    shadowOpacity: 0.5, // 透明度
    shadowRadius: 10, // 模糊半径
  
    // Android 阴影
    elevation: 10, // 提高高度产生阴影
    shadowColor: 'rgba(0, 0, 0, 0.5)', // 让 Android 阴影更深
  },
  image: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 10,
    marginLeft: -20,  // 增加负边距将图片移向左边
  },
  imageRounded: {
    borderRadius: 0,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
    textShadowColor: '#000',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  threeDots: {
    position: 'absolute',  // 讓它固定在左下角
    bottom: -330,           // 距離底部 20 像素
    left: 5,             // 距離左邊 20 像素
    paddingVertical: 10,  // 上下內邊距
    paddingHorizontal: 15, // 左右內邊距
    backgroundColor: 'rgba(25, 109, 105, 0.46)', // 半透明背景
    borderRadius: 10,     // 圓角
  },
  threeDotsText: {
    fontSize: 24,         // 讓三個點變大一點
    color: 'white',       // 文字顏色為白色
    fontWeight: 'bold',   // 讓字體變粗
    textAlign: 'center',  // 讓文字置中
  },
  
});
9