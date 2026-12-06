// Guía de productos (/productos): carga el catálogo y pinta la estantería con filtros, buscador, paginación y ficha de detalle.
// Todo el contenido del JSON se escribe con textContent (nunca innerHTML) y los enlaces solo se aceptan si empiezan
// por https://; las fotos, también si son propias (/productos/img/).
const PAGE_SIZE = 48;
const MAX_STORES_ON_CARD = 2;
const SOURCES = { off: "Open Food Facts", mercadona_live: "Mercadona (verificado)", curated: "Selección propia" };

const els = {
  cats: document.getElementById("shop-cats"),
  store: document.getElementById("shop-store"),
  tierAll: document.getElementById("shop-tier-all"),
  tierLimpio: document.getElementById("shop-tier-limpio"),
  q: document.getElementById("shop-q"),
  bro: document.getElementById("shop-bro"),
  count: document.getElementById("shop-count"),
  sectionTitle: document.getElementById("shop-section-title"),
  clear: document.getElementById("shop-clear"),
  discard: document.getElementById("shop-discard"),
  discardText: document.getElementById("shop-discard-text"),
  status: document.getElementById("shop-status"),
  grid: document.getElementById("shop-grid"),
  more: document.getElementById("shop-more"),
  dialog: document.getElementById("shop-dialog"),
  dialogCat: document.getElementById("shop-dialog-cat"),
  dialogBadge: document.getElementById("shop-dialog-badge"),
  dialogBody: document.getElementById("shop-dialog-body"),
  dialogFoot: document.getElementById("shop-dialog-foot"),
  dialogClose: document.getElementById("shop-dialog-close"),
};

let catalog = null;
let products = [];          // todas las fichas, con su categoría y un texto ya normalizado para buscar
let filtered = [];
let shown = 0;
const filters = { cat: "", super: "", nivel: "", q: "" };

const normalize = (text) => String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const safeUrl = (url) => (typeof url === "string" && url.startsWith("https://") ? url : null);
// Fotos: https:// o una foto propia en /productos/img/ (nombre sin barras ni "..").
const safeImageUrl = (url) =>
  typeof url === "string" &&
  (url.startsWith("https://") || (/^\/productos\/img\/[A-Za-z0-9._-]+$/.test(url) && !url.includes("..")))
    ? url
    : null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

// --- search:start (la lógica del buscador se prueba aparte con Node: no toca el DOM)
const TIERS = {
  limpio: { label: "Limpio", cls: "shop-badge--limpio", order: 0, noteLabel: null, noteCls: null },
  con_matiz: { label: "Con matiz", cls: "shop-badge--matiz", order: 1, noteLabel: "Matiz: ", noteCls: "shop-matiz--matiz" },
  aceptable: { label: "Aceptable", cls: "shop-badge--aceptable", order: 2, noteLabel: "A tener en cuenta: ", noteCls: "shop-matiz--aceptable" },
};
const tierOf = (p) => TIERS[p.tier] || TIERS.con_matiz;
const tierOrder = (p) => tierOf(p).order;

const tokenize = (text) => normalize(text).split(/[^a-z0-9%]+/).filter(Boolean);

