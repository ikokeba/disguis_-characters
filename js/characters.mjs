// 最初から入っているオリジナルのパンのヒーロー7人。
// 方針：頭は「パンそのもの」ではなく、かぶと・ヘルメット・ぼうし。パンは飾り（もよう）として使うだけ。
// 既存の作品のキャラクターに似せない（丸い顔・赤いほっぺ・丸い鼻・既存の名前やマークは使わない）。
// 頭はすべて「半径1の円」の中で描く（y は下が＋）。mode: 'full' = 顔までかくす / 'hat' = かぶりものだけ（顔は本人）
const OL = '#2a2233';   // ふちどり

export const CHARACTERS = [
  { id: 'croissant', name: 'クロワッサン ナイト', colors: { suit: '#3566c8', cape: '#f0b443', accent: '#d5dae6' }, head: knight, emblem: emCroissant, pattern: patArmor },
  { id: 'bagel', name: 'ベーグル ニンジャ', colors: { suit: '#3b3f63', cape: '#c8323c', accent: '#2b2b3a' }, head: ninja, emblem: emBagel, pattern: patNinja },
  { id: 'donut', name: 'ドーナツ ロボ', colors: { suit: '#48b0a2', cape: '#ff8fb8', accent: '#b9c4d6' }, head: robot, emblem: emDonut, pattern: patRobot },
  { id: 'pretzel', name: 'プレッツェル パイロット', colors: { suit: '#6b8f3a', cape: '#9a4f2a', accent: '#7a4a2a' }, head: pilot, emblem: emPretzel, pattern: patPilot },
  { id: 'waffle', name: 'ワッフル アストロ', colors: { suit: '#eef0f5', cape: '#e8913a', accent: '#5a6b8c' }, head: astro, emblem: emWaffle, pattern: patAstro },
  { id: 'baguette', name: 'バゲット サムライ', colors: { suit: '#8a2f3a', cape: '#3c5aa8', accent: '#3b3b4f' }, head: samurai, emblem: emBaguette, pattern: patSamurai },
  { id: 'cupcake', name: 'カップケーキ ウィザード', colors: { suit: '#7a4fc0', cape: '#2e9c6b', accent: '#f2a7c3' }, head: wizard, emblem: emCupcake, pattern: patWizard },
];

// ---------- 色の道具 ----------
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  return '#' + [f(r), f(g), f(b)].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function fillLine(ctx, fill, lw = 0.07) { ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke(); }
function eyes(ctx, y, gap, s, look = 'kind') {
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(sx * gap, y, s * 0.8, s, 0, 0, Math.PI * 2); fillLine(ctx, '#fff', 0.05);
    ctx.beginPath(); ctx.ellipse(sx * gap, y + s * 0.15, s * 0.5, s * 0.62, 0, 0, Math.PI * 2); ctx.fillStyle = '#2a2a40'; ctx.fill();
    ctx.beginPath(); ctx.arc(sx * gap - s * 0.18, y - s * 0.2, s * 0.2, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
    if (look === 'brave') { ctx.beginPath(); ctx.moveTo(sx * (gap + s), y - s * 1.35); ctx.lineTo(sx * (gap - s * 0.9), y - s * 1.05); ctx.lineWidth = 0.09; ctx.strokeStyle = OL; ctx.lineCap = 'round'; ctx.stroke(); }
  }
}
function smile(ctx, y, w) { ctx.beginPath(); ctx.moveTo(-w, y); ctx.quadraticCurveTo(0, y + w * 0.9, w, y); ctx.lineWidth = 0.07; ctx.strokeStyle = OL; ctx.lineCap = 'round'; ctx.stroke(); }
const SKIN = '#f6d2b0';

