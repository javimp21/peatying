// Guía de productos (/productos): carga el catálogo y pinta la estantería con filtros, buscador, paginación y ficha de detalle.
// Todo el contenido del JSON se escribe con textContent (nunca innerHTML) y los enlaces solo se aceptan si empiezan
// por https://; las fotos, también si son propias (/productos/img/).
const PAGE_SIZE = 48;
const MAX_STORES_ON_CARD = 2;
const EN = document.documentElement.lang === "en";
const BASE_PATH = EN ? "/en/products" : "/productos";
const CAT_EN = {"natas-mantequilla": "Cream & butter", "leche-yogur": "Yogurt, kefir, shakes & lactose-free", "quesos": "Cheeses", "helados": "Ice cream & sorbets", "conservas-mar": "Canned fish & seafood", "jamon-embutidos": "Ham & cured meats", "carnes": "Organic & sulfite-free meats", "zumos": "Juices", "refrescos": "Soft drinks", "chocolate-miel-mermeladas": "Chocolate, honey & jams", "galletas-dulces": "Biscuits, sweets & snacks", "congelados": "Frozen foods", "platos-preparados": "Ready meals", "gazpachos-caldos": "Gazpachos, broths & sides", "salsas": "Sauces", "pan-tortillas": "Bread & tortillas", "despensa-amazon": "Pantry & supplements (Amazon)", "libros": "Books"};
const CAT_DISCARD_EN = {"natas-mantequilla": "We exclude creams with carrageenan (E-407), gums, emulsifiers or starches, and any margarine or vegetable-oil blend.", "leche-yogur": "Plain milk is just milk almost anywhere; here we list yogurts, kefirs, shakes and lactose-free milks without gums, carrageenan (E-407), phosphates, sweeteners or modified starch (we exclude plant drinks and most commercial shakes).", "quesos": "We exclude cheeses with preservatives (sorbate E-202, natamycin, nitrates, lysozyme), anti-caking agents (starch/cellulose), melting salts (phosphates), gums or vegetable oils.", "helados": "We exclude ice creams with gums (guar, locust bean, xanthan, carrageenan), E-471, palm oil or seed oils. As a practical exception, \"Acceptable\" includes a classic flavour with soy lecithin at the end.", "conservas-mar": "Low in PUFA (fresh, frozen or canned): lean white fish (hake, cod, monkfish, sea bass, sea bream, sole) and shellfish/molluscs (oysters, mussels, clams, cockles, shrimp, octopus, squid). High in PUFA (limit heavily): fatty blue fish (salmon, sardines, mackerel, anchovies, herring). In cans: choose in brine/water or olive oil (drained), excluding sunflower, soy or unspecified vegetable oil, sauces with gums, MSG (E-621) or EDTA.", "jamon-embutidos": "Lower PUFA: cured beef (cecina) is the lowest; for pork, favour acorn-fed jamón (de bellota) or mangalica, and trim excess fat on conventional white pork. On the label: just meat and salt (plus natural spices); we exclude nitrites/nitrates (E-250, E-251, E-252), phosphates, carrageenan (E-407), dextrose/sugar, soy, starches and smoke flavourings.", "carnes": "Low in PUFA (favour): ruminants (beef, lamb and goat), ideally grass-fed, collagen-rich cuts (shank, cheek, oxtail, ossobuco, soup bones) and weekly liver. High in PUFA (limit or pick lean): pork, chicken, turkey and duck. On the label: any plain fresh cut works; here we list organic meats and burgers/mince without sulfites (E-221), avoiding \"burger meat\", marinades and roasts with sunflower oil, phosphates or nitrites.", "zumos": "For orange juice any 100 % freshly squeezed one will do, so we show one per chain and make room for mandarin, apple, grape, pear, pineapple and grapefruit. We exclude nectars with sugar or sweeteners, gums, preservatives and iron or oil enrichments.", "refrescos": "We exclude soft drinks with artificial sweeteners, glucose-fructose syrup, gums and preservatives such as benzoate or sorbate.", "chocolate-miel-mermeladas": "We exclude chocolates with palm or seed oils, soy lecithin, artificial flavours and jams with glucose-fructose syrup, gums or preservatives.", "galletas-dulces": "We exclude baked goods, biscuits and fried snacks with palm, sunflower (including high oleic) or rapeseed oil, glucose-fructose syrup, soy flour, emulsifiers (E-471/472/481), gums or preservatives. We favour pure-butter biscuits and snacks fried only in virgin olive oil.", "congelados": "Favour lean white fish, fruit and vegetables with no added ingredients. We exclude pre-fried or breaded frozen foods (almost all fries and croquettes use sunflower or rapeseed oil), sauces with gums or modified starch, phosphates (E-450/451/452) or sulfites (E-223) in fish and seafood, and preservatives.", "platos-preparados": "We exclude ready meals with sunflower, rapeseed or palm oil, modified starches, gums, glutamate (E-621), yeast extract, nitrites, preservatives, seaweed or fatty pork cuts with legumes.", "gazpachos-caldos": "We exclude gazpachos, salmorejos, broths and sides with sunflower, rapeseed or palm oil, yeast extract, glutamate (E-621), modified starches, gums or preservatives.", "salsas": "We exclude sauces with seed oils, modified starches, gums, added sugars or flavour enhancers.", "pan-tortillas": "We exclude tortillas, wraps, pizza doughs, pita breads and flatbreads with sunflower, rapeseed or palm oil, gums (guar, xanthan, cellulose), preservatives (E-202, E-282) or soy lecithin. In this very industrial category we include an \"Acceptable\" option without seed oils or preservatives.", "despensa-amazon": "", "libros": ""};
const CAT_GUIDE = {"carnes": {"es": {"title": "Guía para comprar carne", "items": [["Bajas en PUFA (priorizar):", "rumiantes —ternera/vacuno, cordero y cabra— porque su rumen satura la grasa del pienso (mejor aún de pasto). Ideales los cortes ricos en colágeno (morcillo, carrillada, rabo, ossobuco, huesos de caldo) y una ración semanal de hígado."], ["Altas en PUFA (limitar o elegir magro):", "cerdo, pollo, pavo y pato; acumulan en su grasa los aceites de maíz y soja del pienso. Si los comes, mejor cortes magros (pechuga sin piel, lomo o solomillo)."], ["En etiqueta:", "cualquier corte fresco sin ingredientes sirve; aquí listamos carnes ecológicas y picadas/hamburguesas sin sulfitos (E-221), evitando «burger meat», marinados y asados con aceite de girasol, fosfatos o nitritos."]]}, "en": {"title": "How to buy meat", "items": [["Low in PUFA (favour):", "ruminants —beef, lamb and goat— as their rumen saturates feed fats (grass-fed is even better). Great picks are collagen-rich cuts (shank, cheek, oxtail, ossobuco, soup bones) plus a weekly serving of liver."], ["High in PUFA (limit or pick lean):", "pork, chicken, turkey and duck accumulate corn and soy oils from feed in their fat; stick to lean cuts (skinless breast, tenderloin/loin)."], ["On the label:", "any plain fresh cut works; here we list organic meats and burgers/mince without sulfites (E-221), avoiding \"burger meat\", marinades and pre-cooked roasts with seed oils, phosphates or nitrites."]]}}, "jamon-embutidos": {"es": {"title": "Guía para comprar jamón y embutidos", "items": [["Menos PUFA:", "la cecina de vacuno es la opción más baja. En cerdo, prioriza jamón de bellota o mangalica; si es cerdo blanco intensivo, mejor retirar el exceso de tocino."], ["En etiqueta:", "solo carne y sal (y especias naturales). Descartamos nitritos/nitratos (E-250, E-251, E-252), fosfatos, carragenanos (E-407), dextrosa/azúcar, soja, almidones y aromas de humo."]]}, "en": {"title": "How to buy ham & cured meats", "items": [["Lower PUFA:", "cured beef (cecina) is the lowest-PUFA choice. For pork, favour acorn-fed jamón (de bellota) or mangalica, and trim excess fat on conventional white pork."], ["On the label:", "just meat and salt (plus natural spices). We exclude nitrites/nitrates (E-250, E-251, E-252), phosphates, carrageenan (E-407), dextrose/sugar, soy, starches and smoke flavourings."]]}}, "conservas-mar": {"es": {"title": "Guía para comprar pescado y marisco", "items": [["Bajos en PUFA (también en fresco o congelado):", "pescado blanco magro (merluza, bacalao, rape, lubina, dorada, lenguado) y marisco/moluscos (ostras, mejillones, almejas, berberechos, gambas, pulpo, calamar), ricos en selenio, yodo, zinc y cobre."], ["Altos en PUFA (limitar mucho):", "pescado azul graso (salmón, sardinas, caballa, boquerón/anchoa, arenque), porque sus omega-3 se oxidan con mucha facilidad."], ["En lata:", "elige al natural o en aceite de oliva (escurrido) y evita aceite de girasol, soja o vegetal sin especificar, salsas con gomas, glutamato (E-621) o EDTA."]]}, "en": {"title": "How to buy fish & seafood", "items": [["Low in PUFA (fresh, frozen or canned):", "lean white fish (hake, cod, monkfish, sea bass, sea bream, sole) and shellfish (oysters, mussels, clams, cockles, shrimp, octopus, squid), rich in selenium, iodine, zinc and copper."], ["High in PUFA (limit heavily):", "fatty blue fish (salmon, sardines, mackerel, anchovies, herring), as their omega-3 fats oxidise very easily."], ["In cans:", "choose in brine/water or olive oil (drained), avoiding sunflower, soy or unspecified vegetable oil, sauces with gums, MSG (E-621) or EDTA."]]}}};
const EN_TEXT = new Map(Object.entries({
  "Limpio": "Clean", "Con matiz": "Minor caveat", "Aceptable": "Acceptable", "Matiz:": "Caveat:", "A tener en cuenta:": "Acceptable:",
  "Ver en tienda ↗": "View in store ↗", "Ver en la tienda ↗": "View in store ↗", "Selección propia": "Our selection",
  "Guardar": "Save", "Guardado ✓": "Saved ✓", "Quitar de mi lista": "Remove from my list", "Guardar en mi lista": "Save to my list",
  "¿Por qué? →": "Why? →", "¿Ya no está o cambió?": "Gone or changed?", "Sigue igual ✓": "Still the same ✓", "Confirmado ✓": "Confirmed ✓",
  "Por qué está aquí": "Why it's here", "Ingredientes": "Ingredients", "Sobre el libro": "About the book",
  "Elige un país o escribe el tuyo.": "Pick a country or type yours.", "Enviando…": "Sending…",
  "Ya registramos un voto desde tu conexión hoy.": "We already counted a vote from your connection today.",
  "No se ha podido enviar. Inténtalo de nuevo.": "Could not send. Please try again.",
  "Producto y marca *": "Product and brand *", "Producto *": "Product *", "Nombre del producto en la guía": "Product name in the guide",
  "Ej.: Queso fresco batido, Hacendado": "e.g. Greek yogurt, Hacendado",
  "Qué lleva en la etiqueta o por qué crees que encaja": "What the label says or why you think it fits",
  "¿Otro supermercado? Escríbelo": "Another supermarket? Type it", "Ej.: Bonpreu, Caprabo, Gadis, Froiz, Hipercor…": "e.g. Bonpreu, Caprabo, Gadis, Froiz, Hipercor…",
  "Zona o comentario (opcional)": "Area or comment (optional)", "Dónde lo usas o qué te gustaría encontrar": "Where you shop or what you would like to find",
  "Detalle (opcional)": "Detail (optional)", "Detalle opcional (ej. ahora lleva aceite de girasol)": "Optional detail (e.g. now contains sunflower oil)",
  "Ingredientes o nota (opcional)": "Ingredients or note (optional)",
  "Enviar propuesta": "Send suggestion", "Pedir supermercado": "Request supermarket", "Enviar aviso": "Send report",
  "Añadir enlace, ingredientes o contacto (opcional)": "Add link, ingredients or contact (optional)",
  "Añadir zona, comentario o contacto (opcional)": "Add area, comment or contact (optional)", "Añadir contacto (opcional)": "Add contact (optional)",
  "Escribe el supermercado.": "Type the supermarket.", "Escribe el producto y la marca.": "Type the product and brand.",
  "Elige un motivo o cuéntame qué pasa con el producto.": "Pick a reason or tell me what is wrong with the product.",
  "El enlace debe empezar por https://": "The link must start with https://",
  "Has enviado varias propuestas seguidas. Prueba de nuevo dentro de un rato.": "You have sent several suggestions in a row. Try again in a while.",
  "¡Gracias! He recibido tu aviso y lo revisaré.": "Thanks! I got your report and will review it.",
  "¡Gracias! He recibido tu propuesta y la revisaré.": "Thanks! I got your suggestion and will review it.",
  "Apunta al código de barras…": "Point the camera at the barcode…",
  "No se pudo abrir la cámara. Puedes escribir el código de barras abajo.": "Couldn't open the camera. You can type the barcode below.",
  "Ese código no parece un EAN (8 a 14 dígitos).": "That doesn't look like a barcode (8 to 14 digits).",
  "Escribe el código (8–14 dígitos) o apunta la cámara.": "Type the barcode (8–14 digits) or point the camera.",
  "No pasa el filtro": "Flagged ingredients found", "Pinta bien · no está aún en la guía": "No major red flags found · not in the guide yet",
  "Código encontrado, pero sin ingredientes registrados.": "Barcode found, but no ingredient list available.",
  "Escanear otro": "Scan another", "¿Cambió la etiqueta? Proponer": "Label changed? Suggest", "Proponer para la guía →": "Suggest this product →",
  "Proponerlo a mano →": "Suggest it manually →",
  "Has consultado muchos códigos seguidos. Prueba dentro de un rato o proponlo a mano.": "You have checked many barcodes in a row. Try again in a while or suggest it manually.",
  "No se ha podido consultar el código ahora mismo. Inténtalo de nuevo o proponlo a mano.": "Could not check the barcode right now. Try again or suggest it manually.",
  "Aceite de semillas o palma": "Seed oil or palm oil", "Carragenanos o gomas espesantes": "Carrageenan or thickening gums",
  "Emulgentes industriales (E-471/472/481 o lecitina de soja)": "Industrial emulsifiers (E-471/472/481 or soy lecithin)",
  "Edulcorantes artificiales o jarabe glucosa-fructosa": "Artificial sweeteners or high-fructose corn syrup",
  "Conservantes, nitritos, fosfatos o glutamato": "Preservatives, nitrites, phosphates or MSG", "Almidón modificado o hierro añadido": "Modified starch or added iron",
  "Copiar lista": "Copy list", "Copiada ✓": "Copied ✓", "Compartir enlace": "Share link", "Enlace copiado ✓": "Link copied ✓", "Vaciar": "Clear",
  "¿Seguro? Pulsa otra vez": "Sure? Click again", "No se pudo copiar": "Couldn't copy", "Añadir a mi lista": "Add to my list", "Ver toda la guía": "See the whole guide",
  "Aún no has guardado productos. Pulsa el marcador en cualquier ficha para montar tu lista de la compra.": "You have not saved any products yet. Tap the bookmark on any item to build your shopping list.",
  "Ningún producto coincide con estos filtros. Prueba a quitar alguno.": "No product matches these filters. Try removing one.",
  "No se ha podido cargar el catálogo. Recarga la página en un momento.": "Could not load the catalog. Reload the page in a moment.",
  "Enlace de afiliado de Amazon.": "Amazon affiliate link.", "Todos los productos": "All products", "Todas": "All", "Cerrar": "Close",
  "Proponer producto": "Suggest product", "+ Proponer producto": "+ Suggest product", "Retirar o corregir": "Remove or fix",
  "Todavía no está en la guía.": "It's not in the guide yet.", "Escanear código": "Scan barcode",
  "¿Echas en falta algún producto aquí?": "Missing a product here?",
  "No se pudo leer esa imagen. Usa JPG, PNG o WebP.": "Couldn't read that image. Use JPG, PNG or WebP.", "Máximo 2 fotos.": "Up to 2 photos.",
  "Quitar foto": "Remove photo",
}));
const EN_AGE = (s) => s.replace(/^hoy$/, "today").replace(/^hace 1 día$/, "1 day ago").replace(/^hace (\d+) días$/, "$1 days ago")
  .replace(/^hace 1 mes$/, "1 month ago").replace(/^hace (\d+) meses$/, "$1 months ago").replace(/^hace 1 año$/, "1 year ago").replace(/^hace (\d+) años$/, "$1 years ago");
