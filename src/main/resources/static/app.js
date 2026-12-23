// Lógica de la página del chat. JavaScript sin frameworks: solo el navegador.

// La misma página sirve en español (/) y en inglés (/en): el idioma lo dice <html lang>.
const LANG = document.documentElement.lang === "en" ? "en" : "es";

const EXAMPLES_EN = [
  "Why did he recommend sugar?",
  "What did he think of vegetable oils?",
  "What did he think of serotonin?",
  "Why is CO2 protective?",
  "What did he say about gelatin?",
  "Is coffee good or bad?",
  "What did he think of cholesterol?",
  "What did he think of academic science?",
  "What is stress for Peat?",
  "What did he say about iron?",
  "Why did he say salt is not bad?",
  "Why did he distrust fish oil?",
  "How can you tell if your thyroid is slow without tests?",
  "Is milk good or bad?",
  "Can drinking a lot of water be bad?",
  "What did he think of vegetables?",
  "Where do hot flashes come from?",
  "Why did he like coconut oil?",
  "Does intelligence depend on metabolism?",
];

const EXAMPLES_ES = [
  "¿Por qué recomendaba el azúcar?",
  "¿Qué opinaba de los aceites vegetales?",
  "¿Qué pensaba de la serotonina?",
  "¿Por qué el CO2 es protector?",
  "¿Qué decía sobre la gelatina?",
  "¿El café es bueno o malo?",
  "¿Qué pensaba del colesterol?",
  "¿Qué opinaba de la ciencia académica?",
  "¿Qué es el estrés para Peat?",
  "¿Qué decía sobre el hierro?",
  // Más curiosas (cada una comprobada: la búsqueda encuentra su artículo en primer lugar).
  "¿Por qué decía que la sal no es mala?",
  "¿Por qué desconfiaba del aceite de pescado?",
  "¿Cómo saber si tu tiroides va lenta sin análisis?",
  "¿La leche es buena o mala?",
  "¿Beber mucha agua puede ser malo?",
  "¿Qué opinaba de las verduras?",
  "¿De dónde vienen los sofocos?",
  "¿Por qué le gustaba el aceite de coco?",
  "¿La inteligencia depende del metabolismo?",
];
const EXAMPLES = LANG === "en" ? EXAMPLES_EN : EXAMPLES_ES;

// Frases que van rotando mientras el bot busca y piensa (sin puntos: los tres puntos los pinta la animación).
const LOADING_PHRASES = [
  "Peatying",
  "Optimizing energy production",
  "Squeezing the oranges",
  "Sunmaxxing",
  "Converting T4 to T3",
  "Lowering serotonin",
  "Sugaring down the cortisol",
];
const FIRST_PHRASE_CYCLES = 2;  // veces que se repite la primera frase antes de pasar a la segunda
const LOADING_CYCLE_MS = 2400;  // solo si las animaciones están desactivadas; si no, manda el CSS (ver showLoading)

// Los textos de la interfaz, en los dos idiomas.
const TEXT = {
  es: {
    firstPlaceholder: "Prueba: «¿Qué pensaba del azúcar?»",
    firstPlaceholderShort: "«¿Es malo el azúcar?»",
    nextPlaceholder: "Escribe otra pregunta…",
    internalOn: "Este navegador ya no cuenta en las métricas.",
    internalOff: "Este navegador vuelve a contar en las métricas.",
    internalNote: "Este navegador no cuenta en las métricas (?interno=0 para volver a contar).",
    clarify: "Aclarar esto",
    clarifyQuestion: "¿Me aclaras esto?",
    askAbout: "Preguntar sobre esto",
    tooLong: (n) => `El texto es demasiado largo: solo caben ${n.toLocaleString("es-ES")} caracteres y se ha cortado el final.`,
    quote: (quote, question) => `Sobre esta parte de tu respuesta anterior: «${quote}»\n\n${question}`,
    genericError: "Algo ha fallado. Inténtalo de nuevo.",
    feedbackSending: "Enviando…",
    feedbackThanks: "¡Gracias! Lo he recibido.",
    feedbackShort: "Escribe al menos unas palabras.",
    feedbackTooMany: "Has enviado varias sugerencias seguidas. Prueba de nuevo dentro de un rato.",
    feedbackError: "No se ha podido enviar. Inténtalo de nuevo.",
    tooMany: "Has hecho muchas preguntas seguidas. Prueba de nuevo dentro de un rato.",
    busy: "Ahora mismo hay mucha gente preguntando. Prueba otra vez en unos segundos.",
    connectionCut: "Se cortó la conexión. Inténtalo de nuevo.",
    noConnection: "No hay conexión con el servidor. Inténtalo de nuevo.",
    docAttached: (name) => `📄 Has adjuntado «${name}». Lo tendré en cuenta en esta conversación.`,
    sources: "Fuentes",
    translateFail: "No se ha podido traducir. Prueba otra vez.",
    translateOld: "Esta conversación guardada es anterior a este ajuste; haz otra pregunta para traducir la fuente.",
    copy: "Copiar",
    copied: "Respuesta copiada.",
    stop: "Parar respuesta",
    sendLabel: "Enviar",
    helpful: "Me ha servido",
    notHelpful: "No me ha servido",
    thanks: "¡Gracias!",
    supportNudge: "¿Te sirve Peatying?",
    supportLink: "Invítame a un zumo de naranja ↗",
    wasHelpful: "¿Te ha servido?",
    share: "Compartir",
    reasonPlaceholder: "¿Qué ha fallado? (opcional: algo incorrecto, que no responda a lo que preguntabas…)",
    reasonLabel: "Qué ha fallado en la respuesta",
    send: "Enviar",
    notNow: "Ahora no",
    reasonThanks: "Gracias: nos sirve para mejorar las respuestas.",
    sendFail: "No se ha podido enviar. Prueba otra vez.",
    shareFail: "No se ha podido crear el enlace. Prueba otra vez.",
    linkCopied: "Enlace copiado. Pégalo donde quieras compartirlo.",
    copyLink: "Copia este enlace:",
    citeLabel: (n) => `Ver el texto original de la fuente ${n}`,
    book: "Libro",
    bookNote: "Por derechos de autor, el texto del libro no se muestra aquí.",
    buyBook: "Comprar el libro en raypeat.com ↗",
    newsletter: "Newsletter",
    newsletterNote: "Por derechos de autor, el texto de la newsletter no se muestra aquí.",
    interview: "Entrevista",
    earlierInInterview: "Antes, en la entrevista:",
    article: "Artículo",
    listen: "Escuchar el audio original",
    readArticle: "Leer el artículo completo",
    transcriptNote: "Transcripción automática del audio original: puede tener algún error.",
    conversation: "Conversación",
    locale: "es-ES",
    rename: "Renombrar",
    renameLabel: (title) => `Renombrar «${title}»`,
    newName: "Nuevo nombre de la conversación",
    remove: "Borrar",
    removeLabel: (title) => `Borrar «${title}»`,
    clearConfirm: "¿Borrar todas las conversaciones guardadas en este navegador?",
    fileTooBig: "El archivo tiene que pesar menos de 5 MB.",
    readingDocument: (name) => `📄 ${name} · leyendo el documento…`,
    documentFail: "No he podido leer el documento. Prueba otra vez.",
    tooManyDocuments: (max) => `Ya hay ${max} documentos en esta conversación. Para adjuntar otro, empieza una nueva.`,
    micStart: "Preguntar por voz",
    micStop: "Parar y pasar a texto",
    listening: (s) => `🔴 Te escucho… ${s} s`,   // corto: en el móvil la caja es estrecha
    transcribing: "🎙️ Pasando a texto…",
    micDenied: "El navegador no deja usar el micrófono. Permítelo para esta web y prueba otra vez.",
    voiceTooLong: "La grabación es demasiado larga: como mucho, un minuto.",
    nothingHeard: "No he oído nada. Prueba otra vez, más cerca del micrófono.",
    voiceFail: "No he podido pasar tu voz a texto. Prueba otra vez.",
  },
  en: {
    firstPlaceholder: "Try: “What did he think of sugar?”",
    firstPlaceholderShort: "“Is sugar really bad?”",
    nextPlaceholder: "Ask another question…",
    internalOn: "This browser no longer counts in the metrics.",
    internalOff: "This browser counts in the metrics again.",
    internalNote: "This browser doesn't count in the metrics (?interno=0 to count again).",
    clarify: "Clarify this",
    clarifyQuestion: "Can you clarify this?",
    askAbout: "Ask about this",
    tooLong: (n) => `The text is too long: only ${n.toLocaleString("en-GB")} characters fit, so the end was cut off.`,
    quote: (quote, question) => `About this part of your previous answer: “${quote}”\n\n${question}`,
    genericError: "Something went wrong. Please try again.",
    feedbackSending: "Sending…",
    feedbackThanks: "Thank you! I've received it.",
    feedbackShort: "Please write at least a few words.",
    feedbackTooMany: "You've sent several suggestions in a row. Please try again in a while.",
    feedbackError: "It couldn't be sent. Please try again.",
    tooMany: "You've asked a lot of questions in a row. Please try again in a while.",
    busy: "A lot of people are asking right now. Please try again in a few seconds.",
    connectionCut: "The connection was cut. Please try again.",
    noConnection: "Can't reach the server. Please try again.",
    docAttached: (name) => `📄 You attached “${name}”. I'll take it into account in this conversation.`,
    sources: "Sources",
    translateFail: "Couldn't translate it. Please try again.",
    translateOld: "This saved conversation predates source translation.",
    copy: "Copy",
    copied: "Answer copied.",
    stop: "Stop answering",
    sendLabel: "Send",
    helpful: "Helpful",
    notHelpful: "Not helpful",
    thanks: "Thanks!",
    supportNudge: "Finding Peatying useful?",
    supportLink: "Buy me an orange juice ↗",
    wasHelpful: "Was this helpful?",
    share: "Share",
    reasonPlaceholder: "What went wrong? (optional: something incorrect, it didn't answer your question…)",
    reasonLabel: "What went wrong with the answer",
    send: "Send",
    notNow: "Not now",
    reasonThanks: "Thanks: it helps us improve the answers.",
    sendFail: "Couldn't send it. Please try again.",
    shareFail: "Couldn't create the link. Please try again.",
    linkCopied: "Link copied. Paste it wherever you want to share it.",
    copyLink: "Copy this link:",
    citeLabel: (n) => `Show the original text of source ${n}`,
    book: "Book",
    bookNote: "For copyright reasons, the book's text isn't shown here.",
    buyBook: "Buy the book at raypeat.com ↗",
    newsletter: "Newsletter",
    newsletterNote: "For copyright reasons, the newsletter's text isn't shown here.",
    interview: "Interview",
    earlierInInterview: "Earlier in the interview:",
    article: "Article",
    listen: "Listen to the original audio",
    readArticle: "Read the full article",
    transcriptNote: "Automatic transcript of the original audio: it may contain errors.",
    conversation: "Conversation",
    locale: "en-GB",
    rename: "Rename",
    renameLabel: (title) => `Rename “${title}”`,
    newName: "New name for the conversation",
    remove: "Delete",
    removeLabel: (title) => `Delete “${title}”`,
    clearConfirm: "Delete all the conversations saved in this browser?",
    fileTooBig: "The file must be smaller than 5 MB.",
    readingDocument: (name) => `📄 ${name} · reading the document…`,
    documentFail: "I couldn't read the document. Please try again.",
    tooManyDocuments: (max) => `This conversation already has ${max} documents. To attach another, start a new one.`,
    micStart: "Ask by voice",
    micStop: "Stop and turn into text",
    listening: (s) => `🔴 Listening… ${s} s`,
    transcribing: "🎙️ Turning into text…",
    micDenied: "The browser won't let the site use the microphone. Allow it for this site and try again.",
    voiceTooLong: "The recording is too long: one minute at most.",
    nothingHeard: "I didn't hear anything. Try again, closer to the microphone.",
    voiceFail: "I couldn't turn your voice into text. Please try again.",
  },
}[LANG];

