import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ActivityIndicator,
  Alert,
  BackHandler,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";
import {
  useFocusEffect,
  useRouter,
} from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "../../constants/theme";
import { useAuth } from "../../hooks/useAuth";

import {
  getVerificationStatus,
} from "../../services/verificationService";

import type {
  VerificationStatusResponse,
} from "../../types/verification";

/* ---------- TYPES ---------- */

type Screen =
  | "profile"
  | "edit"
  | "saved"
  | "listed";

/* ---------- SCREEN TITLES ---------- */

const titles: Record<
  Exclude<Screen, "profile">,
  string
> = {
  edit: "Edit Profile",
  saved: "Saved Items",
  listed: "Listed Items",
};

/* ---------- PROFILE SCREEN ---------- */

export default function Profile() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { user, logout } = useAuth();

  const [screen, setScreen] =
    useState<Screen>("profile");

  const [isLoggingOut, setIsLoggingOut] =
    useState(false);

  const logoutLock = useRef(false);

  /* ---------- STUDENT ID VERIFICATION STATUS ---------- */

const userId = user?.id;

const [verificationState, setVerificationState] =
  useState<{
    userId: string;
    status: VerificationStatusResponse | null;
    failed: boolean;
  } | null>(null);

useFocusEffect(
  useCallback(() => {
    if (!userId) return;

    const controller = new AbortController();

    void (async () => {
      await Promise.resolve();

      if (controller.signal.aborted) return;

      setVerificationState({
        userId,
        status: null,
        failed: false,
      });

      try {
        const status =
          await getVerificationStatus(
            controller.signal
          );

        if (!controller.signal.aborted) {
          setVerificationState({
            userId,
            status,
            failed: false,
          });
        }
      } catch {
        if (!controller.signal.aborted) {
          setVerificationState({
            userId,
            status: null,
            failed: true,
          });
        }
      }
    })();

    return () => controller.abort();
  }, [userId])
);

const currentVerification =
  verificationState?.userId === userId
    ? verificationState
    : null;

const idStatus = currentVerification?.status;

const idLabel = currentVerification?.failed
  ? "CHECK STATUS"
  : !idStatus
    ? "CHECKING"
    : idStatus.id_verified
      ? "VERIFIED"
      : idStatus.latest_status === "pending"
        ? "PENDING"
        : idStatus.attempts_left <= 0
          ? "LIMIT REACHED"
          : idStatus.latest_status === "rejected"
            ? "RETRY"
            : "ADD";

const idBadgeColor =
  idLabel === "VERIFIED"
    ? colors.primary
    : idLabel === "RETRY"
      ? colors.error
      : colors.textMuted;

