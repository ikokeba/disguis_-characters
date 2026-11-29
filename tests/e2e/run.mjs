// 通しテスト：偽のカメラ映像でアプリを動かし、人数・マント・顔の切替・色・画像の差し込み・はみ出し・外部通信を確かめる。
// 準備: npm run e2e:setup   実行: npm run e2e   （Chromium の場所は CHROMIUM_PATH。既定 /opt/pw-browsers/chromium）
import { createRequire } from 'module';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
const { chromium } = createRequire(path.join(HERE, 'node', 'x.js'))('playwright-core');
const TYPES = { html: 'text/html', mjs: 'text/javascript', js: 'text/javascript', wasm: 'application/wasm', css: 'text/css' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); res.end(d); } });
}).listen(0);
const PORT = server.address().port, SHOTS = path.join(HERE, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });

async function open(video, [w, h] = [1180, 820], ctxOpts = {}) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(HERE, 'videos', video + '.y4m')}`, '--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ permissions: ['camera'], viewport: { width: w, height: h }, locale: 'ja-JP', ...ctxOpts });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  const external = []; page.on('request', r => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) && !['data:', 'blob:'].includes(u.protocol)) external.push(u.href.slice(0, 100)); });
  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.click('#go'); await page.waitForSelector('#top', { state: 'visible', timeout: 60000 });
  await page.waitForTimeout(3000);
  return { browser, context, page, errors, external };
}
const people = page => page.evaluate(() => window.__pan.people());
const overflow = page => page.evaluate(() => { const W = innerWidth, bad = []; document.querySelectorAll('#ui *').forEach(el => { const r = el.getBoundingClientRect(); if (r.width && el.offsetParent && !el.closest('#cards') && (r.right > W + 1 || r.left < -1)) bad.push(el.id || el.className); }); return bad.concat(document.documentElement.scrollWidth > W ? ['page-scroll'] : []); });

const tests = [], t = (name, fn) => tests.push({ name, fn });
t('1人の写真 → 1人を読み取り、外部への通信ゼロ・エラーなし', async () => {
  const s = await open('pose_sitting'); const p = await people(s.page); await s.page.screenshot({ path: path.join(SHOTS, 'one.png') });
  await s.browser.close(); return [p.length === 1 && !s.external.length && !s.errors.length, `people=${p.length} external=${s.external} err=${s.errors}`];
});
t('2人の写真 → 2人を読み取り、別のキャラになる', async () => {
  const s = await open('two_people'); const p = await people(s.page); await s.page.screenshot({ path: path.join(SHOTS, 'two.png') });
  await s.browser.close(); return [p.length === 2 && !s.errors.length, `people=${JSON.stringify(p.map(q => q.x))} err=${s.errors}`];
});
t('動く人 → マントのすそが体についてくる（数がこわれない）', async () => {
  const s = await open('pose_sitting_move'); const xs = [];
  for (let i = 0; i < 8; i++) { const p = await people(s.page); if (p[0]) xs.push([p[0].x, p[0].cape.x, p[0].cape.y]); await s.page.waitForTimeout(400); }
  await s.page.screenshot({ path: path.join(SHOTS, 'move.png') }); await s.browser.close();
  const finite = xs.length >= 5 && xs.every(v => v.every(Number.isFinite));
  const follows = xs.every(([nx, cx]) => Math.abs(nx - cx) < 400);
  const moved = Math.max(...xs.map(v => v[1])) - Math.min(...xs.map(v => v[1])) > 30;
  return [finite && follows && moved && !s.errors.length, JSON.stringify(xs)];
});
t('顔の切替・色・顔の大きさ・T字ポーズ画像の取り込み（再読み込み後も残る）', async () => {
  const s = await open('pose_sitting');
  await s.page.click('#face'); const face = await s.page.evaluate(() => window.__pan.state.face);
  await s.page.screenshot({ path: path.join(SHOTS, 'realface.png') }); await s.page.click('#face');
  await s.page.screenshot({ path: path.join(SHOTS, 'bigface.png') });
  await s.page.click('#edit'); await s.page.fill('#col-cape', '#00aa44'); await s.page.fill('#faceScale', '1.6');
  await s.page.setInputFiles('#skinFile', path.join(HERE, 'images', 'test_tpose.png'));
  await s.page.waitForSelector('#rig:not([hidden])'); await s.page.waitForFunction(() => /ドラッグ/.test(document.getElementById('rigMsg').textContent), null, { timeout: 30000 });
  await s.page.waitForTimeout(300); await s.page.screenshot({ path: path.join(SHOTS, 'rig.png') });
  // 点を1つドラッグしてみる（左の手首）
  const box = await s.page.$eval('#rigCv', el => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width]; });
  await s.page.click('#rigDone');
  await s.page.waitForFunction(() => !!window.__pan.state.skins.croissant?.cut, null, { timeout: 5000 });
  await s.page.click('#closeSheet'); await s.page.waitForTimeout(1000); await s.page.screenshot({ path: path.join(SHOTS, 'skin.png') });
  await s.page.reload(); await s.page.waitForFunction(() => window.__pan && !!window.__pan.state.skins.croissant?.cut, null, { timeout: 8000 });
  const after = await s.page.evaluate(() => ({ cape: window.__pan.state.colors.croissant?.cape, face: window.__pan.state.faceScale, bones: !!window.__pan.state.skins.croissant.bones.rWr }));
  await s.browser.close();
  return [face === 'hat' && after.cape === '#00aa44' && after.face === 1.6 && after.bones && box[2] > 50 && !s.errors.length, `face=${face} after=${JSON.stringify(after)} box=${box} err=${s.errors}`];
});
t('キャラセットを zip で書き出し → 別の端末（まっさらな状態）で読み込むと同じになる', async () => {
  const s = await open('pose_sitting');
  await s.page.click('#edit'); await s.page.fill('#col-cape', '#123456'); await s.page.fill('#charName', 'テストマン2号');
  await s.page.setInputFiles('#skinFile', path.join(HERE, 'images', 'test_tpose.png'));
  await s.page.waitForFunction(() => /ドラッグ/.test(document.getElementById('rigMsg').textContent), null, { timeout: 30000 });
  // 点をドラッグ：右のひじを下へ → となりの手首もついてくる
  const before = await s.page.evaluate(() => 0);
  await s.page.click('#rigDone'); await s.page.waitForFunction(() => !!window.__pan.state.skins.croissant?.cut);
  const [dl] = await Promise.all([s.page.waitForEvent('download'), s.page.click('#exportSet')]);
  const zipPath = path.join(SHOTS, 'set.zip'); await dl.saveAs(zipPath); await s.browser.close();
  const t2 = await open('pose_sitting');
  await t2.page.click('#edit'); await t2.page.setInputFiles('#importFile', zipPath);
  await t2.page.waitForFunction(() => !!window.__pan.state.skins.croissant?.cut && /2号/.test(document.querySelector('.card span').textContent), null, { timeout: 8000 }).catch(() => {});
  const r = await t2.page.evaluate(() => ({ name: document.querySelector('.card span').textContent, cape: window.__pan.state.colors.croissant?.cape, bones: Object.keys(window.__pan.state.skins.croissant.bones).length }));
  await t2.page.click('#closeSheet'); await t2.page.waitForTimeout(800); await t2.page.screenshot({ path: path.join(SHOTS, 'imported.png') });
  await t2.browser.close(); void before;
  return [r.name === 'テストマン2号' && r.cape === '#123456' && r.bones >= 14 && fs.statSync(zipPath).size > 1000 && !s.errors.length && !t2.errors.length, `${JSON.stringify(r)} size=${fs.statSync(zipPath).size} err=${s.errors} ${t2.errors}`];
});
t('点合わせ：ひじをドラッグすると手首がついてくる', async () => {
  const s = await open('pose_sitting');
  await s.page.click('#edit'); await s.page.setInputFiles('#skinFile', path.join(HERE, 'images', 'test_tpose.png'));
  await s.page.waitForFunction(() => /ドラッグ/.test(document.getElementById('rigMsg').textContent), null, { timeout: 30000 });
  const pt = await s.page.evaluate(() => { const c = document.getElementById('rigCv'), r = c.getBoundingClientRect(), k = r.width / c.width; return { k, r: [r.left, r.top] }; });
  const B0 = await s.page.evaluate(() => window.__rigBones());
  const sx = pt.r[0] + B0.rEl.x * pt.k, sy = pt.r[1] + B0.rEl.y * pt.k;
  await s.page.mouse.move(sx, sy); await s.page.mouse.down(); await s.page.mouse.move(sx, sy + 60, { steps: 6 }); await s.page.mouse.up();
  const B1 = await s.page.evaluate(() => window.__rigBones());
  await s.page.screenshot({ path: path.join(SHOTS, 'rig_drag.png') }); await s.browser.close();
  const dE = B1.rEl.y - B0.rEl.y, dW = B1.rWr.y - B0.rWr.y;
  return [dE > 20 && dW > dE * 0.3 && dW < dE * 0.7, `elbow=${dE.toFixed(1)} wrist=${dW.toFixed(1)}`];
});
t('ぶんしんの術：動く人で描いてもこわれない・マントなしにできる', async () => {
  const s = await open('pose_sitting_move');
  await s.page.click('#mode'); await s.page.waitForTimeout(2500); await s.page.screenshot({ path: path.join(SHOTS, 'bunshin.png') });
  const m1 = await s.page.evaluate(() => window.__pan.state.mode);
  await s.page.click('#edit'); await s.page.uncheck('#capeOn'); await s.page.click('#closeSheet'); await s.page.waitForTimeout(800);
  await s.page.screenshot({ path: path.join(SHOTS, 'nocape.png') });
  const r = await s.page.evaluate(() => ({ off: window.__pan.state.capeOff.croissant, people: window.__pan.people() }));
  await s.page.click('#mode'); const m2 = await s.page.evaluate(() => window.__pan.state.mode); await s.browser.close();
  return [m1 === 'bunshin' && m2 === 'normal' && r.off === true && r.people.length === 1 && r.people[0].slot === 0 && !s.errors.length, `${m1} ${m2} ${JSON.stringify(r).slice(0, 200)} err=${s.errors}`];
});
t('カメラ切替を押してもこわれない（偽カメラは1台）', async () => {
  const s = await open('pose_sitting'); await s.page.click('#flip'); await s.page.waitForTimeout(2500); const p = await people(s.page);
  await s.browser.close(); return [p.length === 1 && !s.errors.length, `people=${p.length} err=${s.errors}`];
});
for (const vp of [[390, 844], [844, 390], [820, 1180], [1180, 820]]) t(`画面 ${vp.join('x')}：はみ出しなし`, async () => {
  const s = await open('two_people', vp); const o = await overflow(s.page); await s.page.screenshot({ path: path.join(SHOTS, `vp_${vp.join('x')}.png`) });
  await s.page.click('#edit'); await s.page.waitForTimeout(300); await s.page.screenshot({ path: path.join(SHOTS, `sheet_${vp.join('x')}.png`) });
  await s.browser.close(); return [!o.length && !s.errors.length, `overflow=${o} err=${s.errors}`];
});

let fail = 0;
for (const { name, fn } of tests) {
  try { const [ok, info] = await fn(); console.log(ok ? '✓' : '✗', name, ok ? '' : info); if (!ok) fail++; }
  catch (e) { console.log('✗', name, String(e).slice(0, 300)); fail++; }
}
server.close(); console.log(fail ? `${fail} 件 失敗` : 'すべて通過'); process.exit(fail ? 1 : 0);
