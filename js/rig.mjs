// 骨格の点（MediaPipe Pose の33点）から、衣装を描くための「体の骨組み」を作る。複数人を前のフレームと結びつける。
export const K = { nose: 0, lEye: 2, rEye: 5, lEar: 7, rEar: 8, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28 };
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const add = (a, v, k) => ({ x: a.x + v.x * k, y: a.y + v.y * k });
const normalize = v => { const l = Math.hypot(v.x, v.y) || 1; return { x: v.x / l, y: v.y / l }; };

// lm: 正規化座標の33点（x,y,visibility）。W,H: 画像の大きさ
export function buildRig(lm, W, H) {
  const P = i => ({ x: lm[i].x * W, y: lm[i].y * H });
  const ok = i => { const p = lm[i]; if (!p) return false; const v = p.visibility ?? 1; return v > 0.45 && p.x > -0.1 && p.x < 1.1 && p.y > -0.1 && p.y < 1.1; };
  if (!ok(K.lSh) || !ok(K.rSh)) return null;
  let rSh = P(K.rSh), lSh = P(K.lSh);
  const sw = Math.max(dist(rSh, lSh), 1), neck = mid(rSh, lSh);
  const hipsSeen = ok(K.lHip) && ok(K.rHip);
  // 体の大きさ S：肩幅だけだと横向きで小さくなるので、胴の長さからも見積もる（大きいほう）
  const hipMid = hipsSeen ? mid(P(K.lHip), P(K.rHip)) : null, torso = hipMid ? dist(neck, hipMid) : 0;
  const S = Math.max(sw, torso * 0.62, 8);
  let across = { x: (lSh.x - rSh.x) / sw, y: (lSh.y - rSh.y) / sw };   // 画像の左（右肩）→ 右（左肩）
  if (hipMid && sw < S * 0.8) {
    // 横向き：肩の線は当てにならないので、胴の軸に直角な向きを使う（左右の向きは肩の並びに合わせる）
    const d = { x: (hipMid.x - neck.x) / torso, y: (hipMid.y - neck.y) / torso }; let a2 = { x: -d.y, y: d.x };
    if (a2.x * (lSh.x - rSh.x) + a2.y * (lSh.y - rSh.y) < 0) a2 = { x: -a2.x, y: -a2.y };
    const k = Math.min(1, sw / (S * 0.8)); across = normalize({ x: across.x * k + a2.x * (1 - k), y: across.y * k + a2.y * (1 - k) });
  }
  let down = { x: -across.y, y: across.x };
  if (down.y < 0) down = { x: -down.x, y: -down.y };                    // 後ろ向き・さかさでも「下」は画面の下側
  // 横向きでも衣装が細くなりすぎないよう、肩幅を S の 0.8 倍まで広げる（真ん中はそのまま）
  if (sw < S * 0.8) { rSh = add(neck, across, -S * 0.4); lSh = add(neck, across, S * 0.4); }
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
  let rHip = hipsSeen ? P(K.rHip) : add(add(neck, down, S * 1.45), across, -S * 0.36);
  let lHip = hipsSeen ? P(K.lHip) : add(add(neck, down, S * 1.45), across, S * 0.36);
  if (hipsSeen && dist(rHip, lHip) < S * 0.55) { const hm = mid(rHip, lHip); rHip = add(hm, across, -S * 0.275); lHip = add(hm, across, S * 0.275); }
  const limb = (a, b, c) => ok(b) ? [P(b), ok(c) ? P(c) : null] : [null, null];
  const [rEl, rWr] = limb(K.rSh, K.rEl, K.rWr), [lEl, lWr] = limb(K.lSh, K.lEl, K.lWr);
  const [rKn, rAn] = hipsSeen ? limb(K.rHip, K.rKn, K.rAn) : [null, null];
  const [lKn, lAn] = hipsSeen ? limb(K.lHip, K.lKn, K.lAn) : [null, null];
  return { S, across, down, neck, head, rSh, lSh, rEl, rWr, lEl, lWr, rHip, lHip, rKn, rAn, lKn, lAn, hipsSeen };
}
// 首をかしげる角度は ±70° までにする（耳の誤検出で頭がひっくり返らないように）
function fixAng(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; if (Math.abs(a) > Math.PI / 2) a += a > 0 ? -Math.PI : Math.PI; return Math.max(-1.2, Math.min(1.2, a)); }

