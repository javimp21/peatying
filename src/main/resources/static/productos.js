// Guía de productos (/productos): carga el catálogo y pinta la estantería con filtros, buscador, paginación y ficha de detalle.
// Todo el contenido del JSON se escribe con textContent (nunca innerHTML) y los enlaces solo se aceptan si empiezan
// por https://; las fotos, también si son propias (/productos/img/).
const PAGE_SIZE = 48;
const MAX_STORES_ON_CARD = 2;
const EN = document.documentElement.lang === "en";
const BASE_PATH = EN ? "/en/products" : "/productos";
const CAT_GUIDE = {
  "carnes": {
    "es": {"title": "Guía para comprar carne", "items": [["Bajas en PUFA (priorizar):", "rumiantes —ternera/vacuno, cordero y cabra— porque su rumen satura la grasa del pienso (mejor aún de pasto). Ideales los cortes ricos en colágeno (morcillo, carrillada, rabo, ossobuco, huesos de caldo) y una ración semanal de hígado."], ["Altas en PUFA (limitar o elegir magro):", "cerdo, pollo, pavo y pato; acumulan en su grasa los aceites de maíz y soja del pienso. Si los comes, mejor cortes magros (pechuga sin piel, lomo o solomillo)."], ["En etiqueta:", "cualquier corte fresco sin ingredientes sirve; aquí listamos carnes ecológicas y picadas/hamburguesas sin sulfitos (E-221), evitando «burger meat», marinados y asados con aceite de girasol, fosfatos o nitritos."]]},
    "en": {"title": "How to buy meat", "items": [["Low in PUFA (favor):", "ruminants —beef, lamb and goat— because their rumen saturates feed fats (grass-fed is even better). Great picks are collagen-rich cuts (shank, cheek, oxtail, ossobuco, soup bones) plus a weekly serving of liver."], ["High in PUFA (limit or pick lean):", "pork, chicken, turkey and duck accumulate corn and soy oils from feed in their fat; stick to lean cuts (skinless breast, tenderloin/loin)."], ["On the label:", "any plain fresh cut works; here we list organic meats and ground beef/burgers without sulfites, marinades, seed oils, phosphates or nitrites."]]},
  },
  "jamon-embutidos": {
    "es": {"title": "Guía para comprar jamón y embutidos", "items": [["Menos PUFA:", "la cecina de vacuno es la opción más baja. En cerdo, prioriza jamón de bellota o mangalica; si es cerdo blanco intensivo, mejor retirar el exceso de tocino."], ["En etiqueta:", "solo carne y sal (y especias naturales). Descartamos nitritos/nitratos (E-250, E-251, E-252), fosfatos, carragenanos (E-407), dextrosa/azúcar, soja, almidones y aromas de humo."]]},
    "en": {"title": "How to buy ham & cured meats", "items": [["Lower PUFA:", "cured beef (bresaola/cecina) is the lowest-PUFA choice. For pork, favor pasture-raised or acorn-fed cured ham, and trim excess fat on conventional pork."], ["On the label:", "just meat and salt (plus natural spices). We exclude nitrites/nitrates, phosphates, carrageenan, dextrose/sugar, soy, starches and smoke flavorings."]]},
  },
  "conservas-mar": {
    "es": {"title": "Guía para comprar pescado y marisco", "items": [["Bajos en PUFA (también en fresco o congelado):", "pescado blanco magro (merluza, bacalao, rape, lubina, dorada, lenguado) y marisco/moluscos (ostras, mejillones, almejas, berberechos, gambas, pulpo, calamar), ricos en selenio, yodo, zinc y cobre."], ["Altos en PUFA (limitar mucho):", "pescado azul graso (salmón, sardinas, caballa, boquerón/anchoa, arenque), porque sus omega-3 se oxidan con mucha facilidad."], ["En lata:", "elige al natural o en aceite de oliva (escurrido) y evita aceite de girasol, soja o vegetal sin especificar, salsas con gomas, glutamato (E-621) o EDTA."]]},
    "en": {"title": "How to buy fish & seafood", "items": [["Low in PUFA (fresh, frozen or canned):", "lean white fish (cod, haddock, pollock, flounder, sole) and shellfish (oysters, mussels, clams, shrimp, octopus, squid), rich in selenium, iodine, zinc and copper."], ["High in PUFA (limit heavily):", "fatty cold-water fish (salmon, sardines, mackerel, anchovies, herring), as their omega-3 fats oxidize very easily."], ["In cans:", "choose packed in water/brine or olive oil (drained), avoiding soybean, sunflower or unspecified vegetable oil, gums, MSG or EDTA."]]},
  },
  "leche-yogur": {
    "es": {"title": "Guía para comprar leche y yogur", "items": [["Lácteos limpios:", "leche, nata y fermentos lácticos sin gomas, carragenanos, almidones ni vitaminas A/D añadidas con aceites vegetales."], ["En yogur y kéfir:", "el natural entero o desnatado suele bastar; en versiones «0%» o «proteína» vigila espesantes como pectina modificada, almidón o edulcorantes."]]},
    "en": {"title": "How to buy milk & yogurt", "items": [["Clean dairy:", "milk, cream and live cultures without gums (guar, xanthan, locust bean), carrageenan, starches or seed-oil vitamin carriers."], ["In yogurt & kefir:", "check labels on low-fat or strained varieties for added thickeners, natural flavors or gums."]]},
  },
};

