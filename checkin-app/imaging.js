// Elaborazione delle immagini sul dispositivo dell'ospite: funzioni pure, senza librerie.
// Un'immagine è { data: RGBA, width, height }, come ImageData.

function grayscale({ data, width: w, height: h }) {
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) gray[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  return gray;
}
// Massimo (sign 1) o minimo (sign -1) nei dintorni, prima per righe e poi per colonne.
function spread(gray, w, h, reach, sign) {
  const pass = (from, step, length, lanes, jump) => {
    const to = new Float32Array(w * h);
    for (let lane = 0; lane < lanes; lane += 1) for (let n = 0; n < length; n += 1) {
      const last = Math.min(length - 1, n + reach);
      let best = -Infinity;
      for (let k = Math.max(0, n - reach); k <= last; k += 1) { const v = from[lane * jump + k * step] * sign; if (v > best) best = v; }
      to[lane * jump + n * step] = best * sign;
    }
    return to;
  };
  return pass(pass(gray, 1, w, h, w), w, h, w, 1);
}
// Toglie scritte e venature sottili più scure dello sfondo, senza spostare i bordi del foglio.
const withoutText = (gray, w, h) => { const reach = Math.max(3, Math.round(Math.max(w, h) / 80)); return spread(spread(gray, w, h, reach, 1), w, h, reach, -1); };

function edges(gray, w, h) {
  const soft = new Float32Array(w * h);
  soft.set(gray);
  for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) {
    let sum = 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) sum += gray[(y + dy) * w + x + dx] * (2 - Math.abs(dx)) * (2 - Math.abs(dy));
    soft[y * w + x] = sum / 16;
  }
  const strength = new Float32Array(w * h), angle = new Float32Array(w * h), values = [];
  for (let y = 3; y < h - 3; y += 1) for (let x = 3; x < w - 3; x += 1) {
    const i = y * w + x;
    const gx = soft[i - w + 1] + 2 * soft[i + 1] + soft[i + w + 1] - soft[i - w - 1] - 2 * soft[i - 1] - soft[i + w - 1];
    const gy = soft[i + w - 1] + 2 * soft[i + w] + soft[i + w + 1] - soft[i - w - 1] - 2 * soft[i - w] - soft[i - w + 1];
    strength[i] = Math.hypot(gx, gy);
    angle[i] = (Math.atan2(gy, gx) + Math.PI) % Math.PI;
    if ((x + y * 3) % 7 === 0) values.push(strength[i]);
  }
  values.sort((a, b) => a - b);
  const limit = Math.max(14, values[Math.floor(values.length * 0.88)]);
  // Conserva solo il punto più forte lungo la direzione del contrasto: bordi sottili.
  const thin = new Uint8Array(w * h);
  for (let y = 3; y < h - 3; y += 1) for (let x = 3; x < w - 3; x += 1) {
    const i = y * w + x;
    if (strength[i] < limit) continue;
    const step = Math.round(Math.sin(angle[i])) * w + Math.round(Math.cos(angle[i]));
    if (strength[i] >= strength[i - step] && strength[i] >= strength[i + step]) thin[i] = 1;
  }
  return { thin, angle, soft, w, h };
}

const STEPS = 120; // 1,5 gradi
function lines({ thin, angle, w, h }) {
  const half = Math.ceil(Math.hypot(w, h) / 2), bins = 2 * half + 1;
  const votes = new Float32Array(STEPS * bins);
  const cos = Array.from({ length: STEPS }, (_, k) => Math.cos(k * Math.PI / STEPS)), sin = Array.from({ length: STEPS }, (_, k) => Math.sin(k * Math.PI / STEPS));
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    if (!thin[y * w + x]) continue;
    const center = Math.round(angle[y * w + x] / Math.PI * STEPS);
    for (let d = -9; d <= 9; d += 1) { // tolleranza di 13 gradi: i bordi reali sono irregolari
      const k = (center + d + STEPS) % STEPS;
      const rho = (x - w / 2) * cos[k] + (y - h / 2) * sin[k];
      // Il voto si divide tra le due posizioni più vicine, per non disperdere i lati inclinati.
      const at = rho / 2 + half, low = Math.floor(at), part = at - low;
      votes[k * bins + low] += 1 - part;
      votes[k * bins + low + 1] += part;
    }
  }
  const found = [];
  const minimum = Math.min(w, h) * 0.18;
  while (found.length < 22) {
    let best = 0, at = -1;
    for (let i = 0; i < votes.length; i += 1) if (votes[i] > best) { best = votes[i]; at = i; }
    if (best < minimum) break;
    const k = Math.floor(at / bins), r = at % bins;
    found.push({ k, cos: cos[k], sin: sin[k], rho: (r - half) * 2 });
    for (let dk = -3; dk <= 3; dk += 1) for (let dr = -3; dr <= 3; dr += 1) {
      let kk = k + dk, rr = r + dr;
      if (kk < 0 || kk >= STEPS) { kk = (kk + STEPS) % STEPS; rr = 2 * half - rr; }
      if (rr >= 0 && rr < bins) votes[kk * bins + rr] = 0;
    }
  }
  return found;
}

