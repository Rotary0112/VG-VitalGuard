// components/CircularRingProgress.js
import React, { useEffect } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import Animated, {
  useSharedValue,
  useAnimatedProps,
  useDerivedValue,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { ReText } from "react-native-redash";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export default function CircularRingProgress({ percentage = 0 }) {
  const size = 200;
  const strokeWidth = 30;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const progress = useSharedValue((percentage / 100) * circumference);

  const displayedPercent = useDerivedValue(() => {
    const percent = (progress.value / circumference) * 100;
    return `${Math.round(percent)}%`;
  });

  useEffect(() => {
    progress.value = withTiming((percentage / 100) * circumference, {
      duration: 1000,
      easing: Easing.out(Easing.ease),
    });
  }, [percentage]);

  const animatedCircleProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference - progress.value,
  }));

  return (
    <View style={{ alignItems: "center", justifyContent: "center", marginTop: 5 }}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#93C572" stopOpacity="1" />
            <Stop offset="100%" stopColor="#2E8B57" stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke="#C1E1C1" strokeWidth={strokeWidth} fill="none" />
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
          fontSize: 40,
          fontWeight: "bold",
          color: "#000",
        }}
      />
    </View>
  );
}