// かぶりもの部分だけ描く（顔は本人）：頭の上側を切り取って描く
export function drawHead(ctx, ch, colors, mode) {
  ctx.save();
  if (mode === 'hat') { ctx.beginPath(); ctx.rect(-3, -4, 6, 3.45); ctx.clip(); }
  ch.head(ctx, colors, mode);
  ctx.restore();
  if (mode === 'hat') { ctx.beginPath(); ctx.moveTo(-1.02, -0.55); ctx.quadraticCurveTo(0, -0.68, 1.02, -0.55); ctx.lineWidth = 0.16; ctx.strokeStyle = colors.accent; ctx.lineCap = 'round'; ctx.stroke(); }
}

// ---------- 7人の頭 ----------
function knight(ctx, c) {
  // 銀のかぶと＋三日月形のクロワッサンの飾り
  ctx.beginPath(); ctx.moveTo(-0.95, 0.95); ctx.lineTo(-1.05, -0.1); ctx.bezierCurveTo(-1.05, -1.25, 1.05, -1.25, 1.05, -0.1); ctx.lineTo(0.95, 0.95); ctx.quadraticCurveTo(0, 1.18, -0.95, 0.95); ctx.closePath();
  fillLine(ctx, c.accent);
  ctx.beginPath(); ctx.moveTo(0, -1.05); ctx.lineTo(0, -0.2); ctx.lineWidth = 0.1; ctx.strokeStyle = shade(c.accent, -0.25); ctx.stroke();
  rr(ctx, -0.78, -0.12, 1.56, 0.52, 0.22); fillLine(ctx, '#1d2340');
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 0.34, 0.13, 0.19, 0.12, 0, 0, Math.PI * 2); ctx.fillStyle = '#ffe680'; ctx.fill(); }
  for (let i = 0; i < 3; i++) { rr(ctx, -0.36 + i * 0.27, 0.6, 0.18, 0.3, 0.06); ctx.fillStyle = shade(c.accent, -0.3); ctx.fill(); }
  croissant(ctx, 0, -1.2, 0.85);
}
function croissant(ctx, x, y, s) {
  const segs = [[-0.75, 0.25, 0.22], [-0.42, -0.02, 0.3], [0, -0.12, 0.36], [0.42, -0.02, 0.3], [0.75, 0.25, 0.22]];
  for (const [sx, sy, r] of segs) { ctx.beginPath(); ctx.ellipse(x + sx * s, y + sy * s, r * s, r * s * 0.82, sx * 0.6, 0, Math.PI * 2); fillLine(ctx, '#d99a45', 0.05); }
  for (const [sx, sy, r] of segs.slice(1, 4)) { ctx.beginPath(); ctx.ellipse(x + sx * s, y + sy * s - r * s * 0.3, r * s * 0.5, r * s * 0.18, sx * 0.6, Math.PI, Math.PI * 2); ctx.strokeStyle = '#f3c77a'; ctx.lineWidth = 0.05; ctx.stroke(); }
}
function ninja(ctx, c) {
  // 頭巾（ずきん）＋ひたいにベーグルのはちがね
  ctx.beginPath(); ctx.ellipse(0, 0, 1.05, 1.1, 0, 0, Math.PI * 2); fillLine(ctx, c.accent);
  rr(ctx, -0.82, -0.22, 1.64, 0.5, 0.25); fillLine(ctx, SKIN, 0.05);
  eyes(ctx, 0.03, 0.36, 0.17, 'brave');
  ctx.beginPath(); ctx.moveTo(-1.05, -0.5); ctx.quadraticCurveTo(0, -0.68, 1.05, -0.5); ctx.lineWidth = 0.22; ctx.strokeStyle = shade(c.suit, 0.15); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1.0, -0.5); ctx.quadraticCurveTo(1.45, -0.6, 1.6, -0.2); ctx.moveTo(1.0, -0.45); ctx.quadraticCurveTo(1.4, -0.3, 1.45, 0.1); ctx.lineWidth = 0.14; ctx.stroke();
  bagel(ctx, 0, -0.62, 0.3);
}
function bagel(ctx, x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.arc(x, y, r * 0.38, 0, Math.PI * 2, true); fillLine(ctx, '#c98a4b', 0.05);
  ctx.fillStyle = '#fff6dc'; for (let i = 0; i < 9; i++) { const a = i * 0.7, d = r * 0.7; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.07, r * 0.035, a, 0, Math.PI * 2); ctx.fill(); }
}
function robot(ctx, c) {
  // 四角いロボの頭＋アンテナの先にドーナツ
  ctx.beginPath(); ctx.moveTo(0, -0.88); ctx.lineTo(0, -1.25); ctx.lineWidth = 0.08; ctx.strokeStyle = OL; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -1.5, 0.3, 0, Math.PI * 2); ctx.arc(0, -1.5, 0.11, 0, Math.PI * 2, true); fillLine(ctx, '#e0a35a', 0.05);
  ctx.beginPath(); ctx.arc(0, -1.53, 0.24, Math.PI * 1.05, Math.PI * 1.95); ctx.lineWidth = 0.14; ctx.strokeStyle = c.cape; ctx.stroke();
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 1.0, 0.1, 0.17, 0, Math.PI * 2); fillLine(ctx, shade(c.accent, -0.2), 0.05); }
  rr(ctx, -0.95, -0.9, 1.9, 1.9, 0.32); fillLine(ctx, c.accent);
  rr(ctx, -0.72, -0.5, 1.44, 1.05, 0.2); fillLine(ctx, '#22324a', 0.05);
  for (const sx of [-1, 1]) { rr(ctx, sx * 0.32 - 0.16, -0.22, 0.32, 0.22, 0.08); ctx.fillStyle = '#7ff3ff'; ctx.fill(); }
  for (let i = 0; i < 5; i++) { rr(ctx, -0.36 + i * 0.16, 0.22, 0.1, 0.08 + (i % 2) * 0.06, 0.03); ctx.fillStyle = '#7ff3ff'; ctx.fill(); }
}
function pilot(ctx, c) {
  // 革の飛行ぼう＋プレッツェル形のゴーグル
  ctx.beginPath(); ctx.arc(0, 0.05, 0.92, 0, Math.PI * 2); fillLine(ctx, SKIN);
  ctx.beginPath(); ctx.moveTo(-1.0, 0.75); ctx.lineTo(-1.02, -0.15); ctx.bezierCurveTo(-1.0, -1.2, 1.0, -1.2, 1.02, -0.15); ctx.lineTo(1.0, 0.75); ctx.quadraticCurveTo(0.8, 0.85, 0.72, 0.6); ctx.lineTo(0.75, -0.25); ctx.quadraticCurveTo(0, -0.5, -0.75, -0.25); ctx.lineTo(-0.72, 0.6); ctx.quadraticCurveTo(-0.8, 0.85, -1.0, 0.75); ctx.closePath();
  fillLine(ctx, c.accent);
  eyes(ctx, 0.12, 0.33, 0.15); smile(ctx, 0.48, 0.22);
  pretzelGoggles(ctx, -0.62);
}
function pretzelGoggles(ctx, y) {
  ctx.beginPath(); ctx.moveTo(-1.0, y); ctx.lineTo(1.0, y); ctx.lineWidth = 0.12; ctx.strokeStyle = '#5a3a22'; ctx.stroke();
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.arc(sx * 0.34, y, 0.27, 0, Math.PI * 2); ctx.fillStyle = 'rgba(170,220,255,.9)'; ctx.fill();
    ctx.lineWidth = 0.13; ctx.strokeStyle = '#a85a22'; ctx.stroke();
    ctx.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; ctx.fillRect(sx * 0.34 + Math.cos(a) * 0.27 - 0.02, y + Math.sin(a) * 0.27 - 0.02, 0.045, 0.045); }
  }
  ctx.beginPath(); ctx.moveTo(-0.08, y - 0.05); ctx.quadraticCurveTo(0, y - 0.2, 0.08, y - 0.05); ctx.lineWidth = 0.1; ctx.strokeStyle = '#a85a22'; ctx.stroke();
}
function astro(ctx, c) {
  // 宇宙ヘルメット＋ワッフルもようのバイザー
  ctx.beginPath(); ctx.arc(0, 0, 1.12, 0, Math.PI * 2); fillLine(ctx, c.suit);
  ctx.beginPath(); ctx.arc(0, 0.05, 0.82, 0, Math.PI * 2); fillLine(ctx, SKIN, 0.05);
  eyes(ctx, 0.05, 0.3, 0.15); smile(ctx, 0.42, 0.2);
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0.05, 0.82, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(232,183,101,.28)'; ctx.fillRect(-1, -1, 2, 2);
  ctx.strokeStyle = 'rgba(160,100,40,.45)'; ctx.lineWidth = 0.05;
  for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * 0.25, -1); ctx.lineTo(i * 0.25, -0.25); ctx.stroke(); }
  for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.moveTo(-1, -0.95 + j * 0.25); ctx.lineTo(1, -0.95 + j * 0.25); ctx.stroke(); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(-0.45, -0.55, 0.2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fill();
  rr(ctx, -0.25, -1.42, 0.5, 0.36, 0.08); fillLine(ctx, '#e8b765', 0.05);
  ctx.beginPath(); for (let i = 1; i < 3; i++) { ctx.moveTo(-0.25 + i * 0.167, -1.42); ctx.lineTo(-0.25 + i * 0.167, -1.06); } ctx.moveTo(-0.25, -1.24); ctx.lineTo(0.25, -1.24); ctx.lineWidth = 0.04; ctx.strokeStyle = '#a0642a'; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 1.12, 0.25 * Math.PI, 0.75 * Math.PI); ctx.lineWidth = 0.18; ctx.strokeStyle = c.accent; ctx.stroke();
}
function samurai(ctx, c) {
  // かぶと＋長いバゲットの前立て（まえだて）
  ctx.beginPath(); ctx.arc(0, 0.1, 0.88, 0, Math.PI * 2); fillLine(ctx, SKIN);
  eyes(ctx, 0.15, 0.32, 0.15, 'brave');
  ctx.beginPath(); ctx.moveTo(-0.18, 0.55); ctx.lineTo(0.18, 0.55); ctx.lineWidth = 0.07; ctx.strokeStyle = OL; ctx.stroke();
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(sx * (0.75 + i * 0.12), -0.3 + i * 0.28); ctx.lineTo(sx * (1.15 + i * 0.1), -0.15 + i * 0.3); ctx.lineTo(sx * (1.1 + i * 0.1), 0.12 + i * 0.3); ctx.lineTo(sx * (0.78 + i * 0.12), -0.02 + i * 0.28); ctx.closePath(); fillLine(ctx, shade(c.accent, i * 0.12), 0.05);
  }
  ctx.beginPath(); ctx.moveTo(-1.0, -0.22); ctx.bezierCurveTo(-1.0, -1.25, 1.0, -1.25, 1.0, -0.22); ctx.quadraticCurveTo(0, -0.38, -1.0, -0.22); ctx.closePath(); fillLine(ctx, c.accent);
  ctx.save(); ctx.translate(0, -1.05); ctx.rotate(-0.22);
  rr(ctx, -1.15, -0.17, 2.3, 0.34, 0.17); fillLine(ctx, '#d9a056', 0.06);
  ctx.strokeStyle = '#f5d7a0'; ctx.lineWidth = 0.05; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-0.85 + i * 0.42, 0.1); ctx.lineTo(-0.65 + i * 0.42, -0.1); ctx.stroke(); }
  ctx.restore();
}
function wizard(ctx, c) {
  // まほうつかいのぼうし：カップケーキの紙カップ＋クリーム＋さくらんぼ
  ctx.beginPath(); ctx.arc(0, 0.1, 0.9, 0, Math.PI * 2); fillLine(ctx, SKIN);
  eyes(ctx, 0.12, 0.32, 0.15);
  for (const sx of [-1, 1]) star(ctx, sx * 0.62, 0.42, 0.1, '#ffd34d');
  smile(ctx, 0.5, 0.18);
  ctx.beginPath(); ctx.moveTo(-1.25, -0.42); ctx.lineTo(-0.85, -1.05); ctx.lineTo(0.85, -1.05); ctx.lineTo(1.25, -0.42); ctx.quadraticCurveTo(0, -0.25, -1.25, -0.42); ctx.closePath(); fillLine(ctx, c.accent);
  ctx.strokeStyle = shade(c.accent, -0.25); ctx.lineWidth = 0.05; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 0.25, -1.03); ctx.lineTo(i * 0.34, -0.35); ctx.stroke(); }
  const layers = [[-1.05, 0.95], [-1.4, 0.72], [-1.72, 0.48]];
  for (const [y, w] of layers) { ctx.beginPath(); ctx.ellipse(0, y, w, 0.25, 0, 0, Math.PI * 2); fillLine(ctx, '#fff1f4', 0.05); }
  ctx.beginPath(); ctx.moveTo(-0.3, -1.85); ctx.quadraticCurveTo(0, -2.2, 0.3, -1.85); ctx.closePath(); fillLine(ctx, '#fff1f4', 0.05);
  ctx.beginPath(); ctx.moveTo(0, -2.15); ctx.quadraticCurveTo(0.1, -2.45, 0.28, -2.5); ctx.lineWidth = 0.05; ctx.strokeStyle = '#3a6b2a'; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -2.12, 0.17, 0, Math.PI * 2); fillLine(ctx, '#e0303a', 0.05);
  for (let i = 0; i < 6; i++) { ctx.fillStyle = ['#ff6b8a', '#6bc5ff', '#ffd34d'][i % 3]; ctx.fillRect(-0.6 + i * 0.22, -1.45 + (i % 2) * 0.12, 0.09, 0.04); }
}
function star(ctx, x, y, r, col) {
  ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } ctx.closePath(); ctx.fillStyle = col; ctx.fill();
}

