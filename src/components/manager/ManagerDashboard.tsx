import { downloadTextFile, parseCsv, toCsv } from "@/lib/csv";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { RotateCcw, Search, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { endStaffSession } from "@/lib/staffSession";
import { STORES, getStoredStoreId, getStoreById } from "@/data/stores";
import { useIdleLogout } from "@/hooks/useIdleLogout";
import type { StaffRole } from "./RoleGate";
import { StoreSelectorModal } from "./StoreSelectorModal";
import { FaqModal, FaqData, EMPTY_FAQ } from "./FaqModal";
import { SessionsTab } from "./SessionsTab";
import { ProductCatalogTab } from "./ProductCatalogTab";
import { QuizCardsTab } from "./QuizCardsTab";
import { EmailTemplateTab } from "./EmailTemplateTab";
import { RolesTab } from "./RolesTab";
import { GuideEditorTab } from "./GuideEditorTab";
import { BulkConfirmBanner, type BulkConfirmIntent } from "./BulkConfirmBanner";
import { SendToStoreModal } from "./SendToStoreModal";
import { CsvPreviewModal, type CsvPriceUpdate } from "./CsvPreviewModal";
import { UndoSnackbar } from "./UndoSnackbar";
import { isValidPrice, withCurrency, type DiscountOption } from "./managerDashboardUtils";
import { AuditLogTab } from "./AuditLogTab";
import { PrimaryTabs, ManagementSubTabs, type ActiveTab, type GestioneTab } from "./TabSwitcher";
import { ProductRow } from "./ProductRow";
import { ManagerHeader } from "./ManagerHeader";
import { useAuditLog } from "./useAuditLog";
import { useUndoToggle } from "./useUndoToggle";
import { useProductCatalog } from "./useProductCatalog";
import { useManagerKeybindings } from "./useManagerKeybindings";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { TabErrorFallback } from "./TabErrorFallback";

/** The questions the e-mail uses today when the store has none of its own: writing one replaces them all, so they are shown to be edited. */
const faqOfProduct = (faq: Array<{ q: string; a: string }> = []): FaqData => {
  const at = (i: number) => faq[i] ?? { q: "", a: "" };
  return { ...EMPTY_FAQ, q1: at(0).q, a1: at(0).a, q2: at(1).q, a2: at(1).a, q3: at(2).q, a3: at(2).a };
};

/** The store this page shows. NOT the one the device's kiosk belongs to (wb_store_id, chosen behind the staff PIN): looking at another
 *  store from a shop's iPad used to file that shop's next leads under it. */
const VIEWED_STORE_KEY = "wb_manager_store";
const viewedStore = () => { try { return localStorage.getItem(VIEWED_STORE_KEY); } catch { return null; } };

interface ManagerDashboardProps {
  userRole: StaffRole;
  onLogout: () => void;
}

export const ManagerDashboard = ({ userRole, onLogout }: ManagerDashboardProps) => {
  /** a store responsible: one store, no photos (the storage takes them from managers only), nothing sent to other stores */
  const storeLocked = userRole.role === "consulente_responsabile";
  const navigate = useNavigate();
  // ── UI state (drafts, modals, filters) ────────────────────────────
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [draftVideo, setDraftVideo] = useState("");
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [draftPrice, setDraftPrice] = useState("");
  const [search, setSearch] = useState("");
  const [filterTag, setFilterTag] = useState<string | null>(null);
  const [storeId, setStoreIdState] = useState<string>(
    () => (storeLocked ? userRole.store_id : [viewedStore(), getStoredStoreId()].find((id) => id && getStoreById(id))) ?? STORES[0].id
  );
  const [showStoreModal, setShowStoreModal] = useState(false);
  const [bulkSelection, setBulkSelection] = useState<Set<string>>(new Set());
  const [bulkConfirm, setBulkConfirm] = useState<BulkConfirmIntent | null>(null);
  const [showSendModal, setShowSendModal] = useState(false);
  const [sending, setSending] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvPreview, setCsvPreview] = useState<CsvPriceUpdate[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>("catalogo");
  const [gestioneTab, setGestioneTab] = useState<GestioneTab>("catalogo");

  // ── Catalog data + per-store overrides + save handlers ────────────
  const catalog = useProductCatalog(storeId);
  const {
    settings, priceOverrides, imageOverrides, videoOverrides,
    discountOverrides, faqOverrides, updatedAtMap, customProducts, hiddenEverywhere,
    loading, savingId, saveError, uploadingImageId, priceError, videoError,
    setPriceError, setVideoError,
  } = catalog;

  const currentStore = getStoreById(storeId);

  useIdleLogout(onLogout);

  const catalogProducts = customProducts;
  const customProductIds = new Set(customProducts.map((p) => p.id));
  const allTags = Array.from(new Set(catalogProducts.flatMap((p) => p.tags))).sort();

  const auditLog = useAuditLog(activeTab === "storico");

  const undo = useUndoToggle(async (entry) => {
    await catalog.saveProductActive(entry.productId, entry.restoredValue);
  });

  const toggleProduct = async (productId: string) => {
    const current = settings[productId] ?? true;
    const ok = await catalog.saveProductActive(productId, !current);
    if (!ok) return;
    undo.arm({ productId, restoredValue: current });
  };

  /** Closes the inline editor after a successful price save. */
  const savePriceOverride = async (productId: string, price: string) => {
    const ok = await catalog.savePriceOverride(productId, price);
    if (ok) setEditingPriceId(null);
  };

  /** Closes the inline editor after a successful video save. */
  const saveVideoUrl = async (productId: string, url: string) => {
    const ok = await catalog.saveVideoUrl(productId, url);
    if (ok) setEditingVideoId(null);
  };

  const saveFaq = async (productId: string, faq: FaqData) => {
    const own = faqOfProduct(catalogProducts.find((p) => p.id === productId)?.faq);
    const untouched = !faqOverrides[productId] && JSON.stringify(faq) === JSON.stringify(own); // nothing of the store's to keep
    if (untouched || await catalog.saveFaq(productId, faq)) setEditingFaqId(null);
  };

  const requestBulkToggle = (enable: boolean) => {
    setBulkConfirm({ enable, count: selection.length });
  };

  const handleBulkToggle = async (enable: boolean) => {
    for (const productId of selection) {
      if (!await catalog.saveProductActive(productId, enable)) break; // it has said why; do not hammer a server that is not answering
    }
    setBulkSelection(new Set());
    setBulkConfirm(null);
  };

  const sendToStore = async (targetStoreId: string) => {
    setSending(true);
    const ok = await catalog.sendToStore(selection, targetStoreId);
    setSending(false);
    setShowSendModal(false);
    if (ok) setBulkSelection(new Set());
  };

  const handleCsvUpload = async (file: File) => {
    const text = await file.text();
    const known = new Set(catalogProducts.map((p) => p.id));
    const parsed: CsvPriceUpdate[] = [];
    let ignored = 0;
    const rows = parseCsv(text, /^[^\n,]*;/.test(text) ? ";" : ","); // (";" is what an Italian or Portuguese spreadsheet saves)
    const shown = new Map(catalogProducts.map((p) => [p.id, priceOverrides[p.id] ?? p.price]));
    for (const [productId, cell, ...rest] of rows) {
      // `id,12,50` — a decimal comma without quotes is a price cut in two, not €12
      const price = cell && !rest.some(Boolean) ? withCurrency(cell) : cell && rest.some(Boolean) ? "?" : "";
      // the header row, blank cells and ids that are not in the catalogue are skipped — saving a
      // price override for "product_id" would only leave a junk row behind
      if (!productId || !price || !known.has(productId)) { if (productId && productId !== "product_id") ignored++; continue; }
      if (!isValidPrice(price)) { ignored++; continue; }
      if (price === shown.get(productId)) continue; // unchanged: do not freeze the catalogue price as an override
      if (parsed.some((p) => p.productId === productId)) { ignored++; continue; }
      parsed.push({ productId, newPrice: price });
    }
    if (ignored > 0) toast.warning(`${ignored} line${ignored === 1 ? "" : "s"} ignored: unknown or repeated product id, or no valid price.`);
    if (parsed.length === 0) { toast.error(rows.length > 0 && ignored === 0 ? "No price in the file differs from the current ones." : "No valid prices found in the file."); return; }
    setCsvPreview(parsed);
    setShowCsvModal(true);
  };

  const applyPriceUpload = async () => {
    let saved = 0;
    for (const { productId, newPrice } of csvPreview) {
      if (await catalog.savePriceOverride(productId, newPrice)) saved++;
    }
    if (saved < csvPreview.length) toast.error(`${csvPreview.length - saved} of ${csvPreview.length} prices were NOT saved.`);
    else toast.success(`${saved} prices updated from CSV.`);
    setCsvPreview([]);
    setShowCsvModal(false);
  };

  const downloadCsvTemplate = () => {
    // a price such as "€64,00" contains a comma: every cell is quoted (and defused) by toCsv, and
    // parseCsv reads them back — the old template split "€64,00" in two and re-imported "€64"
    const rows = [["product_id", "price"], ...catalogProducts.map((p) => [p.id, priceOverrides[p.id] ?? p.price])];
    downloadTextFile("product-prices.csv", toCsv(rows));
  };


  const handleLogout = async () => {
    await endStaffSession();
    onLogout();
  };

  useManagerKeybindings({
    onRefresh: async () => { if (await catalog.refetch()) toast.info("Catalog refreshed."); },
    onEscape: () => {
      if (bulkSelection.size > 0) setBulkSelection(new Set());
      if (bulkConfirm) setBulkConfirm(null);
      if (showCsvModal) setShowCsvModal(false);
      if (showStoreModal) setShowStoreModal(false);
      if (editingFaqId) setEditingFaqId(null);
    },
  });

  const sortedProducts = [...catalogProducts].sort((a, b) => {
    const aOn = settings[a.id] !== false;
    const bOn = settings[b.id] !== false;
    if (aOn === bOn) return 0;
    return aOn ? -1 : 1;
  });

  const filteredProducts = sortedProducts.filter((p) => {
    const matchSearch = search === "" || p.name.toLowerCase().includes(search.toLowerCase());
    const matchTag = filterTag === null || p.tags.includes(filterTag);
    return matchSearch && matchTag;
  });

  const activeCount = catalogProducts.filter((p) => settings[p.id] !== false && !hiddenEverywhere.has(p.id)).length;

  // A bulk action touches what is ticked AND on screen: a product that a search has hidden is not changed behind the manager's back.
  const selection = filteredProducts.filter((p) => bulkSelection.has(p.id)).map((p) => p.id);

  // Select-all: true if all filtered products are in bulkSelection
  const allFilteredSelected =
    filteredProducts.length > 0 &&
    filteredProducts.every((p) => bulkSelection.has(p.id));

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      const newSet = new Set(bulkSelection);
      filteredProducts.forEach((p) => newSet.add(p.id));
      setBulkSelection(newSet);
    } else {
      const newSet = new Set(bulkSelection);
      filteredProducts.forEach((p) => newSet.delete(p.id));
      setBulkSelection(newSet);
    }
  };

  return (
    <div className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">

        <ManagerHeader
          currentStore={currentStore}
          storeId={storeId}
          storeLocked={storeLocked}
          loading={loading}
          catalogSize={catalogProducts.length}
          activeCount={activeCount}
          bulkSelectionSize={selection.length}
          showCatalogActions={activeTab === "catalogo"}
          title={{ catalogo: "📦 Catalog", sessioni: "📬 Sessions & Codes", storico: "🕘 History", gestione: "🗂️ Management" }[activeTab]}
          onOpenStoreModal={() => setShowStoreModal(true)}
          onBulkActivate={() => requestBulkToggle(true)}
          onBulkDeactivate={() => requestBulkToggle(false)}
          onOpenSendModal={() => setShowSendModal(true)}
          onClearBulkSelection={() => setBulkSelection(new Set())}
          onRefresh={catalog.refetch}
          onDownloadCsvTemplate={downloadCsvTemplate}
          onCsvUpload={handleCsvUpload}
          onOpenAnalytics={() => navigate("/stats")}
          onOpenConsulente={() => navigate("/consulente")}
          onLogout={handleLogout}
          onBackToQuiz={() => navigate("/") /* the kiosk page ends the staff session itself */}
        />

        {/* Error banner */}
        <AnimatePresence>
          {saveError && (
            <motion.div
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              {saveError}
            </motion.div>
          )}
        </AnimatePresence>

        <BulkConfirmBanner
          intent={bulkConfirm}
          onConfirm={handleBulkToggle}
          onCancel={() => setBulkConfirm(null)}
        />

        <PrimaryTabs
          active={activeTab}
          showManagement={!storeLocked}
          onChange={(tab) => {
            if (activeTab === "gestione" && tab === "catalogo") void catalog.refetch(); // the products may just have been edited there
            setActiveTab(tab);
          }}
        />

        {activeTab === "gestione" && (
          <div className="space-y-4">
            <ManagementSubTabs active={gestioneTab} onChange={setGestioneTab} />
            <ErrorBoundary
              resetKeys={[gestioneTab]}
              fallback={(reset) => <TabErrorFallback section="management" onRetry={reset} />}
            >
              {gestioneTab === "catalogo" && <ProductCatalogTab />}
              {gestioneTab === "carte"    && <QuizCardsTab />}
              {gestioneTab === "email"    && <EmailTemplateTab />}
              {gestioneTab === "ruoli"    && <RolesTab />}
              {gestioneTab === "guida"    && <GuideEditorTab />}
            </ErrorBoundary>
          </div>
        )}

        {/* Sessions tab */}
        {activeTab === "sessioni" && (
          <ErrorBoundary
            resetKeys={[storeId]}
            fallback={(reset) => <TabErrorFallback section="Sessions" onRetry={reset} />}
          >
            <SessionsTab
              storeId={storeId}
              isGlobal={!storeLocked}
            />
          </ErrorBoundary>
        )}

        {activeTab === "storico" && (
          <ErrorBoundary
            fallback={(reset) => <TabErrorFallback section="Audit Log" onRetry={reset} />}
          >
            <AuditLogTab
              loading={auditLog.loading}
              error={auditLog.error}
              entries={auditLog.entries}
              catalogProducts={catalogProducts}
              onRefresh={auditLog.refetch}
            />
          </ErrorBoundary>
        )}

        {/* Catalogo-only sections below */}
        {activeTab === "catalogo" && (<>

        {/* Info banner */}
        <motion.div
          className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs text-muted-foreground leading-relaxed"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}
        >
          💡 Products marked <strong className="text-foreground">Paused</strong> are excluded from
          quiz matches — useful for out-of-stock items or ended partnerships. Changes apply
          immediately: the next quiz session will use the updated list.
        </motion.div>

        {!loading && !catalog.loadError && catalogProducts.length > 0 && activeCount === 0 && (
          <div role="alert" className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-300">
            <strong>No product is active in this store.</strong> The kiosk cannot recommend nothing: until you reactivate at least one,
            it recommends among the paused ones.
          </div>
        )}

        {/* Search + tag filter */}
        {!loading && (
          <div className="space-y-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <input
                type="text" placeholder="Search products…" value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-border bg-card pl-9 pr-9 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              />
              {search && (
                <button onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => setFilterTag(null)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  filterTag === null ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}>
                All
              </button>
              {allTags.map((tag) => (
                <button key={tag} onClick={() => setFilterTag(filterTag === tag ? null : tag)}
                  className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors ${
                    filterTag === tag ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  }`}>
                  {tag}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Product list */}
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-border bg-card p-4 animate-pulse">
                <div className="flex items-start gap-3">
                  <div className="h-4 w-4 rounded bg-muted/50 mt-1.5 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-12 rounded bg-muted/50" />
                    <div className="h-5 w-48 rounded bg-muted/50" />
                    <div className="h-3 w-24 rounded bg-muted/40" />
                  </div>
                  <div className="h-8 w-20 rounded-xl bg-muted/50 shrink-0" />
                </div>
              </div>
            ))}
          </div>
        ) : catalog.loadError ? (
          <div className="py-12 text-center text-sm text-destructive">
            This store's catalog could not be loaded. Press Refresh to try again.
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground text-sm">
            {catalogProducts.length === 0 ? "The catalog is empty. Products are added in Management → Catalog." : <>No products found for "{search || filterTag}".</>}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Select-all header */}
            <div className="flex items-center gap-2 px-1">
              <input
                type="checkbox"
                id="select-all-checkbox"
                checked={allFilteredSelected}
                onChange={(e) => handleSelectAll(e.target.checked)}
                className="h-4 w-4 cursor-pointer"
              />
              <label htmlFor="select-all-checkbox" className="cursor-pointer text-xs text-muted-foreground select-none">
                Select all ({filteredProducts.length})
              </label>
            </div>

            {filteredProducts.map((product, i) => {
              const faqData = faqOverrides[product.id];
              const ownFaqHasContent = (product.faq ?? []).some((f) => f.q?.trim() && f.a?.trim());
              const faqComplete = !!(faqData?.q1 && faqData?.a1) || ownFaqHasContent;
              const ownImage = product.image && product.image !== "/products/placeholder.png"
                ? product.image : "";
              const ownVideo = product.videoUrl && product.videoUrl !== "#" ? product.videoUrl : "";
              return (
                <ProductRow
                  key={product.id}
                  product={product}
                  index={i}
                  isActive={settings[product.id] !== false}
                  hiddenEverywhere={hiddenEverywhere.has(product.id)}
                  isSaving={savingId === product.id}
                  isCustom={customProductIds.has(product.id)}
                  updatedAt={updatedAtMap[product.id]}
                  bulkSelected={bulkSelection.has(product.id)}
                  onBulkSelectToggle={(selected) => {
                    const next = new Set(bulkSelection);
                    if (selected) next.add(product.id);
                    else next.delete(product.id);
                    setBulkSelection(next);
                  }}
                  onToggle={() => toggleProduct(product.id)}
                  priceOverride={priceOverrides[product.id]}
                  price={{
                    active: editingPriceId === product.id,
                    draft: draftPrice,
                    error: priceError,
                    onStart: (current) => {
                      setEditingPriceId(product.id);
                      setDraftPrice(current);
                      setPriceError(null);
                    },
                    onChange: (value) => { setDraftPrice(value); setPriceError(null); },
                    onSubmit: (value) => savePriceOverride(product.id, value),
                    onCancel: () => { setEditingPriceId(null); setPriceError(null); },
                  }}
                  discount={(discountOverrides[product.id] ?? 5) as DiscountOption}
                  onDiscountChange={(value) => catalog.saveDiscount(product.id, value)}
                  image={{
                    hasOverride: !!imageOverrides[product.id],
                    shown: imageOverrides[product.id] || ownImage,
                    uploading: uploadingImageId === product.id,
                    anyUploading: uploadingImageId !== null,
                    canUpload: !storeLocked,
                    onUpload: (file) => catalog.uploadProductImage(product.id, file),
                    onRemove: () => catalog.removeProductImage(product.id),
                  }}
                  video={{
                    active: editingVideoId === product.id,
                    draft: draftVideo,
                    error: videoError,
                    hasVideo: !!videoOverrides[product.id] || !!ownVideo,
                    onStart: () => {
                      setEditingVideoId(product.id);
                      setDraftVideo(videoOverrides[product.id] ?? ownVideo);
                      setVideoError(null);
                    },
                    onChange: (value) => { setDraftVideo(value); setVideoError(null); },
                    onSubmit: (value) => saveVideoUrl(product.id, value),
                    onCancel: () => { setEditingVideoId(null); setVideoError(null); },
                  }}
                  faq={{
                    complete: faqComplete,
                    partial: !faqComplete && !!(faqData?.q1),
                    onOpen: () => setEditingFaqId(product.id),
                  }}
                />
              );
            })}
          </div>
        )}

        <p className="pb-4 text-center text-xs text-muted-foreground">
          Suaipe · Catalog Management
        </p>

        </>)} {/* end catalogo tab */}
      </div>

      {/* FAQ Modal */}
      <AnimatePresence>
        {editingFaqId && (() => {
          const prod = catalogProducts.find((p) => p.id === editingFaqId);
          if (!prod) return null;
          return (
            <FaqModal
              key={editingFaqId}
              productName={prod.name}
              initial={faqOverrides[editingFaqId] ?? faqOfProduct(prod.faq)}
              onSave={(data) => saveFaq(editingFaqId, data)}
              onClose={() => setEditingFaqId(null)}
            />
          );
        })()}
      </AnimatePresence>

      {/* Store selector modal */}
      <AnimatePresence>
        {showStoreModal && (
          <StoreSelectorModal
            currentId={storeId}
            onSelect={(id) => {
              try { localStorage.setItem(VIEWED_STORE_KEY, id); } catch { /* storage blocked: chosen for this visit only */ }
              setStoreIdState(id);
              undo.disarm(); // these belong to the store that was on screen
              setBulkSelection(new Set());
              setBulkConfirm(null);
              setShowStoreModal(false);
            }}
            onClose={() => setShowStoreModal(false)}
          />
        )}
      </AnimatePresence>

      <SendToStoreModal
        open={showSendModal}
        sourceStoreId={storeId}
        selectionCount={selection.length}
        sending={sending}
        onSend={sendToStore}
        onClose={() => setShowSendModal(false)}
      />

      <CsvPreviewModal
        open={showCsvModal}
        preview={csvPreview}
        catalogProducts={catalogProducts.map((p) => ({ ...p, price: priceOverrides[p.id] ?? p.price }))}
        onApply={applyPriceUpload}
        onClose={() => setShowCsvModal(false)}
      />

      <UndoSnackbar
        visible={!!undo.entry}
        countdown={undo.countdown}
        onUndo={undo.trigger}
      />
    </div>
  );
};
