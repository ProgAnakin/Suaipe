// The light-traced sets under `maybe`, `choosing`, `receipt` and `swipe`: node docs/marketing/kit/sets/make.cjs <pt|it|en> <talvez|escolher|conta|arraste> [samples, 110]
// → sets/<lang>/<set>.webp. Only after a change of the words IN the set (they are in scenes.js); 5 samples are enough for a draft, 110 take some minutes on a computer without a GPU.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), root = path.join(__dirname, "../../../..");
const TYPES = { html: "text/html", js: "text/javascript", css: "text/css", webp: "image/webp", woff2: "font/woff2" };
(async () => {
  const [, , lang, set, samples = "110"] = process.argv;
  const srv = http.createServer((q, r) => fs.readFile(path.join(root, path.normalize(decodeURIComponent(q.url.split("?")[0]))), (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[q.url.split("?")[0].split(".").pop()] || "application/octet-stream" }); r.end(d); })).listen(0, "127.0.0.1");
  await new Promise((r) => srv.once("listening", r));
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(0);
    p.on("pageerror", (e) => console.log(e.message));
    await p.goto(`http://127.0.0.1:${srv.address().port}/docs/marketing/kit/sets/scene.html?lang=${lang}`);
    const url = await p.evaluate(async ([s, n]) => { for (const w of [600, 800]) await document.fonts.load(`${w} 100px Outfit`); const S = await SCENES[s](); S.spp = n; return (await trace(S)).toDataURL("image/webp", .9); }, [set, +samples]);
    fs.mkdirSync(`${__dirname}/${lang}`, { recursive: true });
    fs.writeFileSync(process.env.OUT || `${__dirname}/${lang}/${set}.webp`, Buffer.from(url.split(",")[1], "base64"));
  } finally { await b.close(); srv.close(); }
})();
