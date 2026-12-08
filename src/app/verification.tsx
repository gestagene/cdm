import LiveSelfieCamera from "../components/LiveSelfieCamera";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Alert,
  Image,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { CameraView, useCameraPermissions } from "expo-camera";

import type { CameraCapturedPicture } from "expo-camera";

import type { Directory } from "expo-file-system";

import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../constants/theme";

import {
  validateStudentID,
  type IDValidationResult,
} from "../utils/idValidation";

import {
  FaceDetectionProvider,
  useFaceDetection,
} from "@infinitered/react-native-mlkit-face-detection";

import {
  createVerificationSession,
  storeVerificationPhoto,
  deleteVerificationPhoto,
  clearVerificationSession,
} from "../utils/verificationFiles";

import { useAuth } from "../hooks/useAuth";
import {
  getVerificationStatus,
  submitVerification,
  getRejectionMessage,
} from "../services/verificationService";
import type {
  VerificationResponse,
  VerificationStatusResponse,
} from "../types/verification";

/* ---------- TYPES ---------- */

type Step = "id" | "selfie" | "complete";

type CapturedFile = {
  uri: string;
  name: string;
  type: string;
  width: number;
  height: number;
};

/* ---------- DESIGN TOKENS ----------
 * Typography is taken from Step 1 (ID capture) and reused on every step,
 * so titles, descriptions and labels look identical throughout the flow.
 */

const type = {
  title: { fontSize: 18, fontWeight: "800" as const },
  body: { fontSize: 12, lineHeight: 18, fontWeight: "400" as const },
  label: { fontSize: 13, fontWeight: "600" as const },
  button: { fontSize: 15, fontWeight: "700" as const },
  buttonSecondary: { fontSize: 14, fontWeight: "600" as const },
  caption: { fontSize: 11, lineHeight: 16, fontWeight: "400" as const },
};

const feedback = {
  successBg: "#E8F5E9",
  successBorder: "#A5D6A7",
  errorBg: "#FEE2E2",
  errorBorder: "#FCA5A5",
  errorText: "#B91C1C",
};

const SCAN_HINT = "Position your student ID inside the frame.";

/* ---------- VERIFICATION SCREEN ---------- */

export default function Verification() {
  return (
    <FaceDetectionProvider>
      <VerificationScreen />
    </FaceDetectionProvider>
  );
}

