import { useRef, useState } from "react";

import {
  ActivityIndicator,
  Alert,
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

import type { RegisterForm } from "../../types/auth";

import {
  validateRegistration,
  normalizeRegistration,
  hasValidationErrors,
  type AuthValidationErrors,
} from "../../utils/authValidation";

/* ---------- REGISTRATION SCREEN ---------- */

export default function SignUp() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { register } = useAuth();

  /* ---------- FORM STATE ---------- */

  const [hidePassword, setHidePassword] =
    useState(true);

  const [hideConfirm, setHideConfirm] =
    useState(true);

  const [form, setForm] =
    useState<RegisterForm>({
      username: "",
      password: "",
      confirm_password: "",
      phone_number: "",
    });

  const [isLoading, setIsLoading] =
    useState(false);

  const [errors, setErrors] =
    useState<AuthValidationErrors>({});

  const [serverError, setServerError] =
    useState<string | null>(null);

  const submitLock = useRef(false);

  /* ---------- INPUT HANDLER ---------- */

  const updateField = (
    field: keyof RegisterForm,
    value: string
  ) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));

    setErrors((current) => {
      const updated = { ...current };

      delete updated[field];

      if (field === "password") {
        delete updated.confirm_password;
      }

      return updated;
    });

    setServerError(null);
  };

  /* ---------- REGISTRATION HANDLER ---------- */

  const onRegister = async () => {
    if (submitLock.current) {
      return;
    }

    setServerError(null);

    const validationErrors =
      validateRegistration(form);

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
      const data = normalizeRegistration({
        username: form.username,
        password: form.password,
        phone_number: form.phone_number,
      });

      await register(data);

      Alert.alert(
        "Registration Successful",
        "Your account has been created. You can now log in.",
        [
          {
            text: "Log in",
            onPress: () => {
              router.replace("/login");
            },
          },
        ],
        {
          cancelable: false,
        }
      );
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message);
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
          Getting Started
        </Text>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>
          Something good starts here.
        </Text>

        <Text style={styles.subtitle}>
          Click, Discover, Make Deals!
        </Text>

        <View style={styles.card}>
          {/* Username */}

          <View style={styles.field}>
            <View style={styles.inputWrapper}>
              <TextInput
                value={form.username}
                onChangeText={(value) =>
                  updateField(
                    "username",
                    value
                  )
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
                value={form.password}
                onChangeText={(value) =>
                  updateField(
                    "password",
                    value
                  )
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
                autoComplete="new-password"
                secureTextEntry={hidePassword}
                editable={!isLoading}
              />

              <TouchableOpacity
                style={styles.eye}
                onPress={() =>
                  setHidePassword(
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
                    hidePassword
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

          {/* Confirm Password */}

          <View style={styles.field}>
            <View style={styles.inputWrapper}>
              <TextInput
                value={form.confirm_password}
                onChangeText={(value) =>
                  updateField(
                    "confirm_password",
                    value
                  )
                }
                style={[
                  styles.input,
                  errors.confirm_password &&
                    styles.inputError,
                ]}
                placeholder="Confirm Password"
                placeholderTextColor={
                  colors.textMuted
                }
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry={hideConfirm}
                editable={!isLoading}
              />

              <TouchableOpacity
                style={styles.eye}
                onPress={() =>
                  setHideConfirm(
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
                    hideConfirm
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

            {errors.confirm_password && (
              <Text style={styles.errorText}>
                {errors.confirm_password}
              </Text>
            )}
          </View>

          {/* Contact Number */}

          <View style={styles.field}>
            <View style={styles.inputWrapper}>
              <TextInput
                value={form.phone_number}
                onChangeText={(value) =>
                  updateField(
                    "phone_number",
                    value
                  )
                }
                style={[
                  styles.input,
                  errors.phone_number &&
                    styles.inputError,
                ]}
                placeholder="+639XXXXXXXXX"
                placeholderTextColor={
                  colors.textMuted
                }
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="tel"
                keyboardType="phone-pad"
                editable={!isLoading}
              />
            </View>

            {errors.phone_number && (
              <Text style={styles.errorText}>
                {errors.phone_number}
              </Text>
            )}
          </View>

          {/* Phone Number Note */}

          <Text style={styles.note}>
            Enter your Philippine mobile
            number in +639XXXXXXXXX format.
          </Text>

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

          {/* Submit Button */}

          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.button,
              isLoading &&
                styles.buttonDisabled,
            ]}
            onPress={() => {
              void onRegister();
            }}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator
                color={colors.textGreenBg}
              />
            ) : (
              <Text style={styles.buttonText}>
                Submit
              </Text>
            )}
          </TouchableOpacity>

          {/* Login Link */}

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Already have an account?{" "}
            </Text>

            <TouchableOpacity
              onPress={() =>
                router.replace({
                  pathname: "/login",
                  params: {
                    from: "link",
                  },
                })
              }
              disabled={isLoading}
            >
              <Text style={styles.link}>
                Log in Here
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
    fontSize: 19,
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

  note: {
    fontSize: 10,
    fontStyle: "italic",
    color: colors.textMuted,
    marginTop: -8,
    marginBottom: 24,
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