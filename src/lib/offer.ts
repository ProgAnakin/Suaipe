// What the customer is told they will get. Everything here follows what `on-session-created` really puts in the
// e-mail for THIS product in THIS store — a promise the e-mail does not keep is worse than no promise.

/** The e-mail function's default when the store set no discount (supabase/functions/_shared/discountCode.ts). */
export const DEFAULT_DISCOUNT_PERCENT = 5;

/** The discount the e-mail will carry: 0 is a real choice ("no discount"), only an unset one falls back. */
export function offeredDiscount(configured: number | null | undefined): number {
  if (typeof configured !== "number" || !Number.isFinite(configured)) return DEFAULT_DISCOUNT_PERCENT;
  return Math.min(99, Math.max(0, Math.round(configured)));
}

/** A link the e-mail can really show: the bundled catalogue uses "#" for "no video". */
export const isRealLink = (url: string | null | undefined): url is string => /^https:\/\/\S+$/i.test(url?.trim() ?? "");

export type EmailItem = "code" | "video" | "faq" | "product";

/** What the e-mail contains, in the order it is told. The product sheet is only worth a mention when nothing else is. */
export function emailItems(o: { discount: number; video: string | null | undefined; hasFaq: boolean }): EmailItem[] {
  const items: EmailItem[] = [];
  if (o.discount > 0) items.push("code");
  if (isRealLink(o.video)) items.push("video");
  if (o.hasFaq) items.push("faq");
  return items.length > 0 ? items : ["product"];
}

/** The product's topics this visitor said yes to: the honest reason for the recommendation. */
export function matchReasons(productTags: string[], answers: Record<number, boolean>, tagMap: Record<number, string>): string[] {
  const yes = new Set(Object.entries(answers).filter(([, a]) => a).map(([id]) => tagMap[Number(id)]));
  return [...new Set(productTags)].filter((tag) => yes.has(tag));
}
