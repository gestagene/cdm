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
    const result =
      await TextRecognition.recognize(imageUri);

    /* ---------- NORMALIZE OCR TEXT ---------- */

    const text = (result.text || "")
      .normalize("NFKC")
      .toUpperCase()
      .replace(/[‐‑‒–—−]/g, "-")
      .replace(/\s+/g, " ")
      .trim();

    /* ---------- READABLE TEXT CHECK ---------- */

    if (!text) {
      return {
        valid: false,
        message:
          "No readable text detected. Find a well-lit area.",
      };
    }

    /* ---------- SCHOOL NAME CHECK ---------- */

    const compactText = text.replace(
      /[^A-Z0-9]/g,
      ""
    );

    const schoolDetected = compactText.includes(
      "COLEGIODEMONTALBAN"
    );

    if (!schoolDetected) {
      return {
        valid: false,
        message:
          "School name not detected. Keep the entire CDM ID visible and avoid glare.",
      };
    }

    /* ---------- STUDENT NUMBER EXTRACTION ---------- */

    const match = text.match(
      /\bSTUDENT\s*NUMBER\s*[:.]?\s*(\d{2})\s*-\s*(\d{5})(?!\d)/
    );

    if (!match) {
      return {
        valid: false,
        message:
          "Student number unreadable. Move closer and hold your ID steady.",
      };
    }

    const studentNumber =
      `${match[1]}-${match[2]}`;

    /* ---------- FORMAT VALIDATION ---------- */

    if (!/^\d{2}-\d{5}$/.test(studentNumber)) {
      return {
        valid: false,
        message:
          "Invalid student number format.",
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
        "Unable to scan your ID. Hold it steady and try again.",
    };
  }
}