/** Los errores del servidor vienen en español: en inglés usamos los nuestros, según el código HTTP. */
function serverError(data, status) {
  if (LANG === "es" && data?.error) return data.error;
  return status === 429 ? TEXT.tooMany : status === 503 ? TEXT.busy : TEXT.genericError;
}

// En móvil el ejemplo largo no cabe en una línea y se cortaba a medias: ahí va uno más corto.
const FIRST_PLACEHOLDER = window.matchMedia("(max-width: 640px)").matches ? TEXT.firstPlaceholderShort : TEXT.firstPlaceholder;
const NEXT_PLACEHOLDER = TEXT.nextPlaceholder;
const INTERNAL_KEY = "rp-internal";
const STORAGE_KEY = "rp-chat-v1";      // donde se guardaba la conversación antes (ver forgetOldConversation)

const form = document.getElementById("ask-form");
const input = document.getElementById("question");
input.placeholder = FIRST_PLACEHOLDER;   // el del HTML es el largo; en móvil toca el corto
const sendButton = document.getElementById("send");
const errorBox = document.getElementById("error");
const examplesBox = document.getElementById("examples");
const conversation = document.getElementById("conversation");
const newChatButton = document.getElementById("new-chat");

// El estado de la conversación: la lista de mensajes. La pantalla se dibuja a partir de aquí,
// y es lo que se descarga.
//   { role: "user", text }   |   { role: "bot", text, sources: [{number, title, url, type, text}] }
let messages = [];
// El id de la conversación en el servidor (null hasta la primera respuesta). Con él, el bot recuerda
// lo anterior y entiende preguntas como "¿y por qué?".
let conversationId = null;

// En pantallas táctiles (móvil, tablet) poner el foco en la caja abre el teclado, que tapa media
// pantalla. Ahí solo lo abrimos cuando la persona pulsa la caja; en ordenador, el foco ayuda.
const isTouch = window.matchMedia("(pointer: coarse)").matches;
const focusInputIfDesktop = () => { if (!isTouch) input.focus({ preventScroll: true }); };

// Móvil: al pulsar fuera de la caja, se cierra el teclado (quitando el foco de la caja).
document.addEventListener("pointerdown", (event) => {
  if (isTouch && document.activeElement === input && !event.target.closest("#ask-form")) input.blur();
});

/** Un aviso pequeño abajo que desaparece solo a los 4 segundos. */
function showToast(text) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  toast.textContent = text;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

/**
 * ¿Es este un navegador nuestro? Se marca una vez abriendo peatying.com/?interno (y se desmarca con
 * ?interno=0). Queda guardado en este navegador: sus visitas y preguntas no cuentan en las métricas.
 * No es un secreto ni da ningún permiso: solo sirve para no contarnos a nosotros mismos.
 */
function readInternalFlag() {
  const params = new URLSearchParams(location.search);
  try {
    if (params.has("interno")) {
      const on = params.get("interno") !== "0";
      if (on) localStorage.setItem(INTERNAL_KEY, "1");
      else localStorage.removeItem(INTERNAL_KEY);
      history.replaceState(null, "", location.pathname);   // quitamos ?interno de la dirección
      showToast(on ? TEXT.internalOn : TEXT.internalOff);
    }
    return localStorage.getItem(INTERNAL_KEY) === "1";
  } catch (e) {
    return false;                       // sin almacenamiento: contamos la visita, no pasa nada
  }
}

// --- Preguntar sobre un trozo de la respuesta ----------------------------------
// Al seleccionar texto de una respuesta aparece un botón flotante para pedir que lo aclare o lo amplíe,
// sin tener que copiar el trozo y pegarlo en la caja.
const MAX_FRAGMENT = 200;          // la pregunta entera (cita incluida) tiene un máximo de MAX_QUESTION caracteres
const MAX_QUESTION = 3000;         // da para pegar una analítica; igual que MAX_QUESTION_LENGTH en ChatController

const selectionAsk = document.createElement("div");
selectionAsk.className = "selection-ask";
selectionAsk.hidden = true;
let selectedFragment = "";

// "Aclarar esto" pregunta directamente; "Preguntar sobre esto" deja la cita encima de la caja
// (como al responder a un mensaje en WhatsApp) para que la persona escriba su pregunta.
const SELECTION_ACTIONS = [
  [TEXT.clarify, (fragment) => ask(TEXT.clarifyQuestion, fragment)],
  [TEXT.askAbout, (fragment) => { setReply(fragment); input.focus(); }],
];
for (const [label, action] of SELECTION_ACTIONS) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  // mousedown cancelado: si no, el clic quitaría la selección antes de llegar al botón.
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => {
    const fragment = selectedFragment;
    hideSelectionAsk();
    window.getSelection().removeAllRanges();
    action(fragment);
  });
  selectionAsk.appendChild(button);
}
// En móvil, el menú del propio sistema (Copiar, Buscar…) sale pegado a la selección, encima o debajo
// según el navegador, y taparía el botón. Ahí lo fijamos abajo, encima de la caja de texto.
if (isTouch) {
  selectionAsk.classList.add("docked");
  form.insertBefore(selectionAsk, document.getElementById("reply"));
} else {
  document.body.appendChild(selectionAsk);
}

// La cita que se está respondiendo (o null). Al bot se le manda delante de la pregunta.
let replyQuote = null;
const replyBox = document.getElementById("reply");
const replyText = document.getElementById("reply-text");
document.getElementById("reply-cancel").addEventListener("click", () => { clearReply(); input.focus(); });

function setReply(fragment) {
  replyQuote = fragment;
  replyText.textContent = fragment;
  replyBox.hidden = false;
  // La cita también ocupa sitio en los MAX_QUESTION caracteres: dejamos para la pregunta solo lo que queda.
  input.maxLength = MAX_QUESTION - withQuote("", fragment).length;
}

function clearReply() {
  replyQuote = null;
  replyBox.hidden = true;
  input.maxLength = MAX_QUESTION;
}

// Al pegar algo más largo de lo que cabe, el navegador lo corta sin decir nada (maxlength).
// Avisamos, para que nadie crea que se ha mandado entero (p. ej. una analítica larga).
input.addEventListener("paste", (event) => {
  const pasted = event.clipboardData?.getData("text") ?? "";
  const selected = input.selectionEnd - input.selectionStart;
  if (input.value.length - selected + pasted.length > input.maxLength) {
    showToast(TEXT.tooLong(input.maxLength));
  }
});

/** Lo que recibe el bot: la parte de su respuesta a la que se refiere la pregunta, y la pregunta. */
function withQuote(question, quote) {
  return quote ? TEXT.quote(quote, question) : question;
}

// selectionchange salta con el ratón, con el dedo y con el teclado. Esperamos un poco a que la
// selección se quede quieta para no mover el botón con cada letra que se añade.
let selectionTimer;
document.addEventListener("selectionchange", () => {
  clearTimeout(selectionTimer);
  selectionTimer = setTimeout(updateSelectionAsk, 200);
});

function updateSelectionAsk() {
  const selection = window.getSelection();
  if (selection.isCollapsed || selection.rangeCount === 0 || sendButton.disabled) return hideSelectionAsk();

  // Solo dentro de UNA respuesta ya terminada (no en la que se está escribiendo ni en las preguntas).
  const range = toWholeWords(selection.getRangeAt(0));
  const start = elementOf(range.startContainer)?.closest(".message.bot:not(.live) .answer-body");
  const end = elementOf(range.endContainer)?.closest(".message.bot:not(.live) .answer-body");
  if (!start || start !== end) return hideSelectionAsk();

  // El texto sin los botones de cita: seleccionando "…el azúcar [2]." no queremos que salga "el azúcar 2."
  const copy = document.createElement("div");
  copy.appendChild(range.cloneContents());
  copy.querySelectorAll(".cite").forEach((cite) => cite.remove());
  let fragment = copy.textContent.replace(/\s+/g, " ").trim();
  if (!hasSomethingToExplain(fragment)) return hideSelectionAsk();
  if (fragment.length > MAX_FRAGMENT) fragment = fragment.slice(0, MAX_FRAGMENT).trimEnd() + "…";
  selectedFragment = fragment;

  // Debajo de la selección: encima suele estar el menú del propio móvil (Copiar, Buscar…).
  // getBoundingClientRect da la posición en la ventana; sumando el scroll la pasamos a la página.
  selectionAsk.hidden = false;
  if (isTouch) return;                  // en móvil va fijo encima de la caja: no hay que colocarlo
  const rect = range.getBoundingClientRect();
  const width = selectionAsk.offsetWidth;
  const left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2),
                        document.documentElement.clientWidth - width - 8);
  selectionAsk.style.left = `${left + window.scrollX}px`;
  selectionAsk.style.top = `${rect.bottom + window.scrollY + 10}px`;
}

// Palabras que solas no significan nada: seleccionar "de" o "por la" no tiene nada que aclarar.
const EMPTY_WORDS = new Set(("a al con de del el en es esa ese eso esta este esto la las le les lo los más muy " +
  "no o para pero por que se sin sobre son su sus un una y " +
  "and the for are but not you all can had her was one our out has his how its may new now old see two way who " +
  "did get let put say she too use that this with have from they will been more when what were than them some into " +
  "only also which there their would about could other these").split(" "));

/** ¿Hay en el trozo al menos una palabra con significado propio ("prolactina", "tiroides")? */
function hasSomethingToExplain(fragment) {
  const words = fragment.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  return words.some((word) => word.length >= 3 && !EMPTY_WORDS.has(word));
}

function hideSelectionAsk() {
  selectionAsk.hidden = true;
}

/**
 * Copia de la selección ampliada a palabras completas: es fácil soltar el dedo o el ratón a mitad
 * de palabra, y "ales: valoraba … de pollo co" se entiende peor que "tradicionales: … como".
 */
