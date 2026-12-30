import { Warn } from "@/components/staff/parts";

/** One place of the page crashed: only that place is replaced, the bar and the other places keep working. */
export const TabErrorFallback = ({ onRetry }: { onRetry: () => void }) => (
  <Warn title="This page hit an error" action={<button type="button" className="s-btn is-quiet" onClick={onRetry}>Try again</button>}>The other places keep working.</Warn>
);