const idBadgeBackground =
  idLabel === "VERIFIED"
    ? "rgba(16, 185, 129, 0.15)"
    : idLabel === "PENDING"
      ? "rgba(250, 204, 21, 0.25)"
      : colors.border;

  /* ---------- USER INFORMATION ---------- */

  const username = user?.username ?? "User";

  const initials = username
    .replace(/_/g, "")
    .slice(0, 2)
    .toUpperCase();

  const verificationLevel =
    user?.verification_level ?? "Unknown";

  const verificationLabel =
    verificationLevel
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) =>
        char.toUpperCase()
      );

  /* ---------- ANDROID BACK BUTTON ---------- */

  useEffect(() => {
    const subscription =
      BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          if (screen !== "profile") {
            setScreen("profile");
            return true;
          }

          return false;
        }
      );

    return () => subscription.remove();
  }, [screen]);

  /* ---------- LOGOUT ---------- */

  const handleLogout = async () => {
    if (logoutLock.current) {
      return;
    }

    logoutLock.current = true;
    setIsLoggingOut(true);

    try {
      await logout();

      // AuthContext clears the current user.
      // Stack.Protected handles navigation.
    } catch {
      Alert.alert(
        "Logged Out",
        "Your local session was cleared, but the server could not confirm logout."
      );
    } finally {
      logoutLock.current = false;
      setIsLoggingOut(false);
    }
  };

  const confirmLogout = () => {
    if (isLoggingOut || logoutLock.current) {
      return;
    }

    Alert.alert(
      "Log Out",
      "Are you sure you want to log out?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Log Out",
          style: "destructive",
          onPress: () => {
            void handleLogout();
          },
        },
      ]
    );
  };

  /* ---------- PROFILE MENU ---------- */

  const menu = [
    {
      label: "My Listings",
      onPress: () => setScreen("listed"),
    },
    {
      label: "Saved Items",
      onPress: () => setScreen("saved"),
    },
    {
      label: "Notifications",
      disabled: true,
      onPress: () => {},
    },
    {
      label: "Help & Feedback",
      disabled: true,
      onPress: () => {},
    },
    {
      label: "Log Out",
      danger: true,
    },
  ];

  /* ---------- USER INTERFACE ---------- */

  return (
    <View style={styles.container}>
      {/* ---------- PROFILE ---------- */}

      {screen === "profile" && (
        <>
          <View
            style={[
              styles.profileHeader,
              {
                paddingTop: insets.top + 16,
              },
            ]}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {initials}
              </Text>
            </View>

            <View style={styles.info}>
              <Text
                style={styles.name}
                numberOfLines={2}
              >
                {username}
              </Text>

              <Text style={styles.sub}>
                {verificationLabel}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.editButton}
            disabled={isLoggingOut}
            onPress={() =>
              setScreen("edit")
            }
          >
            <Text style={styles.editText}>
              Edit Profile
            </Text>
          </TouchableOpacity>

          {menu.map((item) => (
            <TouchableOpacity
              key={item.label}
              activeOpacity={0.7}
              style={[
                styles.menuRow,
                item.disabled &&
                  styles.disabledRow,
              ]}
              onPress={() => {
                if (item.label === "Log Out") {
                  confirmLogout();
                } else {
                  item.onPress?.();
                }
              }}
              disabled={
                isLoggingOut ||
                item.disabled
              }
            >
              <Text
                style={[
                  styles.menuText,
                  item.danger && {
                    color: colors.error,
                  },
                ]}
              >
                {item.label === "Log Out" &&
                isLoggingOut
                  ? "Logging out..."
                  : item.label}
              </Text>

              {item.label === "Log Out" &&
              isLoggingOut ? (
                <ActivityIndicator
                  size="small"
                  color={colors.error}
                />
              ) : (
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.text}
                />
              )}
            </TouchableOpacity>
          ))}
        </>
      )}

      {/* ---------- SUBSCREEN HEADER ---------- */}

      {screen !== "profile" && (
        <View
          style={[
            styles.header,
            {
              paddingTop: insets.top + 16,
            },
          ]}
        >
          <TouchableOpacity
            onPress={() =>
              setScreen("profile")
            }
            hitSlop={10}
            style={styles.back}
          >
            <Ionicons
              name="chevron-back"
              size={26}
              color={colors.textGreenBg}
            />
          </TouchableOpacity>

          <Text style={styles.headerText}>
            {titles[screen]}
          </Text>
        </View>
      )}

      {/* ---------- EDIT PROFILE ---------- */}

      {screen === "edit" && (
        <>
          <Text style={styles.section}>
            General
          </Text>

          <View style={styles.editRow}>
            <Text style={styles.label}>
              Username
            </Text>

            <Text
              style={[
                styles.value,
                {
                  marginRight: 26,
                },
              ]}
              numberOfLines={1}
            >
              {username}
            </Text>
          </View>

          <View style={styles.editRow}>
            <Text style={styles.label}>
              Phone Number
            </Text>

            <Text style={styles.unavailable}>
              Not available
            </Text>
          </View>

          <View style={styles.editRow}>
            <Text style={styles.label}>
              Password
            </Text>

            <Text style={styles.unavailable}>
              Change unavailable
            </Text>
          </View>

          <Text style={styles.section}>
            Verification
          </Text>

          <View style={styles.editRow}>
            <Text style={styles.label}>
              Verification Level
            </Text>

            <View
              style={[
                styles.pill,
                {
                  backgroundColor:
                    colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  {
                    color:
                      colors.textMuted,
                  },
                ]}
              >
                {verificationLabel}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.7}
            style={styles.editRow}
            onPress={() => router.push("/verification")}
            accessibilityRole="button"
            accessibilityLabel={`Student ID verification: ${idLabel}`}
          >
            <Text style={styles.label}>Student ID</Text>

            <View
              style={[
                styles.pill,
                { backgroundColor: idBadgeBackground },
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  { color: idBadgeColor },
                ]}
              >
                {idLabel}
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.editRow}>
            <Text style={styles.label}>
              Institutional Email
            </Text>

            <Text style={styles.unavailable}>
              Not available
            </Text>
          </View>

          <Text style={styles.note}>
            Additional profile features will be available
            after integration.
          </Text>
        </>
      )}

      {/* ---------- SAVED ITEMS ---------- */}

      {screen === "saved" && (
        <View style={styles.emptyContainer}>
          <Ionicons
            name="bookmark-outline"
            size={48}
            color={colors.textMuted}
          />

          <Text style={styles.emptyTitle}>
            Saved Items
          </Text>

          <Text style={styles.emptyText}>
            Saved item integration is not yet
            available.
          </Text>
        </View>
      )}

      {/* ---------- MY LISTINGS ---------- */}

      {screen === "listed" && (
        <View style={styles.emptyContainer}>
          <Ionicons
            name="pricetags-outline"
            size={48}
            color={colors.textMuted}
          />

          <Text style={styles.emptyTitle}>
            My Listings
          </Text>

          <Text style={styles.emptyText}>
            Your personal listings will appear
            here after the Sell feature is
            integrated.
          </Text>
        </View>
      )}
    </View>
  );
}

