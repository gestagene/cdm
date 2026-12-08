import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ShieldAlert } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/constants/theme";

export function UnverifiedFallback() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)");
    }
  };

  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 32,
        paddingTop: insets.top,
        paddingBottom: insets.bottom + 72, // clear the floating tab bar
        backgroundColor: colors.background,
      }}
    >
      <View
        style={{
          width: 88,
          height: 88,
          borderRadius: 44,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: colors.surface,
          marginBottom: 24,
        }}
      >
        <ShieldAlert color={colors.primary} size={40} />
      </View>

      <Text
        style={{
          fontSize: 20,
          fontWeight: "700",
          color: colors.text,
          textAlign: "center",
          marginBottom: 8,
        }}
      >
        Verification required
      </Text>

      <Text
        style={{
          fontSize: 15,
          lineHeight: 22,
          color: colors.textMuted,
          textAlign: "center",
          marginBottom: 32,
        }}
      >
        It looks like your account is unverified. Please verify your student ID
        or institutional email first to unlock this feature.
      </Text>

      <Pressable
        onPress={() => router.push("/verification")}
        accessibilityRole="button"
        style={({ pressed }) => ({
          alignSelf: "stretch",
          paddingVertical: 14,
          borderRadius: 14,
          alignItems: "center",
          backgroundColor: colors.primary,
          opacity: pressed ? 0.85 : 1,
          marginBottom: 12,
        })}
      >
        <Text style={{ color: "#fff", fontWeight: "600", fontSize: 16 }}>
          Verify my account
        </Text>
      </Pressable>

      <Pressable
        onPress={goBack}
        accessibilityRole="button"
        hitSlop={8}
        style={({ pressed }) => ({
          paddingVertical: 12,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text
          style={{ color: colors.textMuted, fontWeight: "600", fontSize: 15 }}
        >
          Go back
        </Text>
      </Pressable>
    </View>
  );
}
