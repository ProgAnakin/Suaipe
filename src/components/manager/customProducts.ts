import { AVAILABLE_TAGS, type Product } from "@/data/products";
import { supabase } from "@/integrations/supabase/client";

// The catalogue itself (custom_products): what every store has in common. A refused write returns no error, only zero rows.

export interface CustomProduct {
  id: string;
  name: string;
  description: string;
  price: string;
  rating: number;
  image_url: string | null;
  video_url: string | null;
  tags: string[];
  faq: { q: string; a: string }[];
  status: "active" | "archived";
}

export type CustomProductRow = Omit<CustomProduct, "faq" | "status"> & { faq: unknown; status: string };

/** Only `{q, a}` pairs: a manual SQL edit could have left anything there. */
export const parseCustomProduct = (row: CustomProductRow): CustomProduct => ({
  ...row,
  faq: (Array.isArray(row.faq) ? row.faq : []).filter((f): f is { q: string; a: string } => typeof f?.q === "string" && typeof f?.a === "string"),
  status: row.status === "archived" ? "archived" : "active",
});

/** The same product as the store's page holds it. */
export const fromCatalogue = (p: Product): CustomProduct => ({
  id: p.id, name: p.name, description: p.description, price: p.price, rating: p.rating, tags: p.tags, faq: p.faq ?? [], status: "active",
  image_url: p.image === "/products/placeholder.png" ? null : p.image, video_url: p.videoUrl,
});

/** The topics of the active quiz cards, so that a new card's topic can be given to a product; the eight fixed ones are always there. */
export async function fetchActiveTags(): Promise<string[]> {
  const { data } = await supabase.from("quiz_cards").select("tag").eq("active", true).order("sort_order", { ascending: true });
  return [...new Set([...(data ?? []).map((r: { tag: string }) => r.tag), ...AVAILABLE_TAGS])].sort();
}

/** Strip HTML tags from user-supplied text (XSS protection for custom product fields). */
export const stripHtml = (text: string) => text.replace(/<[^>]*>/g, "").trim();

export const slugify = (text: string) => text.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");

export async function setArchived(id: string, archive: boolean) {
  const { data, error } = await supabase.from("custom_products").update({ status: archive ? "archived" : "active", updated_at: new Date().toISOString() }).eq("id", id).select("id");
  return !error && !!data?.length;
}

/** How many are really gone. */
export async function deleteProducts(ids: string[]) {
  const { data, error } = await supabase.from("custom_products").delete().in("id", ids).select("id");
  return error ? 0 : data?.length ?? 0;
}

export async function setHidden(id: string, hidden: boolean) {
  const { error } = await supabase.from("product_global_status").upsert({ product_id: id, hidden, updated_at: new Date().toISOString() });
  return !error;
}