const T = EN ? {
  clean: "Clean", caveat: "Minor caveat", acceptable: "Acceptable",
  save: "Save", saved: "Saved", saveAdd: "Save to my list", saveRemove: "Remove from my list",
  checkItem: "Mark as in cart", uncheckItem: "Unmark as in cart", uncheckAll: "Uncheck all",
  whyLink: "Why? →", reportChange: "Report a change", stillSame: "Still the same", confirmed: "Confirmed ✓",
  whyHere: "Why it's here", ingredients: "Ingredients", aboutBook: "About the book", variants: "Variants",
  noPhoto: "No photo", viewAmazon: "View on Amazon ↗", viewStore: "View in store ↗", openPrices: "View on Open Prices ↗",
  affNote: "Amazon affiliate link.", seen: "seen", receipt: "receipt", shelfLabel: "shelf label", stockUnknown: "Current stock unknown.",
  allProducts: "All products", allCats: "All", showMore: (n) => `Show more (${n} left)`,
  countProducts: (n) => `${n} ${n === 1 ? "product" : "products"}`,
  myListTitle: (n) => `My list (${n} saved)`, sharedListTitle: (n) => `Shared list (${n} ${n === 1 ? "product" : "products"})`,
  copyList: "Copy list", copied: "Copied ✓", shareLink: "Share link", linkCopied: "Link copied ✓", copyFail: "Couldn't copy",
  clear: "Clear", clearConfirm: "Sure? Click again", addToMyList: "Add to my list", seeWholeGuide: "See the whole guide",
  listEmpty: "You have not saved any products yet. Tap the bookmark on any item to build your shopping list.",
  notInGuideYet: "It's not in the guide yet.", noMatches: "No product matches these filters. Try removing one.",
  catalogError: "Could not load the catalog. Reload the page in a moment.",
  missingHere: "Missing a product here?", suggestProduct: "Suggest product", suggestMissing: (q) => `Suggest “${q}”`, scanBarcode: "Scan barcode",
  countryPickPrompt: "Pick a country or type yours.", sending: "Sending…",
  countryVotedToday: "We already counted a vote from your connection today.",
  quickVoteVotedToday: "✓ We already counted a vote from your connection today — thanks!",
  sendFail: "Could not send. Please try again.",
  countryRequested: (name) => `Country requested: ${name} ✓`,
  voteThanksTitle: (name) => `✓ Vote counted for ${name} — thanks!`,
  voteThanksSub: "The barcode scanner already works worldwide.",
  supermarketsGroup: "Supermarkets", onlineGroup: "Online & brand direct", otherGroup: "Other",
  suggestTitles: { add: "Suggest product", store: "Request supermarket", remove: "Remove or fix" },
  suggestSummaries: { add: "Add link, ingredients or contact (optional)", store: "Add area, comment or contact (optional)", remove: "Add contact (optional)" },
  suggestModes: {
    add: { product: "Product and brand *", productHint: "e.g. Plain Greek yogurt, Chobani", store: true, url: true,
      message: "Ingredients or note (optional)", messageHint: "What the label says or why you think it fits", send: "Send suggestion" },
    store: { product: "Another supermarket? Type it", productHint: "e.g. WinCo Foods, Publix, Meijer…", store: false, url: false,
      message: "Area or comment (optional)", messageHint: "Where you shop or what you would like to find", send: "Request supermarket" },
    remove: { product: "Product *", productHint: "Product name in the guide", store: true, url: false,
      message: "Detail (optional)", messageHint: "Optional detail (e.g. now contains sunflower oil)", send: "Send report" },
  },
  errStoreMissing: "Type the supermarket.", errProductMissing: "Type the product and brand.",
  errRemoveMissing: "Pick a reason or tell me what is wrong with the product.",
  errHttps: "The link must start with https://",
  errSuggestTooMany: "You have sent several suggestions in a row. Try again in a while.",
  okRemove: "Thanks! I got your report and will review it.", okAdd: "Thanks! I got your suggestion and will review it.",
  photoRemove: "Remove photo", photoMax: "Up to 2 photos.", photoBad: "Couldn't read that image. Use JPG, PNG or WebP.",
  scanTitle: "Scan barcode", scanResultTitle: "Peatying · Scan result", scanIngTitle: "Peatying · Ingredients",
  scanPoint: "Point the camera at the barcode…",
  scanNoCamera: "Couldn't open the camera. You can type the barcode below.",
  scanBadCode: "That doesn't look like a barcode (8 to 14 digits).",
  scanNeedCode: "Type the barcode (8–14 digits) or point the camera.",
  scanChecking: (c) => `Checking barcode ${c}…`,
  scanTooMany: "You have checked many barcodes in a row. Try again in a while or suggest it manually.",
  scanError: "Could not check the barcode right now. Try again or suggest it manually.",
  scanCouldNotCheck: "Could not check", scanNotEnough: "Not enough information",
  scanEditCode: (c) => `Edit barcode ${c}`, scanProposeManual: "Suggest it manually →",
  scanAvoidTitle: "Doesn't pass the filter", scanAvoidSub: "Flagged by Peatying:",
  scanReviewedTitle: "No matches", scanReviewedSub: "No flagged ingredients in the text you checked. This is not a verified product.",
  scanCleanTitle: "Looks good", scanCleanSub: "No flags in the available ingredients. Not yet reviewed for the guide.",
  scanYourLabel: "Your label", scanCodeTitle: (c) => `Barcode ${c}`,
  scanEditIng: "Edit ingredients", scanFullIng: "Full ingredient list",
  scanChangedPropose: "Label changed? Suggest", scanProposeGuide: "Suggest this product →",
  scanMissingIng: (n) => `No ingredients available for ${n}. Check the label instead.`,
  scanLabelHeading: "Read ingredients", scanLabelDesc: "Frame the entire list in good light. The photo stays on your device.",
  scanReadOff: "Read Open Food Facts photo", scanPhotoBtn: "Photograph ingredients", scanTypeBtn: "Type or paste ingredients",
  scanPhotoAlt: "Ingredient photo", scanTextareaPh: "Type or paste the ingredient list",
  scanCheckFull: "Check the full list", scanConfirmLabel: "The text matches the entire ingredient list.",
  scanCheckBtn: "Check ingredients", scanRetryBtn: "Change photo or input",
  scanPrivacy: "Your photo stays here. Only the reviewed text is sent to Peatying, without saving it.",
  scanCheckingIng: "Checking…", scanCheckFail: "Could not check. Please try again later.",
  scanLoadingReader: "Loading the reader on your device…", scanTimedOut: "Reader timed out. Enter the text manually.",
  scanReading: (p) => `Reading… ${p}%`, scanMaxLen: "Keep only the ingredients (3,000 characters max).",
  scanUnclear: "Unclear photo. Correct the text or retake it.", scanCorrect: "Correct any mistakes before checking.",
  scanReadFail: "Couldn't read the photo. Try another or enter the text.",
  scanAgain: "Scan another",
  msgCodeLabel: "UPC/EAN:", msgIngLabel: "Ingredients:",
  sourceText: (src, age, date) => `Source: ${src}${age && date ? ` · Reviewed ${age} (${date})` : ""}`,
  reviewedCard: (age) => `Reviewed ${age}`,
  listHeader: "My shopping list · peatying.com/en/products",
  ageToday: "today", ageDays: (n) => n === 1 ? "1 day ago" : `${n} days ago`,
  ageMonths: (n) => n === 1 ? "1 month ago" : `${n} months ago`, ageYears: (n) => n === 1 ? "1 year ago" : `${n} years ago`,
} : {
  clean: "Limpio", caveat: "Con matiz", acceptable: "Aceptable",
  save: "Guardar", saved: "Guardado", saveAdd: "Guardar en mi lista", saveRemove: "Quitar de mi lista",
  checkItem: "Marcar como cogido", uncheckItem: "Desmarcar", uncheckAll: "Desmarcar todo",
  whyLink: "¿Por qué? →", reportChange: "Avisar de un cambio", stillSame: "Sigue igual", confirmed: "Confirmado ✓",
  whyHere: "Por qué está aquí", ingredients: "Ingredientes", aboutBook: "Sobre el libro", variants: "Variantes",
  noPhoto: "Sin foto", viewAmazon: "Ver en Amazon ↗", viewStore: "Ver en tienda ↗", openPrices: "Ver en Open Prices ↗",
  affNote: "Enlace de afiliado de Amazon.", seen: "visto", receipt: "ticket", shelfLabel: "cartel", stockUnknown: "Stock actual desconocido.",
  allProducts: "Todos los productos", allCats: "Todas", showMore: (n) => `Mostrar más (quedan ${n})`,
  countProducts: (n) => n === 1 ? "1 producto" : `${n} productos`,
  myListTitle: (n) => `Mi lista (${n} ${n === 1 ? "guardado" : "guardados"})`,
  sharedListTitle: (n) => `Lista compartida (${n} ${n === 1 ? "producto" : "productos"})`,
  copyList: "Copiar lista", copied: "Copiada ✓", shareLink: "Compartir enlace", linkCopied: "Enlace copiado ✓", copyFail: "No se pudo copiar",
  clear: "Vaciar", clearConfirm: "¿Seguro? Pulsa otra vez", addToMyList: "Añadir a mi lista", seeWholeGuide: "Ver toda la guía",
  listEmpty: "Aún no has guardado productos. Pulsa el marcador en cualquier ficha para montar tu lista de la compra.",
  notInGuideYet: "Todavía no está en la guía.", noMatches: "Ningún producto coincide con estos filtros. Prueba a quitar alguno.",
  catalogError: "No se ha podido cargar el catálogo. Recarga la página en un momento.",
  missingHere: "¿Echas en falta algún producto aquí?", suggestProduct: "Proponer producto", suggestMissing: (q) => `Proponer «${q}»`, scanBarcode: "Escanear código",
  countryPickPrompt: "Elige un país o escribe el tuyo.", sending: "Enviando…",
  countryVotedToday: "Ya registramos un voto desde tu conexión hoy.",
  quickVoteVotedToday: "✓ Ya registramos un voto desde tu conexión hoy.",
  sendFail: "No se ha podido enviar. Inténtalo de nuevo.",
  countryRequested: (name) => `País pedido: ${name} ✓`,
  voteThanksTitle: (name) => `✓ Vote counted for ${name} — thanks!`,
  voteThanksSub: "The barcode scanner already works worldwide.",
  supermarketsGroup: "Supermercados", onlineGroup: "Online y marcas", otherGroup: "Otros",
  suggestTitles: { add: "Proponer producto", store: "Pedir supermercado", remove: "Retirar o corregir" },
  suggestSummaries: { add: "Añadir enlace, ingredientes o contacto (opcional)", store: "Añadir zona, comentario o contacto (opcional)", remove: "Añadir contacto (opcional)" },
  suggestModes: {
    add: { product: "Producto y marca *", productHint: "Ej.: Queso fresco batido, Hacendado", store: true, url: true,
      message: "Ingredientes o nota (opcional)", messageHint: "Qué lleva en la etiqueta o por qué crees que encaja", send: "Enviar propuesta" },
    store: { product: "¿Otro supermercado? Escríbelo", productHint: "Ej.: Bonpreu, Caprabo, Gadis, Froiz, Hipercor…", store: false, url: false,
      message: "Zona o comentario (opcional)", messageHint: "Dónde lo usas o qué te gustaría encontrar", send: "Pedir supermercado" },
    remove: { product: "Producto *", productHint: "Nombre del producto en la guía", store: true, url: false,
      message: "Detalle (opcional)", messageHint: "Detalle opcional (ej. ahora lleva aceite de girasol)", send: "Enviar aviso" },
  },
  errStoreMissing: "Escribe el supermercado.", errProductMissing: "Escribe el producto y la marca.",
  errRemoveMissing: "Elige un motivo o cuéntame qué pasa con el producto.",
  errHttps: "El enlace debe empezar por https://",
  errSuggestTooMany: "Has enviado varias propuestas seguidas. Prueba de nuevo dentro de un rato.",
  okRemove: "¡Gracias! He recibido tu aviso y lo revisaré.", okAdd: "¡Gracias! He recibido tu propuesta y la revisaré.",
  photoRemove: "Quitar foto", photoMax: "Máximo 2 fotos.", photoBad: "No se pudo leer esa imagen. Usa JPG, PNG o WebP.",
  scanTitle: "Escanear código de barras", scanResultTitle: "Peatying · Resultado", scanIngTitle: "Peatying · Ingredientes",
  scanPoint: "Apunta al código de barras…",
  scanNoCamera: "No se pudo abrir la cámara. Puedes escribir el código de barras abajo.",
  scanBadCode: "Ese código no parece un EAN (8 a 14 dígitos).",
  scanNeedCode: "Escribe el código (8–14 dígitos) o apunta la cámara.",
  scanChecking: (c) => `Buscando código ${c}…`,
  scanTooMany: "Has consultado muchos códigos seguidos. Prueba dentro de un rato o proponlo a mano.",
  scanError: "No se ha podido consultar el código ahora mismo. Inténtalo de nuevo o proponlo a mano.",
  scanCouldNotCheck: "No se pudo comprobar", scanNotEnough: "Faltan datos",
  scanEditCode: (c) => `Editar código ${c}`, scanProposeManual: "Proponerlo a mano →",
  scanAvoidTitle: "No pasa el filtro", scanAvoidSub: "Peatying ha detectado:",
  scanReviewedTitle: "Sin coincidencias", scanReviewedSub: "No hay alertas en el texto que has revisado. No es una ficha verificada.",
  scanCleanTitle: "Pinta bien", scanCleanSub: "Sin alertas en los ingredientes disponibles. Aún no lo hemos revisado para la guía.",
  scanYourLabel: "Tu etiqueta", scanCodeTitle: (c) => `Código ${c}`,
  scanEditIng: "Editar ingredientes", scanFullIng: "Todos los ingredientes",
  scanChangedPropose: "¿Cambió la etiqueta? Proponer", scanProposeGuide: "Proponer para la guía →",
  scanMissingIng: (n) => `No tenemos los ingredientes de ${n}. Puedes comprobar la etiqueta.`,
  scanLabelHeading: "Leer ingredientes", scanLabelDesc: "Encuadra toda la lista con buena luz. La foto se queda en tu dispositivo.",
  scanReadOff: "Leer foto de Open Food Facts", scanPhotoBtn: "Fotografiar ingredientes", scanTypeBtn: "Escribir o pegar ingredientes",
  scanPhotoAlt: "Foto de los ingredientes", scanTextareaPh: "Escribe o pega los ingredientes",
  scanCheckFull: "Revisa la lista completa", scanConfirmLabel: "El texto coincide con todos los ingredientes de la etiqueta.",
  scanCheckBtn: "Comprobar ingredientes", scanRetryBtn: "Cambiar foto o método",
  scanPrivacy: "La foto se queda en tu dispositivo. Solo se envía el texto revisado a Peatying, sin guardarlo.",
  scanCheckingIng: "Comprobando…", scanCheckFail: "No se ha podido comprobar. Prueba de nuevo en un rato.",
  scanLoadingReader: "Cargando el lector en tu dispositivo…", scanTimedOut: "La lectura ha tardado demasiado. Escribe los ingredientes.",
  scanReading: (p) => `Leyendo… ${p}%`, scanMaxLen: "Deja solo los ingredientes (máximo 3000 caracteres).",
  scanUnclear: "Foto poco clara. Corrige el texto o repite la foto.", scanCorrect: "Corrige los errores antes de comprobar.",
  scanReadFail: "No se ha podido leer la foto. Prueba con otra o escribe el texto.",
  scanAgain: "Escanear otro",
  msgCodeLabel: "EAN:", msgIngLabel: "Ingredientes:",
  sourceText: (src, age, date) => `Fuente: ${src}${age && date ? ` · Revisado ${age} (${date})` : ""}`,
  reviewedCard: (age) => `Revisado ${age}`,
  listHeader: "Mi lista de la compra · peatying.com/productos",
  ageToday: "hoy", ageDays: (n) => n === 1 ? "hace 1 día" : `hace ${n} días`,
  ageMonths: (n) => n === 1 ? "hace 1 mes" : `hace ${n} meses`, ageYears: (n) => n === 1 ? "hace 1 año" : `hace ${n} años`,
};