// Plurales españoles sencillos: yogures -> yogur, helados -> helado.
function stem(word) {
  if (word.length >= 6 && /[lnrdz]es$/.test(word)) return word.slice(0, -2);
  if (word.length >= 4 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

const stemmedTokens = (text) => tokenize(text).map(stem);

function buildSearchIndex(p) {
  return {
    nameN: normalize(p.name),
    bodyN: normalize([p.ingredients, p.matiz].join(" ")),
    name: stemmedTokens(p.name),
    brand: stemmedTokens((p.brands || []).join(" ")),
    store: stemmedTokens((p.stores || []).join(" ")),
    cat: stemmedTokens(p.category.name),
    body: stemmedTokens([p.ingredients, p.matiz].join(" ")),
  };
}

// Cada palabra de la búsqueda puede valer por sí misma o por un sinónimo (token o frase).
function termAlternatives(raw) {
  const t = stem(raw);
  if (raw === "aove") return [{ token: "aove" }, { phrase: "aceite de oliva virgen extra" }];
  if (raw === "hacendado") return [{ token: "hacendado" }, { token: "mercadona" }];
  if (["bio", "eco", "ecologico", "ecologica"].includes(raw)) return [{ token: "bio" }, { token: "ecologic" }];
  if (raw === "0%") return [{ token: "0%" }, { token: "desnatad" }];
  return [{ token: t }];
}

// Una letra solo vale como palabra entera; dos o más, igual o como inicio de palabra.
const tokenHit = (tokens, t) => tokens.some((tok) => (t.length === 1 ? tok === t : tok === t || tok.startsWith(t)));

function fieldMatches(idx, field, alternatives) {
  return alternatives.some((alt) => {
    if (alt.phrase) return field === "name" ? idx.nameN.includes(alt.phrase) : field === "body" && idx.bodyN.includes(alt.phrase);
    return tokenHit(idx[field], alt.token);
  });
}

// null si el producto no encaja con la búsqueda; si no, su puntuación de relevancia.
function searchScore(idx, query) {
  const phrase = normalize(query).trim();
  const terms = tokenize(query);
  if (!terms.length) return 0;
  let score = 0, inName = 0;
  for (const raw of terms) {
    const alternatives = termAlternatives(raw);
    const nameHit = fieldMatches(idx, "name", alternatives);
    const brandOrCat = fieldMatches(idx, "brand", alternatives) || fieldMatches(idx, "cat", alternatives);
    const storeHit = fieldMatches(idx, "store", alternatives);
    const bodyHit = fieldMatches(idx, "body", alternatives);
    if (!(nameHit || brandOrCat || storeHit || bodyHit)) return null;
    if (nameHit) { score += 15; inName++; }
    if (brandOrCat) score += 8;
    if (storeHit) score += 6;
    if (bodyHit) score += 2;
  }
  if (inName === terms.length) score += 50;
  if (phrase && idx.nameN.includes(phrase)) score += 100;
  return score;
}
// --- search:end
const badge = (p) => el("span", `shop-badge ${tierOf(p).cls}`, tierOf(p).label);
const storePill = (name) => el("span", name === "Amazon" ? "shop-store shop-store--amazon" : "shop-store", name);

const STORE_BY_HOST = {
  "tienda.mercadona.es": "Ver en Mercadona ↗",
  "www.aldi.es": "Ver en Aldi ↗",
  "www.compraonline.alcampo.es": "Ver en Alcampo ↗",
  "www.ahorramas.com": "Ver en Ahorramás ↗",
  "www.lupaonline.com": "Ver en Lupa ↗",
  "www.online.bmsupermercados.es": "Ver en BM ↗",
  "tienda.consum.es": "Ver en Consum ↗",
  "supermercado.eroski.es": "Ver en Eroski ↗",
  "www.capraboacasa.com": "Ver en Caprabo ↗",
  "www.compraonline.bonpreuesclat.cat": "Ver en Bonpreu ↗",
  "raypeat.com": "Ver en raypeat.com ↗",
  "www.raypeat.com": "Ver en raypeat.com ↗",
  "www.dia.es": "Ver en Dia ↗",
  "www.carrefour.es": "Ver en Carrefour ↗",
  "www.elcorteingles.es": "Ver en El Corte Inglés ↗",
  "www.montenevado.com": "Ver en Monte Nevado ↗",
  "www.naturitas.es": "Ver en Naturitas ↗",
  "ybarra.es": "Web oficial ↗",
  "www.ybarra.es": "Web oficial ↗",
};

function storeLinkText(url) {
  try {
    return STORE_BY_HOST[new URL(url).hostname] || "Ver en tienda ↗";
  } catch (error) {
    return "Ver en tienda ↗";
  }
}

function externalLink(p) {
  const amazon = safeUrl(p.amazon_url), store = safeUrl(p.store_url), off = safeUrl(p.off_url);
  if (amazon) return { text: "Ver en Amazon ↗", href: amazon, rel: "noopener", cls: "shop-btn shop-btn--accent", isOff: false };
  if (store) return { text: storeLinkText(store), href: store, rel: "noopener", cls: "shop-btn shop-btn--solid", isOff: false };
  if (off) return { text: "Open Food Facts ↗", href: off, rel: "noopener", cls: "shop-btn shop-btn--solid", isOff: true };
  return null;
}

// Ficha sin foto (o con la foto rota): solo texto, la marca principal o la categoría.
function fallbackContent(p) {
  return [el("span", "shop-mono", (p.brands || [])[0] || p.category.name), el("span", "shop-mono-label", "Sin foto")];
}

const COMPANY_FORM = /(?:^|[\s,])s\.?\s?[al]\.?\s?u?\.?(?:$|[\s,])/i;

// La marca solo se enseña si aporta algo: no si alguna ya sale en el nombre, ni es una tienda, ni una razón social.
function cardBrand(p) {
  const name = normalize(p.name);
  const brands = p.brands || [];
  if (brands.some((brand) => name.includes(normalize(brand)))) return null;
  const stores = (p.stores || []).map(normalize);
  return brands.find((brand) => !COMPANY_FORM.test(brand) && !stores.includes(normalize(brand))) || null;
}

function withVariantText(p) {
  if (!(p.variants || []).length) return p;
  const extra = p.variants.map((v) => `${v.label} ${v.name}`).join(" ");
  return { ...p, name: `${p.name} ${extra}`, ingredients: [p.ingredients, ...p.variants.map((v) => v.ingredients)].join(" ") };
}

function buildCard(p) {
  const item = el("li", "shop-item");
  const card = el("button", `shop-card shop-card--${p.tier === "con_matiz" ? "matiz" : p.tier}`);
  card.type = "button";
  card.setAttribute("aria-haspopup", "dialog");

  const media = el("span", "shop-media");
  const imageUrl = safeImageUrl(p.image);
  const useFallback = () => {
    media.classList.add("shop-media--fallback");
    media.prepend(...fallbackContent(p));
  };
  if (imageUrl) {
    const img = document.createElement("img");
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.alt = "";
    img.addEventListener("error", () => { img.remove(); useFallback(); });
    img.src = imageUrl;
    media.append(img);
  } else {
    useFallback();
  }
  const body = el("span", "shop-card-body");
  const key = p.tier === "con_matiz" ? "matiz" : p.tier;
  const top = el("span", "shop-card-top");
  const tier = el("span", `shop-tier shop-tier--${key}`);
  tier.append(el("span", "shop-dot", null), document.createTextNode(tierOf(p).label));
  tier.firstChild.setAttribute("aria-hidden", "true");
  if (p.category.id !== "libros") top.append(tier);
  if (p.quantity) top.append(el("span", "shop-qty", p.quantity));
  body.append(top, el("span", "shop-name", p.name));

  const stores = p.stores || [];
  const shownStores = stores.slice(0, MAX_STORES_ON_CARD);
  const meta = el("span", "shop-card-meta");
  const brand = cardBrand(p);
  if (brand) meta.append(document.createTextNode(`${brand} · `));
  shownStores.forEach((name, i) => {
    if (i) meta.append(document.createTextNode(" · "));
    meta.append(name === "Amazon" ? el("span", "shop-card-meta--amazon", name) : document.createTextNode(name));
  });
  if (stores.length > MAX_STORES_ON_CARD) meta.append(document.createTextNode(` · +${stores.length - MAX_STORES_ON_CARD}`));
  if (meta.childNodes.length) body.append(meta);
  if ((p.variants || []).length > 1) body.append(el("span", "shop-variants-hint", p.variants.map((v) => v.label).join(" · ")));
  if (tierOf(p).noteLabel && p.matiz) body.append(el("span", `shop-matiz ${tierOf(p).noteCls}`, p.matiz));

  card.append(media, body);
  card.addEventListener("click", () => openDialog(p));
  item.append(card);
  return item;
}

// --- why:start (redacción natural de la pregunta «¿Por qué? →», sin DOM para poder probarla con Node)
const SINGULAR_S = /^(?:burgos|oikos|hummus|couscous|cuscús|maíz|arroz|kefir|kéfir)$/i;

function isPluralName(name) {
  const first = String(name || "").trim().split(/[\s,(/]+/)[0] || "";
  return first.length >= 4 && /s$/i.test(first) && !SINGULAR_S.test(first);
}

function lowerFirst(s) {
  if (/^(?:[A-ZÁÉÍÓÚÑ]{2,}\b|E-\d)/.test(s)) return s;
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function cleanSlashes(s) {
  return s.replace(/\bUE\s*\/\s*no\s+UE\b/g, "UE/no UE").replace(/\s+\/\s+/g, " o ");
}

function joinParts(parts) {
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1];
  const head = parts.slice(0, -1).join(", ");
  if (/\s+y\s+/i.test(last) && !/^(?:lleven?|contengan?|incluyan?|puedan?|sean?|estén?|esté|no especifiquen?)\b/i.test(last)) {
    return `${head}, ${last}`;
  }
  const conj = /^h?i(?!e)/i.test(last) ? " e " : " y ";
  return `${head}${conj}${last}`;
}

function toSubjunctiveClause(part, plural) {
  const n = plural ? "n" : "";
  if (/^lleva\s+/i.test(part)) return part.replace(/^lleva\s+/i, `lleve${n} `);
  if (/^contiene\s+/i.test(part)) return part.replace(/^contiene\s+/i, `contenga${n} `);
  if (/^incluye\s+/i.test(part)) return part.replace(/^incluye\s+/i, `incluya${n} `);
  if (/^puede\s+/i.test(part)) return part.replace(/^puede\s+/i, `pueda${n} `);
  if (/^no especifica\s+/i.test(part)) return part.replace(/^no especifica\s+/i, `no especifique${n} `);
  // Sujeto singular explícito dentro del matiz («El caramelo líquido lleva…»): siempre en singular.
  if (/^el\s+.+\s+lleva\s+/i.test(part)) return part.replace(/\blleva\b/i, "lleve");
  return null;
}

function buildWhyPrompt(p) {
  if (!p.matiz || /portalámparas/i.test(p.matiz)) return null;
  const cleaned = p.matiz.replace(/\s*\((?:verificar|cocinar bien)\)/gi, "").trim();
  const rawParts = cleaned
    .split(/\s*[·;]\s*/)
    .map((s) => cleanSlashes(lowerFirst(s.trim())))
    .filter(Boolean);
  if (!rawParts.length) return null;

  const plural = isPluralName(p.name);
  const n = plural ? "n" : "";
  const first = rawParts[0];
  let clause;

  const firstSubj = toSubjunctiveClause(first, plural);
  if (firstSubj) {
    const rest = rawParts.slice(1).map((r) => toSubjunctiveClause(r, plural) || r);
    clause = `que ${joinParts([firstSubj, ...rest])}`;
  } else if (/^con\s+/i.test(first)) {
    const rest = rawParts.slice(1).map((r) => r.replace(/^lleva\s+/i, ""));
    clause = `que lleve${n} ${joinParts([first.replace(/^con\s+/i, ""), ...rest])}`;
  } else if (/^(?:a partir de|desnatad[oa]|deshidratad[oa]|sin lactosa|nata ligera)\b/i.test(first)) {
    const rest = rawParts.slice(1).map((r) => toSubjunctiveClause(r, plural) || `lleve${n} ${r}`);
    clause = `que sea${n} ${joinParts([first, ...rest])}`;
  } else if (/^alto en\s+/i.test(first)) {
    clause = `los ${first.replace(/^alto en\s+/i, "")}`;
  } else if (/^crucífera\b/i.test(first)) {
    clause = "las crucíferas";
  } else if (/^legumbres?\s+o\s+vaina\b/i.test(first)) {
    clause = `las legumbres o vainas${first.replace(/^legumbres?\s+o\s+vaina/i, "")}`;
  } else if (/^legumbres\b/i.test(first)) {
    clause = `las ${first}`;
  } else if (/^origen\s*\/\s*proceso\s+no especificado\b/i.test(first)) {
    clause = `que no especifique${n} el origen ni el proceso`;
  } else if (/^origen de la miel sin especificar\b/i.test(first)) {
    clause = `que no especifique${n} el origen de la miel`;
  } else if (/^origen\b/i.test(first)) {
    clause = `que el origen sea ${first.replace(/^origen\s+/i, "")}`;
  } else if (/^zumo a partir de concentrado\b/i.test(first)) {
    const rest = rawParts.slice(1).map((r) => {
      if (/^gasificado$/i.test(r)) return "esté gasificado";
      return toSubjunctiveClause(r, plural) || `lleve${n} ${r}`;
    });
    clause = rest.length ? `que sea ${first} y ${joinParts(rest)}` : `que sea ${first}`;
  } else if (/^(?:aguacate|cacao muy alto|pescado azul|cereal integral)\b/i.test(first)) {
    const rest = rawParts.slice(1).map((r) => toSubjunctiveClause(r, plural) || `lleve${n} ${r}`);
    clause = rest.length ? `que sea${n} ${first} y ${joinParts(rest)}` : `el ${first}`;
  } else if (/^fritura\b/i.test(first)) {
    clause = `la ${first}`;
  } else if (/^mezcla\b/i.test(first)) {
    clause = `esta ${first}`;
  } else {
    const rest = rawParts.slice(1).map((r) => {
      if (/^desnatad[oa]\b/i.test(r)) return `sea${n} ${r}`;
      if (/^lleva\s+/i.test(r)) return r.replace(/^lleva\s+/i, "");
      return toSubjunctiveClause(r, plural) || r;
    });
    clause = `que lleve${n} ${joinParts([first, ...rest])}`;
  }

  return `En ${p.name}, ¿qué problema veía Ray Peat con ${clause}? ¿Cuánto importa en la práctica?`;
}
// --- why:end

// --- Ficha de detalle -----------------------------------------------------------------------------------------

function openDialog(group, initialVariantIndex = 0) {
  els.dialogCat.textContent = group.category.name;
  renderDialogVariant(group, initialVariantIndex);
  document.body.classList.add("shop-locked");
  els.dialog.showModal();
}

function renderDialogVariant(group, variantIndex) {
  const hasVariants = (group.variants || []).length > 1;
  const p = { category: group.category, ...(hasVariants ? group.variants[variantIndex] : group) };
  if (p.category.id === "libros") els.dialogBadge.replaceChildren();
  else els.dialogBadge.replaceChildren(badge(p));

  const body = [];
  const imageUrl = safeImageUrl(p.image);
  if (imageUrl) {
    const photo = el("div", "shop-dialog-photo");
    const img = document.createElement("img");
    img.referrerPolicy = "no-referrer";
    img.alt = "";
    img.addEventListener("error", () => photo.remove());
    img.src = imageUrl;
    photo.append(img);
    body.push(photo);
  }
  if (hasVariants) {
    const tabs = el("div", "shop-toggle shop-variant-tabs");
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", "Variantes");
    group.variants.forEach((v, index) => {
      const tab = el("button", null, v.label);
      tab.type = "button";
      tab.setAttribute("aria-pressed", String(index === variantIndex));
      tab.addEventListener("click", () => renderDialogVariant(group, index));
      tabs.append(tab);
    });
    body.push(tabs);
  }
  const title = el("h2", null, p.name);
  title.id = "shop-dialog-title";
  body.push(title);
  const byline = [(p.brands || []).join(", "), p.quantity].filter(Boolean).join(" · ");
  if (byline) body.push(el("p", "shop-dialog-by", byline));
  if ((p.stores || []).length) {
    const row = el("div", "shop-stores");
    for (const s of p.stores) row.append(storePill(s));
    body.push(row);
  }
  if (tierOf(p).noteLabel && p.matiz) {
    const m = el("p", `shop-matiz ${tierOf(p).noteCls}`);
    m.append(el("strong", null, tierOf(p).noteLabel), document.createTextNode(p.matiz));
    const whyPrompt = buildWhyPrompt(p);
    if (whyPrompt) {
      const why = el("a", "shop-why-link", "¿Por qué? →");
      why.href = `/?q=${encodeURIComponent(whyPrompt)}`;
      why.rel = "nofollow";
      m.append(document.createTextNode(" "), why);
    }
    body.push(m);
  }
  if (p.motivo) body.push(el("h3", null, "Por qué está aquí"), el("p", null, p.motivo));
  if (p.ingredients) {
    const box = el("div", "shop-dialog-ing");
    const date = formatDate(p.updated);
    const source = el("small", null, `Fuente: ${SOURCES[p.source] || "Open Food Facts"}${date ? " · " + date : ""}`);
    const off = safeUrl(p.off_url);
    if (off && !(externalLink(p) || {}).isOff) {
      const offLink = el("a", "shop-off-link", "Open Food Facts ↗");
      offLink.href = off;
      offLink.target = "_blank";
      offLink.rel = "noopener";
      source.append(document.createTextNode(" · "), offLink);
    }
    box.append(el("p", null, p.ingredients), source);
    body.push(el("h3", null, p.category.id === "libros" ? "Sobre el libro" : "Ingredientes"), box);
  }
  els.dialogBody.replaceChildren(...body);
  els.dialogBody.scrollTop = 0;

  const foot = [];
  const link = externalLink(p);
  if (link) {
    const a = el("a", link.cls, link.text);
    a.href = link.href;
    a.target = "_blank";
    a.rel = link.rel;
    foot.push(a);
  }
  const report = el("button", "shop-clear shop-dialog-report", "¿Ya no está o cambió?");
  report.type = "button";
  report.addEventListener("click", () => {
    els.dialog.addEventListener("close", () => openSuggest("remove", { product: p.name, store: (p.stores || []).join(", ") }), { once: true });
    els.dialog.close();
  });
  foot.unshift(report);
  const close = el("button", "shop-btn", "Cerrar");
  close.type = "button";
  close.addEventListener("click", () => els.dialog.close());
  foot.push(close);
  els.dialogFoot.replaceChildren(...foot);
}

// --- ¿Otro país? ------------------------------------------------------------------------------------------------

const COUNTRY_KEY = "rp-country-vote";
const country = {
  open: document.getElementById("shop-country-open"),
  dialog: document.getElementById("shop-country-dialog"),
  form: document.getElementById("shop-country-form"),
  picks: [...document.querySelectorAll("#shop-country-picks .country-pick")],
  other: document.getElementById("shop-country-other"),
  send: document.getElementById("shop-country-send"),
  status: document.getElementById("shop-country-status"),
};

function countryStatus(message) {
  country.status.textContent = message;
  country.status.hidden = !message;
}

function markCountryRequested(name) {
  country.open.textContent = `País pedido: ${name} ✓`;
  country.open.disabled = true;
}

function rememberedCountry() {
  try {
    return localStorage.getItem(COUNTRY_KEY);
  } catch (e) {
    return null;
  }
}

function rememberCountry(name) {
  try {
    localStorage.setItem(COUNTRY_KEY, name);
  } catch (e) { /* sin almacenamiento: el voto cuenta igual */ }
}

if (rememberedCountry()) markCountryRequested(rememberedCountry());
function selectedPick() {
  return country.picks.find((pick) => pick.getAttribute("aria-pressed") === "true") || null;
}

function selectPick(chosen) {
  for (const pick of country.picks) pick.setAttribute("aria-pressed", String(pick === chosen));
}

for (const pick of country.picks) {
  pick.addEventListener("click", () => {
    selectPick(selectedPick() === pick ? null : pick);
    country.other.value = "";
    countryStatus("");
  });
}
country.other.addEventListener("input", () => {
  selectPick(null);
  countryStatus("");
});
country.open.addEventListener("click", () => {
  selectPick(null);
  country.other.value = "";
  countryStatus("");
  document.body.classList.add("shop-locked");
  country.dialog.showModal();
});
for (const id of ["shop-country-close", "shop-country-cancel"]) document.getElementById(id).addEventListener("click", () => country.dialog.close());
country.dialog.addEventListener("click", (e) => { if (e.target === country.dialog) country.dialog.close(); });
country.dialog.addEventListener("close", () => document.body.classList.remove("shop-locked"));
country.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const typed = country.other.value.trim();
  const pick = selectedPick();
  const chosen = typed || (pick ? pick.dataset.country : "");
  if (chosen.length < 2) return countryStatus("Elige un país o escribe el tuyo.");
  country.send.disabled = true;
  countryStatus("Enviando…");
  try {
    const response = await fetch("/api/country-votes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ country: chosen, website: document.getElementById("sc-website").value }),
    });
    if (response.status === 201 || response.status === 204) {
      rememberCountry(chosen);
      markCountryRequested(chosen);
      country.dialog.close();
    } else if (response.status === 429) {
      countryStatus("Ya registramos un voto desde tu conexión hoy.");
    } else {
      countryStatus("No se ha podido enviar. Inténtalo de nuevo.");
    }
  } catch (e) {
    countryStatus("No se ha podido enviar. Inténtalo de nuevo.");
  } finally {
    country.send.disabled = false;
  }
});