const EN_RULES = [
  [/^Ver en (.+) ↗$/, (m) => `View on ${m[1]} ↗`],
  [/^Revisado (.+)$/, (m) => `Reviewed ${EN_AGE(m[1])}`],
  [/^Fuente: (.+?)(?: · Revisado (.+?) \((.+)\))?$/, (m) => `Source: ${m[1].replace("Selección propia", "Our selection").replace("(verificado)", "(verified)")}${m[2] ? ` · Reviewed ${EN_AGE(m[2])} (${m[3]})` : ""}`],
  [/^País pedido: (.+) ✓$/, (m) => `Country requested: ${m[1]} ✓`],
  [/^Buscando código (\d+)…$/, (m) => `Checking barcode ${m[1]}…`],
  [/^Código (\d+)$/, (m) => `Barcode ${m[1]}`],
  [/^No encontramos los ingredientes de este código \((\d+)\) en Open Food Facts\.$/, (m) => `Not found: no ingredients for this barcode (${m[1]}) in Open Food Facts.`],
  [/^Hemos identificado «(.+?)»(?: \((.+?)\))?, pero no tenemos sus ingredientes\. Hazle una foto a la etiqueta para proponerlo\.$/, (m) => `We identified “${m[1]}”${m[2] ? ` (${m[2]})` : ""}, but we don't have its ingredients yet. Take a photo of the label to suggest it.`],
  [/^Mi lista \((\d+) (?:guardado|guardados)\)$/, (m) => `My list (${m[1]} saved)`],
  [/^Lista compartida \((\d+) (?:producto|productos)\)$/, (m) => `Shared list (${m[1]} ${m[1] === "1" ? "product" : "products"})`],
  [/^(\d+) productos?$/, (m) => `${m[1]} ${m[1] === "1" ? "product" : "products"}`],
  [/^Mostrar más \(quedan (\d+)\)$/, (m) => `Show more (${m[1]} left)`],
  [/^(?:\+ )?Proponer «(.+)»$/, (m) => `Suggest “${m[1]}”`],
];

function tr(text) {
  if (!EN || !text) return text;
  const trimmed = text.trim();
  if (!trimmed) return text;
  let out = EN_TEXT.get(trimmed);
  if (out === undefined) {
    for (const [rule, fn] of EN_RULES) {
      const m = rule.exec(trimmed);
      if (m) { out = fn(m); break; }
    }
  }
  return out === undefined ? text : text.replace(trimmed, out);
}