const AMAZON_TAG = "peatying-21";
const SOURCES = {
  off: "Open Food Facts",
  mercadona_live: EN ? "Mercadona (verified)" : "Mercadona (verificado)",
  curated: EN ? "Our selection" : "Selección propia",
  retailer: "Retailer listing",
  brand: "Manufacturer",
};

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
  if (!m) return "";
  return EN ? `${m[2]}/${m[3]}/${m[1]}` : `${m[3]}/${m[2]}/${m[1]}`;
}

// --- search:start (la lógica del buscador se prueba aparte con Node: no toca el DOM)
const TIERS = {
  limpio: { label: T.clean, order: 0 },
  con_matiz: { label: T.caveat, order: 1, noteCls: "shop-matiz--matiz" },
  aceptable: { label: T.acceptable, order: 2, noteCls: "shop-matiz--aceptable" },
};
const tierOf = (p) => TIERS[p.tier] || TIERS.con_matiz;
const tierOrder = (p) => tierOf(p).order;

const tokenize = (text) => normalize(text).split(/[^a-z0-9%]+/).filter(Boolean);

// Plurales españoles sencillos + inglés cuando EN: yogures -> yogur, berries -> berry, tomatoes -> tomato.
function stem(word) {
  if (EN) {
    if (word.length >= 5 && word.endsWith("ies")) return word.slice(0, -3) + "y";
    if (word.length >= 5 && /(?:ch|sh|x|s|z|o)es$/.test(word)) return word.slice(0, -2);
    if (word.length >= 4 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
    return word;
  }
  if (word.length >= 6 && /[lnrdz]es$/.test(word)) return word.slice(0, -2);
  if (word.length >= 4 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function indexTokens(text) {
  const raw = tokenize(text);
  const out = new Set(raw);
  for (const w of raw) out.add(stem(w));
  return [...out];
}

function buildSearchIndex(p) {
  return {
    nameN: normalize(p.name),
    bodyN: normalize([p.ingredients, p.matiz].join(" ")),
    name: indexTokens(p.name),
    brand: indexTokens((p.brands || []).join(" ")),
    store: indexTokens((p.stores || []).join(" ")),
    cat: indexTokens(p.category.name),
    body: indexTokens([p.ingredients, p.matiz].join(" ")),
  };
}

// Cada palabra de la búsqueda puede valer por sí misma o por un sinónimo (token o frase).
function termAlternatives(raw) {
  const t = stem(raw);
  if (raw === "aove" || raw === "evoo") return [{ token: "aove" }, { token: "evoo" }, { phrase: "aceite de oliva virgen extra" }, { phrase: "extra virgin olive oil" }];
  if (raw === "hacendado") return [{ token: "hacendado" }, { token: "mercadona" }];
  if (["bio", "eco", "ecologico", "ecologica", "organic"].includes(raw)) return [{ token: "bio" }, { token: "ecologic" }, { token: "organic" }];
  if (["0%", "nonfat", "skim", "skimmed"].includes(raw)) return [{ token: "0%" }, { token: "nonfat" }, { token: "skim" }, { phrase: "fat free" }, { token: "desnatad" }];
  if (raw === "whole") return [{ token: "whole" }, { phrase: "full fat" }];
  if (raw === "unsweetened") return [{ token: "unsweetened" }, { phrase: "no sugar added" }];
  const alts = [{ token: t }];
  if (EN && raw.length >= 6 && raw.endsWith("oe")) alts.push({ token: raw.slice(0, -1) });
  if (EN && raw.length >= 5 && raw.endsWith("i")) alts.push({ token: `${raw.slice(0, -1)}y` });
  if (!EN && raw.length >= 5 && /[lnrdz]e$/.test(raw)) alts.push({ token: raw.slice(0, -1) });
  return alts;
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
function verdictMascot(pose, width, height) {
  const img = el("img", "verdict-mascot");
  Object.assign(img, { src: `/img/mascota/${pose}.webp`, alt: "", width, height });
  return img;
}
const storePill = (name) => el("span", name === "Amazon" ? "shop-store shop-store--amazon" : "shop-store", name);

const STORE_BY_HOST = {
  "www.wegmans.com": "View on Wegmans ↗",
  "www.target.com": "View on Target ↗",
  "www.hy-vee.com": "View on Hy-Vee ↗",
  "www.heb.com": "View on H-E-B ↗",
  "www.traderjoes.com": "View on Trader Joe's ↗",
  "www.walmart.com": "View on Walmart ↗",
  "www.samsclub.com": "View on Sam's Club ↗",
  "www.wholefoodsmarket.com": "View on Whole Foods ↗",
  "www.aldi.us": "View on Aldi ↗",
  "www.kroger.com": "View on Kroger ↗",
  "www.costcobusinessdelivery.com": "View on Costco Business Delivery ↗",
  "tienda.com": "View on La Tienda ↗",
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
  "raypeat.com": EN ? "View on raypeat.com ↗" : "Ver en raypeat.com ↗",
  "www.raypeat.com": EN ? "View on raypeat.com ↗" : "Ver en raypeat.com ↗",
  "greenvalleylactosefree.com": "View on Green Valley ↗",
  "sierranevadacheese.com": "View on Sierra Nevada Cheese ↗",
  "www.alexandrefamilyfarm.com": "View on Alexandre Family Farm ↗",
  "www.bulksupplements.com": "View on BulkSupplements ↗",
  "www.donostiafoods.com": "View on Donostia Foods ↗",
  "www.greatlakeswellness.com": "View on Great Lakes Wellness ↗",
  "www.strausfamilycreamery.com": "View on Straus Family Creamery ↗",
  "www.supermarketitaly.com": "View on Supermarket Italy ↗",
  "www.thorne.com": "View on Thorne ↗",
  "www.yummybazaar.com": "View on Yummy Bazaar ↗",
  "www.caldoaneto.com": EN ? "View on Aneto ↗" : "Ver en Aneto ↗",
  "www.dia.es": "Ver en Dia ↗",
  "www.carrefour.es": "Ver en Carrefour ↗",
  "www.elcorteingles.es": "Ver en El Corte Inglés ↗",
  "www.montenevado.com": "Ver en Monte Nevado ↗",
  "www.naturitas.es": "Ver en Naturitas ↗",
  "ybarra.es": EN ? "Official site ↗" : "Web oficial ↗",
  "www.ybarra.es": EN ? "Official site ↗" : "Web oficial ↗",
};

function storeLinkText(url) {
  try {
    return STORE_BY_HOST[new URL(url).hostname] || T.viewStore;
  } catch (error) {
    return T.viewStore;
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
  const observation = p.store_observations?.[filters.super];
  const evidence = safeUrl(observation?.url);
  if (evidence) return { text: T.openPrices, href: evidence, rel: "noopener", cls: "shop-btn shop-btn--solid" };
  const amazon = safeUrl(p.amazon_url), off = safeUrl(p.off_url);
  const store = safeUrl(p.store_urls?.[filters.super]) || safeUrl(p.store_url);
  if (amazon) return { text: T.viewAmazon, href: amazonAffiliateUrl(amazon), rel: "noopener sponsored", cls: "shop-btn shop-btn--accent", isOff: false, isAffiliate: true };
  if (store) return { text: storeLinkText(store), href: store, rel: "noopener", cls: "shop-btn shop-btn--solid", isOff: false };
  if (off) return { text: "Open Food Facts ↗", href: off, rel: "noopener", cls: "shop-btn shop-btn--solid", isOff: true };
  return null;
}

// Ficha sin foto (o con la foto rota): solo texto, la marca principal o la categoría.
function fallbackContent(p) {
  return [el("span", "shop-mono", (p.brands || [])[0] || p.category.name), el("span", "shop-mono-label", T.noPhoto)];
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

function buildCard(group) {
  const variants = group.variants || [];
  const store = EN && filters.super;
  const index = store ? variants.findIndex((v) => v.stores.includes(store)) : -1;
  const p = index >= 0 ? { category: group.category, ...variants[index] } : group;
  const item = el("li", "shop-item");
  const inMyList = filters.lista && !filters.sharedList;
  const isChecked = inMyList && checkedCodes.has(group.code);
  if (isChecked) item.classList.add("shop-item--checked");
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
  const shownStores = EN && filters.super
    ? [filters.super, ...stores.filter((s) => s !== filters.super)].slice(0, MAX_STORES_ON_CARD)
    : stores.slice(0, MAX_STORES_ON_CARD);
  const meta = el("span", "shop-card-meta");
  const brand = cardBrand(p);
  const description = [p.quantity, brand].filter(Boolean).join(" · ");
  if (EN && description) body.append(el("span", "shop-card-meta", description));
  else if (description) meta.append(document.createTextNode(description + (shownStores.length ? " · " : "")));
  shownStores.forEach((rawName, i) => {
    if (i) meta.append(document.createTextNode(" · "));
    const observed = p.store_observations?.[rawName];
    const displayName = EN && rawName === "BJ's Wholesale Club" ? "BJ's"
      : EN && rawName === "Whole Foods Market" ? "Whole Foods" : rawName;
    const storeText = observed ? `${displayName} (${T.seen} ${observed.date.slice(0, 7)})` : displayName;
    meta.append(rawName === "Amazon" ? el("span", "shop-card-meta--amazon", displayName) : document.createTextNode(storeText));
  });
  if (stores.length > MAX_STORES_ON_CARD) meta.append(document.createTextNode(` · +${stores.length - MAX_STORES_ON_CARD}`));
  if (meta.childNodes.length) body.append(meta);
  const options = store ? variants.filter((v) => v.stores.includes(store)) : variants;
  if (options.length > 1) body.append(el("span", "shop-variants-hint", options.map((v) => v.label).join(" · ")));
  if (tierOf(p).noteCls && p.matiz) body.append(el("span", `shop-matiz ${tierOf(p).noteCls}`, p.matiz));
  const reviewed = filters.orden && p.category.id !== "libros" ? productTimestamp(p, filters.orden) : "";
  if (reviewed) body.append(el("span", "shop-age", T.reviewedCard(formatAge(reviewed))));

  card.append(media, body);
  card.addEventListener("click", () => openDialog(group, Math.max(index, 0)));
  const save = el("button", "shop-save");
  save.type = "button";
  save.dataset.saveCode = group.code;
  save.append(bookmarkIcon());
  save.setAttribute("aria-pressed", String(savedCodes.has(group.code)));
  save.setAttribute("aria-label", savedCodes.has(group.code) ? T.saveRemove : T.saveAdd);
  save.addEventListener("click", () => toggleSaved(group.code));
  if (inMyList) {
    const check = el("button", "shop-check", isChecked ? "✓" : "");
    check.type = "button";
    check.dataset.checkCode = group.code;
    check.setAttribute("aria-pressed", String(isChecked));
    check.setAttribute("aria-label", isChecked ? T.uncheckItem : T.checkItem);
    check.addEventListener("click", () => toggleChecked(group.code, item, check));
    item.append(check);
  }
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

const SAVED_KEY = EN ? "rp-shop-list-us" : "rp-shop-list";
const CHECKED_KEY = EN ? "rp-shop-checked-us" : "rp-shop-checked";
const confirmedCodes = new Set();

function readSet(key) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || "[]");
    return new Set(Array.isArray(list) ? list.filter((code) => typeof code === "string") : []);
  } catch (e) {
    return new Set();
  }
}

function writeSet(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch (e) { /* sin almacenamiento: la lista dura mientras la página está abierta */ }
}

let savedCodes = readSet(SAVED_KEY);
let checkedCodes = readSet(CHECKED_KEY);
const writeSaved = () => writeSet(SAVED_KEY, savedCodes);
const writeChecked = () => writeSet(CHECKED_KEY, checkedCodes);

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
  if (days < 1) return T.ageToday;
  if (days < 30) return T.ageDays(days);
  if (days < 365) return T.ageMonths(Math.floor(days / 30));
  return T.ageYears(Math.floor(days / 365));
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
    if (button.classList.contains("shop-save")) button.setAttribute("aria-label", on ? T.saveRemove : T.saveAdd);
    else button.querySelector("span").textContent = on ? T.saved : T.save;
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
  if (savedCodes.has(code)) {
    savedCodes.delete(code);
    if (checkedCodes.delete(code)) writeChecked();
  } else {
    savedCodes.add(code);
  }
  writeSaved();
  syncSaveUI();
  if (filters.lista) applyFilters();
}

function toggleChecked(code, item, button) {
  if (!savedCodes.has(code)) return;
  const checked = !checkedCodes.has(code);
  if (checked) checkedCodes.add(code);
  else checkedCodes.delete(code);
  writeChecked();
  item.classList.toggle("shop-item--checked", checked);
  button.textContent = checked ? "✓" : "";
  button.setAttribute("aria-pressed", String(checked));
  button.setAttribute("aria-label", checked ? T.uncheckItem : T.checkItem);
  renderListBar();
}

function saveButton(code) {
  const button = el("button", "shop-btn shop-dialog-save");
  button.type = "button";
  button.dataset.saveCode = code;
  button.append(bookmarkIcon(), el("span", null, ""));
  button.addEventListener("click", () => toggleSaved(code));
  return button;
}

function confirmButton(p) {
  const done = confirmedCodes.has(p.code);
  const button = el("button", "shop-dialog-confirm", done ? T.confirmed : T.stillSame);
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
        button.textContent = T.confirmed;
        return;
      }
    } catch (e) { /* se puede reintentar */ }
    button.disabled = false;
  });
  return button;
}

