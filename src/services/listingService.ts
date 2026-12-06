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

/* ---------- Create Listing ---------- */

const API_CONDITION_VALUES: Record<Condition, APICondition> = {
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
  photos: string[]; // local file uris
}

function postForm(
  url: string,
  form: FormData,
  token: string
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.onload = () =>
      resolve({ status: xhr.status, body: xhr.responseText });
    xhr.onerror = () => reject(new Error("Network request failed"));
    xhr.ontimeout = () => reject(new Error("Request timed out"));
    xhr.timeout = 30000;
    xhr.send(form);
  });
}

export async function createListing(
  input: NewListingInput,
  token: string
): Promise<{ id: string; status: string }> {
  const form = new FormData();
  form.append("title", input.title.trim());
  form.append("price", input.price);
  form.append("description", input.description.trim());
  form.append("category", input.category.toLowerCase());
  form.append("condition", API_CONDITION_VALUES[input.condition]);

  input.photos.forEach((uri, i) => {
    const isPng = uri.toLowerCase().endsWith(".png");
    form.append("images", {
      uri,
      name: `photo-${i}.${isPng ? "png" : "jpg"}`,
      type: isPng ? "image/png" : "image/jpeg",
    } as any);
  });

  const { status, body } = await postForm(
    getEndpoint("/api/listing"),
    form,
    token
  );

  if (status < 200 || status >= 300) {
    let message = "Unable to post your listing. Please try again.";

    if (status === 401) {
      message = "Please log in again to post a listing.";
    } else if (status === 403) {
      message = "Verify your student ID before posting.";
    } else if (status === 422) {
      message = "Some listing details are invalid. Please check the form.";
    } else if (status >= 500) {
      message = "The listing server encountered an error. Please try again later.";
    }

    if (__DEV__) {
      console.warn(`Listing API: POST /api/listing returned ${status}`, body);
    }

    throw new ListingAPIError(message, status);
  }

  return JSON.parse(body) as { id: string; status: string };
}