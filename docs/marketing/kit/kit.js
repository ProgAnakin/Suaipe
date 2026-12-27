// Every piece: its size and what stands in it. Copy says only what the app does today: no result figures, no customers, no urgency.
const COPY = {
  pt: {
    hook: "O iPad parado da sua loja pode ajudar a vender.", hookSub: "O cliente responde 8 perguntas e sai com um produto na cabeça.",
    quiz: "8 perguntas. Sim ou não.", quizSub: "O cliente desliza as cartas. Dois minutos, em 5 idiomas.",
    cards: ["O esporte faz parte da sua rotina?", "A música acompanha você em todo lugar?", "Você leva os seus aparelhos quando viaja?"],
    match: "Um produto. Não um catálogo.", matchSub: "As respostas são comparadas com os produtos da sua loja.",
    mail: "O código chega por e-mail.", mailSub: "Com o produto, o desconto e o texto no idioma do cliente.",
    lead: "E a loja fica com o contato.", leadSub: "Só com o consentimento do cliente. Contatos, códigos usados e produtos preferidos, loja por loja.", sample: "Tela real do app, dados fictícios",
    cta: "Quer ver na sua loja?", ctaSub: "Mande uma mensagem.",
    store: "Entregue o iPad. Ele começa a conversa.", ai: "Foto ilustrativa gerada por IA; tela real do app",
    ask: "Sim ou não?", yes: "Sim", no: "Não", wide: "Oito perguntas. Um produto certo.", wideSub: "Quiosque para iPad que ajuda o cliente a escolher.", which: "Qual gadget combina com você?", q8: "8 perguntas. Dois minutos.",
  },
  en: {
    hook: "The idle iPad in your shop could be helping you sell.", hookSub: "The customer answers 8 questions and leaves with one product in mind.",
    quiz: "8 questions. Yes or no.", quizSub: "The customer swipes the cards. Two minutes, in 5 languages.",
    cards: ["Is sport part of your daily routine?", "Does music follow you everywhere you go?", "Do you travel with your devices?"],
    match: "One product. Not a catalogue.", matchSub: "The answers are compared with the products in your own shop.",
    mail: "The code arrives by email.", mailSub: "With the product, the discount and the text in the customer’s language.",
    lead: "And the shop keeps the contact.", leadSub: "Only with the customer’s consent. Contacts, codes used and favourite products, store by store.", sample: "Real screen of the app, sample data",
    cta: "Want to see it in your shop?", ctaSub: "Send me a message.",
    store: "Hand over the iPad. It starts the conversation.", ai: "AI-generated illustrative photo; real screen of the app",
    ask: "Yes or no?", yes: "Yes", no: "No", wide: "Eight questions. One right product.", wideSub: "An iPad kiosk that helps shoppers choose.", which: "Which gadget is right for you?", q8: "8 questions. Two minutes.",
  },
  it: {
    hook: "L’iPad fermo nel tuo negozio può aiutarti a vendere.", hookSub: "Il cliente risponde a 8 domande ed esce con un prodotto in mente.",
    quiz: "8 domande. Sì o no.", quizSub: "Il cliente fa scorrere le carte. Due minuti, in 5 lingue.",
    cards: ["Lo sport fa parte della tua routine?", "La musica ti accompagna ovunque?", "Porti i tuoi dispositivi in viaggio?"],
    match: "Un prodotto. Non un catalogo.", matchSub: "Le risposte vengono confrontate con i prodotti del tuo negozio.",
    mail: "Il codice arriva per email.", mailSub: "Con il prodotto, lo sconto e il testo nella lingua del cliente.",
    lead: "E al negozio resta il contatto.", leadSub: "Solo con il consenso del cliente. Contatti, codici usati e prodotti preferiti, negozio per negozio.", sample: "Schermata reale dell’app, dati di esempio",
    cta: "Vuoi vederlo nel tuo negozio?", ctaSub: "Scrivimi un messaggio.",
    store: "Porgi l’iPad. È lui a iniziare la conversazione.", ai: "Foto illustrativa generata con IA; schermata reale dell’app",
    ask: "Sì o no?", yes: "Sì", no: "No", wide: "Otto domande. Un prodotto giusto.", wideSub: "Un chiosco per iPad che aiuta il cliente a scegliere.", which: "Quale gadget fa per te?", q8: "8 domande. Due minuti.",
  },
};
const q = new URLSearchParams(location.search), lang = q.get("lang") || "en", c = COPY[lang], K = "../../../src/assets/kiosk/", P = "../../../public/products/cut/";
const css = (o) => Object.entries(o).map(([k, v]) => `${k}:${typeof v === "number" ? v + "px" : v}`).join(";");
const logo = (o = {}) => `<div class="logo" style="${css(o)}"><img src="../../../src/assets/suaipe-mark.webp" alt="">Suaipe</div>`;
const text = (h, p, o, size, sub = 40) => `<div class="text" style="${css(o)}"><h1 style="font-size:${size}px">${h}</h1>${p ? `<p style="font-size:${sub}px">${p}</p>` : ""}</div>`;
const S = (o, open = 0) => `<div class="s" style="${css(o)};--open:${open}"><img src="${K}s-top.webp" alt=""><img src="${K}s-low.webp" alt=""></div>`;
const stage = (img, w, on, o) => `<div class="stage" style="width:${w}px;${css(o)}"><img class="pod" src="${K}podium.webp" alt=""><span class="on" style="width:${on}%"><img src="${img}" alt=""></span></div>`;
const tablet = (name, tw, o) => `<div class="tablet" style="--tw:${tw}px;${css(o)}"><img src="${q.get("screens")}/${lang}/${name}.jpg" alt=""></div>`;
const card = (topic, label, cw, o) => `<div class="card" style="--cw:${cw}px;${css(o)}"><img src="${K}t-${topic}.webp" alt=""><b>${label}</b></div>`;
const btn = (label, kind, bh, o) => `<div class="btn ${kind}" style="--bh:${bh}px;${css(o)}">${label}</div>`;