// ---------- 胸のマーク（半径1の円の中） ----------
function badge(ctx, c) { ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); fillLine(ctx, shade(c.suit, 0.75), 0.1); }
function emCroissant(ctx, c) { badge(ctx, c); croissant(ctx, 0, 0.1, 0.95); }
function emBagel(ctx, c) { badge(ctx, c); bagel(ctx, 0, 0, 0.7); }
function emDonut(ctx, c) { badge(ctx, c); ctx.beginPath(); ctx.arc(0, 0, 0.7, 0, Math.PI * 2); ctx.arc(0, 0, 0.26, 0, Math.PI * 2, true); fillLine(ctx, '#e0a35a', 0.06); ctx.beginPath(); ctx.arc(0, -0.04, 0.5, Math.PI * 1.0, Math.PI * 2.0); ctx.lineWidth = 0.34; ctx.strokeStyle = c.cape; ctx.stroke(); }
function emPretzel(ctx, c) {
  badge(ctx, c); ctx.beginPath(); ctx.moveTo(-0.5, 0.55); ctx.bezierCurveTo(-1.0, -0.2, -0.4, -0.8, 0, -0.2); ctx.bezierCurveTo(0.4, -0.8, 1.0, -0.2, 0.5, 0.55); ctx.moveTo(-0.55, 0.25); ctx.lineTo(0.55, 0.55); ctx.moveTo(0.55, 0.25); ctx.lineTo(-0.55, 0.55);
  ctx.lineWidth = 0.26; ctx.strokeStyle = '#a85a22'; ctx.lineCap = 'round'; ctx.stroke();
}
function emWaffle(ctx, c) { badge(ctx, c); rr(ctx, -0.6, -0.6, 1.2, 1.2, 0.18); fillLine(ctx, '#e8b765', 0.06); ctx.beginPath(); for (let i = 1; i < 3; i++) { ctx.moveTo(-0.6 + i * 0.4, -0.6); ctx.lineTo(-0.6 + i * 0.4, 0.6); ctx.moveTo(-0.6, -0.6 + i * 0.4); ctx.lineTo(0.6, -0.6 + i * 0.4); } ctx.lineWidth = 0.08; ctx.strokeStyle = '#a0642a'; ctx.stroke(); }
function emBaguette(ctx, c) { badge(ctx, c); ctx.save(); ctx.rotate(-0.7); rr(ctx, -0.8, -0.24, 1.6, 0.48, 0.24); fillLine(ctx, '#d9a056', 0.06); ctx.strokeStyle = '#f5d7a0'; ctx.lineWidth = 0.07; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-0.5 + i * 0.4, 0.14); ctx.lineTo(-0.3 + i * 0.4, -0.14); ctx.stroke(); } ctx.restore(); }
function emCupcake(ctx, c) { badge(ctx, c); ctx.beginPath(); ctx.moveTo(-0.5, 0.0); ctx.lineTo(-0.35, 0.65); ctx.lineTo(0.35, 0.65); ctx.lineTo(0.5, 0.0); ctx.closePath(); fillLine(ctx, c.accent, 0.06); ctx.beginPath(); ctx.ellipse(0, -0.08, 0.6, 0.3, 0, 0, Math.PI * 2); fillLine(ctx, '#fff1f4', 0.06); ctx.beginPath(); ctx.arc(0, -0.45, 0.16, 0, Math.PI * 2); fillLine(ctx, '#e0303a', 0.05); }