// --- Proponer un producto ---------------------------------------------------------------------------------------

const suggest = {
  dialog: document.getElementById("shop-suggest-dialog"),
  form: document.getElementById("shop-suggest-form"),
  status: document.getElementById("sg-status"),
  send: document.getElementById("sg-send"),
  stores: document.getElementById("sg-store-list"),
};

function suggestStatus(message) {
  suggest.status.textContent = message;
  suggest.status.hidden = !message;
}

const SUGGEST_MODES = {
  add: {
    product: "Producto y marca *", productHint: "Ej.: Queso fresco batido, Hacendado", store: true, url: true,
    message: "Ingredientes o nota (opcional)", messageHint: "Qué lleva en la etiqueta o por qué crees que encaja", send: "Enviar propuesta",
  },
  store: {
    product: "Supermercado *", productHint: "Ej.: Bonpreu, Caprabo, Gadis, Froiz, Hipercor…", store: false, url: false,
    message: "Zona o comentario (opcional)", messageHint: "Dónde lo usas o qué te gustaría encontrar", send: "Pedir supermercado",
  },
  remove: {
    product: "Producto *", productHint: "Nombre del producto en la guía", store: true, url: false,
    message: "Qué pasa *", messageHint: "Ej.: Ya no lo venden en este súper / han cambiado la etiqueta y ahora lleva aceite de girasol", send: "Enviar aviso",
  },
};
let suggestMode = "add";
const suggestTabs = [...document.querySelectorAll("#sg-tabs button")];