function translateTree(root) {
  if (root.nodeType === Node.TEXT_NODE) {
    const next = tr(root.nodeValue);
    if (next !== root.nodeValue) root.nodeValue = next;
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const next = tr(node.nodeValue);
    if (next !== node.nodeValue) node.nodeValue = next;
  }
  for (const target of [root, ...root.querySelectorAll("[placeholder],[aria-label],[title]")]) {
    for (const name of ["placeholder", "aria-label", "title"]) {
      const value = target.getAttribute && target.getAttribute(name);
      if (value && tr(value) !== value) target.setAttribute(name, tr(value));
    }
  }
}

if (EN) {
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "childList") record.addedNodes.forEach(translateTree);
      else translateTree(record.target);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "aria-label", "title"] });
}

const AMAZON_TAG = "peatying-21";
const SOURCES = { off: "Open Food Facts", mercadona_live: "Mercadona (verificado)", curated: "Selección propia" };

const els = {
  suggestBar: document.getElementById("shop-suggest-bar"),
  cats: document.getElementById("shop-cats"),
  store: document.getElementById("shop-store"),
  tierLimpio: document.getElementById("shop-tier-limpio"),
  q: document.getElementById("shop-q"),
  sort: document.getElementById("shop-sort"),
  listToggle: document.getElementById("shop-list-toggle"),
  listCount: document.getElementById("shop-list-count"),
  listBar: document.getElementById("shop-list-bar"),
  emptyAction: document.getElementById("shop-empty-action"),
  bro: document.getElementById("shop-bro"),
  count: document.getElementById("shop-count"),
  sectionTitle: document.getElementById("shop-section-title"),
  clear: document.getElementById("shop-clear"),
  discard: document.getElementById("shop-discard"),
  status: document.getElementById("shop-status"),
  grid: document.getElementById("shop-grid"),
  more: document.getElementById("shop-more"),
  dialog: document.getElementById("shop-dialog"),
  dialogCat: document.getElementById("shop-dialog-cat"),
  dialogBody: document.getElementById("shop-dialog-body"),
  dialogFoot: document.getElementById("shop-dialog-foot"),
  dialogClose: document.getElementById("shop-dialog-close"),
};

let catalog = null;
let products = [];          // todas las fichas, con su categoría y un texto ya normalizado para buscar
let filtered = [];
let shown = 0;
const filters = { cat: "", super: "", nivel: "", q: "", orden: "", lista: false, sharedList: null };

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
  limpio: { label: "Limpio", order: 0 },
  con_matiz: { label: "Con matiz", order: 1, noteCls: "shop-matiz--matiz" },
  aceptable: { label: "Aceptable", order: 2, noteCls: "shop-matiz--aceptable" },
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
function verdictPanel(kind, label, detail) {
  const panel = el("div", `verdict verdict--${kind}`);
  const icon = el("span", "verdict-icon", { limpio: "✓", con_matiz: "i", aceptable: "i", avoid: "×", unknown: "?", error: "!", reviewed: "i" }[kind]);
  icon.setAttribute("aria-hidden", "true");
  panel.append(icon, el("strong", null, label));
  if (detail) panel.append(el("p", null, detail));
  return panel;
}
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

function amazonAffiliateUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "www.amazon.es" || parsed.hostname === "amazon.es") {
      parsed.searchParams.set("tag", AMAZON_TAG);
      return parsed.toString();
    }
  } catch (e) { /* enlace tal cual */ }
  return url;
}

function externalLink(p) {
  const amazon = safeUrl(p.amazon_url), store = safeUrl(p.store_url), off = safeUrl(p.off_url);
  if (amazon) return { text: "Ver en Amazon ↗", href: amazonAffiliateUrl(amazon), rel: "noopener sponsored", cls: "shop-btn shop-btn--accent", isOff: false, isAffiliate: true };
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
  body.append(top, el("span", "shop-name", p.name));

  const stores = p.stores || [];
  const shownStores = stores.slice(0, MAX_STORES_ON_CARD);
  const meta = el("span", "shop-card-meta");
  const brand = cardBrand(p);
  const description = [p.quantity, brand].filter(Boolean).join(" · ");
  if (description) meta.append(document.createTextNode(description + (shownStores.length ? " · " : "")));
  shownStores.forEach((name, i) => {
    if (i) meta.append(document.createTextNode(" · "));
    meta.append(name === "Amazon" ? el("span", "shop-card-meta--amazon", name) : document.createTextNode(name));
  });
  if (stores.length > MAX_STORES_ON_CARD) meta.append(document.createTextNode(` · +${stores.length - MAX_STORES_ON_CARD}`));
  if (meta.childNodes.length) body.append(meta);
  if ((p.variants || []).length > 1) body.append(el("span", "shop-variants-hint", p.variants.map((v) => v.label).join(" · ")));
  if (tierOf(p).noteCls && p.matiz) body.append(el("span", `shop-matiz ${tierOf(p).noteCls}`, p.matiz));
  const reviewed = filters.orden && p.category.id !== "libros" ? productTimestamp(p, filters.orden) : "";
  if (reviewed) body.append(el("span", "shop-age", `Revisado ${formatAge(reviewed)}`));

  card.append(media, body);
  card.addEventListener("click", () => openDialog(p));
  const save = el("button", "shop-save");
  save.type = "button";
  save.dataset.saveCode = p.code;
  save.append(bookmarkIcon());
  save.setAttribute("aria-pressed", String(savedCodes.has(p.code)));
  save.setAttribute("aria-label", savedCodes.has(p.code) ? "Quitar de mi lista" : "Guardar en mi lista");
  save.addEventListener("click", () => toggleSaved(p.code));
  item.append(card, save);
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
  if (EN) return `In ${p.name}, what concern did Ray Peat have with "${p.matiz}"? How much does it matter in practice?`;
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
function buildCleanWhyPrompt(p) {
  if (!p || (p.category && p.category.id === "libros")) return null;
  const ing = (p.ingredients || "").trim();
  const short = ing.length > 140 ? `${ing.slice(0, 137).trimEnd()}…` : ing;
  if (EN) return short ? `According to Ray Peat, why does “${p.name}” (${short}) fit his ideas?` : `According to Ray Peat, why does “${p.name}” fit his ideas?`;
  return short ? `Según Ray Peat, ¿por qué encaja «${p.name}» (${short}) con sus ideas?` : `Según Ray Peat, ¿por qué encaja «${p.name}» con sus ideas?`;
}

// --- why:end

// --- Ficha de detalle -----------------------------------------------------------------------------------------

const SAVED_KEY = "rp-shop-list";
const confirmedCodes = new Set();
let savedCodes = new Set(readSaved());

function readSaved() {
  try {
    const list = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    return Array.isArray(list) ? list.filter((code) => typeof code === "string") : [];
  } catch (e) {
    return [];
  }
}

function writeSaved() {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify([...savedCodes]));
  } catch (e) { /* sin almacenamiento: la lista dura mientras la página está abierta */ }
}

const codesOf = (p) => [p.code, ...(p.variants || []).map((v) => v.code)];

function productTimestamp(p, mode) {
  const dates = [p.updated, ...(p.variants || []).map((v) => v.updated)].filter(Boolean).sort();
  if (!dates.length) return "";
  return mode === "recientes" ? dates[dates.length - 1] : dates[0];
}

function formatAge(iso) {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  const days = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (days < 1) return "hoy";
  if (days < 30) return days === 1 ? "hace 1 día" : `hace ${days} días`;
  if (days < 365) {
    const months = Math.floor(days / 30);
    return months === 1 ? "hace 1 mes" : `hace ${months} meses`;
  }
  const years = Math.floor(days / 365);
  return years === 1 ? "hace 1 año" : `hace ${years} años`;
}

function bookmarkIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [name, value] of [["viewBox", "0 0 24 24"], ["width", "16"], ["height", "16"], ["aria-hidden", "true"]]) svg.setAttribute(name, value);
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z");
  svg.append(path);
  return svg;
}

function cameraIcon() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [name, value] of [["viewBox", "0 0 24 24"], ["width", "16"], ["height", "16"], ["aria-hidden", "true"], ["fill", "none"], ["stroke", "currentColor"],
    ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"]]) svg.setAttribute(name, value);
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z");
  const circle = document.createElementNS(ns, "circle");
  circle.setAttribute("cx", "12");
  circle.setAttribute("cy", "13");
  circle.setAttribute("r", "4");
  svg.append(path, circle);
  return svg;
}

function syncSaveUI() {
  for (const button of document.querySelectorAll("[data-save-code]")) {
    const on = savedCodes.has(button.dataset.saveCode);
    button.setAttribute("aria-pressed", String(on));
    if (button.classList.contains("shop-save")) button.setAttribute("aria-label", on ? "Quitar de mi lista" : "Guardar en mi lista");
    else button.querySelector("span").textContent = on ? "Guardado ✓" : "Guardar";
  }
  els.listCount.textContent = savedCodes.size ? String(savedCodes.size) : "";
}

const shopEvents = new Set();

function markShopUsed(event = "used") {
  if (shopEvents.has(event)) return;
  try {
    if (new URLSearchParams(location.search).has("interno") || localStorage.getItem("rp-internal") === "1") return;
  } catch (e) { /* sin almacenamiento: se cuenta */ }
  shopEvents.add(event);
  shopEvents.add("used");
  fetch(`/api/visit/shop-action?event=${event}`, { method: "POST", keepalive: true })
    .catch(() => shopEvents.delete(event));
}

