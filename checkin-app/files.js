// Da qualsiasi file (JPG, PNG, WEBP, HEIC, PDF) a una o più tele, sul dispositivo.
// Ridisegnare l'immagine elimina anche i metadati, compresa la posizione GPS.
const MAX_SIDE = 2600;
const MAX_FILE = 30 * 1024 * 1024;
const fail = code => Object.assign(new Error(code), { code });

export function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function kind(file) {
  const bytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer()), text = String.fromCharCode(...bytes);
  if (text.includes('%PDF-')) return 'pdf';
  if (text.slice(4, 8) === 'ftyp' && /hei[cfsxm]|hev[cm]|mif1|msf1/.test(text.slice(8, 40))) return 'heic';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image';
  if (text.startsWith('\x89PNG') || (text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP')) return 'image';
  return null;
}

async function drawImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = makeCanvas(Math.round(image.naturalWidth * scale), Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}

async function drawPdf(file) {
  const pdfjs = await import('./vendor/pdfjs/pdf.js');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.js', import.meta.url).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, wasmUrl: new URL('./vendor/pdfjs/wasm/', import.meta.url).href });
  let pdf;
  try { pdf = await task.promise; } catch (error) { throw fail(error?.name === 'PasswordException' ? 'PDF_LOCKED' : 'FILE_UNREADABLE'); }
  try {
    if (pdf.numPages > 4) throw fail('PDF_PAGES');
    const pages = [];
    for (let n = 1; n <= Math.min(2, pdf.numPages); n += 1) {
      const page = await pdf.getPage(n), size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 2200 / Math.max(size.width, size.height) });
      const canvas = makeCanvas(Math.round(viewport.width), Math.round(viewport.height));
      await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport, background: '#fff' }).promise;
      pages.push(canvas);
    }
    return pages;
  } finally { await task.destroy(); }
}

export async function openFile(file) {
  if (file.size > MAX_FILE) throw fail('FILE_TOO_BIG');
  const type = await kind(file);
  if (!type) throw fail('FILE_TYPE');
  if (type === 'pdf') return { pdf: true, pages: await drawPdf(file) };
  try { return { pdf: false, pages: [await drawImage(file)] }; } catch (error) {
    if (type !== 'heic') throw fail('FILE_UNREADABLE');
  }
  // Safari legge HEIC da solo; per gli altri browser si carica il convertitore solo ora.
  try {
    const { heicTo } = await import('./vendor/heic/heic-to.js');
    return { pdf: false, pages: [await drawImage(await heicTo({ blob: file, type: 'image/jpeg', quality: 0.92 }))] };
  } catch (error) { console.error(error); throw fail('HEIC_FAILED'); }
}

// Riduce il peso senza scendere sotto una qualità leggibile.
export async function compress(canvas, target = 1200000) {
  for (const quality of [0.88, 0.8, 0.72, 0.64]) {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw fail('FILE_UNREADABLE');
    if (blob.size <= target || quality === 0.64) return blob;
  }
  throw fail('FILE_UNREADABLE');
}
