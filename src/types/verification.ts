/* ---------- VERIFICATION STATUS ---------- */

export type VerificationStatus =
  | "pending"
  | "approved"
  | "rejected";

/* ---------- LOCAL IMAGE ---------- */

export interface VerificationImage {
  uri: string;
  name: string;
  type: string;
  width: number;
  height: number;
}

/* ---------- VERIFICATION REQUEST ---------- */

export interface VerificationSubmission {
  studentId: VerificationImage;
  selfie: VerificationImage;
}

/* ---------- POST RESPONSE ---------- */

export interface VerificationResponse {
  id: string;
  status: VerificationStatus;
  reject_reason: string | null;
}

/* ---------- GET STATUS RESPONSE ---------- */

export interface VerificationStatusResponse {
  id_verified: boolean;
  latest_status: VerificationStatus | null;
  reject_reason: string | null;
  attempts_left: number;
}