import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AVAILABLE_TAGS } from "@/data/products";
import { supabase } from "@/integrations/supabase/client";
import { prepareProductImage } from "@/lib/imageProcessing";
import { splitProductName } from "@/lib/productText";
import { Sheet } from "@/components/staff/Layer";
import { Area, Field, Input, Pic } from "@/components/staff/parts";
import { useAsk } from "@/components/staff/useAsk";
import { useLeaveSheet } from "@/components/staff/unsaved";
import { deleteProducts, fetchActiveTags, setArchived, slugify, stripHtml, type CustomProduct } from "./customProducts";
import { isValidPrice, isValidVideoUrl, videoAddress, withCurrency } from "./managerDashboardUtils";

interface ProductFormProps {
  /** null = a new one */
  product: CustomProduct | null;
  onClose: () => void;
  /** something was written: read the catalogue again */
  onDone: () => Promise<unknown> | void;
}

type Where = "name" | "id" | "description" | "price" | "video" | "photo" | "topics" | "form";

const NAME_MAX = 60, TEXT_MAX = 300;
const noVideo = (url: string | null) => (url && url !== "#" ? url : "");

/** What a product is in every store: name, text, topics, and what a store has when it sets nothing of its own. */
export const ProductForm = ({ product, onClose, onDone }: ProductFormProps) => {
  const [start] = useState(() => ({
    id: product?.id ?? "", name: product?.name ?? "", description: product?.description ?? "", price: product?.price ?? "", rating: product?.rating ?? 4.5,
    image_url: product?.image_url ?? null, video: noVideo(product?.video_url ?? null), tags: product?.tags ?? [],
    faq: Array.from({ length: 3 }, (_, i) => product?.faq[i] ?? { q: "", a: "" }),
  }));
  const [form, setForm] = useState(start);
  const [error, setError] = useState<{ at: Where; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [topics, setTopics] = useState<string[]>([...AVAILABLE_TAGS]);
  const { ask, dialog } = useAsk();
  const { close, dialog: leave } = useLeaveSheet(!saving && JSON.stringify(form) !== JSON.stringify(start), onClose);
  const body = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null);
  const title = splitProductName(product?.name ?? "").title;

  useEffect(() => { fetchActiveTags().then(setTopics); }, []);
  // the error is shown where it is, and the page goes there
  useEffect(() => {
    if (!error) return;
    body.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
    body.current?.querySelector("[role=alert]")?.scrollIntoView({ block: "nearest" });
  }, [error]);

  const set = (values: Partial<typeof form>) => { setForm((f) => ({ ...f, ...values })); setError(null); };
  const at = (where: Where) => (error?.at === where ? error.text : null);

  const uploadImage = async (rawFile: File) => {
    if (rawFile.size > 5 * 1024 * 1024) return setError({ at: "photo", text: "Image too large — maximum 5 MB." });
    if (!["image/jpeg", "image/png", "image/webp"].includes(rawFile.type)) return setError({ at: "photo", text: "Unsupported format — use JPEG, PNG or WebP." });
    setUploading(true);
    try {
      const image = await prepareProductImage(rawFile); // (refuses a file that is not a sound image: it is never uploaded as it is)
      // A name of its own for every upload: Cancel, or an id that turns out to be taken, must not have replaced another product's photo.
      const path = `custom/${form.id || "new"}-${Date.now()}.${image.type === "image/png" ? "png" : "jpg"}`;
      const { error: failed } = await supabase.storage.from("product-images").upload(path, image, { contentType: image.type });
      if (failed) setError({ at: "photo", text: "Image upload error: " + failed.message });
      else set({ image_url: supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl });
    } catch (e) {
      setError({ at: "photo", text: e instanceof Error ? e.message : "The image could not be processed." });
    }
    setUploading(false);
  };

  const save = async () => {
    const name = stripHtml(form.name), description = stripHtml(form.description), id = form.id.trim();
    const wrong = (where: Where, text: string) => setError({ at: where, text });
    if (!name) return wrong("name", "Name is required.");
    if (name.length > NAME_MAX) return wrong("name", `Name too long — maximum ${NAME_MAX} characters.`);
    if (!id) return wrong("id", "Product ID is required.");
    if (!description) return wrong("description", "Description is required.");
    if (description.length > TEXT_MAX) return wrong("description", `Description too long — maximum ${TEXT_MAX} characters.`);
    if (!form.price.replace("€", "").trim()) return wrong("price", "Price is required.");
    if (!isValidPrice(form.price)) return wrong("price", "Write it like 79,00.");
    if (!isValidVideoUrl(form.video)) return wrong("video", "This is not a YouTube or Vimeo address.");
    if (form.tags.length === 0) return wrong("topics", "Choose at least one topic.");

    setSaving(true);
    setError(null);
    const values = {
      name, description,
      price: withCurrency(form.price),
      rating: form.rating,
      image_url: form.image_url,
      video_url: videoAddress(form.video) ?? "#",
      tags: form.tags,
      faq: form.faq.filter((f) => f.q.trim() || f.a.trim()),
    };
    const updated_at = new Date().toISOString();
    let failed: { message: string } | null;
    if (product) {
      // Only what was changed in this form: a colleague's new price — or their decision to archive the product — is not undone by an
      // edit of the description that started from an older copy.
      const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) => {
        const old = product[key as keyof typeof values];
        return JSON.stringify(key === "video_url" ? old || "#" : old) !== JSON.stringify(value);
      })) as Partial<typeof values>;
      const { data, error: refused } = await supabase.from("custom_products").update({ ...changes, updated_at }).eq("id", product.id).select("id");
      failed = refused ?? (data?.length === 0 ? { message: "This product no longer exists, or you may not change it. Refresh the catalog." } : null);
    } else {
      const { data: existing } = await supabase.from("custom_products").select("id").eq("id", id).maybeSingle();
      if (existing) { setSaving(false); return wrong("id", `ID "${id}" already exists in the catalog. Choose a different ID.`); }
      ({ error: failed } = await supabase.from("custom_products").insert({ id, ...values, status: "active", updated_at }));
    }
    if (failed) { setSaving(false); return wrong("form", `Nothing was saved. ${failed.message}`); }
    toast.success(product ? "Saved for every store." : "Product added to every store.");
    await onDone();
    onClose();
  };

  const act = async (go: () => Promise<boolean>, done: string, not: string) => {
    setSaving(true);
    const ok = await go();
    setSaving(false);
    if (!ok) return toast.error(not);
    toast.success(done);
    await onDone();
    onClose();
  };
  const archive = async () => {
    if (!await ask({ title: `Archive ${title}?`, text: "It disappears from the quiz in every store. You can restore it later.", yes: "Archive", destroy: true })) return;
    await act(() => setArchived(product!.id, true), "Product archived.", "NOT archived: customers still see it. Try again.");
  };
  const remove = async () => {
    if (!await ask({ title: `Delete ${title}?`, text: "It is deleted for good, in every store. This cannot be undone.", yes: "Delete", destroy: true })) return;
    await act(async () => await deleteProducts([product!.id]) > 0, "Product permanently deleted.", "Not deleted. Try again.");
  };

  if (product?.status === "archived") return (
    <Sheet title={title} onClose={onClose} short>
      <p>Archived: no kiosk suggests it, in any store.</p>
      <div className="s-end"><button type="button" className="s-btn is-main" disabled={saving} onClick={() => act(() => setArchived(product.id, false), "Product restored.", "Not restored. Try again.")}>Restore</button>
        <button type="button" className="s-btn is-danger ml-3" disabled={saving} onClick={remove}>Delete for good</button></div>
      {dialog}
    </Sheet>
  );

  return (
    <Sheet title={product ? "Edit product" : "New product"} onClose={() => { if (!saving) void close(); }}
      action={<button type="button" className="s-btn is-main" onClick={save} disabled={saving || uploading}>{saving ? "Saving…" : "Save"}</button>}>
      <div ref={body} className="contents">
        {at("form") && <p role="alert" className="s-help is-bad">{at("form")}</p>}
        <p className="s-sub">{product ? "This changes the product in every store. What a store set for itself (price, photo, video, questions) stays." : "It goes into the quiz of every store at once. A store can pause it."}</p>
        <Field label="Name" error={at("name")} help={form.name.length > NAME_MAX - 15 ? `${form.name.length} of ${NAME_MAX} characters` : "With a dash before the kind of product: “Brevia GoPress – Portable Espresso Maker”."}>
          {(p) => <Input {...p} value={form.name} onChange={(e) => set({ name: e.target.value, ...(product ? {} : { id: slugify(e.target.value) }) })} />}
        </Field>
        <Field label="Description" error={at("description")} help={`${form.description.length} of ${TEXT_MAX} characters`}>
          {(p) => <Area {...p} rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} />}
        </Field>
        <div className="grid gap-[22px] sm:grid-cols-2">
          <Field label="Price" error={at("price")}>{(p) => <Input {...p} inputMode="decimal" placeholder="€79,00" value={form.price} onChange={(e) => set({ price: e.target.value })} />}</Field>
          <Field label={`Rating: ${form.rating.toFixed(1)} of 5`}>{(p) => <input {...p} className="s-range" type="range" min={1} max={5} step={0.1} value={form.rating} onChange={(e) => set({ rating: parseFloat(e.target.value) })} />}</Field>
        </div>
        <div className="s-field">
          <span className="s-label">Photo</span>
          <div className="flex items-center gap-4"><Pic src={form.image_url} className="is-large" />
            <button type="button" className="s-btn" disabled={uploading} onClick={() => file.current?.click()}>{uploading ? "Uploading…" : form.image_url ? "Change photo" : "Add a photo"}</button></div>
          <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Photo file" disabled={uploading} onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadImage(f); e.target.value = ""; }} />
          {at("photo") && <p role="alert" className="s-help is-bad">{at("photo")}</p>}
        </div>
        <div className="s-field" role="group" aria-label="Topics">
          <span className="s-label">Topics</span>
          <div className="s-chips">{topics.map((t) => <button key={t} type="button" aria-pressed={form.tags.includes(t)} onClick={() => set({ tags: form.tags.includes(t) ? form.tags.filter((x) => x !== t) : [...form.tags, t] })}>{t}</button>)}</div>
          <p role={at("topics") ? "alert" : undefined} className={`s-help ${at("topics") ? "is-bad" : ""}`}>{at("topics") ?? "The kiosk matches them with the customer's yes answers. Three work best."}</p>
        </div>
        <Field label="Video" error={at("video")} help="YouTube or Vimeo. Empty: no video.">{(p) => <Input {...p} inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://youtube.com/watch?v=…" value={form.video} onChange={(e) => set({ video: e.target.value })} />}</Field>
        <div className="s-field" role="group" aria-label="Questions in the e-mail">
          <span className="s-label">Questions in the e-mail</span>
          {form.faq.map((f, i) => {
            const put = (key: "q" | "a") => (e: { target: { value: string } }) => set({ faq: form.faq.map((x, n) => (n === i ? { ...x, [key]: e.target.value } : x)) });
            return <div key={i} className="grid gap-2 pb-3"><Input aria-label={`Question ${i + 1}`} placeholder={`Question ${i + 1}`} value={f.q} onChange={put("q")} /><Area aria-label={`Answer ${i + 1}`} placeholder="Answer" value={f.a} onChange={put("a")} /></div>;
          })}
        </div>
        {!product && <Field label="Product ID" error={at("id")} help="Made from the name. It cannot be changed later.">{(p) => <Input {...p} autoCapitalize="none" autoCorrect="off" value={form.id} onChange={(e) => set({ id: e.target.value })} />}</Field>}
        {product && <div className="s-end"><button type="button" className="s-btn is-danger" disabled={saving} onClick={archive}>Archive this product</button><p className="s-cap mt-1">Product ID: {product.id}</p></div>}
      </div>
      {dialog}{leave}
    </Sheet>
  );
};
