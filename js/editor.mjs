// 関節の点（ボーン）を、指やマウスでドラッグして画像に合わせる画面
import { BONES, LINKS, HAND, FOOT, tip, templateBones, landmarkBones } from './skin.mjs';
const $ = id => document.getElementById(id);
const COLORS = { top: '#ff5a8a', chin: '#ff5a8a', rSh: '#ffb300', lSh: '#ffb300', rEl: '#43a047', lEl: '#43a047', rWr: '#1e88e5', lWr: '#1e88e5', rHip: '#8e24aa', lHip: '#8e24aa', rKn: '#00897b', lKn: '#00897b', rAn: '#6d4c41', lAn: '#6d4c41' };

export function editBones(img, bones, auto) {
  return new Promise(async resolve => {
    const cv = $('rigCv'), ctx = cv.getContext('2d'), box = $('rigStage');
    $('rig').hidden = false; $('rigMsg').textContent = '点を おいています…';
    let B = bones ? structuredClone(bones) : null, drag = null;
    const first = async () => {
      const lm = await auto();
      if (lm) { B = landmarkBones(lm, img.width, img.height); $('rigMsg').textContent = '体の点を自動で おきました。ずれている点を ドラッグして あわせてね'; }
      else { B = templateBones(img); $('rigMsg').textContent = '自動では 見つからなかったので、だいたいの場所に おきました。点を ドラッグして あわせてね'; }
      $('rigThick').value = B.thick || 1; draw();
    };

    // 画面に収まる大きさで表示（内部は画像と同じ画素数）
    const fit = () => {
      cv.width = img.width; cv.height = img.height;
      const r = box.getBoundingClientRect(), k = Math.min(r.width / img.width, r.height / img.height);
      cv.style.width = img.width * k + 'px'; cv.style.height = img.height * k + 'px'; draw();
    };
    const scale = () => img.width / cv.getBoundingClientRect().width;
    function draw() {
      if (!B) return;
      const s = scale(), dot = 13 * s;
      ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0);
      const sw = Math.hypot(B.lSh.x - B.rSh.x, B.lSh.y - B.rSh.y), k = B.thick || 1;
      // 切り取られる範囲（腕・脚の帯）をうすく見せる
      ctx.lineCap = 'round';
      for (const [a, b, kind] of [['rSh', 'rEl', 'arm'], ['rEl', 'rWr', 'arm', HAND], ['lSh', 'lEl', 'arm'], ['lEl', 'lWr', 'arm', HAND], ['rHip', 'rKn', 'leg'], ['rKn', 'rAn', 'leg', FOOT], ['lHip', 'lKn', 'leg'], ['lKn', 'lAn', 'leg', FOOT]].map(([a, b, kind, t]) => [B[a], t ? tip(B[a], B[b], t) : B[b], kind])) {
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineWidth = sw * (kind === 'arm' ? 0.45 : 0.6) * k; ctx.strokeStyle = 'rgba(30,136,229,.16)'; ctx.stroke();
      }
      for (const [a, b] of LINKS) { ctx.beginPath(); ctx.moveTo(B[a].x, B[a].y); ctx.lineTo(B[b].x, B[b].y); ctx.lineWidth = 4 * s; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.lineWidth = 2 * s; ctx.strokeStyle = '#2a2233'; ctx.stroke(); }
      ctx.font = `700 ${12 * s}px system-ui, sans-serif`; ctx.textAlign = 'center';
      for (const [key, label] of BONES) {
        const p = B[key]; ctx.beginPath(); ctx.arc(p.x, p.y, dot, 0, Math.PI * 2); ctx.fillStyle = COLORS[key]; ctx.fill(); ctx.lineWidth = 3 * s; ctx.strokeStyle = '#fff'; ctx.stroke();
        ctx.fillStyle = '#2a2233'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4 * s; ctx.strokeText(label, p.x, p.y - dot - 4 * s); ctx.fillText(label, p.x, p.y - dot - 4 * s);
      }
    }
    const pos = e => { const r = cv.getBoundingClientRect(), s = scale(); return { x: (e.clientX - r.left) * s, y: (e.clientY - r.top) * s }; };
    cv.onpointerdown = e => {
      const p = pos(e), s = scale(); let best = null, bd = 34 * s;
      for (const [key] of BONES) { const d = Math.hypot(B[key].x - p.x, B[key].y - p.y); if (d < bd) { bd = d; best = key; } }
      if (best) { drag = best; cv.setPointerCapture(e.pointerId); e.preventDefault(); }
    };
    cv.onpointermove = e => { if (!drag) return; const p = pos(e); B[drag] = { x: Math.max(0, Math.min(img.width, p.x)), y: Math.max(0, Math.min(img.height, p.y)) }; draw(); };
    cv.onpointerup = cv.onpointercancel = () => { drag = null; };
    $('rigThick').oninput = e => { B.thick = +e.target.value; draw(); };
    $('rigAuto').onclick = first;
    const done = v => { $('rig').hidden = true; removeEventListener('resize', fit); resolve(v); };
    $('rigDone').onclick = () => done(B);
    $('rigCancel').onclick = () => done(null);
    addEventListener('resize', fit);
    cv.width = img.width; cv.height = img.height; await new Promise(r => requestAnimationFrame(r)); fit();
    if (!B) await first(); else $('rigMsg').textContent = '点を ドラッグして、画像の 関節に あわせてね';
    $('rigThick').value = B.thick || 1; draw();
  });
}