let dialogReturnFocus = null;
function lockForDialog(dialog) {
  if (!document.querySelector("dialog[open]") && document.activeElement instanceof HTMLElement) {
    dialogReturnFocus = document.activeElement;
  }
  document.body.classList.add("shop-locked");
  dialog.showModal();
}
function unlockAfterDialog() {
  queueMicrotask(() => {
    if (document.querySelector("dialog[open]")) return;
    document.body.classList.remove("shop-locked");
    const target = dialogReturnFocus;
    dialogReturnFocus = null;
    if (target?.isConnected && !target.disabled) target.focus({ preventScroll: true });
  });
}

function openDialog(group, initialVariantIndex = 0, fromScanner = false) {
  markShopUsed();
  els.dialogCat.textContent = group.category.name;
  renderDialogVariant(group, initialVariantIndex, fromScanner);
  lockForDialog(els.dialog);
}

function renderDialogVariant(group, variantIndex, fromScanner) {
  const hasVariants = (group.variants || []).length > 1;
  const p = { category: group.category, ...(hasVariants ? group.variants[variantIndex] : group) };
  const body = [];
  const book = p.category.id === "libros";
  if (!book) {
    const verdict = verdictPanel(p.tier, tierOf(p).label, p.matiz || p.motivo);
    const prompt = p.tier === "limpio" ? buildCleanWhyPrompt(p) : buildWhyPrompt(p);
    if (prompt) {
      const why = el("a", "shop-why-link", T.whyLink);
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
    for (const [store, observation] of Object.entries(p.store_observations || {})) {
      const url = safeUrl(observation.url);
      if (!url) continue;
      const note = el("p", "shop-dialog-by");
      const proof = observation.type === "RECEIPT" ? T.receipt : T.shelfLabel;
      const link = el("a", "shop-off-link", `${store} ${proof}, ${formatDate(observation.date)} ↗`);
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener";
      note.append(link, document.createTextNode(` · ${T.stockUnknown}`));
      info.append(note);
    }
  }
  identity.append(info);
  body.push(identity);
  if (hasVariants) {
    const tabs = el("div", "shop-toggle shop-variant-tabs");
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", T.variants);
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
    body.push(el("h3", null, T.whyHere), el("p", null, p.motivo));
  }
  const link = externalLink(p);
  const box = el("div", "shop-dialog-ing");
  if (p.ingredients) {
    const date = formatDate(p.updated);
    const srcName = SOURCES[p.source] || "Open Food Facts";
    const source = el("small", null, T.sourceText(srcName, date ? formatAge(p.updated) : "", date));
    const label = safeUrl(p.label_url);
    if (label) {
      const labelLink = el("a", "shop-off-link", "Package label ↗");
      labelLink.href = label;
      labelLink.target = "_blank";
      labelLink.rel = "noopener";
      source.append(document.createTextNode(" · "), labelLink);
    }
    const off = safeUrl(p.off_url);
    if (off && !link?.isOff) {
      const offLink = el("a", "shop-off-link", "Open Food Facts ↗");
      offLink.href = off;
      offLink.target = "_blank";
      offLink.rel = "noopener";
      source.append(document.createTextNode(" · "), offLink);
    }
    box.append(el("p", null, p.ingredients), source);
    body.push(el("h3", null, book ? T.aboutBook : T.ingredients));
  }
  const review = el("div", "shop-dialog-review");
  const report = actionButton(T.reportChange, "shop-dialog-report", () => {
    els.dialog.addEventListener("close", () => openSuggest("remove", { product: p.name, store: (p.stores || []).join(", ") }), { once: true });
    els.dialog.close();
  });
  review.append(report);
  if (!book) review.append(confirmButton(p));
  box.append(review);
  body.push(box);
  if (link?.isAffiliate) body.push(el("p", "shop-aff-note", T.affNote));

  // Keep just two persistent actions. A scan takes priority over the store link.
  els.dialogFoot.replaceChildren(saveButton(group.code));
  if (link) {
    const a = el("a", fromScanner ? "shop-store-link" : link.cls, link.text);
    a.href = link.href;
    a.target = "_blank";
    a.rel = link.rel;
    if (fromScanner) body.push(a);
    else els.dialogFoot.append(a);
  }
  if (fromScanner) {
    const next = actionButton(T.scanAgain, "shop-btn shop-btn--accent shop-scan-next", () => {
      els.dialog.addEventListener("close", openScanner, { once: true });
      els.dialog.close();
    });
    els.dialogFoot.append(next);
  }
  els.dialogBody.replaceChildren(...body);
  els.dialogBody.scrollTop = 0;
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
    document.getElementById("shop-intl-title").textContent = T.voteThanksTitle(name);
    text.textContent = T.voteThanksSub;
    document.getElementById("shop-intl-actions").hidden = true;
  }
  country.open.textContent = T.countryRequested(name);
  country.open.disabled = true;
}

