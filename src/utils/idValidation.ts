import TextRecognition from "@react-native-ml-kit/text-recognition";

export interface IDValidationResult {
  valid: boolean;
  message: string;
  studentNumber?: string;
}

export async function validateStudentID(
  imageUri: string
): Promise<IDValidationResult> {
  try {
    const result = await TextRecognition.recognize(imageUri);

    const text = (result.text || "")
      .toUpperCase()
      .replace(/[‐‑‒–—−]/g, "-")
      .replace(/\s+/g, " ")
      .trim();

    /* ---------- READABLE TEXT CHECK ---------- */

    if (!text) {
      return {
        valid: false,
        message:
          "No readable text detected. Find a well-lit area and retake your student ID.",
      };
    }

    /* ---------- SCHOOL NAME CHECK ---------- */

    if (!/\bCOLEGIO\s+DE\s+MONTALBAN\b/.test(text)) {
      return {
        valid: false,
        message:
          "Colegio de Montalban was not detected. Please capture a valid CDM student ID.",
      };
    }

    /* ---------- STUDENT NUMBER EXTRACTION ---------- */

    const match = text.match(
      /\bSTUDENT\s+NUMBER\s*:?\s*(\d{2})\s*-\s*(\d{5})(?!\d)/
    );

    if (!match) {
      return {
        valid: false,
        message:
          "Invalid or unreadable student number. Expected format: XX-XXXXX. Please retake your student ID.",
      };
    }

    const studentNumber = `${match[1]}-${match[2]}`;

    /* ---------- STUDENT NUMBER FORMAT CHECK ---------- */

    const validFormat = /^\d{2}-\d{5}$/.test(
      studentNumber
    );

    if (!validFormat) {
      return {
        valid: false,
        message: "Invalid student number format.",
      };
    }

    /* ---------- SUCCESS ---------- */

    return {
      valid: true,
      message:
        "CDM ID text and student number detected.",
      studentNumber,
    };
  } catch {
    return {
      valid: false,
      message:
        "Unable to scan your student ID. Please try again.",
    };
  }
}