const angleGap = (a, b) => { const d = Math.abs(a.k - b.k); return Math.min(d, STEPS - d) * 180 / STEPS; };
function cross(a, b, w, h) {
  const det = a.cos * b.sin - a.sin * b.cos;
  if (Math.abs(det) < 0.2) return null;
  return { x: (a.rho * b.sin - b.rho * a.sin) / det + w / 2, y: (b.rho * a.cos - a.rho * b.cos) / det + h / 2 };
}

export function orderCorners(points) {
  const cx = points.reduce((s, p) => s + p.x, 0) / 4, cy = points.reduce((s, p) => s + p.y, 0) / 4;
  const ring = [...points].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  const start = ring.reduce((best, p, i) => p.x + p.y < ring[best].x + ring[best].y ? i : best, 0);
  return [0, 1, 2, 3].map(i => ring[(start + i) % 4]); // alto-sx, alto-dx, basso-dx, basso-sx
}
export function isConvex(q) {
  return q.every((p, i) => { const a = q[(i + 1) % 4], b = q[(i + 2) % 4]; return (a.x - p.x) * (b.y - a.y) - (a.y - p.y) * (b.x - a.x) > 0; });
}
const area = q => Math.abs(q.reduce((s, p, i) => s + p.x * q[(i + 1) % 4].y - q[(i + 1) % 4].x * p.y, 0)) / 2;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Un lato vero separa due zone: dentro è sempre più chiaro (o sempre più scuro) che fuori.
// Confronta i due lati del bordo in più punti e restituisce la differenza con segno.
function contrast(p, q, { soft, w, h }, shift = 0) {
  const length = distance(p, q), count = Math.max(14, Math.round(length / 5)), nx = (q.y - p.y) / length, ny = -(q.x - p.x) / length, out = [];
  const at = (x, y) => soft[Math.min(h - 2, Math.max(1, Math.round(y))) * w + Math.min(w - 2, Math.max(1, Math.round(x)))];
  for (let n = 0; n < count; n += 1) {
    const f = 0.06 + 0.88 * n / (count - 1), x = p.x + (q.x - p.x) * f + nx * shift, y = p.y + (q.y - p.y) * f + ny * shift;
    out.push((at(x - nx * 2.5, y - ny * 2.5) + at(x - nx * 4, y - ny * 4) - at(x + nx * 2.5, y + ny * 2.5) - at(x + nx * 4, y + ny * 4)) / 2);
  }
  return out;
}

// Voto di un riquadro: quota di ogni lato in cui il contrasto è netto e sempre dello stesso segno.
// Prima occhiata con 8 punti per lato, senza creare liste: scarta in fretta i riquadri impossibili.
function glance(q, { soft, w, h, floor }) {
  let plus = 0, minus = 0;
  for (let i = 0; i < 4; i += 1) {
    const p = q[i], e = q[(i + 1) % 4], length = distance(p, e), nx = (e.y - p.y) / length * 3, ny = -(e.x - p.x) / length * 3;
    for (let n = 0; n < 8; n += 1) {
      const f = 0.1 + 0.8 * n / 7, x = p.x + (e.x - p.x) * f, y = p.y + (e.y - p.y) * f;
      const ax = Math.min(w - 2, Math.max(1, Math.round(x - nx))), ay = Math.min(h - 2, Math.max(1, Math.round(y - ny))), bx = Math.min(w - 2, Math.max(1, Math.round(x + nx))), by = Math.min(h - 2, Math.max(1, Math.round(y + ny)));
      const v = soft[ay * w + ax] - soft[by * w + bx];
      if (v > floor) plus += 1; else if (v < -floor) minus += 1;
    }
  }
  return Math.max(plus, minus) / 32;
}
function judge(q, map) {
  const sides = q.map((p, i) => contrast(p, q[(i + 1) % 4], map));
  let best = null;
  for (const sign of [1, -1]) {
    const shares = sides.map(side => side.filter(v => v * sign > map.floor).length / side.length), low = Math.min(...shares), mean = shares.reduce((s, v) => s + v, 0) / 4;
    if (!best || mean > best.mean) best = { sign, low, mean };
  }
  return best;
}