function setSuggestMode(mode) {
  suggestMode = mode;
  const cfg = SUGGEST_MODES[mode];
  for (const tab of suggestTabs) tab.setAttribute("aria-pressed", String(tab.dataset.mode === mode));
  document.getElementById("sg-product-label").textContent = cfg.product;
  document.getElementById("sg-product").placeholder = cfg.productHint;
  document.getElementById("sg-store-wrap").hidden = !cfg.store;
  document.getElementById("sg-url-wrap").hidden = !cfg.url;
  document.getElementById("sg-scan-wrap").hidden = mode !== "add";
  document.getElementById("sg-message-label").textContent = cfg.message;
  document.getElementById("sg-message").placeholder = cfg.messageHint;
  suggest.send.textContent = cfg.send;
  suggestStatus("");
}

for (const tab of suggestTabs) tab.addEventListener("click", () => setSuggestMode(tab.dataset.mode));

function openSuggest(mode = "add", prefill = null) {
  suggest.form.reset();
  setSuggestMode(typeof mode === "string" ? mode : "add");
  if (prefill) {
    document.getElementById("sg-product").value = prefill.product;
    document.getElementById("sg-store").value = prefill.store || "";
    document.getElementById("sg-url").value = prefill.url || "";
    document.getElementById("sg-message").value = prefill.message || "";
  }
  document.body.classList.add("shop-locked");
  suggest.dialog.showModal();
  document.getElementById(prefill ? "sg-message" : "sg-product").focus();
}

