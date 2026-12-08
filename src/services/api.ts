import { fetch as expoFetch } from "expo/fetch";
import * as SecureStore from "expo-secure-store";

import {
  ACCOUNT_API_URL,
  LISTING_API_URL,
} from "../constants/api";
import type { Token } from "../types/auth";

/* ---------- API CONFIGURATION ---------- */

export const API_URL = ACCOUNT_API_URL.replace(/\/+$/, "");

/* ---------- API ERRORS ---------- */

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly detail: unknown
  ) {
    super(ApiError.format(detail, status));
    this.name = "ApiError";
  }

  private static format(
    detail: unknown,
    status: number
  ): string {
    if (typeof detail === "string") {
      return detail;
    }

    if (Array.isArray(detail)) {
      return detail
        .map((entry: unknown) => {
          if (
            typeof entry === "object" &&
            entry !== null &&
            "msg" in entry &&
            typeof entry.msg === "string"
          ) {
            return entry.msg;
          }

          return "Invalid input.";
        })
        .join("\n");
    }

    return `Request failed (${status}).`;
  }
}

/* ---------- TOKEN STORAGE ---------- */

const SESSION_KEY = "cdm_auth_session";

let session: Token | null = null;

let sessionExpiredHandler:
  | (() => void)
  | null = null;

export const tokenStore = {
  async load() {
    const stored =
      await SecureStore.getItemAsync(SESSION_KEY);

    session = null;

    if (stored) {
      try {
        const parsed = JSON.parse(stored) as Token;

        if (
          typeof parsed.access_token === "string" &&
          parsed.access_token.length > 0 &&
          typeof parsed.refresh_token === "string" &&
          parsed.refresh_token.length > 0
        ) {
          session = parsed;
        } else {
          await SecureStore.deleteItemAsync(
            SESSION_KEY
          );
        }
      } catch {
        await SecureStore.deleteItemAsync(
          SESSION_KEY
        );
      }
    }

    return {
      access: session?.access_token ?? null,
      refresh: session?.refresh_token ?? null,
    };
  },

  async save(tokens: Token) {
    await SecureStore.setItemAsync(
      SESSION_KEY,
      JSON.stringify(tokens)
    );

    session = tokens;
  },

  async clear() {
    session = null;

    await SecureStore.deleteItemAsync(
      SESSION_KEY
    );

    // Remove tokens saved by the previous implementation.

    await SecureStore.deleteItemAsync(
      "access_token"
    );

    await SecureStore.deleteItemAsync(
      "refresh_token"
    );
  },

  get access() {
    return session?.access_token ?? null;
  },

  get refresh() {
    return session?.refresh_token ?? null;
  },
};

/* ---------- SESSION EXPIRATION ---------- */

export function setSessionExpiredHandler(
  handler: (() => void) | null
) {
  sessionExpiredHandler = handler;
}

async function expireSession() {
  try {
    await tokenStore.clear();
  } finally {
    sessionExpiredHandler?.();
  }
}

/* ---------- REQUEST OPTIONS ---------- */

export interface RequestOptions {
  method?:
    | "GET"
    | "POST"
    | "PUT"
    | "PATCH"
    | "DELETE";

  body?: unknown;
  form?: FormData;
  auth?: boolean;
  retry?: boolean;
  signal?: AbortSignal;
  service?: "account" | "listing";
}

/* ---------- TOKEN REFRESH ---------- */

let refreshing: Promise<boolean> | null = null;

export async function refreshTokens(): Promise<boolean> {
  if (refreshing) {
    return refreshing;
  }

  const refreshToken = tokenStore.refresh;
  const accessToken = tokenStore.access;

  if (!refreshToken) {
    return false;
  }

  refreshing = (async () => {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "Content-Type": "application/json",
    };

    if (accessToken) {
      headers.Authorization =
        `Bearer ${accessToken}`;
    }

    let response: Response;

    try {
      response = await fetch(
        `${API_URL}/api/account/refresh`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            refresh_token: refreshToken,
          }),
        }
      );
    } catch {
      throw new ApiError(
        0,
        "Unable to connect to the account service."
      );
    }

    // Do not clear the session for temporary server errors.

    if (
      response.status === 401 ||
      response.status === 403
    ) {
      return false;
    }

    if (!response.ok) {
      const data = await response
        .json()
        .catch(() => null);

      throw new ApiError(
        response.status,
        data?.detail ?? data
      );
    }

    const tokens =
      (await response.json()) as Token;

    // Do not restore tokens if the user logged out
    // while the refresh request was running.

    if (tokenStore.refresh !== refreshToken) {
      return false;
    }

    await tokenStore.save(tokens);

    return true;
  })().finally(() => {
    refreshing = null;
  });

  return refreshing;
}

/* ---------- SHARED HTTP REQUEST ---------- */

export async function request<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const service = options.service ?? "account";

const baseUrl =
  service === "listing"
    ? LISTING_API_URL.trim().replace(/\/+$/, "")
    : API_URL.trim();

if (!baseUrl) {
  throw new ApiError(
    0,
    `${service === "listing" ? "Listing" : "Account"} service URL is not configured.`
  );
}

  const {
  method = "GET",
  body,
  form,
  auth = true,
  retry = true,
  signal,
} = options;

// Prevent cancelled requests from being sent.
if (signal?.aborted) {
  throw new ApiError(
    0,
    "Request cancelled."
  );
}

const headers: Record<string, string> = {
  Accept: "application/json",
};

  const accessToken = tokenStore.access;

  if (auth && accessToken) {
    headers.Authorization =
      `Bearer ${accessToken}`;
  }

  if (body !== undefined && !form) {
    headers["Content-Type"] =
      "application/json";
  }

  let response: Pick<
    Response,
    "ok" | "status" | "json"
  >;

  try {
    const url = `${baseUrl}${path}`;

    if (form) {
      response = await expoFetch(url, {
        method,
        headers,
        signal,
        body: form,
      });
    } else {
      response = await fetch(url, {
        method,
        headers,
        signal,
        body:
          body !== undefined
            ? JSON.stringify(body)
            : undefined,
      });
    }
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }

    throw new ApiError(
      0,
      "Network error. Please check your connection."
    );
  }

  /* ---------- HANDLE EXPIRED TOKENS ---------- */

  /* ---------- HANDLE EXPIRED TOKENS ---------- */

if (signal?.aborted) {
  throw new ApiError(
    0,
    "Request cancelled."
  );
}

if (response.status === 401 && auth) {
    if (retry) {
      if (
        tokenStore.access &&
        tokenStore.access !== accessToken
      ) {
        return request<T>(path, {
          ...options,
          retry: false,
        });
      }

      const refreshed = await refreshTokens();

      if (refreshed) {
        return request<T>(path, {
          ...options,
          retry: false,
        });
      }
    }

    await expireSession();

    throw new ApiError(
      401,
      "Your session has expired. Please log in again."
    );
  }

  /* ---------- EMPTY RESPONSE ---------- */

  if (response.status === 204) {
    return undefined as T;
  }

  /* ---------- PARSE RESPONSE ---------- */

  const data = await response
    .json()
    .catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.detail ?? data
    );
  }

  return data as T;
}