// Avvicina ogni lato al bordo reale e ricalcola gli angoli con precisione maggiore del pixel.
function refine(q, map, sign, reach) {
  const { soft, w, h } = map, at = (x, y) => {
    const cx = Math.min(w - 2.01, Math.max(1, x)), cy = Math.min(h - 2.01, Math.max(1, y)), x0 = cx | 0, y0 = cy | 0, fx = cx - x0, fy = cy - y0, i = y0 * w + x0;
    return (soft[i] * (1 - fx) + soft[i + 1] * fx) * (1 - fy) + (soft[i + w] * (1 - fx) + soft[i + w + 1] * fx) * fy;
  };
  const fitted = q.map((p, i) => {
    const e = q[(i + 1) % 4], length = distance(p, e), nx = (e.y - p.y) / length, ny = -(e.x - p.x) / length, count = Math.max(16, Math.round(length / 4));
    let points = [];
    for (let n = 0; n < count; n += 1) {
      const f = 0.06 + 0.88 * n / (count - 1), x = p.x + (e.x - p.x) * f, y = p.y + (e.y - p.y) * f;
      let top = map.floor * 0.7, where = null;
      for (let d = -reach; d <= reach; d += 0.5) {
        const step = sign * (at(x + nx * (d - 1.5), y + ny * (d - 1.5)) - at(x + nx * (d + 1.5), y + ny * (d + 1.5))) - Math.abs(d) * 0.4;
        if (step > top) { top = step; where = d; }
      }
      if (where !== null) points.push({ t: f * length, d: where });
    }
    // Retta ai minimi quadrati, scartando a ogni giro i punti lontani (dita, scritte, ombre).
    let slope = 0, base = 0;
    for (let turn = 0; turn < 5 && points.length >= 6; turn += 1) {
      const n = points.length, mt = points.reduce((s, v) => s + v.t, 0) / n, md = points.reduce((s, v) => s + v.d, 0) / n, tt = points.reduce((s, v) => s + (v.t - mt) ** 2, 0);
      slope = tt ? points.reduce((s, v) => s + (v.t - mt) * (v.d - md), 0) / tt : 0;
      base = md - slope * mt;
      const gaps = points.map(v => Math.abs(v.d - base - slope * v.t)), limit = Math.max(0.8, [...gaps].sort((a, b) => a - b)[Math.floor(n * 0.6)] * 2);
      const kept = points.filter((_, k) => gaps[k] <= limit);
      if (kept.length === n) break;
      points = kept;
    }
    if (points.length < count * 0.3) { slope = 0; base = 0; }
    return [{ x: p.x + nx * base, y: p.y + ny * base }, { x: e.x + nx * (base + slope * length), y: e.y + ny * (base + slope * length) }];
  });
  const corners = q.map((_, i) => {
    const [a, b] = fitted[(i + 3) % 4], [c, d] = fitted[i], det = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
    if (Math.abs(det) < 1e-6) return null;
    const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / det;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  });
  return corners.every(Boolean) && isConvex(corners) ? corners : q;
}

function hull(points) {
  const turn = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x), half = list => {
    const out = [];
    for (const p of list) { while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop(); out.push(p); }
    return out.slice(0, -1);
  };
  return [...half(points), ...half([...points].reverse())];
}
// Riduce il contorno a quattro lati togliendo ogni volta quello che cambia meno la forma.
function fourSides(ring) {
  let q = ring;
  while (q.length > 4) {
    let best = null;
    for (let i = 0; i < q.length; i += 1) {
      const n = q.length, a = q[(i + n - 1) % n], b = q[i], c = q[(i + 1) % n], d = q[(i + 2) % n], det = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
      if (det <= 1e-6) continue;
      const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / det;
      if (t < 1) continue;
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, extra = Math.abs((c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x)) / 2;
      if (!best || extra < best.extra) best = { i, p, extra };
    }
    if (!best) return null;
    const n = q.length, next = (best.i + 1) % n;
    q = q.map((v, k) => k === best.i ? best.p : v).filter((_, k) => k !== next);
  }
  return q.length === 4 ? q : null;
}

