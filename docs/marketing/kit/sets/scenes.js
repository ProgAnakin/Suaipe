// What the sets say, per language: these words are solids, prints and shadows of the picture, not type laid over it.
const LANG = new URLSearchParams(location.search).get("lang") || "pt", SAY = {
  pt: { maybe: "TALVEZ", choose: ["Escolher", "cansa."], bill: ["A conta", "é simples."], rows: ["Esporte", "Música", "Viagem", "Bem-estar", "Produtividade", "Tecnologia", "Estilo", "Recuperação"], yes: "sim", no: "não", total: "Total", one: "1 produto", from: "da sua loja", code: "+ código por e-mail", ask: ["A música", "acompanha", "você em", "todo lugar?"], tap: "Sim" },
  it: { maybe: "FORSE", choose: ["Scegliere", "stanca."], bill: ["Il conto", "è semplice."], rows: ["Sport", "Musica", "Viaggi", "Benessere", "Produttività", "Tecnologia", "Stile", "Recupero"], yes: "sì", no: "no", total: "Totale", one: "1 prodotto", from: "del tuo negozio", code: "+ codice via e-mail", ask: ["La musica ti", "accompagna", "ovunque", "tu vada?"], tap: "Sì" },
  en: { maybe: "MAYBE", choose: ["Choosing", "is tiring."], bill: ["It all", "adds up."], rows: ["Sport", "Music", "Travel", "Wellness", "Productivity", "Tech", "Style", "Recovery"], yes: "yes", no: "no", total: "Total", one: "1 product", from: "from your shop", code: "+ code by email", ask: ["Does music", "follow you", "everywhere", "you go?"], tap: "Yes" },
}[LANG];
// The four sets. Coordinates: pixels of the picture, y up (Y(v) turns a CSS "top" into it).
const FONT = "Outfit", MISC = `vec3 WHITE=vec3(.82);`;
const spr = (src, w, ratio, o) => ({ src: "art/" + src, w, h: w / ratio, ...o });
const SCENES = {
  // 1 · VOZ: a word and its shadow that says something else. The solid seen by the shadow rays (shade) is not the one seen by the lens (map).
  async talvez() {
    const w = 1080, h = 1350, Y = (v) => h - v, F = Y(1052), WALL = -420;
    const word = (txt, want, H, sy = 1) => { const c = canvas(9, 9, () => {}).getContext("2d"); c.font = `800 100px ${FONT}`; const px = want / c.measureText(txt).width * 100, cap = px * .7 * sy; return { cap, cv: canvas(w, Math.ceil(cap) + 60, (g) => { g.translate(0, cap + 20); g.scale(1, sy); g.font = `800 ${px}px ${FONT}`; g.textAlign = "center"; g.fillText(txt, w / 2, 0); }) }; };
    const A = word(SAY.maybe, 960);
    // the shadow's letters are drawn, not stretched: one stem width, a tall S made of two bends
    const H = 1000, st = 132, B = { cap: H, cv: canvas(w, H + 60, (g) => { g.translate(0, 20); g.lineWidth = st; g.strokeStyle = g.fillStyle = "#000"; const k = st / 2, x0 = 52 + k, x1 = 392 - k, m = H / 2, rr = (x1 - x0) / 2, cx = (x0 + x1) / 2;
      const S = (dx, wd = 340) => { const l = dx + k, q = dx + wd - k, r2 = (q - l) / 2, c2 = (l + q) / 2; g.beginPath(); g.moveTo(q, 300); g.lineTo(q, k + r2); g.arc(c2, k + r2, r2, 0, Math.PI, true); g.lineTo(l, m - 130); g.bezierCurveTo(l, m + 20, q, m - 20, q, m + 130); g.lineTo(q, H - k - r2); g.arc(c2, H - k - r2, r2, 0, Math.PI); g.lineTo(l, H - 300); g.stroke(); };
      const M = () => { const a = 636, b = 1036, c = (a + b) / 2; g.fillRect(a, 0, st, H); g.fillRect(b - st, 0, st, H); g.beginPath(); g.moveTo(a, 0); g.lineTo(a + st, 0); g.lineTo(c, 400); g.lineTo(b - st, 0); g.lineTo(b, 0); g.lineTo(b, 60); g.lineTo(c + 44, 700); g.lineTo(c - 44, 700); g.lineTo(a, 60); g.fill(); };
      const Yy = (x, wd) => { const c = x + wd / 2; g.fillRect(c - k, 470, st, H - 470); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + st, 0); g.lineTo(c, 360); g.lineTo(x + wd - st, 0); g.lineTo(x + wd, 0); g.lineTo(c + k, 560); g.lineTo(c - k, 560); g.fill(); };
      const E = (x, wd) => { g.fillRect(x, 0, st, H); [0, m - k, H - st].forEach((y, i) => g.fillRect(x, y, i === 1 ? wd - 28 : wd, st)); };
      if (LANG === "pt") { S(52); g.fillRect(448, 0, st, H); M(); }
      if (LANG === "it") { S(196, 420); g.fillRect(700, 210, st, H - 210); g.beginPath(); g.moveTo(640, 0); g.lineTo(780, 0); g.lineTo(830, 150); g.lineTo(730, 150); g.fill(); } // SÌ, its accent within the height of the S
      if (LANG === "en") { g.scale(1, .69); Yy(40, 360); E(424, 260); S(728, 330); } }) };
    return {
      w, h, eye: [540, 1640, 3200], near: 1300, shade: 1, sun: { dir: [-.10, .50, .86], col: [1.40, 1.32, 1.18], cone: .012 }, bounces: 4, tex: { A: sdf(A.cv), B: sdf(B.cv) },
      glsl: MISC + `
      vec3 sky(vec3 d){ return vec3(.11,.16,.36)*(.7+.6*max(d.y,0.)); }
      float room(vec3 p){ float a=p.y-${F}., b=p.z-(${WALL}.); float r=60.; vec2 q=vec2(a,b); return q.x<r&&q.y<r? r-length(r-q) : min(a,b); }
      float map(vec3 p, out int m){ m=1; float d=room(p); float e=extrude(shape(A,p.xy,vec2(0.,${(F + A.cap + 20).toFixed(1)})),p.z,34.,6.); if(e<d){ d=e; m=2; } return d; }
      float shade(vec3 p, out int m){ m=1; float d=room(p); if(p.z<-20.) d=min(d, extrude(shape(B,p.xy,vec2(-46.,${(F + B.cap + 20).toFixed(1)})),p.z+36.,8.,2.)); else d=min(d,max(extrude(shape(A,p.xy,vec2(0.,${(F + A.cap + 20).toFixed(1)})),p.z,34.,6.),-20.-p.z)); return d; }
      vec3 albedo(int m, vec3 p, vec3 n){ return m==2?vec3(.94,.94,.95):vec3(.008,.062,.66); }
      float gloss(int m){ return m==2?.015:.0; } float rough(int m){ return .25; }`,
    };
  },
  // 2 · PRATELEIRA: a wall of pigeonholes that runs off the picture; one is lit
  async escolher() {
    const w = 1080, h = 1350, Y = (v) => h - v, cx = [98, 446, 794, 1142], ry = [718, 1062, 1406], cw = 160, ch = 156, lit = [2, 1];
    const put = [["lumio-air", 215, 732 / 703], ["lunaring-halo", 215, 661 / 711], ["pulsar-recover-x", 235, 840 / 748], ["brevia-gopress", 165, 502 / 767],
      ["echobox-riff", 262, 1171 / 764], ["voltik-snapcell", 188, 535 / 622], ["aurae-pulse-pro", 214, 673 / 770], ["vibewave-open", 240, 884 / 637],
      ["aeris-glow", 235, 702 / 667], ["nimbus-sip", 74, 230 / 801], ["lunaring-halo", 225, 661 / 711]];
    const sprites = put.map(([n, pw, ra], i) => { const c = i % 4, r = i >> 2, on = c === lit[0] && r === lit[1]; return spr(n + ".webp", pw, ra, { tint: n[0] === "v" && n[1] === "o" ? [.42, .44, .5] : n[1] === "e" && r ? [.75, .75, .8] : [1, 1, 1], x: cx[c], y: Y(ry[r] + ch - 6) + pw / ra / 2, z: -110, depth: 60, slices: 4, amb: on ? [.95, .84, .74] : [.16, .19, .29], sun: on ? .16 : .6 }); });
    return {
      w, h, eye: [620, 640, 2500], near: 300, sun: { dir: [-.5, .75, 1.1], col: [.30, .36, .62], cone: .10 }, bounces: 5, sign: 4, tex: { W: sdf(canvas(w, 520, (c) => { c.font = `700 244px ${FONT}`; c.letterSpacing = "-7px"; const fit = Math.min(1, 940 / Math.max(...SAY.choose.map((l) => c.measureText(l).width))); c.font = `700 ${244 * fit}px ${FONT}`; SAY.choose.forEach((l, i) => c.fillText(l, 50, 246 + 210 * i)); })) }, sprites, clamp: 9,
      lamp: { p: [cx[2], Y(ry[1] - ch + 7), -120], sx: 120, sz: 90, col: [1, .86, .66], k: 150000 },
      glsl: MISC + `
      vec3 sky(vec3 d){ return vec3(.075,.105,.24)*(.6+max(d.y,0.)); }
      float map(vec3 p, out int m){ m=1; float d=p.z; // the front of the cabinet
        float c=1e5; ${cx.flatMap((x, i) => ry.map((y, j) => `c=min(c, box3(p-vec3(${x}.,${Y(y)}.,-60.),vec3(${cw}.,${ch}.,220.),10.));`)).join(" ")}
        d=max(d,-c); float e=extrude(shape(W,p.xy,vec2(0.,1350.)),p.z-9.,9.,3.); if(e<d){ d=e; m=4; } return d; }
      bool lit(vec3 p){ return p.z<-1.5 && abs(p.x-${cx[2]}.)<${cw + 8}. && abs(p.y-${Y(ry[1])}.)<${ch + 8}.; }
      vec3 albedo(int m, vec3 p, vec3 n){ return lit(p)?vec3(.96,.20,.022):vec3(.015,.033,.175); }
      float gloss(int m){ return .02; } float rough(int m){ return .18; }`,
    };
  },
  // 3 · PAPEL: a till receipt that becomes the backdrop on which the product stands
  async conta() {
    const w = 1080, h = 1350, Y = (v) => h - v, PW = 800, PX = 140, F = 250, R = 190, TOP = 1500;
    const ink = "#0A2FC4", rows = SAY.rows.map((n, i) => [n, i > 1 && i < 5]);
    // canvas y = length of paper from TOP; a point of the hanging part at CSS top v is at TOP - Y(v)
    const at = (v) => TOP - Y(v), paper = canvas(PW * 2, 3600, (c) => { c.scale(2, 2); c.fillStyle = "#fff"; c.fillRect(0, 0, PW, 1800); c.fillStyle = ink; c.textBaseline = "alphabetic";
      const t = (s, px, wt, x, y, al = "left", sp = 0) => { c.font = `${wt} ${px}px ${FONT}`; c.textAlign = al; c.letterSpacing = sp + "px"; c.fillText(s, x, at(y)); };
      const dash = (y) => { c.save(); c.strokeStyle = ink; c.lineWidth = 4; c.setLineDash([13, 11]); c.beginPath(); c.moveTo(56, at(y)); c.lineTo(PW - 56, at(y)); c.stroke(); c.restore(); };
      c.font = `800 146px ${FONT}`; const big = Math.min(146, 146 * 690 / Math.max(...SAY.bill.map((l) => c.measureText(l).width))); SAY.bill.forEach((l, i) => t(l, big, 800, 48, 312 + 132 * i, "left", -4)); dash(490);
      rows.forEach(([n, y], i) => { const b = 542 + i * 48; t(String(i + 1), 38, 500, 58, b); t(n, 38, y ? 700 : 500, 104, b); t(y ? SAY.yes : SAY.no, 38, y ? 800 : 500, PW - 58, b, "right"); });
      // what lies on the floor is drawn taller, so that the lens gives it back upright
      const lie = (s, px, y, k) => { c.save(); c.translate(56, at(y)); c.scale(1, k); c.font = `600 ${px}px ${FONT}`; c.textAlign = "left"; c.fillText(s, 0, 0); c.restore(); };
      lie(SAY.from, 50, 1150, 1.25); lie(SAY.code, 42, 1268, 2);
      dash(908); t(SAY.total, 44, 600, 58, 974); c.font = `800 102px ${FONT}`; t(SAY.one, Math.min(102, 102 * 420 / c.measureText(SAY.one).width), 800, 52, 1074, "left", -3);
    });
    return {
      w, h, eye: [540, 1560, 3000], near: 700, sun: { dir: [-.80, .86, .78], col: [1.22, 1.16, 1.04], cone: .02 }, bounces: 4, tex: { P: paper },
      sprites: [spr("brevia-gopress.webp", 232, 502 / 767, { x: 762, y: F + 232 * 767 / 502 / 2 - 6, z: 400, depth: 110, slices: 6, amb: [.45, .45, .5], sun: .5 })],
      glsl: MISC + `
      float wave(float y){ float k=smoothstep(${F + R}.,${F + R + 260}.,y); return k*(9.*sin(y*.0068+.6)+4.*sin(y*.017)); }
      float curve(vec3 p){ if(p.y>${F + R}.) return abs(p.z-wave(p.y))*.97; if(p.z>${R}.) return abs(p.y-${F}.); return abs(length(vec2(p.z-${R}.,p.y-${F + R}.))-${R}.); }
      float map(vec3 p, out int m){ m=1; float d=min(p.z+95., p.y-${F - 1}.);
        float q=curve(p); float e=length(vec2(max(abs(p.x-540.)-${PW / 2 - 1}.,0.),max(q-1.,0.)))-.6; if(e<d){ d=e; m=2; }
        float b=box3(p-vec3(540.,${Y(20)}.,10.),vec3(478.,112.,120.),34.); if(b<d){ d=b; m=3; }
        return d; }
      vec3 albedo(int m, vec3 p, vec3 n){ if(m==3) return vec3(.010,.070,.66); if(m!=2) return vec3(1.,.44,.27);
        float s = p.y>${F + R}. ? ${TOP}.-p.y : p.z>${R}. ? ${TOP - F - R}.+${(R * Math.PI / 2).toFixed(1)}+p.z-${R}. : ${TOP - F - R}.+${R}.*atan(${F + R}.-p.y, ${R}.-p.z);
        vec3 c=lin(textureLod(P,vec2((p.x-${PX}.)/${PW}.,s/1800.),0.).rgb); float k=length((p.xz-vec2(792.,372.))/vec2(172.,62.)); if(p.y<${F + 6}.) c*=1.-.55*exp(-k*k*k*2.2); return c*vec3(.90,.895,.87); }
      vec3 sky(vec3 d){ return vec3(.44,.45,.52)*(.75+.5*max(d.y,0.)); }
      float gloss(int m){ return m==3?.012:0.; } float rough(int m){ return .06; }`,
    };
  },
  // 4 · MESA: the app's own gesture, seen from above, across the seam of two slides
  async arraste() {
    const w = 2160, h = 1350, Y = (v) => h - v, C = 860, cx = 1000, cy = Y(955), a = -9;
    const face = canvas(C, C, (c) => { c.fillStyle = "#fff"; c.fillRect(0, 0, C, C); c.fillStyle = "#071A55"; c.font = `700 78px ${FONT}`; c.letterSpacing = "-1.5px"; SAY.ask.forEach((s, i) => c.fillText(s, 62, 520 + i * 84)); });
    const im = await load("art/btn-yes.webp"), yes = canvas(500, 200, (c) => c.drawImage(im, 6, 6, 488, 184)), label = canvas(500, 200, (c) => { c.fillStyle = "#000"; c.fillRect(0, 0, 500, 200); c.fillStyle = "#fff"; c.font = `800 104px ${FONT}`; c.textAlign = "center"; c.fillText(SAY.tap, 262, 134); });
    const rad = a * Math.PI / 180, pt = (x, y) => [cx + x * Math.cos(rad) - y * Math.sin(rad), cy + x * Math.sin(rad) + y * Math.cos(rad)], hp = pt(75, 250);
    return {
      w, h, eye: [1080, 675, 4200], near: 700, sun: { dir: [-.62, .66, .95], col: [1.16, 1.10, .98], cone: .025 }, bounces: 4, tex: { Q: face, B: sdf(yes), L: label },
      sprites: [spr("o-audio.webp", 640, 1000 / 874, { x: hp[0], y: hp[1], z: 285, r: a, depth: 60, slices: 4, amb: [.62, .62, .66], sun: .36 }),
        ],
      glsl: MISC + `
      float slab(vec3 p, vec3 c, float a, float r, float hz){ p-=c; p.xy=rot(-a)*p.xy; return extrude(box2(p.xy,vec2(r),70.),p.z,hz,10.); }
      float map(vec3 p, out int m){ m=1; float d=p.z;
        // the orange half is a board lying on the blue one: its cut edge throws a shadow
        float e=dot(p.xy-vec2(1110.,1350.),normalize(vec2(1350.,-290.))); float s=length(vec2(max(e+4.,0.),max(p.z-56.,0.)))-4.; if(e<-4.&&p.z<60.) s=max(e,p.z-60.); if(s<d){ d=s; m=2; }
        float b=slab(p,vec3(452.,${Y(1010)}.,78.),.13,${C / 2}.,18.); if(b<d){ d=b; m=4; }
        b=slab(p,vec3(520.,${Y(1000)}.,118.),-.02,${C / 2}.,18.); if(b<d){ d=b; m=4; }
        b=extrude(shape(B,p.xy,vec2(1600.,${Y(1010)}.)),p.z-34.,34.,12.); if(b<d){ d=b; m=5; }
        b=slab(p,vec3(${cx}.,${cy}.,205.),${rad.toFixed(4)},${C / 2}.,22.); if(b<d){ d=b; m=3; }
        return d; }
      vec3 albedo(int m, vec3 p, vec3 n){ if(m==2) return vec3(1.,.155,.012); if(m==1) return vec3(.010,.070,.66); if(m==4){ vec3 c=p.z>105.?vec3(520.,${Y(1000)}.,-.02):vec3(452.,${Y(1010)}.,.13); float e=box2(rot(-c.z)*(p.xy-c.xy),vec2(${C / 2}.),70.); return e<-20.&&e>-25.?vec3(.95):vec3(.012,.125,.84); } if(m==5) return mix(vec3(1.,.17,.014),vec3(.9),step(68.,p.z)*textureLod(L,vec2(p.x-1600.,${Y(1010)}.-p.y)/vec2(500.,200.),0.).r);
        vec2 q=rot(${(-rad).toFixed(4)})*(p.xy-vec2(${cx}.,${cy}.)); vec2 uv=vec2(.5+q.x/${C}.,.5-q.y/${C}.); return n.z>.8?lin(textureLod(Q,uv,0.).rgb)*.88:vec3(.88); }
      vec3 sky(vec3 d){ return vec3(.44,.45,.52)*(.75+.5*max(d.z,0.)); }
      float gloss(int m){ return m==4?.012:m==2?.012:.015; } float rough(int m){ return m==4?.05:.25; }`,
    };
  },
};
