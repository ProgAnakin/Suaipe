import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { type Product } from "@/data/products";
import { getStoreById } from "@/data/stores";
import { MAX_IMAGE_BYTES, prepareProductImage } from "@/lib/imageProcessing";
import { isValidPrice, isValidVideoUrl, videoAddress, withCurrency } from "./managerDashboardUtils";
import type {
  SettingsMap, PriceMap, ImageMap, VideoMap, DiscountMap, FaqMap, UpdatedAtMap,
  DiscountOption, FaqData,
} from "./managerDashboardUtils";

const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

type SettingsPatch = Omit<Database["public"]["Tables"]["product_settings"]["Insert"], "product_id" | "store_id">;

/**
 * Owns the per-store catalog state for the manager dashboard: which
 * products are active, the per-store overrides (price / image / video /
 * discount / FAQ), the custom products merged in from the global
 * catalog, plus every atomic save handler that touches product_settings.
 *
 * UI-only state (edit drafts, modal visibility, bulk selection, search
 * filters) stays in the dashboard component on purpose — the hook
 * exposes a flat API of pure data + actions, not "open this modal".
 */
export const useProductCatalog = (storeId: string) => {
  const [settings, setSettings] = useState<SettingsMap>({});
  const [priceOverrides, setPriceOverrides] = useState<PriceMap>({});
  const [imageOverrides, setImageOverrides] = useState<ImageMap>({});
  const [videoOverrides, setVideoOverrides] = useState<VideoMap>({});
  const [discountOverrides, setDiscountOverrides] = useState<DiscountMap>({});
  const [faqOverrides, setFaqOverrides] = useState<FaqMap>({});
  const [updatedAtMap, setUpdatedAtMap] = useState<UpdatedAtMap>({});
  const [customProducts, setCustomProducts] = useState<Product[]>([]);
  /** products a manager has hidden in every store: the kiosk does not show them, whatever the store's own setting says */
  const [hiddenEverywhere, setHiddenEverywhere] = useState<ReadonlySet<string>>(new Set());

  const [loading, setLoading] = useState(true);
  const [settingsError, setSettingsError] = useState(false);
  const [productsError, setProductsError] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [uploadingImageId, setUploadingImageId] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);

  /** the store on screen: an answer for another one arrives too late to be shown */
  const storeRef = useRef(storeId);
  storeRef.current = storeId;

  const saveSettings = useCallback(async (productId: string, values: SettingsPatch) => {
    const { error } = await supabase.from("product_settings")
      .upsert({ product_id: productId, store_id: storeId, ...values, updated_at: new Date().toISOString() });
    if (error) toast.error("Not saved. Check the connection and try again.", { id: "not-saved" });
    return !error && storeRef.current === storeId;
  }, [storeId]);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setSettingsError(false);
    const { data, error } = await supabase
      .from("product_settings")
      .select("product_id, active, price_override, image_url, video_url, discount_percent, faq_q1, faq_a1, faq_q2, faq_a2, faq_q3, faq_a3, updated_at")
      .eq("store_id", storeId);
    if (storeRef.current !== storeId) return true;
    if (error) setSettingsError(true);
    if (data) {
      const map: SettingsMap = {};
      const prices: PriceMap = {};
      const images: ImageMap = {};
      const videos: VideoMap = {};
      const discounts: DiscountMap = {};
      const faqs: FaqMap = {};
      const updatedAt: UpdatedAtMap = {};
      data.forEach((row) => {
        map[row.product_id] = row.active;
        if (row.price_override) prices[row.product_id] = row.price_override;
        if (row.image_url) images[row.product_id] = row.image_url;
        if (row.video_url) videos[row.product_id] = row.video_url;
        if (row.discount_percent) discounts[row.product_id] = row.discount_percent;
        const { faq_q1, faq_a1, faq_q2, faq_a2, faq_q3, faq_a3, updated_at: ua } = row;
        if (faq_q1 || faq_q2 || faq_q3) {
          faqs[row.product_id] = {
            q1: faq_q1 ?? "", a1: faq_a1 ?? "",
            q2: faq_q2 ?? "", a2: faq_a2 ?? "",
            q3: faq_q3 ?? "", a3: faq_a3 ?? "",
          };
        }
        if (ua) updatedAt[row.product_id] = ua;
      });
      setSettings(map);
      setPriceOverrides(prices);
      setImageOverrides(images);
      setVideoOverrides(videos);
      setDiscountOverrides(discounts);
      setFaqOverrides(faqs);
      setUpdatedAtMap(updatedAt);
    }
    setLoading(false);
    return !error;
  }, [storeId]);

  useEffect(() => { fetchSettings(); }, [fetchSettings]);

  const fetchCustomProducts = useCallback(async () => {
    const [{ data, error }, status] = await Promise.all([
      supabase
        .from("custom_products")
        .select("id, name, description, price, rating, image_url, video_url, tags, faq")
        .eq("status", "active"),
      supabase.from("product_global_status").select("product_id").eq("hidden", true),
    ]);
    setProductsError(!!error || !!status.error);
    if (!data) return false;
    setHiddenEverywhere(new Set((status.data ?? []).map((r) => r.product_id)));
    setCustomProducts(
      data.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        price: r.price,
        rating: r.rating,
        image: r.image_url ?? "/products/placeholder.png",
        videoUrl: r.video_url ?? "#",
        tags: r.tags ?? [],
        faq: (r.faq as { q: string; a: string }[]) ?? [],
      })),
    );
    return !error && !status.error;
  }, []);

  useEffect(() => { fetchCustomProducts(); }, [fetchCustomProducts]);

  /**
   * Core upsert — optimistic local update + audit-log write. Returns false
   * on failure so the caller can decide whether to arm an undo window.
   */
  const saveProductActive = useCallback(async (productId: string, targetActive: boolean) => {
    const current = settings[productId] ?? true;
    setSettings((prev) => ({ ...prev, [productId]: targetActive }));
    setSavingId(productId);
    setSaveError(null);

    const { error } = await supabase
      .from("product_settings")
      .upsert({ product_id: productId, store_id: storeId, active: targetActive, updated_at: new Date().toISOString() });

    const stillHere = storeRef.current === storeId; // (the manager may have opened another store meanwhile)
    if (error) {
      setSavingId(null);
      if (stillHere) setSettings((prev) => ({ ...prev, [productId]: current }));
      setSaveError("Error saving. Check the connection and try again.");
      toast.error("Error saving. Check the connection.");
      return false;
    }

    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return; // session expired — skip audit log rather than write a null-author entry
      // a query is only sent when it is awaited
      const { error: auditError } = await supabase.from("manager_audit_log").insert({
        user_id: data.user.id,
        user_email: data.user.email,
        product_id: productId,
        action: "product_toggle",
        old_active: current,
        new_active: targetActive,
        store_id: storeId,
      });
      if (auditError) console.error("[suaipe] audit entry not written:", auditError.message);
    });

    setSavingId(null);
    return stillHere;
  }, [settings, storeId]);

  const savePriceOverride = useCallback(async (productId: string, price: string) => {
    const trimmed = withCurrency(price);
    if (!isValidPrice(trimmed)) {
      setPriceError("Write it like 49,00.");
      return false;
    }
    setPriceError(null);
    const saved = await saveSettings(productId, { price_override: trimmed || null });
    if (saved) {
      setPriceOverrides((prev) => {
        if (!trimmed) { const n = { ...prev }; delete n[productId]; return n; }
        return { ...prev, [productId]: trimmed };
      });
    }
    return saved;
  }, [saveSettings]);

  const saveVideoUrl = useCallback(async (productId: string, url: string) => {
    const trimmed = videoAddress(url) ?? "";
    if (!isValidVideoUrl(url)) {
      setVideoError("This is not a YouTube or Vimeo address.");
      return false;
    }
    setVideoError(null);
    if (!await saveSettings(productId, {
      video_url: trimmed || null,
    })) return false;
    setVideoOverrides((prev) => {
      if (!trimmed) { const n = { ...prev }; delete n[productId]; return n; }
      return { ...prev, [productId]: trimmed };
    });
    return true;
  }, [saveSettings]);

  const saveDiscount = useCallback(async (productId: string, pct: DiscountOption) => {
    if (!await saveSettings(productId, {
      discount_percent: pct,
    })) return false;
    setDiscountOverrides((prev) => ({ ...prev, [productId]: pct }));
  }, [saveSettings]);

  const saveFaq = useCallback(async (productId: string, faq: FaqData) => {
    if (!await saveSettings(productId, {
      faq_q1: faq.q1 || null, faq_a1: faq.a1 || null,
      faq_q2: faq.q2 || null, faq_a2: faq.a2 || null,
      faq_q3: faq.q3 || null, faq_a3: faq.a3 || null,
    })) return false;
    setFaqOverrides((prev) => {
      if (!faq.q1 && !faq.q2 && !faq.q3) { const n = { ...prev }; delete n[productId]; return n; } // the catalogue's are used again
      return { ...prev, [productId]: faq };
    });
    return true;
  }, [saveSettings]);

  const uploadProductImage = useCallback(async (productId: string, rawFile: File) => {
    if (rawFile.size > MAX_IMAGE_BYTES) {
      toast.error("Image too large — maximum 5 MB.");
      return;
    }
    if (!ACCEPTED_IMAGE_TYPES.includes(rawFile.type)) {
      toast.error("Unsupported format — use JPEG, PNG, WebP or GIF.");
      return;
    }
    setUploadingImageId(productId);
    let file: File;
    try {
      file = await prepareProductImage(rawFile);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The image could not be processed.");
      setUploadingImageId(null);
      return;
    }
    // A name of its own for every upload: the file another store received with "Send to store", or that an open form may still give
    // up, is never replaced under it.
    const path = `${storeId}/${productId}-${Date.now()}.${file.type === "image/png" ? "png" : "jpg"}`;

    const { error: uploadError } = await supabase.storage
      .from("product-images")
      .upload(path, file, { contentType: file.type });

    if (uploadError) {
      toast.error("Image upload error: " + uploadError.message);
      setUploadingImageId(null);
      return;
    }

    const { data: urlData } = supabase.storage
      .from("product-images")
      .getPublicUrl(path);
    const imageUrl = urlData.publicUrl;

    if (!await saveSettings(productId, {
      image_url: imageUrl,
    })) { setUploadingImageId(null); return false; }

    setImageOverrides((prev) => ({ ...prev, [productId]: imageUrl }));
    toast.success("Image uploaded.");
    setUploadingImageId(null);
  }, [saveSettings, storeId]);

  const removeProductImage = useCallback(async (productId: string) => {
    if (!await saveSettings(productId, {
      image_url: null,
    })) return false;
    setImageOverrides((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  }, [saveSettings]);

  /**
   * Copies a list of products into another store's catalog, carrying this
   * store's per-store overrides. Used by the "Send to store" bulk action.
   */
  const sendToStore = useCallback(async (productIds: string[], targetStoreId: string) => {
    if (productIds.length === 0) return false;
    const read = (store: string) => supabase
      .from("product_settings")
      .select("product_id, price_override, image_url, video_url, discount_percent, faq_q1, faq_a1, faq_q2, faq_a2, faq_q3, faq_a3")
      .eq("store_id", store)
      .in("product_id", productIds);
    const [source, target] = await Promise.all([read(storeId), read(targetStoreId)]);
    if (source.error || target.error) { toast.error("The two stores' settings could not be read — nothing was sent."); return false; }
    const byId = new Map((source.data ?? []).map((r) => [r.product_id, r]));
    const there = new Map((target.data ?? []).map((r) => [r.product_id, r]));
    const payload = productIds.map((pid) => {
      const src = byId.get(pid);
      const own = there.get(pid); // what this store never customised stays as the other store has it
      const faq = src?.faq_q1 || src?.faq_q2 || src?.faq_q3 ? src : own; // (questions travel together, never mixed)
      return {
        product_id: pid,
        store_id: targetStoreId,
        active: true,
        price_override:   src?.price_override   ?? own?.price_override   ?? null,
        image_url:        src?.image_url        ?? own?.image_url        ?? null,
        video_url:        src?.video_url        ?? own?.video_url        ?? null,
        // the column is never empty: 5 is also what a product has whose discount nobody chose
        discount_percent: src && src.discount_percent !== 5 ? src.discount_percent : own?.discount_percent ?? 5,
        faq_q1: faq?.faq_q1 ?? null, faq_a1: faq?.faq_a1 ?? null,
        faq_q2: faq?.faq_q2 ?? null, faq_a2: faq?.faq_a2 ?? null,
        faq_q3: faq?.faq_q3 ?? null, faq_a3: faq?.faq_a3 ?? null,
        updated_at: new Date().toISOString(),
      };
    });
    const { error } = await supabase
      .from("product_settings")
      .upsert(payload, { onConflict: "product_id,store_id" });
    if (error) {
      toast.error("Error sending products to the store.");
      return false;
    }
    const store = getStoreById(targetStoreId);
    toast.success(`${productIds.length} product${productIds.length > 1 ? "s" : ""} sent to ${store?.shortName ?? targetStoreId}.`);
    return true;
  }, [storeId]);

  /** Refresh, and coming back from "All stores": the products themselves may have changed, not only this store's settings */
  const refetch = useCallback(async () => {
    const ok = await Promise.all([fetchSettings(), fetchCustomProducts()]);
    return ok.every(Boolean);
  }, [fetchSettings, fetchCustomProducts]);

  return {
    // Data
    settings,
    priceOverrides,
    imageOverrides,
    videoOverrides,
    discountOverrides,
    faqOverrides,
    updatedAtMap,
    customProducts,
    hiddenEverywhere,
    // Status
    loading,
    loadError: settingsError || productsError,
    savingId,
    saveError,
    uploadingImageId,
    priceError,
    videoError,
    setPriceError,
    setVideoError,
    // Actions
    refetch,
    saveProductActive,
    savePriceOverride,
    saveVideoUrl,
    saveDiscount,
    saveFaq,
    uploadProductImage,
    removeProductImage,
    sendToStore,
  };
};