for (const id of ["shop-suggest-open", "shop-suggest-note"]) document.getElementById(id).addEventListener("click", () => openSuggest());
for (const id of ["shop-suggest-close", "shop-suggest-cancel"]) document.getElementById(id).addEventListener("click", () => suggest.dialog.close());
suggest.dialog.addEventListener("click", (e) => { if (e.target === suggest.dialog) suggest.dialog.close(); });
suggest.dialog.addEventListener("close", () => document.body.classList.remove("shop-locked"));
suggest.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const value = (id) => document.getElementById(id).value.trim();
  const productValue = value("sg-product");
  const url = SUGGEST_MODES[suggestMode].url ? value("sg-url") : "";
  const message = value("sg-message");
  let product = productValue;
  let store = SUGGEST_MODES[suggestMode].store ? value("sg-store") : "";
  if (productValue.length < 2) return suggestStatus(suggestMode === "store" ? "Escribe el supermercado." : "Escribe el producto y la marca.");
  if (suggestMode === "store") {
    product = `[Supermercado] ${productValue}`;
    store = productValue;
  } else if (suggestMode === "remove") {
    if (message.length < 3) return suggestStatus("Cuéntame qué pasa con el producto.");
    product = `[Retirar/corregir] ${productValue}`;
  }
  product = product.slice(0, 200);
  if (url && !/^https?:\/\//i.test(url)) return suggestStatus("El enlace debe empezar por https://");
  suggest.send.disabled = true;
  suggestStatus("Enviando…");
  try {
    const response = await fetch("/api/suggestions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "product", page: "/productos", product, store, url,
        message, contact: value("sg-contact"), website: document.getElementById("sg-website").value,
      }),
    });
    if (response.status === 429) suggestStatus("Has enviado varias propuestas seguidas. Prueba de nuevo dentro de un rato.");
    else if (!response.ok) suggestStatus("No se ha podido enviar. Inténtalo de nuevo.");
    else {
      suggest.form.reset();
      suggestStatus(suggestMode === "remove" ? "¡Gracias! He recibido tu aviso y lo revisaré." : "¡Gracias! He recibido tu propuesta y la revisaré.");
    }
  } catch (e) {
    suggestStatus("No se ha podido enviar. Inténtalo de nuevo.");
  } finally {
    suggest.send.disabled = false;
  }
});


// --- Escáner de códigos de barras -------------------------------------------------------------------------------

const scan = {
  dialog: document.getElementById("shop-scan-dialog"),
  stage: document.getElementById("shop-scan-stage"),
  video: document.getElementById("shop-scan-video"),
  status: document.getElementById("shop-scan-status"),
  form: document.getElementById("shop-scan-manual"),
  code: document.getElementById("shop-scan-code"),
  result: document.getElementById("shop-scan-result"),
};
let scanLoop = false;
let scanBusy = false;
let scanFrame = 0;
let scanTimer = 0;
let zxingReader = null;
let zxingPromise = null;
let lastCameraCode = "";
let lastCameraAt = 0;
let cameraHits = 0;

function resetCameraConsensus() {
  lastCameraCode = "";
  lastCameraAt = 0;
  cameraHits = 0;
}

// Dígito de control GS1 (módulo 10, pesos 3 y 1 desde el penúltimo dígito): descarta lecturas borrosas de la cámara.
function validGtin(code) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((total, digit, index) => total + digit * (index % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

// Una lectura de cámara solo vale si es un GTIN válido y se repite dos veces seguidas (en menos de 1,5 s).
async function acceptCameraRead(raw) {
  const code = String(raw || "").replace(/[\s-]/g, "");
  if (!validGtin(code)) return false;
  if (code === lastCameraCode && Date.now() - lastCameraAt < 1500) cameraHits += 1;
  else {
    lastCameraCode = code;
    cameraHits = 1;
  }
  lastCameraAt = Date.now();
  if (cameraHits < 2) return false;
  return handleScannedCode(code);
}

function scanStatus(message) {
  scan.status.textContent = message;
  scan.status.hidden = !message;
}

function clearScanResult() {
  scan.result.replaceChildren();
  scan.result.hidden = true;
}

function stopScannerCamera() {
  scanLoop = false;
  resetCameraConsensus();
  if (scanFrame) cancelAnimationFrame(scanFrame);
  if (scanTimer) clearTimeout(scanTimer);
  scanFrame = 0;
  scanTimer = 0;
  if (zxingReader) {
    try { zxingReader.reset(); } catch (e) { /* ya parado */ }
    zxingReader = null;
  }
  const stream = scan.video.srcObject;
  if (stream) for (const track of stream.getTracks()) track.stop();
  scan.video.srcObject = null;
}

function loadZxing() {
  if (!zxingPromise) {
    zxingPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/vendor/zxing.min.js";
      script.onload = () => resolve(window.ZXing);
      script.onerror = () => { zxingPromise = null; reject(new Error("zxing")); };
      document.head.append(script);
    });
  }
  return zxingPromise;
}