function toWholeWords(original) {
  const range = original.cloneRange();
  const isLetter = (char) => /[\p{L}\p{N}]/u.test(char);
  if (range.startContainer.nodeType === Node.TEXT_NODE) {
    const text = range.startContainer.data;
    let i = range.startOffset;
    // Solo si la selección corta una palabra (letra a los dos lados); si empieza en un espacio, se queda.
    if (isLetter(text[i] ?? "")) while (i > 0 && isLetter(text[i - 1])) i--;
    range.setStart(range.startContainer, i);
  }
  if (range.endContainer.nodeType === Node.TEXT_NODE) {
    const text = range.endContainer.data;
    let i = range.endOffset;
    if (i > 0 && isLetter(text[i - 1])) while (i < text.length && isLetter(text[i])) i++;
    range.setEnd(range.endContainer, i);
  }
  return range;
}

/** El elemento que contiene un nodo (si el nodo es un trozo de texto, su padre). */
function elementOf(node) {
  return node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
}

// --- Easter egg: pulsar la mascota exprime una naranja -------------------------------
const juicer = document.getElementById("juicer");
const mascot = document.getElementById("mascot");
const mascotImage = mascot.querySelector("img");
const MASCOT_HELLO = mascotImage.src;
const MASCOT_DRINKING = "/img/mascota/drinking.webp";   // mismo lienzo que hello.webp: al cambiarla no da un salto
let juicerTimer;
mascot.addEventListener("click", () => {
  closeJuicer();                                     // por si se estaba bebiendo el anterior
  new Image().src = MASCOT_DRINKING;                 // que esté descargada cuando le toque
  juicer.hidden = false;
  // Al lado de la mascota: a la derecha si cabe en la pantalla y si no a la izquierda, a la altura de sus pies.
  const rect = mascot.getBoundingClientRect();
  const width = juicer.offsetWidth;
  const height = juicer.offsetHeight;
  const pageWidth = document.documentElement.clientWidth;
  const left = rect.right + 8 + width <= pageWidth - 8 ? rect.right + 8 : Math.max(8, rect.left - width - 8);
  juicer.style.left = `${left + window.scrollX}px`;
  juicer.style.top = `${rect.bottom - height + window.scrollY}px`;
  // Quitar y volver a poner la clase reinicia la animación. Leer offsetWidth obliga al navegador a
  // aplicar el cambio entre medias; sin eso, juntaría las dos cosas y no se repetiría.
  juicer.classList.remove("play");
  void juicer.offsetWidth;
  juicer.classList.add("play");
  juicerTimer = setTimeout(() => {                   // cuando ya se ha desvanecido (ver juicer-out en el CSS)
    closeJuicer();
    mascotImage.src = MASCOT_DRINKING;               // y se bebe el zumo
    juicerTimer = setTimeout(closeJuicer, 3500);
  }, 4300);
});

function closeJuicer() {
  clearTimeout(juicerTimer);
  juicer.hidden = true;
  juicer.classList.remove("play");
  mascotImage.src = MASCOT_HELLO;
}

// --- La mascota, un tentetieso: si le pasas el ratón rápido por encima, se balancea ---------
// Al entrar el ratón recibe un empujón hacia donde iba, proporcional a su velocidad (despacio no la mueve).
// Luego es un muelle amortiguado: vuelve a ponerse recta, pasándose cada vez menos, hasta pararse.
const SWAY_STIFFNESS = 60;      // cuánto tira el muelle hacia la posición recta (más = oscila más rápido)
const SWAY_DAMPING = 3;         // cuánto frena (menos = más rebotes)
const SWAY_MIN_SPEED = 0.3;     // px/ms por debajo de los cuales no hay empujón
const SWAY_MAX_PUSH = 220;      // grados/s como mucho: que no acabe tumbada
let pointerX = null, pointerTime = 0;
let swayAngle = 0, swaySpeed = 0, swayFrame = 0, swayTime = 0;

// Dónde estaba el ratón la última vez: la velocidad se calcula al entrar, desde ese punto hasta el de entrada.
document.addEventListener("pointermove", (event) => {
  pointerX = event.clientX;
  pointerTime = event.timeStamp;
}, { passive: true });

mascot.addEventListener("pointerenter", (event) => {
  if (event.pointerType !== "mouse" || pointerX === null) return;
  pushMascot((event.clientX - pointerX) / Math.max(1, event.timeStamp - pointerTime));   // px/ms
});

// En el móvil, lo mismo al pasar el dedo por encima. Con touchmove, que sigue llegando mientras la página
// se desplaza (los eventos pointer se cancelan en cuanto el navegador empieza a hacer scroll).
let touchX = null, touchTime = 0, touchInside = false;
document.addEventListener("touchstart", (event) => {
  const touch = event.touches[0];
  touchX = touch.clientX;
  touchTime = event.timeStamp;
  touchInside = isOverMascot(touch);
}, { passive: true });
document.addEventListener("touchmove", (event) => {
  if (touchX === null) return;
  const touch = event.touches[0];
  const inside = isOverMascot(touch);
  if (inside && !touchInside) pushMascot((touch.clientX - touchX) / Math.max(1, event.timeStamp - touchTime));
  touchInside = inside;
  touchX = touch.clientX;
  touchTime = event.timeStamp;
}, { passive: true });

function isOverMascot(touch) {
  if (document.body.classList.contains("chatting")) return false;
  const rect = mascot.getBoundingClientRect();
  return touch.clientX >= rect.left && touch.clientX <= rect.right && touch.clientY >= rect.top && touch.clientY <= rect.bottom;
}

function pushMascot(pointerSpeed) {
  if (Math.abs(pointerSpeed) < SWAY_MIN_SPEED) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // Ratón hacia la derecha -> se inclina a la derecha (giro positivo, con el eje en los pies).
  // Varios empujones seguidos se suman, pero con el mismo tope.
  swaySpeed = Math.max(-SWAY_MAX_PUSH, Math.min(SWAY_MAX_PUSH, swaySpeed + pointerSpeed * 120));
  if (!swayFrame) {
    swayTime = performance.now();
    swayFrame = requestAnimationFrame(swayStep);
  }
}

function swayStep(now) {
  const dt = Math.min(0.05, (now - swayTime) / 1000);   // segundos; tope por si la pestaña estuvo en segundo plano
  swayTime = now;
  swaySpeed += (-SWAY_STIFFNESS * swayAngle - SWAY_DAMPING * swaySpeed) * dt;
  swayAngle += swaySpeed * dt;
  if (Math.abs(swayAngle) < 0.05 && Math.abs(swaySpeed) < 0.5) {
    swayAngle = swaySpeed = 0;
    swayFrame = 0;
    mascot.style.rotate = "";
    return;
  }
  mascot.style.rotate = `${swayAngle}deg`;
  swayFrame = requestAnimationFrame(swayStep);
}

// --- Gancho: afirmaciones de Peat que chocan con lo habitual ------------------
// Todas están respaldadas en sus textos (ver las páginas de /temas). Van rotando; al pulsar, se pregunta por qué.
const HOOKS_EN = [
  ["Sugar doesn't cause diabetes.", "Why did Peat say that sugar doesn't cause diabetes?"],
  ["Vegetable oils are toxic.", "Why did Peat say that vegetable oils are toxic?"],
  ["Cholesterol protects you.", "Why did Peat say that cholesterol is protective?"],
  ["Serotonin is not the happiness hormone.", "Why did Peat say that serotonin is not the happiness hormone?"],
  ["Salt isn't bad: restricting it is.", "Why did Peat say that restricting salt is harmful?"],
  ["Coffee protects your health.", "Why did Peat say that coffee is good for your health?"],
  ["Estrogen is a stress hormone.", "Why did Peat say that estrogen is a stress hormone?"],
];
const HOOKS_ES = [
  ["El azúcar no causa la diabetes.", "¿Por qué decía Peat que el azúcar no causa la diabetes?"],
  ["Los aceites vegetales son tóxicos.", "¿Por qué decía Peat que los aceites vegetales son tóxicos?"],
  ["El colesterol te protege.", "¿Por qué decía Peat que el colesterol es protector?"],
  ["La serotonina no es la hormona de la felicidad.", "¿Por qué decía Peat que la serotonina no es la hormona de la felicidad?"],
  ["La sal no es mala: restringirla, sí.", "¿Por qué decía Peat que restringir la sal es perjudicial?"],
  ["El café protege tu salud.", "¿Por qué decía Peat que el café es bueno para la salud?"],
  ["El estrógeno es una hormona del estrés.", "¿Por qué decía Peat que el estrógeno es una hormona del estrés?"],
];
const HOOKS = LANG === "en" ? HOOKS_EN : HOOKS_ES;
const HOOK_MS = 6000;
const hookBox = document.getElementById("hook");
const hookClaim = document.getElementById("hook-claim");
let hookIndex = Math.floor(Math.random() * HOOKS.length);
let hookTimer = null;

function showHook() {
  hookClaim.textContent = LANG === "en" ? `“${HOOKS[hookIndex][0]}”` : `«${HOOKS[hookIndex][0]}»`;
  hookBox.classList.remove("hook-in");
  void hookBox.offsetWidth;             // reinicia la animación de entrada
  hookBox.classList.add("hook-in");
}

/**
 * Mide la frase más larga al ancho actual y reserva esa altura (ver .hook-box): así, al cambiar de frase,
 * la caja de pregunta no sube y baja. Se repite si cambia el ancho (girar el móvil, redimensionar).
 */
function reserveHookHeight() {
  if (!hookBox.offsetParent) return;   // oculta (en la conversación): se mide al volver a la portada
  const box = hookClaim.parentNode;
  const by = document.getElementById("hook-by");
  const probe = hookClaim.cloneNode();
  probe.removeAttribute("id");
  probe.style.cssText = "position:absolute; visibility:hidden; left:0; right:0; top:0;";
  box.appendChild(probe);
  const boxRight = box.getBoundingClientRect().right;
  const byWidth = by.offsetWidth + 16;  // la firma y un poco de aire
  const byHeight = by.offsetHeight;
  let needed = 0;
  for (const [claim] of HOOKS) {
    probe.textContent = LANG === "en" ? `“${claim}”` : `«${claim}»`;
    const height = probe.offsetHeight;
    // ¿Dónde acaba la última línea? Si llega a la zona de la firma, esta frase necesita una fila más.
    const range = document.createRange();
    range.selectNodeContents(probe);
    const lines = range.getClientRects();
    const lastLineRight = lines.length ? lines[lines.length - 1].right : 0;
    const lastLineHeight = lines.length ? lines[lines.length - 1].height : 0;
    const clashes = lastLineRight > boxRight - byWidth;
    // Una frase de una línea cabe con la firma debajo; si choca, la firma va en su propia fila.
    needed = Math.max(needed, clashes ? height + byHeight + 4 : Math.max(height, lastLineHeight + byHeight));
  }
  probe.remove();
  hookBox.style.setProperty("--hook-height", `${Math.ceil(needed)}px`);
}
let hookResizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(hookResizeTimer);
  hookResizeTimer = setTimeout(reserveHookHeight, 150);
});