const note = (h, p, o) => `<div class="note" style="${css(o)}"><b>${h}</b><span>${p}</span></div>`;
const TOPICS = [["audio", "Audio"], ["travel", "Travel"], ["sport", "Sport"], ["tech", "Tech"], ["wellness", "Wellness"], ["style", "Style"], ["productivity", "Productivity"], ["recovery", "Recovery"]];
const COLOURS = [["#DCE7F7", "Light", "the room"], ["#FFFFFF", "White", "podium, cards"], ["#4CCAFF", "Cyan", "the glass's edge"], ["#0A48D8", "Logo blue", "what can be tapped"], ["#33477F", "Slate", "second text"], ["#071A55", "Night", "text"]];

/** The corners of the tablet's glass in video/public/people/handoff.webp (measured in video/src/people.ts): TL, TR, BR, BL. */
const HANDOFF_QUAD = [[228, 232], [649, 215], [702, 819], [268, 850]];
/** The CSS matrix that lays a w×h picture onto four corners. */
function onQuad([[x0, y0], [x1, y1], [x2, y2], [x3, y3]], w, h) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, d = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / d, k = (dx1 * sy - sx * dy1) / d;
  const m = [x1 - x0 + g * x1, x3 - x0 + k * x3, x0, y1 - y0 + g * y1, y3 - y0 + k * y3, y0];
  return `matrix3d(${[m[0] / w, m[3] / w, 0, g / w, m[1] / h, m[4] / h, 0, k / h, 0, 0, 1, 0, m[2], m[5], 0, 1].join(",")})`;
}