// ---------- ぶれをおさえる：1€フィルタ（Casiez ほか 2012。casiez/1eurofilter と同じ式） ----------
// ゆっくり動くときは強くなめらかに、速く動くときは弱めて遅れを出さない
export class OneEuro {
  constructor(minCutoff = 1.2, beta = 2.0, dCutoff = 1.0) { Object.assign(this, { minCutoff, beta, dCutoff }); this.x = null; this.dx = 0; this.t = null; }
  static a(cutoff, dt) { const r = 2 * Math.PI * cutoff * dt; return r / (r + 1); }
  filter(v, t) {
    if (this.x == null) { this.x = v; this.t = t; return v; }
    const dt = Math.max((t - this.t) / 1000, 1 / 120); this.t = t;
    const dx = (v - this.x) / dt; this.dx += OneEuro.a(this.dCutoff, dt) * (dx - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += OneEuro.a(cutoff, dt) * (v - this.x); return this.x;
  }
}

// ---------- 人の追いかけ（ByteTrack の考え方を小さくしたもの） ----------
// ・動きを予測した位置と、服の色の近さで「同じ人」を結ぶ
// ・見えなくなっても 3 秒は覚えておき、もどってきたら同じ番号（同じキャラ）にもどす
// ・番号（slot）は、はじめて映った順にあいている一番小さい番号。画面の左右の順ではない
const KEEP_MS = 3000, SHOW_MS = 400;
const torsoBox = lm => { const p = [lm[K.lSh], lm[K.rSh], lm[K.lHip], lm[K.rHip]]; return { c: { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }, s: Math.max(Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), Math.hypot((p[0].x + p[1].x - p[2].x - p[3].x) / 2, (p[0].y + p[1].y - p[2].y - p[3].y) / 2) * 0.62, 0.03) }; };
const colorDiff = (a, b) => a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 255 : 0.3;

export class Tracker {
  constructor(maxSlots = 6) { this.tracks = []; this.next = 1; this.maxSlots = maxSlots; }
  // poses: 33点の配列の配列、colors: それぞれの胴の平均色 [r,g,b]（なければ null）
  update(poses, t, colors = []) {
    const items = poses.map((lm, i) => ({ lm, ...torsoBox(lm), color: colors[i] || null }));
    // 予測：最後の位置 + 速さ × 経過時間
    for (const tr of this.tracks) { const dt = Math.min(t - tr.seen, 500) / 1000; tr.pred = { x: tr.c.x + tr.v.x * dt, y: tr.c.y + tr.v.y * dt }; }
    const pairs = [];
    items.forEach((it, i) => this.tracks.forEach((tr, j) => {
      const lost = t - tr.seen > 150, d = Math.hypot(it.c.x - tr.pred.x, it.c.y - tr.pred.y) / Math.max(it.s, tr.s);
      const gate = lost ? 4 : 2;   // 見失っていた人は、少し遠くても結ぶ
      if (d < gate) pairs.push([d + colorDiff(it.color, tr.color) * 2 + (lost ? 0.5 : 0), i, j]);
    }));
    pairs.sort((a, b) => a[0] - b[0]);
    const usedI = new Set(), usedJ = new Set();
    for (const [, i, j] of pairs) { if (usedI.has(i) || usedJ.has(j)) continue; usedI.add(i); usedJ.add(j); this.apply(this.tracks[j], items[i], t); }
    items.forEach((it, i) => {
      if (usedI.has(i)) return;
      const taken = new Set(this.tracks.map(tr => tr.slot)); let slot = 0; while (taken.has(slot) && slot < 99) slot++;
      const tr = { id: this.next++, slot, born: t, seen: t, c: it.c, s: it.s, v: { x: 0, y: 0 }, color: it.color, f: it.lm.map(() => [new OneEuro(), new OneEuro()]), vis: it.lm.map(p => p.visibility ?? 1) };
      this.tracks.push(tr); this.apply(tr, it, t, true);
    });
    this.tracks = this.tracks.filter(tr => t - tr.seen < KEEP_MS);
  }
  apply(tr, it, t, fresh = false) {
    const dt = Math.max((t - tr.seen) / 1000, 1 / 60);
    if (!fresh) { const vx = (it.c.x - tr.c.x) / dt, vy = (it.c.y - tr.c.y) / dt; tr.v = { x: tr.v.x * 0.6 + vx * 0.4, y: tr.v.y * 0.6 + vy * 0.4 }; }
    if (t - tr.seen > SHOW_MS) tr.f = it.lm.map(() => [new OneEuro(), new OneEuro()]);   // しばらく見えなかった後は、なめらかにし直す
    tr.c = it.c; tr.s = it.s; tr.seen = t;
    if (it.color) tr.color = tr.color ? tr.color.map((v, k) => v * 0.9 + it.color[k] * 0.1) : it.color;
    // 見えている度合い（visibility）もなめらかにして、腕や脚がチカチカ出たり消えたりしないようにする
    tr.vis = it.lm.map((p, k) => (tr.vis?.[k] ?? 1) * 0.6 + (p.visibility ?? 1) * 0.4);
    tr.lm = it.lm.map((p, k) => ({ x: tr.f[k][0].filter(p.x, t), y: tr.f[k][1].filter(p.y, t), visibility: tr.vis[k] }));
  }
  // いま描く人（最後に見えてから SHOW_MS 以内）
  visible(t) { return this.tracks.filter(tr => t - tr.seen < SHOW_MS); }
  clear() { this.tracks = []; }
}
