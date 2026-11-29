// T字ポーズの全身画像1枚 ＋ 関節の点（ボーン）から、頭・胴・上うで・下うで・もも・すね を切り分け、
// カメラの人の関節にそって貼る。画像と点は端末の中だけで扱う。
export const BONES = [
  ['top', 'あたまの上'], ['chin', 'あご'],
  ['rSh', 'かた'], ['lSh', 'かた'], ['rEl', 'ひじ'], ['lEl', 'ひじ'], ['rWr', 'てくび'], ['lWr', 'てくび'],
  ['rHip', 'こし'], ['lHip', 'こし'], ['rKn', 'ひざ'], ['lKn', 'ひざ'], ['rAn', 'あしくび'], ['lAn', 'あしくび'],
];
export const LINKS = [['top', 'chin'], ['rSh', 'lSh'], ['rSh', 'rEl'], ['rEl', 'rWr'], ['lSh', 'lEl'], ['lEl', 'lWr'], ['rSh', 'rHip'], ['lSh', 'lHip'], ['rHip', 'lHip'], ['rHip', 'rKn'], ['rKn', 'rAn'], ['lHip', 'lKn'], ['lKn', 'lAn']];
export const HAND = 0.45, FOOT = 0.18;   // 手首・足首の先に、手のひら・足先の分をのばす割合（前の骨の長さに対して）

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y }), len = v => Math.hypot(v.x, v.y);
const unit = v => { const l = len(v) || 1; return { x: v.x / l, y: v.y / l }; };
const add = (a, v, k = 1) => ({ x: a.x + v.x * k, y: a.y + v.y * k }), mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const tip = (a, b, k) => add(b, sub(b, a), k);   // a→b の先を k 倍のばした点

// 画像の中の「絵がある範囲」から、T字ポーズのだいたいの点を置く（自動の読み取りが失敗したとき用）
export function templateBones(cv) {
  const { width: w, height: h } = cv, d = cv.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0) { x0 = 0; y0 = 0; x1 = w; y1 = h; }
  const W = x1 - x0, H = y1 - y0, cx = (x0 + x1) / 2, P = (dx, fy) => ({ x: cx + dx * W, y: y0 + fy * H });
  return {
    top: P(0, 0.01), chin: P(0, 0.24), rSh: P(-0.12, 0.29), lSh: P(0.12, 0.29), rEl: P(-0.29, 0.3), lEl: P(0.29, 0.3), rWr: P(-0.42, 0.3), lWr: P(0.42, 0.3),
    rHip: P(-0.08, 0.58), lHip: P(0.08, 0.58), rKn: P(-0.09, 0.77), lKn: P(0.09, 0.77), rAn: P(-0.09, 0.93), lAn: P(0.09, 0.93), thick: 1,
  };
}
// MediaPipe の33点（正規化）→ 点
export function landmarkBones(lm, w, h) {
  const P = i => ({ x: lm[i].x * w, y: lm[i].y * h });
  const eye = mid(P(2), P(5)), mouth = mid(P(9), P(10)), em = sub(mouth, eye);
  return {
    top: add(eye, em, -2.3), chin: add(mouth, em, 1.1),
    rSh: P(12), lSh: P(11), rEl: P(14), lEl: P(13), rWr: P(16), lWr: P(15), rHip: P(24), lHip: P(23), rKn: P(26), lKn: P(25), rAn: P(28), lAn: P(27), thick: 1,
  };
}