function startHooks() {
  // Con las fuentes ya cargadas: con la de reserva, las frases miden distinto.
  document.fonts.ready.then(reserveHookHeight);
  showHook();
  clearInterval(hookTimer);
  // Con "reducir movimiento" se queda una sola frase fija.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  hookTimer = setInterval(() => {
    if (document.body.classList.contains("chatting") || document.hidden) return;   // solo en la portada visible
    hookIndex = (hookIndex + 1) % HOOKS.length;
    showHook();
  }, HOOK_MS);
}

// "¿Por qué? →" empieza siempre una conversación nueva con esa pregunta.
document.getElementById("hook-why").addEventListener("click", () => {
  const question = HOOKS[hookIndex][1];
  if (messages.length > 0) startOver();
  ask(question);
});

// --- Estado vacío: 4 ejemplos al azar ---------------------------------------
function showExamples() {
  const shuffled = [...EXAMPLES].sort(() => Math.random() - 0.5).slice(0, 4);
  for (const text of shuffled) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.addEventListener("click", () => ask(text));
    examplesBox.appendChild(button);
  }
}

/** Cambia la página entre "portada" (sin preguntas) y "conversación". */
function setChatting(chatting) {
  document.body.classList.toggle("chatting", chatting); // el CSS encoge la portada y fija la caja abajo
  examplesBox.hidden = chatting;
  newChatButton.hidden = !chatting;
  input.placeholder = chatting ? NEXT_PLACEHOLDER : FIRST_PLACEHOLDER;
  if (!chatting) reserveHookHeight();   // por si cambió el ancho mientras estaba oculta
}

// --- Enviar una pregunta ----------------------------------------------------
form.addEventListener("submit", (event) => {
  event.preventDefault(); // sin esto, el formulario recargaría la página
  ask(input.value, replyQuote);
});

sendButton.addEventListener("click", (event) => {
  if (!currentRequest) return;
  event.preventDefault();
  currentRequest.userStopped = true;
  currentRequest.abort();
});

// Enter envía; Mayúsculas+Enter hace un salto de línea.
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

// La caja crece con el texto (hasta el máximo que marca el CSS) en vez de mostrar una barra de scroll.
input.addEventListener("input", autoGrow);
function autoGrow() {
  input.style.height = "auto";
  input.style.height = input.scrollHeight + "px";
}

// La pregunta que se está respondiendo ahora. Volver a la portada o abrir otra conversación la cancela
// (startOver): si no, su respuesta aparecería después en la pantalla nueva, sin su pregunta.
let currentRequest = null;

// fromSuggestion: la pregunta sale de pulsar uno de los botones de seguimiento (el servidor lo anota).
async function ask(question, quote = null, fromSuggestion = false) {
  question = question.trim();
  if (!question || currentRequest) return;
  removeFollowUps();
  const request = new AbortController();
  request.userStopped = false;
  currentRequest = request;
  const cancelled = () => request.signal.aborted;

  hideError();
  clearReply();
  const firstOfConversation = messages.length === 0;   // las naranjas solo se van rodando en la primera
  setChatting(true);
  const questionDiv = addMessage(quote ? { role: "user", text: question, quote } : { role: "user", text: question });
  input.value = "";
  autoGrow();
  if (isTouch) input.blur();            // en móvil, cerramos el teclado para que se vea la respuesta
  setBusy(true);
  let loading = showLoading();
  // La pregunta sube hasta arriba y la respuesta se escribe debajo, sin mover la página (la última
  // respuesta tiene altura mínima en el CSS para que siempre haya sitio). Se hace después de crear
  // el "cargando": antes la página aún no es lo bastante alta para subir la pregunta del todo.
  questionDiv.scrollIntoView({ behavior: "smooth", block: "start" });
  let live = null;                      // el mensaje que se va escribiendo en directo
  let finished = false;

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // lang: el idioma de esta página. El bot lo usa solo si el mensaje no deja claro el suyo ("CFS", "TSH").
      body: JSON.stringify({ question: withQuote(question, quote), conversationId, internal: isInternal, lang: LANG, fromSuggestion }),
      signal: request.signal,
    });

    if (!response.ok) {
      // 400 o 429: el servidor manda un JSON normal con un mensaje pensado para el usuario.
      const data = await response.json().catch(() => ({}));
      undoQuestion(questionDiv, question, serverError(data, response.status));
      return;
    }

    // Leemos el stream de eventos según va llegando.
    for await (const { event, data } of readEvents(response)) {
      if (cancelled()) return;          // se volvió a la portada: esta respuesta ya no pinta nada aquí
      if (event === "delta") {
        if (!live) {                    // primer trozo: quitamos el "cargando" y empezamos a escribir
          // Mientras las naranjas se van rodando, el texto que llega se acumula; luego sale sin perder nada.
          await loading.stop({ roll: firstOfConversation });
          loading = null;
          live = startLiveMessage();
        }
        live.append(data.text);
      } else if (event === "discard") {
        // Lo escrito no era la respuesta (Claude va a buscar): lo borramos y volvemos al "cargando".
        if (live) {
          live.remove();
          live = null;
          loading = showLoading();
        }
      } else if (event === "done") {
        // Esperamos a que la máquina de escribir termine de mostrar el texto y entonces la versión final,
        // con las citas pulsables, ocupa su lugar. Tiene el mismo formato, así que no se nota el cambio.
        if (cancelled()) return;
        conversationId = data.conversationId;     // se guarda junto con los mensajes (addMessage)
        const message = {
          role: "bot", text: data.answer, sources: data.sources,
          messageId: data.messageId, conversationId: data.conversationId, vote: null,   // para el 👍/👎
        };
        if (loading) {                  // respuesta sin streaming previo: también despedimos a las naranjas
          await loading.stop({ roll: firstOfConversation });
          loading = null;
        }
        let botDiv;
        if (live) {
          await live.finish();
          if (cancelled()) return;      // se volvió a la portada mientras terminaba de escribirse
          botDiv = addMessage(message, { animate: false });
          live.element.replaceWith(botDiv);
        } else {
          botDiv = addMessage(message);
        }
        saveCurrentConversation();
        if (messages.filter((m) => m.role === "bot").length >= 2) maybeShowSupportNudge(botDiv);
        // Solo bajo la primera respuesta de la conversación y si cita fuentes: sin esperar y sin guardarlo en el historial.
        if (firstOfConversation && data.sources.length > 0) offerFollowUps(botDiv, data.conversationId, data.messageId);
        finished = true;
      } else if (event === "error") {
        live?.remove();
        undoQuestion(questionDiv, question, serverError(data, 500));
        finished = true;
      }
    }
    if (!finished && !cancelled()) {
      // La conexión se cortó sin "done" ni "error".
      live?.remove();
      undoQuestion(questionDiv, question, TEXT.connectionCut);
    }
  } catch (e) {
    if (cancelled()) {
      if (request.userStopped) {
        loading?.stop();
        loading = null;
        const partial = live?.text().trim() || "";
        if (partial) {
          live.remove();
          live = null;
          addMessage({
            role: "bot", text: partial, sources: [],
            conversationId, messageId: null, vote: null,
          }, { animate: false });
          saveCurrentConversation();
        } else {
          live?.remove();
          live = null;
          undoQuestion(questionDiv, question, "");
        }
      }
      return;            // la cancelamos nosotros (startOver o Stop): no es un error
    }
    // Sin conexión, o el servidor no responde.
    live?.remove();
    undoQuestion(questionDiv, question, TEXT.noConnection);
  } finally {
    loading?.stop();
    // Si ya hay otra pregunta en marcha (se canceló esta y se hizo otra), no tocamos su estado.
    if (currentRequest === request) {
      currentRequest = null;
      setBusy(false);
      focusInputIfDesktop();
    }
  }
}

/**
 * Lee una respuesta SSE (Server-Sent Events) y va devolviendo sus eventos uno a uno.
 * El formato es texto: cada evento son líneas "event: nombre" y "data: {json}", y entre eventos
 * hay una línea en blanco. Los datos llegan en trozos que pueden cortar un evento por la mitad,
 * así que guardamos lo que sobra (buffer) hasta que llega el resto.
 * (El navegador trae EventSource para esto, pero solo sirve con GET, y nosotros enviamos un POST.)
 */
async function* readEvents(response) {
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value.replace(/\r\n/g, "\n");
    let end;
    while ((end = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      let event = "message";
      const dataLines = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).replace(/^ /, ""));
      }
      if (dataLines.length > 0) yield { event, data: JSON.parse(dataLines.join("\n")) };
    }
  }
}

/**
 * Un mensaje del bot que se va escribiendo en directo, como una máquina de escribir.
 *
 * El texto llega del servidor a trompicones (a veces una palabra, a veces media frase). En vez de
 * pintarlo tal cual llega, lo guardamos en "target" y en cada fotograma de la pantalla
 * (requestAnimationFrame, ~60 veces por segundo) mostramos unas pocas letras más. Si se acumula mucho
 * texto pendiente, avanzamos más rápido para no quedarnos atrás.
 */
function startLiveMessage() {
  const div = document.createElement("div");
  div.className = "message bot live";
  div.setAttribute("aria-hidden", "true");  // el lector de pantalla leerá la versión final, completa
  conversation.appendChild(div);

  let target = "";      // todo el texto recibido
  let shown = 0;        // cuántas letras se ven ya
  let running = false;
  let onCaughtUp = null;

  const frame = () => {
    const pending = target.length - shown;
    if (pending > 0) {
      // Mínimo 1 letra por fotograma (~60/s); con mucho pendiente, lo que haga falta para alcanzarlo en ~1/3 s.
      shown += Math.max(1, Math.ceil(pending / 20));
      div.innerHTML = renderMarkdown(target.slice(0, shown), null, true);
      nextFrame(frame);
    } else {
      running = false;
      onCaughtUp?.();
    }
  };

  return {
    element: div,
    text() { return target; },
    append(delta) {
      target += delta;
      if (!running) {
        running = true;
        nextFrame(frame);
      }
    },
    /** Una promesa que se cumple cuando ya se ve todo el texto recibido. */
    finish() {
      return new Promise((resolve) => {
        if (!running) resolve();
        else onCaughtUp = resolve;
      });
    },
    remove() {
      div.remove();
    },
  };
}

/**
 * Ejecuta fn en el próximo fotograma de la pantalla (requestAnimationFrame) o, si el navegador no los
 * está dibujando (pestaña en segundo plano, ventana minimizada...), con un temporizador de respaldo.
 * Gana el que llegue primero. Sin el respaldo, la respuesta se quedaba "congelada" mientras la
 * pestaña no estuviera a la vista.
 */
function nextFrame(fn) {
  let done = false;
  const run = () => {
    if (!done) {
      done = true;
      fn();
    }
  };
  requestAnimationFrame(run);
  setTimeout(run, 50);
}

/** Seguimos el texto hacia abajo solo si el usuario no ha subido a leer otra cosa. */

/** Si la pregunta falla, la quitamos de la conversación y se la devolvemos a la caja para que no la pierda. */
function undoQuestion(questionDiv, question, errorMessage) {
  const undone = messages.pop();
  if (undone.quote) setReply(undone.quote);
  questionDiv.remove();                 // por referencia: el último elemento podría ser el "cargando"
  if (messages.length === 0) setChatting(false);
  input.value = question;
  autoGrow();
  if (errorMessage) showError(errorMessage);
}

