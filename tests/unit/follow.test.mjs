// 点合わせの単体テスト：となりがついてくる・固定した点は動かない・左右が入れかわらない
globalThis.document = undefined;
const { followMove } = await import('../../js/editor.mjs');
let fail = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) fail++; };
const P = (x, y) => ({ x, y });
const B = { top: P(100, 0), chin: P(100, 40), rSh: P(80, 50), lSh: P(120, 50), rEl: P(50, 50), lEl: P(150, 50), rWr: P(20, 50), lWr: P(180, 50), rHip: P(90, 110), lHip: P(110, 110), rKn: P(90, 150), lKn: P(110, 150), rAn: P(90, 190), lAn: P(110, 190) };
let r = followMove(B, 'rEl', P(50, 70));
ok(r.rEl.y === 70 && r.rWr.y === 60 && r.rSh.y === 60, 'ひじを下げると、手首と肩が半分ついてくる');
ok(Math.abs(r.lSh.y - 55) < 1e-9 && r.lHip.y === 110, '2つ先は4分の1、3つ先は動かない');
r = followMove(B, 'rEl', P(50, 70), new Set(['rWr']));
ok(r.rWr.y === 50, '固定した点は動かない');
r = followMove(B, 'rKn', P(140, 150));
ok(r.rKn.x < r.lKn.x, '右ひざを左へ動かしても、左右が入れかわらない');
r = followMove(B, 'top', P(100, 60));
ok(r.top.y < r.chin.y, 'あたまの上は、あごより上のまま');
process.exit(fail ? 1 : 0);
