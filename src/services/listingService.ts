import { File } from "expo-file-system";

import { LISTING_API_URL } from "../constants/api";
import { ApiError, request as apiRequest } from "./api";

import type {
  APICondition,
  ListingDetails,
  ListingPage,
  ListingOwner,
  ListingEditInput,
  ListingSummary,
} from "../types/listingApi";

import type { Condition } from "../types/listing";

/* ---------- CONFIGURATION ---------- */

const PAGE_SIZE = 20;

const MAX_IMAGES = 5;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/heic",
  "image/heif",
];

const LISTING_UPLOAD_TIMEOUT_MS = 50_000;

// After a timeout, how long / how often we check whether the server
// actually created the listing.
const RECONCILE_ATTEMPTS = 3;
const RECONCILE_DELAY_MS = 3_000;

/* ---------- TYPES ---------- */

export interface NewListingInput {
  title: string;
  price: string;
  description: string;
  category: string;
  condition: Condition;
  photos: string[];
}

/* ---------- ERRORS ---------- */

export class ListingAPIError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ListingAPIError";
  }
}

const UNCONFIRMED_MESSAGE =
  "We couldn't confirm your listing. Check My Listings before posting again.";

/* ---------- SHARED HELPERS ---------- */

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

const normalizeTitle = (title: string) => title.trim().replace(/\s+/g, " ");

function getEndpoint(path: string): string {
  const baseUrl = LISTING_API_URL.trim();

  if (!baseUrl) {
    throw new ListingAPIError("Listing service URL is not configured.", 0);
  }

  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

/* ---------- PUBLIC (UNAUTHENTICATED) REQUESTS ---------- */

const PUBLIC_ERROR_MESSAGES: Record<number, string> = {
  404: "This listing is no longer available.",
  500: "The listing server encountered an error. Please try again later.",
  503: "The listing service is temporarily unavailable.",
};

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  const url = getEndpoint(path);

  let response: Response;

  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;

    throw new ListingAPIError("Unable to connect to the listing service.", 0);
  }

  if (!response.ok) {
    if (__DEV__) {
      console.warn(`Listing API: GET ${path} returned ${response.status}`);
    }

    throw new ListingAPIError(
      PUBLIC_ERROR_MESSAGES[response.status] ?? "Unable to retrieve listings.",
      response.status,
    );
  }

  return (await response.json()) as T;
}

export function getListings(
  cursor?: string | null,
  signal?: AbortSignal,
): Promise<ListingPage> {
  let path = `/api/listing?limit=${PAGE_SIZE}`;

  if (cursor) {
    path += `&cursor=${encodeURIComponent(cursor)}`;
  }

  return request<ListingPage>(path, signal);
}

export function getListingDetails(
  id: string,
  signal?: AbortSignal,
): Promise<ListingDetails> {
  return request<ListingDetails>(
    `/api/listing/${encodeURIComponent(id)}`,
    signal,
  );
}

/* ---------- DISPLAY HELPERS ---------- */

const CONDITION_LABELS: Record<APICondition, Condition> = {
  new: "New",
  like_new: "Like New",
  good: "Good",
  fair: "Fair",
};

const API_CONDITION_VALUES: Record<Condition, APICondition> = {
  New: "new",
  "Like New": "like_new",
  Good: "good",
  Fair: "fair",
};

export function formatCondition(condition: APICondition): Condition {
  return CONDITION_LABELS[condition] ?? "Good";
}

