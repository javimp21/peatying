// The photo and the OCR worker never leave the browser. Fetch OFF photos only on request.
async function offPhoto(url, signal) {
  if (new URL(url).origin !== "https://images.openfoodfacts.org") throw new Error("Invalid label source");
  const full = url.replace(/\.\d+\.jpg$/, ".full.jpg");
  for (const src of new Set([full, url])) {
    const res = await fetch(src, { signal, redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" });
    if (res.ok && res.headers.get("content-type")?.startsWith("image/") &&
        Number(res.headers.get("content-length")) <= 20 * 1024 * 1024) return res.blob();
  }
  throw new Error("No label photo");
}

function ingredientText({ text, confidence }, publicPhoto) {
  // Some OFF ingredient photos actually show the front of the pack or the nutrition facts.
  const heading = /\b(?:ingredientes|ingredients)\b\s*[:—-]?\s*/i.exec(text);
  if (heading) text = text.slice(heading.index + heading[0].length);
  text = text.split(/(?:^|\n)\s*(?:al[eé]rgenos|allergens|nutrition facts|informaci[oó]n nutricional|de las cuales\s*[-–])/i)[0]
    .replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2").replace(/\s+/g, " ").trim();
  const words = text.match(/\p{L}{3,}/gu) || [];
  if (confidence < 60 || !words.length || (publicPhoto && !heading && (words.length < 3 || !/[,;]/.test(text)))) {
    throw new Error("No readable ingredients");
  }
  return { text, confidence };
}

export async function readPhoto(source, canvas, language, signal, progress) {
  if (signal.aborted) return;
  const file = typeof source === "string" ? await offPhoto(source, signal) : source;
  if (file.size > 20 * 1024 * 1024 || !file.type.startsWith("image/")) throw new Error("Unsupported file");
  const photo = await createImageBitmap(file);
  try {
    if (signal.aborted) return;
    // Bound OCR memory on phones. Small label crops benefit from a little enlargement.
    const scale = Math.min(2.5, 2000 / Math.max(photo.width, photo.height));
    canvas.width = Math.round(photo.width * scale);
    canvas.height = Math.round(photo.height * scale);
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    canvas.hidden = false;
  } finally {
    photo.close();
  }
  const base = "/vendor/ocr";
  const { default: ocr } = await import("/vendor/ocr/tesseract.esm.min.js");
  if (signal.aborted) return;
  const worker = await ocr.createWorker(language, ocr.OEM.LSTM_ONLY, {
    workerPath: `${base}/worker.min.js`,
    workerBlobURL: false,
    corePath: `${base}/tesseract-core-lstm.js`,
    langPath: base,
    logger: ({ status, progress: fraction }) => {
      if (!signal.aborted && status === "recognizing text") progress(Math.round(fraction * 100));
    },
    errorHandler: () => {}, // createWorker/recognize also reject; the form handles those errors.
  });
  const stop = () => worker.terminate();
  if (signal.aborted) return stop();
  signal.addEventListener("abort", stop, { once: true });
  try {
    const input = document.createElement("canvas");
    input.width = canvas.width;
    input.height = canvas.height;
    const ctx = input.getContext("2d");
    ctx.filter = "grayscale(1) contrast(1.6)";
    ctx.drawImage(canvas, 0, 0);
    await worker.setParameters({ tessedit_pageseg_mode: ocr.PSM.AUTO });
    const { data } = await worker.recognize(input, { rotateAuto: true });
    return ingredientText(data, typeof source === "string");
  } finally {
    signal.removeEventListener("abort", stop);
    if (!signal.aborted) stop();
  }
}
