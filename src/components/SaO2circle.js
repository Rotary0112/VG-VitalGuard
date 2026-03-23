import React, { useEffect } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import Animated, {
  useSharedValue,
  useAnimatedProps,
  withTiming,
  Easing,
  useDerivedValue,
} from "react-native-reanimated";
import { ReText } from "react-native-redash";

// 建立動畫元件
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export default function SaO2circle({ percentage = 0, color = "#2E8B57", size = 100 }) {
  const strokeWidth = 20;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const progress = useSharedValue((percentage / 100) * circumference);

  useEffect(() => {
    progress.value = withTiming((percentage / 100) * circumference, {
      duration: 1000,
      easing: Easing.out(Easing.ease),
    });
  }, [percentage]);

  const animatedCircleProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference - progress.value,
  }));

  const displayedPercent = useDerivedValue(() => {
    const percent = (progress.value / circumference) * 100;
    return `${Math.round(percent)}%`;
  });

  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Defs>
          <LinearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#93C572" stopOpacity="1" />
            <Stop offset="100%" stopColor={color} stopOpacity="1" />
          </LinearGradient>
        </Defs>

        {/* 背景圓環 */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#C1E1C1"
          strokeWidth={strokeWidth}
          fill="none"
        />

        {/* 動態圓環 */}
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="url(#grad)"
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          animatedProps={animatedCircleProps}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>

      <ReText
        text={displayedPercent}
        style={{
          position: "absolute",
          fontSize: 20,
          fontWeight: "bold",
          color: "#000",
        }}
      />
    </View>
  );
}
