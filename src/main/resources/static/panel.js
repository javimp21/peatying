// Panel privado: métricas y conversaciones. Lee /api/admin/* con la clave del panel.
// Todo lo que escribieron los visitantes se pinta con textContent (como texto), nunca como HTML.

// La clave solo sirve para abrir una sesión, que queda en una cookie que JavaScript no puede leer (ver AdminController).
const OLD_TOKEN_KEY = "rp-panel-token";   // aquí se guardaba la clave antes: se usa una última vez y se borra
const $ = (id) => document.getElementById(id);
let conversations = [];
let suggestions = [];

// aws/panel.ps1 abre peatying.com/panel#t=CLAVE: la leemos y la quitamos de la dirección.
// (Lo que va tras # nunca se envía al servidor ni queda en sus registros.)
// Con "&movil" (código QR de aws/panel.ps1 -Movil) la clave se queda en la dirección: en el iPhone, el icono
// de "Añadir a pantalla de inicio" guarda la dirección y no comparte datos con Safari.
function keyInAddress() {
  if (!location.hash.startsWith("#t=")) return null;
  return decodeURIComponent(location.hash.slice(3).split("&")[0]);
}
let startupKey = keyInAddress();
if (startupKey && !location.hash.includes("&movil")) history.replaceState(null, "", location.pathname);
try {
  startupKey = startupKey || localStorage.getItem(OLD_TOKEN_KEY);
  localStorage.removeItem(OLD_TOKEN_KEY);
} catch (e) { /* nada */ }

async function api(path) {
  const response = await fetch(path);
  if (response.status === 401 || response.status === 404) throw new Error("clave");
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json();
}

async function openSession(key) {
  const response = await fetch("/api/admin/session", { method: "POST", headers: { Authorization: `Bearer ${key}` } });
  if (response.status === 401 || response.status === 404) throw new Error("clave");
  if (response.status === 429) throw new Error("intentos");
  if (!response.ok) throw new Error("HTTP " + response.status);
}

async function show() {
  const [summary, list, inbox] = await Promise.all([
    api("/api/admin/summary"),
    api(`/api/admin/conversations?internas=${$("internal").checked}`),
    api("/api/admin/suggestions"),
  ]);
  $("login").hidden = true;
  $("content").hidden = false;
  renderSummary(summary);
  conversations = list;
  renderConversations();
  suggestions = inbox;
  if (summary.pendingSuggestions > 0) $("suggestions-fold").open = true;
  renderSuggestions();
}

// Primero con la sesión que ya haya; sin ella, se abre una si hay clave a mano. Así, abrir el panel muchas veces
// (el icono del móvil lleva la clave en la dirección) no abre una sesión nueva cada vez.
async function load() {
  try {
    await show();
  } catch (e) {
    if (e.message !== "clave") return alert("No se pudieron cargar los datos: " + e.message);
    const key = startupKey || keyInAddress();
    startupKey = null;
    if (!key) return showLogin();
    await enter(key);
  }
}

async function enter(key) {
  try {
    await openSession(key);
    await show();
  } catch (e) {
    if (e.message === "clave") showLogin("La clave no es correcta.");
    else if (e.message === "intentos") showLogin("Demasiados intentos. Prueba dentro de una hora.");
    else alert("No se pudieron cargar los datos: " + e.message);
  }
}

function showLogin(error) {
  $("content").hidden = true;
  $("login").hidden = false;
  $("login-error").hidden = !error;
  $("login-error").textContent = error || "";
  $("token").focus();
}

