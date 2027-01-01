// Every picture: its size, its ground and what stands on it. `?piece=…&lang=…&screens=…` (the folder with the app's real screens).
const q = new URLSearchParams(location.search), lang = q.get("lang") || "en", c = COPY[lang], SHOTS = `${q.get("screens")}/${lang}/`;
const SRC = "../../../src/assets/", CUT = "../../../public/products/cut/", MARK = SRC + "suaipe-mark.webp";
const css = (o = {}) => Object.entries(o).map(([k, v]) => `${k}:${typeof v === "number" && !["z-index", "font-weight", "opacity"].includes(k) ? v + "px" : v}`).join(";");
const box = (html, o, cls = "") => `<div class="${cls}" style="${css(o)}">${html}</div>`;
const h1 = (t, size, o) => `<h1 style="font-size:${size}px;${css(o)}">${t}</h1>`;
const sub = (t, size, o) => `<p class="sub" style="font-size:${size}px;${css(o)}">${t}</p>`;
const logo = (o, white) => `<div class="logo${white ? " white" : ""}" style="${css({ ...(white && { color: "#fff" }), ...o })}"><img src="${MARK}" alt="">Suaipe</div>`;
const tail = `<svg viewBox="0 0 90 90"><path d="M0 0H90C90 40 92 68 104 90C58 86 14 56 0 0Z"/></svg>`;
const say = (t, side, o) => `<div class="say ${side}" style="${css(o)}">${t}${tail}</div>`;
const img = (src, o) => `<img src="${src}" alt="" style="${css(o)}">`;
const tablet = (file, w, o, cls = "") => `<div class="tablet ${cls}" style="--tw:${w}px;${css(o)}">${file ? `<img src="${SHOTS}${file}.jpg" alt="">` : "<i></i>"}</div>`;
/** the same words, a little smaller where they do not fit: [size, widest line in px at that size] */
const pen = document.createElement("canvas").getContext("2d");
const fits = (text, size, max, weight = 700, track = -.035) => { pen.font = `${weight} ${size}px Outfit`; const w = Math.max(...text.split("<br>").map((l) => pen.measureText(l).width + l.length * track * size)); return Math.floor(size * Math.min(1, max / w)); };

// ── the shop: what stands on a shelf ──
const R = { press: ["brevia-gopress", 502 / 767] };
const thing = ([k, h, x], { dim = "", tag = "?" } = {}) => { const w = Math.round(h * R[k][1]); return `<i class="sh" style="left:${x - 6}px;width:${w + 16}px"></i><img src="${CUT}${R[k][0]}.webp" alt="" style="left:${x}px;height:${h}px;width:${w}px;${dim}">${tag && `<span class="tag" style="left:${Math.max(0, x) + (w + Math.min(0, x)) / 2 - 29}px">${tag}</span>`}`; };
const shelf = (y, things, opt = {}, pl = 0) => `<div class="row" style="top:${y}px;--pl:${pl}px;${opt.css || ""}"><div class="plank top"></div><div class="plank"></div>${things.map((t) => thing(t, opt)).join("")}</div>`;
// ── the sentence that looks: its O's are eyes, the accents of SÓ and TÔ their brows, and every pupil looks at the same product ──
function eyes(target, lines) {
  let out = "";
  for (const [str, W, y] of lines) {
    const gap = .085, D = .8, isO = (ch) => "OÓÔ".includes(ch), of = (ch) => { pen.font = "800 1000px Outfit"; const m = pen.measureText(ch); return [m.actualBoundingBoxLeft / 1000, (m.actualBoundingBoxRight + m.actualBoundingBoxLeft) / 1000]; };
    const it = [...str].map((ch) => [ch, ...(ch === " " ? [0, .12] : isO(ch) ? [0, D] : of(ch))]), S = Math.min(W / (it.reduce((t, i) => t + i[2] + gap, 0) - gap), 330);
    let x = (1080 - S * (it.reduce((t, i) => t + i[2] + gap, 0) - gap)) / 2;
    for (const [ch, l, ww] of it) {
      if (isO(ch)) {
        const r = D * S / 2, cx = x + r, cy = y - .35 * S, a = Math.atan2(target[1] - cy, target[0] - cx), ri = r * .73, pr = r * .36, k = ri - pr - r * .05, px = cx + Math.cos(a) * k, py = cy + Math.sin(a) * k, top = cy - r - S * .055, t = S * .115;
        out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#071A55"/><circle cx="${cx}" cy="${cy}" r="${ri}" fill="#fff"/><path d="M${cx - ri} ${cy} A${ri} ${ri} 0 0 1 ${cx + ri} ${cy} A${ri * 1.12} ${ri * .86} 0 0 0 ${cx - ri} ${cy}Z" fill="#071A55" opacity=".13"/><circle cx="${px}" cy="${py}" r="${pr}" fill="#0A48D8"/><circle cx="${px}" cy="${py}" r="${pr * .62}" fill="#071A55"/><circle cx="${px - pr * .38}" cy="${py - pr * .42}" r="${pr * .26}" fill="#fff"/>`;
        if (ch === "Ó") out += `<path d="M${cx - r * .42} ${top} L${cx + r * .62} ${top - r * .42}" stroke="#071A55" stroke-width="${t}" stroke-linecap="round"/>`;
        if (ch === "Ô") out += `<path d="M${cx - r * .62} ${top} L${cx} ${top - r * .44} L${cx + r * .62} ${top}" fill="none" stroke="#071A55" stroke-width="${t}" stroke-linecap="round" stroke-linejoin="round"/>`;
      } else if (ch !== " ") out += `<text x="${x + l * S}" y="${y}" font-size="${S}" font-weight="800" fill="#071A55">${ch}</text>`;
      x += (ww + gap) * S;
    }
  }
  return out;
}
const looking = (H, up) => `<div style="inset:0;background:radial-gradient(70% 34% at 50% ${(1110 - up) / H * 100}%,#A5E6FF,rgba(165,230,255,0)),linear-gradient(180deg,#45C3FB,#5CD0FF 55%,#2FB0EE 100%)"></div><div style="left:0;top:${-up}px;width:1080px;height:1920px"><svg class="abs" width="1080" height="1920">${eyes([550, 1080], [[c.eyes[0], 900, 630], [c.eyes[1], 920, 860]])}</svg>
  <div class="abs" style="left:300px;top:1168px;width:520px;height:90px;border-radius:50%;background:radial-gradient(closest-side,rgba(3,30,100,.55),rgba(3,30,100,0))"></div>${`<img class="abs" src="${CUT}echobox-riff.webp" alt="" style="left:300px;top:912px;width:490px">`}
  <h1 class="abs" style="left:0;width:1080px;text-align:center;top:1286px;font-size:112px">${c.what}</h1><p class="abs sub" style="left:0;width:1080px;text-align:center;top:1412px;font-weight:600;font-size:46px;line-height:1.16">${c.find} <b>Suaipe</b></p></div>`;