function toggleSaved(code) {
  markShopUsed();
  if (savedCodes.has(code)) savedCodes.delete(code);
  else savedCodes.add(code);
  writeSaved();
  syncSaveUI();
  if (filters.lista) applyFilters();
}

function saveButton(code) {
  const button = el("button", "shop-btn shop-btn--small shop-dialog-save");
  button.type = "button";
  button.dataset.saveCode = code;
  button.append(bookmarkIcon(), el("span", null, ""));
  button.addEventListener("click", () => toggleSaved(code));
  return button;
}

function confirmButton(p) {
  const done = confirmedCodes.has(p.code);
  const button = el("button", "shop-clear shop-dialog-confirm", done ? "Confirmado ✓" : "Sigue igual ✓");
  button.type = "button";
  button.disabled = done;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const response = await fetch("/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "product", page: BASE_PATH, product: `[Verificado OK] ${p.name}`.slice(0, 200),
          store: (p.stores || []).join(", ").slice(0, 100), message: "Confirmado sin cambios en etiqueta", website: "",
        }),
      });
      if (response.ok) {
        confirmedCodes.add(p.code);
        button.textContent = "Confirmado ✓";
        return;
      }
    } catch (e) { /* se puede reintentar */ }
    button.disabled = false;
  });
  return button;
}

function openDialog(group, initialVariantIndex = 0, fromScanner = false) {
  markShopUsed();
  els.dialogCat.textContent = group.category.name;
  renderDialogVariant(group, initialVariantIndex, fromScanner);
  document.body.classList.add("shop-locked");
  els.dialog.showModal();
}

function renderDialogVariant(group, variantIndex, fromScanner) {
  const hasVariants = (group.variants || []).length > 1;
  const p = { category: group.category, ...(hasVariants ? group.variants[variantIndex] : group) };
  const body = [];
  const book = p.category.id === "libros";
  if (!book) {
    const verdict = verdictPanel(p.tier, tr(tierOf(p).label), p.matiz || p.motivo);
    const prompt = p.tier === "limpio" ? buildCleanWhyPrompt(p) : buildWhyPrompt(p);
    if (prompt) {
      const why = el("a", "shop-why-link", "¿Por qué? →");
      why.href = `${EN ? "/en" : "/"}?q=${encodeURIComponent(prompt)}`;
      why.rel = "nofollow";
      verdict.append(why);
    }
    body.push(verdict);
  }
  const identity = el("div", "shop-identity");
  const imageUrl = safeImageUrl(p.image);
  if (imageUrl) {
    const photo = el("div", "shop-dialog-photo");
    const img = document.createElement("img");
    img.referrerPolicy = "no-referrer";
    img.alt = "";
    img.addEventListener("error", () => photo.remove());
    img.src = imageUrl;
    photo.append(img);
    identity.append(photo);
  }
  const title = el("h2", null, p.name);
  title.id = "shop-dialog-title";
  const info = el("div", "shop-identity-text");
  info.append(title);
  const byline = [(p.brands || []).join(", "), p.quantity].filter(Boolean).join(" · ");
  if (byline) info.append(el("p", "shop-dialog-by", byline));
  if ((p.stores || []).length) {
    const row = el("div", "shop-stores");
    for (const s of p.stores) row.append(storePill(s));
    info.append(row);
  }
  identity.append(info);
  body.push(identity);
  if (hasVariants) {
    const tabs = el("div", "shop-toggle shop-variant-tabs");
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", "Variantes");
    group.variants.forEach((v, index) => {
      const tab = el("button", null, v.label);
      tab.type = "button";
      tab.setAttribute("aria-pressed", String(index === variantIndex));
      tab.addEventListener("click", () => {
        renderDialogVariant(group, index, fromScanner);
        els.dialogBody.querySelector(".shop-variant-tabs [aria-pressed=true]").focus({ preventScroll: true });
      });
      tabs.append(tab);
    });
    body.push(tabs);
  }
  if (p.motivo && (book || p.matiz)) {
    body.push(el("h3", null, "Por qué está aquí"), el("p", null, p.motivo));
  }
  if (p.ingredients) {
    const box = el("div", "shop-dialog-ing");
    const date = formatDate(p.updated);
    const source = el("small", null, `Fuente: ${SOURCES[p.source] || "Open Food Facts"}${date ? ` · Revisado ${formatAge(p.updated)} (${date})` : ""}`);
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
  const affiliate = externalLink(p);
  if (affiliate && affiliate.isAffiliate) body.push(el("p", "shop-aff-note", "Enlace de afiliado de Amazon."));
  els.dialogBody.replaceChildren(...body);
  els.dialogBody.scrollTop = 0;

  const actions = el("div", "shop-scan-actions");
  const foot = fromScanner ? actions : els.dialogFoot;
  els.dialogFoot.replaceChildren();
  const link = externalLink(p);
  const report = el("button", "shop-clear shop-dialog-report", "¿Ya no está o cambió?");
  report.type = "button";
  report.addEventListener("click", () => {
    els.dialog.addEventListener("close", () => openSuggest("remove", { product: p.name, store: (p.stores || []).join(", ") }), { once: true });
    els.dialog.close();
  });
  foot.append(report);
  if (p.category.id !== "libros") foot.append(confirmButton(p));
  els.dialogFoot.append(saveButton(group.code));
  if (link) {
    const a = el("a", link.cls, link.text);
    a.href = link.href;
    a.target = "_blank";
    a.rel = link.rel;
    foot.append(a);
  }
  if (fromScanner) {
    // Keep the next scan in reach even when the ingredient list is long.
    els.dialogBody.append(actions);
    const next = actionButton("Escanear otro", "shop-btn shop-btn--accent shop-scan-next", () => {
      els.dialog.addEventListener("close", openScanner, { once: true });
      els.dialog.close();
    });
    els.dialogFoot.append(next);
  } else {
    els.dialogFoot.append(actionButton("Cerrar", "shop-btn", () => els.dialog.close()));
  }
  syncSaveUI();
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
  const text = document.getElementById("shop-intl-text");
  if (text) {
    document.getElementById("shop-intl-banner").classList.add("shop-intl-banner--voted");
    document.getElementById("shop-intl-title").textContent = `✓ Vote counted for ${name} — thanks!`;
    text.textContent = "The barcode scanner already works worldwide.";
    document.getElementById("shop-intl-actions").hidden = true;
  }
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
const introVote = document.getElementById("shop-intl-vote");
if (introVote) {
  introVote.addEventListener("click", () => {
    country.open.disabled = false;
    country.open.click();
  });
}
async function quickVote(chosen, buttons) {
  for (const b of buttons) b.disabled = true;
  const text = document.getElementById("shop-intl-text");
  try {
    const response = await fetch("/api/country-votes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ country: chosen, website: "" }),
    });
    if (response.status === 201 || response.status === 204) {
      rememberCountry(chosen);
      markCountryRequested(chosen);
      return;
    }
    if (response.status === 429) {
      text.textContent = "✓ We already counted a vote from your connection today — thanks!";
      document.getElementById("shop-intl-actions").hidden = true;
      return;
    }
  } catch (e) { /* se muestra el error abajo */ }
  for (const b of buttons) b.disabled = false;
  text.textContent = "Couldn't send your vote. Please try again.";
}
const quickButtons = [...document.querySelectorAll("#shop-intl-banner [data-quick-country]")];
for (const button of quickButtons) button.addEventListener("click", () => quickVote(button.dataset.quickCountry, quickButtons));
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
    product: "¿Otro supermercado? Escríbelo", productHint: "Ej.: Bonpreu, Caprabo, Gadis, Froiz, Hipercor…", store: false, url: false,
    message: "Zona o comentario (opcional)", messageHint: "Dónde lo usas o qué te gustaría encontrar", send: "Pedir supermercado",
  },
  remove: {
    product: "Producto *", productHint: "Nombre del producto en la guía", store: true, url: false,
    message: "Detalle (opcional)", messageHint: "Detalle opcional (ej. ahora lleva aceite de girasol)", send: "Enviar aviso",
  },
};
let suggestMode = "add";
const suggestTabs = [...document.querySelectorAll("#sg-tabs button")];

const sgEl = (id) => document.getElementById(id);
const pickedValue = (id) => {
  const pressed = sgEl(id).querySelector('[aria-pressed="true"]');
  return pressed ? pressed.dataset.value : "";
};

function clearPicks(id) {
  for (const button of sgEl(id).children) button.setAttribute("aria-pressed", "false");
}

function wirePicks(id, onPick) {
  sgEl(id).addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    const wasOn = button.getAttribute("aria-pressed") === "true";
    clearPicks(id);
    button.setAttribute("aria-pressed", String(!wasOn));
    if (onPick) onPick(wasOn ? "" : button.dataset.value);
  });
}

wirePicks("sg-store-picks", (value) => { if (value) sgEl("sg-product").value = ""; });
wirePicks("sg-remove-picks");
wirePicks("sg-known-stores", (value) => { if (value) sgEl("sg-store").value = ""; });
sgEl("sg-product").addEventListener("input", () => { if (suggestMode === "store") clearPicks("sg-store-picks"); });
sgEl("sg-store").addEventListener("input", () => clearPicks("sg-known-stores"));

const SUGGEST_TITLES = { add: "Proponer producto", store: "Pedir supermercado", remove: "Retirar o corregir" };

