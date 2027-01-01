import { useState, useEffect, useRef, useCallback } from "react";
import { AnimatePresence, motion, type TargetAndTransition, type Transition } from "framer-motion";
import WelcomeScreen from "@/components/WelcomeScreen";
import type { UserInfo } from "@/hooks/useWelcomeForm";
import QuizScreen from "@/components/QuizScreen";
import MatchResult from "@/components/MatchResult";
import SuccessScreen from "@/components/SuccessScreen";
import AttractScreen from "@/components/AttractScreen";
import { KioskLockScreen } from "@/components/KioskLockScreen";
import Attract from "@/components/kiosk/Attract";
import Welcome from "@/components/kiosk/Welcome";
import Quiz from "@/components/kiosk/Quiz";
import Result from "@/components/kiosk/Result";
import Success from "@/components/kiosk/Success";
import { Loading, Lock, Offline, StillThere } from "@/components/kiosk/Overlays";
import "@/components/kiosk/kiosk.css";
import { Frame, NowShowing } from "@/components/kiosk/Frame";
import { getMatchedProduct, STATIC_TAG_MAP, type Product } from "@/data/products";
import { supabase } from "@/integrations/supabase/client";
import { useInactivityReset } from "@/hooks/useInactivityReset";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useAppUpdate } from "@/hooks/useAppUpdate";
import { useWakeLock } from "@/hooks/useWakeLock";
import { useBgMusic } from "@/hooks/useBgMusic";
import { useKioskMode } from "@/hooks/useKioskMode";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useLockBodyScroll } from "@/hooks/useLockBodyScroll";
import { useLang } from "@/i18n/LanguageContext";
import { DEFAULT_STORE_ID, getStoredStoreId } from "@/data/stores";
import {
  NETWORK_TIMEOUT_MS,
  RESULT_INACTIVITY_TIMEOUT_MS,
  STARTUP_REFRESH_INTERVAL_MS,
  STARTUP_REFRESH_MIN_GAP_MS,
} from "@/config/timings";
import { SITE_URL } from "@/config/siteUrl";
import type { QuizCard } from "@/data/quiz-cards";
import { buildTagMap, MAX_ACTIVE_QUIZ_CARDS } from "@/data/quiz-cards";
import { readCache, writeCache } from "@/lib/startupCache";
import { claimIdentityFor, type ClaimIdentity } from "@/lib/claimIdentity";
import { endStaffSession } from "@/lib/staffSession";
import { enqueueClaim } from "@/lib/claimOutbox";
import { trackFunnel } from "@/lib/funnel";
import { NewLookContext, adoptLookFromUrl, usesNewLook } from "@/lib/kioskLook";
import type { Shown } from "@/lib/productPhoto";
import { emailItems, isRealLink, matchReasons, offeredDiscount } from "@/lib/offer";
import { submitClaim } from "@/lib/submitClaim";
import { deliverWaitingClaims, useClaimOutbox } from "@/hooks/useClaimOutbox";
import { toAbsoluteAssetUrl } from "@/lib/validators";
import { withTimeout } from "@/lib/withTimeout";

type Screen = "splash" | "welcome" | "loading_quiz" | "quiz" | "result" | "success";

// ── Per-screen directional transitions ────────────────────────────────────────────────
const screenAnim: Record<Screen, { initial: TargetAndTransition; animate: TargetAndTransition; exit: TargetAndTransition; transition: Transition }> = {
  loading_quiz: {
    initial:    { opacity: 0 },
    animate:    { opacity: 1 },
    exit:       { opacity: 0, y: -16 },
    transition: { duration: 0.3, ease: "easeOut" },
  },
  splash: {
    initial:    { opacity: 0 },
    animate:    { opacity: 1 },
    exit:       { opacity: 0, scale: 1.04 },
    transition: { duration: 0.4, ease: "easeOut" },
  },
  welcome: {
    initial:    { opacity: 0, y: 24 },
    animate:    { opacity: 1, y: 0  },
    exit:       { opacity: 0, y: -16, scale: 0.98 },
    transition: { duration: 0.4, ease: "easeOut" },
  },
  quiz: {
    initial:    { opacity: 0, x: 48 },
    animate:    { opacity: 1, x: 0  },
    exit:       { opacity: 0, x: -48 },
    transition: { duration: 0.35, ease: "easeOut" },
  },
  result: {
    initial:    { opacity: 0, scale: 0.94, y: 32 },
    animate:    { opacity: 1, scale: 1,    y: 0   },
    exit:       { opacity: 0, scale: 1.04          },
    transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
  },
  success: {
    initial:    { opacity: 0, y: 52 },
    animate:    { opacity: 1, y: 0  },
    exit:       { opacity: 0, y: -24 },
    transition: { duration: 0.4, ease: "easeOut" },
  },
};