async function nativeDetector() {
  if (!("BarcodeDetector" in window)) return null;
  try {
    const supported = await window.BarcodeDetector.getSupportedFormats();
    if (!supported.includes("ean_13")) return null;
    return new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"].filter((f) => supported.includes(f)) });
  } catch (e) {
    return null;
  }
}

function cameraFailed() {
  stopScannerCamera();
  scan.stage.hidden = true;
  scanStatus("No se pudo abrir la cámara. Puedes escribir el código de barras abajo.");
  scan.code.focus();
}

const scanCanvas = document.createElement("canvas");
const scanCtx = scanCanvas.getContext("2d", { willReadFrequently: true });

// Recorta el fotograma a la zona visible del visor (object-fit: cover) y estira el contraste en grises: las cajas
// con barras marrones sobre fondo crema apenas se distinguen sin esto.
function captureScanCanvas() {
  const video = scan.video;
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const boxRatio = (scan.stage.clientWidth || vw) / (scan.stage.clientHeight || vh);
  let visibleW = vw;
  let visibleH = vh;
  if (vw / vh > boxRatio) visibleW = vh * boxRatio;
  else visibleH = vw / boxRatio;
  const cropW = visibleW * 0.85;
  const cropH = visibleH * 0.75;
  const cw = 640;
  const ch = Math.max(1, Math.round((cw * cropH) / cropW));
  scanCanvas.width = cw;
  scanCanvas.height = ch;
  scanCtx.drawImage(video, (vw - cropW) / 2, (vh - cropH) / 2, cropW, cropH, 0, 0, cw, ch);
  const img = scanCtx.getImageData(0, 0, cw, ch);
  const d = img.data;
  let mn = 255;
  let mx = 0;
  for (let i = 0; i < d.length; i += 4) {
    const g = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    if (g < mn) mn = g;
    if (g > mx) mx = g;
  }
  const span = Math.max(1, mx - mn);
  for (let i = 0; i < d.length; i += 4) {
    const g = ((((d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8) - mn) * 255) / span;
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  scanCtx.putImageData(img, 0, 0);
  return scanCanvas;
}

function detectWithNative(detector) {
  const tick = async () => {
    if (!scanLoop) return;
    try {
      const canvas = captureScanCanvas();
      let found = canvas ? await detector.detect(canvas) : [];
      if (!found.length) found = await detector.detect(scan.video);
      if (found.length && scanLoop && (await acceptCameraRead(found[0].rawValue))) return;
    } catch (e) { /* fotograma sin código: seguimos */ }
    scanTimer = setTimeout(() => { scanFrame = requestAnimationFrame(tick); }, 150);
  };
  scanFrame = requestAnimationFrame(tick);
}

async function detectWithZxing() {
  try {
    const ZXing = await loadZxing();
    const formats = [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.EAN_8, ZXing.BarcodeFormat.UPC_A, ZXing.BarcodeFormat.UPC_E];
    const hints = new Map([[ZXing.DecodeHintType.POSSIBLE_FORMATS, formats], [ZXing.DecodeHintType.TRY_HARDER, true]]);
    const reader = new ZXing.MultiFormatReader();
    reader.setHints(hints);
    zxingReader = reader;
    const tick = async () => {
      if (!scanLoop) return;
      try {
        const canvas = captureScanCanvas();
        if (canvas) {
          const bitmap = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(canvas)));
          const result = reader.decodeWithState(bitmap);
          if (result && (await acceptCameraRead(result.getText()))) return;
        }
      } catch (e) { /* sin código en este fotograma */ } finally {
        reader.reset();
      }
      scanTimer = setTimeout(() => { scanFrame = requestAnimationFrame(tick); }, 150);
    };
    scanFrame = requestAnimationFrame(tick);
  } catch (e) {
    cameraFailed();
  }
}

async function startScannerCamera() {
  scan.stage.hidden = false;
  scanStatus("Apunta al código de barras…");
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return cameraFailed();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch (e) {
    return cameraFailed();
  }
  if (!scan.dialog.open) {
    for (const track of stream.getTracks()) track.stop();
    return;
  }
  const track = stream.getVideoTracks()[0];
  const capabilities = track && track.getCapabilities ? track.getCapabilities() : null;
  if (capabilities && capabilities.focusMode && capabilities.focusMode.includes("continuous")) {
    track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
  }
  scan.video.srcObject = stream;
  try { await scan.video.play(); } catch (e) { /* autoplay ya activo */ }
  await new Promise((resolve) => setTimeout(resolve, 350));
  if (!scan.dialog.open || scan.video.srcObject !== stream) return;
  scanLoop = true;
  const detector = await nativeDetector();
  if (detector) detectWithNative(detector);
  else await detectWithZxing();
}

function openScanner() {
  clearScanResult();
  scanStatus("");
  scan.code.value = "";
  scanBusy = false;
  resetCameraConsensus();
  document.body.classList.add("shop-locked");
  scan.dialog.showModal();
  startScannerCamera();
}

function closeScannerThen(next) {
  scan.dialog.addEventListener("close", next, { once: true });
  scan.dialog.close();
}

function findLocalProduct(code) {
  for (const p of products) {
    if (p.code === code) return { product: p, index: 0 };
    const index = (p.variants || []).findIndex((v) => v.code === code);
    if (index >= 0) return { product: p, index };
  }
  return null;
}

