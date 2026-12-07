import { File } from "expo-file-system";

import {
  ApiError,
  request,
  type RequestOptions,
} from "./api";

import type {
  VerificationImage,
  VerificationSubmission,
  VerificationResponse,
  VerificationStatusResponse,
} from "../types/verification";

/* ---------- CONFIGURATION ---------- */

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
];

/* ---------- ERROR HANDLING ---------- */

export class VerificationAPIError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "VerificationAPIError";
  }
}

/* ---------- IMAGE VALIDATION ---------- */

function prepareImage(
  image: VerificationImage
): File {
  const file = new File(image.uri);

  if (!file.exists) {
    throw new Error(
      `${image.name} could not be found.`
    );
  }

  if (file.size <= 0) {
    throw new Error(
      `${image.name} is empty.`
    );
  }

  if (file.size > MAX_IMAGE_SIZE) {
    throw new Error(
      `${image.name} exceeds the 5 MB limit. Please retake the photo.`
    );
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error(
      "Only JPEG and PNG images are supported."
    );
  }

  return file;
}

/* ---------- API ERROR MESSAGES ---------- */

function getErrorMessage(status: number): string {
  switch (status) {
    case 401:
      return "Your session has expired. Please log in again.";

    case 403:
      return "You are not authorized to perform this action.";

    case 413:
      return "The selected image is too large.";

    case 422:
      return "The submitted verification data is invalid.";

    case 429:
      return "Verification attempt limit reached.";

    case 503:
      return "Verification service is temporarily unavailable.";

    default:
      return "Unable to complete the verification request.";
  }
}

/* ---------- AUTHENTICATED REQUEST ---------- */

async function verificationRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  try {
    return await request<T>(path, options);
  } catch (error) {
    if (error instanceof ApiError) {
      throw new VerificationAPIError(
        error.status === 0
          ? error.message
          : getErrorMessage(error.status),
        error.status
      );
    }

    throw error;
  }
}

/* ---------- SUBMIT VERIFICATION ---------- */

export async function submitVerification(
  submission: VerificationSubmission
): Promise<VerificationResponse> {
  const idFile = prepareImage(
    submission.studentId
  );

  const selfieFile = prepareImage(
    submission.selfie
  );

  const form = new FormData();

  form.append("id_image", idFile);
  form.append("selfie", selfieFile);

  return verificationRequest<VerificationResponse>(
    "/api/verification/id",
    {
      method: "POST",
      form,
    }
  );
}

/* ---------- GET VERIFICATION STATUS ---------- */

export async function getVerificationStatus(
  signal?: AbortSignal
): Promise<VerificationStatusResponse> {
  return verificationRequest<VerificationStatusResponse>(
    "/api/verification/status",
    {
      signal,
    }
  );
}

/* ---------- REJECTION MESSAGES ---------- */

export function getRejectionMessage(
  reason: string | null
): string {
  switch (reason) {
    case "student_number_not_found":
      return "Your student number could not be detected.";

    case "no_face_detected":
      return "No recognizable face was detected.";

    case "face_did_not_match":
      return "The verification service could not match your selfie with your ID portrait.";

    case "student_number_taken":
      return "This student ID is already associated with another account.";

    case "provider_error":
      return "The verification service is temporarily unavailable.";

    default:
      return "Verification was unsuccessful. Please try again.";
  }
}