import { File } from "expo-file-system";

import { LISTING_API_URL } from "../constants/api";
import { ApiError, request as apiRequest } from "./api";

import type {
  APICondition,
  ListingDetails,
  ListingPage,
  ListingOwner,
} from "../types/listingApi";

import type { Condition } from "../types/listing";

/* ---------- API CONFIGURATION ---------- */

const PAGE_SIZE = 20;
const MAX_IMAGES = 5;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const LISTING_UPLOAD_TIMEOUT_MS = 30_000;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/heic",
  "image/heif",
];

/* ---------- ERROR HANDLING ---------- */

export class ListingAPIError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "ListingAPIError";
  }
}

function getEndpoint(path: string): string {
  const baseUrl = LISTING_API_URL.trim();

  if (!baseUrl) {
    throw new ListingAPIError(
      "Listing service URL is not configured.",
      0
    );
  }

  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

/* ---------- PUBLIC API REQUEST ---------- */

async function request<T>(
  path: string,
  signal?: AbortSignal
): Promise<T> {
  let response: Response;

  try {
    response = await fetch(getEndpoint(path), {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      signal,
    });
  } catch (error) {
    if (signal?.aborted || error instanceof ListingAPIError) {
      throw error;
    }

    throw new ListingAPIError(
      "Unable to connect to the listing service.",
      0
    );
  }

  if (!response.ok) {
    let message = "Unable to retrieve listings.";

    switch (response.status) {
      case 404:
        message =
          "This listing is no longer available.";
        break;

      case 500:
        message =
          "The listing server encountered an error. Please try again later.";
        break;

      case 503:
        message =
          "The listing service is temporarily unavailable.";
        break;
    }

    if (__DEV__) {
      console.warn(
        `Listing API: GET ${path} returned ${response.status}`
      );
    }

    throw new ListingAPIError(
      message,
      response.status
    );
  }

  return (await response.json()) as T;
}

/* ---------- GET ACTIVE LISTINGS ---------- */

export async function getListings(
  cursor?: string | null,
  signal?: AbortSignal
): Promise<ListingPage> {
  let path = `/api/listing?limit=${PAGE_SIZE}`;

  if (cursor) {
    path += `&cursor=${encodeURIComponent(cursor)}`;
  }

  return request<ListingPage>(path, signal);
}

/* ---------- GET PRODUCT DETAILS ---------- */

export async function getListingDetails(
  id: string,
  signal?: AbortSignal
): Promise<ListingDetails> {
  return request<ListingDetails>(
    `/api/listing/${encodeURIComponent(id)}`,
    signal
  );
}

/* ---------- DISPLAY HELPERS ---------- */

const CONDITION_LABELS: Record<
  APICondition,
  Condition
> = {
  new: "New",
  like_new: "Like New",
  good: "Good",
  fair: "Fair",
};

export function formatCondition(
  condition: APICondition
): Condition {
  return CONDITION_LABELS[condition] ?? "Good";
}

export function formatCategory(
  category: string
): string {
  return category
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase()
    );
}