// --- Estado "cargando": frases que van rotando ------------------------------
function showLoading() {
  const div = document.createElement("div");
  div.className = "message bot loading";
  div.setAttribute("aria-hidden", "true");      // que el lector de pantalla no lea cada frase
  conversation.setAttribute("aria-busy", "true"); // en su lugar, avisa de que está ocupado
  conversation.appendChild(div);

  // Como mucho DOS frases por respuesta, al azar. La primera se repite unas veces antes de pasar
  // a la segunda (que ya se queda): si la respuesta llega rápido, solo se ve una.
  const [first, second] = [...LOADING_PHRASES].sort(() => Math.random() - 0.5);

  // La mascota pensando, delante de la frase (la misma imagen para las dos frases).
  const thinker = document.createElement("img");
  thinker.className = "thinker";
  thinker.src = "/img/mascota/thinking.webp";
  thinker.alt = "";

  const show = (text) => {
    // Estructura: <span class="phrase">Peatying</span><span class="dots"><i class="orange"></i>×3</span>
    // Al reemplazar los elementos, las animaciones CSS empiezan de cero con cada frase nueva.
    const phrase = document.createElement("span");
    phrase.className = "phrase";
    phrase.textContent = text;
    const dots = document.createElement("span");
    dots.className = "dots";
    for (let d = 0; d < 3; d++) {
      const orange = document.createElement("i");
      orange.className = "orange";        // una mini naranja dibujada con CSS (ver styles.css)
      dots.appendChild(orange);
    }
    div.replaceChildren(thinker, phrase, dots);
    return dots;
  };

  let dots = show(first);

  // Cambiamos de frase justo cuando termina un ciclo completo de la animación (brillo + saltos), para
  // que nunca se corte a medias. Lo avisa el propio navegador con el evento "animationiteration".
  // Escuchamos la PRIMERA naranja: no tiene retraso, así que su ciclo coincide con el del brillo.
  let cycles = 0;
  const onCycle = () => {
    if (++cycles === FIRST_PHRASE_CYCLES && second) {
      dots.firstChild.removeEventListener("animationiteration", onCycle);
      dots = show(second);
    }
  };
  dots.firstChild.addEventListener("animationiteration", onCycle);

  // Si el usuario tiene desactivadas las animaciones, ese evento no llega nunca: usamos un temporizador.
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const timer = reducedMotion && second
    ? setTimeout(() => { dots = show(second); }, FIRST_PHRASE_CYCLES * LOADING_CYCLE_MS)
    : null;

  let stopped = false;
  return {
    /**
     * Quita el "cargando". Con roll: true, antes las naranjas se van rodando hacia la derecha.
     * Devuelve una promesa que se cumple cuando ya ha desaparecido. Llamarlo dos veces no hace nada.
     */
    stop({ roll = false } = {}) {
      if (stopped) return Promise.resolve();
      stopped = true;
      clearTimeout(timer);
      dots.firstChild?.removeEventListener("animationiteration", onCycle);
      const remove = () => {
        div.remove();
        conversation.removeAttribute("aria-busy");
      };
      if (!roll || reducedMotion) {
        remove();
        return Promise.resolve();
      }
      div.classList.add("rolling");
      return new Promise((resolve) => {
        const done = () => { remove(); resolve(); };
        // La primera naranja es la última en irse (la de delante sale antes): cuando termina ella, fuera.
        div.querySelector(".orange").addEventListener("animationend", done, { once: true });
        setTimeout(done, 1600);         // por si el evento no llegara nunca
      });
    },
  };
}

// --- Mensajes: estado + pantalla --------------------------------------------
function addMessage(message, { animate = true } = {}) {
  messages.push(message);
  const div = render(message);
  // Si sustituye a un texto escrito en directo, no queremos que "salte" con la animación de entrada.
  if (!animate) div.classList.add("no-anim");
  return div;
}

// No desplaza la página: al preguntar, ask() sube la pregunta arriba y todo lo demás aparece debajo.
function render(message) {
  const div = message.role === "user" ? renderUser(message)
    : message.role === "doc" ? renderDocNote(message) : renderAnswer(message);
  conversation.appendChild(div);
  return div;
}

function renderDocNote({ name }) {
  const div = document.createElement("div");
  div.className = "message doc";
  div.textContent = TEXT.docAttached(name);
  return div;
}

function renderUser({ text, quote }) {
  const div = document.createElement("div");
  div.className = "message user";
  if (quote) {
    const cited = document.createElement("span");
    cited.className = "user-quote";
    cited.textContent = quote;
    div.appendChild(cited);
  }
  div.append(text);                     // append con texto (como textContent) nunca interpreta HTML: seguro
  return div;
}

/**
 * Cuando el bot pregunta qué quieres saber (o saluda), ofrece una lista de preguntas. Si todos los puntos de
 * una lista terminan en "?", se convierten en botones que la envían, como los ejemplos de la portada.
 * Solo en respuestas sin fuentes: una lista de una respuesta de verdad nunca son sugerencias.
 */
function suggestionButtons(body) {
  for (const list of body.querySelectorAll("ul")) {
    const items = [...list.children].map((li) => li.textContent.trim());
    if (items.length === 0 || !items.every((text) => text.endsWith("?"))) continue;
    const box = document.createElement("div");
    box.className = "suggestions";
    for (const text of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.addEventListener("click", () => ask(text));
      box.appendChild(button);
    }
    list.replaceWith(box);
  }
}

// --- Preguntas de seguimiento ---------------------------------------------------------
// Bajo la primera respuesta de una conversación (si cita fuentes) salen 2 botones con preguntas que podría hacer
// la persona a continuación. Las prepara el servidor aparte (/api/followups), sin bloquear nada; si falla o tarda,
// simplemente no salen. No se guardan en el historial y se quitan al hacer cualquier pregunta.
function removeFollowUps() {
  document.querySelectorAll(".follow-ups").forEach((box) => box.remove());
}

async function offerFollowUps(botDiv, convId, messageId) {
  try {
    const response = await fetch("/api/followups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId: convId, messageId }),
    });
    if (!response.ok) return;
    const { questions } = await response.json();
    // Solo si esa respuesta sigue siendo la última de la pantalla y no hay ninguna pregunta en marcha.
    if (!questions?.length || currentRequest || conversation.lastElementChild !== botDiv) return;
    const box = document.createElement("div");
    box.className = "suggestions follow-ups";
    for (const text of questions) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.addEventListener("click", () => ask(text, null, true));
      box.appendChild(button);
    }
    // Justo después del texto y antes de las fuentes: debajo (con 👍/👎 y el input fijo encima) quedaban fuera de pantalla.
    const anchor = botDiv.querySelector(".answer-body");
    if (anchor) anchor.after(box);
    else botDiv.prepend(box);
  } catch (e) {
    // Sin botones: no pasa nada.
  }
}

function renderAnswer(message) {
  const { text: answer, sources } = message;
  const div = document.createElement("div");
  div.className = "message bot";

  const byNumber = new Map(sources.map((s) => [s.number, s]));

  const body = document.createElement("div");
  body.className = "answer-body";
  body.innerHTML = renderMarkdown(answer, byNumber, false);
  if (sources.length === 0) suggestionButtons(body);
  div.appendChild(body);

  // Lista de fuentes al final, con enlace al artículo (un artículo solo una vez).
  if (sources.length > 0) {
    const list = document.createElement("p");
    list.className = "sources";
    const label = document.createElement("span");
    label.className = "sources-label";
    label.textContent = TEXT.sources;
    list.append(label);
    const seen = new Set();
    for (const s of sources) {
      if (seen.has(s.url)) continue;
      seen.add(s.url);
      if (seen.size > 1) list.append(" · ");
      const a = document.createElement("a");
      a.href = s.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = s.title;
      list.appendChild(a);
    }
    div.appendChild(list);
  }

  if (message.text || message.messageId) div.appendChild(feedbackRow(message));

  // Un solo "escuchador" para todos los botones de cita del mensaje (delegación de eventos).
  div.addEventListener("click", (event) => {
    const button = event.target.closest(".cite");
    if (button) toggleSource(div, button, byNumber.get(Number(button.dataset.n)));
  });
  return div;
}

// --- El texto original de una fuente, en inglés o en español ------------------------
// En el panel de cada cita, dos botones pegados: "Inglés" (el texto tal cual, por defecto) y "Español".
// La traducción se pide una sola vez y se guarda en la fuente (y en el historial): no se vuelve a pagar.

function sourceLanguageToggle(source, textElement, contextElement) {
  if (LANG === "en") return "";         // en inglés el original ya se lee tal cual
  const group = document.createElement("div");
  group.className = "lang-toggle";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Idioma del texto original");
  const buttons = ["Inglés", "Español"].map((name) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    group.append(button);
    return button;
  });

  const paint = (spanish) => {
    textElement.textContent = spanish ? source.translation : source.text;
    if (contextElement) contextElement.textContent = spanish ? source.translationContext : source.context;
    buttons[0].setAttribute("aria-pressed", String(!spanish));
    buttons[1].setAttribute("aria-pressed", String(spanish));
  };
  buttons[0].addEventListener("click", () => paint(false));
  buttons[1].addEventListener("click", async () => {
    if (!source.translation) {
      if (!source.chunkId) {
        showToast(TEXT.translateOld);
        return;
      }
      buttons[1].disabled = true;
      buttons[1].textContent = "Traduciendo…";
      try {
        const response = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chunkId: source.chunkId }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "HTTP " + response.status);
        source.translation = data.translations[0];
        if (contextElement) source.translationContext = data.translations[1];
        saveCurrentConversation();
      } catch (e) {
        showToast(TEXT.translateFail);
        return;
      } finally {
        buttons[1].disabled = false;
        buttons[1].textContent = "Español";
      }
    }
    paint(true);
  });
  paint(false);
  return group;
}