function rememberedCountry() {
  try {
    const saved = localStorage.getItem(COUNTRY_KEY);
    return /^(United States|Estados Unidos|USA|US)$/i.test(saved) ? null : saved;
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
      text.textContent = T.quickVoteVotedToday;
      document.getElementById("shop-intl-actions").hidden = true;
      return;
    }
  } catch (e) { /* se muestra el error abajo */ }
  for (const b of buttons) b.disabled = false;
  text.textContent = T.sendFail;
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
  lockForDialog(country.dialog);
});
for (const id of ["shop-country-close", "shop-country-cancel"]) document.getElementById(id).addEventListener("click", () => country.dialog.close());
country.dialog.addEventListener("click", (e) => { if (e.target === country.dialog) country.dialog.close(); });
country.dialog.addEventListener("close", unlockAfterDialog);
country.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const typed = country.other.value.trim();
  const pick = selectedPick();
  const chosen = typed || (pick ? pick.dataset.country : "");
  if (chosen.length < 2) return countryStatus(T.countryPickPrompt);
  country.send.disabled = true;
  countryStatus(T.sending);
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
      countryStatus(T.countryVotedToday);
    } else {
      countryStatus(T.sendFail);
    }
  } catch (e) {
    countryStatus(T.sendFail);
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

const SUGGEST_MODES = T.suggestModes;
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

const SUGGEST_TITLES = T.suggestTitles;
const SUGGEST_SUMMARIES = T.suggestSummaries;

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
    remove.setAttribute("aria-label", T.photoRemove);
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
      suggestStatus(T.photoMax);
      break;
    }
    try {
      suggestPhotos.push(await readSuggestPhoto(file));
    } catch (e) {
      suggestStatus(T.photoBad);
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
    document.getElementById("sg-product").value = prefill.product || "";
    const knownChip = [...sgEl("sg-known-stores").children].find((chip) => chip.dataset.value === prefill.store);
    if (knownChip) knownChip.setAttribute("aria-pressed", "true");
    else document.getElementById("sg-store").value = prefill.store || "";
    document.getElementById("sg-url").value = prefill.url || "";
    document.getElementById("sg-message").value = prefill.message || "";
    if (prefill.url || prefill.message) sgEl("sg-extra").open = true;
  }
  lockForDialog(suggest.dialog);
  const focusTarget = (suggestMode === "remove" || (prefill?.product && prefill?.message)) ? "sg-message" : "sg-product";
  sgEl(focusTarget).focus();
}

