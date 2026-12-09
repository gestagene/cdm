import Constants from "expo-constants";

const host = Constants.expoConfig?.hostUri?.split(":")[0];

function serviceUrl(port: number, productionUrl?: string): string {
  if (__DEV__ && host) {
    return `http://${host}:${port}`;
  }

  return productionUrl ?? "";
}

/* ---------- ACCOUNT SERVICE ---------- */

export const ACCOUNT_API_URL = serviceUrl(
  8001,
  process.env.EXPO_PUBLIC_ACCOUNT_API_URL,
);

/* ---------- LISTING SERVICE ---------- */

export const LISTING_API_URL = serviceUrl(
  8002,
  process.env.EXPO_PUBLIC_LISTING_API_URL,
);

/* ---------- CHAT SERVICE ---------- */

export const CHAT_API_URL = serviceUrl(
  8003,
  process.env.EXPO_PUBLIC_CHAT_API_URL,
);

console.log("HOST:", host);
console.log("URLS:", ACCOUNT_API_URL, LISTING_API_URL, CHAT_API_URL);
