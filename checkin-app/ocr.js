// OCR facoltativo: gira nel browser dell'ospite, l'immagine non viene inviata a terzi.
import { parseMrz } from './mrz.js?v=2dfe26db9c';
const BASE = new URL('./vendor/tesseract/', import.meta.url).href;
let ready;

function engine() {
  ready ||= import('./vendor/tesseract/tesseract.esm.min.js').then(async module => {
    const createWorker = module.createWorker || module.default.createWorker;
    const worker = await createWorker('eng', 1, { workerPath: `${BASE}worker.min.js`, corePath: BASE.replace(/\/$/, ''), langPath: BASE.replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none' });
    await worker.setParameters({ tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<', tessedit_pageseg_mode: '6' });
    return worker;
  });
  ready.catch(() => { ready = null; });
  return ready;
}

// La zona ottica occupa la fascia bassa: si legge solo quella, in bianco e nero.
export async function readDocument(canvas) {
  const worker = await engine();
  for (const share of [0.3, 0.45]) {
    const height = Math.round(canvas.height * share), scale = Math.min(2, 1600 / canvas.width), strip = document.createElement('canvas');
    strip.width = Math.round(canvas.width * scale);
    strip.height = Math.round(height * scale);
    const context = strip.getContext('2d');
    context.filter = 'grayscale(1) contrast(1.4)';
    context.drawImage(canvas, 0, canvas.height - height, canvas.width, height, 0, 0, strip.width, strip.height);
    const found = parseMrz((await worker.recognize(strip)).data.text);
    if (found) return found;
  }
  return null;
}
