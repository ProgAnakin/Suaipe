import { Seg } from "@/components/staff/parts";
import type { GuideLang } from "./types";

const LANGS = [{ value: "it", word: "IT", label: "Italian" }, { value: "en", word: "EN", label: "English" }] as const;

export const LangSeg = ({ lang, onLang }: { lang: GuideLang; onLang: (lang: GuideLang) => void }) => <Seg label="Language of the guide" value={lang} onChange={onLang} options={LANGS} />;