// Zone uniformi: a diverse soglie di luminosità cerca macchie chiare o scure di forma quadrangolare.
function regions({ soft, w, h }, levels) {
  const values = [], out = [];
  for (let i = 0; i < soft.length; i += 7) values.push(soft[i]);
  values.sort((a, b) => a - b);
  const low = values[Math.floor(values.length * 0.04)], high = values[Math.floor(values.length * 0.96)], stack = new Int32Array(w * h);
  if (high - low < 12) return out;
  for (let n = 1; n <= levels; n += 1) for (const sign of [1, -1]) {
    const cut = low + (high - low) * n / (levels + 1), seen = new Uint8Array(w * h);
    for (let start = w + 1; start < w * h; start += 5) {
      if (seen[start] || (soft[start] - cut) * sign <= 0) continue;
      let size = 0, top = 1; stack[0] = start; seen[start] = 1;
      const left = new Int16Array(h).fill(w), right = new Int16Array(h).fill(-1);
      while (top) {
        const i = stack[--top], x = i % w, y = (i - x) / w; size += 1;
        if (x < left[y]) left[y] = x;
        if (x > right[y]) right[y] = x;
        if (x > 1 && !seen[i - 1] && (soft[i - 1] - cut) * sign > 0) { seen[i - 1] = 1; stack[top++] = i - 1; }
        if (x < w - 2 && !seen[i + 1] && (soft[i + 1] - cut) * sign > 0) { seen[i + 1] = 1; stack[top++] = i + 1; }
        if (y > 1 && !seen[i - w] && (soft[i - w] - cut) * sign > 0) { seen[i - w] = 1; stack[top++] = i - w; }
        if (y < h - 2 && !seen[i + w] && (soft[i + w] - cut) * sign > 0) { seen[i + w] = 1; stack[top++] = i + w; }
      }
      if (size < w * h * 0.07) continue;
      const points = [];
      for (let y = 0; y < h; y += 1) if (right[y] >= 0) points.push({ x: left[y], y }, { x: right[y] + 1, y });
      points.sort((a, b) => a.x - b.x || a.y - b.y);
      const ring = hull(points), q = ring.length >= 4 && fourSides(ring);
      if (q && area(ring) / area(q) > 0.86 && size / area(q) > 0.45) out.push(q);
    }
  }
  return out;
}

const plausible = (q, w, h) => {
  if (q.some(p => p.x < -w * 0.03 || p.y < -h * 0.03 || p.x > w * 1.03 || p.y > h * 1.03) || !isConvex(q)) return 0;
  const share = area(q) / (w * h), wide = (distance(q[0], q[1]) + distance(q[3], q[2])) / 2, tall = (distance(q[1], q[2]) + distance(q[0], q[3])) / 2, ratio = Math.max(wide, tall) / Math.min(wide, tall);
  if (share < 0.1 || share > 0.985 || ratio > 2.1) return 0;
  return (0.5 + Math.sqrt(share)) * (ratio > 1.2 && ratio < 1.75 ? 1.1 : 1);
};

