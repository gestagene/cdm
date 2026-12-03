import { useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import {
  FaceCamera,
  useFaceCamera,
  useFaceValidation,
  useLivenessChallenge,
  getCapabilities,
  type FaceRequirements,
  type GuidanceStatus,
} from "@rbayuokt/expo-face-vision";

import { colors } from "../constants/theme";

/* ---------- TYPES ---------- */

type SelfiePhoto = {
  uri: string;
  width: number;
  height: number;
};

interface Props {
  onCapture: (photo: SelfiePhoto) => void;
}

/* ---------- LIVENESS CHALLENGES ---------- */

const CHALLENGES: (
  "blink" | "turn-left" | "turn-right"
)[] = [
  "blink",
  "turn-left",
  "turn-right",
];

/* ---------- FACE REQUIREMENTS ---------- */

const REQUIREMENTS: FaceRequirements = {
  singleFace: true,
  lookingForward: true,
  minFaceSize: 0.20,
  stableFor: 600,
};

/* ---------- FACE GUIDANCE ---------- */

const MESSAGES: Partial<
  Record<GuidanceStatus, string>
> = {
  NO_FACE:
    "No face detected. Find a well-lit area.",

  MULTIPLE_FACES:
    "Make sure only your face is visible.",

  FACE_TOO_SMALL:
    "Move closer to the camera.",

  FACE_TOO_LARGE:
    "Move farther from the camera.",

  MOVE_CLOSER:
    "Move a little closer.",

  MOVE_FARTHER:
    "Move a little farther.",

  MOVE_LEFT:
    "Move slightly to the left.",

  MOVE_RIGHT:
    "Move slightly to the right.",

  MOVE_UP:
    "Lower your phone slightly.",

  MOVE_DOWN:
     "Raise your phone slightly.",

  LOOK_FORWARD:
    "Look directly at the camera.",

  TOO_DARK:
    "Find a well-lit area.",

  TOO_BRIGHT:
    "Move away from direct bright light.",

  HOLD_STILL:
    "Hold your face still.",

  READY:
    "Face detected.",
};

/* ---------- FAILURE MESSAGES ---------- */

const FAILURE_MESSAGES: Record<string, string> = {
  TIMEOUT:
    "Challenge timed out. Please try again.",

  FACE_LOST:
    "Your face was lost. Keep your face inside the oval.",

  MULTIPLE_FACES:
    "Multiple faces detected. Only one person is allowed.",

  FACE_CHANGED:
    "Face tracking changed. Please restart verification.",
};

/* ---------- CAMERA COMPONENT ---------- */

export default function LiveSelfieCamera({
  onCapture,
}: Props) {
  const camera = useFaceCamera();

  const captureLock = useRef(false);

  const [captureRequested, setCaptureRequested] =
    useState(false);

  const [failureMessage, setFailureMessage] =
    useState<string | null>(null);

  const [hasStarted, setHasStarted] =
    useState(false);

  /* ---------- FACE VALIDATION ---------- */

  const { status } = useFaceValidation(
    REQUIREMENTS,
    { camera }
  );

  const ready = status === "READY";

  /* ---------- LIVENESS VALIDATION ---------- */

  const liveness = useLivenessChallenge({
    camera,

    steps: CHALLENGES,

    voice: false,

    haptics: false,

    onPass: () => {
      setFailureMessage(null);

      if (__DEV__) {
        console.log("LIVENESS VALIDATION: PASSED");
      }
    },

    onFail: (reason) => {
      setCaptureRequested(false);

      setFailureMessage(
        FAILURE_MESSAGES[reason] ||
          "Liveness verification failed. Please try again."
      );

      if (__DEV__) {
        console.log(
          "LIVENESS VALIDATION: FAILED",
          reason
        );
      }
    },
  });

  const phase = liveness.phase;

  const livenessPassed = phase === "passed";

  const livenessFailed = phase === "failed";

  const challengeActive =
    phase === "positioning" ||
    phase === "challenge" ||
    phase === "returning";

  const completedChallenges =
    liveness.completed.length;

  const currentChallenge = Math.min(
    completedChallenges + 1,
    CHALLENGES.length
  );

  /* ---------- EYE DETECTION ---------- */

  const eyeSignals =
    getCapabilities().eyeOpenProbability
      ? { classification: true }
      : { contours: true };

  /* ---------- CAPTURE REQUIREMENTS ---------- */

  const canCapture =
    ready &&
    livenessPassed &&
    !captureRequested;

    /* ---------- AUTOMATIC SELFIE CAPTURE ---------- */

useEffect(() => {
  if (
    !ready ||
    !livenessPassed ||
    captureRequested ||
    captureLock.current
  ) {
    return;
  }

  const timer = setTimeout(() => {
    if (captureLock.current) {
      return;
    }

    setCaptureRequested(true);

    if (__DEV__) {
      console.log(
        "AUTOMATIC SELFIE CAPTURE REQUESTED"
      );
    }
  }, 800);

  return () => clearTimeout(timer);
}, [ready, livenessPassed, captureRequested]);

  /* ---------- FACE POSITION ---------- */

  const faceMissing =
    status === "NO_FACE" ||
    status === "MULTIPLE_FACES";

  const borderColor = livenessFailed
    ? "#EF4444"
    : !status
      ? "#FFFFFF"
      : faceMissing
        ? "#EF4444"
        : ready || challengeActive
          ? "#22C55E"
          : "#EF4444";

  /* ---------- INSTRUCTIONS ---------- */

  let message = "Starting camera...";

  if (status) {
    message =
      MESSAGES[status] ||
      "Position your face inside the oval.";
  }

  if (challengeActive && !faceMissing) {
    message = liveness.text;
  }

  if (livenessPassed && ready) {
    message =
    "Liveness passed. Hold still for automatic capture.";
  }

  if (livenessFailed) {
    message =
      failureMessage ||
      "Verification failed. Please try again.";
  }

  if (captureRequested && ready) {
    message = "Hold still. Capturing...";
  }

  /* ---------- START CHALLENGE ---------- */

  const startLiveness = () => {
    if (
      !ready ||
      challengeActive ||
      captureRequested
    ) {
      return;
    }

    setFailureMessage(null);
    setCaptureRequested(false);
    setHasStarted(true);

    captureLock.current = false;

    if (__DEV__) {
      console.log("LIVENESS SESSION STARTED");
    }

    liveness.start();
  };

  /* ---------- CAPTURE SELFIE ---------- */

  const handleCapture = () => {
    if (!canCapture || captureLock.current) {
      return;
    }

    setCaptureRequested(true);

    if (__DEV__) {
      console.log(
        "SELFIE CAPTURE REQUEST: LIVENESS PASSED"
      );
    }
  };

  /* ---------- UI ---------- */

  return (
    <View style={styles.container}>

      {/* Liveness progress */}

      <View style={styles.progressContainer}>
        <Text style={styles.progressTitle}>
          Liveness Verification
        </Text>

        <Text style={styles.progressSubtitle}>
          {livenessPassed
            ? "All challenges completed"
            : challengeActive
              ? `Challenge ${currentChallenge} of ${CHALLENGES.length}`
              : `${completedChallenges} of ${CHALLENGES.length} completed`}
        </Text>

        <View style={styles.progressRow}>
          {CHALLENGES.map((challenge, index) => (
            <View
              key={challenge}
              style={[
                styles.progressSegment,

                index < completedChallenges &&
                  styles.progressCompleted,

                challengeActive &&
                  index === completedChallenges &&
                  styles.progressActive,
              ]}
            />
          ))}
        </View>
      </View>

      {/* Live camera */}

      <View style={styles.cameraContainer}>
        <FaceCamera
          camera={camera}
          style={StyleSheet.absoluteFill}
          facing="front"
          inferenceFps={24}
          detection={{
            performanceMode: "fast",
            ...eyeSignals,
          }}
          requirements={REQUIREMENTS}
          autoCapture={
            captureRequested && livenessPassed
          }
          stableFor={600}
          onCapture={({ photo }) => {
            if (
              captureLock.current ||
              !livenessPassed ||
              !captureRequested
            ) {
              return;
            }

            captureLock.current = true;

            if (__DEV__) {
              console.log(
                "SELFIE CAPTURED AFTER LIVENESS"
              );
            }

            onCapture({
              uri: photo.uri,
              width: photo.width,
              height: photo.height,
            });
          }}
        />

        {/* Live face guide */}

        <View
          pointerEvents="none"
          style={styles.overlay}
        >
          <View
            style={[
              styles.faceFrame,
              { borderColor },
            ]}
          />

          {/* Verification status */}

          {livenessPassed && (
            <View style={styles.successBadge}>
              <Text style={styles.successBadgeText}>
                Liveness Passed
              </Text>
            </View>
          )}

          {/* Live instructions */}

          <View style={styles.messageContainer}>
            <Text
              style={[
                styles.message,
                { color: borderColor },
              ]}
            >
              {message}
            </Text>
          </View>
        </View>
      </View>

      {/* Camera controls */}

      <View style={styles.controls}>

        {/* Before starting liveness */}

        {!hasStarted && !livenessPassed && (
          <>
            <Text style={styles.instruction}>
              Complete the face movement challenges
              before capturing your selfie.
            </Text>

            <TouchableOpacity
              style={[
                styles.actionButton,
                !ready && styles.disabled,
              ]}
              disabled={!ready}
              onPress={startLiveness}
              accessibilityRole="button"
              accessibilityLabel="Start liveness verification"
            >
              <Text style={styles.actionButtonText}>
                Start Verification
              </Text>
            </TouchableOpacity>
          </>
        )}

        {/* During liveness */}

        {challengeActive && (
          <>
            <Text style={styles.challengeText}>
              {liveness.text}
            </Text>

            <Text style={styles.instruction}>
              Follow the instructions and keep your
              face inside the oval.
            </Text>
          </>
        )}

        {/* Failed liveness */}

        {livenessFailed && (
          <>
            <Text style={styles.failureTitle}>
              Verification Failed
            </Text>

            <Text style={styles.failureText}>
              {failureMessage ||
                "Please try again."}
            </Text>

            <TouchableOpacity
              style={[
                styles.actionButton,
                !ready && styles.disabled,
              ]}
              disabled={!ready}
              onPress={startLiveness}
              accessibilityRole="button"
              accessibilityLabel="Retry liveness verification"
            >
              <Text style={styles.actionButtonText}>
                Try Again
              </Text>
            </TouchableOpacity>
          </>
        )}

        {/* Successful liveness */}

        {livenessPassed && (
          <>
            <Text style={styles.successTitle}>
              Liveness Verification Passed
            </Text>

            <TouchableOpacity
              style={[
                styles.shutterButton,
                !canCapture && styles.disabled,
              ]}
              disabled={!canCapture}
              onPress={handleCapture}
              accessibilityRole="button"
              accessibilityLabel="Capture selfie"
            >
              <View style={styles.shutterInner} />
            </TouchableOpacity>

            <Text style={styles.captureLabel}>
                {captureRequested
                    ? "Automatically capturing..."
                    : ready
                    ? "Hold still. Auto capture ready."
                    : "Look directly at the camera"}
            </Text>

            {captureRequested && (
              <TouchableOpacity
                onPress={() =>
                  setCaptureRequested(false)
                }
              >
                <Text style={styles.cancelText}>
                  Cancel Capture
                </Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
    </View>
  );
}

/* ---------- STYLES ---------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  /* Progress indicators */

  progressContainer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
  },

  progressTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },

  progressSubtitle: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    marginTop: 6,
  },

  progressRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 12,
  },

  progressSegment: {
    flex: 1,
    height: 5,
    borderRadius: 5,
    backgroundColor: colors.border,
  },

  progressCompleted: {
    backgroundColor: "#22C55E",
  },

  progressActive: {
    backgroundColor: "#EAB308",
  },

  /* Camera */

  cameraContainer: {
    flex: 1,
    minHeight: 220,
    marginHorizontal: 16,
    backgroundColor: "#111111",
    borderRadius: 20,
    overflow: "hidden",
  },

  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "center",
    alignItems: "center",
  },

  faceFrame: {
    width: "70%",
    height: "60%",
    borderRadius: 200,
    borderWidth: 3,
  },

  messageContainer: {
    position: "absolute",
    bottom: 16,
    left: 16,
    right: 16,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.65)",
  },

  message: {
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },

  /* Success badge */

  successBadge: {
    position: "absolute",
    top: 16,
    alignSelf: "center",
    backgroundColor: "#166534",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },

  successBadgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },

  /* Camera controls */

  controls: {
    alignItems: "center",
    paddingVertical: 20,
    paddingHorizontal: 20,
  },

  instruction: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 12,
  },

  challengeText: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.primary,
    textAlign: "center",
    marginBottom: 8,
  },

  actionButton: {
    width: "100%",
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },

  actionButtonText: {
    color: colors.textGreenBg,
    fontSize: 15,
    fontWeight: "700",
  },

  /* Failure status */

  failureTitle: {
    color: colors.error,
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },

  failureText: {
    color: colors.error,
    fontSize: 12,
    textAlign: "center",
    marginBottom: 16,
  },

  /* Success status */

  successTitle: {
    color: "#22C55E",
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 14,
    textAlign: "center",
  },

  /* Capture button */

  shutterButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },

  shutterInner: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.primary,
  },

  disabled: {
    opacity: 0.4,
  },

  captureLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 12,
  },

  cancelText: {
    color: colors.error,
    fontSize: 13,
    marginTop: 12,
  },
});