document.getElementById("shop-suggest-open").addEventListener("click", () => openSuggest());
for (const id of ["shop-suggest-close", "shop-suggest-cancel"]) document.getElementById(id).addEventListener("click", () => suggest.dialog.close());
suggest.dialog.addEventListener("click", (e) => { if (e.target === suggest.dialog) suggest.dialog.close(); });
suggest.dialog.addEventListener("close", unlockAfterDialog);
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
  if (productValue.length < 2 && !hasPhotos) return suggestStatus(suggestMode === "store" ? T.errStoreMissing : T.errProductMissing);
  if (suggestMode === "store") {
    product = `[Supermercado] ${productValue}`;
    store = productValue;
  } else if (suggestMode === "remove") {
    const reason = pickedValue("sg-remove-picks");
    if (!reason && message.length < 3 && !hasPhotos) return suggestStatus(T.errRemoveMissing);
    if (reason) message = message ? `${reason}: ${message}` : reason;
    product = `[Retirar/corregir] ${productValue || "[Foto]"}`;
  }
  product = product.slice(0, 200);
  if (url && !/^https?:\/\//i.test(url)) return suggestStatus(T.errHttps);
  suggest.send.disabled = true;
  suggestStatus(T.sending);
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
    if (response.status === 429) suggestStatus(T.errSuggestTooMany);
    else if (!response.ok) suggestStatus(T.sendFail);
    else {
      suggest.form.reset();
      for (const id of ["sg-store-picks", "sg-remove-picks", "sg-known-stores"]) clearPicks(id);
      resetSuggestPhotos();
      suggestStatus(suggestMode === "remove" ? T.okRemove : T.okAdd);
    }
  } catch (e) {
    suggestStatus(T.sendFail);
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

// Expand 8-digit UPC-E (number system 0/1) to 12-digit UPC-A when check digit matches.
function expandUpceToUpca(code) {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const ns = code[0], m1 = code[1], m2 = code[2], m3 = code[3], m4 = code[4], m5 = code[5], m6 = code[6], check = Number(code[7]);
  let upc11;
  if (m6 === "0" || m6 === "1" || m6 === "2") upc11 = `${ns}${m1}${m2}${m6}0000${m3}${m4}${m5}`;
  else if (m6 === "3") upc11 = `${ns}${m1}${m2}${m3}00000${m4}${m5}`;
  else if (m6 === "4") upc11 = `${ns}${m1}${m2}${m3}${m4}00000${m5}`;
  else upc11 = `${ns}${m1}${m2}${m3}${m4}${m5}0000${m6}`;
  const digits = upc11.split("").map(Number).reverse();
  const sum = digits.reduce((total, d, i) => total + d * (i % 2 === 0 ? 3 : 1), 0);
  const expected = (10 - (sum % 10)) % 10;
  return expected === check ? upc11 + String(expected) : null;
}

// Dígito de control GS1 (módulo 10, pesos 3 y 1 desde el penúltimo dígito): descarta lecturas borrosas de la cámara.
function gs1Valid(code) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((total, digit, index) => total + digit * (index % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

function validGtin(code) {
  return gs1Valid(code) || Boolean(expandUpceToUpca(code));
}

function normalizeBarcode(raw) {
  const code = String(raw || "").replace(/[\s-]/g, "");
  if (/^\d{8}$/.test(code)) {
    const expanded = expandUpceToUpca(code);
    if (expanded && (EN || !gs1Valid(code))) return expanded;
  }
  return code;
}

// Una lectura de cámara solo vale si es un GTIN válido y se repite dos veces seguidas (en menos de 1,5 s).
async function acceptCameraRead(raw) {
  const rawClean = String(raw || "").replace(/[\s-]/g, "");
  if (!validGtin(rawClean)) return false;
  const code = normalizeBarcode(rawClean);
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
  document.getElementById("shop-scan-title").textContent = T.scanTitle;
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
  scanStatus(T.scanNoCamera);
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
      let found = await detector.detect(scan.video);
      if (!found.length && scanLoop && generation === cameraGeneration) {
        const canvas = captureScanCanvas();
        if (canvas) found = await detector.detect(canvas);
      }
      if (found.length && scanLoop && generation === cameraGeneration && (await acceptCameraRead(found[0].rawValue))) return;
    } catch (e) { /* fotograma sin código: seguimos */ }
    if (!scanLoop || generation !== cameraGeneration) return;
    scanTimer = setTimeout(() => {
      if (scanLoop && generation === cameraGeneration) scanFrame = requestAnimationFrame(tick);
    }, 150);
  };
  scanFrame = requestAnimationFrame(tick);
}

async function detectWithZxing(generation) {
  try {
    const ZXing = await loadZxing();
    if (!scanLoop || generation !== cameraGeneration) return;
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
          if (result && scanLoop && generation === cameraGeneration && (await acceptCameraRead(result.getText()))) return;
        }
      } catch (e) { /* sin código en este fotograma */ } finally {
        reader.reset();
      }
      if (!scanLoop || generation !== cameraGeneration) return;
      scanTimer = setTimeout(() => {
        if (scanLoop && generation === cameraGeneration) scanFrame = requestAnimationFrame(tick);
      }, 150);
    };
    scanFrame = requestAnimationFrame(tick);
  } catch (e) {
    if (generation === cameraGeneration) cameraFailed();
  }
}

async function startScannerCamera() {
  const generation = ++cameraGeneration;
  scan.stage.hidden = false;
  scanStatus(T.scanPoint);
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
  clearScanResult();
  lockForDialog(scan.dialog);
  scanAgain();
}

function closeScannerThen(next) {
  scan.dialog.addEventListener("close", next, { once: true });
  scan.dialog.close();
}

function findLocalProduct(code) {
  // The same UPC-A may be scanned as an EAN-13 or a zero-padded GTIN-14.
  const matches = (candidate) => candidate === code ||
    (/^\d{12,14}$/.test(candidate) && /^\d{12,14}$/.test(code) && candidate.padStart(14, "0") === code.padStart(14, "0"));
  for (const p of products) {
    if (matches(p.code)) return { product: p, index: 0 };
    const index = (p.variants || []).findIndex((v) => matches(v.code));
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
  document.getElementById("shop-scan-title").focus({ preventScroll: true });
  startScannerCamera();
}

function proposeFromScan(code, data) {
  const product = [data && data.name, data && data.brand ? `(${data.brand})` : ""].filter(Boolean).join(" ").slice(0, 200);
  const message = [`${T.msgCodeLabel} ${code}`, data && data.ingredients ? `${T.msgIngLabel} ${data.ingredients}` : ""].filter(Boolean).join("\n");
  const url = data ? safeUrl(data.storeUrl) || safeUrl(data.offUrl) || "" : "";
  closeScannerThen(() => openSuggest("add", { product, store: (data && data.store) || "", url, message }));
}

function showScanResult(nodes) {
  scanStatus("");
  scan.stage.hidden = true;
  scan.form.hidden = true;
  scan.label.hidden = true;
  document.getElementById("shop-scan-title").textContent = T.scanResultTitle;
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
    actions.append(actionButton(T.scanReadOff, "shop-btn shop-btn--solid", () => reviewLabel(code, data, off)));
  }
  const input = el("input");
  input.type = "file";
  input.accept = "image/*";
  input.setAttribute("capture", "environment");
  input.hidden = true;
  input.onchange = () => {
    if (input.files[0]) reviewLabel(code, data, input.files[0]);
  };
  actions.append(input, actionButton(T.scanPhotoBtn, `shop-btn label-camera${off ? "" : " shop-btn--solid"}`, () => input.click()),
    actionButton(T.scanTypeBtn, "shop-clear", () => reviewLabel(code, data)));
  return actions;
}