function VerificationScreen() {
  const detector = useFaceDetection();
  const detectorRef = useRef(detector);
  const [, setStudentNumber] = useState<string | null>(null);

  useEffect(() => {
    detectorRef.current = detector;
  }, [detector]);

  const validationLock = useRef(false);

  const [isValidating, setIsValidating] = useState(false);

  const [validation, setValidation] = useState<IDValidationResult | null>(null);

  const [validatedUri, setValidatedUri] = useState<string | null>(null);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const cameraRef = useRef<CameraView>(null);
  const captureLock = useRef(false);

  // Tracks whether the screen is still mounted.
  const isMounted = useRef(false);

  // Dedicated folder for this verification attempt.
  const sessionDirectory = useRef<Directory | null>(null);

  const [permission, requestPermission] = useCameraPermissions();

  const [step, setStep] = useState<Step>("id");

  const [storageReady, setStorageReady] = useState(false);

  const [storageError, setStorageError] = useState(false);

  const [cameraReady, setCameraReady] = useState(false);

  const [isCapturing, setIsCapturing] = useState(false);

  const [autoScanEnabled, setAutoScanEnabled] = useState(false);
  const [scanMessage, setScanMessage] = useState(SCAN_HINT);
  const [appActive, setAppActive] = useState(
    AppState.currentState === "active",
  );
  const prevalidatedPhoto = useRef<{
    uri: string;
    result: IDValidationResult;
  } | null>(null);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setAppActive(state === "active");
    });
    return () => subscription.remove();
  }, []);

  const [cameraError, setCameraError] = useState<string | null>(null);

  const [cameraSession, setCameraSession] = useState(0);

  const [preview, setPreview] = useState<CameraCapturedPicture | null>(null);

  const [idFile, setIdFile] = useState<CapturedFile | null>(null);

  const [selfieFile, setSelfieFile] = useState<CapturedFile | null>(null);

  const { refreshUser } = useAuth();
  const [serverStatus, setServerStatus] =
    useState<VerificationStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusRetry, setStatusRetry] = useState(0);
  const [submissionResult, setSubmissionResult] =
    useState<VerificationResponse | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLock = useRef(false);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const controller = new AbortController();
    void getVerificationStatus(controller.signal)
      .then((status) => {
        if (controller.signal.aborted) return;
        setServerStatus(status);
        setStatusError(null);
        if (status.id_verified) void refreshUser().catch(() => {});
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setStatusError(
            error instanceof Error
              ? error.message
              : "Unable to load verification status.",
          );
        }
      });
    return () => controller.abort();
  }, [statusRetry, refreshUser]);

  useEffect(() => {
    if (!isSubmitting) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => true,
    );
    return () => subscription.remove();
  }, [isSubmitting]);

  const retryStatus = () => {
    setStatusError(null);
    setServerStatus(null);
    setStatusRetry((value) => value + 1);
  };

  const handleSubmit = async () => {
    if (submitLock.current || !idFile || !selfieFile || submissionResult)
      return;
    submitLock.current = true;
    setIsSubmitting(true);
    try {
      const current = await getVerificationStatus();
      if (!isMounted.current) return;
      setServerStatus(current);
      if (
        current.id_verified ||
        current.latest_status === "pending" ||
        current.attempts_left <= 0
      ) {
        if (current.id_verified) await refreshUser().catch(() => {});
        return;
      }
      const result = await submitVerification({
        studentId: idFile,
        selfie: selfieFile,
      });
      if (!isMounted.current) return;
      setSubmissionResult(result);
      deleteVerificationPhoto(idFile.uri);
      deleteVerificationPhoto(selfieFile.uri);
      setIdFile(null);
      setSelfieFile(null);
      try {
        const updated = await getVerificationStatus();
        if (isMounted.current) setServerStatus(updated);
      } catch {
        if (isMounted.current) setServerStatus(null);
      }
      if (result.status === "approved") {
        try {
          await refreshUser();
        } catch {
          if (isMounted.current)
            Alert.alert(
              "Verified",
              "Your ID was approved. Refresh your account details later.",
            );
        }
      }
    } catch (error) {
      if (isMounted.current)
        Alert.alert(
          "Verification request",
          error instanceof Error
            ? error.message
            : "Unable to submit verification. Check your status before retrying.",
        );
    } finally {
      submitLock.current = false;
      if (isMounted.current) setIsSubmitting(false);
    }
  };

  /* ---------- SESSION LIFECYCLE ---------- */

  useEffect(() => {
    isMounted.current = true;
    let cancelled = false;

    const initializeStorage = async () => {
      if (Platform.OS === "web") return;

      await Promise.resolve();

      if (cancelled || !isMounted.current) return;

      try {
        sessionDirectory.current = createVerificationSession();

        setStorageReady(true);
        setStorageError(false);
      } catch (error) {
        console.error("VERIFICATION STORAGE ERROR:", error);
        setStorageReady(false);
        setStorageError(true);
      }
    };

    void initializeStorage();

    return () => {
      cancelled = true;
      isMounted.current = false;
      const directory = sessionDirectory.current;
      sessionDirectory.current = null;
      clearVerificationSession(directory);
    };
  }, []);

  /* ---------- RETRY STORAGE ---------- */

  const retryStorage = () => {
    try {
      if (
        sessionDirectory.current &&
        !clearVerificationSession(sessionDirectory.current)
      ) {
        throw new Error("Unable to clean previous session.");
      }

      sessionDirectory.current = createVerificationSession();

      setStorageError(false);
      setStorageReady(true);
    } catch (error) {
      console.error("STORAGE RETRY FAILED:", error);

      Alert.alert("Storage Error", "Unable to prepare temporary storage.");
    }
  };

  /* ---------- CAMERA PERMISSION ---------- */

  const handlePermission = async () => {
    try {
      if (permission && !permission.canAskAgain) {
        await Linking.openSettings();
        return;
      }

      const result = await requestPermission();

      console.log("CAMERA PERMISSION:", result.granted);

      if (!result.granted) {
        Alert.alert(
          "Permission Required",
          "Camera access is required to capture your photos.",
        );
      }
    } catch (error) {
      console.error("PERMISSION ERROR:", error);
    }
  };

  /* ---------- CAMERA CAPTURE ---------- */

  const capturePhoto = useCallback(
    async (automatic = false) => {
      const camera = cameraRef.current;
      const directory = sessionDirectory.current;
      if (
        !camera ||
        !cameraReady ||
        captureLock.current ||
        !directory ||
        step !== "id" ||
        preview ||
        AppState.currentState !== "active"
      )
        return;

      const sessionActive = () =>
        isMounted.current &&
        sessionDirectory.current === directory &&
        cameraRef.current === camera &&
        AppState.currentState === "active";

      let originalUri: string | null = null;
      let storedUri: string | null = null;
      captureLock.current = true;
      setIsCapturing(true);

      try {
        if (automatic) setScanMessage("Hold still. Scanning student ID...");
        const photo = await camera.takePictureAsync({
          quality: 0.95,
          base64: false,
          exif: false,
        });
        if (!photo?.uri) throw new Error("No image returned.");
        if (__DEV__) {
          console.log("ID IMAGE RESOLUTION:", photo.width, "x", photo.height);
        }
        originalUri = photo.uri;
        if (!sessionActive()) return;

        let automaticResult: IDValidationResult | null = null;
        if (automatic) {
          const idResult = await validateStudentID(originalUri);
          if (!sessionActive()) return;
          if (!idResult.valid || !idResult.studentNumber) {
            setScanMessage(idResult.message);
            console.log("AUTO ID SCAN: RETRY");
            return;
          }
          const result = await detectorRef.current.detectFaces(originalUri);
          if (!sessionActive()) return;
          if (!result || result.faces.length !== 1) {
            setScanMessage(
              !result
                ? "Portrait scanner unavailable. Try again."
                : result.faces.length === 0
                  ? "Portrait not detected. Move closer and avoid glare."
                  : "Keep only your student ID visible.",
            );
            return;
          }
          automaticResult = {
            ...idResult,
            valid: true,
            message: "CDM ID text, student number and portrait detected.",
          };
        }

        storedUri = storeVerificationPhoto(originalUri, directory, "id");
        originalUri = null; // The source was moved, not copied.
        if (!sessionActive()) return;
        prevalidatedPhoto.current = automaticResult
          ? { uri: storedUri, result: automaticResult }
          : null;
        setCameraReady(false);
        setValidation(null);
        setValidatedUri(null);
        setIsValidating(true);
        validationLock.current = true;
        setPreview({ ...photo, uri: storedUri });
        storedUri = null; // The review screen owns this file now.
        console.log(
          automatic
            ? "AUTOMATIC ID CAPTURE SUCCESS"
            : "MANUAL ID CAPTURE SUCCESS",
        );
      } catch (error) {
        console.error("ID CAPTURE ERROR:", error);
        if (sessionActive()) {
          if (automatic) setScanMessage("Unable to scan. Hold your ID steady.");
          else
            Alert.alert("Capture Failed", "Unable to capture your student ID.");
        }
      } finally {
        deleteVerificationPhoto(originalUri);
        deleteVerificationPhoto(storedUri);
        captureLock.current = false;
        if (isMounted.current) setIsCapturing(false);
      }
    },
    [cameraReady, step, preview],
  );

  const capturePhotoRef = useRef(capturePhoto);

  useEffect(() => {
    capturePhotoRef.current = capturePhoto;
  }, [capturePhoto]);

  useEffect(() => {
    if (
      step !== "id" ||
      !autoScanEnabled ||
      !cameraReady ||
      !storageReady ||
      !permission?.granted ||
      preview ||
      cameraError ||
      isCapturing ||
      !appActive
    )
      return;
    const timer = setTimeout(() => {
      void capturePhotoRef.current(true);
    }, 2500);
    return () => clearTimeout(timer);
  }, [
    step,
    autoScanEnabled,
    cameraReady,
    storageReady,
    permission?.granted,
    preview,
    cameraError,
    isCapturing,
    cameraSession,
    appActive,
  ]);

  const handleLiveSelfieCapture = (photo: {
    uri: string;
    width: number;
    height: number;
  }) => {
    if (!isMounted.current || !sessionDirectory.current || step !== "selfie") {
      deleteVerificationPhoto(photo.uri);
      return;
    }

    let storedUri: string | null = null;

    try {
      storedUri = storeVerificationPhoto(
        photo.uri,
        sessionDirectory.current,
        "selfie",
      );

      setValidation(null);
      setValidatedUri(null);
      setIsValidating(true);

      validationLock.current = true;

      setPreview({
        ...photo,
        uri: storedUri,
        format: "jpg",
      });

      console.log("LIVE SELFIE CAPTURE SUCCESS");
      if (__DEV__) {
        console.log("SELFIE IMAGE RESOLUTION:", photo.width, "x", photo.height);
      }
    } catch (error) {
      deleteVerificationPhoto(photo.uri);
      deleteVerificationPhoto(storedUri);

      validationLock.current = false;

      setIsValidating(false);

      setCameraSession((current) => current + 1);

      console.error("LIVE SELFIE CAPTURE FAILED:", error);

      Alert.alert(
        "Capture Failed",
        "Unable to capture your selfie. Please try again.",
      );
    }
  };

  /* ---------- PHOTO VALIDATION ---------- */

  useEffect(() => {
    if (!preview || step === "complete") {
      return;
    }

    const cached = prevalidatedPhoto.current;
    if (cached?.uri === preview.uri) {
      setValidation(cached.result);
      setValidatedUri(preview.uri);
      setIsValidating(false);
      validationLock.current = false;
      console.log("AUTO ID VALIDATION: CONFIRMED");
      return;
    }

    let cancelled = false;
    const uri = preview.uri;

    validationLock.current = true;
    setIsValidating(true);
    setValidation(null);
    setValidatedUri(null);

    async function scanPhoto() {
      let outcome: IDValidationResult;

      try {
        const idResult =
          step === "id"
            ? await validateStudentID(uri)
            : { valid: true, message: "" };

        if (cancelled) {
          return;
        }

        if (!idResult.valid) {
          outcome = idResult;
        } else {
          const result = await detectorRef.current.detectFaces(uri);

          if (!result) {
            outcome = {
              valid: false,
              message: "Face scanner unavailable. Please retake your photo.",
            };
          } else if (result.faces.length === 0) {
            outcome = {
              valid: false,
              message:
                step === "id"
                  ? "No student portrait detected. Move closer and retake your ID."
                  : "No face detected. Find a well-lit area, position your face inside the oval, and try again.",
            };
          } else if (result.faces.length !== 1) {
            outcome = {
              valid: false,
              message:
                "Multiple faces detected. Make sure only one face is visible.",
            };
          } else {
            outcome = {
              ...idResult,
              valid: true,
              message:
                step === "id"
                  ? "CDM ID text, student number and portrait detected."
                  : "Face detected successfully.",
            };
          }
        }
      } catch {
        outcome = {
          valid: false,
          message:
            "Unable to validate this photo. Please retake and try again.",
        };
      }

      if (!cancelled && isMounted.current) {
        setValidation(outcome);
        setValidatedUri(uri);
        setIsValidating(false);
        validationLock.current = false;

        console.log(
          "PHOTO VALIDATION:",
          step,
          outcome.valid ? "PASSED" : "FAILED",
          outcome.message,
        );
      }
    }

    void scanPhoto();

    return () => {
      cancelled = true;
    };
  }, [preview, step]);

  /* ---------- ACCEPT CAPTURED PHOTO ---------- */

  const confirmPhoto = () => {
    if (
      !preview ||
      step === "complete" ||
      validationLock.current ||
      isValidating ||
      !validation?.valid ||
      validatedUri !== preview.uri
    ) {
      console.log("PHOTO CONFIRMATION BLOCKED");
      return;
    }

    const file: CapturedFile = {
      uri: preview.uri,

      name: step === "id" ? "student-id.jpg" : "selfie.jpg",

      type: "image/jpeg",
      width: preview.width,
      height: preview.height,
    };

    if (step === "id") {
      if (!validation?.studentNumber) {
        Alert.alert("Missing Student Number", "Please retake your student ID.");
        return;
      }

      setStudentNumber(validation.studentNumber);
      setIdFile(file);

      setPreview(null);
      setValidation(null);
      setValidatedUri(null);
      setIsValidating(false);
      validationLock.current = false;
      setCameraReady(false);
      setCameraError(null);
      setStep("selfie");

      console.log("ID STEP COMPLETED");
      console.log("NEXT STEP: SELFIE");

      return;
    }

    if (!idFile) {
      Alert.alert(
        "Missing Student ID",
        "Please capture your student ID again.",
      );

      restartVerification();
      return;
    }

    setSelfieFile(file);

    console.log("SELFIE STEP COMPLETED");
    console.log("BOTH IMAGE FILES READY");

    setPreview(null);
    setValidation(null);
    setValidatedUri(null);
    setIsValidating(false);
    validationLock.current = false;
    setCameraReady(false);
    setStep("complete");
  };

  /* ---------- RETAKE PHOTO ---------- */

  const retakePhoto = () => {
    if (validationLock.current) {
      return;
    }
    console.log("RETAKE PHOTO:", step);
    prevalidatedPhoto.current = null;
    setScanMessage(SCAN_HINT);

    // Delete the rejected photo before retaking.
    const deleted = deleteVerificationPhoto(preview?.uri);

    if (!deleted) {
      Alert.alert(
        "Cleanup Failed",
        "Unable to remove the previous photo. Please try again.",
      );

      return;
    }

    setPreview(null);
    setValidation(null);
    setValidatedUri(null);
    setIsValidating(false);
    validationLock.current = false;
    setCameraReady(false);
    setCameraError(null);

    setCameraSession((current) => current + 1);
  };

  /* ---------- RESTART VERIFICATION ---------- */

  const restartVerification = () => {
    if (submitLock.current) return;
    if (!clearVerificationSession(sessionDirectory.current)) {
      Alert.alert(
        "Cleanup Failed",
        "Unable to remove previous verification files.",
      );

      return;
    }

    sessionDirectory.current = null;

    setSubmissionResult(null);
    retryStatus();
    setIdFile(null);
    setSelfieFile(null);
    setStudentNumber(null);
    prevalidatedPhoto.current = null;
    setScanMessage(SCAN_HINT);
    setPreview(null);
    setValidation(null);
    setValidatedUri(null);
    setIsValidating(false);
    validationLock.current = false;
    setCameraReady(false);
    setCameraError(null);
    setStep("id");

    try {
      sessionDirectory.current = createVerificationSession();

      setStorageReady(true);
      setStorageError(false);

      console.log("VERIFICATION RESTARTED");
    } catch (error) {
      console.error("SESSION RESTART FAILED:", error);

      setStorageReady(false);
      setStorageError(true);
    }

    setCameraSession((current) => current + 1);
  };

  /* ---------- EXIT VERIFICATION ---------- */

  const exitVerification = () => {
    if (submitLock.current || isCapturing || validationLock.current) {
      return;
    }

    // Leaving the screen discards temporary files.
    if (!clearVerificationSession(sessionDirectory.current)) {
      Alert.alert(
        "Cleanup Failed",
        "Unable to remove temporary photos. Please try again.",
      );

      return;
    }

    sessionDirectory.current = null;

    console.log("VERIFICATION CLOSED");

    router.back();
  };

  const handleBack = () => {
    if (submitLock.current || isCapturing || validationLock.current) {
      return;
    }

    if (step === "complete") {
      exitVerification();
      return;
    }

    if (!preview && !idFile && !selfieFile) {
      exitVerification();
      return;
    }

    Alert.alert(
      "Cancel Verification?",
      "Your captured photos will be deleted.",
      [
        {
          text: "Continue",
          style: "cancel",
        },
        {
          text: "Discard Photos",
          style: "destructive",
          onPress: exitVerification,
        },
      ],
    );
  };

  /* ---------- CURRENT STEP ---------- */

  const stepNumber = step === "id" ? 1 : step === "selfie" ? 2 : 3;

  /* ---------- SHARED UI ---------- */

  const renderHeader = () => (
    <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
      <TouchableOpacity
        style={styles.backButton}
        onPress={handleBack}
        disabled={isSubmitting || isCapturing || isValidating}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Ionicons name="chevron-back" size={26} color={colors.textGreenBg} />
      </TouchableOpacity>

      <Text style={styles.headerTitle}>ID Verification</Text>
    </View>
  );

  const renderProgress = () => (
    <View style={styles.progressContainer}>
      <Text style={styles.progressText}>Step {stepNumber} of 3</Text>

      <View style={styles.progressRow}>
        {[1, 2, 3].map((number) => (
          <View
            key={number}
            style={[
              styles.progressBar,
              number <= stepNumber && styles.progressActive,
            ]}
          />
        ))}
      </View>
    </View>
  );

  // Title + description block used by every step.
  const renderInstructions = (title: string, description: string) => (
    <View style={styles.instructions}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
    </View>
  );

  /* ---------- WEB FALLBACK ---------- */

  if (Platform.OS === "web") {
    return (
      <View style={styles.container}>
        {renderHeader()}

        <View style={styles.centerContent}>
          <Ionicons
            name="phone-portrait-outline"
            size={64}
            color={colors.primary}
          />

          <Text style={styles.title}>Mobile Device Required</Text>

          <Text style={styles.description}>
            Please use the mobile application to capture your student ID and
            selfie.
          </Text>
        </View>
      </View>
    );
  }

  /* ---------- STORAGE ERROR ---------- */

  if (storageError) {
    return (
      <View style={styles.container}>
        {renderHeader()}

        <View style={styles.centerContent}>
          <Ionicons
            name="alert-circle-outline"
            size={64}
            color={colors.error}
          />

          <Text style={styles.title}>Storage Error</Text>

          <Text style={styles.description}>
            Unable to prepare temporary storage for your verification photos.
          </Text>

          <TouchableOpacity style={styles.primaryButton} onPress={retryStorage}>
            <Text style={styles.primaryButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  /* ---------- STORAGE LOADING ---------- */

  if (!storageReady) {
    return (
      <View style={styles.container}>
        {renderHeader()}

        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={colors.primary} />

          <Text style={styles.description}>Preparing verification...</Text>
        </View>
      </View>
    );
  }

  /* ---------- SERVER STATUS ---------- */

  if (
    step !== "complete" &&
    (!serverStatus ||
      statusError ||
      serverStatus.id_verified ||
      serverStatus.latest_status === "pending" ||
      serverStatus.attempts_left <= 0)
  ) {
    return (
      <View style={styles.container}>
        {renderHeader()}
        <View style={styles.centerContent}>
          {!serverStatus && !statusError ? (
            <ActivityIndicator size="large" color={colors.primary} />
          ) : (
            <Ionicons
              name={
                serverStatus?.id_verified
                  ? "checkmark-circle"
                  : "information-circle-outline"
              }
              size={64}
              color={colors.primary}
            />
          )}
          <Text style={styles.title}>
            {statusError
              ? "Unable to load status"
              : serverStatus?.id_verified
                ? "Student ID verified"
                : serverStatus?.latest_status === "pending"
                  ? "Verification pending"
                  : serverStatus
                    ? "Attempt limit reached"
                    : "Checking verification..."}
          </Text>
          <Text style={styles.description}>
            {statusError ??
              (serverStatus?.id_verified
                ? "Your student ID has already been approved."
                : serverStatus?.latest_status === "pending"
                  ? "Your submission is awaiting a decision."
                  : serverStatus
                    ? "No verification attempts remain. Please try again later."
                    : "Please wait.")}
          </Text>
          {(serverStatus || statusError) && (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={retryStatus}
            >
              <Text style={styles.primaryButtonText}>Refresh Status</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  /* ---------- COMPLETION SCREEN ---------- */

  if (step === "complete") {
    const approved =
      submissionResult?.status === "approved" || serverStatus?.id_verified;
    const pending =
      !approved &&
      (submissionResult?.status === "pending" ||
        serverStatus?.latest_status === "pending");
    const rejected =
      !approved && !pending && submissionResult?.status === "rejected";
    const blocked =
      approved || pending || (serverStatus?.attempts_left ?? 0) <= 0;

    return (
      <View style={styles.container}>
        {renderHeader()}
        {renderProgress()}
        <View style={styles.centerContent}>
          <View
            style={[
              styles.statusCircle,
              rejected && { borderColor: colors.error },
            ]}
          >
            <Ionicons
              name={
                approved
                  ? "checkmark"
                  : rejected
                    ? "close-circle-outline"
                    : "information-circle-outline"
              }
              size={64}
              color={rejected ? colors.error : colors.primary}
            />
          </View>
          <Text style={styles.title}>
            {approved
              ? "Verification approved!"
              : pending
                ? "Verification pending"
                : rejected
                  ? "Verification rejected"
                  : blocked
                    ? "Check verification status"
                    : "Ready to submit"}
          </Text>
          <Text style={styles.description}>
            {approved
              ? "Your student ID has been verified."
              : pending
                ? "Your submission is awaiting a decision."
                : rejected
                  ? getRejectionMessage(submissionResult?.reject_reason ?? null)
                  : blocked
                    ? "Check your current verification status before proceeding."
                    : "Your student ID and selfie passed the initial photo checks. Submit both to verify your identity."}
          </Text>
          <Text style={styles.note}>
            {serverStatus
              ? `Attempts remaining: ${serverStatus.attempts_left}`
              : "Remaining attempts unavailable."}
          </Text>

          <View style={styles.actions}>
            {!submissionResult && !blocked && idFile && selfieFile && (
              <TouchableOpacity
                style={[styles.primaryButton, isSubmitting && styles.disabled]}
                disabled={isSubmitting}
                onPress={() => {
                  void handleSubmit();
                }}
              >
                {isSubmitting ? (
                  <ActivityIndicator color={colors.textGreenBg} />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    Submit Verification
                  </Text>
                )}
              </TouchableOpacity>
            )}
            {!isSubmitting &&
              !approved &&
              !pending &&
              (rejected || !submissionResult) && (
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={restartVerification}
                >
                  <Ionicons
                    name="refresh-outline"
                    size={20}
                    color={colors.primary}
                  />
                  <Text style={styles.secondaryButtonText}>Start Again</Text>
                </TouchableOpacity>
              )}
            <TouchableOpacity
              style={[styles.secondaryButton, isSubmitting && styles.disabled]}
              disabled={isSubmitting}
              onPress={exitVerification}
            >
              <Text style={styles.secondaryButtonText}>
                {submissionResult || blocked ? "Done" : "Cancel"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  /* ---------- PERMISSION LOADING ---------- */

  if (!permission) {
    return (
      <View style={styles.container}>
        {renderHeader()}

        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={colors.primary} />

          <Text style={styles.description}>Checking camera permission...</Text>
        </View>
      </View>
    );
  }

  /* ---------- REQUEST PERMISSION ---------- */

  if (!permission.granted) {
    return (
      <View style={styles.container}>
        {renderHeader()}
        {renderProgress()}

        <View style={styles.centerContent}>
          <Ionicons name="camera-outline" size={72} color={colors.primary} />

          <Text style={styles.title}>Camera Permission</Text>

          <Text style={styles.description}>
            Allow camera access to capture your student ID and selfie.
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={handlePermission}
          >
            <Text style={styles.primaryButtonText}>
              {permission.canAskAgain ? "Allow Camera Access" : "Open Settings"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  /* ---------- PHOTO REVIEW SCREEN ---------- */

  if (preview) {
    const bannerState = isValidating
      ? styles.bannerNeutral
      : validation?.valid
        ? styles.bannerSuccess
        : styles.bannerError;
    const bannerTextColor = validation?.valid
      ? colors.primary
      : feedback.errorText;
    const confirmDisabled =
      !validation?.valid || isValidating || validatedUri !== preview.uri;

    return (
      <View style={styles.container}>
        {renderHeader()}
        {renderProgress()}

        {renderInstructions(
          step === "id" ? "Review your Student ID" : "Review your Selfie",
          "Make sure your photo is clear before continuing.",
        )}

        <View style={styles.imageContainer}>
          <Image
            key={preview.uri}
            source={{ uri: preview.uri }}
            style={[
              styles.previewImage,
              step === "selfie" && { transform: [{ scaleX: -1 }] },
            ]}
            resizeMode="contain"
          />
        </View>

        <View
          style={[styles.bottomPanel, { paddingBottom: insets.bottom + 20 }]}
        >
          <View
            accessibilityLiveRegion="polite"
            style={[styles.banner, bannerState]}
          >
            {isValidating ? (
              <>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.bannerNeutralText}>
                  {step === "id"
                    ? "Checking student ID..."
                    : "Detecting face..."}
                </Text>
              </>
            ) : (
              <>
                <Ionicons
                  name={validation?.valid ? "checkmark-circle" : "alert-circle"}
                  size={22}
                  color={bannerTextColor}
                />
                <Text style={[styles.bannerText, { color: bannerTextColor }]}>
                  {validation?.message || "Waiting for validation..."}
                </Text>
              </>
            )}
          </View>

          <TouchableOpacity
            style={[styles.primaryButton, confirmDisabled && styles.disabled]}
            disabled={confirmDisabled}
            onPress={confirmPhoto}
          >
            <Text style={styles.primaryButtonText}>
              {step === "id" ? "Confirm ID & Continue" : "Confirm Selfie"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryButton, isValidating && styles.disabled]}
            disabled={isValidating}
            onPress={retakePhoto}
          >
            <Ionicons name="refresh-outline" size={20} color={colors.primary} />

            <Text style={styles.secondaryButtonText}>Retake Photo</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  /* ---------- LIVE SELFIE CAMERA ---------- */

  if (String(step) === "selfie") {
    return (
      <View style={styles.container}>
        {renderHeader()}
        {renderProgress()}

        {renderInstructions(
          "Take a Selfie",
          "Position your face inside the oval. Make sure the area is well-lit.",
        )}

        {/* Same rounded frame as the ID camera so both steps line up. */}
        <View style={styles.cameraContainer}>
          <LiveSelfieCamera
            key={`selfie-${cameraSession}`}
            onCapture={handleLiveSelfieCapture}
          />
        </View>

        <View style={{ height: insets.bottom + 12 }} />
      </View>
    );
  }

  /* ---------- LIVE ID CAMERA SCREEN ---------- */

  return (
    <View style={styles.container}>
      {renderHeader()}
      {renderProgress()}

      {renderInstructions(
        "Capture Student ID",
        "Hold your student ID vertically inside the frame and move a little closer.",
      )}

      <View style={styles.cameraContainer}>
        {!cameraError && (
          <CameraView
            key={`${step}-${cameraSession}`}
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing="back"
            mode="picture"
            animateShutter={false}
            onCameraReady={() => {
              console.log("CAMERA READY:", step);
              setCameraReady(true);
            }}
            onMountError={(error) => {
              console.error("CAMERA MOUNT ERROR:", step, error.message);

              setCameraReady(false);
              setCameraError(error.message);
            }}
          />
        )}

        {/* ---------- ALIGNMENT GUIDE ---------- */}

        {!cameraError && (
          <View pointerEvents="none" style={styles.cameraOverlay}>
            <View style={styles.idFrame}>
              <View style={[styles.corner, styles.topLeft]} />
              <View style={[styles.corner, styles.topRight]} />
              <View style={[styles.corner, styles.bottomLeft]} />
              <View style={[styles.corner, styles.bottomRight]} />
            </View>

            <Text style={styles.overlayText}>
              {autoScanEnabled ? scanMessage : "Keep all four corners visible"}
            </Text>
          </View>
        )}

        {/* ---------- CAMERA LOADING ---------- */}

        {!cameraReady && !cameraError && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color="#FFFFFF" />

            <Text style={styles.overlayText}>Starting camera...</Text>
          </View>
        )}

        {/* ---------- CAMERA ERROR ---------- */}

        {cameraError && (
          <View style={styles.loadingOverlay}>
            <Ionicons name="alert-circle-outline" size={48} color="#FFFFFF" />

            <Text style={styles.overlayText}>Unable to start camera.</Text>

            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => {
                setCameraReady(false);
                setCameraError(null);

                setCameraSession((current) => current + 1);
              }}
            >
              <Text style={styles.primaryButtonText}>Retry Camera</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ---------- CAPTURE CONTROLS ---------- */}

      <View
        style={[
          styles.captureControls,
          {
            paddingBottom: insets.bottom + 16,
          },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.7}
          style={[
            styles.shutterButton,
            (!cameraReady || isCapturing) && styles.disabled,
          ]}
          onPress={() => capturePhoto(false)}
          disabled={!cameraReady || isCapturing}
          accessibilityRole="button"
          accessibilityLabel="Capture Student ID"
        >
          {isCapturing ? (
            <ActivityIndicator color={colors.primary} size="large" />
          ) : (
            <View style={styles.shutterInner} />
          )}
        </TouchableOpacity>

        <Text style={styles.captureLabel}>
          {isCapturing
            ? "Scanning..."
            : autoScanEnabled
              ? "Auto scanning, or tap to capture now"
              : "Tap to capture your student ID"}
        </Text>

        <TouchableOpacity
          disabled={isCapturing}
          onPress={() => {
            setAutoScanEnabled((current) => !current);
            setScanMessage(SCAN_HINT);
          }}
          style={[
            styles.autoScanToggle,
            autoScanEnabled && styles.autoScanToggleOn,
            isCapturing && styles.disabled,
          ]}
          accessibilityRole="switch"
          accessibilityState={{ checked: autoScanEnabled }}
          accessibilityLabel="Automatic ID scanning"
        >
          <Ionicons
            name={autoScanEnabled ? "scan" : "scan-outline"}
            size={16}
            color={autoScanEnabled ? colors.textGreenBg : colors.primary}
          />
          <Text
            style={[
              styles.autoScanText,
              autoScanEnabled && styles.autoScanTextOn,
            ]}
          >
            {autoScanEnabled ? "Auto Scan: ON" : "Auto Scan: OFF"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/* ---------- STYLES ---------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  /* Header + progress */

  header: {
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 16,
  },

  backButton: {
    marginRight: 8,
  },

  headerTitle: {
    color: colors.textGreenBg,
    fontSize: 18,
    fontWeight: "bold",
  },

  progressContainer: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 4,
  },

  progressText: {
    color: colors.textMuted,
    ...type.body,
    fontWeight: "600",
    marginBottom: 8,
  },

  progressRow: {
    flexDirection: "row",
    gap: 8,
  },

  progressBar: {
    flex: 1,
    height: 5,
    borderRadius: 10,
    backgroundColor: colors.border,
  },

  progressActive: {
    backgroundColor: colors.primary,
  },

  /* Typography shared by every step */

  instructions: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 12,
    gap: 4,
  },

  title: {
    color: colors.primary,
    ...type.title,
    textAlign: "center",
  },

  description: {
    color: colors.textMuted,
    ...type.body,
    textAlign: "center",
  },

  note: {
    color: colors.textMuted,
    ...type.caption,
    textAlign: "center",
  },

  /* Camera (shared by ID + selfie) */

  cameraContainer: {
    flex: 1,
    marginHorizontal: 16,
    borderRadius: 20,
    overflow: "hidden",
  },

  cameraOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
  },

  idFrame: {
    width: "58%",
    maxWidth: 220,
    aspectRatio: 7 / 11,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.5)",
    borderRadius: 12,
  },

  corner: {
    position: "absolute",
    width: 30,
    height: 30,
    borderColor: "#FFFFFF",
  },

  topLeft: {
    top: -1,
    left: -1,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 12,
  },

  topRight: {
    top: -1,
    right: -1,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 12,
  },

  bottomLeft: {
    bottom: -1,
    left: -1,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 12,
  },

  bottomRight: {
    bottom: -1,
    right: -1,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 12,
  },

  overlayText: {
    ...type.body,
    fontWeight: "600",
    color: "#FFFFFF",
    textAlign: "center",
    marginTop: 16,
    backgroundColor: "rgba(255, 255, 255, 0.5)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    overflow: "hidden",
  },

  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#111111",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },

  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 16,
  },

  /* Capture controls */

  captureControls: {
    alignItems: "center",
    paddingTop: 16,
  },

  shutterButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },

  shutterInner: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.primary,
  },

  captureLabel: {
    color: colors.text,
    ...type.label,
    marginTop: 12,
    textAlign: "center",
  },

  autoScanToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.primary,
  },

  autoScanToggleOn: {
    backgroundColor: colors.primary,
  },

  autoScanText: {
    color: colors.primary,
    ...type.label,
  },

  autoScanTextOn: {
    color: colors.textGreenBg,
  },

  disabled: {
    opacity: 0.4,
  },

  /* Centered status / info screens */

  centerContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 28,
    paddingBottom: 30,
    gap: 12,
  },

  statusCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 4,
    borderColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },

  actions: {
    alignSelf: "stretch",
    marginTop: 8,
  },

  /* Photo review */

  imageContainer: {
    flex: 1,
    minHeight: 180,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    overflow: "hidden",
    marginHorizontal: 16,
  },

  previewImage: {
    width: "100%",
    height: "100%",
  },

  bottomPanel: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },

  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },

  bannerNeutral: {
    justifyContent: "center",
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },

  bannerSuccess: {
    borderColor: feedback.successBorder,
    backgroundColor: feedback.successBg,
  },

  bannerError: {
    borderColor: feedback.errorBorder,
    backgroundColor: feedback.errorBg,
  },

  bannerNeutralText: {
    color: colors.text,
    ...type.body,
    fontWeight: "600",
  },

  bannerText: {
    flex: 1,
    ...type.body,
    fontWeight: "600",
  },

  /* Buttons */

  primaryButton: {
    minHeight: 50,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingHorizontal: 16,
    marginTop: 12,
  },

  primaryButtonText: {
    color: colors.textGreenBg,
    ...type.button,
  },

  secondaryButton: {
    minHeight: 48,
    alignSelf: "stretch",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 14,
    marginTop: 12,
  },

  secondaryButtonText: {
    color: colors.primary,
    ...type.buttonSecondary,
  },
});
