// 骨格の点（MediaPipe Pose の33点）から、衣装を描くための「体の骨組み」を作る。複数人を前のフレームと結びつける。
export const K = { nose: 0, lEye: 2, rEye: 5, lEar: 7, rEar: 8, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28 };
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const add = (a, v, k) => ({ x: a.x + v.x * k, y: a.y + v.y * k });

// lm: 正規化座標の33点（x,y,visibility）。W,H: 画像の大きさ
export function buildRig(lm, W, H) {
  const P = i => ({ x: lm[i].x * W, y: lm[i].y * H });
  const ok = i => { const p = lm[i]; if (!p) return false; const v = p.visibility ?? 1; return v > 0.45 && p.x > -0.1 && p.x < 1.1 && p.y > -0.1 && p.y < 1.1; };
  if (!ok(K.lSh) || !ok(K.rSh)) return null;
  const rSh = P(K.rSh), lSh = P(K.lSh), S = Math.max(dist(rSh, lSh), 8);
  const across = { x: (lSh.x - rSh.x) / S, y: (lSh.y - rSh.y) / S };   // 画像の左（右肩）→ 右（左肩）
  let down = { x: -across.y, y: across.x };
  if (down.y < 0) down = { x: -down.x, y: -down.y };                    // 後ろ向き・さかさでも「下」は画面の下側
  const neck = mid(rSh, lSh);
  // 頭：耳 → 目 → 鼻 の順で使えるものから
  let head;
  if (ok(K.lEar) && ok(K.rEar)) {
    const a = P(K.rEar), b = P(K.lEar), r = Math.min(Math.max(dist(a, b) * 0.62, S * 0.3), S * 0.65);
    const ang = Math.atan2(b.y - a.y, b.x - a.x), up = { x: Math.sin(ang), y: -Math.cos(ang) };
    head = { ...add(mid(a, b), up, r * 0.18), r, a: fixAng(ang) };
  } else if (ok(K.nose)) {
    const n = P(K.nose), ang = ok(K.lEye) && ok(K.rEye) ? Math.atan2(P(K.lEye).y - P(K.rEye).y, P(K.lEye).x - P(K.rEye).x) : Math.atan2(across.y, across.x);
    const r = S * 0.42, up = { x: Math.sin(ang), y: -Math.cos(ang) };
    head = { ...add(n, up, r * 0.25), r, a: fixAng(ang) };
  } else {
    const r = S * 0.42; head = { ...add(neck, down, -r * 1.5), r, a: 0 };
  }
  // 腰：見えなければ肩から下にのばして推測（上半身だけ映っているとき）
  const hipsSeen = ok(K.lHip) && ok(K.rHip);
  const rHip = hipsSeen ? P(K.rHip) : add(add(neck, down, S * 1.45), across, -S * 0.36);
  const lHip = hipsSeen ? P(K.lHip) : add(add(neck, down, S * 1.45), across, S * 0.36);
  const limb = (a, b, c) => ok(b) ? [P(b), ok(c) ? P(c) : null] : [null, null];
  const [rEl, rWr] = limb(K.rSh, K.rEl, K.rWr), [lEl, lWr] = limb(K.lSh, K.lEl, K.lWr);
  const [rKn, rAn] = hipsSeen ? limb(K.rHip, K.rKn, K.rAn) : [null, null];
  const [lKn, lAn] = hipsSeen ? limb(K.lHip, K.lKn, K.lAn) : [null, null];
  return { S, across, down, neck, head, rSh, lSh, rEl, rWr, lEl, lWr, rHip, lHip, rKn, rAn, lKn, lAn, hipsSeen };
}
// 首をかしげる角度は ±70° までにする（耳の誤検出で頭がひっくり返らないように）
function fixAng(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; if (Math.abs(a) > Math.PI / 2) a += a > 0 ? -Math.PI : Math.PI; return Math.max(-1.2, Math.min(1.2, a)); }

// 複数人：肩の中心が近い人どうしを前のフレームと結ぶ。点はなめらかにする（ぶれ防止）
export class Tracker {
  constructor() { this.tracks = []; this.next = 1; }
  update(poses, t, alpha = 0.55) {
    const items = poses.map(lm => ({ lm, c: mid(lm[K.lSh], lm[K.rSh]), s: Math.hypot(lm[K.lSh].x - lm[K.rSh].x, lm[K.lSh].y - lm[K.rSh].y) }));
    const used = new Set(), out = [];
    const pairs = [];
    items.forEach((it, i) => this.tracks.forEach((tr, j) => { const d = Math.hypot(it.c.x - tr.c.x, it.c.y - tr.c.y); if (d < Math.max(it.s, 0.04) * 1.6) pairs.push([d, i, j]); }));
    pairs.sort((a, b) => a[0] - b[0]);
    const takenI = new Set();
    for (const [, i, j] of pairs) {
      if (takenI.has(i) || used.has(j)) continue; takenI.add(i); used.add(j);
      const tr = this.tracks[j], it = items[i];
      tr.lm = it.lm.map((p, k) => { const q = tr.lm[k]; return { x: q.x + (p.x - q.x) * alpha, y: q.y + (p.y - q.y) * alpha, visibility: p.visibility ?? 1 }; });
      tr.c = it.c; tr.seen = t; out.push(tr);
    }
    items.forEach((it, i) => { if (!takenI.has(i)) { const tr = { id: this.next++, lm: it.lm.map(p => ({ x: p.x, y: p.y, visibility: p.visibility ?? 1 })), c: it.c, seen: t, born: t }; this.tracks.push(tr); out.push(tr); } });
    this.tracks = this.tracks.filter(tr => t - tr.seen < 400);   // 0.4秒見えなければ消す
    return out;
  }
  clear() { this.tracks = []; }
}
