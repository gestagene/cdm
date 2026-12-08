import { useEffect, useRef, useState } from "react";
import PhoneInput from "react-phone-number-input/react-native-input";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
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
import {
  getAuth,
  signInWithPhoneNumber,
  signOut,
} from "@react-native-firebase/auth";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "../../constants/theme";
import { useAuth } from "../../hooks/useAuth";
import { ApiError } from "../../services/api";
import { authService } from "@/services/auth";
import type { RegisterForm } from "../../types/auth";

import {
  validateRegistration,
  normalizeRegistration,
  normalizeUsername,
  hasValidationErrors,
  type AuthValidationErrors,
} from "../../utils/authValidation";

/* ---------- CONSTANTS ---------- */

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;
const STEP_ONE_FIELDS = ["username", "password", "confirm_password"] as const;

type Confirmation = Awaited<ReturnType<typeof signInWithPhoneNumber>>;

/* ---------- HELPERS ---------- */

const firebaseMessage = (error: unknown): string => {
  const code = (error as { code?: string } | null)?.code;

  switch (code) {
    case "auth/invalid-phone-number":
      return "That phone number isn't valid.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a while and try again.";
    case "auth/invalid-verification-code":
      return "That code is incorrect. Check it and try again.";
    case "auth/code-expired":
    case "auth/session-expired":
      return "That code has expired. Request a new one.";
    case "auth/network-request-failed":
      return "Network error. Check your connection and try again.";
    default:
      return "Could not verify your number. Please try again.";
  }
};

/* ---------- REGISTRATION SCREEN ---------- */

