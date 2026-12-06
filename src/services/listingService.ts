import { LISTING_API_URL } from "../constants/api";

import type {
  APICondition,
  ListingDetails,
  ListingPage,
} from "../types/listingApi";

import type { Condition } from "../types/listing";

/* ---------- API Configuration ---------- */

const PAGE_SIZE = 20;

/* ---------- Error Handling ---------- */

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
    throw new Error(
      "Listing service URL is not configured."
    );
  }

  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

/* ---------- API Request ---------- */

async function request<T>(
  path: string,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(getEndpoint(path), {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
    signal,
  });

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

/* ---------- Get Active Listings ---------- */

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

/* ---------- Get Product Details ---------- */

export async function getListingDetails(
  id: string,
  signal?: AbortSignal
): Promise<ListingDetails> {
  return request<ListingDetails>(
    `/api/listing/${encodeURIComponent(id)}`,
    signal
  );
}

/* ---------- Display Helpers ---------- */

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