function scanButton(label, cls, onClick) {
  const button = el("button", cls, label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

function scanAgain() {
  resetCameraConsensus();
  clearScanResult();
  scanStatus("");
  scan.code.value = "";
  startScannerCamera();
}

function proposeFromScan(code, data) {
  const product = [data && data.name, data && data.brand ? `(${data.brand})` : ""].filter(Boolean).join(" ").slice(0, 200);
  const message = [`EAN: ${code}`, data && data.ingredients ? `Ingredientes: ${data.ingredients}` : ""].filter(Boolean).join("\n");
  const url = data ? safeUrl(data.storeUrl) || safeUrl(data.offUrl) || "" : "";
  closeScannerThen(() => openSuggest("add", { product, store: (data && data.store) || "", url, message }));
}

function showScanResult(nodes) {
  scanStatus("");
  scan.stage.hidden = true;
  scan.result.replaceChildren(...nodes);
  scan.result.hidden = false;
}

function renderScanMessage(code, message, data) {
  showScanResult([
    el("p", "shop-scan-note", message),
    el("div", "shop-scan-actions"),
  ]);
  const actions = scan.result.lastChild;
  actions.append(scanButton("Proponerlo a mano →", "shop-btn shop-btn--solid shop-btn--small", () => proposeFromScan(code, data)),
    scanButton("Escanear otro", "shop-btn shop-btn--small", scanAgain));
}

function renderScanResult(code, data) {
  if (!data.found || data.verdict === "unknown") {
    const text = data.found
      ? "Código encontrado, pero sin ingredientes registrados."
      : `No encontramos los ingredientes de este código (${code}) en Open Food Facts.`;
    return renderScanMessage(code, text, data.found ? data : null);
  }
  const avoid = data.verdict === "avoid";
  const nodes = [el("span", `shop-scan-badge ${avoid ? "shop-scan-badge--avoid" : "shop-scan-badge--ok"}`,
    avoid ? "No pasa el filtro" : "Pinta bien · no está aún en la guía")];
  nodes.push(el("h3", "shop-scan-title", data.name || `Código ${code}`));
  const byline = [data.brand, data.quantity, data.store].filter(Boolean).join(" · ");
  if (byline) nodes.push(el("p", "shop-dialog-by", byline));
  if (avoid) {
    const list = el("ul", "shop-scan-flags");
    for (const flag of data.flags || []) list.append(el("li", null, flag));
    nodes.push(list);
  }
  if (data.ingredients) {
    const box = el("div", "shop-dialog-ing");
    box.append(el("p", null, data.ingredients));
    nodes.push(box);
  }
  const link = safeUrl(data.storeUrl) || safeUrl(data.offUrl);
  if (link) {
    const a = el("a", "shop-off-link", safeUrl(data.storeUrl) ? "Ver en la tienda ↗" : "Open Food Facts ↗");
    a.href = link;
    a.target = "_blank";
    a.rel = "noopener";
    nodes.push(a);
  }
  const actions = el("div", "shop-scan-actions");
  if (avoid) {
    actions.append(scanButton("Escanear otro", "shop-btn shop-btn--small", scanAgain),
      scanButton("¿Cambió la etiqueta? Proponer", "shop-clear", () => proposeFromScan(code, data)));
  } else {
    actions.append(scanButton("Proponer para la guía →", "shop-btn shop-btn--solid shop-btn--small", () => proposeFromScan(code, data)),
      scanButton("Escanear otro", "shop-btn shop-btn--small", scanAgain));
  }
  nodes.push(actions);
  showScanResult(nodes);
}

async function handleScannedCode(raw) {
  if (scanBusy) return false;
  const code = String(raw || "").replace(/[\s-]/g, "");
  scan.code.value = code;
  if (!/^\d{8,14}$/.test(code)) {
    scanStatus("Ese código no parece un EAN (8 a 14 dígitos).");
    return false;
  }
  scanBusy = true;
  stopScannerCamera();
  const local = findLocalProduct(code);
  if (local) {
    scanBusy = false;
    closeScannerThen(() => openDialog(local.product, local.index));
    return true;
  }
  scan.stage.hidden = true;
  clearScanResult();
  scanStatus(`Buscando código ${code}…`);
  try {
    const response = await fetch(`/api/barcode/${code}`);
    if (response.status === 429) renderScanMessage(code, "Has consultado muchos códigos seguidos. Prueba dentro de un rato o proponlo a mano.", null);
    else if (!response.ok) renderScanMessage(code, "No se ha podido consultar el código ahora mismo. Inténtalo de nuevo o proponlo a mano.", null);
    else renderScanResult(code, await response.json());
  } catch (e) {
    renderScanMessage(code, "No se ha podido consultar el código ahora mismo. Inténtalo de nuevo o proponlo a mano.", null);
  } finally {
    scanBusy = false;
  }
  return true;
}

document.getElementById("shop-scan-open").addEventListener("click", openScanner);
document.getElementById("sg-scan-btn").addEventListener("click", () => {
  suggest.dialog.addEventListener("close", openScanner, { once: true });
  suggest.dialog.close();
});
document.getElementById("shop-scan-close").addEventListener("click", () => scan.dialog.close());
scan.dialog.addEventListener("click", (e) => { if (e.target === scan.dialog) scan.dialog.close(); });
scan.dialog.addEventListener("close", () => {
  stopScannerCamera();
  document.body.classList.remove("shop-locked");
});
scan.form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!scan.code.value.trim()) {
    scanStatus("Escribe el código (8–14 dígitos) o apunta la cámara.");
    scan.code.focus();
    return;
  }
  handleScannedCode(scan.code.value);
});

els.dialogClose.addEventListener("click", () => els.dialog.close());
els.dialog.addEventListener("click", (e) => { if (e.target === els.dialog) els.dialog.close(); });
els.dialog.addEventListener("close", () => document.body.classList.remove("shop-locked"));

// --- Filtros y lista ------------------------------------------------------------------------------------------

function hasFilters() {
  return Boolean(filters.cat || filters.super || filters.nivel || filters.q);
}

function updateUrl() {
  const params = new URLSearchParams();
  if (filters.cat) params.set("cat", filters.cat);
  if (filters.super) params.set("super", filters.super);
  if (filters.nivel) params.set("nivel", filters.nivel);
  if (filters.q) params.set("q", filters.q);
  const query = params.toString();
  history.replaceState(null, "", query ? `/productos?${query}` : "/productos");
}

function renderChunk() {
  const next = filtered.slice(shown, shown + PAGE_SIZE);
  const fragment = document.createDocumentFragment();
  for (const p of next) fragment.append(buildCard(p));
  els.grid.append(fragment);
  shown += next.length;
  const left = filtered.length - shown;
  els.more.hidden = left <= 0;
  els.more.textContent = `Mostrar más (quedan ${left})`;
}

const ANTI_PEAT = /\b(margarina|girasol|colza|nabina|canola|aceite de soja|aceite de maiz|aceite de semillas|semillas|palma|palmiste|leche de soja|bebida de soja|soja|tofu|seitan|tempeh|edamame|leche de avena|bebida de avena|leche de almendra|bebida vegetal|avena|sardina|sardinas|salmon|caballa|boqueron|boquerones|anchoa|anchoas|omega ?3|aceite de pescado|coca ?cola zero|zero|edulcorante|aspartamo|sucralosa|sacarina|stevia|estevia|eritritol|maltitol|monster|sugarfree|nuez|nueces|pipas|chia|lino|sesamo|cacahuete|crema de cacahuete|frutos secos|almendras|pistachos|donut|donuts|bollycao|oreo|nutella|nocilla|doritos|pringles|cheetos|phoskito|pantera rosa|galletas maria|lenteja|lentejas|garbanzo|garbanzos|alubia|alubias|hummus|legumbre|legumbres|fabada|cocido)\b/;

