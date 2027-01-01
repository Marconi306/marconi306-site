// Scanner a tutto schermo: fotocamera, bordi automatici, ritaglio, rotazione, anteprima.
import { h } from './dom.js?v=d0edcae68d';
import { compress, makeCanvas, openFile } from './files.js?v=d0edcae68d';
import { detectQuad, isConvex, outputSize, sharpness, warp } from './imaging.js?v=d0edcae68d';

const FULL = () => [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const INSET = () => [{ x: 0.06, y: 0.06 }, { x: 0.94, y: 0.06 }, { x: 0.94, y: 0.94 }, { x: 0.06, y: 0.94 }];

function small(source, width, height, side = 360) {
  const scale = Math.min(1, side / Math.max(width, height)), canvas = makeCanvas(Math.round(width * scale), Math.round(height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}
function quarterTurn(canvas) {
  const out = makeCanvas(canvas.height, canvas.width), context = out.getContext('2d');
  context.translate(out.width, 0);
  context.rotate(Math.PI / 2);
  context.drawImage(canvas, 0, 0);
  return out;
}

// Promette { canvas, blob, both } oppure null se l'ospite chiude.
function shell(title, t, run) {
  return new Promise(resolve => {
    const body = h('div', { class: 'scan-body' }), cleanups = [];
    const dialog = h('dialog', { class: 'scanner', 'aria-label': title },
      h('header', {}, h('strong', {}, title), h('button', { type: 'button', class: 'scan-close', 'aria-label': t('close'), onclick: () => finish(null) }, '×')), body);
    let done = false;
    function finish(value) {
      if (done) return;
      done = true;
      cleanups.forEach(clean => clean());
      dialog.close();
      dialog.remove();
      resolve(value);
    }
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(null); });
    document.body.append(dialog);
    dialog.showModal();
    run({ body, finish, onClose: clean => cleanups.push(clean), closed: () => done });
  });
}

function editor(ctx, t, { source, askBoth, retake, seen }) {
  let image = source, both = false, corners;
  const auto = () => { const pixels = small(image, image.width, image.height); return detectQuad(pixels); };
  const first = auto() || seen; // altrimenti i bordi visti un attimo prima nell'inquadratura
  corners = first || INSET();

  function crop(message) {
    const view = h('canvas', { class: 'crop-image' }), shade = h('canvas', { class: 'crop-shade', 'aria-hidden': 'true' }), frame = h('div', { class: 'crop-frame' }, view, shade), stage = h('div', { class: 'crop-stage' }, frame);
    const note = h('p', { class: 'scan-note', role: 'status' }, message || t('scan.adjust'));
    const handles = corners.map((_, i) => h('button', { type: 'button', class: 'handle', 'aria-label': t('scan.corner', { n: i + 1 }) }));
    frame.append(...handles);

    const layout = () => {
      const scale = Math.min((stage.clientWidth - 36) / image.width, (stage.clientHeight - 36) / image.height);
      const w = Math.max(1, Math.round(image.width * scale)), hh = Math.max(1, Math.round(image.height * scale)), ratio = Math.min(2, devicePixelRatio || 1);
      frame.style.width = `${w}px`;
      frame.style.height = `${hh}px`;
      for (const canvas of [view, shade]) { canvas.width = w * ratio; canvas.height = hh * ratio; }
      view.getContext('2d').drawImage(image, 0, 0, view.width, view.height);
      paint();
    };
    const paint = () => {
      const c = shade.getContext('2d'), { width: w, height: hh } = shade;
      c.clearRect(0, 0, w, hh);
      c.fillStyle = 'rgba(20,20,20,.55)';
      c.beginPath();
      c.rect(0, 0, w, hh);
      corners.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x * w, p.y * hh));
      c.closePath();
      c.fill('evenodd');
      c.strokeStyle = '#fff';
      c.lineWidth = 3;
      c.beginPath();
      corners.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x * w, p.y * hh));
      c.closePath();
      c.stroke();
      handles.forEach((handle, i) => { handle.style.left = `${corners[i].x * 100}%`; handle.style.top = `${corners[i].y * 100}%`; });
    };
    const move = (i, x, y) => {
      const next = corners.map((p, n) => n === i ? { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) } : p);
      if (isConvex(next.map(p => ({ x: p.x * image.width, y: p.y * image.height })))) { corners = next; paint(); }
    };
    handles.forEach((handle, i) => {
      handle.addEventListener('pointerdown', event => { handle.setPointerCapture(event.pointerId); event.preventDefault(); handle.focus(); });
      handle.addEventListener('pointermove', event => {
        if (!handle.hasPointerCapture(event.pointerId)) return;
        const box = frame.getBoundingClientRect();
        move(i, (event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
      });
      handle.addEventListener('keydown', event => {
        const step = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[event.key];
        if (step) { event.preventDefault(); move(i, corners[i].x + step[0], corners[i].y + step[1]); }
      });
    });
    const observer = new ResizeObserver(layout);
    ctx.onClose(() => observer.disconnect());
    ctx.body.replaceChildren(stage, h('div', { class: 'scan-panel' }, note,
      askBoth && h('label', { class: 'scan-both' }, h('input', { type: 'checkbox', checked: both, onchange: event => { both = event.target.checked; if (both) { corners = FULL(); paint(); } } }), h('span', {}, t('scan.both'))),
      h('div', { class: 'scan-tools' },
        h('button', { type: 'button', onclick: () => { const found = auto(); if (found) corners = found; note.textContent = t(found ? 'scan.found' : 'scan.notFound'); paint(); } }, t('scan.auto')),
        h('button', { type: 'button', onclick: () => { corners = FULL(); paint(); } }, t('scan.whole')),
        h('button', { type: 'button', onclick: () => { image = quarterTurn(image); corners = [corners[3], corners[0], corners[1], corners[2]].map(p => ({ x: 1 - p.y, y: p.x })); layout(); } }, t('scan.rotate'))),
      h('button', { type: 'button', class: 'btn primary', onclick: () => { observer.disconnect(); preview(); } }, t('scan.crop'))));
    observer.observe(stage);
  }

  function preview() {
    const pixels = image.getContext('2d').getImageData(0, 0, image.width, image.height), q = corners.map(p => ({ x: p.x * image.width, y: p.y * image.height }));
    const size = outputSize(q, both ? 2400 : 1800);
    if (Math.min(size.width, size.height) < 300) { crop(t('scan.tooSmall')); return; }
    const result = warp(pixels, q, size.width, size.height);
    let canvas = makeCanvas(size.width, size.height);
    canvas.getContext('2d').putImageData(new ImageData(result.data, size.width, size.height), 0, 0);
    const holder = h('div', { class: 'crop-stage preview' }), show = () => { canvas.className = 'preview-image'; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', t('scan.preview')); holder.replaceChildren(canvas); };
    show();
    const blurred = sharpness(small(canvas, canvas.width, canvas.height, 800)) < 25;
    ctx.body.replaceChildren(holder, h('div', { class: 'scan-panel' },
      h('p', { class: `scan-note ${blurred ? 'warn' : ''}`, role: 'status' }, t(blurred ? 'scan.blurred' : 'scan.check')),
      h('div', { class: 'scan-tools' },
        h('button', { type: 'button', onclick: () => crop() }, t('scan.edit')),
        h('button', { type: 'button', onclick: () => { canvas = quarterTurn(canvas); show(); } }, t('scan.rotate')),
        h('button', { type: 'button', onclick: () => retake ? retake() : ctx.finish(null) }, t(retake ? 'scan.retake' : 'scan.other'))),
      h('button', { type: 'button', class: 'btn primary', onclick: async event => {
        event.currentTarget.disabled = true;
        try { ctx.finish({ canvas, both, blob: await compress(canvas, both ? 2200000 : 1200000) }); } catch { crop(t('errors').FILE_UNREADABLE); }
      } }, t('scan.use'))));
    holder.tabIndex = -1;
  }
  crop(t(first ? 'scan.found' : 'scan.notFound'));
}

export function editImage(title, t, options) {
  return shell(title, t, ctx => editor(ctx, t, options));
}

export function scanWithCamera(title, t) {
  return shell(title, t, async ctx => {
    let stream, timer, last = null;
    const stop = () => { clearInterval(timer); stream?.getTracks().forEach(track => track.stop()); stream = null; };
    ctx.onClose(stop);

    // Se la fotocamera nel browser non è disponibile, si usa l'app fotocamera del telefono.
    const native = () => h('label', { class: 'btn ghost light' }, t('scan.native'), h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'visually-hidden', onchange: async event => {
      const file = event.target.files[0];
      if (!file) return;
      try { stop(); editor(ctx, t, { source: (await openFile(file)).pages[0], retake: start }); } catch (error) { problem(t('errors')[error.code] || t('errors').GENERIC); }
    } }));
    const problem = text => ctx.body.replaceChildren(h('div', { class: 'scan-problem' }, h('p', { role: 'alert' }, text), native(), h('button', { type: 'button', class: 'btn ghost light', onclick: start }, t('scan.tryAgain'))));

    async function start() {
      stop();
      last = null;
      ctx.body.replaceChildren(h('p', { class: 'scan-wait', role: 'status' }, t('scan.opening')));
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('assente');
        const opened = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } });
        if (ctx.closed()) { opened.getTracks().forEach(track => track.stop()); return; }
        stream = opened;
      } catch (error) { problem(t(error.name === 'NotAllowedError' ? 'scan.denied' : 'scan.unavailable')); return; }
      const video = h('video', { muted: true, autoplay: true, playsInline: true }), overlay = h('canvas', { class: 'live', 'aria-hidden': 'true' });
      video.setAttribute('playsinline', '');
      video.srcObject = stream;
      const note = h('p', { class: 'scan-note', role: 'status' }, t('scan.place'));
      const shutter = h('button', { type: 'button', class: 'shutter', 'aria-label': t('scan.shoot'), disabled: true, onclick: () => {
        const canvas = makeCanvas(video.videoWidth, video.videoHeight);
        canvas.getContext('2d').drawImage(video, 0, 0);
        stop();
        editor(ctx, t, { source: canvas, retake: start, seen: last && performance.now() - last.at < 900 ? last.found : null });
      } });
      ctx.body.replaceChildren(h('div', { class: 'live-stage' }, video, overlay), h('div', { class: 'scan-panel' }, note, shutter, native()));
      video.addEventListener('loadeddata', () => { shutter.disabled = false; });
      video.play().catch(() => {});
      timer = setInterval(() => {
        if (!video.videoWidth || document.hidden) return;
        const found = detectQuad(small(video, video.videoWidth, video.videoHeight, 260));
        if (found) last = { found, at: performance.now() };
        overlay.width = video.videoWidth;
        overlay.height = video.videoHeight;
        const c = overlay.getContext('2d');
        if (found) {
          c.beginPath();
          found.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x * overlay.width, p.y * overlay.height));
          c.closePath();
          c.fillStyle = 'rgba(160,190,140,.28)';
          c.fill();
          c.lineWidth = overlay.width / 160;
          c.strokeStyle = '#dcebcf';
          c.stroke();
        }
        const text = t(found ? 'scan.ready' : 'scan.place');
        if (note.textContent !== text) note.textContent = text;
      }, 350);
    }
    start();
  });
}
