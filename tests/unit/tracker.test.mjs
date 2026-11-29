// 追いかけ・ぶれ止め・横向きの単体テスト（人工の骨格データ）
import { Tracker, OneEuro, buildRig } from '../../js/rig.mjs';
let fail = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) fail++; };
// 正面を向いて立っている人の33点（中心 cx、肩幅 w、正規化座標）
function person(cx, w = 0.12, cy = 0.3) {
  const lm = Array.from({ length: 33 }, () => ({ x: cx, y: cy, visibility: 1 }));
  const set = (i, x, y) => { lm[i] = { x, y, visibility: 1 }; };
  set(0, cx, cy - 0.12); set(2, cx + w * 0.15, cy - 0.14); set(5, cx - w * 0.15, cy - 0.14); set(7, cx + w * 0.3, cy - 0.12); set(8, cx - w * 0.3, cy - 0.12);
  set(11, cx + w / 2, cy); set(12, cx - w / 2, cy); set(13, cx + w * 0.7, cy + 0.12); set(14, cx - w * 0.7, cy + 0.12); set(15, cx + w * 0.7, cy + 0.24); set(16, cx - w * 0.7, cy + 0.24);
  set(23, cx + w * 0.3, cy + 0.25); set(24, cx - w * 0.3, cy + 0.25); set(25, cx + w * 0.3, cy + 0.4); set(26, cx - w * 0.3, cy + 0.4); set(27, cx + w * 0.3, cy + 0.55); set(28, cx - w * 0.3, cy + 0.55);
  return lm;
}
const RED = [220, 40, 40], BLUE = [40, 60, 220];

// 1) 2人がすれちがう：服の色と動きの予測で、番号が入れかわらない
let tr = new Tracker(6), t = 0;
for (let k = 0; k <= 40; k++) { t += 33; const u = k / 40; tr.update([person(0.25 + 0.5 * u), person(0.75 - 0.5 * u)], t, [RED, BLUE]); }
const red = tr.tracks.find(x => Math.abs(x.color[0] - 220) < 30), blue = tr.tracks.find(x => Math.abs(x.color[2] - 220) < 30);
ok(tr.tracks.length === 2 && red.slot === 0 && blue.slot === 1 && red.c.x > 0.7 && blue.c.x < 0.3, `すれちがっても番号はそのまま（赤=${red.slot + 1}番 右へ／青=${blue.slot + 1}番 左へ）`);

// 2) 一度画面から消えて 1.5 秒後にもどる → 同じ番号
tr = new Tracker(6); t = 0;
for (let k = 0; k < 10; k++) { t += 33; tr.update([person(0.3), person(0.7)], t, [RED, BLUE]); }
for (let k = 0; k < 45; k++) { t += 33; tr.update([person(0.3)], t, [RED]); }
for (let k = 0; k < 5; k++) { t += 33; tr.update([person(0.3), person(0.72)], t, [RED, BLUE]); }
ok(tr.visible(t).map(x => x.slot).sort().join() === '0,1' && tr.tracks.length === 2, '見えなくなっても 3 秒以内にもどれば同じ番号');

// 3) 新しい人は、あいている一番小さい番号
tr = new Tracker(6); t = 0;
tr.update([person(0.8)], t += 33, [BLUE]); tr.update([person(0.8), person(0.2)], t += 33, [BLUE, RED]);
ok(tr.tracks.find(x => x.c.x < 0.5).slot === 1, '左にあとから来た人は 2番（左から順ではない）');

// 4) 1€フィルタ：止まっているときのぶれは小さく、速い動きにはついていく
const f = new OneEuro(); let tt = 0, maxDev = 0;
for (let k = 0; k < 120; k++) { tt += 33; const v = f.filter(0.5 + (k % 2 ? 0.01 : -0.01), tt); if (k > 30) maxDev = Math.max(maxDev, Math.abs(v - 0.5)); }
ok(maxDev < 0.004, `止まっているときのぶれ ±0.01 → ±${maxDev.toFixed(4)}`);
const g = new OneEuro(); tt = 0; let v = 0; for (let k = 0; k < 10; k++) { tt += 33; v = g.filter(k * 0.05, tt); }
ok(0.45 - v < 0.08, `速い動き（1.5/秒）でも遅れは少ない（おくれ ${(0.45 - v).toFixed(3)}）`);

// 5) 横向き：肩幅がせまくなっても、体の大きさ S は胴の長さから保たれる
const front = buildRig(person(0.5), 1000, 1000), side = buildRig(person(0.5, 0.03), 1000, 1000);
ok(side.S > front.S * 0.6 && Math.hypot(side.lSh.x - side.rSh.x, side.lSh.y - side.rSh.y) >= side.S * 0.79, `横向きでも細くならない（正面 S=${front.S.toFixed(0)}、横 S=${side.S.toFixed(0)}）`);
process.exit(fail ? 1 : 0);
