import { seedTables, type Row } from "./mock-backend";

// Fictional sample data for everything the repository shows in public (screenshots, films, social media): example.com
// addresses, invented gadget brands, round numbers. Nothing here comes from production.

export const EN_PRODUCTS: Record<string, { name: string; description: string }> = {
  "aurae-pulse-pro": { name: "Aurae Pulse Pro – True Wireless Earbuds", description: "True wireless earbuds with adaptive active noise cancellation, 11 mm dynamic drivers and a transparency mode. Crisp audio for music and calls, up to 30 hours with the case and fast USB-C charging." },
  "lunaring-halo": { name: "Lunaring Halo – Smart Ring", description: "Titanium smart ring that tracks heart rate, SpO2, skin temperature and sleep stages around the clock. Calculates a daily recovery score, 10 ATM water resistance and up to 6 days of battery." },
  "brevia-gopress": { name: "Brevia GoPress – Portable Espresso Maker", description: "Portable espresso machine with 20 bar of pressure and built-in water heating in under 3 minutes. Works with capsules or ground coffee, with a 7,800 mAh battery for more cups away from home." },
  "vibewave-open": { name: "Vibewave Open – Open-Ear Earbuds", description: "Open-ear earbuds that leave your ears free, with 32 GB of internal memory and IPX8 certification. Stream music and podcasts while staying aware of your surroundings: ideal for running, cycling and swimming." },
  "pulsar-recover-x": { name: "Pulsar Recover X – Massage Gun", description: "Percussive massage gun with a silent brushless motor, 5 intensity levels and 4 interchangeable heads. Eases muscle tension, improves circulation and speeds up post-workout recovery." },
  "voltik-snapcell": { name: "Voltik SnapCell – Magnetic Power Bank", description: "Ultra-slim 5,000 mAh magnetic power bank with instant wireless charging and a 20 W USB-C PD port. Snaps onto your phone and charges while you use it, with an LED charge indicator." },
  "aeris-glow": { name: "Aeris Glow – High-Speed Hair Dryer", description: "High-speed hair dryer with a 110,000 RPM brushless motor and negative ions to reduce frizz. Smart heat control prevents damage; ultralight and quiet, with 3 magnetic attachments." },
  "echobox-riff": { name: "Echobox Riff – Retro Bluetooth Speaker", description: "Portable metal Bluetooth speaker with retro design, built-in FM radio and rich stereo sound. Shock-resistant, quick pairing and up to 10 hours of playback: music with character everywhere." },
  "nimbus-sip": { name: "Nimbus Sip – Smart Bottle", description: "Insulated stainless-steel smart bottle with a light hydration reminder and sip tracking via app. Keeps drinks cold for 24 hours or hot for 12, with a leak-proof cap and a touch sensor on the base." },
  "lumio-air": { name: "Lumio Air – Portable Mini Projector", description: "Full HD portable mini projector with autofocus, keystone correction and a smart system with built-in streaming apps. Internal battery and speakers, projects up to 120\" anywhere." },
};
const EN_CARDS = [
  "Is sport part of your daily routine?",
  "Does music follow you everywhere you go?",
  "Do you love gadgets that simplify and speed up your day?",
  "Do you give yourself a moment of wellness and self-care every day?",
  "Do you like having your devices with you even when traveling?",
  "Are you drawn to smart devices and the latest technology?",
  "Does design matter to you, not just how things work?",
  "Are muscle recovery and quality sleep important to you?",
];
/** YES on productivity, wellness and travel only: the one combination that matches a single product fully (Brevia GoPress, 98 %). */
export const HERO_ANSWERS = [false, false, true, true, true, false, false, false];
const PEOPLE = [
  ["Marco", "Rossi"], ["Ana", "Souza"], ["Liam", "Byrne"], ["Chiara", "Conti"], ["João", "Almeida"], ["Sofia", "Marques"],
  ["Niamh", "Doyle"], ["Luca", "Bianchi"], ["Beatriz", "Lima"], ["Conor", "Walsh"], ["Giulia", "Romano"], ["Pedro", "Costa"],
  ["Aoife", "Murphy"], ["Matteo", "Ferrari"], ["Inês", "Pereira"], ["Sean", "Gallagher"], ["Elena", "Greco"], ["Tiago", "Ribeiro"],
];
const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const PT_CARDS = [
  "O esporte faz parte da sua rotina?",
  "A música acompanha você em todo lugar?",
  "Você gosta de gadgets que simplificam o seu dia?",
  "Você reserva um momento do dia para o seu bem-estar?",
  "Você leva os seus aparelhos quando viaja?",
  "Você se interessa por tecnologia e aparelhos inteligentes?",
  "O design importa tanto quanto a função?",
  "Recuperar os músculos e dormir bem é importante para você?",
];
/** The catalogue is in one language in the real app too; Italian is what the bundled one is written in. */
const PT_PRODUCTS: Record<string, { name: string; description: string }> = {
  "aurae-pulse-pro": { name: "Aurae Pulse Pro – Fones sem fio", description: "Fones sem fio com cancelamento de ruído e até 30 horas de bateria com o estojo." },
  "brevia-gopress": { name: "Brevia GoPress – Espresso portátil", description: "Máquina de espresso portátil com 20 bar de pressão, que aquece a água em menos de 3 minutos." },
};