function renderBro(show) {
  if (!show) {
    els.bro.hidden = true;
    els.bro.replaceChildren();
    return;
  }
  const img = document.createElement("img");
  img.src = "/img/bro.webp";
  img.alt = "";
  img.loading = "lazy";
  els.bro.replaceChildren(img, el("p", null, "Bro..."));
  els.bro.hidden = false;
}

function applyFilters() {
  const scores = new Map();
  filtered = products.filter((p) => {
    if ((filters.cat && p.category.id !== filters.cat) || (filters.super && !(p.stores || []).includes(filters.super))
      || (filters.nivel && p.tier !== "limpio")) return false;
    if (!filters.q) return true;
    const score = searchScore(p.idx, filters.q);
    if (score === null) return false;
    scores.set(p, score);
    return true;
  });
  if (filters.q) filtered.sort((a, b) => scores.get(b) - scores.get(a) || tierOrder(a) - tierOrder(b));
  else if (!filters.cat) filtered.sort((a, b) => tierOrder(a) - tierOrder(b));

  els.grid.replaceChildren();
  shown = 0;
  renderChunk();

  els.count.textContent = filtered.length === 1 ? "1 producto" : `${filtered.length} productos`;
  els.clear.hidden = !hasFilters();
  const bro = !filtered.length && Boolean(filters.q) && ANTI_PEAT.test(normalize(filters.q));
  renderBro(bro);
  els.status.hidden = filtered.length > 0 || bro;
  if (!filtered.length) els.status.textContent = "Ningún producto coincide con estos filtros. Prueba a quitar alguno.";

  const category = catalog.categories.find((c) => c.id === filters.cat);
  els.sectionTitle.textContent = category ? category.name : "Todos los productos";
  const hasDiscard = Boolean(category && category.discard_summary);
  els.discard.hidden = !hasDiscard;
  if (hasDiscard) els.discardText.textContent = category.discard_summary;

  for (const button of els.cats.children) button.setAttribute("aria-pressed", String(button.dataset.cat === filters.cat));
  els.tierAll.setAttribute("aria-pressed", String(!filters.nivel));
  els.tierLimpio.setAttribute("aria-pressed", String(Boolean(filters.nivel)));
  if (els.store.value !== filters.super) els.store.value = filters.super;
  if (els.q.value !== filters.q) els.q.value = filters.q;
  updateUrl();
}

function catButton(label, count, id) {
  const b = el("button", "shop-cat");
  b.type = "button";
  b.dataset.cat = id;
  b.append(el("span", null, label), el("span", "shop-cat-n", String(count)));
  return b;
}

function buildControls() {
  els.cats.append(catButton("Todas", products.length, ""));
  for (const c of catalog.categories) els.cats.append(catButton(c.name, c.products.length, c.id));
  els.cats.addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    filters.cat = button.dataset.cat;
    applyFilters();
  });

  const counts = new Map();
  for (const p of products) for (const s of p.stores || []) counts.set(s, (counts.get(s) || 0) + 1);
  for (const s of catalog.stores) {
    if (s === "raypeat.com") continue;
    const option = document.createElement("option");
    option.value = s;
    option.textContent = `${s} (${counts.get(s) || 0})`;
    els.store.append(option);
  }
  els.store.addEventListener("change", () => { filters.super = els.store.value; applyFilters(); });
  els.tierAll.addEventListener("click", () => { filters.nivel = ""; applyFilters(); });
  els.tierLimpio.addEventListener("click", () => { filters.nivel = "limpio"; applyFilters(); });
  els.q.addEventListener("input", () => { filters.q = els.q.value.trim(); applyFilters(); });
  els.clear.addEventListener("click", () => {
    Object.assign(filters, { cat: "", super: "", nivel: "", q: "" });
    applyFilters();
  });
  els.more.addEventListener("click", renderChunk);
}

function readInitialFilters() {
  const params = new URLSearchParams(location.search);
  const cat = params.get("cat") || "";
  filters.cat = catalog.categories.some((c) => c.id === cat) ? cat : "";
  const store = params.get("super") || "";
  filters.super = catalog.stores.includes(store) ? store : "";
  filters.nivel = params.get("nivel") === "limpio" ? "limpio" : "";
  filters.q = (params.get("q") || "").slice(0, 100);
  if (filters.cat) {
    const active = [...els.cats.children].find((b) => b.dataset.cat === filters.cat);
    if (active) active.scrollIntoView({ inline: "center", block: "nearest" });
  }
}

async function init() {
  try {
    const response = await fetch("/productos/catalogo-es.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    catalog = await response.json();
  } catch (error) {
    els.status.textContent = "No se ha podido cargar el catálogo. Recarga la página en un momento.";
    return;
  }
  for (const category of catalog.categories) {
    for (const p of category.products) {
      const item = { ...p, category };
      item.idx = buildSearchIndex(withVariantText(item));
      products.push(item);
    }
  }
  for (const name of [...catalog.stores.filter((s) => s !== "Varios supermercados"), "Otro"]) {
    const option = document.createElement("option");
    option.value = name;
    suggest.stores.append(option);
  }
  buildControls();
  readInitialFilters();
  applyFilters();
}

init();

const shopSidebar = document.querySelector(".shop-sidebar");
const desktopLayout = window.matchMedia("(min-width: 960px)");
let sidebarTopFrame = 0;

function updateSidebarTop() {
  sidebarTopFrame = 0;
  if (!shopSidebar) return;
  if (!desktopLayout.matches) {
    shopSidebar.style.removeProperty("--shop-sidebar-top");
    return;
  }
  const top = Math.min(Math.max(16, Math.round(shopSidebar.getBoundingClientRect().top)), Math.max(16, window.innerHeight - 220));
  shopSidebar.style.setProperty("--shop-sidebar-top", `${top}px`);
}

function scheduleSidebarTop() {
  if (!sidebarTopFrame) sidebarTopFrame = requestAnimationFrame(updateSidebarTop);
}

window.addEventListener("scroll", scheduleSidebarTop, { passive: true });
window.addEventListener("resize", scheduleSidebarTop, { passive: true });
desktopLayout.addEventListener("change", scheduleSidebarTop);
scheduleSidebarTop();
