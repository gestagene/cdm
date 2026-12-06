import * as SecureStore from "expo-secure-store";
 
/* =========================================================
 * CONFIG
 * ======================================================= */
// Android emulator -> host machine is 10.0.2.2. Use your LAN IP on a real device.
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:8000";
 
// Adjust to match how you mount the routers in main.py
const ROUTES = {
  account: "/account",
  verification: "/verification",
};
 
/* =========================================================
 * TYPES
 * ======================================================= */
export interface UserRegister {
  username: string; // 3-20 chars, lowercase letters/digits, optional single underscore
  password: string; // 8-64 chars
  phone_number: string; // +639XXXXXXXXX
}
export interface UserLogin {
  username: string;
  password: string;
}
export interface UserOut {
  id: string;
  username: string;
  verification_level: string;
}
export interface Token {
  access_token: string;
  refresh_token: string;
  token_type: string;
}
export interface VerificationOut {
  id: string;
  status: string;
  reject_reason: string | null;
}
export interface VerificationStatusOut {
  id_verified: boolean;
  latest_status: string | null;
  reject_reason: string | null;
  attempts_left: number;
}
/** React Native file reference (expo-image-picker / expo-camera). */
export interface ImageFile {
  uri: string;
  name?: string;
  type?: string; // e.g. "image/jpeg"
}
 
/* =========================================================
 * ERRORS
 * ======================================================= */
export class ApiError extends Error {
  status: number;
  detail: unknown;
  constructor(status: number, detail: unknown) {
    super(ApiError.format(detail, status));
    this.status = status;
    this.detail = detail;
  }
  private static format(detail: unknown, status: number): string {
    if (typeof detail === "string") return detail;
    // FastAPI 422: [{ loc: [...], msg: "...", type: "..." }]
    if (Array.isArray(detail)) {
      return detail
        .map((d: any) => `${(d.loc ?? []).slice(1).join(".")}: ${d.msg}`)
        .join("\n");
    }
    return `Request failed (${status})`;
  }
}
 
/* =========================================================
 * TOKEN STORAGE
 * ======================================================= */
const ACCESS_KEY = "access_token";
const REFRESH_KEY = "refresh_token";
let accessCache: string | null = null;
let refreshCache: string | null = null;
let onSessionExpired: (() => void) | null = null;
 
export const tokenStore = {
  async load() {
    accessCache = await SecureStore.getItemAsync(ACCESS_KEY);
    refreshCache = await SecureStore.getItemAsync(REFRESH_KEY);
    return { access: accessCache, refresh: refreshCache };
  },
  async save(t: Pick<Token, "access_token" | "refresh_token">) {
    accessCache = t.access_token;
    refreshCache = t.refresh_token;
    await SecureStore.setItemAsync(ACCESS_KEY, t.access_token);
    await SecureStore.setItemAsync(REFRESH_KEY, t.refresh_token);
  },
  async clear() {
    accessCache = null;
    refreshCache = null;
    await SecureStore.deleteItemAsync(ACCESS_KEY);
    await SecureStore.deleteItemAsync(REFRESH_KEY);
  },
  get access() { return accessCache; },
  get refresh() { return refreshCache; },
};
 
/** Called when refresh fails (e.g. navigate to Login). */
export function setSessionExpiredHandler(fn: () => void) {
  onSessionExpired = fn;
}
 
/* =========================================================
 * CORE REQUEST (auto refresh on 401)
 * ======================================================= */
interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  form?: FormData;
  auth?: boolean;  // attach Authorization header (default true)
  retry?: boolean; // internal: allow one refresh + retry
}
 
let refreshing: Promise<boolean> | null = null;
 