export function formatCategory(category: string): string {
  return category
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function formatPrice(price: string | number): string {
  return Number(price).toLocaleString("en-PH", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

/* ---------- AUTHENTICATED ERROR HANDLING ---------- */

// Statuses where the server's own message is already user-friendly.
const PASSTHROUGH_STATUSES = new Set([0, 400]);

const AUTH_ERROR_MESSAGES: Record<number, string> = {
  401: "Your session has expired. Please log in again.",
  403: "You must verify your student ID before posting a listing.",
  413: "One or more images exceed the allowed file size.",
  415: "One or more images use an unsupported format.",
  422: "Some listing details are invalid. Please check the form.",
  429: "Too many requests. Please try again later.",
  500: "The listing server encountered an error.",
  503: "The listing service is temporarily unavailable.",
};

function handleListingError(error: unknown): never {
  if (!(error instanceof ApiError)) {
    throw error;
  }

  const message = PASSTHROUGH_STATUSES.has(error.status)
    ? error.message
    : (AUTH_ERROR_MESSAGES[error.status] ??
      "Unable to complete the listing request.");

  if (__DEV__) {
    console.warn(`Listing API request failed: ${error.status}`);
  }

  throw new ListingAPIError(message, error.status);
}

/* ---------- GET MY LISTINGS ---------- */

export async function getMyListings(
  signal?: AbortSignal,
): Promise<ListingOwner[]> {
  try {
    return await apiRequest<ListingOwner[]>("/api/listing/my-listings", {
      service: "listing",
      method: "GET",
      auth: true,
      signal,
    });
  } catch (error) {
    return handleListingError(error);
  }
}

/* ---------- IMAGE VALIDATION ---------- */

/**
 * Validates a picked image and returns the expo `File` to upload.
 * `request` in ./api sends forms through `expo/fetch`, which expects
 * `File` objects (not React Native `{ uri, name, type }` parts).
 */
function prepareImage(uri: string, index: number): File {
  const file = new File(uri);
  const label = `Photo ${index + 1}`;

  if (!file.exists) {
    throw new ListingAPIError(`${label} could not be found.`, 400);
  }

  if (file.size <= 0) {
    throw new ListingAPIError(`${label} is empty.`, 400);
  }

  if (file.size > MAX_IMAGE_SIZE) {
    throw new ListingAPIError(`${label} exceeds the 5 MB limit.`, 413);
  }

  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new ListingAPIError(`${label} has an unsupported image format.`, 415);
  }

  return file;
}

function buildListingForm(input: NewListingInput): FormData {
  const form = new FormData();

  form.append("title", normalizeTitle(input.title));
  form.append("price", input.price);
  form.append("description", input.description.trim());
  form.append("category", input.category.trim().toLowerCase());
  form.append("condition", API_CONDITION_VALUES[input.condition]);

  input.photos.forEach((uri, index) => {
    form.append("images", prepareImage(uri, index));
  });

  return form;
}

/* ---------- TIMEOUT RECONCILIATION ---------- */

/**
 * Snapshot of the user's current listing IDs, taken before posting.
 * Returns null if it can't be fetched (reconciliation is then skipped).
 */
async function getKnownListingIds(): Promise<Set<string> | null> {
  try {
    const mine = await getMyListings();
    return new Set(mine.map((listing) => listing.id));
  } catch {
    return null;
  }
}

/**
 * After a timeout the server may still have created the listing.
 * Polls the user's listings for a new one matching the submission.
 */
async function findCreatedListing(
  input: NewListingInput,
  knownIds: Set<string> | null,
): Promise<ListingOwner | null> {
  if (!knownIds) return null;

  const title = normalizeTitle(input.title).toLowerCase();
  const price = Number(input.price);

  for (let attempt = 0; attempt < RECONCILE_ATTEMPTS; attempt++) {
    await sleep(RECONCILE_DELAY_MS);

    try {
      const mine = await getMyListings();

      const match = mine.find(
        (listing) =>
          !knownIds.has(listing.id) &&
          normalizeTitle(listing.title).toLowerCase() === title &&
          Number(listing.price) === price,
      );

      if (match) return match;
    } catch {
      // Network still flaky; try again.
    }
  }

  return null;
}

/* ---------- CREATE LISTING ---------- */

export async function createListing(
  input: NewListingInput,
): Promise<ListingOwner> {
  if (input.photos.length < 1 || input.photos.length > MAX_IMAGES) {
    throw new ListingAPIError("Upload between 1 and 5 images.", 400);
  }

  const form = buildListingForm(input);
  // Runs alongside the upload; only awaited if we need to reconcile.
  const knownIdsPromise = getKnownListingIds();

  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, LISTING_UPLOAD_TIMEOUT_MS);

  try {
    return await apiRequest<ListingOwner>("/api/listing", {
      service: "listing",
      method: "POST",
      auth: true,
      form,
      signal: controller.signal,
    });
  } catch (error) {
    // Timeout or dropped connection: the server may still have finished.
    const outcomeUnknown =
      timedOut || (error instanceof ApiError && error.status === 0);

    if (outcomeUnknown) {
      const knownIds = await knownIdsPromise;
      const recovered = await findCreatedListing(input, knownIds);

      if (recovered) return recovered;

      throw new ListingAPIError(UNCONFIRMED_MESSAGE, 0);
    }

    return handleListingError(error);
  } finally {
    clearTimeout(timeoutId);
  }
}

/* ---------- MARK AS SOLD ---------- */

export async function markListingAsSold(id: string): Promise<ListingOwner> {
  const controller = new AbortController();

  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeout = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(
          new ListingAPIError(
            "Request timed out. Refresh My Listings to check whether the item was sold.",
            0,
          ),
        );

        controller.abort();
      }, 20_000);
    });

    const result = await Promise.race([
      apiRequest<ListingOwner>(`/api/listing/${encodeURIComponent(id)}`, {
        service: "listing",
        method: "PATCH",
        auth: true,
        signal: controller.signal,
      }),
      timeout,
    ]);

    if (!result || result.id !== id || result.status !== "sold") {
      throw new ListingAPIError(
        "Unexpected response. Refresh My Listings to check its status.",
        0,
      );
    }

    return result;
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 404) {
        throw new ListingAPIError("This listing is no longer available.", 404);
      }

      if (error.status === 409) {
        throw new ListingAPIError(error.message, 409);
      }
    }

    return handleListingError(error);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

