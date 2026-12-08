import type {
  UserLogin,
  UserRegister,
  RegisterForm,
} from "../types/auth";

/* ---------- VALIDATION RESULT ---------- */

export type AuthValidationErrors = Partial<
  Record<keyof RegisterForm, string>
>;

/* ---------- NORMALIZATION ---------- */

export function normalizeUsername(
  value: string
): string {
  return value.trim().toLowerCase();
}

export function normalizePhoneNumber(
  value: string
): string {
  return value.replace(/[ -]/g, "");
}

/* ---------- NORMALIZE LOGIN ---------- */

export function normalizeLogin(
  data: UserLogin
): UserLogin {
  return {
    username: normalizeUsername(data.username),
    password: data.password,
  };
}

/* ---------- NORMALIZE REGISTRATION ---------- */

export function normalizeRegistration(
  data: UserRegister
): UserRegister {
  return {
    username: normalizeUsername(data.username),
    password: data.password,
    phone_number: normalizePhoneNumber(
      data.phone_number
    ),
  };
}

/* ---------- LOGIN VALIDATION ---------- */

export function validateLogin(
  data: UserLogin
): AuthValidationErrors {
  const errors: AuthValidationErrors = {};
  const normalized = normalizeLogin(data);

  const usernameLength =
    Array.from(normalized.username).length;

  const passwordLength =
    Array.from(normalized.password).length;

  if (!normalized.username) {
    errors.username = "Username is required.";
  } else if (
    usernameLength < 3 ||
    usernameLength > 20
  ) {
    errors.username =
      "Username must contain 3–20 characters.";
  }

  if (passwordLength === 0) {
    errors.password = "Password is required.";
  } else if (passwordLength > 64) {
    errors.password =
      "Password must not exceed 64 characters.";
  }

  return errors;
}

/* ---------- REGISTRATION VALIDATION ---------- */

export function validateRegistration(
  data: RegisterForm
): AuthValidationErrors {
  const errors: AuthValidationErrors = {};
  const normalized = normalizeRegistration(data);

  const usernamePattern =
    /^[a-z0-9]+(_[a-z0-9]+)?$/;

  const phonePattern = /^\+639[0-9]{9}$/;

  const usernameLength =
    Array.from(normalized.username).length;

  const passwordLength =
    Array.from(normalized.password).length;

  /* Username */

  if (!normalized.username) {
    errors.username = "Username is required.";
  } else if (
    usernameLength < 3 ||
    usernameLength > 20
  ) {
    errors.username =
      "Username must contain 3–20 characters.";
  } else if (
    !usernamePattern.test(normalized.username)
  ) {
    errors.username =
      "Use letters, numbers, and at most one underscore between characters.";
  }

  /* Password */

  if (!normalized.password) {
    errors.password = "Password is required.";
  } else if (
    passwordLength < 8 ||
    passwordLength > 64
  ) {
    errors.password =
      "Password must contain 8–64 characters.";
  }

  /* Confirm Password */

  if (!data.confirm_password) {
    errors.confirm_password =
      "Please confirm your password.";
  } else if (
    data.confirm_password !== data.password
  ) {
    errors.confirm_password =
      "Passwords do not match.";
  }

  /* Phone Number */

  if (!normalized.phone_number) {
    errors.phone_number =
      "Phone number is required.";
  } else if (
    !phonePattern.test(normalized.phone_number)
  ) {
    errors.phone_number =
      "Enter a valid phone number in +639XXXXXXXXX format.";
  }

  return errors;
}

/* ---------- ERROR CHECK ---------- */

export function hasValidationErrors(
  errors: AuthValidationErrors
): boolean {
  return Object.keys(errors).length > 0;
}