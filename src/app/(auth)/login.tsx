import { useRef, useState } from "react";

import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "../../constants/theme";
import { useAuth } from "../../hooks/useAuth";
import { ApiError } from "../../services/api";

import {
  validateLogin,
  normalizeLogin,
  hasValidationErrors,
  type AuthValidationErrors,
} from "../../utils/authValidation";

/* ---------- LOGIN SCREEN ---------- */

export default function Login() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { login } = useAuth();

  /* ---------- FORM STATE ---------- */

  const [hidden, setHidden] = useState(true);

  const [username, setUsername] =
    useState("");

  const [password, setPassword] =
    useState("");

  const [isLoading, setIsLoading] =
    useState(false);

  const [errors, setErrors] =
    useState<AuthValidationErrors>({});

  const [serverError, setServerError] =
    useState<string | null>(null);

  const submitLock = useRef(false);

  /* ---------- INPUT HANDLERS ---------- */

  const handleUsernameChange = (
    value: string
  ) => {
    setUsername(value);
    setServerError(null);

    setErrors((current) => ({
      ...current,
      username: undefined,
    }));
  };

  const handlePasswordChange = (
    value: string
  ) => {
    setPassword(value);
    setServerError(null);

    setErrors((current) => ({
      ...current,
      password: undefined,
    }));
  };

  /* ---------- LOGIN HANDLER ---------- */

  const onLogin = async () => {
    if (submitLock.current) {
      return;
    }

    setServerError(null);

    const data = normalizeLogin({
      username,
      password,
    });

    const validationErrors =
      validateLogin(data);

    setErrors(validationErrors);

    if (
      hasValidationErrors(
        validationErrors
      )
    ) {
      return;
    }

    submitLock.current = true;
    setIsLoading(true);

    try {
      await login(data);

      // AuthContext updates the authenticated user.
      // Stack.Protected handles navigation.
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          setServerError(
            "Incorrect username or password."
          );
        } else {
          setServerError(error.message);
        }
      } else {
        setServerError(
          "Something went wrong. Please try again."
        );
      }
    } finally {
      submitLock.current = false;
      setIsLoading(false);
    }
  };

  /* ---------- USER INTERFACE ---------- */

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={
        Platform.OS === "ios"
          ? "padding"
          : undefined
      }
    >
      {/* Header */}

      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 16,
          },
        ]}
      >
        <Text style={styles.headerText}>
          Log in
        </Text>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>
          Click. Discover. Make deals
        </Text>

        <Text style={styles.subtitle}>
          Give pre-loved items a new home
          and discover something you&apos;ll love.
        </Text>

        <View style={styles.card}>
          {/* Username */}

          <View style={styles.field}>
            <View style={styles.inputWrapper}>
              <TextInput
                value={username}
                onChangeText={
                  handleUsernameChange
                }
                style={[
                  styles.input,
                  errors.username &&
                    styles.inputError,
                ]}
                placeholder="Username"
                placeholderTextColor={
                  colors.textMuted
                }
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                editable={!isLoading}
              />
            </View>

            {errors.username && (
              <Text style={styles.errorText}>
                {errors.username}
              </Text>
            )}
          </View>

          {/* Password */}

          <View style={styles.field}>
            <View style={styles.inputWrapper}>
              <TextInput
                value={password}
                onChangeText={
                  handlePasswordChange
                }
                style={[
                  styles.input,
                  errors.password &&
                    styles.inputError,
                ]}
                placeholder="Password"
                placeholderTextColor={
                  colors.textMuted
                }
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="current-password"
                secureTextEntry={hidden}
                editable={!isLoading}
                returnKeyType="go"
                onSubmitEditing={() => {
                  void onLogin();
                }}
              />

              <TouchableOpacity
                style={styles.eye}
                onPress={() =>
                  setHidden(
                    (current) => !current
                  )
                }
                disabled={isLoading}
                hitSlop={{
                  top: 10,
                  bottom: 10,
                  left: 10,
                  right: 10,
                }}
              >
                <Ionicons
                  name={
                    hidden
                      ? "eye-off-outline"
                      : "eye-outline"
                  }
                  size={22}
                  color={
                    isLoading
                      ? colors.border
                      : colors.textMuted
                  }
                />
              </TouchableOpacity>
            </View>

            {errors.password && (
              <Text style={styles.errorText}>
                {errors.password}
              </Text>
            )}
          </View>

          {/* Forgot Password */}

          <TouchableOpacity
            style={styles.forgot}
            disabled
          >
            <Text style={styles.link}>
              Forgot password?
            </Text>
          </TouchableOpacity>

          {/* Server Error */}

          {serverError && (
            <View style={styles.errorBox}>
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color="#B91C1C"
              />

              <Text
                style={styles.serverErrorText}
              >
                {serverError}
              </Text>
            </View>
          )}

          {/* Login Button */}

          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.button,
              isLoading &&
                styles.buttonDisabled,
            ]}
            onPress={() => {
              void onLogin();
            }}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator
                color={colors.textGreenBg}
              />
            ) : (
              <Text style={styles.buttonText}>
                Log in
              </Text>
            )}
          </TouchableOpacity>

          {/* Registration Link */}

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Don&apos;t have an account?{" "}
            </Text>

            <TouchableOpacity
              onPress={() =>
                router.replace({
                  pathname: "/signup",
                  params: {
                    from: "link",
                  },
                })
              }
              disabled={isLoading}
            >
              <Text style={styles.link}>
                Sign up here
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/* ---------- STYLES ---------- */

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },

  header: {
    backgroundColor: colors.primary,
    paddingBottom: 16,
    alignItems: "center",
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },

  headerText: {
    color: colors.textGreenBg,
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: 1.5,
  },

  body: {
    padding: 24,
  },

  title: {
    fontSize: 23,
    fontWeight: "800",
    color: colors.primary,
  },

  subtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 4,
    marginBottom: 24,
  },

  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 16,
  },

  field: {
    marginBottom: 16,
  },

  inputWrapper: {
    justifyContent: "center",
  },

  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.background,
    paddingHorizontal: 16,
    paddingRight: 48,
    fontSize: 13,
    color: colors.text,
  },

  inputError: {
    borderColor: "#DC2626",
  },

  errorText: {
    color: "#DC2626",
    fontSize: 11,
    marginTop: 5,
    marginLeft: 4,
  },

  eye: {
    position: "absolute",
    right: 16,
  },

  forgot: {
    marginTop: -8,
    marginBottom: 24,
    opacity: 0.5,
  },

  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEE2E2",
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    gap: 8,
  },

  serverErrorText: {
    flex: 1,
    color: "#B91C1C",
    fontSize: 12,
    lineHeight: 18,
  },

  button: {
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    borderRadius: 14,
  },

  buttonDisabled: {
    opacity: 0.5,
  },

  buttonText: {
    color: colors.textGreenBg,
    fontSize: 18,
    fontWeight: "700",
  },

  footer: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 16,
  },

  footerText: {
    fontSize: 14,
    color: colors.text,
  },

  link: {
    fontSize: 13,
    color: colors.primary,
    fontWeight: "600",
  },
});