// ── a panel with two buttons: NO is worn down to the metal, YES still has its film ──
const DEFS = `<defs><filter id="brush" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".0016 .55" numOctaves="3" seed="5"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 .05  1.1 0 0 0 -.42"/></filter>
<linearGradient id="pl" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#f3f5f9"/><stop offset=".3" stop-color="#cfd4de"/><stop offset=".48" stop-color="#eef1f6"/><stop offset=".75" stop-color="#b4bbc9"/><stop offset="1" stop-color="#8f98aa"/></linearGradient>
<linearGradient id="bez" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7d8596"/><stop offset=".5" stop-color="#dfe3ea"/><stop offset="1" stop-color="#fff"/></linearGradient><linearGradient id="bez2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#b9c0cd"/><stop offset="1" stop-color="#667085"/></linearGradient>
<radialGradient id="blue" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#5ec6ff"/><stop offset=".35" stop-color="#1c6bf0"/><stop offset="1" stop-color="#0633a4"/></radialGradient><radialGradient id="red" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#ff7a5e"/><stop offset=".4" stop-color="#e02f23"/><stop offset="1" stop-color="#96110f"/></radialGradient>
<radialGradient id="bare" cx=".42" cy=".36" r=".75"><stop offset="0" stop-color="#f4f0e6"/><stop offset=".45" stop-color="#cbbfa6"/><stop offset="1" stop-color="#7c6e56"/></radialGradient>
<filter id="sh" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="16"/></filter><filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
<filter id="grime" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="22" result="g"/><feTurbulence type="fractalNoise" baseFrequency=".02" numOctaves="4" seed="2"/><feDisplacementMap in="g" scale="60" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="wear" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="16" result="g"/><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="6" seed="31" result="n"/><feDisplacementMap in="g" in2="n" scale="58" xChannelSelector="R" yChannelSelector="G" result="d"/><feComponentTransfer in="d"><feFuncA type="linear" slope="7" intercept="-2.9"/></feComponentTransfer></filter>
<filter id="scr" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".9 .012" numOctaves="2" seed="21"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 .97 0 0 0 0 .9 4.5 0 0 0 -2.75"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<mask id="paint"><rect width="1080" height="1920" fill="#fff"/><g filter="url(#wear)"><ellipse cx="292" cy="905" rx="150" ry="118" transform="rotate(-24 292 905)"/><ellipse cx="405" cy="1010" rx="26" ry="20"/><ellipse cx="150" cy="800" rx="20" ry="30"/></g></mask>
<mask id="rub"><rect width="1080" height="1920" fill="#fff"/><g filter="url(#wear)"><ellipse cx="258" cy="905" rx="30" ry="52" transform="rotate(28 258 905)"/><ellipse cx="352" cy="925" rx="22" ry="46" transform="rotate(34 352 925)"/></g></mask><clipPath id="c1"><circle cx="292" cy="900" r="186"/></clipPath></defs>`;
const middle = (t, y, size, weight, fill = "#071A55", more = "") => `<text x="540" y="${y}" text-anchor="middle" font-weight="${weight}" font-size="${fits(t, size, 940, weight)}" letter-spacing="-.03em" fill="${fill}" ${more}>${t}</text>`;
const panel = (top, H) => `<svg width="1080" height="${H}" viewBox="0 ${top} 1080 ${H}">${DEFS}<rect width="1080" height="1920" fill="url(#pl)"/><rect width="1080" height="1920" filter="url(#brush)" opacity=".55"/>
${[[90, 90], [990, 90], [90, 1830], [990, 1830]].map(([x, y], i) => `<g transform="translate(${x} ${y}) rotate(${[20, 75, -30, 50][i]})"><circle r="37" cx="3" cy="5" fill="#1b2030" opacity=".35" filter="url(#soft)"/><circle r="34" fill="url(#bez2)"/><circle r="30" fill="url(#bez)"/><rect x="-24" y="-4.5" width="48" height="9" rx="2" fill="#3a4152"/></g>`).join("")}
${middle(c.help, 463, 150, 700, "#fff", 'opacity=".9"')}${middle(c.help, 460, 150, 700)}
<ellipse cx="308" cy="928" rx="236" ry="232" fill="#1b2030" opacity=".45" filter="url(#sh)"/><g opacity=".5" filter="url(#grime)"><ellipse cx="296" cy="906" rx="238" ry="234" fill="#4a3a28"/></g>
<circle cx="292" cy="900" r="228" fill="url(#bez2)"/><circle cx="292" cy="900" r="204" fill="url(#bez)"/><circle cx="292" cy="900" r="192" fill="#14161f"/><circle cx="292" cy="900" r="186" fill="url(#bare)"/><g clip-path="url(#c1)"><circle cx="292" cy="900" r="186" filter="url(#scr)" opacity=".6"/><g mask="url(#paint)"><circle cx="292" cy="900" r="186" fill="url(#red)"/><circle cx="292" cy="900" r="186" filter="url(#scr)" opacity=".35"/></g><circle cx="292" cy="900" r="186" fill="none" stroke="#200" stroke-opacity=".45" stroke-width="22" filter="url(#soft)"/></g>
<text x="292" y="944" text-anchor="middle" font-weight="800" font-size="132" letter-spacing="-2" fill="#2a1c12" opacity=".9" mask="url(#rub)">${c.no}</text>
<ellipse cx="812" cy="940" rx="236" ry="232" fill="#1b2030" opacity=".5" filter="url(#sh)"/><circle cx="788" cy="900" r="228" fill="url(#bez2)"/><circle cx="788" cy="900" r="204" fill="url(#bez)"/><circle cx="788" cy="900" r="192" fill="#0a1238"/><circle cx="788" cy="900" r="186" fill="url(#blue)"/><ellipse cx="742" cy="794" rx="104" ry="46" fill="#fff" opacity=".42" transform="rotate(-24 742 794)" filter="url(#soft)"/>
<text x="788" y="944" text-anchor="middle" font-weight="800" font-size="132" letter-spacing="-2" fill="#fff">${c.yes}</text>
<path d="M612 742 L900 716 L978 802 L964 1080 L608 1092Z" fill="#dff3ff" fill-opacity=".26" stroke="#fff" stroke-opacity=".9" stroke-width="3"/><path d="M640 1060 L830 744 L872 742 L700 1066Z" fill="#fff" opacity=".22"/><path d="M752 1072 L940 780 L952 800 L784 1070Z" fill="#fff" opacity=".18"/><path d="M900 716 L978 802 L884 826 Z" fill="#1b2030" opacity=".3" filter="url(#soft)"/><path d="M900 716 L978 802 C940 796 906 806 880 830 C892 792 898 756 900 716Z" fill="#fff" fill-opacity=".92"/><path d="M900 716 L978 802 C940 796 906 806 880 830" fill="none" stroke="#9fb8d8" stroke-width="2"/>
${middle(c.change, 1292, 92, 700)}${middle(c.eight, 1370, 46, 600).replace("-.03em", "-.01em")}</svg>`;

