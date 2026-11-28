// へんしん！パンのヒーロー：カメラに映った人（最大4人）に、ポーズに合わせてヒーローの衣装を重ねる。
// 映像・画像は端末の中だけで処理する。外部とは通信しない。
import { CHARACTERS, drawHead, shade } from './characters.mjs';
import { Cape } from './cape.mjs';
import { buildRig, Tracker } from './rig.mjs';
import { PARTS, loadAll, saveBlob, removeBlob, fileToCanvas, blobToCanvas, canvasToBlob, tinted } from './parts.mjs';

const $ = id => document.getElementById(id);
const TV = new URL('../vendor/tasks-vision', import.meta.url).href;
const MODEL = new URL('../vendor/models/pose_landmarker_lite.task', import.meta.url).href;
const MAX_PEOPLE = 4, OL = '#2a2233';

// ---------- 保存しておく設定（この端末のブラウザだけ） ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('pan.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('pan.' + k, JSON.stringify(v)); } catch (e) {} },
};
const S = {
  colors: store.get('colors', {}),          // キャラid → {suit, cape, accent}
  tint: store.get('tint', {}),              // キャラid → 画像にも色をつけるか
  assign: store.get('assign', [0, 1, 2, 3]),// 何人目 → キャラ番号
  slot: 0, face: store.get('face', 'full'), facing: 'user', debug: /debug/.test(location.search),
  parts: {},                                // キャラid → {head: canvas, ...}
};
const colorsOf = ch => ({ ...ch.colors, ...(S.colors[ch.id] || {}) });

// ---------- 読み取り ----------
let vision, detector, stream, lastVT = -1, tracker = new Tracker(), capes = new Map(), lastT = performance.now(), people = [];
const video = $('video'), cv = $('cv'), ctx = cv.getContext('2d');

async function start() {
  $('err').hidden = true; $('go').disabled = true; $('go').textContent = 'じゅんびちゅう…';
  const reset = () => { $('go').disabled = false; $('go').textContent = 'はじめる'; };
  if (!window.isSecureContext) { reset(); return fail('カメラは https のページでしか使えません。'); }
  try {
    vision = await import(TV + '/vision_bundle.mjs');
    const fs = await vision.FilesetResolver.forVisionTasks(TV + '/wasm');
    detector = await vision.PoseLandmarker.createFromOptions(fs, {
      baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: MAX_PEOPLE,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
  } catch (e) { reset(); return fail('読み取りのプログラムを読み込めませんでした。（' + String(e).slice(0, 80) + '）'); }
  try { await openCamera(S.facing); } catch (e) { reset(); return fail('カメラを使えませんでした。ブラウザの設定でカメラを「許可」にしてから、もう一度押してください。'); }
  $('start').hidden = true; $('ui').hidden = false;
  requestAnimationFrame(frame);
}
function fail(msg) { $('err').textContent = msg; $('err').hidden = false; }
async function openCamera(facing) {
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  video.srcObject = stream; await video.play();
  const set = stream.getVideoTracks()[0]?.getSettings?.() || {};
  S.facing = set.facingMode || facing;
  cv.classList.toggle('mirror', S.facing !== 'environment');
  tracker.clear(); capes.clear();
}

function frame(now) {
  requestAnimationFrame(frame);
  if (video.readyState < 2) return;
  const W = video.videoWidth, H = video.videoHeight;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const dt = Math.min((now - lastT) / 1000, 0.1); lastT = now;
  if (video.currentTime !== lastVT && detector) {
    lastVT = video.currentTime;
    try { const res = detector.detectForVideo(video, now); tracker.update(res.landmarks || [], now); }
    catch (e) { console.warn(e); }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(video, 0, 0, W, H);
  const mirror = cv.classList.contains('mirror');
  people = tracker.tracks.filter(t => now - t.seen < 250).map(t => ({ t, R: buildRig(t.lm, W, H) })).filter(p => p.R);
  // 画面で見て左から順に 1人目・2人目…
  people.sort((a, b) => (mirror ? W - a.R.neck.x : a.R.neck.x) - (mirror ? W - b.R.neck.x : b.R.neck.x));
  people.forEach((p, i) => {
    const ch = CHARACTERS[S.assign[i] ?? i % CHARACTERS.length] || CHARACTERS[0];
    let cape = capes.get(p.t.id); if (!cape) capes.set(p.t.id, cape = new Cape());
    drawPerson(p.R, ch, cape, dt, i, mirror);
  });
  for (const id of [...capes.keys()]) if (!tracker.tracks.some(t => t.id === id)) capes.delete(id);
  if (S.debug) drawDebug(people, W);
}

// ---------- 描く ----------
const add = (a, v, k) => ({ x: a.x + v.x * k, y: a.y + v.y * k });
const lerp = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
function limbPath(pts) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); }
function thick(pts, w, col, ol) { limbPath(pts); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = w + ol * 2; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke(); }
function blob(p, r, col, ol) { ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = ol; ctx.strokeStyle = OL; ctx.stroke(); }
// 画像の四角を、点 O を左上とする平行四辺形（横 U・縦 V）に貼る
function paste(img, O, U, V, sx = 0, sy = 0, sw = img.width, sh = img.height) {
  ctx.save(); ctx.transform(U.x / sw, U.y / sw, V.x / sh, V.y / sh, O.x, O.y); ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh); ctx.restore();
}
function partImg(ch, key, color) {
  const img = S.parts[ch.id]?.[key]; if (!img) return null;
  return S.tint[ch.id] && color ? tinted(img, color) : img;
}

