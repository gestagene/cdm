import { useEffect } from "react";
import { Stack } from "expo-router";

import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { colors } from "../constants/theme";
import { AuthProvider } from "../context/AuthContext";
import { useAuth } from "../hooks/useAuth";

import {
  initializeVerificationStorage,
} from "../utils/verificationFiles";

/* ---------- ROOT NAVIGATION ---------- */

function RootNavigator() {
  const {
    isAuthenticated,
    isInitializing,
    initializationError,
    restoreSession,
  } = useAuth();

  /* ---------- SESSION LOADING ---------- */

  if (isInitializing) {
    return (
      <View style={styles.container}>
        <ActivityIndicator
          size="large"
          color={colors.primary}
        />

        <Text style={styles.title}>
          Colegio De Marketplace
        </Text>

        <Text style={styles.message}>
          Restoring your session...
        </Text>
      </View>
    );
  }

  /* ---------- CONNECTION ERROR ---------- */

  if (initializationError) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>
          Unable to restore your session
        </Text>

        <Text style={styles.message}>
          {initializationError}
        </Text>

        <Pressable
          style={styles.retryButton}
          onPress={() => {
            void restoreSession();
          }}
        >
          <Text style={styles.retryText}>
            Try Again
          </Text>
        </Pressable>
      </View>
    );
  }

  /* ---------- PROTECTED ROUTES ---------- */

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "none",
        contentStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={isAuthenticated}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="item" />
        <Stack.Screen name="verification" />
        <Stack.Screen name="my-listings" />
        <Stack.Screen name="edit-listing" />
      </Stack.Protected>
    </Stack>
  );
}

/* ---------- ROOT PROVIDER ---------- */

export default function RootLayout() {
  /* ---------- VERIFICATION STORAGE ---------- */

  useEffect(() => {
    try {
      initializeVerificationStorage();
    } catch (error) {
      console.error(
        "STARTUP VERIFICATION CLEANUP FAILED:",
        error
      );
    }
  }, []);

  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}

/* ---------- STYLES ---------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.background,
    paddingHorizontal: 24,
    gap: 16,
  },

  title: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.primary,
    textAlign: "center",
  },

  message: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 22,
  },

  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 14,
  },

  retryText: {
    color: colors.textGreenBg,
    fontSize: 14,
    fontWeight: "600",
  },
});