/* ---------- LISTING MANAGEMENT REQUEST ---------- */

const LISTING_MANAGEMENT_TIMEOUT_MS = 20_000;

async function listingManagementRequest<T>(
  path: string,
  method: "PUT" | "DELETE",
  body?: ListingEditInput,
): Promise<T> {
  const controller = new AbortController();

  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeout = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(
          new ListingAPIError(
            "Request timed out. Refresh My Listings to check whether your changes were saved.",
            0,
          ),
        );

        controller.abort();
      }, LISTING_MANAGEMENT_TIMEOUT_MS);
    });

    return await Promise.race([
      apiRequest<T>(path, {
        service: "listing",
        method,
        auth: true,
        body,
        signal: controller.signal,
      }),
      timeout,
    ]);
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 403) {
        throw new ListingAPIError(error.message, 403);
      }

      if (error.status === 404) {
        throw new ListingAPIError("This listing is no longer available.", 404);
      }

      if (error.status === 409) {
        throw new ListingAPIError(error.message, 409);
      }
    }

    return handleListingError(error);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

/* ---------- EDIT LISTING ---------- */

// An edit can send the listing back through moderation, so the server may
// legitimately return a status other than "active".
const EDITABLE_RESULT_STATUSES = new Set(["active", "pending", "needs_review"]);

export async function editListing(
  id: string,
  input: ListingEditInput,
): Promise<ListingOwner> {
  const result = await listingManagementRequest<ListingOwner>(
    `/api/listing/${encodeURIComponent(id)}`,
    "PUT",
    input,
  );

  if (
    !result ||
    result.id !== id ||
    !EDITABLE_RESULT_STATUSES.has(result.status)
  ) {
    throw new ListingAPIError(
      "Unexpected response. Refresh My Listings to check whether your changes were saved.",
      0,
    );
  }

  return result;
}

/* ---------- DELETE LISTING ---------- */

export async function deleteListing(id: string): Promise<void> {
  try {
    await listingManagementRequest<unknown>(
      `/api/listing/${encodeURIComponent(id)}`,
      "DELETE",
    );
  } catch (error) {
    // A successful DELETE often returns an empty body (204). If the shared
    // request helper tries to parse that as JSON it throws a SyntaxError even
    // though the listing was removed, so treat that as success.
    if (error instanceof SyntaxError) {
      return;
    }

    throw error;
  }
}
