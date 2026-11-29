// へんしん！パンのヒーロー：カメラに映った人（最大4人）に、ポーズに合わせてヒーローの衣装を重ねる。
// 映像・画像は端末の中だけで処理する。外部とは通信しない。
import { CHARACTERS, drawHead, shade } from './characters.mjs';
import { Cape } from './cape.mjs';
import { buildRig, Tracker } from './rig.mjs';
import { loadAll, saveBlob, removeBlob, fileToCanvas, blobToCanvas, canvasToBlob } from './parts.mjs';
import { cutSkin, drawSkin, HAND } from './skin.mjs';
import { editBones } from './editor.mjs';
import { makeZip, readZip } from './zip.mjs';

const $ = id => document.getElementById(id);
const TV = new URL('../vendor/tasks-vision', import.meta.url).href;
const MODEL = new URL('../vendor/models/pose_landmarker_lite.task', import.meta.url).href;
const MAX_PEOPLE = 6, OL = '#2a2233';

// ---------- 保存しておく設定（この端末のブラウザだけ） ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('pan.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('pan.' + k, JSON.stringify(v)); } catch (e) {} },
};
const S = {
  colors: store.get('colors', {}),          // キャラid → {suit, cape, accent}
  names: store.get('names', {}),            // キャラid → 自分でつけた名前
  assign: store.get('assign', [0, 1, 2, 3, 4, 5]),// 何人目 → キャラ番号
  slot: 0, face: store.get('face', 'full'), facing: 'user', debug: /debug/.test(location.search),
  mode: store.get('mode', 'normal'),       // normal / bunshin（ぶんしんの術）
  capeOff: store.get('capeOff', {}),        // キャラid → マントなし
  clones: store.get('clones', 3),           // ぶんしんで何人にふえるか（自分を入れて 3〜5）
  faceScale: store.get('faceScale', 1.3),   // 顔の大きさ
  skins: {},                                // キャラid → {img, bones, cut}（T字ポーズ画像から作ったパーツ）
};
const nameOf = ch => S.names[ch.id] || ch.name;
const colorsOf = ch => ({ ...ch.colors, ...(S.colors[ch.id] || {}) });

// ---------- 読み取り ----------
let vision, detector, stream, lastVT = -1, tracker = new Tracker(6), capes = new Map(), lastT = performance.now(), people = [];
const video = $('video'), cv = $('cv'), mctx = cv.getContext('2d');
// 衣装は別の透明なキャンバス（ov）に描いてから重ねる（ざんぞう用に、衣装だけを記録するため）
const ov = document.createElement('canvas'), octx = ov.getContext('2d');
let ctx = mctx;
// 人を見分けるための服の色：映像を小さく縮めて、胴（肩と腰の間）の平均色をとる
const tiny = document.createElement('canvas'), tctx = tiny.getContext('2d', { willReadFrequently: true });
function torsoColors(lms) {
  if (!lms.length || !video.videoWidth) return [];
  tiny.width = 64; tiny.height = Math.round(64 * video.videoHeight / video.videoWidth);
  tctx.drawImage(video, 0, 0, tiny.width, tiny.height); const d = tctx.getImageData(0, 0, tiny.width, tiny.height).data;
  return lms.map(lm => {
    const xs = [lm[11].x, lm[12].x, lm[23].x, lm[24].x], ys = [lm[11].y, lm[12].y, lm[23].y, lm[24].y];
    const x0 = Math.max(0, Math.floor(Math.min(...xs) * tiny.width)), x1 = Math.min(tiny.width - 1, Math.ceil(Math.max(...xs) * tiny.width));
    const y0 = Math.max(0, Math.floor(Math.min(...ys) * tiny.height)), y1 = Math.min(tiny.height - 1, Math.ceil(Math.max(...ys) * tiny.height));
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = (y * tiny.width + x) * 4; r += d[k]; g += d[k + 1]; b += d[k + 2]; n++; }
    return n ? [r / n, g / n, b / n] : null;
  });
}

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
    try { const res = detector.detectForVideo(video, now), lms = res.landmarks || []; tracker.update(lms, now, torsoColors(lms)); }
    catch (e) { console.warn(e); }
  }
  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.drawImage(video, 0, 0, W, H);
  if (ov.width !== W || ov.height !== H) { ov.width = W; ov.height = H; }
  ctx = octx; octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, W, H);
  const mirror = cv.classList.contains('mirror');
  // 人の番号（slot）は追いかけで決まる。はじめて映った順。画面の左右の順ではない
  people = tracker.visible(now).map(t => ({ t, R: buildRig(t.lm, W, H) })).filter(p => p.R).sort((a, b) => a.t.slot - b.t.slot);
  people.forEach(p => {
    const i = p.t.slot, ch = CHARACTERS[S.assign[i] ?? i % CHARACTERS.length] || CHARACTERS[0];
    const hist = p.t.hist ||= []; hist.push({ t: now, R: p.R }); while (hist.length && now - hist[0].t > 2500) hist.shift();
    // ぶんしんの術：少し前の自分のポーズを、となりにずらして描く（うしろから順に）
    if (S.mode === 'bunshin') {
      for (let k = S.clones - 1; k >= 1; k--) {
        const past = pastRig(hist, now - k * 280); if (!past) continue;
        const side = k % 2 ? 1 : -1, step = Math.ceil(k / 2), R2 = shiftRig(past, side * step * p.R.S * 1.7);
        const key = p.t.id + ':' + k; let c2 = capes.get(key); if (!c2) capes.set(key, c2 = new Cape());
        drawPerson(R2, ch, c2, dt, i, mirror, { badge: false, face: 'full' });
      }
    }
    let cape = capes.get(p.t.id); if (!cape) capes.set(p.t.id, cape = new Cape());
    drawPerson(p.R, ch, cape, dt, i, mirror);
  });
  for (const id of [...capes.keys()]) if (!tracker.tracks.some(t => t.id === +String(id).split(':')[0])) capes.delete(id);
  ctx = mctx;
  mctx.drawImage(ov, 0, 0);
  if (S.debug) drawDebug(people, W);
}