/* ---------- STYLES ---------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  /* ---------- PROFILE HEADER ---------- */

  profileHeader: {
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 24,
  },

  avatar: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },

  avatarText: {
    color: colors.primary,
    fontSize: 34,
    fontWeight: "800",
  },

  info: {
    flex: 1,
    marginLeft: 16,
  },

  name: {
    color: colors.textGreenBg,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: 1,
  },

  sub: {
    color: colors.textGreenBg,
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 1,
    marginTop: 2,
  },

  /* ---------- EDIT BUTTON ---------- */

  editButton: {
    height: 44,
    margin: 20,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  editText: {
    color: colors.primary,
    fontSize: 16,
    letterSpacing: 1.5,
  },

  /* ---------- MENU ---------- */

  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },

  menuText: {
    fontSize: 15,
    color: colors.text,
    letterSpacing: 1,
  },

  disabledRow: {
    opacity: 0.5,
  },

  /* ---------- SUBSCREEN HEADER ---------- */

  header: {
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 16,
  },

  back: {
    marginRight: 6,
  },

  headerText: {
    color: colors.textGreenBg,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: 2,
  },

  /* ---------- EDIT PROFILE ---------- */

  section: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 1,
    color: colors.text,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },

  editRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 46,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 12,
  },

  label: {
    fontSize: 12,
    color: colors.text,
    letterSpacing: 1,
  },

  value: {
    flexShrink: 1,
    fontSize: 11,
    color: colors.text,
    letterSpacing: 0.5,
  },

  unavailable: {
    fontSize: 11,
    color: colors.textMuted,
  },

  pill: {
    minHeight: 24,
    minWidth: 86,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  pillText: {
    fontSize: 11,
    letterSpacing: 1,
  },

  note: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.textMuted,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },

  /* ---------- EMPTY STATES ---------- */

  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingBottom: 80,
    gap: 12,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },

  emptyText: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },
});
