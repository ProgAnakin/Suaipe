/** "Brevia GoPress – Espresso Portatile" → the name for the headline, the kind of product for the line under it. */
export function splitProductName(name: string): { title: string; kind: string } {
  const [title, ...rest] = name.split(/\s+[–—-]\s+/);
  return rest.length > 0 && title.trim() ? { title: title.trim(), kind: rest.join(" – ").trim() } : { title: name.trim(), kind: "" };
}

/** "€119,00" → "€119" + ",00", so the cents can be set smaller. Anything that is not plainly a price with cents stays whole. */
export function splitPrice(price: string): { main: string; cents: string } {
  const m = /^(\D{0,4}\d{1,3}(?:[.,\s']?\d{3})*)([.,]\d{2}(?:\s?\D{1,4})?)$/.exec(price.trim());
  return m ? { main: m[1], cents: m[2] } : { main: price.trim(), cents: "" };
}