/** the new look only fades: things land, slide and pop inside the screens, where it means something */

// ── Startup data: catalogue, per-store settings, quiz cards ───────────────────────────
type SettingsRow = { product_id: string; active: boolean; price_override: string | null; image_url: string | null; video_url: string | null; discount_percent: number | null; faq_q1?: string | null; faq_a1?: string | null; faq_q2?: string | null; faq_a2?: string | null; faq_q3?: string | null; faq_a3?: string | null };
type CustomRow   = { id: string; name: string; description: string; price: string; rating: number; image_url: string | null; video_url: string | null; tags: string[]; faq: { q: string; a: string }[] };
type GlobalRow   = { product_id: string; hidden: boolean };

interface StartupSnapshot {
  settingsData: SettingsRow[];
  customData: CustomRow[];
  globalData: GlobalRow[];
  cardsData: QuizCard[];
}

/** A cached snapshot comes from device storage: never trust its shape. */
function isStartupSnapshot(x: unknown): x is StartupSnapshot {
  const s = x as Partial<StartupSnapshot> | null;
  return !!s && Array.isArray(s.settingsData) && Array.isArray(s.customData)
    && Array.isArray(s.globalData) && Array.isArray(s.cardsData);
}

/**
 * Reads everything the kiosk needs from Supabase. Resolves to `null` when the catalogue could not
 * be read completely: the caller then keeps what it already has. A half-answered refresh must
 * never replace a good catalogue (or, worse, a good cache) with an empty one — an empty catalogue
 * silently turns into "recommend the bundled demo products".
 */
async function fetchStartupSnapshot(storeId: string, previousCards: QuizCard[]): Promise<StartupSnapshot | null> {
  const [settingsRes, customRes, globalRes, cardsRes] = await withTimeout(Promise.all([
    supabase
      .from("product_settings")
      .select("product_id, active, price_override, image_url, video_url, discount_percent, faq_q1, faq_a1, faq_q2, faq_a2, faq_q3, faq_a3")
      .eq("store_id", storeId),
    supabase
      .from("custom_products")
      .select("id, name, description, price, rating, image_url, video_url, tags, faq")
      .eq("status", "active"),
    supabase
      .from("product_global_status")
      .select("product_id, hidden"),
    supabase
      .from("quiz_cards")
      .select("id, emoji, image_url, tag, sort_order, active, text_it, text_en, text_pt, text_es, text_fr")
      .eq("active", true)
      .order("sort_order", { ascending: true })
      .limit(MAX_ACTIVE_QUIZ_CARDS),
  ]), NETWORK_TIMEOUT_MS, "startup data");

  if (settingsRes.error || customRes.error || globalRes.error) {
    console.error("[suaipe] startup data incomplete — keeping the previous catalogue:",
      settingsRes.error ?? customRes.error ?? globalRes.error);
    return null;
  }
  const cardsOk = !cardsRes.error && !!cardsRes.data && cardsRes.data.length > 0;
  return {
    settingsData: (settingsRes.data ?? []) as SettingsRow[],
    customData:   (customRes.data   ?? []) as CustomRow[],
    globalData:   (globalRes.data   ?? []) as GlobalRow[],
    cardsData:    cardsOk ? (cardsRes.data as QuizCard[]) : previousCards,
  };
}

