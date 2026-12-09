export type APICondition = "new" | "like_new" | "good" | "fair";

export type ListingStatus =
  | "pending"
  | "active"
  | "rejected"
  | "sold"
  | "removed"
  | "needs_review";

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
  status: ListingStatus | (string & Record<never, never>);
  reject_reason: string | null;
  created_at: string;
}

/* ---------- EDIT LISTING REQUEST ---------- */

export interface ListingEditInput {
  title: string;
  description: string | null;
  price: string;
  category: string;
  condition: APICondition;
}