export function formatPrice(
  price: string | number
): string {
  return Number(price).toLocaleString("en-PH", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

/* ---------- LISTING INPUT ---------- */

const API_CONDITION_VALUES: Record<
  Condition,
  APICondition
> = {
  New: "new",
  "Like New": "like_new",
  Good: "good",
  Fair: "fair",
};

export interface NewListingInput {
  title: string;
  price: string;
  description: string;
  category: string;
  condition: Condition;
  photos: string[];
}

/* ---------- IMAGE VALIDATION ---------- */

function prepareImage(
  uri: string,
  index: number
): File {
  const file = new File(uri);

  if (!file.exists) {
    throw new ListingAPIError(
      `Photo ${index + 1} could not be found.`,
      400
    );
  }

  if (file.size <= 0) {
    throw new ListingAPIError(
      `Photo ${index + 1} is empty.`,
      400
    );
  }

  if (file.size > MAX_IMAGE_SIZE) {
    throw new ListingAPIError(
      `Photo ${index + 1} exceeds the 5 MB limit.`,
      413
    );
  }

  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new ListingAPIError(
      `Photo ${index + 1} has an unsupported image format.`,
      415
    );
  }

  return file;
}

/* ---------- AUTHENTICATED ERROR HANDLING ---------- */

function handleListingError(error: unknown): never {
  if (!(error instanceof ApiError)) {
    throw error;
  }

  let message = "Unable to complete the listing request.";

  switch (error.status) {
    case 0:
      message = error.message;
      break;

    case 400:
      message = error.message;
      break;

    case 401:
      message =
        "Your session has expired. Please log in again.";
      break;

    case 403:
      message =
        "You must verify your student ID before posting a listing.";
      break;

    case 413:
      message =
        "One or more images exceed the allowed file size.";
      break;

    case 415:
      message =
        "One or more images use an unsupported format.";
      break;

    case 422:
      message =
        "Some listing details are invalid. Please check the form.";
      break;

    case 429:
      message =
        "Too many requests. Please try again later.";
      break;

    case 500:
      message =
        "The listing server encountered an error.";
      break;

    case 503:
      message =
        "The listing service is temporarily unavailable.";
      break;
  }

  if (__DEV__) {
    console.warn(
      `Listing API request failed: ${error.status}`
    );
  }

  throw new ListingAPIError(
    message,
    error.status
  );
}


/* ---------- CREATE LISTING ---------- */

export async function createListing(
  input: NewListingInput
): Promise<ListingOwner> {
  if (
    input.photos.length < 1 ||
    input.photos.length > MAX_IMAGES
  ) {
    throw new ListingAPIError(
      "Upload between 1 and 5 images.",
      400
    );
  }

  const form = new FormData();

  form.append(
    "title",
    input.title.trim().replace(/\s+/g, " ")
  );

  form.append("price", input.price);

  form.append(
    "description",
    input.description.trim()
  );

  form.append(
    "category",
    input.category.trim().toLowerCase()
  );

  form.append(
    "condition",
    API_CONDITION_VALUES[input.condition]
  );

  input.photos.forEach((uri, index) => {
    form.append(
      "images",
      prepareImage(uri, index)
    );
  });

  const controller = new AbortController();

  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeout = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();

        reject(
          new ListingAPIError(
            "The listing request timed out. Check your connection and whether your listing was created before trying again.",
            0
          )
        );
      }, LISTING_UPLOAD_TIMEOUT_MS);
    });

    return await Promise.race([
      apiRequest<ListingOwner>(
        "/api/listing",
        {
          service: "listing",
          method: "POST",
          auth: true,
          form,
          signal: controller.signal,
        }
      ),
      timeout,
    ]);
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ListingAPIError(
        "The listing request timed out. Check your connection and whether your listing was created before trying again.",
        0
      );
    }

    return handleListingError(error);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}


/* ---------- GET MY LISTINGS ---------- */

export async function getMyListings(
  signal?: AbortSignal
): Promise<ListingOwner[]> {
  try {
    return await apiRequest<ListingOwner[]>(
      "/api/listing/my-listings",
      {
        service: "listing",
        method: "GET",
        auth: true,
        signal,
      }
    );
  } catch (error) {
    handleListingError(error);
  }
}

/* ---------- MARK AS SOLD ---------- */

export async function markListingAsSold(
  id: string
): Promise<ListingOwner> {
  const controller = new AbortController();

  let timeoutId:
    | ReturnType<typeof setTimeout>
    | undefined;

  try {
    const timeout = new Promise<never>(
      (_, reject) => {
        timeoutId = setTimeout(() => {
          reject(
            new ListingAPIError(
              "Request timed out. Refresh My Listings to check whether the item was sold.",
              0
            )
          );

          controller.abort();
        }, 20_000);
      }
    );

    const result = await Promise.race([
      apiRequest<ListingOwner>(
        `/api/listing/${encodeURIComponent(id)}`,
        {
          service: "listing",
          method: "PATCH",
          auth: true,
          signal: controller.signal,
        }
      ),
      timeout,
    ]);

    if (
      !result ||
      result.id !== id ||
      result.status !== "sold"
    ) {
      throw new ListingAPIError(
        "Unexpected response. Refresh My Listings to check its status.",
        0
      );
    }

    return result;
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 404) {
        throw new ListingAPIError(
          "This listing is no longer available.",
          404
        );
      }

      if (error.status === 409) {
        throw new ListingAPIError(
          error.message,
          409
        );
      }
    }

    return handleListingError(error);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}