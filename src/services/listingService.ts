// src/services/listingService.ts
// Talks to the listing-service backend (FastAPI) and converts its data
// into the shape the Messages screen uses (Product).

// TODO: server address. Use your computer's IP, NOT localhost, on a phone.
//       Expo showed 192.168.100.101 earlier; use the IP of the computer that
//       runs the backend. The port comes from settings.port (src/core/config.py
//       or the .env file). 8000 is just a guess.
const BASE_URL = 'http://192.168.100.101:8000';

// From main.py: app.include_router(listing_router, prefix="/api/listing")
const LISTING_PREFIX = '/api/listing';

// ---------- What the backend sends (from schemas.py) ----------

type BackendCondition = 'new' | 'like_new' | 'good' | 'fair';

type ListingOut = {
  id: string;
  title: string;
  price: string | number; // Decimal arrives as a string, e.g. "1071.00"
  description: string | null;
  category: string;       // e.g. "pe_shirt"
  condition: BackendCondition;
  posted_at: string | null;
  images: { position: number; url: string }[];
};

type ListingSummaryOut = {
  id: string;
  title: string;
  price: string | number;
  category: string;
  condition: BackendCondition;
  posted_at: string | null;
  cover_url: string;
};

type ListingsOut = {
  items: ListingSummaryOut[];
  next_cursor: string | null;
};

// ---------- What the app uses (same as Product in messages.tsx) ----------

export type Product = {
  id: string;
  category: string; // "PE Shirt", "NSTP Shirt", ...
  title: string;
  price: number;
  condition: string; // "Used - Good", ...
  image?: string;
};

// ---------- Converters ----------

const CONDITION_LABEL: Record<BackendCondition, string> = {
  new: 'New',
  like_new: 'Like New',
  good: 'Used - Good',
  fair: 'Used - Fair',
};

// The slugs on the left are my GUESS. Ask what category values the backend
// really uses (the "category" field is a lowercase slug) and fix them here.
const CATEGORY_LABEL: Record<string, string> = {
  pe_shirt: 'PE Shirt',
  nstp_shirt: 'NSTP Shirt',
  school_pants: 'School Pants',
  pe_pants: 'PE Pants',
};

// Image URLs may come back as "/media/..." (no server address). Add it if so.
const absoluteUrl = (u?: string) =>
  !u ? undefined : u.startsWith('http') ? u : `${BASE_URL}${u}`;

const humanize = (slug: string) =>
  slug.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const categoryLabel = (slug: string) => CATEGORY_LABEL[slug] ?? humanize(slug);

function fromDetail(l: ListingOut): Product {
  const first = [...l.images].sort((a, b) => a.position - b.position)[0];
  return {
    id: l.id,
    category: categoryLabel(l.category),
    title: l.title,
    price: Number(l.price),
    condition: CONDITION_LABEL[l.condition] ?? l.condition,
    image: absoluteUrl(first?.url),
  };
}

function fromSummary(l: ListingSummaryOut): Product {
  return {
    id: l.id,
    category: categoryLabel(l.category),
    title: l.title,
    price: Number(l.price),
    condition: CONDITION_LABEL[l.condition] ?? l.condition,
    image: absoluteUrl(l.cover_url),
  };
}

// ---------- API calls ----------

async function request<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${LISTING_PREFIX}${path}`);
  if (res.status === 404) throw new Error('Listing not found');
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json();
}

/** One listing, for the product card in the chat. No login needed. */
export async function getListing(listingId: string): Promise<Product> {
  return fromDetail(await request<ListingOut>(`/${listingId}`));
}

/** The feed of active listings. Pass nextCursor to load the next page. */
export async function getFeed(
  limit = 20,
  cursor?: string
): Promise<{ items: Product[]; nextCursor: string | null }> {
  const q = `?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
  const data = await request<ListingsOut>(q);
  return { items: data.items.map(fromSummary), nextCursor: data.next_cursor };
}