// --- 👍/👎 ----------------------------------------------------------------------
// Icono de pulgar (de la colección libre Lucide, licencia ISC). El de "no" es el mismo girado con CSS.
const THUMB_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none"
  stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>`;
const COPY_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none"
  stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;

function maybeShowSupportNudge(container) {
  if (!container || conversation.querySelector(".chat-support-nudge")) return;
  const p = document.createElement("p");
  p.className = "chat-support-nudge";
  const img = document.createElement("img");
  img.src = "/img/mascota/juice.webp";
  img.alt = "";
  img.width = 20;
  img.height = 20;
  img.setAttribute("aria-hidden", "true");
  const text = document.createElement("span");
  text.textContent = TEXT.supportNudge;
  const link = document.createElement("a");
  link.href = "https://ko-fi.com/javimp21";
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = TEXT.supportLink;
  p.append(img, text, link);
  container.appendChild(p);
}

function feedbackRow(message) {
  const row = document.createElement("div");
  row.className = "feedback";
  if (message.messageId) {
    const label = document.createElement("span");
    const buttons = [
      { value: 1, name: TEXT.helpful },
      { value: -1, name: TEXT.notHelpful },
    ].map(({ value, name }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = value === 1 ? "vote up" : "vote down";
      button.setAttribute("aria-label", name);
      button.title = name;
      button.innerHTML = THUMB_SVG;
      // Pulsar el voto que ya tenías lo quita (vuelve a null). Con un 👎, se ofrece contar qué ha fallado.
      button.addEventListener("click", async () => {
        const saved = await vote(message, message.vote === value ? null : value, paint);
        if (saved && message.vote === 1) maybeShowSupportNudge(row.parentElement);
        if (saved && message.vote === -1) showReasonBox(row, message);
        else row.nextElementSibling?.classList.contains("feedback-reason") && row.nextElementSibling.remove();
      });
      return button;
    });

    const paint = () => {
      label.textContent = message.vote ? TEXT.thanks : TEXT.wasHelpful;
      buttons[0].setAttribute("aria-pressed", String(message.vote === 1));
      buttons[1].setAttribute("aria-pressed", String(message.vote === -1));
    };
    paint();
    row.append(label, ...buttons);
  }

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "share copy-answer";
  copyBtn.innerHTML = COPY_SVG;
  copyBtn.append(TEXT.copy);
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      showToast(TEXT.copied);
    } catch (e) {
      showToast(TEXT.sendFail);
    }
  });
  row.append(copyBtn);

  if (message.messageId) {
    const share = document.createElement("button");
    share.type = "button";
    share.className = "share";
    share.innerHTML = SHARE_SVG;
    share.append(TEXT.share);
    share.addEventListener("click", () => shareAnswer(message, share));
    row.append(share);
  }
  return row;
}

/** Tras un 👎: un cuadro opcional para contar qué ha fallado. Se manda junto al mismo voto. */
function showReasonBox(row, message) {
  if (row.nextElementSibling?.classList.contains("feedback-reason")) return;
  const box = document.createElement("form");
  box.className = "feedback-reason";
  const text = document.createElement("textarea");
  text.rows = 2;
  text.maxLength = 500;
  text.placeholder = TEXT.reasonPlaceholder;
  text.setAttribute("aria-label", TEXT.reasonLabel);
  const send = document.createElement("button");
  send.type = "submit";
  send.className = "ghost";
  send.textContent = TEXT.send;
  const skip = document.createElement("button");
  skip.type = "button";
  skip.className = "link-button";
  skip.textContent = TEXT.notNow;
  skip.addEventListener("click", () => box.remove());
  box.addEventListener("submit", async (event) => {
    event.preventDefault();
    const reason = text.value.trim();
    if (!reason) return box.remove();
    send.disabled = true;
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: message.conversationId, messageId: message.messageId, value: -1, reason }),
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const thanks = document.createElement("p");
      thanks.className = "feedback-reason";
      thanks.textContent = TEXT.reasonThanks;
      box.replaceWith(thanks);
    } catch (e) {
      send.disabled = false;
      showToast(TEXT.sendFail);
    }
  });
  box.append(text, send, skip);
  row.after(box);
  text.focus();
}

// --- Compartir una respuesta -------------------------------------------------------
// Icono de "compartir" de Lucide (licencia ISC).
const SHARE_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none"
  stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
  <path d="m8.59 13.51 6.83 3.98"/><path d="m15.41 6.51-6.82 3.98"/></svg>`;

/**
 * El servidor guarda una copia de la pregunta y la respuesta y nos da su enlace (peatying.com/r/...).
 * En el móvil se abre el menú de compartir del sistema (WhatsApp, Telegram...); en el ordenador se copia.
 */
async function shareAnswer(message, button) {
  if (!message.shareUrl) {
    button.disabled = true;
    try {
      const response = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: message.conversationId,
          messageId: message.messageId,
          sources: message.sources.map((s) => ({ number: s.number, url: s.url })),
          lang: LANG,                   // la página compartida sale en el idioma de esta
        }),
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      message.shareUrl = location.origin + (await response.json()).url;
      saveCurrentConversation();
    } catch (e) {
      showToast(TEXT.shareFail);
      return;
    } finally {
      button.disabled = false;
    }
  }
  if (isTouch && navigator.share) {
    try {
      await navigator.share({ title: "Ray Peat Chatbot", url: message.shareUrl });
    } catch (e) { /* cerró el menú sin compartir: nada que hacer */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(message.shareUrl);
    showToast(TEXT.linkCopied);
  } catch (e) {
    prompt(TEXT.copyLink, message.shareUrl);
  }
}

/**
 * Cambia el voto en pantalla al momento ("optimista") y lo manda al servidor.
 * Si el servidor falla, lo devolvemos a como estaba, para no mostrar un voto que no se guardó.
 */
async function vote(message, value, paint) {
  const previous = message.vote;
  message.vote = value;
  paint();
  try {
    const response = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId: message.conversationId, messageId: message.messageId, value }),
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    saveCurrentConversation();          // que el historial recuerde el voto
    return true;
  } catch (e) {
    message.vote = previous;
    paint();
    return false;
  }
}

const CARET_MARK = ""; // un carácter "privado" que nunca aparece en un texto normal

/**
 * Convierte el Markdown sencillo que escribe el bot en HTML: párrafos, listas (1. / -) y **negrita**.
 * Se usa igual mientras se escribe (live) y al final, para que el formato no "salte" al terminar.
 *
 * Funciona línea a línea: las líneas que empiezan por "1." o "-" son puntos de una lista, las demás
 * forman párrafos, y una línea en blanco cierra el párrafo.
 */
function renderMarkdown(text, byNumber, live) {
  if (live) {
    // Mientras se escribe, una negrita puede estar a medias ("**conce"): la cerramos provisionalmente
    // para no ver los asteriscos. Y marcamos dónde va el punto que "respira" (el final del texto).
    if ((text.match(/\*\*/g) || []).length % 2 === 1) text += "**";
    text += CARET_MARK;
  }

  let html = "";
  let list = null;              // "ol", "ul" o null
  let paragraph = [];
  const flushParagraph = () => {
    if (paragraph.length) html += `<p>${formatInline(paragraph.join(" "), byNumber)}</p>`;
    paragraph = [];
  };
  const closeList = () => {
    if (list) html += `</${list}>`;
    list = null;
  };
  const openList = (type) => {
    if (list !== type) {
      closeList();
      html += `<${type}>`;
      list = type;
    }
  };

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    let match;
    if (!line) {
      flushParagraph();               // la lista sigue abierta: los puntos a veces vienen separados por líneas en blanco
    } else if ((match = line.match(/^\d+[.)]\s+(.*)$/))) {
      flushParagraph();
      openList("ol");
      html += `<li>${formatInline(match[1], byNumber)}</li>`;
    } else if ((match = line.match(/^[-*•]\s+(.*)$/))) {
      flushParagraph();
      openList("ul");
      html += `<li>${formatInline(match[1], byNumber)}</li>`;
    } else {
      closeList();
      paragraph.push(line.replace(/^#+\s*/, ""));   // si aun así pone un título "## ...", lo tratamos como texto
    }
  }
  flushParagraph();
  closeList();

  return live ? html.replace(CARET_MARK, '<span class="caret"></span>') : html;
}

/**
 * Convierte un trozo de texto en HTML seguro:
 *  1. Escapamos TODO (<, >, &...) para que el texto del modelo no pueda meter HTML en la página.
 *  2. Sobre el texto ya escapado añadimos solo lo que nosotros controlamos: **negrita**, enlaces internos y las citas [n].
 * Mientras se escribe (byNumber = null) las citas aún no se pueden pulsar: se pintan igual, pero inactivas.
 */
function formatInline(text, byNumber) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    // Solo enlaces a rutas de esta web ("/productos?cat=quesos"): nada de //otra-web ni https:// ni javascript:.
    .replace(/\[([^\]\n]+)\]\((\/(?!\/)[a-zA-Z0-9/?=%_+-]+(?:&amp;[a-zA-Z0-9=%_+-]+)*)\)/g, '<a class="chat-link" href="$2">$1</a>')
    // La cita y el signo que la sigue ("[2]." o "[2],") van juntos en un <span> que no se parte de línea:
    // si no, a veces el punto se quedaba solo al principio de la línea siguiente.
    .replace(/\[(\d+)\]([.,;:)]?)/g, (match, n, punctuation) => {
      let chip;
      if (!byNumber) chip = `<span class="cite pending">${n}</span>`;
      else if (byNumber.has(Number(n)))
        chip = `<button type="button" class="cite" data-n="${n}" aria-expanded="false" aria-label="${TEXT.citeLabel(n)}">${n}</button>`;
      else return match;
      return `<span class="cite-wrap">${chip}${punctuation}</span>`;
    });
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// --- Panel con el texto original de una cita --------------------------------

// Un clic fuera del panel (y fuera de las citas) lo cierra. También la tecla Escape.
document.addEventListener("click", (event) => {
  if (!event.target.closest(".source-panel, .cite")) closeSourcePanels();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeSourcePanels();
});

/** "https://raypeat.com/articles/articles/gelatin.shtml" -> "raypeat.com/articles/articles/gelatin.shtml" (recortada si es larga). */
function shortUrl(url) {
  try {
    const { host, pathname } = new URL(url);
    const short = host.replace(/^www\./, "") + decodeURIComponent(pathname);
    return short.length > 52 ? short.slice(0, 51) + "…" : short;
  } catch {
    return url;
  }
}

function closeSourcePanels() {
  document.querySelectorAll(".source-panel").forEach((panel) => panel.remove());
  document.querySelectorAll('.cite[aria-expanded="true"]').forEach((b) => b.setAttribute("aria-expanded", "false"));
}