async function refreshTokens(): Promise<boolean> {
  if (refreshing) return refreshing; // single-flight
  refreshing = (async () => {
    if (!refreshCache) return false;
    try {
      const res = await fetch(`${API_URL}${ROUTES.account}/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // Remove this header once /refresh no longer requires get_current_user
          ...(accessCache ? { Authorization: `Bearer ${accessCache}` } : {}),
        },
        body: JSON.stringify({ refresh_token: refreshCache }),
      });
      if (!res.ok) return false;
      await tokenStore.save((await res.json()) as Token);
      return true;
    } catch {
      return false;
    }
  })().finally(() => { refreshing = null; });
  return refreshing;
}
 
async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, form, auth = true, retry = true } = opts;
 
  const headers: Record<string, string> = { Accept: "application/json" };
  if (auth && accessCache) headers.Authorization = `Bearer ${accessCache}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  // FormData: do NOT set Content-Type; fetch adds the multipart boundary.
 
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError(0, "Network error. Check your connection.");
  }
 
  if (res.status === 401 && auth && retry) {
    if (await refreshTokens()) return request<T>(path, { ...opts, retry: false });
    await tokenStore.clear();
    onSessionExpired?.();
  }
 
  if (res.status === 204) return undefined as T;
 
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.detail ?? data);
  return data as T;
}
 
/* =========================================================
 * VALIDATION HELPERS (mirror backend rules)
 * ======================================================= */
export const normalizeUsername = (v: string) => v.trim().toLowerCase();
export const normalizePhone = (v: string) => v.replace(/[\s-]/g, "");
 
export const validators = {
  username: (v: string) =>
    /^[a-z0-9]+(_[a-z0-9]+)?$/.test(v) && v.length >= 3 && v.length <= 20,
  password: (v: string) => v.length >= 8 && v.length <= 64,
  phone: (v: string) => /^\+639[0-9]{9}$/.test(v),
};
 
/* =========================================================
 * AUTH SERVICE  (src/account/router.py)
 * ======================================================= */
export const authService = {
  register(data: UserRegister) {
    return request<UserOut>(`${ROUTES.account}/register`, {
      method: "POST",
      auth: false,
      body: {
        username: normalizeUsername(data.username),
        password: data.password,
        phone_number: normalizePhone(data.phone_number),
      },
    });
  },
 
  async login(data: UserLogin): Promise<UserOut> {
    const token = await request<Token>(`${ROUTES.account}/login`, {
      method: "POST",
      auth: false,
      body: { username: normalizeUsername(data.username), password: data.password },
    });
    await tokenStore.save(token);
    return authService.me();
  },
 
  me() {
    return request<UserOut>(`${ROUTES.account}/me`);
  },
 
  async logout() {
    const refresh = tokenStore.refresh;
    try {
      if (refresh) {
        await request<void>(`${ROUTES.account}/logout`, {
          method: "POST",
          auth: false,
          body: { refresh_token: refresh },
        });
      }
    } finally {
      await tokenStore.clear();
    }
  },
 
  async logoutAll() {
    try {
      await request<void>(`${ROUTES.account}/logout_all`, { method: "POST" });
    } finally {
      await tokenStore.clear();
    }
  },
 
  /** Call on app start: loads stored tokens and returns the user, or null. */
  async restoreSession(): Promise<UserOut | null> {
    const { access, refresh } = await tokenStore.load();
    if (!access && !refresh) return null;
    try {
      return await authService.me(); // auto-refreshes on 401
    } catch {
      await tokenStore.clear();
      return null;
    }
  },
};
 
/* =========================================================
 * VERIFICATION SERVICE  (src/verification/router.py)
 * ======================================================= */
const toFormPart = (file: ImageFile, fallbackName: string) =>
  ({ uri: file.uri, name: file.name ?? fallbackName, type: file.type ?? "image/jpeg" }) as any;
 
export const verificationService = {
  /** Uploads student ID photo + selfie as multipart/form-data. */
  submitId(idImage: ImageFile, selfie: ImageFile) {
    const form = new FormData();
    form.append("id_image", toFormPart(idImage, "id.jpg"));
    form.append("selfie", toFormPart(selfie, "selfie.jpg"));
    return request<VerificationOut>(`${ROUTES.verification}/id`, { method: "POST", form });
  },
 
  getStatus() {
    return request<VerificationStatusOut>(`${ROUTES.verification}/status`);
  },
};
 