// Cerca il documento unendo due metodi, bordi dritti e zone uniformi, poi sceglie il riquadro
// con il contrasto più coerente su tutti e quattro i lati.
function search(gray, w, h) {
  const map = edges(gray, w, h), all = lines(map), pairs = [], candidates = [];
  // Rumore di fondo dell'immagine: sotto questa differenza un contrasto non conta.
  const steps = [];
  for (let y = 4; y < h - 4; y += 5) for (let x = 4; x < w - 6; x += 5) steps.push(Math.abs(map.soft[y * w + x] - map.soft[y * w + x + 2]));
  steps.sort((a, b) => a - b);
  map.floor = Math.min(16, Math.max(5, steps[Math.floor(steps.length * 0.5)] * 2.5));
  for (const q of regions(map, 5)) candidates.push(orderCorners(q));
  for (let i = 0; i < all.length; i += 1) for (let j = i + 1; j < all.length; j += 1) {
    if (angleGap(all[i], all[j]) > 38) continue; // anche in forte prospettiva
    const sign = Math.sign(all[i].cos * all[j].cos + all[i].sin * all[j].sin) || 1;
    if (Math.abs(all[i].rho - sign * all[j].rho) >= Math.min(w, h) * 0.22) pairs.push([all[i], all[j]]);
  }
  for (let i = 0; i < pairs.length; i += 1) for (let j = i + 1; j < pairs.length; j += 1) {
    const [a, b] = pairs[i], [c, d] = pairs[j];
    if (Math.min(angleGap(a, c), angleGap(a, d), angleGap(b, c), angleGap(b, d)) < 52) continue;
    const points = [cross(a, c, w, h), cross(a, d, w, h), cross(b, c, w, h), cross(b, d, w, h)];
    if (points.every(Boolean)) candidates.push(orderCorners(points));
  }
  const rated = [], quick = [];
  for (const q of candidates) {
    const size = plausible(q, w, h);
    if (size) quick.push({ q, size, score: glance(q, map) * size });
  }
  quick.sort((a, b) => b.score - a.score);
  for (const { q, size } of quick.slice(0, 80)) {
    const view = judge(q, map);
    if (view.mean > 0.42) rated.push({ q, view, score: view.mean * (0.4 + 0.6 * view.low) * size });
  }
  rated.sort((a, b) => b.score - a.score);
  let best = null;
  for (const item of rated.slice(0, 14)) {
    let q = refine(item.q, map, item.view.sign, Math.max(5, Math.min(w, h) * 0.03));
    q = refine(q, map, item.view.sign, 2.5);
    const size = plausible(q, w, h), view = size && judge(q, map);
    if (!size || view.low < 0.5 || view.mean < 0.74) continue;
    const score = view.mean ** 2 * (0.4 + 0.6 * view.low) * size;
    if (!best || score > best.score) best = { q, score };
  }
  return best;
}

// Restituisce gli angoli in proporzione 0–1, oppure null se non è abbastanza sicuro.
export function detectQuad(image) {
  const { width: w, height: h } = image, best = search(withoutText(grayscale(image), w, h), w, h);
  return best && best.q.map(p => ({ x: Math.min(1, Math.max(0, p.x / w)), y: Math.min(1, Math.max(0, p.y / h)) }));
}

// Dimensioni del ritaglio: proporzioni reali del riquadro, lato lungo limitato.
export function outputSize(q, maxSide) {
  const w = Math.max(distance(q[0], q[1]), distance(q[3], q[2])), h = Math.max(distance(q[1], q[2]), distance(q[0], q[3]));
  const scale = Math.min(1, maxSide / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

// Raddrizza la prospettiva: q sono gli angoli in pixel nell'immagine di partenza.
export function warp(image, q, width, height) {
  const [a, b, c, d] = q;
  const dx1 = b.x - c.x, dx2 = d.x - c.x, dx3 = a.x - b.x + c.x - d.x, dy1 = b.y - c.y, dy2 = d.y - c.y, dy3 = a.y - b.y + c.y - d.y;
  const det = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / det, k = (dx1 * dy3 - dx3 * dy1) / det;
  const m = [b.x - a.x + g * b.x, d.x - a.x + k * d.x, a.x, b.y - a.y + g * b.y, d.y - a.y + k * d.y, a.y];
  const out = new Uint8ClampedArray(width * height * 4), { data, width: w, height: h } = image;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const u = (x + 0.5) / width, v = (y + 0.5) / height, z = g * u + k * v + 1;
    const sx = Math.min(w - 1.001, Math.max(0, (m[0] * u + m[1] * v + m[2]) / z - 0.5)), sy = Math.min(h - 1.001, Math.max(0, (m[3] * u + m[4] * v + m[5]) / z - 0.5));
    const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, i = (y0 * w + x0) * 4, o = (y * width + x) * 4;
    for (let n = 0; n < 3; n += 1) {
      out[o + n] = (data[i + n] * (1 - fx) + data[i + 4 + n] * fx) * (1 - fy) + (data[i + w * 4 + n] * (1 - fx) + data[i + w * 4 + 4 + n] * fx) * fy;
    }
    out[o + 3] = 255;
  }
  return { data: out, width, height };
}

// Nitidezza: varianza del laplaciano. Valori bassi indicano una foto mossa o sfocata.
export function sharpness({ data, width: w, height: h }) {
  const gray = i => data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  let sum = 0, square = 0, n = 0;
  for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) {
    const i = y * w + x, v = 4 * gray(i) - gray(i - 1) - gray(i + 1) - gray(i - w) - gray(i + w);
    sum += v; square += v * v; n += 1;
  }
  return n ? square / n - (sum / n) ** 2 : 0;
}
