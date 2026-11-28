// 差し込み画像（頭・胴・腕・脚・マント）の読み込み・保存・色づけ。
// 画像はこの端末の中（IndexedDB）にだけ保存する。どこにも送らない。
export const PARTS = [
  { key: 'head', label: 'あたま', hint: '顔の正面。頭の上が上になるように' },
  { key: 'body', label: 'どう（ふく）', hint: '肩が上・おなかが下' },
  { key: 'arm', label: 'うで', hint: 'たて長。上が肩・下が手' },
  { key: 'leg', label: 'あし', hint: 'たて長。上が腰・下が足' },
  { key: 'cape', label: 'マント', hint: '上が肩。布の模様が全体に広がる' },
];
const DB = 'pan-hero', STORE = 'parts';
function db() {
  return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function tx(mode, fn) { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(STORE, mode), s = t.objectStore(STORE), out = fn(s); t.oncomplete = () => res(out.result ?? out); t.onerror = () => rej(t.error); }); }
export async function saveBlob(id, blob) { try { await tx('readwrite', s => s.put(blob, id)); } catch (e) { console.warn('保存できませんでした', e); } }
export async function removeBlob(id) { try { await tx('readwrite', s => s.delete(id)); } catch (e) {} }
export async function loadAll() {
  const out = {};
  try {
    const d = await db();
    await new Promise((res, rej) => { const t = d.transaction(STORE, 'readonly'), s = t.objectStore(STORE), c = s.openCursor(); c.onsuccess = () => { const cur = c.result; if (!cur) return res(); out[cur.key] = cur.value; cur.continue(); }; c.onerror = () => rej(c.error); });
  } catch (e) { console.warn('保存した画像を読めませんでした', e); }
  return out;
}

// 画像ファイル → 大きさをそろえたキャンバス。whiteBg=true なら、ふちから続く白っぽい背景をすけさせる
export async function fileToCanvas(blob, whiteBg) {
  const bmp = await createImageBitmap(blob);
  const s = Math.min(1, 768 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(bmp.width * s)); cv.height = Math.max(1, Math.round(bmp.height * s));
  const ctx = cv.getContext('2d'); ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
  if (whiteBg) removeWhite(ctx, cv.width, cv.height);
  return trim(cv);
}
export async function blobToCanvas(blob) { const bmp = await createImageBitmap(blob); const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; cv.getContext('2d').drawImage(bmp, 0, 0); return cv; }
export function canvasToBlob(cv) { return new Promise(res => cv.toBlob(res, 'image/png')); }

// ふちから塗りつぶすように、白に近い色だけ透明にする（服の中の白は残る）
export function removeWhite(ctx, w, h, th = 235) {
  const im = ctx.getImageData(0, 0, w, h), d = im.data, seen = new Uint8Array(w * h), st = [];
  const white = i => d[i * 4 + 3] > 0 && d[i * 4] >= th && d[i * 4 + 1] >= th && d[i * 4 + 2] >= th;
  for (let x = 0; x < w; x++) st.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) st.push(y * w, y * w + w - 1);
  while (st.length) {
    const i = st.pop(); if (seen[i]) continue; seen[i] = 1;
    if (!white(i) && d[i * 4 + 3] !== 0) continue;
    d[i * 4 + 3] = 0; const x = i % w, y = (i / w) | 0;
    if (x > 0) st.push(i - 1); if (x < w - 1) st.push(i + 1); if (y > 0) st.push(i - w); if (y < h - 1) st.push(i + w);
  }
  ctx.putImageData(im, 0, 0);
}
// まわりの透明な余白を切り落とす（体に合わせやすくする）
function trim(cv) {
  const ctx = cv.getContext('2d'), { width: w, height: h } = cv, d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return cv;
  const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height); return out;
}

// 画像の色を指定の色に変える（明るさ・模様は残す）。同じ色の結果は使い回す
const tintCache = new WeakMap();
export function tinted(cv, color) {
  if (!color) return cv;
  let m = tintCache.get(cv); if (!m) tintCache.set(cv, m = new Map());
  if (m.has(color)) return m.get(color);
  const out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height;
  const c = out.getContext('2d'); c.drawImage(cv, 0, 0);
  c.globalCompositeOperation = 'color'; c.fillStyle = color; c.fillRect(0, 0, out.width, out.height);
  c.globalCompositeOperation = 'destination-in'; c.drawImage(cv, 0, 0);
  m.set(color, out); return out;
}
