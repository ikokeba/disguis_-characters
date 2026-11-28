// マントの単体テスト：たれ下がる・肩が動くとついてくる・数がこわれない
import { Cape } from '../../js/cape.mjs';
let fail = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) fail++; };
const S = 100, cape = new Cape();
let a = { x: 300, y: 200 }, b = { x: 400, y: 200 };
for (let i = 0; i < 120; i++) cape.step(1 / 60, a, b, S);
const bottom = cape.p.slice(-cape.cols), by = bottom.reduce((s, q) => s + q.y, 0) / bottom.length;
ok(by > 200 + S * 1.8, `下にたれる（すその高さ ${by.toFixed(0)}）`);
ok(cape.p.every(q => Number.isFinite(q.x) && Number.isFinite(q.y)), '数がこわれない');
const bx0 = bottom.reduce((s, q) => s + q.x, 0) / bottom.length;
for (let i = 0; i < 20; i++) { a = { x: a.x + 6, y: a.y }; b = { x: b.x + 6, y: b.y }; cape.step(1 / 60, a, b, S); }
const bx1 = cape.p.slice(-cape.cols).reduce((s, q) => s + q.x, 0) / cape.cols;
ok(bx1 - bx0 < 60, `右に動いた直後は、すそがおくれて残る（${(bx1 - bx0).toFixed(0)}px）`);
for (let i = 0; i < 40; i++) cape.step(1 / 60, a, b, S);
const bx2 = cape.p.slice(-cape.cols).reduce((s, q) => s + q.x, 0) / cape.cols, mid = (a.x + b.x) / 2;
ok(Math.abs(bx2 - mid) < 60, `止まると、すそが体の下にもどる（ずれ ${(bx2 - mid).toFixed(0)}px）`);
cape.step(1 / 60, { x: 2000, y: 200 }, { x: 2100, y: 200 }, S);
ok(Math.abs(cape.p[cape.p.length - 1].x - 2100) < 200, '大きく飛んだら作り直す');
process.exit(fail ? 1 : 0);