function toggleSource(messageDiv, button, source) {
  const open = messageDiv.querySelector(".source-panel");
  const wasThisOne = open && open.dataset.n === button.dataset.n;

  // Solo un panel abierto a la vez en toda la página.
  closeSourcePanels();
  if (wasThisOne || !source) return;

  const panel = document.createElement("div");
  panel.className = "source-panel";
  panel.dataset.n = button.dataset.n;

  // Como una nota al pie de un libro: número y tipo en letra de máquina, título, el texto original
  // y la dirección de donde sale.
  const interview = source.type === "interview";
  const meta = document.createElement("div");
  meta.className = "source-meta";
  const number = document.createElement("span");
  number.className = "source-n";
  number.textContent = source.number;
  const title = document.createElement("h3");
  title.textContent = source.title;

  // Newsletters: también con derechos de autor. Solo número y página; no se venden sueltas, así que sin enlace.
  if (source.type === "newsletter") {
    meta.append(number, TEXT.newsletter);
    const note = document.createElement("p");
    note.className = "source-note";
    note.textContent = TEXT.newsletterNote;
    panel.append(meta, title, note);
    placeSourcePanel(messageDiv, button, panel, source);
    return;
  }

  // Libros: tienen derechos de autor y el servidor no manda su texto. Solo libro, página y dónde comprarlo.
  if (source.type === "book") {
    meta.append(number, TEXT.book);
    const note = document.createElement("p");
    note.className = "source-note";
    note.textContent = TEXT.bookNote;
    const buy = document.createElement("a");
    buy.href = source.url;
    buy.target = "_blank";
    buy.rel = "noopener";
    buy.textContent = TEXT.buyBook;
    panel.append(meta, title, note, buy);
    placeSourcePanel(messageDiv, button, panel, source);
    return;
  }

  const text = document.createElement("p");
  text.className = "source-text";
  text.textContent = source.text;       // el texto original de Peat, en inglés
  // Lo que se hablaba justo antes (solo entrevistas): el bot lo lee y puede citarlo, así que se enseña, atenuado.
  let contextBody = null;
  let contextBlock = null;
  if (source.context) {
    contextBlock = document.createElement("div");
    contextBlock.className = "source-context";
    const label = document.createElement("span");
    label.className = "source-context-label";
    label.textContent = TEXT.earlierInInterview;
    contextBody = document.createElement("p");
    contextBody.textContent = source.context;
    contextBlock.append(label, contextBody);
  }
  meta.append(number, interview ? TEXT.interview : TEXT.article, sourceLanguageToggle(source, text, contextBody));
  const link = document.createElement("a");
  link.href = source.url;
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = `${shortUrl(source.url)} ↗`;
  link.setAttribute("aria-label", interview ? TEXT.listen : TEXT.readArticle);

  panel.append(meta, title);
  if (contextBlock) panel.append(contextBlock);
  panel.append(text);
  // Las transcripciones son automáticas (Whisper): avisamos de que puede haber errores de reconocimiento.
  if (interview) {
    const note = document.createElement("p");
    note.className = "source-note";
    note.textContent = TEXT.transcriptNote;
    panel.append(note);
  }
  panel.append(link);
  placeSourcePanel(messageDiv, button, panel, source);
}

// Justo debajo de donde está la cita: dentro del punto de la lista, o después del párrafo.
function placeSourcePanel(messageDiv, button, panel, source) {
  const item = button.closest("li");
  if (item) item.appendChild(panel);
  else button.closest("p").after(panel);
  messageDiv.querySelectorAll(`.cite[data-n="${source.number}"]`)
    .forEach((b) => b.setAttribute("aria-expanded", "true"));
}

// --- Historial ------------------------------------------------------------------------
// Cada conversación se guarda en ESTE navegador (localStorage) al terminar cada respuesta. Al abrir
// la página se empieza siempre de cero, pero desde "Historial" se puede volver a cualquiera y seguirla
// (el servidor la recuerda por su conversationId). No hay cuentas: otro navegador no ve este historial.
const HISTORY_KEY = "rp-history-v1";
const HISTORY_MAX = 30;                 // las más recientes; las más viejas se van borrando

const historyButton = document.getElementById("history");
const historyDialog = document.getElementById("history-dialog");
const historyList = document.getElementById("history-list");

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) ?? [];
  } catch (e) {
    return [];                          // sin almacenamiento (modo privado estricto) o datos dañados
  }
}

/** Guarda la lista; si no cabe (el navegador da unos 5 MB), quita las conversaciones más viejas y reintenta. */
function storeHistory(history) {
  while (history.length > 0) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
      break;
    } catch (e) {
      if (e.name !== "QuotaExceededError") break;    // sin almacenamiento: no se guarda y ya está
      history = history.slice(0, -1);
    }
  }
  if (history.length === 0) {
    try { localStorage.removeItem(HISTORY_KEY); } catch (e) { /* nada que hacer */ }
  }
  historyButton.hidden = history.length === 0;
}

/** La conversación actual pasa a ser la primera del historial (o se actualiza si ya estaba). */
function saveCurrentConversation() {
  if (!conversationId || messages.length === 0) return;
  const history = loadHistory();
  // El nombre: el puesto a mano con "Renombrar" o, si no, la primera pregunta (o el documento, si aún no hay).
  const previous = history.find((h) => h.id === conversationId);
  const automatic = (messages.find((m) => m.role === "user")?.text
    ?? (documentNames().length ? `📄 ${documentNames()[0]}` : TEXT.conversation)).slice(0, 120);
  const title = previous?.renamed ? previous.title : automatic;
  const entry = { id: conversationId, title, renamed: Boolean(previous?.renamed), updatedAt: Date.now(), messages };
  const others = history.filter((h) => h.id !== conversationId);
  storeHistory([entry, ...others].slice(0, HISTORY_MAX));
}

function openConversation(entry) {
  startOver();
  conversationId = entry.id;
  setChatting(true);
  for (const message of entry.messages) addMessage(message, { animate: false });
  showDocChip(documentsChipText());
  historyDialog.close();
  // Abajo del todo, donde se sigue preguntando (sin animación: es una conversación que ya existía).
  window.scrollTo({ top: document.body.scrollHeight });
}

function showHistory() {
  historyList.replaceChildren();
  const dateFormat = new Intl.DateTimeFormat(TEXT.locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  for (const entry of loadHistory()) {
    const item = document.createElement("li");
    const open = document.createElement("button");
    open.type = "button";
    open.className = "history-open";
    const title = document.createElement("span");
    title.textContent = entry.title;
    const date = document.createElement("small");
    date.textContent = dateFormat.format(entry.updatedAt);
    open.append(title, date);
    open.addEventListener("click", () => openConversation(entry));

    // Renombrar: el título se convierte en una caja de texto; Enter (o salir de la caja) guarda, Escape cancela.
    const rename = document.createElement("button");
    rename.type = "button";
    rename.className = "history-action";
    rename.textContent = TEXT.rename;
    rename.setAttribute("aria-label", TEXT.renameLabel(entry.title));
    rename.addEventListener("click", () => {
      const field = document.createElement("input");
      field.className = "history-rename";
      field.value = entry.title;
      field.maxLength = 120;
      field.setAttribute("aria-label", TEXT.newName);
      let done = false;
      const finish = (save) => {
        if (done) return;
        done = true;
        const name = field.value.trim();
        if (save && name) {
          entry.title = name;
          storeHistory(loadHistory().map((h) => (h.id === entry.id ? { ...h, title: name, renamed: true } : h)));
          title.textContent = name;
        }
        field.replaceWith(open);
        rename.focus();                 // el foco vuelve a "Renombrar", que es donde estaba
      };
      field.addEventListener("keydown", (event) => {
        // preventDefault: si no, ese mismo Enter "pulsaría" el título (que recibe el foco) y abriría la conversación.
        if (event.key === "Enter") { event.preventDefault(); finish(true); }
        if (event.key === "Escape") { event.preventDefault(); finish(false); }   // sin cerrar la ventana entera
      });
      field.addEventListener("blur", () => finish(true));
      open.replaceWith(field);
      field.focus();
      field.select();
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "history-action";
    remove.textContent = TEXT.remove;
    remove.setAttribute("aria-label", TEXT.removeLabel(entry.title));
    remove.addEventListener("click", () => {
      storeHistory(loadHistory().filter((h) => h.id !== entry.id));
      item.remove();
      if (!historyList.children.length) historyDialog.close();
    });
    item.append(open, rename, remove);
    historyList.appendChild(item);
  }
  historyDialog.showModal();
}

historyButton.addEventListener("click", showHistory);
document.getElementById("history-close").addEventListener("click", () => historyDialog.close());
document.getElementById("history-clear").addEventListener("click", () => {
  if (!confirm(TEXT.clearConfirm)) return;
  storeHistory([]);
  historyDialog.close();
});
// Un clic en el fondo oscuro (fuera de la ventana) también la cierra.
historyDialog.addEventListener("click", (event) => {
  if (event.target === historyDialog) historyDialog.close();
});

// --- Buzón de sugerencias -------------------------------------------------------------
// POST /api/suggestions (anónimo). "website" es una trampa: las personas no lo ven y los programas lo rellenan.
const feedbackDialog = document.getElementById("feedback-dialog");
const feedbackForm = document.getElementById("feedback-form");
const feedbackStatus = document.getElementById("feedback-status");

function showFeedbackStatus(message) {
  feedbackStatus.textContent = message;
  feedbackStatus.hidden = !message;
}

for (const opener of document.querySelectorAll("[data-feedback-open]")) {
  opener.addEventListener("click", (event) => {
    event.preventDefault();
    showFeedbackStatus("");
    feedbackDialog.showModal();
    document.getElementById("feedback-message").focus();
  });
}
document.getElementById("feedback-close").addEventListener("click", () => feedbackDialog.close());
feedbackDialog.addEventListener("click", (event) => {
  if (event.target === feedbackDialog) feedbackDialog.close();
});
feedbackForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = document.getElementById("feedback-message").value.trim();
  if (message.length < 3) return showFeedbackStatus(TEXT.feedbackShort);
  const send = document.getElementById("feedback-send");
  send.disabled = true;
  showFeedbackStatus(TEXT.feedbackSending);
  try {
    const response = await fetch("/api/suggestions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "feedback",
        page: location.pathname,
        message,
        contact: document.getElementById("feedback-contact").value.trim(),
        website: document.getElementById("feedback-website").value,
      }),
    });
    if (response.status === 429) showFeedbackStatus(TEXT.feedbackTooMany);
    else if (!response.ok) showFeedbackStatus(TEXT.feedbackError);
    else {
      feedbackForm.reset();
      showFeedbackStatus(TEXT.feedbackThanks);
    }
  } catch (e) {
    showFeedbackStatus(TEXT.feedbackError);
  } finally {
    send.disabled = false;
  }
});

// Antes se guardaba solo la última conversación, con otra clave: borramos lo que pudiera quedar.
function forgetOldConversation() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) { /* sin acceso al almacenamiento: no hay nada que borrar */ }
}

newChatButton.addEventListener("click", startOver);
// El nombre de arriba a la izquierda también vuelve a la portada, como en casi todas las webs.
document.getElementById("home").addEventListener("click", (event) => {
  event.preventDefault();               // es un enlace a "/": sin esto recargaría la página
  startOver();
});

let convGeneration = 0;
let docUpload = null;

function startOver() {
  convGeneration++;
  docUpload?.abort();
  docUpload = null;
  if (micStarting) cancelMic = true;
  if (recorder) {
    discardRecording = true;
    recorder.stop();
  }
  // Si había una respuesta escribiéndose, se cancela: no debe aparecer después en la pantalla nueva.
  if (currentRequest) {
    currentRequest.abort();
    currentRequest = null;
    setBusy(false);
  }
  messages = [];
  removeFollowUps();
  conversationId = null;                // la próxima pregunta empieza una conversación nueva en el servidor
  conversation.replaceChildren();       // vacía la conversación en pantalla
  showDocChip("");                      // el documento era de la conversación anterior
  input.value = "";
  autoGrow();
  hideError();
  setChatting(false);
  clearReply();
  hideSelectionAsk();
  window.scrollTo({ top: 0, behavior: "smooth" });
  focusInputIfDesktop();
}

