import { useState } from "react";
import { ChevronLeft, Play } from "lucide-react";
import { Sheet } from "@/components/staff/Layer";
import { Pic } from "@/components/staff/parts";
import { splitProductName } from "@/lib/productText";
import { isHttpUrl, youtubeId } from "@/lib/validators";
import type { GuideLang, ProductGuide } from "./types";
import { localisedGuide } from "./types";
import { LangSeg } from "./LangSeg";

interface ProductGuideDetailProps {
  guide: ProductGuide;
  lang: GuideLang;
  onLang: (lang: GuideLang) => void;
  image: string;
  /** What the customer reads on the kiosk: the text of the catalogue, live. */
  customerDescription: string;
  onBack: () => void;
}

/** Read in seconds, before or during a sale: first what to say, then how, then the rest. */
export const ProductGuideDetail = ({ guide, lang, onLang, image, customerDescription, onBack }: ProductGuideDetailProps) => {
  const [watching, setWatching] = useState(false);
  const { description, insight1, insight2, managerAdvice, italian } = localisedGuide(guide, lang);
  const { title, kind } = splitProductName(guide.product_name);
  const link = guide.video_url.trim(), video = link ? youtubeId(link) : null;
  const sells = [insight1, insight2].filter((t) => t.trim());
  const watch = <><Play aria-hidden fill="currentColor" /> Watch the video</>;
  const empty = sells.length === 0 && !managerAdvice.trim() && !description.trim();

  return (
    <div className="staff s-leaf s-guide">
      <div className="s-pane">
        <button type="button" className="s-back" onClick={onBack}><ChevronLeft aria-hidden /> Guides</button>
        <div className="s-name"><h1 className="s-title">{title}</h1>{kind && <p className="mt-1">{kind}</p>}</div>
        <Pic src={image} className="s-stand" />
        {link && <div className="s-watch">
          {video ? <button type="button" className="s-btn" onClick={() => setWatching(true)}>{watch}</button>
            : isHttpUrl(link) ? <a className="s-btn" href={link} target="_blank" rel="noopener noreferrer">{watch}</a>
            : <p className="s-sub">The link to the video is not valid.</p>}
        </div>}
      </div>
      <main className="s-paper">
        <div className="s-lang"><LangSeg lang={lang} onLang={onLang} /></div>
        {italian && <p className="s-sub mb-4">Not translated yet: some of it is shown in Italian.</p>}
        {empty && <p className="s-head">Nothing written yet. Ask your manager.</p>}
        {sells.length > 0 && <section lang={lang}><h2 className="s-label">What sells it</h2><ul className="s-say">{sells.map((t) => <li key={t}>{t}</li>)}</ul></section>}
        {managerAdvice.trim() && <section className="s-advice"><h2 className="s-label">Manager's advice</h2><p className="s-strong">{managerAdvice}</p></section>}
        {description.trim() && <section className="s-read"><h2 className="s-label">About the product</h2><p>{description}</p></section>}
        {customerDescription.trim() && <section className="s-read"><h2 className="s-label">What the customer reads on the kiosk</h2><p>{customerDescription}</p></section>}
        <p className="s-cap mt-8">Updated {new Date(guide.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>
      </main>
      {watching && (
        <Sheet title={title} onClose={() => setWatching(false)} short width={860}>
          <iframe src={`https://www.youtube-nocookie.com/embed/${video}`} title="Product video" className="aspect-video w-full rounded-xl border-0"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
        </Sheet>
      )}
    </div>
  );
};