const SUGGEST_SUMMARIES = {
  add: "Añadir enlace, ingredientes o contacto (opcional)",
  store: "Añadir zona, comentario o contacto (opcional)",
  remove: "Añadir contacto (opcional)",
};

const MAX_SUGGEST_PHOTOS = 2;
const PHOTO_MAX_SIDE = 1200;
let suggestPhotos = [];

function renderSuggestPhotos() {
  const list = sgEl("sg-photo-list");
  list.hidden = !suggestPhotos.length;
  list.replaceChildren(...suggestPhotos.map((photo, index) => {
    const item = el("div", "sg-photo");
    const img = document.createElement("img");
    img.src = photo.thumb;
    img.alt = "";
    const remove = el("button", "sg-photo-remove", "×");
    remove.type = "button";
    remove.setAttribute("aria-label", "Quitar foto");
    remove.addEventListener("click", () => {
      suggestPhotos.splice(index, 1);
      renderSuggestPhotos();
    });
    item.append(img, remove);
    return item;
  }));
  sgEl("sg-photo-btn").disabled = suggestPhotos.length >= MAX_SUGGEST_PHOTOS;
}

function resetSuggestPhotos() {
  suggestPhotos = [];
  sgEl("sg-photos").value = "";
  renderSuggestPhotos();
}

function readSuggestPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode"));
      img.onload = () => {
        const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => (blob ? resolve({ blob, thumb: canvas.toDataURL("image/jpeg", 0.7) }) : reject(new Error("blob"))), "image/jpeg", 0.82);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

sgEl("sg-photo-btn").addEventListener("click", () => sgEl("sg-photos").click());
sgEl("sg-photos").addEventListener("change", async () => {
  const files = [...sgEl("sg-photos").files];
  sgEl("sg-photos").value = "";
  suggestStatus("");
  for (const file of files) {
    if (suggestPhotos.length >= MAX_SUGGEST_PHOTOS) {
      suggestStatus("Máximo 2 fotos.");
      break;
    }
    try {
      suggestPhotos.push(await readSuggestPhoto(file));
    } catch (e) {
      suggestStatus("No se pudo leer esa imagen. Usa JPG, PNG o WebP.");
    }
  }
  renderSuggestPhotos();
});

function placeMessage(mode) {
  const wrap = sgEl("sg-message-wrap");
  if (mode === "remove") sgEl("sg-extra").before(wrap);
  else sgEl("sg-url-wrap").after(wrap);
}

function setSuggestMode(mode) {
  suggestMode = mode;
  const cfg = SUGGEST_MODES[mode];
  for (const tab of suggestTabs) tab.setAttribute("aria-pressed", String(tab.dataset.mode === mode));
  document.getElementById("sg-product-label").textContent = cfg.product;
  document.getElementById("sg-product").placeholder = cfg.productHint;
  document.getElementById("sg-store-wrap").hidden = !cfg.store;
  document.getElementById("sg-url-wrap").hidden = !cfg.url;
  document.getElementById("sg-scan-wrap").hidden = mode !== "add";
  sgEl("sg-store-picks").hidden = mode !== "store";
  sgEl("sg-remove-picks").hidden = mode !== "remove";
  placeMessage(mode);
  sgEl("shop-suggest-title").textContent = SUGGEST_TITLES[mode];
  sgEl("sg-photo-wrap").hidden = mode === "store";
  sgEl("sg-extra").querySelector("summary").textContent = SUGGEST_SUMMARIES[mode];
  document.getElementById("sg-message-label").textContent = cfg.message;
  document.getElementById("sg-message").placeholder = cfg.messageHint;
  suggest.send.textContent = cfg.send;
  suggestStatus("");
}

for (const tab of suggestTabs) tab.addEventListener("click", () => setSuggestMode(tab.dataset.mode));

function openSuggest(mode = "add", prefill = null) {
  suggest.form.reset();
  for (const id of ["sg-store-picks", "sg-remove-picks", "sg-known-stores"]) clearPicks(id);
  resetSuggestPhotos();
  sgEl("sg-extra").open = false;
  setSuggestMode(typeof mode === "string" ? mode : "add");
  if (prefill) {
    document.getElementById("sg-product").value = prefill.product;
    const knownChip = [...sgEl("sg-known-stores").children].find((chip) => chip.dataset.value === prefill.store);
    if (knownChip) knownChip.setAttribute("aria-pressed", "true");
    else document.getElementById("sg-store").value = prefill.store || "";
    document.getElementById("sg-url").value = prefill.url || "";
    document.getElementById("sg-message").value = prefill.message || "";
    if (prefill.url || prefill.message) sgEl("sg-extra").open = true;
  }
  document.body.classList.add("shop-locked");
  suggest.dialog.showModal();
  sgEl(suggestMode === "remove" || (prefill && prefill.message) ? "sg-message" : "sg-product").focus();
}

document.getElementById("shop-suggest-open").addEventListener("click", () => openSuggest());
for (const id of ["shop-suggest-close", "shop-suggest-cancel"]) document.getElementById(id).addEventListener("click", () => suggest.dialog.close());
suggest.dialog.addEventListener("click", (e) => { if (e.target === suggest.dialog) suggest.dialog.close(); });
suggest.dialog.addEventListener("close", () => document.body.classList.remove("shop-locked"));
suggest.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const value = (id) => document.getElementById(id).value.trim();
  let productValue = value("sg-product");
  if (suggestMode === "store" && !productValue) productValue = pickedValue("sg-store-picks");
  const url = SUGGEST_MODES[suggestMode].url ? value("sg-url") : "";
  let message = value("sg-message");
  let product = productValue;
  let store = SUGGEST_MODES[suggestMode].store ? value("sg-store") || pickedValue("sg-known-stores") : "";
  const hasPhotos = suggestMode !== "store" && suggestPhotos.length > 0;
  if (productValue.length < 2 && !hasPhotos) return suggestStatus(suggestMode === "store" ? "Escribe el supermercado." : "Escribe el producto y la marca.");
  if (suggestMode === "store") {
    product = `[Supermercado] ${productValue}`;
    store = productValue;
  } else if (suggestMode === "remove") {
    const reason = pickedValue("sg-remove-picks");
    if (!reason && message.length < 3 && !hasPhotos) return suggestStatus("Elige un motivo o cuéntame qué pasa con el producto.");
    if (reason) message = message ? `${reason}: ${message}` : reason;
    product = `[Retirar/corregir] ${productValue || "[Foto]"}`;
  }
  product = product.slice(0, 200);
  if (url && !/^https?:\/\//i.test(url)) return suggestStatus("El enlace debe empezar por https://");
  suggest.send.disabled = true;
  suggestStatus("Enviando…");
  try {
    const fields = {
      kind: "product", page: BASE_PATH, product, store, url,
      message, contact: value("sg-contact"), website: document.getElementById("sg-website").value,
    };
    let request;
    if (hasPhotos) {
      const data = new FormData();
      for (const [name, field] of Object.entries(fields)) if (field) data.append(name, field);
      suggestPhotos.forEach((photo, index) => data.append("photos", photo.blob, `foto-${index + 1}.jpg`));
      request = { method: "POST", body: data };
    } else {
      request = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) };
    }
    const response = await fetch("/api/suggestions", request);
    if (response.status === 429) suggestStatus("Has enviado varias propuestas seguidas. Prueba de nuevo dentro de un rato.");
    else if (!response.ok) suggestStatus("No se ha podido enviar. Inténtalo de nuevo.");
    else {
      suggest.form.reset();
      for (const id of ["sg-store-picks", "sg-remove-picks", "sg-known-stores"]) clearPicks(id);
      resetSuggestPhotos();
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
  label: document.getElementById("shop-label-open"),
  code: document.getElementById("shop-scan-code"),
  result: document.getElementById("shop-scan-result"),
  foot: document.getElementById("shop-scan-foot"),
  body: document.querySelector("#shop-scan-dialog .shop-dialog-body"),
};
const scanPath = BASE_PATH + (EN ? "?scan=1" : "?escanear=1");
const shortcut = document.getElementById("scan-shortcut");
const shortcutHelp = document.getElementById("scan-shortcut-help");
const install = document.getElementById("scan-install");
const installed = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const android = /Android/.test(navigator.userAgent);
document.getElementById("scan-ios").hidden = !ios;
document.getElementById("scan-android").hidden = !android;
shortcut.hidden = installed || (!ios && !android);

// Only offer the native prompt if the browser has made one available.
let installPrompt;
window.addEventListener("beforeinstallprompt", (event) => {
  if (installed) return;
  event.preventDefault();
  installPrompt = event;
  shortcut.hidden = false;
  shortcutHelp.hidden = true;
  install.hidden = false;
});
install.addEventListener("click", async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = null;
  install.hidden = true;
  try {
    await prompt.prompt();
    if ((await prompt.userChoice).outcome === "accepted") {
      shortcut.hidden = true;
      return;
    }
  } catch (e) { /* The browser can withdraw the prompt. */ }
  shortcutHelp.hidden = false;
  shortcut.hidden = !ios && !android;
});
window.addEventListener("appinstalled", () => { shortcut.hidden = true; });