$("login").addEventListener("submit", (event) => {
  event.preventDefault();
  const key = $("token").value.trim();
  $("token").value = "";
  enter(key);
});
$("logout").addEventListener("click", async () => {
  // Para no salir sin querer: después habría que volver a abrirlo con aws/panel.ps1.
  if (!confirm("¿Salir del panel? Se cerrará la sesión de este navegador.")) return;
  try {
    const response = await fetch("/api/admin/session", { method: "DELETE" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    showLogin();
  } catch (e) {
    alert("No se pudo cerrar la sesión: " + e.message);
  }
});
$("reload").addEventListener("click", load);
$("internal").addEventListener("change", load);
$("search").addEventListener("input", renderConversations);
$("only-down").addEventListener("change", renderConversations);
$("sug-pending").addEventListener("change", renderSuggestions);
$("sug-kind").addEventListener("change", renderSuggestions);

// --- Resumen ------------------------------------------------------------------------

const num = (n) => Number(n || 0).toLocaleString("es-ES");

/** Para qué lee cada rastreador, según lo que cuenta cada compañía. El nombre sale de ahí: ver AiBotCounter. */
const BOT_PURPOSE = {
  "ChatGPT-User": "para responder a alguien",
  "Claude-User": "para responder a alguien",
  "Perplexity-User": "para responder a alguien",
  "Meta-ExternalFetcher": "para responder a alguien",
  "MistralAI-User": "para responder a alguien",
  "OAI-SearchBot": "para su buscador",
  "Claude-SearchBot": "para su buscador",
  "PerplexityBot": "para su buscador",
  "DuckAssistBot": "para su buscador",
};

function renderAiBots(rows) {
  const total = (key) => {
    const sums = new Map();
    rows.forEach((r) => sums.set(r[key], (sums.get(r[key]) || 0) + Number(r.hits)));
    return [...sums].sort((a, b) => b[1] - a[1]);
  };
  const bots = total("bot").map(([bot, hits]) => [`${bot} · ${BOT_PURPOSE[bot] || "para entrenar o indexar"}`, hits]);
  fillTable($("ai-bots"), bots);
  fillTable($("ai-pages"), total("page"));
  $("ai-bots-top").textContent = top3(total("bot")) || "Ninguna lectura todavía";
}

const VERDICT_LABEL = {
  in_catalog: "En guía", clean_candidate: "Pinta bien · falta en guía", avoid: "No pasa filtro",
  unknown: "Sin ingredientes", not_found: "No encontrado",
};

function renderSummary({ visits, daily, referrers, locations, aiBots, votes, pendingSuggestions, countryVotes,
  barcodeScansTotal, barcodeScansByVerdict, barcodeScans, scannerCleanCandidates,
  voiceTranscriptionsTotal, voiceTranscriptionsLast30d, sectionFunnel, devices }) {
  const sum = (rows, key) => rows.reduce((total, r) => total + Number(r[key] || 0), 0);
  const visitors = sum(visits, "visitors");
  const kpis = [
    ["Visitantes", num(visitors)],
    ["Conversaciones", num(sum(daily, "conversations"))],
    ["Preguntas", num(sum(daily, "questions"))],
    ["Coste IA", sum(daily, "cost").toLocaleString("es-ES", { style: "currency", currency: "USD" })],
    ["Votos 👍 / 👎", `${num(votes.up)} / ${num(votes.down)}`],
    ["Sugerencias pendientes", num(pendingSuggestions)],
    ["Escaneos", num(barcodeScansTotal)],
    ["Voz (30d / total)", `${num(voiceTranscriptionsLast30d)} / ${num(voiceTranscriptionsTotal)}`],
    ["Móvil", mobilePct(devices)],
    // De la suma de los días, no la media de porcentajes: un día de 5 visitantes no pesa como uno de 200.
    ["Visitantes que preguntan", visitors ? `${Math.round(100 * sum(visits, "askers") / visitors)} %` : "–"],
  ];
  $("kpis").replaceChildren(...kpis.map(([label, value]) => {
    const box = document.createElement("div");
    const v = document.createElement("strong");
    v.textContent = value;
    const l = document.createElement("span");
    l.textContent = label;
    box.append(v, l);
    return box;
  }));
  renderChart(visits);
  fillTable($("referrers"), referrers.map((r) => [r.origin, r.visitors]));
  fillTable($("locations"), locations.map((r) => [r.country, r.visitors]));
  // Con el desplegable cerrado, los tres primeros se ven igualmente en la cabecera.
  $("referrers-top").textContent = top3(referrers.map((r) => [r.origin, r.visitors]));
  $("locations-top").textContent = top3(locations.map((r) => [r.country, r.visitors]));
  const requested = (countryVotes || []).map((r) => [r.country, r.votes]);
  fillTable($("country-votes"), requested);
  $("country-votes-top").textContent = top3(requested) || "Ninguno todavía";
  renderBarcodeScans(barcodeScans || []);
  renderScannerCandidates(scannerCleanCandidates || []);
  renderSectionFunnel(sectionFunnel || []);
  renderDevices(devices || []);
  $("barcode-scans-top").textContent = `${num(barcodeScansTotal)} escaneos`;
  $("barcode-verdicts").textContent = (barcodeScansByVerdict || [])
    .map((r) => `${VERDICT_LABEL[r.verdict] || r.verdict} ${num(r.scans)}`).join(" · ");
  renderAiBots(aiBots);
}

const pct = (n, total) => (total ? `${num(n)} (${Math.round((100 * n) / total)} %)` : "–");
const ratio = (n, total) => (total ? `${num(n)} / ${num(total)} (${Math.round((100 * n) / total)} %)` : "–");

function deviceCount(devices, name) {
  const row = devices.find((d) => d.device === name);
  return row ? Number(row.visitors) : 0;
}

function mobilePct(devices) {
  const mobile = deviceCount(devices || [], "mobile");
  const total = mobile + deviceCount(devices || [], "desktop");
  return total ? `${Math.round((100 * mobile) / total)} %` : "–";
}

function renderDevices(devices) {
  const mobile = deviceCount(devices, "mobile");
  const desktop = deviceCount(devices, "desktop");
  const total = mobile + desktop;
  fillTable($("devices"), total ? [["Móvil", pct(mobile, total)], ["Ordenador", pct(desktop, total)]] : []);
  $("devices-top").textContent = total ? `Móvil ${mobilePct(devices)}` : "";
}

function renderSectionFunnel(scopes) {
  const table = $("section-funnel");
  const visitors = scopes.length ? Number(scopes[0].visitors) : 0;
  if (!visitors) {
    table.replaceChildren();
    $("section-funnel-since").textContent = "Todavía sin datos (empieza a contar desde hoy).";
    $("section-funnel-top").textContent = "";
    return;
  }
  const since = scopes[0].since ? scanDate.format(new Date(scopes[0].since)) : "";
  $("section-funnel-since").textContent = `Visitantes medidos desde el ${since}, un visitante por día.`;
  $("section-funnel-top").textContent = `${num(visitors)} visitantes`;
  const n = (scope, key) => Number(scope[key] || 0);
  const rows = [
    ["Visitantes medidos", (s) => num(n(s, "visitors"))],
    ["Visitan el chat", (s) => pct(n(s, "saw_chat"), n(s, "visitors"))],
    ["Visitan la guía", (s) => pct(n(s, "saw_shop"), n(s, "visitors"))],
    ["Entran por el chat → luego van a la guía", (s) => ratio(n(s, "chat_to_shop"), n(s, "entry_chat"))],
    ["Entran por la guía → luego van al chat", (s) => ratio(n(s, "shop_to_chat"), n(s, "entry_shop"))],
    ["Preguntan (de los que visitan el chat)", (s) => ratio(n(s, "chat_asked"), n(s, "saw_chat"))],
    ["Usan la guía (de los que visitan la guía)", (s) => ratio(n(s, "shop_used"), n(s, "saw_shop"))],
    ["Desde móvil", (s) => ratio(n(s, "mobile"), n(s, "with_device"))],
  ];
  const head = document.createElement("tr");
  for (const label of ["Métrica", ...scopes.map((s) => s.scope)]) {
    const th = document.createElement("th");
    th.textContent = label;
    head.append(th);
  }
  table.replaceChildren(head, ...rows.map(([label, cell]) => {
    const tr = document.createElement("tr");
    const first = document.createElement("td");
    first.textContent = label;
    tr.append(first, ...scopes.map((s) => {
      const td = document.createElement("td");
      td.textContent = cell(s);
      return td;
    }));
    return tr;
  }));
}

const scanDate = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "short", year: "numeric" });