// 少し前（t）のポーズを、記録からさがす
function pastRig(hist, t) { if (!hist.length || hist[0].t > t + 60) return null; let best = hist[0]; for (const h of hist) { if (h.t <= t) best = h; else break; } return best.R; }
// 骨組みを横に dx ずらす（向きのベクトル across/down はそのまま）
function shiftRig(R, dx) {
  const out = {};
  for (const [k, v] of Object.entries(R)) out[k] = v && typeof v === 'object' && 'x' in v && k !== 'across' && k !== 'down' ? { ...v, x: v.x + dx } : v;
  return out;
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

function drawPerson(R, ch, cape, dt, i, mirror, opts = {}) {
  const face = opts.face || S.face;
  const c = colorsOf(ch), s = R.S, ol = Math.max(1.5, s * 0.035), skin = S.skins[ch.id]?.cut;
  const { across: X, down: D } = R;
  // マント（体の後ろ・単色）
  const a = add(add(R.rSh, X, s * 0.06), D, -s * 0.06), b = add(add(R.lSh, X, -s * 0.06), D, -s * 0.06);
  const capeOn = !S.capeOff[ch.id];
  if (capeOn) { cape.step(dt, a, b, s); drawCape(cape, a, b, c, ol); }
  const h = R.head;
  if (skin) {
    drawSkin(skin, R, paste, cv => cv, { face, faceScale: S.faceScale });
  } else {
    // 脚
    const legW = s * 0.36;
    for (const [hip, kn, an] of [[R.rHip, R.rKn, R.rAn], [R.lHip, R.lKn, R.lAn]]) {
      if (!kn) continue;
      thick([hip, kn, an].filter(Boolean), legW, shade(c.suit, -0.25), ol);
      if (an) { ctx.beginPath(); ctx.ellipse(an.x, an.y + s * 0.05, s * 0.2, s * 0.14, 0, 0, Math.PI * 2); ctx.fillStyle = c.accent; ctx.fill(); ctx.lineWidth = ol; ctx.strokeStyle = OL; ctx.stroke(); }
    }
    // 胴
    const TL = add(add(R.rSh, X, -s * 0.12), D, -s * 0.04), TR = add(add(R.lSh, X, s * 0.12), D, -s * 0.04);
    const BR = add(add(R.lHip, X, s * 0.06), D, s * 0.12), BL = add(add(R.rHip, X, -s * 0.06), D, s * 0.12);
    ctx.beginPath(); ctx.moveTo(TL.x, TL.y); ctx.lineTo(TR.x, TR.y); ctx.lineTo(BR.x, BR.y); ctx.lineTo(BL.x, BL.y); ctx.closePath();
    ctx.lineJoin = 'round'; ctx.lineWidth = s * 0.12 + ol * 2; ctx.strokeStyle = OL; ctx.stroke();
    ctx.lineWidth = s * 0.12; ctx.strokeStyle = c.suit; ctx.stroke(); ctx.fillStyle = c.suit; ctx.fill();
    const P = (u, v) => lerp(lerp(TL, TR, u), lerp(BL, BR, u), v);
    ctx.save(); ctx.beginPath(); ctx.moveTo(TL.x, TL.y); ctx.lineTo(TR.x, TR.y); ctx.lineTo(BR.x, BR.y); ctx.lineTo(BL.x, BL.y); ctx.closePath(); ctx.clip();
    ch.pattern(ctx, P, c, s); ctx.restore();
    thick([P(0.02, 0.86), P(0.98, 0.86)], s * 0.14, c.accent, ol);   // ベルト
    const bk = P(0.5, 0.86); ctx.beginPath(); ctx.rect(bk.x - s * 0.1, bk.y - s * 0.09, s * 0.2, s * 0.18); ctx.fillStyle = '#ffd34d'; ctx.fill(); ctx.lineWidth = ol; ctx.strokeStyle = OL; ctx.stroke();
    const em = P(0.5, 0.33), ang = Math.atan2(X.y, X.x);   // 胸のマーク
    ctx.save(); ctx.translate(em.x, em.y); ctx.rotate(ang); ctx.scale(s * 0.2, s * 0.2); if (mirror) ctx.scale(-1, 1); ch.emblem(ctx, c); ctx.restore();
    // 頭
    ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.a);
    const k = h.r * 1.18 * S.faceScale; ctx.scale(k, k); if (mirror) ctx.scale(-1, 1); drawHead(ctx, ch, c, face);
    ctx.restore();
    // 腕は頭より前に描く（手が顔の前に来られるように）
    // 腕：手首の先までのばして、手袋で手のひらをおおう
    const armW = s * 0.3;
    for (const [sh, el, wr] of [[R.rSh, R.rEl, R.rWr], [R.lSh, R.lEl, R.lWr]]) {
      if (!el) continue;
      const hand = wr ? add(wr, { x: wr.x - el.x, y: wr.y - el.y }, HAND * 0.75) : null;
      thick([sh, el, hand].filter(Boolean), armW, c.suit, ol);
      if (hand) { ctx.beginPath(); ctx.moveTo(wr.x, wr.y); ctx.lineTo(hand.x, hand.y); ctx.lineCap = 'round'; ctx.lineWidth = s * 0.36 + ol * 2; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = s * 0.36; ctx.strokeStyle = c.accent; ctx.stroke(); }
    }
  }
  if (capeOn) { blob(a, s * 0.08, '#ffd34d', ol); blob(b, s * 0.08, '#ffd34d', ol); }   // マントの留め具
  // 番号（何人目か）
  if (opts.badge === false) return;
  const up = { x: Math.sin(h.a), y: -Math.cos(h.a) }, nb = add(h, up, h.r * (face === 'full' ? 2.2 * S.faceScale : 1.6));
  ctx.save(); ctx.translate(nb.x, nb.y); if (mirror) ctx.scale(-1, 1);
  const br = Math.max(10, s * 0.13); ctx.beginPath(); ctx.arc(0, 0, br, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = OL; ctx.stroke();
  ctx.fillStyle = OL; ctx.font = `900 ${br * 1.3}px "Zen Maru Gothic", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), 0, br * 0.06);
  ctx.restore();
}
function drawCape(cape, a, b, c, ol) {
  const { cols, rows, p } = cape, I = (cc, r) => p[r * cols + cc];
  // 外形
  ctx.beginPath();
  for (let r = 0; r < rows; r++) { const q = I(0, r); r ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }
  for (let cc = 1; cc < cols; cc++) { const q0 = I(cc - 1, rows - 1), q = I(cc, rows - 1); ctx.quadraticCurveTo(q0.x, q0.y + (cc % 2 ? 4 : 0), (q0.x + q.x) / 2, (q0.y + q.y) / 2); ctx.lineTo(q.x, q.y); }
  for (let r = rows - 1; r >= 0; r--) { const q = I(cols - 1, r); ctx.lineTo(q.x, q.y); }
  ctx.closePath();
  ctx.lineJoin = 'round'; ctx.lineWidth = ol * 2; ctx.strokeStyle = OL; ctx.stroke();
  ctx.fillStyle = c.cape; ctx.fill();
  // 布の小さな四角ごとに：ひだの影をつける
  for (let r = 0; r < rows - 1; r++) for (let cc = 0; cc < cols - 1; cc++) {
    const q00 = I(cc, r), q10 = I(cc + 1, r), q01 = I(cc, r + 1), q11 = I(cc + 1, r + 1);
    const sq = cape.squeeze(cc, r + 1 > rows - 1 ? r : r + 1, a, b), dark = Math.max(0, Math.min(0.35, (1 - sq) * 0.9 + (cc % 2) * 0.04));
    if (dark > 0.02) { ctx.beginPath(); ctx.moveTo(q00.x, q00.y); ctx.lineTo(q10.x, q10.y); ctx.lineTo(q11.x, q11.y); ctx.lineTo(q01.x, q01.y); ctx.closePath(); ctx.fillStyle = `rgba(0,0,0,${dark.toFixed(3)})`; ctx.fill(); }
  }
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
    const name = document.createElement('span'); name.textContent = nameOf(ch);
    b.append(icon, name); b.onclick = () => { S.assign[S.slot] = k; store.set('assign', S.assign); renderCards(); };
    box.append(b);
  });
  document.querySelectorAll('#slots button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.slot === S.slot));
}
function drawIcon(icon, ch) {
  const g = icon.getContext('2d'), img = S.skins[ch.id]?.cut?.head.cv; g.clearRect(0, 0, 96, 96);
  if (img) { const s = Math.min(92 / img.width, 92 / img.height); g.drawImage(img, 48 - img.width * s / 2, 48 - img.height * s / 2, img.width * s, img.height * s); return; }
  g.save(); g.translate(48, 58); g.scale(24, 24); drawHead(g, ch, colorsOf(ch), 'full'); g.restore();
}
function openSheet() {
  const ch = CHARACTERS[S.assign[S.slot]] || CHARACTERS[0], c = colorsOf(ch);
  $('sheetTitle').textContent = `${S.slot + 1}にんめ：${nameOf(ch)}`;
  $('charName').value = nameOf(ch); $('charName').placeholder = ch.name;
  $('charName').oninput = e => { const v = e.target.value.trim(); if (v && v !== ch.name) S.names[ch.id] = v; else delete S.names[ch.id]; store.set('names', S.names); $('sheetTitle').textContent = `${S.slot + 1}にんめ：${nameOf(ch)}`; renderCards(); };
  $('resetName').onclick = () => { delete S.names[ch.id]; store.set('names', S.names); openSheet(); renderCards(); };
  for (const k of ['cape']) { $('col-' + k).value = c[k]; $('col-' + k).oninput = e => { S.colors[ch.id] = { ...(S.colors[ch.id] || {}), [k]: e.target.value }; store.set('colors', S.colors); renderCards(); }; }
  document.querySelectorAll('.swatches').forEach(box => {
    box.innerHTML = '';
    for (const col of ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#3949ab', '#8e24aa', '#f06292', '#6d4c41', '#fafafa', '#212121']) {
      const s = document.createElement('button'); s.className = 'sw'; s.style.background = col; s.title = col; s.setAttribute('aria-label', col);
      s.onclick = () => { const inp = $('col-' + box.dataset.for); inp.value = col; inp.dispatchEvent(new Event('input')); }; box.append(s);
    }
  });
  $('resetColors').onclick = () => { delete S.colors[ch.id]; store.set('colors', S.colors); openSheet(); renderCards(); };
  $('capeOn').checked = !S.capeOff[ch.id];
  $('capeOn').onchange = e => { if (e.target.checked) delete S.capeOff[ch.id]; else S.capeOff[ch.id] = true; store.set('capeOff', S.capeOff); };
  $('clones').value = S.clones; $('clonesVal').textContent = S.clones + 'にん';
  $('clones').oninput = e => { S.clones = +e.target.value; store.set('clones', S.clones); $('clonesVal').textContent = S.clones + 'にん'; };
  $('faceScale').value = S.faceScale; $('faceScaleVal').textContent = S.faceScale.toFixed(1) + 'ばい';
  $('faceScale').oninput = e => { S.faceScale = +e.target.value; store.set('faceScale', S.faceScale); $('faceScaleVal').textContent = S.faceScale.toFixed(1) + 'ばい'; };
  // T字ポーズの画像
  const sk = S.skins[ch.id], prev = $('skinPrev'), g = prev.getContext('2d'); g.clearRect(0, 0, prev.width, prev.height);
  if (sk) { const im = sk.img, k = Math.min(prev.width / im.width, prev.height / im.height); g.drawImage(im, (prev.width - im.width * k) / 2, (prev.height - im.height * k) / 2, im.width * k, im.height * k); }
  $('skinPickLabel').firstChild.textContent = sk ? 'がぞうを かえる' : 'T字ポーズの がぞうを えらぶ';
  $('skinBones').hidden = $('skinDel').hidden = !sk;
  $('skinFile').value = '';
  $('skinFile').onchange = async () => {
    const f = $('skinFile').files[0]; if (!f) return;
    let img; try { img = await fileToCanvas(f, $('whiteBg').checked); } catch (e) { return alertMsg('この画像は読み込めませんでした'); }
    await setupSkin(ch, img, null);
  };
  $('skinBones').onclick = () => setupSkin(ch, sk.img, sk.bones);
  $('skinDel').onclick = async () => { delete S.skins[ch.id]; await removeBlob(`${ch.id}:skin`); refreshSheet(); renderCards(); };
  $('sheet').hidden = false;
}
// 点を合わせる画面を開き、できたらパーツに切り分けて保存する
async function setupSkin(ch, img, bones) {
  $('sheet').hidden = true;
  const res = await editBones(img, bones, () => autoBones(img));
  if (res) {
    S.skins[ch.id] = { img, bones: res, cut: cutSkin(img, res) };
    await saveBlob(`${ch.id}:skin`, { blob: await canvasToBlob(img), bones: res });
    renderCards();
  }
  openSheet();
}
// 画像にも体の読み取りを使って、関節の点を自動で置く（絵によっては見つからない）
let imageDetector = null;
async function autoBones(img) {
  try {
    if (!imageDetector) {
      vision ||= await import(TV + '/vision_bundle.mjs');
      const fs = await vision.FilesetResolver.forVisionTasks(TV + '/wasm');
      imageDetector = await vision.PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', numPoses: 1, minPoseDetectionConfidence: 0.3 });
    }
    const flat = document.createElement('canvas'); flat.width = img.width; flat.height = img.height;
    const g = flat.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, img.width, img.height); g.drawImage(img, 0, 0);
    const r = imageDetector.detect(flat); return r.landmarks?.[0] || null;
  } catch (e) { console.warn(e); return null; }
}
// ---------- キャラセットの書き出し・読み込み（zip。端末の中だけで作る） ----------
async function exportSet() {
  const enc = new TextEncoder(), files = [], chars = {};
  for (const ch of CHARACTERS) {
    const sk = S.skins[ch.id], c = S.colors[ch.id], nm = S.names[ch.id], off = !!S.capeOff[ch.id];
    if (!sk && !c && !nm && !off) continue;
    chars[ch.id] = { colors: c || null, name: nm || null, capeOff: off };
    if (sk) { const name = `images/${ch.id}.png`; files.push({ name, data: new Uint8Array(await (await canvasToBlob(sk.img)).arrayBuffer()) }); Object.assign(chars[ch.id], { image: name, bones: sk.bones }); }
  }
  const manifest = { app: 'pan-hero', version: 1, savedAt: new Date().toISOString(), faceScale: S.faceScale, face: S.face, assign: S.assign, characters: chars };
  files.unshift({ name: 'manifest.json', data: enc.encode(JSON.stringify(manifest, null, 2)) });
  const blob = new Blob([makeZip(files)], { type: 'application/zip' }), a = document.createElement('a');
  const d = new Date(), stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  a.href = URL.createObjectURL(blob); a.download = `pan-hero-set-${stamp}.zip`; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  window.__lastExport = blob;   // 通しテスト用
  alertMsg(`${Object.keys(chars).length}人ぶんを 書き出しました`);
}
async function importSet(file) {
  let files, m;
  try { files = await readZip(new Uint8Array(await file.arrayBuffer())); m = JSON.parse(new TextDecoder().decode(files['manifest.json'])); if (m.app !== 'pan-hero') throw 0; }
  catch (e) { return alertMsg('このアプリの キャラセットでは ないようです'); }
  let n = 0;
  for (const [id, v] of Object.entries(m.characters || {})) {
    if (!CHARACTERS.some(c => c.id === id)) continue;
    if (v.colors) S.colors[id] = v.colors; else delete S.colors[id];
    if (v.name) S.names[id] = String(v.name).slice(0, 20); else delete S.names[id];
    if (v.capeOff) S.capeOff[id] = true; else delete S.capeOff[id];
    if (v.image && files[v.image] && v.bones) {
      const blob = new Blob([files[v.image]], { type: 'image/png' }), img = await blobToCanvas(blob);
      S.skins[id] = { img, bones: v.bones, cut: cutSkin(img, v.bones) }; await saveBlob(`${id}:skin`, { blob, bones: v.bones });
    }
    n++;
  }
  if (typeof m.faceScale === 'number') S.faceScale = m.faceScale;
  if (m.face === 'full' || m.face === 'hat') setFace(m.face);
  if (Array.isArray(m.assign)) S.assign = m.assign.slice(0, 6).map(x => Math.max(0, Math.min(CHARACTERS.length - 1, x | 0)));
  for (const k of ['colors', 'names', 'capeOff', 'faceScale', 'assign']) store.set(k, S[k]);
  refreshSheet(); renderCards(); alertMsg(`${n}人ぶんを 読み込みました`);
}
function refreshSheet() { if (!$('sheet').hidden) openSheet(); }
function alertMsg(t) { $('toast').textContent = t; $('toast').hidden = false; setTimeout(() => { $('toast').hidden = true; }, 2500); }
function setMode(m) { if (m !== 'bunshin') m = 'normal'; S.mode = m; store.set('mode', m); $('mode').textContent = { normal: '👤 ぶんしん：なし', bunshin: '👥 ぶんしん：あり' }[m]; }
function setFace(m) { S.face = m; store.set('face', m); $('face').textContent = m === 'full' ? '🦸 かお：ヒーロー' : '🙂 かお：じぶん'; }

async function init() {
  const saved = await loadAll();
  for (const [id, v] of Object.entries(saved)) {
    const [cid, key] = id.split(':'); if (key !== 'skin' || !v?.blob) continue;
    try { const img = await blobToCanvas(v.blob); S.skins[cid] = { img, bones: v.bones, cut: cutSkin(img, v.bones) }; } catch (e) {}
  }
  setFace(S.face); renderCards();
  $('go').onclick = start;
  $('flip').onclick = async () => { try { await openCamera(S.facing === 'environment' ? 'user' : 'environment'); } catch (e) { alertMsg('カメラを切りかえられませんでした'); } };
  $('face').onclick = () => setFace(S.face === 'full' ? 'hat' : 'full');
  $('edit').onclick = openSheet;
  $('mode').onclick = () => setMode(S.mode === 'bunshin' ? 'normal' : 'bunshin');
  setMode(S.mode);
  $('exportSet').onclick = exportSet;
  $('importFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await importSet(f); };
  $('closeSheet').onclick = () => { $('sheet').hidden = true; };
  document.querySelectorAll('#slots button').forEach(b => b.onclick = () => { S.slot = +b.dataset.slot; renderCards(); });
  if (S.debug) $('dbg-info').hidden = false;
  // 通しテスト用
  window.__pan = { people: () => people.map(p => ({ id: p.t.id, slot: p.t.slot, x: Math.round(p.R.neck.x), S: Math.round(p.R.S), legs: !!p.R.lKn, cape: capes.get(p.t.id)?.p.slice(-1)[0] })), state: S, setFace, setMode, tracks: () => tracker.tracks.map(t => ({ id: t.id, slot: t.slot })), chars: CHARACTERS.map(c => c.id) };
}
init();