const PIECES = {
  // “Just looking”, and the question that gets a no
  "eyes": [1080, 1350, "", () => looking(1350, 300)],
  "help": [1080, 1350, "", () => panel(215, 1350)],
  // the app, real screens
  "ask": [1080, 1350, "bluebg", () => h1(c.ask, fits(c.ask, 132, 950), { left: 64, top: 64, color: "#fff" }) + sub(c.askSub, 44, { left: 66, top: 226, width: 900, color: "#DCE8FF" }) + tablet("quiz1", 560, { left: 20, top: 444, transform: "rotate(-7deg)" }) + tablet("result", 580, { left: 480, top: 384, transform: "rotate(6deg)" }) + box("", { left: 0, right: 0, bottom: 0, height: 270, background: "linear-gradient(180deg,rgba(8,52,170,0),#0A3DBE 48%)", "z-index": 6 }) + logo({ left: 66, bottom: 84, "font-size": 52 }, 1) + box(c.real, { left: 66, bottom: 34, color: "#C4D6FF" }, "fine")],
  // the picture of a shared link
  "link": [1200, 627, "pale", () => box("", { inset: 0, background: "radial-gradient(60% 90% at 90% 10%,#2467F2,rgba(36,103,242,0)),#0A43CC", "clip-path": "polygon(56% 0,100% 0,100% 100%,44% 100%)" }) + say(c.link[0], "l", { left: 48, top: 60, padding: "34px 40px 44px", "font-size": fits(c.link[0], 94, 350, 700, -.045), "line-height": ".98", "--r": "58px", "--ts": "60px", "--tx": "52px" })
    + tablet("quiz5", 322, { left: 502, top: 84, transform: "rotate(-3deg)", "z-index": 3 }) + say(c.link[1], "r", { right: 48, top: 60, padding: "30px 38px 40px", "font-size": fits(c.link[1], 88, 250, 700, -.045), "--r": "58px", "--ts": "60px", "--tx": "52px" }) + shelf(560, [["press", 290, 912]], { tag: "", css: "z-index:2;--ps:rgba(0,8,60,.5);" }, 780) + sub(c.linkSub, fits(c.linkSub, 40, 430, 700, -.03), { left: 50, bottom: 60, "font-weight": 700, "letter-spacing": "-.03em" })],
  // story: the top 250 and the bottom 340 px belong to the app's own buttons
  "story-eyes": [1080, 1920, "", () => looking(1920, 0)],
  // the README's: the repository's card and the five moments (English only) → docs/socialpreview.png, docs/media/look-system.jpg
  "social": [1280, 640, "bluebg", () => tablet("quiz1", 322, { right: 44, top: 84, transform: "rotate(5deg)" }) + tablet("result", 322, { right: 290, top: 118, transform: "rotate(-4deg)" }) + logo({ left: 64, top: 64, "font-size": 44 }, 1) + h1("Eight questions. One right product.", 64, { left: 64, top: 190, width: 520, color: "#fff" }) + sub("An iPad kiosk that helps shoppers choose.", 30, { left: 66, top: 420, width: 460, color: "#DCE8FF" })],
  "look-system": [1600, 520, "paper", () => [["attract", "A round window", "The shop’s own products"], ["welcome", "A desk", "Name, e-mail, consent"], ["quiz1", "A recess for the cards", "Eight living objects"], ["result", "An arch", "One product"], ["success", "The way out", "The code is on its way"]].map(([s, a, b], i) => `<div style="left:${40 + i * 308}px;top:36px;width:288px">${img(SHOTS + s + ".jpg", { width: 288, "border-radius": 22, display: "block", "box-shadow": "0 14px 30px rgba(7,26,85,.22)" })}<b style="position:static;display:block;font-size:25px;font-weight:600;margin-top:16px;letter-spacing:-.015em">${a}</b><span style="font-size:20px;color:var(--sub)">${b}</span></div>`).join("")],
};
const [w, h, bg, draw] = PIECES[q.get("piece")];
document.documentElement.lang = lang;
Promise.all(["500", "600", "700", "800"].flatMap((x) => [document.fonts.load(`${x} 40px Outfit`), document.fonts.load(`${x} 40px Outfit`, "Ãẽ’")])).then(() => {
  document.body.innerHTML = `<div class="piece ${bg}" style="--w:${w}px;--h:${h}px">${draw()}</div>`;
});