let scanLoop = false;
let scanBusy = false;
let cameraGeneration = 0;
let pendingLookup = null;
let pendingLabel = null;
let firstScannedCode = null;
let scanFrame = 0;
let scanTimer = 0;
let zxingReader = null;
let zxingPromise = null;
let lastCameraCode = "";
let lastCameraAt = 0;
let cameraHits = 0;
let previousCameraCode = "";
let ignorePreviousUntil = 0;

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
  if (code === previousCameraCode && Date.now() < ignorePreviousUntil) return false;
  if (code === lastCameraCode && Date.now() - lastCameraAt < 1500) cameraHits += 1;
  else {
    lastCameraCode = code;
    cameraHits = 1;
  }
  lastCameraAt = Date.now();
  if (cameraHits < 2) return false;
  return handleScannedCode(code, "camera");
}

function scanStatus(message) {
  scan.status.textContent = message;
  scan.status.hidden = !message;
}

function clearScanResult() {
  pendingLabel?.abort();
  pendingLabel = null;
  scan.form.hidden = false;
  scan.label.hidden = false;
  document.getElementById("shop-scan-title").textContent = EN ? "Scan barcode" : "Escanear código de barras";
  scan.result.replaceChildren();
  scan.result.hidden = true;
  scan.foot.hidden = true;
  scan.body.scrollTop = 0;
  shortcutHelp.open = false;
}

