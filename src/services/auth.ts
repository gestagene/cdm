import { ApiError, request, tokenStore, refreshTokens } from "./api";

import type {
  UserRegister,
  UserLogin,
  UserOut,
  Token,
  RefreshRequest,
} from "../types/auth";

import { normalizeLogin, normalizeRegistration } from "../utils/authValidation";

/* ---------- ACCOUNT ROUTE ---------- */

const ACCOUNT_ROUTE = "/api/account";

/* ---------- AUTHENTICATION SERVICE ---------- */

export const authService = {
  /* ---------- REGISTER ---------- */

  async register(data: UserRegister): Promise<UserOut> {
    return request<UserOut>(`${ACCOUNT_ROUTE}/register`, {
      method: "POST",
      auth: false,
      body: normalizeRegistration(data),
    });
  },
  /* ---------- CHECK USERNAME ---------- */
  async isUsernameAvailable(
    username: string,
    signal?: AbortSignal,
  ): Promise<boolean | null> {
    try {
      const data = await request<{
        available: boolean;
      }>(
        `${ACCOUNT_ROUTE}/username-available?username=${encodeURIComponent(username)}`,
        {
          method: "GET",
          auth: false,
          signal,
        },
      );

      return data.available;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }

      return null;
    }
  },
  /* ---------- LOGIN ---------- */

  async login(data: UserLogin): Promise<UserOut> {
    const tokens = await request<Token>(`${ACCOUNT_ROUTE}/login`, {
      method: "POST",
      auth: false,
      body: normalizeLogin(data),
    });

    await tokenStore.save(tokens);

    try {
      return await authService.me();
    } catch (error) {
      await tokenStore.clear();
      throw error;
    }
  },

  /* ---------- CURRENT USER ---------- */

  async me(): Promise<UserOut> {
    return request<UserOut>(`${ACCOUNT_ROUTE}/me`);
  },

  /* ---------- REFRESH SESSION ---------- */

  async refresh(): Promise<boolean> {
    return refreshTokens();
  },

  /* ---------- LOGOUT ---------- */

  async logout(): Promise<void> {
    const refreshToken = tokenStore.refresh;

    try {
      if (refreshToken) {
        const body: RefreshRequest = {
          refresh_token: refreshToken,
        };

        await request<void>(`${ACCOUNT_ROUTE}/logout`, {
          method: "POST",
          auth: false,
          body,
        });
      }
    } finally {
      await tokenStore.clear();
    }
  },

  /* ---------- LOGOUT ALL DEVICES ---------- */

  async logoutAll(): Promise<void> {
    try {
      await request<void>(`${ACCOUNT_ROUTE}/logout_all`, {
        method: "POST",
      });
    } finally {
      await tokenStore.clear();
    }
  },

  /* ---------- RESTORE SESSION ---------- */

  async restoreSession(): Promise<UserOut | null> {
    const { access, refresh } = await tokenStore.load();

    if (!access && !refresh) {
      return null;
    }

    try {
      return await authService.me();
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403)
      ) {
        await tokenStore.clear();
        return null;
      }

      throw error;
    }
  },

  /* ---------- ACCESS TOKEN ---------- */

  getAccessToken(): string | null {
    return tokenStore.access;
  },
};