/**
 * peatying.com/?q=... (los botones de las páginas de temas): deja la pregunta escrita en la caja,
 * sin enviarla. Así ni un buscador que siga el enlace gasta una pregunta, ni se pregunta sin querer.
 */
function prefillFromLink() {
  const params = new URLSearchParams(location.search);
  const question = params.get("q");
  if (!question) return;
  input.value = question.slice(0, MAX_QUESTION);
  autoGrow();
  params.delete("q");
  history.replaceState(null, "", location.pathname + (params.size ? "?" + params : ""));
  input.focus();
}

// --- Adjuntar un documento (analítica, informe...) ---------------------------------
// El servidor saca el texto del PDF o de la foto, lo guarda con la conversación sin datos personales y
// descarta el archivo. Desde ese momento el bot lo tiene delante en todas las preguntas de la conversación.
// Se acumulan, hasta MAX_DOCUMENTS (el servidor también lo comprueba).
const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const MAX_DOCUMENTS = 3;
const attachButton = document.getElementById("attach");
const docInput = document.getElementById("doc-input");
const docChip = document.getElementById("doc-chip");
const docChipText = document.getElementById("doc-chip-text");

attachButton.addEventListener("click", () => docInput.click());
docInput.addEventListener("change", () => {
  const file = docInput.files[0];
  docInput.value = "";                  // así se puede volver a elegir el mismo archivo
  if (file) uploadDocument(file);
});

function showDocChip(text) {
  docChipText.textContent = text;
  docChip.hidden = !text;
}

async function uploadDocument(file) {
  hideError();
  if (documentNames().length >= MAX_DOCUMENTS) return showError(TEXT.tooManyDocuments(MAX_DOCUMENTS));
  if (file.size > MAX_DOCUMENT_BYTES) return showError(TEXT.fileTooBig);
  docUpload?.abort();
  const controller = new AbortController();
  docUpload = controller;
  const gen = convGeneration;
  attachButton.disabled = true;
  showDocChip(TEXT.readingDocument(file.name));
  try {
    const form = new FormData();
    form.append("file", file);
    if (conversationId) form.append("conversationId", conversationId);
    form.append("internal", String(isInternal));
    const response = await fetch("/api/document", { method: "POST", body: form, signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    if (controller.signal.aborted || gen !== convGeneration) return;
    if (!response.ok) throw new Error(LANG === "es" && data.error ? data.error : TEXT.documentFail);
    conversationId = data.conversationId;
    setChatting(true);
    addMessage({ role: "doc", name: data.name });
    showDocChip(documentsChipText());
    saveCurrentConversation();
    focusInputIfDesktop();
  } catch (e) {
    if (controller.signal.aborted || gen !== convGeneration) return;
    showDocChip(documentsChipText());
    showError(e.message);
  } finally {
    if (docUpload === controller) {
      docUpload = null;
      attachButton.disabled = Boolean(currentRequest);
    }
  }
}

/** Los documentos adjuntados en esta conversación, en orden. */
function documentNames() {
  return messages.filter((m) => m.role === "doc").map((m) => m.name);
}

function documentsChipText() {
  const names = documentNames();
  return names.length ? `📄 ${names.join(" · ")}` : "";
}

// --- Preguntar por voz ------------------------------------------------------
// Se graba en el navegador, el servidor lo pasa a texto (Whisper en Groq) y el texto queda en la caja para
// revisarlo antes de enviar: así una palabra mal entendida no le llega al bot. El audio no se guarda.
const MAX_RECORDING_SECONDS = 60;
const micButton = document.getElementById("mic");
let recorder = null;
let recordTimer = null;
let micStarting = false;
let cancelMic = false;
let discardRecording = false;

// El botón solo aparece si el navegador sabe grabar y el servidor tiene con qué transcribir.
if (navigator.mediaDevices?.getUserMedia && window.MediaRecorder) {
  fetch("/api/transcribe").then((r) => r.json()).then((d) => { micButton.hidden = !d.enabled; }).catch(() => {});
}
micButton.addEventListener("click", () => {
  if (recorder) recorder.stop();
  else if (micStarting) cancelMic = true;
  else startRecording();
});

async function startRecording() {
  hideError();
  micStarting = true;
  cancelMic = false;
  discardRecording = false;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    micStarting = false;
    if (!cancelMic) showError(TEXT.micDenied);
    cancelMic = false;
    return;
  }
  micStarting = false;
  if (cancelMic) {
    cancelMic = false;
    stream.getTracks().forEach((track) => track.stop());
    return;
  }
  const chunks = [];
  recorder = new MediaRecorder(stream);
  recorder.addEventListener("dataavailable", (event) => { if (event.data.size) chunks.push(event.data); });
  const stopListening = listenForSilence(stream, () => recorder?.stop());
  recorder.addEventListener("stop", () => {
    stopListening();
    stream.getTracks().forEach((track) => track.stop());   // apaga el micrófono (y el aviso rojo del navegador)
    clearInterval(recordTimer);
    recorder = null;
    showRecording(false);
    const drop = discardRecording;
    discardRecording = false;
    if (!drop) transcribe(new Blob(chunks, { type: chunks[0]?.type || "audio/webm" }));
  });
  recorder.start();
  let seconds = 0;
  showRecording(true, seconds);
  recordTimer = setInterval(() => {
    seconds++;
    showRecording(true, seconds);
    if (seconds >= MAX_RECORDING_SECONDS) recorder?.stop();
  }, 1000);
}

/**
 * Para la grabación sola cuando la persona deja de hablar: así basta con hablar y darle a enviar.
 * Mide el volumen 10 veces por segundo. "Hablando" es bastante más alto que el ruido de fondo de los primeros
 * instantes (con un tope: quien empieza a hablar nada más pulsar no debe subir el listón); tras haber hablado,
 * SILENCE_MS seguidos por debajo terminan. Antes de hablar no corta nunca: solo el minuto máximo.
 * Devuelve la función que deja de escuchar.
 */
const SILENCE_MS = 1800;
function listenForSilence(stream, onSilence) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return () => {};      // sin esto, se para con el botón, como siempre
  const context = new AudioCtx();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const start = Date.now();
  let noise = null, spoke = false, quietSince = null;
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    const level = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
    const now = Date.now();
    if (now - start < 300) { noise = Math.max(noise ?? 0, level); return; }   // el ruido de la habitación
    const loud = level > Math.max(Math.min(noise ?? 0, 0.02) * 2.5, 0.015);
    if (loud) { spoke = true; quietSince = null; return; }
    quietSince ??= now;
    if (spoke && now - quietSince > SILENCE_MS) onSilence();
  }, 100);
  return () => { clearInterval(timer); context.close().catch(() => {}); };
}

/** Mientras graba: el micrófono en rojo y el contador en la caja (donde suele ir el ejemplo de pregunta). */
function showRecording(on, seconds) {
  micButton.classList.toggle("recording", on);
  micButton.setAttribute("aria-pressed", String(on));
  micButton.setAttribute("aria-label", on ? TEXT.micStop : TEXT.micStart);
  micButton.title = on ? TEXT.micStop : TEXT.micStart;
  const chatting = document.body.classList.contains("chatting");
  input.placeholder = on ? TEXT.listening(seconds) : (chatting ? NEXT_PLACEHOLDER : FIRST_PLACEHOLDER);
}

async function transcribe(audio) {
  if (audio.size < 1000) return;          // un toque sin querer: nada que transcribir
  micButton.disabled = true;
  const placeholder = input.placeholder;
  input.placeholder = TEXT.transcribing;
  try {
    const form = new FormData();
    form.append("audio", audio);
    const response = await fetch("/api/transcribe", { method: "POST", body: form });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(response.status === 429 ? TEXT.tooMany
        : data.error === "too-long" ? TEXT.voiceTooLong
        : data.error === "nothing-heard" ? TEXT.nothingHeard : TEXT.voiceFail);
    }
    // Si ya había algo escrito, el texto dictado se añade detrás.
    input.value = input.value.trim() ? `${input.value.trim()} ${data.text}` : data.text;
    autoGrow();
    input.focus();
  } catch (e) {
    showError(e.message);
  } finally {
    input.placeholder = placeholder;
    micButton.disabled = false;
  }
}

// --- Utilidades -------------------------------------------------------------
function setBusy(busy) {
  sendButton.disabled = false;
  sendButton.type = busy ? "button" : "submit";
  sendButton.classList.toggle("stopping", busy);
  sendButton.setAttribute("aria-label", busy ? TEXT.stop : TEXT.sendLabel);
  sendButton.title = busy ? TEXT.stop : TEXT.sendLabel;
  input.disabled = busy;
  attachButton.disabled = busy;
  micButton.disabled = busy;
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function hideError() {
  errorBox.hidden = true;
}

// --- Arranque ----------------------------------------------------------------
// Al final del archivo a propósito: las constantes declaradas con const no existen hasta que se llega
// a su línea, y así todo lo que se usa al arrancar ya está definido.
showExamples();
startHooks();
forgetOldConversation();
prefillFromLink();
historyButton.hidden = loadHistory().length === 0;
const isInternal = readInternalFlag();
// Para poder comprobarlo de un vistazo: en nuestros navegadores, una nota al final del pie.
if (isInternal) {
  const note = document.createElement("span");
  note.className = "footer-links";
  note.textContent = TEXT.internalNote;
  document.querySelector(".footer").appendChild(note);
}
focusInputIfDesktop();

// Banner de la portada en inglés: votar el país de la guía de supermercados con un solo clic.
(() => {
  const banner = document.getElementById("intl-guide-banner");
  if (!banner) return;
  const COUNTRY_KEY = "rp-country-vote";
  const title = document.getElementById("intl-guide-title");
  const sub = document.getElementById("intl-guide-sub");
  const actions = document.getElementById("intl-guide-actions");
  const confirmed = (message) => {
    banner.classList.add("intl-guide-banner--voted");
    title.textContent = message;
    sub.hidden = true;
    actions.hidden = true;
  };
  let saved = null;
  try { saved = localStorage.getItem(COUNTRY_KEY); } catch (e) { /* sin almacenamiento */ }
  if (saved && !/^(United States|Estados Unidos|USA|US)$/i.test(saved)) confirmed(`✓ Vote counted for ${saved} — thanks!`);
  const buttons = [...banner.querySelectorAll("[data-quick-country]")];
  for (const button of buttons) {
    button.addEventListener("click", async () => {
      const chosen = button.dataset.quickCountry;
      for (const b of buttons) b.disabled = true;
      try {
        const response = await fetch("/api/country-votes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ country: chosen, website: "" }),
        });
        if (response.status === 201 || response.status === 204) {
          try { localStorage.setItem(COUNTRY_KEY, chosen); } catch (e) { /* el voto cuenta igual */ }
          confirmed(`✓ Vote counted for ${chosen} — thanks!`);
          return;
        }
        if (response.status === 429) {
          confirmed("✓ We already counted a vote from your connection today — thanks!");
          return;
        }
      } catch (e) { /* se muestra el error abajo */ }
      for (const b of buttons) b.disabled = false;
      sub.textContent = "Couldn't send your vote. Please try again.";
    });
  }
})();