function drawPerson(R, ch, cape, dt, i, mirror) {
  const c = colorsOf(ch), s = R.S, ol = Math.max(1.5, s * 0.035);
  const { across: X, down: D } = R;
  // マント（体の後ろ）
  const a = add(add(R.rSh, X, s * 0.06), D, -s * 0.06), b = add(add(R.lSh, X, -s * 0.06), D, -s * 0.06);
  cape.step(dt, a, b, s);
  drawCape(cape, a, b, c, partImg(ch, 'cape', c.cape), ol);
  // 脚
  const legW = s * 0.36, legImg = partImg(ch, 'leg', c.suit);
  for (const [hip, kn, an] of [[R.rHip, R.rKn, R.rAn], [R.lHip, R.lKn, R.lAn]]) {
    if (!kn) continue;
    const pts = [hip, kn, an].filter(Boolean);
    if (legImg) limbImage(legImg, pts, legW * 1.25, hip === R.lHip);
    else { thick(pts, legW, shade(c.suit, -0.25), ol); if (an) { ctx.beginPath(); ctx.ellipse(an.x, an.y + s * 0.05, s * 0.2, s * 0.14, 0, 0, Math.PI * 2); ctx.fillStyle = c.accent; ctx.fill(); ctx.lineWidth = ol; ctx.strokeStyle = OL; ctx.stroke(); } }
  }
  // 胴
  const TL = add(add(R.rSh, X, -s * 0.12), D, -s * 0.04), TR = add(add(R.lSh, X, s * 0.12), D, -s * 0.04);
  const BR = add(add(R.lHip, X, s * 0.06), D, s * 0.12), BL = add(add(R.rHip, X, -s * 0.06), D, s * 0.12);
  const bodyImg = partImg(ch, 'body', c.suit);
  if (bodyImg) paste(bodyImg, TL, { x: TR.x - TL.x, y: TR.y - TL.y }, { x: (BL.x + BR.x) / 2 - (TL.x + TR.x) / 2, y: (BL.y + BR.y) / 2 - (TL.y + TR.y) / 2 });
  else {
    ctx.beginPath(); ctx.moveTo(TL.x, TL.y); ctx.lineTo(TR.x, TR.y); ctx.lineTo(BR.x, BR.y); ctx.lineTo(BL.x, BL.y); ctx.closePath();
    ctx.lineJoin = 'round'; ctx.lineWidth = s * 0.12 + ol * 2; ctx.strokeStyle = OL; ctx.stroke();
    ctx.lineWidth = s * 0.12; ctx.strokeStyle = c.suit; ctx.stroke(); ctx.fillStyle = c.suit; ctx.fill();
    const P = (u, v) => lerp(lerp(TL, TR, u), lerp(BL, BR, u), v);
    ctx.save(); ctx.beginPath(); ctx.moveTo(TL.x, TL.y); ctx.lineTo(TR.x, TR.y); ctx.lineTo(BR.x, BR.y); ctx.lineTo(BL.x, BL.y); ctx.closePath(); ctx.clip();
    ch.pattern(ctx, P, c, s); ctx.restore();
    // ベルト
    thick([P(0.02, 0.86), P(0.98, 0.86)], s * 0.14, c.accent, ol);
    const bk = P(0.5, 0.86); ctx.beginPath(); ctx.rect(bk.x - s * 0.1, bk.y - s * 0.09, s * 0.2, s * 0.18); ctx.fillStyle = '#ffd34d'; ctx.fill(); ctx.lineWidth = ol; ctx.strokeStyle = OL; ctx.stroke();
    // 胸のマーク
    const em = P(0.5, 0.33), ang = Math.atan2(X.y, X.x);
    ctx.save(); ctx.translate(em.x, em.y); ctx.rotate(ang); ctx.scale(s * 0.2, s * 0.2); if (mirror) ctx.scale(-1, 1); ch.emblem(ctx, c); ctx.restore();
  }
  // マントの留め具
  blob(a, s * 0.08, '#ffd34d', ol); blob(b, s * 0.08, '#ffd34d', ol);
  // 腕
  const armW = s * 0.3, armImg = partImg(ch, 'arm', c.suit);
  for (const [sh, el, wr] of [[R.rSh, R.rEl, R.rWr], [R.lSh, R.lEl, R.lWr]]) {
    if (!el) continue;
    const pts = [sh, el, wr].filter(Boolean);
    if (armImg) limbImage(armImg, pts, armW * 1.3, sh === R.lSh);
    else { thick(pts, armW, c.suit, ol); if (wr) blob(wr, s * 0.17, c.accent, ol); }
  }
  // 頭
  const h = R.head, headImg = S.parts[ch.id]?.head;
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.a);
  if (headImg) {
    if (S.face === 'full') { const w = h.r * 2.6, hh = w * headImg.height / headImg.width; ctx.drawImage(headImg, -w / 2, -hh * 0.55, w, hh); }
  } else { const k = h.r * 1.18; ctx.scale(k, k); if (mirror) ctx.scale(-1, 1); drawHead(ctx, ch, c, S.face); }
  ctx.restore();
  // 番号（何人目か）
  const up = { x: Math.sin(h.a), y: -Math.cos(h.a) }, nb = add(h, up, h.r * (S.face === 'full' ? 2.2 : 1.6));
  ctx.save(); ctx.translate(nb.x, nb.y); if (mirror) ctx.scale(-1, 1);
  const br = Math.max(10, s * 0.13); ctx.beginPath(); ctx.arc(0, 0, br, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = OL; ctx.stroke();
  ctx.fillStyle = OL; ctx.font = `900 ${br * 1.3}px "Zen Maru Gothic", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), 0, br * 0.06);
  ctx.restore();
}
// 縦長の画像を、関節2つ分（上半分・下半分）に分けて貼る
function limbImage(img, pts, w, flip) {
  const segs = pts.length - 1; if (segs < 1) return;
  for (let k = 0; k < segs; k++) {
    const A = pts[k], B = pts[k + 1], len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
    const dir = { x: (B.x - A.x) / len, y: (B.y - A.y) / len }, nrm = { x: -dir.y * (flip ? -1 : 1), y: dir.x * (flip ? -1 : 1) };
    const sy = k * img.height / 2, sh = segs === 1 ? img.height / 2 : img.height / 2;
    const ext = w * 0.12, O = add(add(A, nrm, -w / 2), dir, -ext);
    paste(img, O, { x: nrm.x * w, y: nrm.y * w }, { x: dir.x * (len + ext * 2), y: dir.y * (len + ext * 2) }, 0, sy, img.width, sh);
  }
}
function drawCape(cape, a, b, c, img, ol) {
  const { cols, rows, p } = cape, I = (cc, r) => p[r * cols + cc];
  // 外形
  ctx.beginPath();
  for (let r = 0; r < rows; r++) { const q = I(0, r); r ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }
  for (let cc = 1; cc < cols; cc++) { const q0 = I(cc - 1, rows - 1), q = I(cc, rows - 1); ctx.quadraticCurveTo(q0.x, q0.y + (cc % 2 ? 4 : 0), (q0.x + q.x) / 2, (q0.y + q.y) / 2); ctx.lineTo(q.x, q.y); }
  for (let r = rows - 1; r >= 0; r--) { const q = I(cols - 1, r); ctx.lineTo(q.x, q.y); }
  ctx.closePath();
  ctx.lineJoin = 'round'; ctx.lineWidth = ol * 2; ctx.strokeStyle = OL; ctx.stroke();
  if (!img) { ctx.fillStyle = c.cape; ctx.fill(); }
  // 布の小さな四角ごとに：画像を貼る／ひだの影をつける
  for (let r = 0; r < rows - 1; r++) for (let cc = 0; cc < cols - 1; cc++) {
    const q00 = I(cc, r), q10 = I(cc + 1, r), q01 = I(cc, r + 1), q11 = I(cc + 1, r + 1);
    if (img) {
      const u0 = cc / (cols - 1) * img.width, u1 = (cc + 1) / (cols - 1) * img.width, v0 = r / (rows - 1) * img.height, v1 = (r + 1) / (rows - 1) * img.height;
      tri(img, [q00, q10, q11], [[u0, v0], [u1, v0], [u1, v1]]); tri(img, [q00, q11, q01], [[u0, v0], [u1, v1], [u0, v1]]);
    }
    const sq = cape.squeeze(cc, r + 1 > rows - 1 ? r : r + 1, a, b), dark = Math.max(0, Math.min(0.35, (1 - sq) * 0.9 + (cc % 2) * 0.04));
    if (dark > 0.02) { ctx.beginPath(); ctx.moveTo(q00.x, q00.y); ctx.lineTo(q10.x, q10.y); ctx.lineTo(q11.x, q11.y); ctx.lineTo(q01.x, q01.y); ctx.closePath(); ctx.fillStyle = `rgba(0,0,0,${dark.toFixed(3)})`; ctx.fill(); }
  }
}
// 三角形に画像の一部を貼る（3点の対応からアフィン変換を求める）
function tri(img, d, s) {
  const [[u0, v0], [u1, v1], [u2, v2]] = s, [p0, p1, p2] = d;
  const den = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0); if (!den) return;
  const A = ((p1.x - p0.x) * (v2 - v0) - (p2.x - p0.x) * (v1 - v0)) / den, B = ((p1.y - p0.y) * (v2 - v0) - (p2.y - p0.y) * (v1 - v0)) / den;
  const C = ((p2.x - p0.x) * (u1 - u0) - (p1.x - p0.x) * (u2 - u0)) / den, Dd = ((p2.y - p0.y) * (u1 - u0) - (p1.y - p0.y) * (u2 - u0)) / den;
  const E = p0.x - A * u0 - C * v0, F = p0.y - B * u0 - Dd * v0;
  const cx = (p0.x + p1.x + p2.x) / 3, cy = (p0.y + p1.y + p2.y) / 3, g = pt => ({ x: pt.x + (pt.x - cx) * 0.04, y: pt.y + (pt.y - cy) * 0.04 });
  const [g0, g1, g2] = [g(p0), g(p1), g(p2)];
  ctx.save(); ctx.beginPath(); ctx.moveTo(g0.x, g0.y); ctx.lineTo(g1.x, g1.y); ctx.lineTo(g2.x, g2.y); ctx.closePath(); ctx.clip();
  ctx.transform(A, B, C, Dd, E, F); ctx.drawImage(img, 0, 0); ctx.restore();
}
function drawDebug(list, W) {
  ctx.save(); ctx.fillStyle = '#0f0';
  for (const { R } of list) for (const k of ['rSh', 'lSh', 'rEl', 'lEl', 'rWr', 'lWr', 'rHip', 'lHip', 'rKn', 'lKn', 'rAn', 'lAn', 'head']) { const q = R[k]; if (q) { ctx.beginPath(); ctx.arc(q.x, q.y, 4, 0, 7); ctx.fill(); } }
  ctx.restore(); $('dbg-info').textContent = `${list.length}人 ${W}x${cv.height} ${S.facing}`;
}

// ---------- 画面の操作 ----------
function renderCards() {
  const box = $('cards'); box.innerHTML = '';
  CHARACTERS.forEach((ch, k) => {
    const b = document.createElement('button'); b.className = 'card'; b.dataset.char = k; b.setAttribute('aria-pressed', S.assign[S.slot] === k);
    const icon = document.createElement('canvas'); icon.width = icon.height = 96; drawIcon(icon, ch);
    const name = document.createElement('span'); name.textContent = ch.name;
    b.append(icon, name); b.onclick = () => { S.assign[S.slot] = k; store.set('assign', S.assign); renderCards(); };
    box.append(b);
  });
  document.querySelectorAll('#slots button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.slot === S.slot));
}
function drawIcon(icon, ch) {
  const g = icon.getContext('2d'), img = S.parts[ch.id]?.head; g.clearRect(0, 0, 96, 96);
  if (img) { const s = Math.min(88 / img.width, 88 / img.height); g.drawImage(img, 48 - img.width * s / 2, 48 - img.height * s / 2, img.width * s, img.height * s); return; }
  g.save(); g.translate(48, 58); g.scale(24, 24); drawHead(g, ch, colorsOf(ch), 'full'); g.restore();
}
function openSheet() {
  const ch = CHARACTERS[S.assign[S.slot]] || CHARACTERS[0], c = colorsOf(ch);
  $('sheetTitle').textContent = `${S.slot + 1}にんめ：${ch.name}`;
  for (const k of ['suit', 'cape', 'accent']) { $('col-' + k).value = c[k]; $('col-' + k).oninput = e => { S.colors[ch.id] = { ...(S.colors[ch.id] || {}), [k]: e.target.value }; store.set('colors', S.colors); renderCards(); }; }
  document.querySelectorAll('.swatches').forEach(box => {
    box.innerHTML = '';
    for (const col of ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#3949ab', '#8e24aa', '#f06292', '#6d4c41', '#fafafa', '#212121']) {
      const s = document.createElement('button'); s.className = 'sw'; s.style.background = col; s.title = col; s.setAttribute('aria-label', col);
      s.onclick = () => { const inp = $('col-' + box.dataset.for); inp.value = col; inp.dispatchEvent(new Event('input')); }; box.append(s);
    }
  });
  $('tint').checked = !!S.tint[ch.id];
  $('tint').onchange = e => { S.tint[ch.id] = e.target.checked; store.set('tint', S.tint); };
  $('resetColors').onclick = () => { delete S.colors[ch.id]; store.set('colors', S.colors); openSheet(); renderCards(); };
  const list = $('partList'); list.innerHTML = '';
  for (const p of PARTS) {
    const row = document.createElement('div'); row.className = 'part';
    const has = !!S.parts[ch.id]?.[p.key];
    const prev = document.createElement('canvas'); prev.width = prev.height = 56; prev.className = 'prev';
    if (has) { const im = S.parts[ch.id][p.key], g = prev.getContext('2d'), s = Math.min(52 / im.width, 52 / im.height); g.drawImage(im, 28 - im.width * s / 2, 28 - im.height * s / 2, im.width * s, im.height * s); }
    const txt = document.createElement('div'); txt.innerHTML = `<b>${p.label}</b><small>${p.hint}</small>`;
    const pick = document.createElement('label'); pick.className = 'btn small'; pick.textContent = has ? 'かえる' : 'がぞうを えらぶ';
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.hidden = true; pick.append(inp);
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        const canvas = await fileToCanvas(f, $('whiteBg').checked);
        (S.parts[ch.id] ||= {})[p.key] = canvas; await saveBlob(`${ch.id}:${p.key}`, await canvasToBlob(canvas));
      } catch (e) { alertMsg('この画像は読み込めませんでした'); }
      refreshSheet(); renderCards();
    };
    row.append(prev, txt, pick);
    if (has) { const del = document.createElement('button'); del.className = 'btn small ghost'; del.textContent = 'けす'; del.onclick = async () => { delete S.parts[ch.id][p.key]; await removeBlob(`${ch.id}:${p.key}`); refreshSheet(); renderCards(); }; row.append(del); }
    list.append(row);
  }
  $('sheet').hidden = false;
}
function refreshSheet() { if (!$('sheet').hidden) openSheet(); }
function alertMsg(t) { $('toast').textContent = t; $('toast').hidden = false; setTimeout(() => { $('toast').hidden = true; }, 2500); }
function setFace(m) { S.face = m; store.set('face', m); $('face').textContent = m === 'full' ? '🦸 かお：ヒーロー' : '🙂 かお：じぶん'; }

async function init() {
  const saved = await loadAll();
  for (const [id, blob] of Object.entries(saved)) { const [cid, key] = id.split(':'); try { (S.parts[cid] ||= {})[key] = await blobToCanvas(blob); } catch (e) {} }
  setFace(S.face); renderCards();
  $('go').onclick = start;
  $('flip').onclick = async () => { try { await openCamera(S.facing === 'environment' ? 'user' : 'environment'); } catch (e) { alertMsg('カメラを切りかえられませんでした'); } };
  $('face').onclick = () => setFace(S.face === 'full' ? 'hat' : 'full');
  $('edit').onclick = openSheet;
  $('closeSheet').onclick = () => { $('sheet').hidden = true; };
  document.querySelectorAll('#slots button').forEach(b => b.onclick = () => { S.slot = +b.dataset.slot; renderCards(); });
  if (S.debug) $('dbg-info').hidden = false;
  // 通しテスト用
  window.__pan = { people: () => people.map(p => ({ id: p.t.id, x: Math.round(p.R.neck.x), S: Math.round(p.R.S), legs: !!p.R.lKn, cape: capes.get(p.t.id)?.p.slice(-1)[0] })), state: S, setFace, chars: CHARACTERS.map(c => c.id) };
}
init();