export function demoTables(lang: "en" | "pt" | "it" = "en"): Record<string, Row[]> {
  const t = seedTables();
  const words = lang === "en" ? EN_PRODUCTS : lang === "pt" ? PT_PRODUCTS : {};
  t.custom_products = t.custom_products.map((p) => ({ ...p, ...words[p.id as string] }));
  if (lang === "pt") t.quiz_cards = t.quiz_cards.map((c, i) => ({ ...c, text_pt: PT_CARDS[i] }));
  if (lang !== "en") return t;
  t.quiz_cards = t.quiz_cards.map((c, i) => ({ ...c, text_en: EN_CARDS[i] }));
  const mail = (language: string, texts: Row) => ({ language, sender_name: "Suaipe Store A", footer_store_name: "Suaipe Store A", note: "", ...texts });
  t.email_template = [
    mail("en", { subject_template: "{{nome}}, your match is {{pct}}%", header_title: "We found your match!", header_subtitle: "Eight answers, one product. Come and try it with us.", note: "Open every day, 10 to 20.\nAsk for a demo at the counter." }),
    mail("it", { subject_template: "{{nome}}, il tuo match è {{pct}}%", header_title: "Abbiamo trovato il tuo match!", header_subtitle: "Otto risposte, un prodotto. Vieni a provarlo da noi." }),
  ];
  return t;
}

/** Sign-ups of a shop that is open from 10 to 20, busier from 16 on, going back from the last open minute (take the pictures in the evening: "Today" is then a whole day). */
export function demoLeads(n: number): Row[] {
  let seed = 20261011;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const hex = (len: number) => Array.from({ length: len }, () => Math.floor(rand() * 16).toString(16)).join("").toUpperCase();
  const ids = Object.keys(EN_PRODUCTS);
  const weights = [0.2, 0.15, 0.13, 0.11, 0.1, 0.09, 0.08, 0.06, 0.05, 0.03];
  const pick = () => { const r = rand(); let acc = 0; for (let i = 0; i < ids.length; i++) { acc += weights[i]; if (r < acc) return ids[i]; } return ids[0]; };
  const now = Date.now();
  const at = new Date(now - 4 * 60_000);
  const visit = () => {
    const h = at.getHours();
    at.setMinutes(at.getMinutes() - Math.round((h >= 16 && h < 19 ? 24 : h < 12 ? 52 : 38) * (0.4 + rand() * 1.2)));
    if (at.getHours() >= 20) at.setHours(19, 40 + Math.floor(rand() * 20));
    if (at.getHours() < 10) { at.setDate(at.getDate() - 1); at.setHours(19, 25 + Math.floor(rand() * 35)); }
    return new Date(at);
  };
  return Array.from({ length: n }, (_, i) => {
    const [first, last] = PEOPLE[i % PEOPLE.length];
    const created = visit();
    const old = now - created.getTime() > 30 * 3_600_000;
    const product = pick();
    return {
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      email: `${slug(first)}.${slug(last)}${i >= PEOPLE.length ? i : ""}@example.com`,
      nome: first, cognome: last,
      matched_product_id: product, product_name: EN_PRODUCTS[product].name,
      match_percent: Math.min(98, 58 + Math.floor(rand() * 41)),
      email_sent: true, discount_code: `SUP-${hex(8)}10`,
      created_at: created.toISOString(), store_id: rand() < 0.56 ? "store-a" : "store-b",
      code_redeemed: old ? rand() < 0.42 : rand() < 0.08, code_redeemed_at: null,
    };
  });
}

/** The visits behind those sign-ups, and the ones that stopped before: the funnel and the sign-ups agree in every period and store. */
export function demoVisits(leads: Row[]): Row[] {
  const steps = ["quiz_started", "result_shown", "claimed"];
  const visit = (lead: Row, n: number, who: string) => steps.slice(0, n).map((event_type) => ({ funnel_key: `${lead.id}-${who}`, event_type, store_id: lead.store_id, created_at: lead.created_at }));
  return leads.flatMap((l, i) => [...visit(l, 3, "a"), ...(i % 2 ? visit(l, 2, "b") : []), ...(i % 9 < 5 ? visit(l, 1, "c") : [])]);
}

export function demoGuides(): Row[] {
  const g = (id: string, d: string, i1: string, i2: string, advice: string) => ({
    product_id: id, product_name: EN_PRODUCTS[id].name, description_it: d, description_en: d,
    insight_1_it: i1, insight_1_en: i1, insight_2_it: i2, insight_2_en: i2, manager_advice_it: advice, manager_advice_en: advice,
    manager_advice_audio_url: null, video_url: "", updated_at: new Date().toISOString(), updated_by: null,
  });
  return [
    g("brevia-gopress", EN_PRODUCTS["brevia-gopress"].description,
      "Customers who travel or work from different places respond to \"a real espresso, anywhere\".",
      "It is the only gadget in the range you can demonstrate with a taste: offer to pull a shot at the counter.",
      "Start with the 3-minute heating: it answers the first objection before it is raised. Mention capsule and ground-coffee compatibility together."),
    g("aurae-pulse-pro", EN_PRODUCTS["aurae-pulse-pro"].description,
      "Noise cancellation is what people ask about first — let them try it with the store music playing.",
      "30 hours with the case settles the battery question for commuters.",
      "Hand over the earbuds before you talk about specs; let the customer's ears do the selling."),
  ];
}
