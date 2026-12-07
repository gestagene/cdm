import { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/constants/theme";

const logo = require("../../../assets/logo.png");

export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  /* ---------- ANIMATION VALUES ---------- */

  const [logoFade] = useState(() => new Animated.Value(0));
  const [grow] = useState(() => new Animated.Value(0));
  const [logoUp] = useState(() => new Animated.Value(0));
  const [textFade] = useState(() => new Animated.Value(0));
  const [textUp] = useState(() => new Animated.Value(80));
  const [sheetUp] = useState(() => new Animated.Value(400));

  /* ---------- WELCOME ANIMATION ---------- */

  useEffect(() => {
    logoFade.setValue(0);
    grow.setValue(0);
    logoUp.setValue(0);
    textFade.setValue(0);
    textUp.setValue(80);
    sheetUp.setValue(400);

    const animation = Animated.sequence([
      // 1. Logo fades in.
      Animated.timing(logoFade, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),

      Animated.delay(900),

      // 2. Green circle fills the screen.
      Animated.timing(grow, {
        toValue: 1,
        duration: 1000,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),

      Animated.delay(500),

      // 3. Logo moves up, text and buttons appear.
      Animated.parallel([
        Animated.timing(logoUp, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),

        Animated.timing(textFade, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),

        Animated.timing(textUp, {
          toValue: 0,
          duration: 600,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),

        Animated.timing(sheetUp, {
          toValue: 0,
          duration: 700,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]);

    animation.start();

    return () => {
      animation.stop();
    };
  }, [
    logoFade,
    grow,
    logoUp,
    textFade,
    textUp,
    sheetUp,
  ]);

  /* ---------- SCREEN DIMENSIONS ---------- */

  const logoSize = 150;

  const maxScale =
    (Math.hypot(width, height) / logoSize) * 1.05;

  /* ---------- RENDER ---------- */

  return (
    <View style={styles.container}>
      {/* Expanding green circle */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          width: logoSize,
          height: logoSize,
          borderRadius: logoSize / 2,
          top: height / 2 - logoSize / 2,
          left: width / 2 - logoSize / 2,
          backgroundColor: colors.primary,
          opacity: logoFade,
          transform: [
            {
              scale: grow.interpolate({
                inputRange: [0, 1],
                outputRange: [1, maxScale],
              }),
            },
          ],
        }}
      />

      {/* Animated logo */}
      <Animated.Image
        source={logo}
        resizeMode="contain"
        style={{
          position: "absolute",
          width: logoSize,
          height: logoSize,
          top: height / 2 - logoSize / 2,
          left: width / 2 - logoSize / 2,
          opacity: Animated.multiply(
            logoFade,
            logoUp.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 0],
            }),
          ),
          transform: [
            {
              translateY: logoUp.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -120],
              }),
            },
            {
              scale: logoUp.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 0.6],
              }),
            },
          ],
        }}
      />

      {/* Welcome text */}
      <Animated.View
        style={[
          styles.hero,
          {
            paddingTop: insets.top + 60,
            opacity: textFade,
            transform: [{ translateY: textUp }],
          },
        ]}
      >
        <Text style={styles.headline}>
          {"Click.\nDiscover.\nMake deals"}
        </Text>

        <Text style={styles.tagline}>
          All in one platform designed for CDMians.
        </Text>
      </Animated.View>

      {/* Authentication buttons */}
      <Animated.View
        style={[
          styles.sheet,
          {
            paddingBottom: insets.bottom + 16,
            transform: [{ translateY: sheetUp }],
          },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.signUpButton}
          onPress={() => router.push("/signup")}
        >
          <Text style={styles.signUpText}>
            Sign Up
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.loginLink}
          onPress={() => router.push("/login")}
        >
          <Text style={styles.loginText}>
            Log In
          </Text>
        </TouchableOpacity>

        <Text style={styles.terms}>
          By continuing you agree to the Terms and Privacy Policy
        </Text>
      </Animated.View>
    </View>
  );
}

/* ---------- STYLES ---------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  hero: {
    flex: 1,
    paddingHorizontal: 24,
  },

  headline: {
    color: "#ffffff",
    fontSize: 46,
    lineHeight: 56,
    fontWeight: "800",
    textShadowRadius: 20,
    letterSpacing: -0.5,
  },

  tagline: {
    color: "#E6FFF1",
    fontSize: 21,
    lineHeight: 28,
    fontStyle: "italic",
    fontWeight: "600",
    letterSpacing: 0.3,
    marginTop: 70,
  },

  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    paddingHorizontal: 24,
    paddingTop: 32,
  },

  signUpButton: {
    height: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    borderRadius: 999,
  },

  signUpText: {
    color: colors.textGreenBg,
    fontSize: 16,
    fontWeight: "700",
  },

  loginLink: {
    alignItems: "center",
    paddingVertical: 24,
  },

  loginText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: "700",
  },

  terms: {
    textAlign: "center",
    fontSize: 11,
    color: colors.textMuted,
  },
});