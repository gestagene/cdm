/* ---------- REGISTRATION REQUEST ---------- */

export interface UserRegister {
  username: string;
  password: string;
  phone_number: string;
  firebase_id_token?: string;
}

/* ---------- LOGIN REQUEST ---------- */

export interface UserLogin {
  username: string;
  password: string;
}

/* ---------- USER RESPONSE ---------- */

export interface UserOut {
  id: string;
  username: string;
  verification_level: VerificationLevel;
}

/* ---------- TOKEN RESPONSE ---------- */

export interface Token {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

/* ---------- REFRESH TOKEN REQUEST ---------- */

export interface RefreshRequest {
  refresh_token: string;
}

/* ---------- REGISTRATION FORM ---------- */

export interface RegisterForm extends UserRegister {
  confirm_password: string;
}

export type VerificationLevel = "unverified" | "basic" | "fully_verified";
