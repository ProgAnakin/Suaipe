import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { Toaster } from "@/components/ui/sonner";
import Index from "./pages/Index.tsx";
import NotFound from "./pages/NotFound.tsx";
import ResetPassword from "./pages/ResetPassword.tsx"; // not lazy: it must be listening before the recovery link is checked
import { LanguageProvider } from "@/i18n/LanguageContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { StaffLoading } from "@/components/staff/StaffDoor";
import "./staff.css"; // only what lies under .staff: the kiosk keeps its own look

// Admin/analytics/training pages are lazy-loaded — never included in the kiosk
// bundle. They're only accessed by staff via the /stats, /manager and
// /consulente routes.
const Stats         = lazy(() => import("./pages/Stats.tsx"));
const Manager       = lazy(() => import("./pages/Manager.tsx"));
const Consulente    = lazy(() => import("./pages/Consulente.tsx"));
const Privacy       = lazy(() => import("./pages/Privacy.tsx"));

const PrivacyFallback = () => (
  <div className="flex min-h-screen items-center justify-center bg-background">
    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" role="status" aria-label="Loading" />
  </div>
);

const queryClient = new QueryClient();

const App = () => (
  <ErrorBoundary>
  <MotionConfig reducedMotion="user">
  <QueryClientProvider client={queryClient}>
    <LanguageProvider>
      <Toaster />
      <BrowserRouter>
        <Routes>
          {/* ── Quiz kiosk (eager) ───────────────────────────── */}
          <Route path="/" element={<Index />} />

          {/* ── Admin pages (lazy) ──────────────────────────── */}
          <Route path="/stats" element={
            <Suspense fallback={<StaffLoading />}><Stats /></Suspense>
          } />
          <Route path="/manager" element={
            <Suspense fallback={<StaffLoading />}><Manager /></Suspense>
          } />
          <Route path="/consulente" element={
            <Suspense fallback={<StaffLoading />}><Consulente /></Suspense>
          } />
          <Route path="/reset-password" element={
            <Suspense fallback={<StaffLoading />}><ResetPassword /></Suspense>
          } />
          <Route path="/privacy" element={
            <Suspense fallback={<PrivacyFallback />}><Privacy /></Suspense>
          } />

          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </LanguageProvider>
  </QueryClientProvider>
  </MotionConfig>
  </ErrorBoundary>
);

export default App;

