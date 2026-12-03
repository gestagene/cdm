/* ---------- VERIFICATION STATUS ---------- */

export type VerificationStatus =
  | "unverified"
  | "pending"
  | "verified"
  | "rejected";

/* ---------- VERIFICATION IMAGE ---------- */

export interface VerificationImage {
  uri: string;
  name: string;
  type: string;
  width: number;
  height: number;
}

/* ---------- CLIENT VALIDATION RESULTS ---------- */

export interface VerificationChecks {
  schoolNameDetected: boolean;
  studentNumberValid: boolean;
  idPortraitDetected: boolean;
  selfieFaceDetected: boolean;
  livenessPassed: boolean;
}

/* ---------- VERIFICATION SUBMISSION ---------- */

export interface VerificationSubmission {
  studentNumber: string;
  studentId: VerificationImage;
  selfie: VerificationImage;
  checks: VerificationChecks;
}

/* ---------- FUTURE BACKEND RESPONSE ---------- */

export interface VerificationResponse {
  verificationId: string;
  status: VerificationStatus;
  message?: string;
  rejectionReason?: string;
}