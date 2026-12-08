export type APICondition = "new" | "like_new" | "good" | "fair";

export interface ListingSummary {
  id: string;
  title: string;
  price: string | number;
  category: string;
  condition: APICondition;
  posted_at: string | null;
  cover_url: string | null;
}

export interface ListingPage {
  items: ListingSummary[];
  next_cursor: string | null;
}

export interface ListingImage {
  position: number;
  url: string;
}

export interface ListingDetails {
  id: string;
  seller_name: string;
  title: string;
  price: string | number;
  description: string | null;
  category: string;
  condition: APICondition;
  posted_at: string | null;
  images: ListingImage[];
}

/* ---------- OWNER LISTING RESPONSE ---------- */

export interface ListingOwner extends ListingDetails {
  status: string;
  reject_reason: string | null;
  created_at: string;
}