function stopScannerCamera() {
  cameraGeneration++;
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
  markShopUsed("camera_failed");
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

function detectWithNative(detector, generation) {
  const tick = async () => {
    if (!scanLoop || generation !== cameraGeneration) return;
    try {
      const canvas = captureScanCanvas();
      let found = canvas ? await detector.detect(canvas) : [];
      if (!found.length && generation === cameraGeneration) found = await detector.detect(scan.video);
      if (found.length && generation === cameraGeneration && (await acceptCameraRead(found[0].rawValue))) return;
    } catch (e) { /* fotograma sin código: seguimos */ }
    if (generation !== cameraGeneration) return;
    scanTimer = setTimeout(() => { scanFrame = requestAnimationFrame(tick); }, 150);
  };
  scanFrame = requestAnimationFrame(tick);
}

async function detectWithZxing(generation) {
  try {
    const ZXing = await loadZxing();
    if (generation !== cameraGeneration) return;
    const formats = [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.EAN_8, ZXing.BarcodeFormat.UPC_A, ZXing.BarcodeFormat.UPC_E];
    const hints = new Map([[ZXing.DecodeHintType.POSSIBLE_FORMATS, formats], [ZXing.DecodeHintType.TRY_HARDER, true]]);
    const reader = new ZXing.MultiFormatReader();
    reader.setHints(hints);
    zxingReader = reader;
    const tick = async () => {
      if (!scanLoop || generation !== cameraGeneration) return;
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
    if (generation === cameraGeneration) cameraFailed();
  }
}

async function startScannerCamera() {
  const generation = ++cameraGeneration;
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
    if (generation === cameraGeneration && scan.dialog.open) cameraFailed();
    return;
  }
  if (!scan.dialog.open || generation !== cameraGeneration) {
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
  if (generation !== cameraGeneration || !scan.dialog.open) return;
  // Give the shopper a moment to move the previous package out of frame.
  ignorePreviousUntil = Date.now() + 1500;
  if (detector) detectWithNative(detector, generation);
  else await detectWithZxing(generation);
}

function openScanner() {
  if (scan.dialog.open) return;
  markShopUsed("opened");
  // A manual Home Screen shortcut saves the current URL, not necessarily the manifest's start_url.
  history.replaceState(null, "", scanPath);
  document.body.classList.add("shop-locked");
  clearScanResult();
  scan.dialog.showModal();
  scanAgain();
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

function actionButton(label, cls, onClick) {
  const button = el("button", cls, label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

function scanAgain() {
  scanBusy = false;
  resetCameraConsensus();
  clearScanResult();
  scan.code.value = "";
  document.getElementById("shop-scan-close").focus({ preventScroll: true });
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
  scan.form.hidden = true;
  scan.label.hidden = true;
  document.getElementById("shop-scan-title").textContent = EN ? "Peatying · Scan result" : "Peatying · Resultado";
  scan.result.replaceChildren(...nodes);
  scan.result.hidden = false;
  scan.foot.hidden = false;
  scan.body.scrollTop = 0;
  scan.foot.querySelector("button").focus({ preventScroll: true });
}

function labelOptions(code, data) {
  const actions = el("div", "label-options");
  const off = data?.labelImage;
  if (off) {
    actions.append(actionButton(EN ? "Read Open Food Facts photo" : "Leer foto de Open Food Facts",
      "shop-btn shop-btn--solid", () => reviewLabel(code, data, off)));
  }
  const input = el("input");
  input.type = "file";
  input.accept = "image/*";
  input.setAttribute("capture", "environment");
  input.hidden = true;
  input.onchange = () => {
    if (input.files[0]) reviewLabel(code, data, input.files[0]);
  };
  actions.append(input, actionButton(EN ? "Photograph ingredients" : "Fotografiar ingredientes",
    `shop-btn label-camera${off ? "" : " shop-btn--solid"}`, () => input.click()),
    actionButton(EN ? "Type or paste ingredients" : "Escribir o pegar ingredientes",
      "shop-clear", () => reviewLabel(code, data)));
  return actions;
}

function reviewLabel(code, data, source = null, initial = "") {
  const form = el("form", "label-review");
  const preview = el("canvas");
  preview.hidden = true;
  preview.setAttribute("aria-label", EN ? "Ingredient photo" : "Foto de los ingredientes");
  const status = el("p", "label-status");
  status.setAttribute("role", "status");
  const text = el("textarea");
  text.id = "label-text";
  text.maxLength = 3000;
  text.rows = 4;
  text.value = initial;
  text.placeholder = EN ? "Type or paste the ingredient list" : "Escribe o pega los ingredientes";
  const heading = el("label", "label-heading", EN ? "Check the full list" : "Revisa la lista completa");
  heading.htmlFor = text.id;
  const confirm = el("input");
  confirm.type = "checkbox";
  const review = el("label", "label-confirm");
  review.append(confirm, EN ? "The text matches the entire ingredient list." : "El texto coincide con todos los ingredientes de la etiqueta.");
  const submit = el("button", "shop-btn shop-btn--solid", EN ? "Check ingredients" : "Comprobar ingredientes");
  submit.type = "submit";
  const update = () => {
    submit.disabled = !confirm.checked || text.disabled || text.value.length > text.maxLength || (text.value.match(/\p{L}/gu) || []).length < 3;
  };
  confirm.onchange = update;
  text.oninput = () => { confirm.checked = false; update(); };
  const retry = actionButton(EN ? "Change photo or input" : "Cambiar foto o método", "shop-clear",
    () => startLabel(code, data));
  form.append(heading, preview, status, text, review, submit,
    el("p", "label-privacy", EN
      ? "Your photo stays here. Only the reviewed text is sent to Peatying, without saving it."
      : "La foto se queda en tu dispositivo. Solo se envía el texto revisado a Peatying, sin guardarlo."), retry);
  showScanResult([form]);
  document.getElementById("shop-scan-title").textContent = EN ? "Peatying · Ingredients" : "Peatying · Ingredientes";
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  const task = new AbortController();
  pendingLabel = task;
  const { signal } = task;
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled || signal.aborted) return;
    const ingredients = text.value.trim();
    submit.disabled = text.disabled = confirm.disabled = true;
    status.textContent = EN ? "Checking…" : "Comprobando…";
    try {
      const response = await fetch("/api/barcode/label", {
        method: "POST", signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ingredients }),
      });
      if (!response.ok) throw new Error("Label check unavailable");
      const result = await response.json();
      if (signal.aborted) return;
      if (!["clean_candidate", "avoid"].includes(result.verdict)) throw new Error("Unknown result");
      renderScanResult(code, { ...result, found: true, ingredients, name: data?.name }, true);
      markShopUsed("label_useful");
    } catch (e) {
      if (signal.aborted) return;
      text.disabled = confirm.disabled = false;
      update();
      status.textContent = EN ? "Could not check. Please try again later." : "No se ha podido comprobar. Prueba de nuevo en un rato.";
      markShopUsed("error");
    }
  };
  update();
  if (!source) {
    text.focus({ preventScroll: true });
    return;
  }
  text.disabled = confirm.disabled = true;
  status.textContent = EN ? "Loading the reader on your device…" : "Cargando el lector en tu dispositivo…";
  const timer = setTimeout(() => {
    task.abort();
    reviewLabel(code, data);
    scan.result.querySelector(".label-status").textContent = EN ? "Reader timed out. Enter the text manually." : "La lectura ha tardado demasiado. Escribe los ingredientes.";
  }, 45000);
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  import("/label-reader.js").then(({ readPhoto }) => {
    if (signal.aborted) return;
    const lang = typeof source === "string" ? source.match(/ingredients_(en|es)\./)?.[1] : null;
    return readPhoto(source, preview, (lang || document.documentElement.lang) === "en" ? "eng" : "spa", signal,
      (progress) => { status.textContent = `${EN ? "Reading" : "Leyendo"}… ${progress}%`; });
  }).then((result) => {
    if (signal.aborted) return;
    if (!result?.text) throw new Error("Empty label");
    text.value = result.text;
    status.textContent = result.text.length > text.maxLength
      ? (EN ? "Keep only the ingredients (3,000 characters max)." : "Deja solo los ingredientes (máximo 3000 caracteres).")
      : result.confidence < 75
        ? (EN ? "Unclear photo. Correct the text or retake it." : "Foto poco clara. Corrige el texto o repite la foto.")
        : (EN ? "Correct any mistakes before checking." : "Corrige los errores antes de comprobar.");
  }).catch(() => {
    if (!signal.aborted) status.textContent = EN ? "Couldn't read the photo. Try another or enter the text."
      : "No se ha podido leer la foto. Prueba con otra o escribe el texto.";
  }).finally(() => {
    clearTimeout(timer);
    if (!signal.aborted) text.disabled = confirm.disabled = false;
  });
}

function startLabel(code, data) {
  pendingLabel?.abort();
  stopScannerCamera();
  markShopUsed("attempted");
  showScanResult([
    el("strong", "label-heading", EN ? "Read ingredients" : "Leer ingredientes"),
    el("p", null, EN ? "Frame the entire list in good light. The photo stays on your device."
      : "Encuadra toda la lista con buena luz. La foto se queda en tu dispositivo."),
    labelOptions(code, data),
  ]);
}

function renderScanMessage(code, message, data, error = true) {
  const title = error ? (EN ? "Could not check" : "No se pudo comprobar")
    : (EN ? "Not enough information" : "Faltan datos");
  showScanResult([
    verdictPanel(error ? "error" : "unknown", title, tr(message)),
    labelOptions(code, data),
    actionButton(EN ? `Edit barcode ${code}` : `Editar código ${code}`, "shop-clear", () => {
      clearScanResult();
      scan.code.focus();
      scan.code.select();
    }),
    actionButton("Proponerlo a mano →", "shop-clear", () => proposeFromScan(code, data)),
  ]);
}

function renderScanResult(code, data, reviewed = false) {
  if (!data.found || !["avoid", "clean_candidate"].includes(data.verdict)) {
    const name = data.name || code;
    const text = EN ? `No ingredients available for ${name}. Check the label instead.`
      : `No tenemos los ingredientes de ${name}. Puedes comprobar la etiqueta.`;
    return renderScanMessage(code, text, data.found ? data : null, false);
  }
  const avoid = data.verdict === "avoid";
  const panel = avoid
    ? verdictPanel("avoid", EN ? "Doesn't pass the filter" : "No pasa el filtro", EN ? "Flagged by Peatying:" : "Peatying ha detectado:")
    : reviewed ? verdictPanel("reviewed", EN ? "No matches" : "Sin coincidencias", EN
      ? "No flagged ingredients in the text you checked. This is not a verified product."
      : "No hay alertas en el texto que has revisado. No es una ficha verificada.")
    : verdictPanel("limpio", EN ? "Looks good" : "Pinta bien", EN
      ? "No flags in the available ingredients. Not yet reviewed for the guide."
      : "Sin alertas en los ingredientes disponibles. Aún no lo hemos revisado para la guía.");
  if (avoid) {
    const list = el("ul", "shop-scan-flags");
    const reasons = data.matches?.length ? data.matches : data.flags;
    for (const reason of reasons || []) list.append(el("li", null, reason));
    panel.append(list);
  }
  const nodes = [panel];
  nodes.push(el("h3", "shop-scan-title", data.name || (reviewed
    ? (EN ? "Your label" : "Tu etiqueta") : `Código ${code}`)));
  if (reviewed) {
    nodes.push(el("p", "shop-dialog-ing", data.ingredients),
      actionButton(EN ? "Edit ingredients" : "Editar ingredientes", "shop-clear",
        () => reviewLabel(code, data, null, data.ingredients)));
    return showScanResult(nodes);
  }
  const byline = [data.brand, data.quantity, data.store].filter(Boolean).join(" · ");
  if (byline) nodes.push(el("p", "shop-dialog-by", byline));
  if (data.ingredients) {
    const box = el("details", "shop-dialog-ing");
    box.append(el("summary", null, EN ? "Full ingredient list" : "Todos los ingredientes"), el("p", null, data.ingredients));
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
  nodes.push(actionButton(avoid ? "¿Cambió la etiqueta? Proponer" : "Proponer para la guía →",
    "shop-clear", () => proposeFromScan(code, data)));
  showScanResult(nodes);
}

async function handleScannedCode(raw, method = "manual") {
  if (scanBusy) return false;
  const code = String(raw || "").replace(/[\s-]/g, "");
  scan.code.value = code;
  if (!/^\d{8,14}$/.test(code)) {
    scanStatus("Ese código no parece un EAN (8 a 14 dígitos).");
    return false;
  }
  scanBusy = true;
  if (method === "camera") previousCameraCode = code;
  markShopUsed("attempted");
  if (firstScannedCode === null) firstScannedCode = code;
  else if (firstScannedCode !== code) markShopUsed("repeated");
  stopScannerCamera();
  scan.stage.hidden = true;
  clearScanResult();
  scan.label.hidden = true;
  scanStatus(`Buscando código ${code}…`);
  const generation = cameraGeneration;
  await catalogReady;
  if (generation !== cameraGeneration || !scan.dialog.open) return true;
  const local = findLocalProduct(code);
  if (local) {
    scanBusy = false;
    const hit = local.product.variants && local.product.variants[local.index] ? local.product.variants[local.index] : local.product;
    fetch("/api/barcode/hit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, name: hit.name || local.product.name, brand: (local.product.brands || [])[0] || "", store: (local.product.stores || [])[0] || "" }),
      keepalive: true,
    }).catch(() => {});
    closeScannerThen(() => {
      openDialog(local.product, local.index, true);
      markShopUsed(`${method}_useful`);
    });
    return true;
  }
  const request = new AbortController();
  pendingLookup = request;
  try {
    const response = await fetch(`/api/barcode/${code}`, { signal: request.signal });
    if (request.signal.aborted || !scan.dialog.open) return true;
    if (!response.ok) markShopUsed("error");
    if (response.status === 429) renderScanMessage(code, "Has consultado muchos códigos seguidos. Prueba dentro de un rato o proponlo a mano.", null);
    else if (!response.ok) renderScanMessage(code, "No se ha podido consultar el código ahora mismo. Inténtalo de nuevo o proponlo a mano.", null);
    else {
      const data = await response.json();
      if (request.signal.aborted || !scan.dialog.open) return true;
      renderScanResult(code, data);
      markShopUsed(data.found && ["clean_candidate", "avoid"].includes(data.verdict) ? `${method}_useful` : "unresolved");
    }
  } catch (e) {
    if (request.signal.aborted || !scan.dialog.open) return true;
    markShopUsed("error");
    renderScanMessage(code, "No se ha podido consultar el código ahora mismo. Inténtalo de nuevo o proponlo a mano.", null);
  } finally {
    if (pendingLookup === request) {
      pendingLookup = null;
      scanBusy = false;
    }
  }
  return true;
}

document.getElementById("shop-scan-open").addEventListener("click", openScanner);
scan.label.addEventListener("click", () => startLabel(null, null));
scan.foot.querySelector("button").addEventListener("click", scanAgain);
document.getElementById("sg-scan-btn").addEventListener("click", () => {
  suggest.dialog.addEventListener("close", openScanner, { once: true });
  suggest.dialog.close();
});
document.getElementById("shop-scan-close").addEventListener("click", () => scan.dialog.close());
scan.dialog.addEventListener("click", (e) => { if (e.target === scan.dialog) scan.dialog.close(); });
scan.dialog.addEventListener("close", () => {
  pendingLookup?.abort();
  pendingLookup = null;
  stopScannerCamera();
  clearScanResult();
  updateUrl();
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
  return Boolean(filters.cat || filters.super || filters.nivel || filters.q || filters.orden || filters.lista || filters.sharedList);
}

function updateUrl() {
  if (scan.dialog.open) return;
  const params = new URLSearchParams();
  if (filters.cat) params.set("cat", filters.cat);
  if (filters.super) params.set("super", filters.super);
  if (filters.nivel) params.set("nivel", filters.nivel);
  if (filters.q) params.set("q", filters.q);
  if (filters.orden) params.set("orden", filters.orden);
  if (filters.sharedList) params.set("lista", filters.sharedList.join(","));
  else if (filters.lista) params.set("lista", "1");
  const query = params.toString();
  history.replaceState(null, "", query ? `${BASE_PATH}?${query}` : BASE_PATH);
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

function listAction(label, onClick) {
  const button = el("button", "shop-clear shop-list-action", label);
  button.type = "button";
  button.addEventListener("click", () => onClick(button));
  return button;
}

function flash(button, text) {
  const label = button.textContent;
  button.textContent = text;
  setTimeout(() => { button.textContent = label; }, 2000);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) { /* sin permiso de portapapeles: probamos con un campo temporal */ }
  const area = document.createElement("textarea");
  area.value = text;
  area.style.cssText = "position:fixed;opacity:0";
  document.body.append(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
  area.remove();
  return ok;
}

function listText() {
  const groups = new Map();
  for (const p of products) {
    if (!savedCodes.has(p.code)) continue;
    const store = (p.stores || [])[0] || (EN ? "Other" : "Otros");
    if (!groups.has(store)) groups.set(store, []);
    groups.get(store).push(`- ${p.name}${p.quantity ? ` (${p.quantity})` : ""}`);
  }
  return [EN ? "My shopping list · peatying.com/en/products" : "Mi lista de la compra · peatying.com/productos", ...[...groups].map(([store, lines]) => `\n${store}:\n${lines.join("\n")}`)].join("\n");
}

function renderListBar() {
  const bar = els.listBar;
  bar.replaceChildren();
  bar.hidden = !(filters.lista || filters.sharedList);
  if (bar.hidden) return;
  if (!filters.sharedList && !savedCodes.size) {
    bar.hidden = true;
    return;
  }
  if (filters.sharedList) {
    const shared = new Set(filters.sharedList);
    const matches = products.filter((p) => codesOf(p).some((code) => shared.has(code)));
    bar.append(el("span", "shop-list-title", `Lista compartida (${matches.length} ${matches.length === 1 ? "producto" : "productos"})`),
      listAction("Añadir a mi lista", () => {
        for (const p of matches) savedCodes.add(p.code);
        writeSaved();
        Object.assign(filters, { sharedList: null, lista: true });
        applyFilters();
      }),
      listAction("Ver toda la guía", () => {
        Object.assign(filters, { sharedList: null, lista: false });
        applyFilters();
      }));
    return;
  }
  let armed = 0;
  bar.append(el("span", "shop-list-title", `Mi lista (${savedCodes.size} ${savedCodes.size === 1 ? "guardado" : "guardados"})`),
    listAction("Copiar lista", async (button) => flash(button, (await copyText(listText())) ? "Copiada ✓" : "No se pudo copiar")),
    listAction("Compartir enlace", async (button) => {
      const link = `${location.origin}${BASE_PATH}?lista=${[...savedCodes].join(",")}`;
      flash(button, (await copyText(link)) ? "Enlace copiado ✓" : "No se pudo copiar");
    }),
    listAction("Vaciar", (button) => {
      if (!armed) {
        button.textContent = "¿Seguro? Pulsa otra vez";
        armed = setTimeout(() => { armed = 0; button.textContent = "Vaciar"; }, 4000);
        return;
      }
      clearTimeout(armed);
      savedCodes.clear();
      writeSaved();
      applyFilters();
    }));
}

function renderEmptyAction(show) {
  els.emptyAction.replaceChildren();
  els.emptyAction.hidden = !show;
  if (!show) return;
  const button = el("button", "shop-btn shop-btn--small shop-btn--solid shop-btn--icon");
  button.append(cameraIcon(), el("span", null, `Proponer «${filters.q}»`));
  button.type = "button";
  button.addEventListener("click", () => openSuggest("add", { product: filters.q, store: filters.super }));
  const scanButton = el("button", "shop-btn shop-btn--small", "Escanear código");
  scanButton.type = "button";
  scanButton.addEventListener("click", () => openScanner());
  els.emptyAction.append(button, scanButton);
}

function renderSuggestBar(show) {
  els.suggestBar.hidden = !show;
  els.suggestBar.replaceChildren();
  if (!show) return;
  const button = el("button", "shop-btn shop-btn--small shop-btn--icon");
  button.append(cameraIcon(), el("span", null, "Proponer producto"));
  button.type = "button";
  button.addEventListener("click", () => openSuggest("add", { product: filters.q || "", store: filters.super || "" }));
  els.suggestBar.append(el("span", null, "¿Echas en falta algún producto aquí?"), button);
}

function renderCategoryGuide(category) {
  const guide = category && CAT_GUIDE[category.id] ? CAT_GUIDE[category.id][EN ? "en" : "es"] : null;
  const summary = category && category.discard_summary;
  els.discard.hidden = !guide && !summary;
  els.discard.replaceChildren();
  if (guide) {
    const list = el("ul", "shop-guide-list");
    for (const [label, text] of guide.items) {
      const item = el("li");
      item.append(el("strong", null, label), document.createTextNode(` ${text}`));
      list.append(item);
    }
    els.discard.append(el("p", "shop-guide-title", null), list);
    els.discard.firstChild.append(el("strong", null, guide.title));
  } else if (summary) {
    const line = el("p", "shop-discard-line");
    line.append(el("strong", null, EN ? "What we exclude here:" : "Qué descartamos aquí:"), document.createTextNode(` ${summary}`));
    els.discard.append(line);
  }
}

function applyFilters() {
  const scores = new Map();
  const listSet = filters.sharedList ? new Set(filters.sharedList) : filters.lista ? savedCodes : null;
  filtered = products.filter((p) => {
    if (listSet && !codesOf(p).some((code) => listSet.has(code))) return false;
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
  if (filters.orden) {
    filtered.sort((a, b) => {
      const ta = productTimestamp(a, filters.orden);
      const tb = productTimestamp(b, filters.orden);
      return filters.orden === "recientes" ? tb.localeCompare(ta) : ta.localeCompare(tb);
    });
  }

  els.grid.replaceChildren();
  shown = 0;
  renderChunk();

  els.count.textContent = filtered.length === 1 ? "1 producto" : `${filtered.length} productos`;
  els.clear.hidden = !hasFilters();
  const listActive = filters.lista || Boolean(filters.sharedList);
  const bro = !filtered.length && Boolean(filters.q) && !listActive && ANTI_PEAT.test(normalize(filters.q));
  renderBro(bro);
  renderEmptyAction(!filtered.length && Boolean(filters.q) && !bro && !listActive);
  els.status.hidden = filtered.length > 0 || bro;
  if (!filtered.length) {
    els.status.textContent = filters.lista && !savedCodes.size
      ? "Aún no has guardado productos. Pulsa el marcador en cualquier ficha para montar tu lista de la compra."
      : filters.q && !listActive ? "Todavía no está en la guía."
      : "Ningún producto coincide con estos filtros. Prueba a quitar alguno.";
  }
  renderListBar();
  renderSuggestBar(filtered.length > 0 && !listActive && filters.cat !== "libros");

  const category = catalog.categories.find((c) => c.id === filters.cat);
  els.sectionTitle.textContent = category ? category.name : "";
  renderCategoryGuide(category);

  for (const button of els.cats.children) button.setAttribute("aria-pressed", String(button.dataset.cat === filters.cat));
  els.tierLimpio.setAttribute("aria-pressed", String(Boolean(filters.nivel)));
  if (els.store.value !== filters.super) els.store.value = filters.super;
  if (els.q.value !== filters.q) els.q.value = filters.q;
  els.sort.value = filters.orden;
  els.listToggle.setAttribute("aria-pressed", String(listActive));
  syncSaveUI();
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
    markShopUsed();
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
  els.store.addEventListener("change", () => { markShopUsed(); filters.super = els.store.value; applyFilters(); });
  els.tierLimpio.addEventListener("click", () => { markShopUsed(); filters.nivel = filters.nivel ? "" : "limpio"; applyFilters(); });
  els.q.addEventListener("input", () => {
    filters.q = els.q.value.trim();
    if (filters.q.length >= 2) markShopUsed();
    applyFilters();
  });
  els.sort.addEventListener("change", () => { markShopUsed(); filters.orden = els.sort.value; applyFilters(); });
  els.listToggle.addEventListener("click", () => {
    markShopUsed();
    if (filters.sharedList) Object.assign(filters, { sharedList: null, lista: true });
    else filters.lista = !filters.lista;
    applyFilters();
  });
  els.clear.addEventListener("click", () => {
    Object.assign(filters, { cat: "", super: "", nivel: "", q: "", orden: "", lista: false, sharedList: null });
    applyFilters();
  });
  els.more.addEventListener("click", renderChunk);
}

function readInitialFilters(params) {
  const cat = params.get("cat") || "";
  filters.cat = catalog.categories.some((c) => c.id === cat) ? cat : "";
  const store = params.get("super") || "";
  filters.super = catalog.stores.includes(store) ? store : "";
  filters.nivel = params.get("nivel") === "limpio" ? "limpio" : "";
  filters.q = (params.get("q") || "").slice(0, 100);
  filters.orden = ["antiguos", "recientes"].includes(params.get("orden")) ? params.get("orden") : "";
  const list = params.get("lista") || "";
  filters.lista = list === "1";
  const codes = list === "1" ? [] : list.split(",").filter((code) => /^[A-Za-z0-9-]{4,30}$/.test(code)).slice(0, 200);
  filters.sharedList = codes.length ? codes : null;
  if (filters.cat) {
    const active = [...els.cats.children].find((b) => b.dataset.cat === filters.cat);
    if (active) active.scrollIntoView({ inline: "center", block: "nearest" });
  }
}

async function init(query) {
  try {
    const response = await fetch("/productos/catalogo-es.json", { signal: AbortSignal.timeout?.(10000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    catalog = await response.json();
    if (EN) {
      for (const category of catalog.categories) {
        category.name = CAT_EN[category.id] || category.name;
        category.discard_summary = CAT_DISCARD_EN[category.id] || "";
      }
    }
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
  const knownStores = catalog.stores.filter((s) => !["raypeat.com", "Varios supermercados", "Amazon"].includes(s));
  if (catalog.stores.includes("Amazon")) knownStores.push("Amazon");
  for (const name of knownStores) {
    const chip = el("button", "country-pick", name);
    chip.type = "button";
    chip.dataset.value = name;
    chip.setAttribute("aria-pressed", "false");
    sgEl("sg-known-stores").append(chip);
  }
  buildControls();
  readInitialFilters(query);
  const autoVote = query.get("vote") === "1" || query.get("votar") === "1";
  applyFilters();
  if (!autoScan && autoVote && !rememberedCountry()) {
    country.open.click();
  }
  const fab = document.getElementById("shop-scan-fab");
  fab.addEventListener("click", openScanner);
  new IntersectionObserver(([entry]) => { fab.hidden = entry.isIntersecting; }).observe(document.getElementById("shop-scan-open"));
}

const initialQuery = new URLSearchParams(location.search);
const autoScan = initialQuery.get("escanear") === "1" || initialQuery.get("scan") === "1";
const catalogReady = init(initialQuery);
if (autoScan) openScanner();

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
