import TextRecognition from "@react-native-ml-kit/text-recognition";

export interface IDValidationResult {
  valid: boolean;
  message: string;
}

export async function validateStudentID(
  imageUri: string
): Promise<IDValidationResult> {
  try {
    const result = await TextRecognition.recognize(imageUri);

    const text = (result.text || "")
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (!text) {
      return {
        valid: false,
        message:
          "No readable text detected. Find a well-lit area and retake your student ID.",
      };
    }

    if (!/\bCOLEGIO DE MONTALBAN\b/.test(text)) {
      return {
        valid: false,
        message:
          "Colegio de Montalban was not detected. Please capture a valid CDM student ID.",
      };
    }

    const match = text.match(
      /\bSTUDENT NUMBER\s+([0-9]+(?:\s+[0-9]+)*)\b/
    );

    if (
      !match ||
      match[1].replace(/\s/g, "").length < 4
    ) {
      return {
        valid: false,
        message:
          "Student number is unreadable. Move closer and make sure your ID is clear.",
      };
    }

    return {
      valid: true,
      message: "CDM ID text detected.",
    };
  } catch {
    return {
      valid: false,
      message:
        "Unable to scan your student ID. Please try again.",
    };
  }
}