const PIECES = {
  // the carousel, 4:5
  "1-hook": [1080, 1350, () => S({ width: 900, right: -230, top: 380 }) + tablet("attract", 560, { left: 270, top: 600, transform: "rotate(-5deg)" }) + logo() + text(c.hook, "", { top: 190, width: 940 }, 92)],
  "2-quiz": [1080, 1350, () => logo() + text(c.quiz, c.quizSub, { top: 190, width: 940 }, 104, 38) + card("wellness", "", 480, { left: 60, top: 726, transform: "rotate(-13deg)" }) + card("travel", "", 480, { left: 540, top: 690, transform: "rotate(12deg)" }) + card("sport", c.cards[0], 580, { left: 250, top: 706 })],
  "3-match": [1080, 1350, () => S({ width: 1010, right: -360, top: 250 }) + stage(P + "brevia-gopress.webp", 700, 47, { right: 0, bottom: 60 }) + logo() + text(c.match, c.matchSub, { top: 190, width: 540 }, 96, 36).replace("<p style=\"", "<p style=\"max-width:400px;")],
  "4-mail": [1080, 1350, () => S({ width: 760, right: -150, top: 420 }) + tablet("success", 520, { left: 90, top: 640, transform: "rotate(-4deg)" }) + stage(K + "mail.webp", 560, 62, { right: 20, bottom: 60, "z-index": 4 }) + logo() + text(c.mail, c.mailSub, { top: 190, width: 920 }, 104)],
  "5-shop": [1080, 1350, () => logo() + text(c.lead, c.leadSub, { top: 190, width: 930 }, 100, 38) + tablet("stats", 920, { left: 80, top: 640 }) + `<div class="fine" style="right:auto;left:72px;bottom:auto;top:592px">${c.sample}</div>`],
  "6-cta": [1080, 1350, () => S({ width: 720, left: 180, top: 170 }) + logo() + text(c.cta, c.ctaSub, { bottom: 110, left: 72, width: 936, "text-align": "center" }, 100, 50)],
  // one picture on its own
  "square": [1080, 1080, () => S({ width: 860, right: -210, top: 90 }) + stage(P + "echobox-riff.webp", 700, 86, { left: 40, bottom: 40 }) + logo({ "--m": "60px" }) + text(c.which, "", { left: 60, top: 160, width: 600 }, 88)],
  "in-store": [1080, 1350, () => `<div style="left:0;top:130px;width:960px;height:1280px;transform:scale(1.125);transform-origin:0 0"><img class="photo" src="../../../video/public/people/handoff.webp" alt=""><img src="${q.get("screens")}/${lang}/quiz.jpg" alt="" style="position:absolute;left:0;top:0;width:1024px;height:1366px;transform-origin:0 0;transform:${onQuad(HANDOFF_QUAD, 1024, 1366)}"><img class="photo" style="position:absolute" src="handoff-fg.webp" alt=""></div>` + `<div style="inset:0;background:linear-gradient(180deg,#050D2B 0,#050D2B 10%,rgba(5,13,43,.55) 24%,rgba(5,13,43,0) 36%,rgba(4,12,42,0) 78%,rgba(4,12,42,.6))"></div>` + logo({ color: "#fff" }) + text(c.store, "", { top: 158, width: 940, color: "#fff" }, 72) + `<div class="fine" style="color:#fff">${c.ai}</div>`],
  // stories, 9:16 (the top 250 and the bottom 340 px belong to the app's own buttons)
  "story-question": [1080, 1920, () => S({ width: 1300, left: -110, top: 330 }, 26) + logo({ top: 260, left: 90 }) + card("sport", c.cards[0], 760, { left: 160, top: 520 }) + btn(c.no, "no", 170, { left: 90, width: 430, top: 1420 }) + btn(c.yes, "yes", 170, { right: 90, width: 430, top: 1420 })],
  "story-match": [1080, 1920, () => S({ width: 1100, right: -400, top: 690 }) + stage(P + "lunaring-halo.webp", 820, 66, { left: 130, bottom: 350 }) + logo({ top: 260, left: 90 }) + text(c.which, c.q8, { left: 90, top: 370, width: 780 }, 108, 46)],
  // wide
  "link": [1200, 627, () => S({ width: 560, right: 60, top: 10 }) + tablet("quiz", 316, { right: 44, top: 82, transform: "rotate(5deg)" }) + tablet("result", 316, { right: 270, top: 120, transform: "rotate(-4deg)" }) + logo({ "--m": "56px" }) + text(c.wide, c.wideSub, { left: 56, top: 190, width: 500 }, 58, 28)],
  "wide": [1600, 900, () => S({ width: 830, right: 60, top: 20 }) + tablet("quiz", 460, { right: 60, top: 120, transform: "rotate(5deg)" }) + tablet("result", 460, { right: 390, top: 180, transform: "rotate(-4deg)" }) + logo({ "--m": "80px" }) + text(c.wide, c.wideSub, { left: 80, top: 270, width: 640 }, 78, 38)],
  // the README (English only): the repository's card and the look, piece by piece → docs/socialpreview.png, docs/media/look-*.jpg
  "social": [1280, 640, () => S({ width: 600, right: 40, top: 10 }) + tablet("quiz", 322, { right: 44, top: 84, transform: "rotate(5deg)" }) + tablet("result", 322, { right: 280, top: 118, transform: "rotate(-4deg)" }) + logo({ "--m": "64px" }) + text(c.wide, c.wideSub, { left: 64, top: 196, width: 520 }, 62, 29)],
  "look-logo": [1600, 690, () => S({ width: 380, left: 100, top: 44 }) + S({ width: 380, left: 610, top: 44 }, 26) + btn("No", "no", 92, { left: 556, width: 230, top: 416 }) + btn("Yes", "yes", 92, { left: 814, width: 230, top: 416 }) + S({ width: 380, right: 100, top: 44 }) + stage(P + "echobox-riff.webp", 330, 84, { right: 92, bottom: 180 })
    + note("One logo, two halves", "An S of blue glass whose pieces fit.", { left: 90, top: 540, width: 400 }) + note("It opens for a question", "One half for No, one for Yes.", { left: 600, top: 540, width: 400 }) + note("It closes on the answer", "That is the match.", { right: 90, top: 540, width: 400 })],
  "look-topics": [1600, 860, () => TOPICS.map(([t, name], i) => `<div class="topic" style="left:${90 + (i % 4) * 365}px;top:${60 + (i >> 2) * 390}px"><img src="${K}t-${t}.webp" alt=""><b>${name}</b></div>`).join("")],
  "look-system": [1600, 900, () => COLOURS.map(([hex, name, use], i) => `<div class="colour" style="left:${80 + (i % 3) * 236}px;top:${80 + (i >> 1 >> 0 && i > 2 ? 1 : 0) * 380}px"><i style="background:${hex}"></i><b>${name}</b><span>${hex}</span><span>${use}</span></div>`).join("")
    + `<div class="type" style="left:850px;top:52px;width:690px"><span class="aa">Aa</span><span class="fam">Outfit<br><small>500 · 600 · 700</small></span></div>` + btn("Send me the discount code", "main", 132, { left: 842, top: 372, width: 678 }) + card("audio", "Does music follow you everywhere you go?", 292, { left: 880, top: 566 }) + stage(P + "lunaring-halo.webp", 320, 66, { left: 1220, bottom: 24 })],
  "cover": [1584, 396, () => S({ width: 470, right: 40, top: -60 }) + stage(P + "aurae-pulse-pro.webp", 300, 74, { right: 330, bottom: 14 }) + logo({ left: 420, top: 70 }) + text(c.wide, "", { left: 420, top: 160, width: 560 }, 58)],
};
const [w, h, draw] = PIECES[q.get("piece")];
document.documentElement.lang = lang;
document.body.innerHTML = `<div class="piece" style="--w:${w}px;--h:${h}px">${draw()}</div>`;