export default function SignUp() {
  const { isUsernameAvailable } = authService;
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { register } = useAuth();

  /* ---------- FORM STATE ---------- */

  const [step, setStep] = useState<1 | 2>(1);

  const [hidePassword, setHidePassword] = useState(true);
  const [hideConfirm, setHideConfirm] = useState(true);

  const [form, setForm] = useState<RegisterForm>({
    username: "",
    password: "",
    confirm_password: "",
    phone_number: "",
  });

  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<AuthValidationErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);

  /* ---------- VERIFICATION STATE ---------- */

  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [code, setCode] = useState("");
  const [verified, setVerified] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const submitLock = useRef(false);

  /* ---------- EFFECTS ---------- */

  // Resend countdown
  useEffect(() => {
    if (cooldown <= 0) return;

    const timer = setTimeout(() => setCooldown((current) => current - 1), 1000);

    return () => clearTimeout(timer);
  }, [cooldown]);

  // Android back button goes to step 1 instead of leaving the screen
  useEffect(() => {
    if (step !== 2) return;

    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (!isLoading) setStep(1);
        return true;
      },
    );

    return () => subscription.remove();
  }, [step, isLoading]);

  // Never leave a stray Firebase session behind when the screen closes
  useEffect(() => {
    return () => {
      void signOut(getAuth()).catch(() => {});
    };
  }, []);

  /* ---------- INPUT HANDLER ---------- */

  const resetVerification = () => {
    setConfirmation(null);
    setCode("");
    setVerified(false);
    setCooldown(0);
    void signOut(getAuth()).catch(() => {});
  };

  const updateField = (field: keyof RegisterForm, value: string) => {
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

    // A code only counts for the number it was sent to
    if (field === "phone_number" && (confirmation || verified)) {
      resetVerification();
    }
  };

  /* ---------- STEP 1 ---------- */

  const onNext = async () => {
    const all = validateRegistration(form);
    const stepOneErrors: AuthValidationErrors = {};

    for (const field of STEP_ONE_FIELDS) {
      if (all[field]) stepOneErrors[field] = all[field];
    }

    if (!stepOneErrors.username) {
      setIsLoading(true);

      try {
        const available = await authService.isUsernameAvailable(form.username);

        if (available === false) {
          stepOneErrors.username = "That username is already taken.";
        }
      } finally {
        setIsLoading(false);
      }
    }

    setErrors(stepOneErrors);

    if (!hasValidationErrors(stepOneErrors)) {
      setServerError(null);
      setStep(2);
    }
  };

  /* ---------- STEP 2 ---------- */

  const sendCode = async () => {
    const result = await signInWithPhoneNumber(getAuth(), form.phone_number);

    setConfirmation(result);
    setCode("");
    setCooldown(RESEND_SECONDS);
  };

  const onResend = async () => {
    if (submitLock.current || cooldown > 0) return;

    submitLock.current = true;
    setIsLoading(true);
    setServerError(null);

    try {
      await sendCode();
    } catch (error) {
      setServerError(firebaseMessage(error));
    } finally {
      submitLock.current = false;
      setIsLoading(false);
    }
  };

  const onSubmit = async () => {
    if (submitLock.current) {
      return;
    }

    setServerError(null);

    const validationErrors = validateRegistration(form);

    setErrors(validationErrors);

    if (hasValidationErrors(validationErrors)) {
      // Send the user back if the problem is on step 1
      if (STEP_ONE_FIELDS.some((field) => validationErrors[field])) {
        setStep(1);
      }
      return;
    }

    if (confirmation && !verified && code.length !== CODE_LENGTH) {
      setServerError(`Enter the ${CODE_LENGTH}-digit code we sent you.`);
      return;
    }

    submitLock.current = true;
    setIsLoading(true);

    try {
      // 1. Send the SMS
      if (!confirmation) {
        await sendCode();
        return;
      }

      // 2. Check the code
      if (!verified) {
        const credential = await confirmation.confirm(code);

        if (!credential?.user) {
          throw new Error("Verification failed");
        }

        setVerified(true);
      }

      // 3. Register with the Firebase token (the server checks it)
      const user = getAuth().currentUser;

      if (!user) {
        throw new Error("Verification failed");
      }

      const idToken = await user.getIdToken();

      const data = normalizeRegistration({
        username: form.username,
        password: form.password,
        phone_number: form.phone_number,
      });

      await register({ ...data, firebase_id_token: idToken });

      // The app uses its own session, so drop the Firebase one
      await signOut(getAuth()).catch(() => {});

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
        },
      );
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message);
      } else {
        setServerError(firebaseMessage(error));
      }
    } finally {
      submitLock.current = false;
      setIsLoading(false);
    }
  };

  /* ---------- BUTTON LABEL ---------- */

  const submitLabel = !confirmation
    ? "Send Code"
    : verified
      ? "Create Account"
      : "Verify & Register";

  /* ---------- USER INTERFACE ---------- */

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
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
        <Text style={styles.headerText}>Getting Started</Text>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>
          {step === 1 ? "Something good starts here." : "Verify your number."}
        </Text>

        <Text style={styles.subtitle}>
          {step === 1
            ? "Click, Discover, Make Deals!  (Step 1 of 2)"
            : "Step 2 of 2"}
        </Text>

        <View style={styles.card}>
          {step === 1 ? (
            <>
              {/* Username */}

              <View style={styles.field}>
                <View style={styles.inputWrapper}>
                  <TextInput
                    value={form.username}
                    onChangeText={(value) => updateField("username", value)}
                    style={[styles.input, errors.username && styles.inputError]}
                    placeholder="Username"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="username"
                    editable={!isLoading}
                  />
                </View>

                {errors.username && (
                  <Text style={styles.errorText}>{errors.username}</Text>
                )}
              </View>

              {/* Password */}

              <View style={styles.field}>
                <View style={styles.inputWrapper}>
                  <TextInput
                    value={form.password}
                    onChangeText={(value) => updateField("password", value)}
                    style={[styles.input, errors.password && styles.inputError]}
                    placeholder="Password"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="new-password"
                    secureTextEntry={hidePassword}
                    editable={!isLoading}
                  />

                  <TouchableOpacity
                    style={styles.eye}
                    onPress={() => setHidePassword((current) => !current)}
                    disabled={isLoading}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Ionicons
                      name={hidePassword ? "eye-off-outline" : "eye-outline"}
                      size={22}
                      color={isLoading ? colors.border : colors.textMuted}
                    />
                  </TouchableOpacity>
                </View>

                {errors.password && (
                  <Text style={styles.errorText}>{errors.password}</Text>
                )}
              </View>

              {/* Confirm Password */}

              <View style={styles.field}>
                <View style={styles.inputWrapper}>
                  <TextInput
                    value={form.confirm_password}
                    onChangeText={(value) =>
                      updateField("confirm_password", value)
                    }
                    style={[
                      styles.input,
                      errors.confirm_password && styles.inputError,
                    ]}
                    placeholder="Confirm Password"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry={hideConfirm}
                    editable={!isLoading}
                  />

                  <TouchableOpacity
                    style={styles.eye}
                    onPress={() => setHideConfirm((current) => !current)}
                    disabled={isLoading}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Ionicons
                      name={hideConfirm ? "eye-off-outline" : "eye-outline"}
                      size={22}
                      color={isLoading ? colors.border : colors.textMuted}
                    />
                  </TouchableOpacity>
                </View>

                {errors.confirm_password && (
                  <Text style={styles.errorText}>
                    {errors.confirm_password}
                  </Text>
                )}
              </View>

              {/* Next Button */}

              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.button}
                onPress={onNext}
              >
                <Text style={styles.buttonText}>Next</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              {/* Contact Number */}

              <View style={styles.field}>
                <PhoneInput
                  country="PH"
                  placeholder="Mobile Number"
                  placeholderTextColor="#9CA3AF"
                  value={form.phone_number}
                  onChange={(value) => {
                    updateField("phone_number", value ?? "");
                  }}
                  style={[
                    styles.input,
                    errors.phone_number && styles.inputError,
                  ]}
                  editable={!isLoading}
                />

                {errors.phone_number && (
                  <Text style={styles.errorText}>{errors.phone_number}</Text>
                )}
              </View>

              {/* Verification Code */}

              {confirmation && (
                <View style={styles.field}>
                  <View style={styles.inputWrapper}>
                    <TextInput
                      value={code}
                      onChangeText={(value) =>
                        setCode(value.replace(/\D/g, "").slice(0, CODE_LENGTH))
                      }
                      style={styles.input}
                      placeholder={`${CODE_LENGTH}-digit code`}
                      placeholderTextColor={colors.textMuted}
                      keyboardType="number-pad"
                      autoComplete="sms-otp"
                      textContentType="oneTimeCode"
                      maxLength={CODE_LENGTH}
                      editable={!isLoading && !verified}
                    />

                    {verified && (
                      <View style={styles.eye}>
                        <Ionicons
                          name="checkmark-circle"
                          size={22}
                          color={colors.primary}
                        />
                      </View>
                    )}
                  </View>

                  {!verified && (
                    <TouchableOpacity
                      onPress={() => {
                        void onResend();
                      }}
                      disabled={isLoading || cooldown > 0}
                      style={styles.resend}
                    >
                      <Text
                        style={[
                          styles.link,
                          (isLoading || cooldown > 0) && styles.linkDisabled,
                        ]}
                      >
                        {cooldown > 0
                          ? `Resend code in ${cooldown}s`
                          : "Resend code"}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* Phone Number Note */}

              <Text style={styles.note}>
                Note: Your phone number can also be used to reset your password.
              </Text>

              {/* Server Error */}

              {serverError && (
                <View style={styles.errorBox}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={18}
                    color="#B91C1C"
                  />

                  <Text style={styles.serverErrorText}>{serverError}</Text>
                </View>
              )}

              {/* Submit Button */}

              <TouchableOpacity
                activeOpacity={0.85}
                style={[styles.button, isLoading && styles.buttonDisabled]}
                onPress={() => {
                  void onSubmit();
                }}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color={colors.textGreenBg} />
                ) : (
                  <Text style={styles.buttonText}>{submitLabel}</Text>
                )}
              </TouchableOpacity>

              {/* Back */}

              <TouchableOpacity
                onPress={() => setStep(1)}
                disabled={isLoading}
                style={styles.back}
              >
                <Text style={styles.link}>Back</Text>
              </TouchableOpacity>
            </>
          )}

          {/* Login Link */}

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account? </Text>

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
              <Text style={styles.link}>Log in Here</Text>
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
    fontSize: 16,
    fontWeight: "700",
  },

  resend: {
    alignSelf: "flex-end",
    marginTop: 8,
  },

  back: {
    alignSelf: "center",
    marginTop: 16,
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

  linkDisabled: {
    color: colors.textMuted,
  },
});
