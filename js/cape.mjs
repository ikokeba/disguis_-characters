// マント：点を格子状につないだ「ベルレ法」の布。上の段だけ両肩に留めて、残りは重力と揺れで動く。
// 参考にした考え方：Verly.js、drape（aatishb）、marianpekar/cloth-simulation-2d（いずれも点＋距離の決まり＋重力）。
export class Cape {
  constructor(cols = 7, rows = 9) {
    this.cols = cols; this.rows = rows;
    this.p = Array.from({ length: cols * rows }, () => ({ x: 0, y: 0, px: 0, py: 0 }));
    this.ready = false; this.t = 0;
  }
  idx(c, r) { return r * this.cols + c; }
  // 肩の2点 a（画像の左側）・b（右側）と、体の大きさ S（肩幅 px）から、布のつりあいの長さを決める
  sizes(a, b, S) {
    const top = Math.hypot(b.x - a.x, b.y - a.y);
    return { top, len: S * 2.3, spread: 0.9 };
  }
  anchor(a, b, c) { const u = c / (this.cols - 1); return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }; }
  // まっすぐ下にたらした形にする（はじめて映った人・大きく飛んだとき）
  reset(a, b, S) {
    const { top, len, spread } = this.sizes(a, b, S);
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const v = r / (this.rows - 1), A = this.anchor(a, b, c);
      const mid = (a.x + b.x) / 2, w = 1 + spread * v;
      const x = mid + (A.x - mid) * w, y = A.y + len * v;
      Object.assign(this.p[this.idx(c, r)], { x, y, px: x, py: y });
    }
    this.ready = true; this.lastA = { ...a }; this.lastS = S; void top;
  }
  step(dt, a, b, S) {
    if (!this.ready || !isFinite(this.p[0].x)) return this.reset(a, b, S);
    // 前のフレームから肩が大きく飛んだら（人の入れかわりなど）作り直す
    if (Math.hypot(a.x - this.lastA.x, a.y - this.lastA.y) > S * 3) return this.reset(a, b, S);
    this.lastA = { ...a };
    dt = Math.min(Math.max(dt, 1 / 240), 1 / 30); this.t += dt;
    const { top, len, spread } = this.sizes(a, b, S);
    const g = S * 22, damp = 0.965, cols = this.cols, rows = this.rows;
    for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) {
      const q = this.p[this.idx(c, r)], v = r / (rows - 1);
      const vx = (q.x - q.px) * damp, vy = (q.y - q.py) * damp;
      // そよ風：下のほうほど少しゆれる
      const wind = Math.sin(this.t * 2.1 + c * 0.7 + r * 0.4) * S * 1.6 * v;
      q.px = q.x; q.py = q.y;
      q.x += vx + wind * dt * dt; q.y += vy + g * dt * dt;
    }
    for (let c = 0; c < cols; c++) { const A = this.anchor(a, b, c), q = this.p[this.idx(c, 0)]; q.x = q.px = A.x; q.y = q.py = A.y; }
    const vLen = len / (rows - 1);
    for (let it = 0; it < 8; it++) {
      for (let r = 0; r < rows; r++) {
        const hLen = top * (1 + spread * r / (rows - 1)) / (cols - 1);
        for (let c = 0; c < cols; c++) {
          if (c < cols - 1) this.link(this.idx(c, r), this.idx(c + 1, r), hLen, r === 0);
          if (r < rows - 1) this.link(this.idx(c, r), this.idx(c, r + 1), vLen, r === 0);
          if (r < rows - 2) this.link(this.idx(c, r), this.idx(c, r + 2), vLen * 2, r === 0);   // 折れすぎないように
        }
      }
    }
    this.lastS = S;
  }
  link(i, j, rest, pinI) {
    const A = this.p[i], B = this.p[j];
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1e-6, k = (d - rest) / d;
    if (pinI) { B.x -= dx * k; B.y -= dy * k; return; }
    if (i < this.cols && j < this.cols) return;   // 上の段どうしは動かさない
    A.x += dx * k * 0.5; A.y += dy * k * 0.5; B.x -= dx * k * 0.5; B.y -= dy * k * 0.5;
  }
  // 横方向のちぢみ具合（ひだの影の濃さに使う）。1 = のびている、小さいほど縮んでいる
  squeeze(c, r, a, b) {
    const top = Math.hypot(b.x - a.x, b.y - a.y), rest = top * (1 + 0.9 * r / (this.rows - 1)) / (this.cols - 1);
    const A = this.p[this.idx(c, r)], B = this.p[this.idx(c + 1, r)];
    return Math.min(1, Math.hypot(B.x - A.x, B.y - A.y) / (rest || 1));
  }
}
