import { useRef, useState } from "react";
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
  type FaceRequirements,
  type GuidanceStatus,
} from "@rbayuokt/expo-face-vision";

import { colors } from "../constants/theme";

type SelfiePhoto = {
  uri: string;
  width: number;
  height: number;
};

interface Props {
  onCapture: (photo: SelfiePhoto) => void;
}

const REQUIREMENTS: FaceRequirements = {
  singleFace: true,

  guide: {
    width: 0.7,
    height: 0.6,
  },

  lookingForward: true,
  minFaceSize: 0.25,
  stableFor: 600,
};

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
    "Move your face upward.",

  MOVE_DOWN:
    "Move your face downward.",

  LOOK_FORWARD:
    "Look directly at the camera.",

  TOO_DARK:
    "Find a well-lit area.",

  TOO_BRIGHT:
    "Move away from direct bright light.",

  HOLD_STILL:
    "Hold your face still.",

  READY:
    "Face detected. Ready to capture.",
};

export default function LiveSelfieCamera({
  onCapture,
}: Props) {
  const camera = useFaceCamera();

  const captureLock = useRef(false);

  const [captureRequested, setCaptureRequested] =
    useState(false);

  const { status } = useFaceValidation(
    REQUIREMENTS,
    { camera }
  );

  const ready = status === "READY";

  const borderColor = !status
    ? "#FFFFFF"
    : ready
      ? "#22C55E"
      : "#EF4444";

  const message = status
    ? MESSAGES[status] ||
      "Position your face inside the oval."
    : "Starting camera...";

  return (
    <View style={styles.container}>
      <View style={styles.cameraContainer}>
        <FaceCamera
          camera={camera}
          style={StyleSheet.absoluteFill}
          facing="front"
          inferenceFps={10}
          detection={{
            performanceMode: "fast",
          }}
          requirements={REQUIREMENTS}
          autoCapture={captureRequested}
          stableFor={600}
          onCapture={({ photo }) => {
            if (captureLock.current) {
              return;
            }

            captureLock.current = true;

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

          <View style={styles.messageContainer}>
            <Text
              style={[
                styles.message,
                { color: borderColor },
              ]}
            >
              {captureRequested && ready
                ? "Hold still. Capturing..."
                : message}
            </Text>
          </View>
        </View>
      </View>

      {/* Capture controls */}

      <View style={styles.controls}>
        <TouchableOpacity
          style={[
            styles.shutterButton,
            (!ready || captureRequested) &&
              styles.disabled,
          ]}
          disabled={!ready || captureRequested}
          onPress={() => setCaptureRequested(true)}
          accessibilityRole="button"
          accessibilityLabel="Capture selfie"
        >
          <View style={styles.shutterInner} />
        </TouchableOpacity>

        <Text style={styles.captureLabel}>
          {captureRequested
            ? "Preparing capture..."
            : ready
              ? "Capture Selfie"
              : "Position your face"}
        </Text>

        {captureRequested && (
          <TouchableOpacity
            onPress={() => setCaptureRequested(false)}
          >
            <Text style={styles.cancelText}>
              Cancel Capture
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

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

  controls: {
    alignItems: "center",
    paddingVertical: 20,
  },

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