function reviewLabel(code, data, source = null, initial = "") {
  const form = el("form", "label-review");
  const preview = el("canvas");
  preview.hidden = true;
  preview.setAttribute("aria-label", T.scanPhotoAlt);
  const status = el("p", "label-status");
  status.setAttribute("role", "status");
  const text = el("textarea");
  text.id = "label-text";
  text.maxLength = 3000;
  text.rows = 4;
  text.value = initial;
  text.placeholder = T.scanTextareaPh;
  const heading = el("label", "label-heading", T.scanCheckFull);
  heading.htmlFor = text.id;
  const confirm = el("input");
  confirm.type = "checkbox";
  const review = el("label", "label-confirm");
  review.append(confirm, T.scanConfirmLabel);
  const submit = el("button", "shop-btn shop-btn--solid", T.scanCheckBtn);
  submit.type = "submit";
  const update = () => {
    submit.disabled = !confirm.checked || text.disabled || text.value.length > text.maxLength || (text.value.match(/\p{L}/gu) || []).length < 3;
  };
  confirm.onchange = update;
  text.oninput = () => { confirm.checked = false; update(); };
  const retry = actionButton(T.scanRetryBtn, "shop-clear", () => startLabel(code, data));
  form.append(heading, preview, status, text, review, submit, el("p", "label-privacy", T.scanPrivacy), retry);
  showScanResult([form]);
  document.getElementById("shop-scan-title").textContent = T.scanIngTitle;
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
    status.textContent = T.scanCheckingIng;
    try {
      const response = await fetch(`/api/barcode/label?lang=${EN ? "en" : "es"}`, {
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
      status.textContent = T.scanCheckFail;
      markShopUsed("error");
    }
  };
  update();
  if (!source) {
    text.focus({ preventScroll: true });
    return;
  }
  text.disabled = confirm.disabled = true;
  status.textContent = T.scanLoadingReader;
  const timer = setTimeout(() => {
    task.abort();
    reviewLabel(code, data);
    scan.result.querySelector(".label-status").textContent = T.scanTimedOut;
  }, 45000);
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  import("/label-reader.js").then(({ readPhoto }) => {
    if (signal.aborted) return;
    const lang = typeof source === "string" ? source.match(/ingredients_(en|es)\./)?.[1] : null;
    return readPhoto(source, preview, (lang || document.documentElement.lang) === "en" ? "eng" : "spa", signal,
      (progress) => { status.textContent = T.scanReading(progress); });
  }).then((result) => {
    if (signal.aborted) return;
    if (!result?.text) throw new Error("Empty label");
    text.value = result.text;
    status.textContent = result.text.length > text.maxLength ? T.scanMaxLen
      : result.confidence < 75 ? T.scanUnclear : T.scanCorrect;
  }).catch(() => {
    if (!signal.aborted) status.textContent = T.scanReadFail;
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
    el("strong", "label-heading", T.scanLabelHeading),
    el("p", null, T.scanLabelDesc),
    labelOptions(code, data),
  ]);
}

function renderScanMessage(code, message, data, error = true) {
  const title = error ? T.scanCouldNotCheck : T.scanNotEnough;
  showScanResult([
    verdictPanel(error ? "error" : "unknown", title, message),
    labelOptions(code, data),
    actionButton(T.scanEditCode(code), "shop-clear", () => {
      clearScanResult();
      scan.code.focus();
      scan.code.select();
    }),
    actionButton(T.scanProposeManual, "shop-clear", () => proposeFromScan(code, data)),
  ]);
}

function renderScanResult(code, data, reviewed = false) {
  if (!data.found || !["avoid", "clean_candidate"].includes(data.verdict)) {
    return renderScanMessage(code, T.scanMissingIng(data.name || code), data.found ? data : null, false);
  }
  const avoid = data.verdict === "avoid";
  const panel = avoid
    ? verdictPanel("avoid", T.scanAvoidTitle, T.scanAvoidSub)
    : reviewed ? verdictPanel("reviewed", T.scanReviewedTitle, T.scanReviewedSub)
    : verdictPanel("limpio", T.scanCleanTitle, T.scanCleanSub);
  // The mascot tells the verdict before it is read. A label typed by hand is not a verdict on the product.
  if (avoid || !reviewed) panel.append(avoid ? verdictMascot("disappointed", 83, 96) : verdictMascot("cheering", 108, 99));
  if (avoid) {
    const list = el("ul", "shop-scan-flags");
    const reasons = data.matches?.length ? data.matches : data.flags;
    for (const reason of reasons || []) list.append(el("li", null, reason));
    panel.append(list);
  }
  const nodes = [panel];
  nodes.push(el("h3", "shop-scan-title", data.name || (reviewed ? T.scanYourLabel : T.scanCodeTitle(code))));
  if (reviewed) {
    nodes.push(el("p", "shop-dialog-ing", data.ingredients),
      actionButton(T.scanEditIng, "shop-clear", () => reviewLabel(code, data, null, data.ingredients)));
    return showScanResult(nodes);
  }
  const byline = [data.brand, data.quantity, data.store].filter(Boolean).join(" · ");
  if (byline) nodes.push(el("p", "shop-dialog-by", byline));
  if (data.ingredients) {
    const box = el("details", "shop-dialog-ing");
    box.append(el("summary", null, T.scanFullIng), el("p", null, data.ingredients));
    nodes.push(box);
  }
  const link = safeUrl(data.storeUrl) || safeUrl(data.offUrl);
  if (link) {
    const a = el("a", "shop-off-link", safeUrl(data.storeUrl) ? storeLinkText(link) : "Open Food Facts ↗");
    a.href = link;
    a.target = "_blank";
    a.rel = "noopener";
    nodes.push(a);
  }
  nodes.push(actionButton(avoid ? T.scanChangedPropose : T.scanProposeGuide, "shop-clear", () => proposeFromScan(code, data)));
  showScanResult(nodes);
}

function setManualScanBusy(busy) {
  scan.code.disabled = busy;
  const submit = scan.form.querySelector("button[type=submit], button");
  if (submit) submit.disabled = busy;
}

async function handleScannedCode(raw, method = "manual") {
  if (scanBusy) return false;
  const code = normalizeBarcode(raw);
  scan.code.value = code;
  if (!/^\d{8,14}$/.test(code)) {
    scanStatus(T.scanBadCode);
    return false;
  }
  scanBusy = true;
  setManualScanBusy(true);
  if (method === "camera") previousCameraCode = code;
  markShopUsed("attempted");
  if (firstScannedCode === null) firstScannedCode = code;
  else if (firstScannedCode !== code) markShopUsed("repeated");
  stopScannerCamera();
  scan.stage.hidden = true;
  clearScanResult();
  scan.label.hidden = true;
  scanStatus(T.scanChecking(code));
  const generation = cameraGeneration;
  await catalogReady;
  if (generation !== cameraGeneration || !scan.dialog.open) {
    setManualScanBusy(false);
    scanBusy = false;
    return true;
  }
  const local = findLocalProduct(code);
  if (local) {
    setManualScanBusy(false);
    scanBusy = false;
    const hit = local.product.variants && local.product.variants[local.index] ? local.product.variants[local.index] : local.product;
    const stores = hit.stores || local.product.stores || [];
    const store = stores.includes(filters.super) ? filters.super : stores[0] || "";
    fetch("/api/barcode/hit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, name: hit.name || local.product.name, brand: (hit.brands || local.product.brands || [])[0] || "", store }),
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
    const response = await fetch(`/api/barcode/${code}?lang=${EN ? "en" : "es"}`, { signal: request.signal });
    if (request.signal.aborted || !scan.dialog.open) return true;
    if (!response.ok) markShopUsed("error");
    if (response.status === 429) renderScanMessage(code, T.scanTooMany, null);
    else if (!response.ok) renderScanMessage(code, T.scanError, null);
    else {
      const data = await response.json();
      if (request.signal.aborted || !scan.dialog.open) return true;
      renderScanResult(code, data);
      markShopUsed(data.found && ["clean_candidate", "avoid"].includes(data.verdict) ? `${method}_useful` : "unresolved");
    }
  } catch (e) {
    if (request.signal.aborted || !scan.dialog.open) return true;
    markShopUsed("error");
    renderScanMessage(code, T.scanError, null);
  } finally {
    if (pendingLookup === request) {
      pendingLookup = null;
      scanBusy = false;
      setManualScanBusy(false);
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
  scanBusy = false;
  setManualScanBusy(false);
  stopScannerCamera();
  clearScanResult();
  updateUrl();
  unlockAfterDialog();
});
scan.form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!scan.code.value.trim()) {
    scanStatus(T.scanNeedCode);
    scan.code.focus();
    return;
  }
  handleScannedCode(scan.code.value);
});

els.dialogClose.addEventListener("click", () => els.dialog.close());
els.dialog.addEventListener("click", (e) => { if (e.target === els.dialog) els.dialog.close(); });
els.dialog.addEventListener("close", unlockAfterDialog);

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
  els.more.textContent = T.showMore(left);
}