function renderBarcodeScans(rows) {
  if (!rows.length) return fillTable($("barcode-scans"), []);
  $("barcode-scans").replaceChildren(...rows.map((r) => {
    const tr = document.createElement("tr");
    const first = document.createElement("td");
    const label = [r.name, r.brand].filter(Boolean).join(" · ");
    first.textContent = label ? `${r.code} · ${label}` : r.code;
    if (!label) {
      const link = document.createElement("a");
      link.href = `https://www.google.com/search?q=${encodeURIComponent(r.code)}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Buscar EAN ↗";
      first.append(document.createTextNode(" · "), link);
    }
    const second = document.createElement("td");
    const date = r.last_at ? scanDate.format(new Date(r.last_at)) : "";
    second.textContent = [VERDICT_LABEL[r.verdict] || r.verdict, num(r.scans), date].filter(Boolean).join(" · ");
    tr.append(first, second);
    return tr;
  }));
}

function renderScannerCandidates(rows) {
  $("scanner-candidates-top").textContent = `${num(rows.length)} códigos`;
  if (!rows.length) return fillTable($("scanner-candidates"), []);
  $("scanner-candidates").replaceChildren(...rows.map((r) => {
    const tr = document.createElement("tr");
    const first = document.createElement("td");
    const label = [r.name, r.brand].filter(Boolean).join(" · ");
    first.textContent = label ? `${r.code} · ${label}` : r.code;
    const second = document.createElement("td");
    const date = r.last_at ? scanDate.format(new Date(r.last_at)) : "";
    second.textContent = [r.store, r.country, `${num(r.scans)} esc.`, date].filter(Boolean).join(" · ");
    tr.append(first, second);
    return tr;
  }));
}

const top3 = (rows) => rows.slice(0, 3).map(([name, n]) => `${name} ${num(n)}`).join(" · ");

/** Barras por día hechas a mano en SVG (la web no carga librerías de fuera). */
function renderChart(rows) {
  const box = $("chart");
  if (rows.length === 0) { box.textContent = "Todavía no hay visitas."; return; }
  // Cada día tiene su ancho fijo (step), lo justo para que quepan sus cifras: con muchos días el dibujo es más
  // ancho que la pantalla y el recuadro se desplaza en horizontal (empieza mostrando los últimos días).
  // (24 de margen a la derecha: la fecha de la última barra es más ancha que la barra).
  const H = 180, pad = 8, top = 42, step = 44, bar = 28;  // top: sitio para las dos cifras encima de la barra más alta
  const W = pad + rows.length * step + 24;
  const max = Math.max(...rows.map((r) => Number(r.visitors)), 1);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${top + H + 24}`);
  svg.setAttribute("width", W);
  svg.setAttribute("height", top + H + 24);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Visitantes por día");
  const rect = (x, y, w, h, cls, title) => {
    const r = document.createElementNS(svg.namespaceURI, "rect");
    Object.entries({ x, y, width: w, height: Math.max(h, 0) }).forEach(([k, v]) => r.setAttribute(k, v));
    r.setAttribute("class", cls);
    const t = document.createElementNS(svg.namespaceURI, "title");
    t.textContent = title;
    r.appendChild(t);
    svg.appendChild(r);
  };
  rows.forEach((r, i) => {
    const x = pad + i * step, hv = (r.visitors / max) * H, ha = (r.askers / max) * H;
    rect(x, top + H - hv, bar, hv, "bar-visits", `${r.day}: ${r.visitors} visitantes`);
    rect(x, top + H - ha, bar, ha, "bar-askers", `${r.day}: ${r.askers} preguntan`);
  });
  const label = (x, y, text, cls) => {
    const t = document.createElementNS(svg.namespaceURI, "text");
    t.setAttribute("x", x); t.setAttribute("y", y); t.setAttribute("text-anchor", "middle");
    if (cls) t.setAttribute("class", cls);
    t.textContent = text;
    svg.appendChild(t);
  };
  // Debajo de cada barra su fecha; encima, cuántos visitantes hubo y qué parte preguntó.
  rows.forEach((r, i) => {
    const x = pad + i * step + bar / 2, barTop = top + H - (r.visitors / max) * H;
    label(x, top + H + 19, `${r.day.slice(8)}/${r.day.slice(5, 7)}`);
    if (Number(r.visitors) > 0) {
      label(x, barTop - 23, String(r.visitors), "chart-count");
      label(x, barTop - 5, `${Math.round(100 * r.askers / r.visitors)}%`);
    }
  });
  box.replaceChildren(svg);
  box.scrollLeft = box.scrollWidth;     // lo último, a la vista
}

function fillTable(table, rows) {
  table.replaceChildren(...(rows.length ? rows : [["Todavía nada", ""]]).map(([name, n]) => {
    const tr = document.createElement("tr");
    const a = document.createElement("td");
    a.textContent = name;
    const b = document.createElement("td");
    b.textContent = n;
    tr.append(a, b);
    return tr;
  }));
}

// --- Sugerencias -------------------------------------------------------------------

const STATUS_LABEL = { pending: "Pendiente", reviewed: "Revisada", dismissed: "Descartada" };

async function setSuggestionStatus(id, status, button) {
  if (button) button.disabled = true;
  try {
    const response = await fetch(`/api/admin/suggestions/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
    });
    if (!response.ok) return alert("No se pudo actualizar: HTTP " + response.status);
    const item = suggestions.find((s) => s.id === id);
    if (item) {
      item.status = status;
      if (status !== "pending") item.photoIds = [];
    }
    const pending = suggestions.filter((s) => s.status === "pending").length;
    const kpi = [...$("kpis").children].find((box) => box.lastChild.textContent === "Sugerencias pendientes");
    if (kpi) kpi.firstChild.textContent = num(pending);
    renderSuggestions();
  } catch (e) {
    alert("No se pudo actualizar: " + e.message);
  } finally {
    if (button) button.disabled = false;
  }
}

function suggestionCard(s) {
  const card = document.createElement("div");
  card.className = "msg msg-sug";
  const head = document.createElement("small");
  head.textContent = [s.kind === "product" ? "Producto" : "Feedback", STATUS_LABEL[s.status] || s.status,
    when.format(new Date(s.at)), s.country || "país desconocido", s.page || ""].filter(Boolean).join(" · ");
  card.append(head);
  if (s.product) {
    const product = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = s.product;
    product.append(strong, document.createTextNode(s.store ? ` · ${s.store}` : ""));
    card.append(product);
  }
  if (s.url && /^https?:\/\//i.test(s.url)) {
    const p = document.createElement("p");
    const a = document.createElement("a");
    a.href = s.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = s.url;
    p.append(a);
    card.append(p);
  }
  if (s.message) {
    const text = document.createElement("p");
    text.textContent = s.message;
    card.append(text);
  }
  if ((s.photoIds || []).length) {
    const gallery = document.createElement("div");
    gallery.className = "panel-sug-photos";
    for (const photoId of s.photoIds) {
      const url = `/api/admin/suggestions/${s.id}/photos/${photoId}`;
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener";
      const img = document.createElement("img");
      img.src = url;
      img.alt = "Foto adjunta";
      img.loading = "lazy";
      link.append(img);
      const download = document.createElement("a");
      download.href = url;
      download.download = "";
      download.textContent = "Descargar";
      gallery.append(link, download);
    }
    card.append(gallery);
  }
  if (s.contact) {
    const contact = document.createElement("p");
    contact.className = "panel-sub";
    contact.textContent = "Contacto: " + s.contact;
    card.append(contact);
  }
  const actions = document.createElement("div");
  actions.className = "panel-sug-actions";
  const buttons = s.status === "pending"
    ? [["Revisado", "reviewed"], ["Descartar", "dismissed"]] : [["Reabrir", "pending"]];
  for (const [label, status] of buttons) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ghost";
    b.textContent = label;
    b.addEventListener("click", () => setSuggestionStatus(s.id, status, b));
    actions.append(b);
  }
  card.append(actions);
  return card;
}

function renderSuggestions() {
  const onlyPending = $("sug-pending").checked;
  const kind = $("sug-kind").value;
  const shown = suggestions.filter((s) => (!onlyPending || s.status === "pending") && (!kind || s.kind === kind));
  const pending = suggestions.filter((s) => s.status === "pending").length;
  $("suggestions-top").textContent = `${pending} pendiente${pending === 1 ? "" : "s"} de ${suggestions.length}`;
  if (shown.length) $("suggestions").replaceChildren(...shown.map(suggestionCard));
  else {
    const empty = document.createElement("p");
    empty.className = "panel-sub";
    empty.textContent = "No hay sugerencias con este filtro.";
    $("suggestions").replaceChildren(empty);
  }
}

// --- Conversaciones ----------------------------------------------------------------

const when = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});

function renderConversations() {
  const query = $("search").value.trim().toLowerCase();
  const onlyDown = $("only-down").checked;
  const shown = conversations.filter((c) =>
    (!onlyDown || c.messages.some((m) => m.feedback === -1))
    && (!query || c.messages.some((m) => m.content.toLowerCase().includes(query))));
  $("count").textContent = `${shown.length} de ${conversations.length} conversaciones`;
  $("conversations").replaceChildren(...shown.map(conversationCard));
}

function conversationCard(c) {
  const details = document.createElement("details");
  details.className = "conv" + (c.internal ? " conv-internal" : "");
  const summary = document.createElement("summary");
  const questions = c.messages.filter((m) => m.role === "user");
  const title = document.createElement("strong");
  title.textContent = questions[0]?.content.slice(0, 140) ?? "(sin preguntas)";
  const meta = document.createElement("span");
  const place = c.country || "país desconocido";
  const down = c.messages.filter((m) => m.feedback === -1).length;
  const up = c.messages.filter((m) => m.feedback === 1).length;
  // La hora de la última pregunta (las conversaciones vienen ordenadas por ella); si empezó antes, también el inicio.
  const last = when.format(new Date(c.last_at || c.started));
  const started = when.format(new Date(c.started));
  meta.textContent = [last === started ? last : `${last} (empezó ${started})`, place, c.referrer || "directo",
    `${questions.length} pregunta${questions.length === 1 ? "" : "s"}`,
    up ? `${up} 👍` : "", down ? `${down} 👎` : "", c.document_name ? `📄 ${c.document_name}` : "",
    c.internal ? "nuestra" : ""].filter(Boolean).join(" · ");
  summary.append(title, meta);
  details.appendChild(summary);

  // Los mensajes se crean al abrirla: con cientos de conversaciones, la página va más ligera.
  details.addEventListener("toggle", () => {
    if (!details.open || details.querySelector(".msg")) return;
    if (c.document_text) {
      const doc = document.createElement("div");
      doc.className = "msg msg-doc";
      const head = document.createElement("small");
      head.textContent = `Documento adjunto · ${c.document_name || "sin nombre"} (texto extraído, sin datos personales)`;
      const text = document.createElement("p");
      text.textContent = c.document_text;
      doc.append(head, text);
      details.appendChild(doc);
    }
    for (const m of c.messages) {
      const div = document.createElement("div");
      div.className = `msg msg-${m.role}`;
      const head = document.createElement("small");
      head.textContent = (m.role === "user" ? "Pregunta" : "Respuesta") + " · " + when.format(new Date(m.at))
        + (m.latency_ms ? ` · ${(m.latency_ms / 1000).toFixed(1)} s` : "")
        + (m.feedback === 1 ? " · 👍" : m.feedback === -1 ? " · 👎" : "");
      const text = document.createElement("p");
      text.textContent = m.content.replace(/\*\*/g, "");   // sin los ** de la negrita: se lee mejor
      div.append(head, text);
      if (m.feedback_reason) {
        const why = document.createElement("p");
        why.className = "msg-reason";
        why.textContent = "Qué ha fallado, según quien votó: " + m.feedback_reason;
        div.appendChild(why);
      }
      details.appendChild(div);
    }
  }, { once: false });
  return details;
}

load();