const Index = () => {
  const { t, lang } = useLang();
  const { isKioskLocked, deactivateKiosk } = useKioskMode();
  const isOnline = useOnlineStatus();
  const [showKioskLock, setShowKioskLock] = useState(isKioskLocked);
  const [screen, setScreen] = useState<Screen>("splash");
  const [newLook, setNewLook] = useState(() => { adoptLookFromUrl(); return usesNewLook(getStoredStoreId()); });
  const [user, setUser] = useState<UserInfo>({ nome: "", cognome: "", email: "", consentGivenAt: "" });
  const [matchedProduct, setMatchedProduct] = useState<Product | null>(null);
  const [matchPercent, setMatchPercent] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, boolean>>({});
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState(false);
  /** the lead is safe on this device but not delivered yet: the success screen must not promise an e-mail "on its way" */
  const [claimQueued, setClaimQueued] = useState(false);
  const [inactivitySecondsLeft, setInactivitySecondsLeft] = useState<number | null>(null);
  const [funnelKey, setFunnelKey] = useState(() => crypto.randomUUID());
  const [activeProductIds, setActiveProductIds] = useState<Set<string> | null>(null);
  const [priceOverrides, setPriceOverrides] = useState<Record<string, string>>({});
  const [imageOverrides, setImageOverrides] = useState<Record<string, string>>({});
  const [videoOverrides, setVideoOverrides] = useState<Record<string, string>>({});
  const [discountOverrides, setDiscountOverrides] = useState<Record<string, number>>({});
  /** products whose store settings carry at least one complete question + answer (the e-mail uses those first) */
  const [storeFaq, setStoreFaq] = useState<Set<string>>(new Set());
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [settingsLoadFailed, setSettingsLoadFailed] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [quizCards, setQuizCards] = useState<QuizCard[] | null>(null);
  const [tagMap, setTagMap] = useState<Record<number, string> | undefined>(undefined);

  // What screen the customer is on, readable from timers and event handlers without re-subscribing.
  const screenRef = useRef<Screen>(screen);
  screenRef.current = screen;
  /** the catalogue in use right now (cache or network) */
  const snapshotRef = useRef<StartupSnapshot | null>(null);
  /** fresher data that arrived while a customer was mid-visit; applied at the next restart */
  const pendingSnapshotRef = useRef<StartupSnapshot | null>(null);
  const lastLoadAtRef = useRef(0);
  const loadingRef = useRef(false);
  /** one identity per visit AND address: lets the database refuse a claim that is retried after a lost
   *  answer — and never mistakes a claim for a corrected address for that retry (see claimIdentity.ts) */
  const claimRef = useRef<ClaimIdentity | null>(null);

  const applySnapshot = useCallback((snap: StartupSnapshot) => {
    snapshotRef.current = snap;
    pendingSnapshotRef.current = null;

    const hiddenIds = new Set(
      snap.globalData.filter((r) => r.hidden).map((r) => r.product_id),
    );
    const customProductList: Product[] = snap.customData.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      price: r.price,
      rating: r.rating,
      image: r.image_url ?? "/products/placeholder.png",
      videoUrl: r.video_url ?? "#",
      tags: r.tags ?? [],
      faq: r.faq ?? [],
    }));
    // The whole catalog now lives in custom_products — no hardcoded base
    // products are spread in any more.
    const merged = customProductList.filter((p) => !hiddenIds.has(p.id));
    setAllProducts(merged);

    const data = snap.settingsData;
    if (data && data.length > 0) {
      const active = new Set(
        data.filter((r) => r.active !== false).map((r) => r.product_id),
      );
      // Custom products default to active, but respect an explicit per-store
      // deactivation: only auto-add ones without a product_settings row.
      const settingsIds = new Set(data.map((r) => r.product_id));
      customProductList.forEach((p) => {
        if (!hiddenIds.has(p.id) && !settingsIds.has(p.id)) active.add(p.id);
      });
      const prices: Record<string, string>  = {};
      const images: Record<string, string>  = {};
      const videos: Record<string, string>  = {};
      const discounts: Record<string, number> = {};
      data.forEach((r) => {
        if (r.price_override)  prices[r.product_id]    = r.price_override;
        if (r.image_url)       images[r.product_id]    = r.image_url;
        if (r.video_url)       videos[r.product_id]    = r.video_url;
        // 0 is a real choice ("no discount"), only an unset one falls back to the default
        if (r.discount_percent != null) discounts[r.product_id] = r.discount_percent;
      });
      setActiveProductIds(active);
      setPriceOverrides(prices);
      setVideoOverrides(videos);
      setImageOverrides(images);
      setDiscountOverrides(discounts);
      setStoreFaq(new Set(data
        .filter((r) => (r.faq_q1?.trim() && r.faq_a1?.trim()) || (r.faq_q2?.trim() && r.faq_a2?.trim()) || (r.faq_q3?.trim() && r.faq_a3?.trim()))
        .map((r) => r.product_id)));
    } else {
      setActiveProductIds(new Set(merged.map((p) => p.id)));
      setPriceOverrides({});
      setVideoOverrides({});
      setImageOverrides({});
      setDiscountOverrides({});
      setStoreFaq(new Set());
    }
    if (snap.cardsData.length > 0) {
      // Defensive cap — never expose more than the fixed 8 swipes, even if a
      // stale cache or a direct DB edit left more than 8 cards active.
      const capped = snap.cardsData.slice(0, MAX_ACTIVE_QUIZ_CARDS);
      setQuizCards(capped);
      setTagMap(buildTagMap(capped));
    }
    // Cache hit + live refresh both mark loaded — idempotent via React state batching.
    setSettingsLoaded(true);
  }, []);

  // Reads the live data. Called at start-up, then whenever the kiosk is idle on the attract
  // screen (every few minutes), wakes up, reconnects or restarts — a manager's edits (prices,
  // products, quiz cards) would otherwise only reach an iPad that never reloads after a reload.
  const refreshStartupData = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    const storeId = getStoredStoreId() ?? DEFAULT_STORE_ID;
    try {
      const snap = await fetchStartupSnapshot(storeId, snapshotRef.current?.cardsData ?? []);
      if (!snap) {
        if (!snapshotRef.current) setSettingsLoadFailed(true);
        return;
      }
      writeCache(`startup_${storeId}`, snap);
      if (storeId !== (getStoredStoreId() ?? DEFAULT_STORE_ID)) return; // staff moved the iPad meanwhile: read again (below)
      setSettingsLoadFailed(false);
      // Never swap the catalogue or the quiz cards under a customer who is mid-visit.
      const midVisit = !["splash", "welcome"].includes(screenRef.current);
      if (midVisit && snapshotRef.current) pendingSnapshotRef.current = snap;
      else applySnapshot(snap);
    } catch (err) {
      // Network rejection or timeout (vs. a Supabase error object handled above) would
      // otherwise leave settingsLoaded=false until the 10 s fallback timeout fires.
      console.error("[suaipe] startup data refresh failed:", err);
      if (!snapshotRef.current) setSettingsLoadFailed(true);
    } finally {
      lastLoadAtRef.current = Date.now();
      loadingRef.current = false;
      if (storeId !== (getStoredStoreId() ?? DEFAULT_STORE_ID)) void refreshStartupData();
      else setSettingsLoaded(true); // whatever happened, the kiosk must not wait on the loading screen any longer
    }
  }, [applySnapshot]);

  useEffect(() => {
    // Stale-while-revalidate: serve cache instantly, then refresh in background.
    const cached = readCache<StartupSnapshot>(`startup_${getStoredStoreId() ?? DEFAULT_STORE_ID}`);
    if (isStartupSnapshot(cached)) applySnapshot(cached);
    void refreshStartupData();

    const dueForRefresh = (minGapMs: number) => Date.now() - lastLoadAtRef.current >= minGapMs;
    // half a minute of slack: the gap counts from the END of a load, and a slow one must not cost the next turn
    const idleTimer = setInterval(() => {
      if (screenRef.current === "splash" && dueForRefresh(STARTUP_REFRESH_INTERVAL_MS - 30_000)) void refreshStartupData();
    }, STARTUP_REFRESH_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible" && screenRef.current === "splash" && dueForRefresh(STARTUP_REFRESH_MIN_GAP_MS)) {
        void refreshStartupData();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(idleTimer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [applySnapshot, refreshStartupData]);

  // Back online after an outage: pick up whatever changed meanwhile.
  const wasOnlineRef = useRef(isOnline);
  useEffect(() => {
    const backOnline = isOnline && !wasOnlineRef.current;
    wasOnlineRef.current = isOnline;
    if (backOnline && ["splash", "welcome"].includes(screenRef.current)
      && Date.now() - lastLoadAtRef.current >= STARTUP_REFRESH_MIN_GAP_MS) {
      void refreshStartupData();
    }
  }, [isOnline, refreshStartupData]);

  // Fallback: if startup data doesn't arrive within 10 s, force progress so the
  // kiosk never gets permanently stuck on the loading screen.
  useEffect(() => {
    if (settingsLoaded) return;
    const timer = setTimeout(() => {
      setSettingsLoadFailed(true);
      setSettingsLoaded(true);
    }, 10_000);
    return () => clearTimeout(timer);
  }, [settingsLoaded]);

  // Transition out of loading screen once settings are ready
  useEffect(() => {
    if (settingsLoaded && screen === "loading_quiz") setScreen("quiz");
  }, [settingsLoaded, screen]);

  const handleSplashComplete = () => {
    setScreen("welcome");
  };

  const handleStart = (userInfo: UserInfo) => {
    setUser(userInfo);
    void trackFunnel(funnelKey, "quiz_started", getStoredStoreId());
    // If product settings haven't loaded yet, show a brief loading screen
    // so the quiz always starts with the correct active-product set.
    setScreen(settingsLoaded ? "quiz" : "loading_quiz");
  };

  const handleQuizComplete = (answers: Record<number, boolean>) => {
    const { product: baseProduct, matchPercent: pct } = getMatchedProduct(answers, activeProductIds ?? undefined, allProducts, tagMap);
    // Apply store-specific overrides (price + image) set by manager
    const priceOverride = baseProduct && priceOverrides[baseProduct.id];
    const imageOverride = baseProduct && imageOverrides[baseProduct.id];
    const product = baseProduct ? {
      ...baseProduct,
      ...(priceOverride ? { price: priceOverride } : {}),
      ...(imageOverride ? { image: imageOverride } : {}),
    } : baseProduct;
    setMatchedProduct(product);
    setMatchPercent(pct);
    setQuizAnswers(answers);
    void trackFunnel(funnelKey, "result_shown", getStoredStoreId());
    setScreen("result");
  };

  /** the video the e-mail will show: the store's own, else the product's; the bundled "#" means none */
  const videoFor = (p: Product): string | null => {
    const url = videoOverrides[p.id] ?? p.videoUrl;
    return isRealLink(url) ? url : null;
  };

  // What this product's e-mail really carries — the result and success screens promise exactly that.
  const discount = matchedProduct ? offeredDiscount(discountOverrides[matchedProduct.id]) : 0;
  const items = matchedProduct
    ? emailItems({
        discount,
        video: videoFor(matchedProduct),
        hasFaq: storeFaq.has(matchedProduct.id) || matchedProduct.faq.some((f) => f.q?.trim() && f.a?.trim()),
      })
    : [];
  const itemsText = items.map((item) => t.result.items[item]).join(", ");
  const reasons = matchedProduct ? matchReasons(matchedProduct.tags, quizAnswers, tagMap ?? STATIC_TAG_MAP) : [];
  const quizTopics = quizCards?.length ? quizCards.map((card) => card.tag) : Object.values(STATIC_TAG_MAP);
  const storeHasDiscount = (activeProductIds ? [...activeProductIds] : []).some((id) => offeredDiscount(discountOverrides[id]) > 0);

  // Email is collected on the welcome screen — user.email is already set when
  // handleClaim fires. We just persist the session and advance to success.
  const handleClaim = async () => {
    if (!matchedProduct || claiming) return;

    // Hard guard: a session without a configured store must NOT be silently
    // assigned to a default — that would attribute it to the wrong location
    // and corrupt per-store analytics. Surface the error so staff fixes it.
    const storeId = getStoredStoreId();
    if (!storeId) {
      console.error("[suaipe] No store_id configured — claim aborted.");
      setClaimError(true);
      return;
    }

    setClaimError(false);
    setClaiming(true);

    // One id per visit and address. If an attempt gets through but its answer is lost on the way back,
    // the retry below carries the SAME id and the database refuses the duplicate (23505) instead of
    // storing — and e-mailing — the lead twice. A corrected address gets a NEW id: it is another claim.
    claimRef.current = claimIdentityFor(claimRef.current, user.email);

    const payload = {
      id: claimRef.current.id,
      email: user.email,
      answers: quizAnswers,
      matched_product_id: matchedProduct.id,
      match_percent: matchPercent,
      email_sent: false,
      nome: user.nome,
      cognome: user.cognome,
      store_id: storeId,
      // Product snapshot — used by the Edge Function to build the email.
      // Video falls back to the product's own video_url when no per-store
      // override exists (custom products carry their own link).
      product_name:  matchedProduct.name,
      product_price: matchedProduct.price,
      // Resolve to an absolute URL so the match email can render it. Bundled
      // fallback assets are root-relative ("/products/x.png") and would never
      // load in an email client; custom products carry absolute Storage URLs.
      product_image: toAbsoluteAssetUrl(matchedProduct.image, SITE_URL),
      product_video: videoFor(matchedProduct),
      discount_percent: offeredDiscount(discountOverrides[matchedProduct.id]),
      language: lang,
      // GDPR Art. 7(1) — demonstrable record of consent at the moment
      // the customer ticked the privacy checkbox on the welcome screen.
      consent_given_at: user.consentGivenAt,
    };

    const outcome = await submitClaim(payload);
    // Nobody answered: keep the lead on this device and deliver it when the network is back, instead of asking a
    // customer who is about to leave to try again. A refusal, or a device that cannot store it, is told as it is.
    const queued = outcome === "unreachable" && enqueueClaim(payload, funnelKey);
    if (outcome !== "stored" && !queued) {
      setClaiming(false);
      setClaimError(true);
      return;
    }

    // Google Sheets relay is handled server-side in the on-session-created Edge Function.
    if (queued) deliverWaitingClaims(); // `claimed` is recorded when the lead arrives, not before
    else void trackFunnel(funnelKey, "claimed", storeId);
    setClaimQueued(queued);
    setClaimError(false);
    setClaiming(false);
    setScreen("success");
  };

  const handleRestart = () => {
    // Wipe the previous visitor's cooldown marker so the next person on
    // this shared kiosk starts completely fresh (no false cooldown carry-over).
    try {
      if (user.email) sessionStorage.removeItem(`wb_cooldown_${user.email.trim().toLowerCase()}`);
    } catch { /* storage unavailable */ }
    setUser({ nome: "", cognome: "", email: "", consentGivenAt: "" });
    setMatchedProduct(null);
    setMatchPercent(0);
    setQuizAnswers({});
    setInactivitySecondsLeft(null);
    setClaimError(false);
    setClaimQueued(false);
    claimRef.current = null;
    setFunnelKey(crypto.randomUUID());
    // The next customer gets the freshest catalogue: data that arrived mid-visit goes live now,
    // otherwise re-read it (unless it was read a moment ago).
    if (pendingSnapshotRef.current) applySnapshot(pendingSnapshotRef.current);
    else if (Date.now() - lastLoadAtRef.current >= STARTUP_REFRESH_MIN_GAP_MS) void refreshStartupData();
    setScreen("splash");
  };

  // The kiosk never runs with a staff session in this browser — one left behind by a Back button or a login step
  // would be inherited by the next customer (see endStaffSession).
  useEffect(() => { void endStaffSession(); }, []);

  useClaimOutbox(isOnline);
  const stillThereRef = useRef<HTMLDivElement>(null);
  useFocusTrap(stillThereRef, undefined, inactivitySecondsLeft !== null && !newLook);
  useAppUpdate(screen === "splash" && !showKioskLock);
  useWakeLock();
  // Lock the document to a fixed, no-scroll viewport while the kiosk route
  // is mounted — admin routes (/manager, /stats, /consulente) keep their
  // normal document scroll because they don't call this hook.
  useLockBodyScroll();
  useBgMusic(screen === "splash",                                          "attract");
  useBgMusic(screen === "welcome",                                         "welcome");
  useBgMusic(screen === "quiz" || screen === "result",                     "quiz");
  // Every screen but the attract loop watches for walk-aways — the welcome form included: a customer's name
  // and address typed into it must not stay on an unattended iPad for the next person to read. Reading the
  // privacy notice or typing slowly is allowed the longer (result-screen) window.
  const { dismiss } = useInactivityReset({
    enabled: screen !== "splash",
    timeout: screen === "result" || screen === "welcome" ? RESULT_INACTIVITY_TIMEOUT_MS : undefined,
    onWarn:    (seconds) => setInactivitySecondsLeft(seconds),
    onReset:   handleRestart,
    onDismiss: () => setInactivitySecondsLeft(null),
  });

  const handleDismiss = () => {
    setInactivitySecondsLeft(null);
    dismiss();
  };

  // Staff closed their panel. A device moved to another store must not go on with the previous store's prices, and the
  // new store may wear the other look.
  /** new look: the product of the attract loop the visitor tapped on */
  const heroRef = useRef<Shown | undefined>(undefined);
  const dataStoreRef = useRef(getStoredStoreId() ?? DEFAULT_STORE_ID);
  const handleStaffDone = () => {
    const storeId = getStoredStoreId();
    setNewLook(usesNewLook(storeId));
    if ((storeId ?? DEFAULT_STORE_ID) === dataStoreRef.current) return;
    dataStoreRef.current = storeId ?? DEFAULT_STORE_ID;
    // Until the new store answers (or if it does not): what this iPad kept of it, else the catalogue's own prices — never the other store's.
    const cached = readCache<StartupSnapshot>(`startup_${dataStoreRef.current}`);
    if (isStartupSnapshot(cached)) applySnapshot(cached);
    else if (snapshotRef.current) applySnapshot({ ...snapshotRef.current, settingsData: [] });
    setSettingsLoaded(false); // a quick START waits for the answer
    void refreshStartupData();
  };

  if (newLook) {
    const storeProducts = allProducts
      .filter((p) => !activeProductIds || activeProductIds.has(p.id))
      .map((p) => ({ name: p.name, tags: p.tags, image: imageOverrides[p.id] ?? p.image }));
    return (
      <NewLookContext.Provider value={true}>
        <div className="kiosk">
          {!isOnline && <Offline />}
          <div className="k-body">
            <NowShowing.Provider value={screen}>
            <AnimatePresence mode="wait">
              <Frame key={screen}>
                {screen === "splash" && <Attract onComplete={handleSplashComplete} hasDiscount={storeHasDiscount} products={storeProducts} onShow={(p) => { heroRef.current = p; }} />}
                {screen === "welcome" && (
                  <Welcome onStart={handleStart} settingsLoadFailed={settingsLoadFailed} hasDiscount={storeHasDiscount} onStaffDone={handleStaffDone}
                    product={heroRef.current ?? storeProducts[0]} topics={quizTopics} />
                )}
                {screen === "loading_quiz" && <Loading />}
                {screen === "quiz" && <Quiz onComplete={handleQuizComplete} cards={quizCards ?? undefined} />}
                {screen === "result" && matchedProduct && (
                  <Result product={matchedProduct} discount={discount} itemsText={itemsText} reasons={reasons} userName={user.nome} userEmail={user.email}
                    onClaim={handleClaim} onChangeEmail={(email) => setUser((u) => ({ ...u, email }))} claiming={claiming} claimError={claimError} />
                )}
                {screen === "success" && matchedProduct && (
                  <Success email={user.email} userName={user.nome} product={matchedProduct} items={items} reasons={reasons} queued={claimQueued} discount={discount} onRestart={handleRestart} />
                )}
              </Frame>
            </AnimatePresence>
            </NowShowing.Provider>
          </div>
          {showKioskLock && <Lock onStartQuiz={() => setShowKioskLock(false)} onDeactivate={() => { deactivateKiosk(); setShowKioskLock(false); }} />}
          {inactivitySecondsLeft !== null && <StillThere seconds={inactivitySecondsLeft} onStay={handleDismiss} onRestart={handleRestart} />}
        </div>
      </NewLookContext.Provider>
    );
  }

  const anim = screenAnim[screen];

  return (
    <div className={`relative h-dvh overflow-hidden bg-background ${isOnline ? "" : "[--notice:44px] phone:[--notice:68px]"}`}>
      {/* Offline banner — shown whenever the device loses network */}
      <AnimatePresence>
        {!isOnline && (
          <motion.div
            key="offline-banner"
            initial={{ opacity: 0, y: -32 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -32 }}
            className="fixed inset-x-0 top-0 z-[60] bg-[#001e60] px-4 py-2.5 text-center text-base font-semibold text-white shadow-lg"
          >
            {t.welcome.offlineBanner}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showKioskLock && (
          <KioskLockScreen
            key="kiosk-lock"
            onStartQuiz={() => setShowKioskLock(false)}
            onDeactivate={() => { deactivateKiosk(); setShowKioskLock(false); }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {inactivitySecondsLeft !== null && (
          <motion.div
            key="inactivity-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
            onClick={handleDismiss}
            // the inactivity timer listens on `window`: it would close this at the first touch, before a slow finger's click
            onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()}
          >
            <div
              ref={stillThereRef}
              role="dialog"
              aria-modal="true"
              aria-label={t.inactivity.title}
              className="mx-6 w-full max-w-sm rounded-2xl border border-border bg-card p-8 text-center shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="mb-2 text-xl font-bold text-foreground">{t.inactivity.title}</h2>
              <p className="mb-6 text-base text-muted-foreground">{t.inactivity.countdown}</p>
              <div className="mb-6 flex items-baseline justify-center">
                <span className="text-6xl font-bold tabular-nums text-foreground">{inactivitySecondsLeft}</span>
                <span className="ml-2 text-2xl text-muted-foreground">s</span>
              </div>
              <button
                onClick={handleDismiss}
                className="kiosk-cta mb-3 w-full rounded-xl px-6 py-3 font-semibold text-white active:opacity-90"
              >
                {t.inactivity.dismiss}
              </button>
              <button
                onClick={handleRestart}
                className="w-full rounded-xl border border-border bg-muted px-6 py-3 font-semibold text-muted-foreground active:bg-muted/70"
              >
                {t.inactivity.restart}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        <motion.div
          key={screen}
          initial={anim.initial}
          animate={anim.animate}
          exit={anim.exit}
          transition={anim.transition}
        >
          {screen === "splash" && <AttractScreen onComplete={handleSplashComplete} hasDiscount={storeHasDiscount} />}
          {screen === "welcome" && <WelcomeScreen onStart={handleStart} settingsLoadFailed={settingsLoadFailed} onStaffDone={handleStaffDone} />}
          {screen === "loading_quiz" && (
            <div className="fixed inset-0 flex flex-col items-center justify-center bg-background p-8 text-center">
              <div className="max-w-md w-full space-y-8">
                <p className="text-2xl font-bold text-foreground">{t.quiz.loading}</p>
                <div className="flex justify-center gap-2">
                  {[0, 1, 2].map((i) => (
                    <motion.div
                      key={i}
                      className="h-2 w-2 rounded-full bg-primary"
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ duration: 1, delay: i * 0.22, repeat: Infinity }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
          {screen === "quiz" && <QuizScreen onComplete={handleQuizComplete} cards={quizCards ?? undefined} />}
          {screen === "result" && matchedProduct && (
            <MatchResult
              product={matchedProduct}
              discount={discount}
              itemsText={itemsText}
              reasons={reasons}
              userName={user.nome}
              userEmail={user.email}
              onClaim={handleClaim}
              onChangeEmail={(email) => setUser((u) => ({ ...u, email }))}
              claiming={claiming}
              claimError={claimError}
            />
          )}
          {screen === "success" && matchedProduct && (
            <SuccessScreen
              email={user.email}
              userName={user.nome}
              productName={matchedProduct.name}
              itemsText={itemsText}
              hasDiscount={discount > 0}
              queued={claimQueued}
              onRestart={handleRestart}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

export default Index;