// ---------- 胴のもよう。P(u,v) は胴の四角の中の位置（u: 左→右, v: 上→下, 0〜1） ----------
function line(ctx, pts, w, col) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }
function patArmor(ctx, P, c, S) { line(ctx, [P(0.12, 0.05), P(0.5, 0.55), P(0.88, 0.05)], S * 0.06, shade(c.suit, -0.3)); line(ctx, [P(0.08, 0.6), P(0.92, 0.6)], S * 0.05, shade(c.suit, 0.35)); }
function patNinja(ctx, P, c, S) { line(ctx, [P(0.15, 0.0), P(0.85, 0.75)], S * 0.09, shade(c.suit, 0.3)); line(ctx, [P(0.85, 0.0), P(0.3, 0.55)], S * 0.09, shade(c.suit, 0.3)); }
function patRobot(ctx, P, c, S) {
  line(ctx, [P(0.2, 0.15), P(0.8, 0.15), P(0.8, 0.55), P(0.2, 0.55), P(0.2, 0.15)], S * 0.035, shade(c.suit, -0.35));
  for (const [u, col] of [[0.35, '#ff5a5a'], [0.5, '#ffd34d'], [0.65, '#5ad1ff']]) { const p = P(u, 0.7); ctx.beginPath(); ctx.arc(p.x, p.y, S * 0.05, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); }
}
function patPilot(ctx, P, c, S) { line(ctx, [P(0.5, 0.05), P(0.5, 0.95)], S * 0.04, shade(c.suit, -0.35)); line(ctx, [P(0.05, 0.02), P(0.35, 0.25)], S * 0.1, '#f4ead8'); line(ctx, [P(0.95, 0.02), P(0.65, 0.25)], S * 0.1, '#f4ead8'); }
function patAstro(ctx, P, c, S) { const a = P(0.3, 0.55), b = P(0.7, 0.75); ctx.beginPath(); ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y)); ctx.fillStyle = c.accent; ctx.fill(); line(ctx, [P(0.0, 0.42), P(1, 0.42)], S * 0.06, c.cape); }
function patSamurai(ctx, P, c, S) { for (let i = 0; i < 4; i++) line(ctx, [P(0.05, 0.15 + i * 0.18), P(0.95, 0.15 + i * 0.18)], S * 0.04, shade(c.suit, 0.3)); }
function patWizard(ctx, P, c, S) { for (const [u, v] of [[0.25, 0.25], [0.72, 0.4], [0.35, 0.72], [0.8, 0.8]]) { const p = P(u, v); star(ctx, p.x, p.y, S * 0.07, '#ffd34d'); } }