const ANTI_PEAT = /\b(margarina|margarine|girasol|sunflower|colza|nabina|canola|rapeseed|aceite de soja|soybean oil|aceite de maiz|corn oil|aceite de semillas|seed oil|semillas|palma|palmiste|palm oil|leche de soja|soy milk|bebida de soja|soja|tofu|seitan|tempeh|edamame|leche de avena|oat milk|bebida de avena|leche de almendra|almond milk|bebida vegetal|plant milk|avena|oatmeal|sardina|sardinas|sardines|salmon|caballa|mackerel|boqueron|boquerones|anchoa|anchoas|anchovies|omega ?3|aceite de pescado|fish oil|coca ?cola zero|diet coke|coke zero|zero|edulcorante|sweetener|aspartamo|aspartame|sucralosa|sucralose|sacarina|stevia|estevia|eritritol|erythritol|maltitol|monster|sugarfree|nuez|nueces|walnuts|pipas|chia|lino|flax|sesamo|sesame|cacahuete|crema de cacahuete|peanut butter|peanuts|frutos secos|almendras|almonds|pistachos|pistachios|donut|donuts|bollycao|oreo|nutella|nocilla|doritos|pringles|cheetos|phoskito|pantera rosa|galletas maria|lenteja|lentejas|lentils|garbanzo|garbanzos|chickpeas|alubia|alubias|beans|hummus|legumbre|legumbres|fabada|cocido)\b/;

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
  button._flashLabel ??= button.textContent;
  clearTimeout(button._flashTimer);
  button.textContent = text;
  button._flashTimer = setTimeout(() => {
    button.textContent = button._flashLabel;
    button._flashTimer = 0;
  }, 2000);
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
    const stores = p.stores || [];
    const store = filters.super && stores.includes(filters.super) ? filters.super : stores[0] || (EN ? "Other" : "Otros");
    const extraStores = stores.filter((s) => s !== store);
    const note = extraStores.length ? ` [${stores.join(", ")}]` : "";
    const mark = checkedCodes.has(p.code) ? "[x]" : "[ ]";
    if (!groups.has(store)) groups.set(store, []);
    groups.get(store).push(`- ${mark} ${p.name}${p.quantity ? ` (${p.quantity})` : ""}${note}`);
  }
  return [T.listHeader, ...[...groups].map(([store, lines]) => `\n${store}:\n${lines.join("\n")}`)].join("\n");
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
    bar.append(el("span", "shop-list-title", T.sharedListTitle(matches.length)),
      listAction(T.addToMyList, () => {
        for (const p of matches) savedCodes.add(p.code);
        writeSaved();
        Object.assign(filters, { sharedList: null, lista: true });
        applyFilters();
      }),
      listAction(T.seeWholeGuide, () => {
        Object.assign(filters, { sharedList: null, lista: false });
        applyFilters();
      }));
    return;
  }
  let armed = 0;
  const actions = [
    el("span", "shop-list-title", T.myListTitle(savedCodes.size)),
    listAction(T.copyList, async (button) => flash(button, (await copyText(listText())) ? T.copied : T.copyFail)),
    listAction(T.shareLink, async (button) => {
      const link = `${location.origin}${BASE_PATH}?lista=${[...savedCodes].join(",")}`;
      flash(button, (await copyText(link)) ? T.linkCopied : T.copyFail);
    }),
  ];
  if ([...savedCodes].some((code) => checkedCodes.has(code))) {
    const uncheck = listAction(T.uncheckAll, () => {
      checkedCodes.clear();
      writeChecked();
      applyFilters();
    });
    uncheck.classList.add("shop-list-uncheck");
    actions.push(uncheck);
  }
  actions.push(listAction(T.clear, (button) => {
    if (!armed) {
      button.textContent = T.clearConfirm;
      armed = setTimeout(() => { armed = 0; button.textContent = T.clear; }, 4000);
      return;
    }
    clearTimeout(armed);
    savedCodes.clear();
    checkedCodes.clear();
    writeSaved();
    writeChecked();
    applyFilters();
  }));
  bar.append(...actions);
}

function renderEmptyAction(show) {
  els.emptyAction.replaceChildren();
  els.emptyAction.hidden = !show;
  if (!show) return;
  const button = el("button", "shop-btn shop-btn--small shop-btn--solid shop-btn--icon");
  button.append(cameraIcon(), el("span", null, T.suggestMissing(filters.q)));
  button.type = "button";
  button.addEventListener("click", () => openSuggest("add", { product: filters.q, store: filters.super }));
  const scanButton = el("button", "shop-btn shop-btn--small", T.scanBarcode);
  scanButton.type = "button";
  scanButton.addEventListener("click", () => openScanner());
  els.emptyAction.append(button, scanButton);
}

function renderSuggestBar(show) {
  els.suggestBar.hidden = !show;
  els.suggestBar.replaceChildren();
  if (!show) return;
  const button = el("button", "shop-btn shop-btn--small shop-btn--icon");
  button.append(cameraIcon(), el("span", null, T.suggestProduct));
  button.type = "button";
  button.addEventListener("click", () => openSuggest("add", { product: filters.q || "", store: filters.super || "" }));
  els.suggestBar.append(el("span", null, T.missingHere), button);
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

  els.count.textContent = T.countProducts(filtered.length);
  els.clear.hidden = !hasFilters();
  const listActive = filters.lista || Boolean(filters.sharedList);
  const bro = !filtered.length && Boolean(filters.q) && !listActive && ANTI_PEAT.test(normalize(filters.q));
  renderBro(bro);
  renderEmptyAction(!filtered.length && Boolean(filters.q) && !bro && !listActive);
  els.status.hidden = filtered.length > 0 || bro;
  if (!filtered.length) {
    els.status.textContent = filters.lista && !savedCodes.size ? T.listEmpty
      : filters.q && !listActive ? T.notInGuideYet : T.noMatches;
  }
  renderListBar();
  renderSuggestBar(filtered.length > 0 && !listActive && filters.cat !== "libros");

  const category = catalog.categories.find((c) => c.id === filters.cat);
  els.sectionTitle.textContent = category ? category.name : "";
  renderCategoryGuide(category);

  for (const button of els.cats.children) button.setAttribute("aria-pressed", String(button.dataset.cat === filters.cat));
  els.tierLimpio.setAttribute("aria-pressed", String(Boolean(filters.nivel)));
  if (els.store.value !== filters.super) els.store.value = filters.super;
  if (document.activeElement !== els.q && els.q.value !== filters.q) els.q.value = filters.q;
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

const US_ONLINE_STORES = new Set([
  "Supermarket Italy", "Donostia Foods", "Yummy Bazaar", "La Tienda",
  "Straus Family Creamery", "Alexandre Family Farm", "BulkSupplements",
  "Great Lakes Wellness", "Green Valley Creamery", "Sierra Nevada Cheese Company", "Thorne",
  "Amazon", "Varios supermercados",
]);

function buildControls() {
  els.cats.append(catButton(T.allCats, products.length, ""));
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
  const storeOption = (s) => {
    const option = document.createElement("option");
    option.value = s;
    option.textContent = `${s} (${counts.get(s) || 0})`;
    return option;
  };
  if (EN) {
    const supermarkets = document.createElement("optgroup");
    supermarkets.label = T.supermarketsGroup;
    const online = document.createElement("optgroup");
    online.label = T.onlineGroup;
    for (const s of catalog.stores) {
      if (s === "raypeat.com") continue;
      (US_ONLINE_STORES.has(s) ? online : supermarkets).append(storeOption(s));
    }
    if (supermarkets.children.length) els.store.append(supermarkets);
    if (online.children.length) els.store.append(online);
  } else {
    for (const s of catalog.stores) {
      if (s === "raypeat.com") continue;
      els.store.append(storeOption(s));
    }
  }
  els.store.addEventListener("change", () => { markShopUsed(); filters.super = els.store.value; applyFilters(); });
  els.tierLimpio.addEventListener("click", () => { markShopUsed(); filters.nivel = filters.nivel ? "" : "limpio"; applyFilters(); });
  let qTimer = 0;
  els.q.addEventListener("input", () => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => {
      qTimer = 0;
      filters.q = els.q.value.trim();
      if (filters.q.length >= 2) markShopUsed();
      applyFilters();
    }, 100);
  });
  els.sort.addEventListener("change", () => { markShopUsed(); filters.orden = els.sort.value; applyFilters(); });
  els.listToggle.addEventListener("click", () => {
    markShopUsed();
    if (filters.sharedList) Object.assign(filters, { sharedList: null, lista: true });
    else filters.lista = !filters.lista;
    applyFilters();
  });
  els.clear.addEventListener("click", () => {
    clearTimeout(qTimer);
    qTimer = 0;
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
    const response = await fetch(EN ? "/productos/catalogo-us.json" : "/productos/catalogo-es.json",
      { signal: AbortSignal.timeout?.(10000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    catalog = await response.json();
  } catch (error) {
    els.status.textContent = T.catalogError;
    return;
  }
  const validCodes = new Set();
  for (const category of catalog.categories) {
    for (const p of category.products) {
      const item = { ...p, category };
      item.idx = buildSearchIndex(withVariantText(item));
      products.push(item);
      validCodes.add(p.code);
    }
  }
  let prunedSaved = false;
  for (const code of [...savedCodes]) {
    if (!validCodes.has(code)) { savedCodes.delete(code); prunedSaved = true; }
  }
  if (prunedSaved) writeSaved();
  let prunedChecked = false;
  for (const code of [...checkedCodes]) {
    if (!savedCodes.has(code)) { checkedCodes.delete(code); prunedChecked = true; }
  }
  if (prunedChecked) writeChecked();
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