// 平行四辺形（左上 O・横 U・縦 V）の中身を、W×H のまっすぐな画像に切り出す
function cutPara(img, O, U, V, W, H) {
  W = Math.max(2, Math.round(W)); H = Math.max(2, Math.round(H));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const a = U.x / W, b = U.y / W, c = V.x / H, d = V.y / H, det = a * d - b * c || 1e-9;
  // 画像の座標 → 切り出し先の座標 は、(画像→切り出し) = (切り出し→画像) の逆
  const ia = d / det, ib = -b / det, ic = -c / det, id = a / det;
  const ctx = cv.getContext('2d'); ctx.setTransform(ia, ib, ic, id, -(ia * O.x + ic * O.y), -(ib * O.x + id * O.y));
  ctx.drawImage(img, 0, 0); return cv;
}
// 骨 A→B にそった帯（幅 w、両はしに e の余白）
function segFrame(A, B, w, e) {
  const dir = unit(sub(B, A)), nrm = { x: dir.y, y: -dir.x }, L = len(sub(B, A));
  return { O: add(add(A, dir, -e), nrm, -w / 2), U: { x: nrm.x * w, y: nrm.y * w }, V: { x: dir.x * (L + 2 * e), y: dir.y * (L + 2 * e) }, L };
}
// 胴：肩の線と腰の線から
function bodyFrame(rSh, lSh, rHip, lHip) {
  const sw = len(sub(lSh, rSh)), across = unit(sub(lSh, rSh)); let down = { x: -across.y, y: across.x }; if (down.y < 0) down = { x: -down.x, y: -down.y };
  const top = mid(rSh, lSh), th = Math.max(len(sub(mid(rHip, lHip), top)), sw * 0.5);
  const O = add(add(top, across, -0.65 * sw), down, -0.15 * th);
  return { O, U: { x: across.x * sw * 1.3, y: across.y * sw * 1.3 }, V: { x: down.x * th * 1.25, y: down.y * th * 1.25 }, sw, th };
}
// 頭：あたまの上・あごの2点から（L = 頭の高さ）
function headFrame(center, down, L) {
  const across = { x: -down.y, y: down.x };
  return { O: add(add(center, across, -0.85 * L), down, -0.85 * L), U: { x: across.x * 1.7 * L, y: across.y * 1.7 * L }, V: { x: down.x * 1.7 * L, y: down.y * 1.7 * L } };
}
const SEGS = [['rUp', 'rSh', 'rEl', 'arm'], ['rLo', 'rEl', 'rHand', 'arm'], ['lUp', 'lSh', 'lEl', 'arm'], ['lLo', 'lEl', 'lHand', 'arm'],
  ['rTh', 'rHip', 'rKn', 'leg'], ['rShin', 'rKn', 'rFoot', 'leg'], ['lTh', 'lHip', 'lKn', 'leg'], ['lShin', 'lKn', 'lFoot', 'leg']];
const withTips = B => ({ ...B, rHand: tip(B.rEl, B.rWr, HAND), lHand: tip(B.lEl, B.lWr, HAND), rFoot: tip(B.rKn, B.rAn, FOOT), lFoot: tip(B.lKn, B.lAn, FOOT) });

// 画像と点から、パーツの画像をまとめて作る
export function cutSkin(img, bones) {
  const B = withTips(bones), sw = len(sub(B.lSh, B.rSh)) || 1, k = bones.thick || 1;
  const width = { arm: sw * 0.45 * k, leg: sw * 0.6 * k };
  const segs = {};
  for (const [key, a, b, kind] of SEGS) {
    const w = width[kind], e = w * 0.2, f = segFrame(B[a], B[b], w, e);
    segs[key] = { cv: cutPara(img, f.O, f.U, f.V, w, f.L + 2 * e), w: w / sw, e: e / sw, kind };
  }
  const bf = bodyFrame(B.rSh, B.lSh, B.rHip, B.lHip);
  const body = { cv: cutPara(img, bf.O, bf.U, bf.V, bf.sw * 1.3, bf.th * 1.25) };
  const L = len(sub(B.chin, B.top)) || sw, hf = headFrame(mid(B.top, B.chin), unit(sub(B.chin, B.top)), L);
  const head = { cv: cutPara(img, hf.O, hf.U, hf.V, 1.7 * L, 1.7 * L) };
  return { segs, body, head };
}

// カメラの人の骨組み R に貼る。paste(img, O, U, V) は描画側の道具。tint(cv) は色づけ（なければそのまま）
export function drawSkin(skin, R, paste, tint, { face, faceScale }) {
  const S = R.S, P = { ...R };
  P.rHand = R.rWr && R.rEl ? tip(R.rEl, R.rWr, HAND) : null; P.lHand = R.lWr && R.lEl ? tip(R.lEl, R.lWr, HAND) : null;
  P.rFoot = R.rAn && R.rKn ? tip(R.rKn, R.rAn, FOOT) : null; P.lFoot = R.lAn && R.lKn ? tip(R.lKn, R.lAn, FOOT) : null;
  const seg = key => { const s = skin.segs[key], [, a, b] = SEGS.find(x => x[0] === key); if (!P[a] || !P[b]) return; const f = segFrame(P[a], P[b], s.w * S, s.e * S); paste(tint(s.cv), f.O, f.U, f.V); };
  for (const k of ['rTh', 'lTh', 'rShin', 'lShin']) seg(k);
  const bf = bodyFrame(R.rSh, R.lSh, R.rHip, R.lHip); paste(tint(skin.body.cv), bf.O, bf.U, bf.V);
  if (face === 'full') {
    const h = R.head, down = { x: -Math.sin(h.a), y: Math.cos(h.a) }, L = h.r * 2.1 * faceScale, hf = headFrame(h, down, L);
    paste(skin.head.cv, hf.O, hf.U, hf.V);
  }
  for (const k of ['rUp', 'lUp', 'rLo', 'lLo']) seg(k);   // 腕は頭より前（手が顔の前に来られるように）
}
