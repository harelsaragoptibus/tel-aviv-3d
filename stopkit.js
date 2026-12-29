// The bus shelter: a steel frame, panes that are glass, and a lit advertisement case with pictures made up for this map (no trade marks).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glassMat } from './balconies.js?v=142';
const tone = (g, c) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); const k = new THREE.Color(c), a = new Float32Array(q.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; };
const at = (w, h, d, x, y, z, c) => tone(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), c), pipe = (r, h, x, y, z, c, n = 10) => tone(new THREE.CylinderGeometry(r, r, h, n).translate(x, y + h / 2, z), c);
const ADS = 8;
function pictures() { // eight upright posters in one sheet, 4 x 2
  const W = 256, H = 400, c = document.createElement('canvas'); c.width = W * 4; c.height = H * 2; const x = c.getContext('2d'); const P = [
    () => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f7b267'); g.addColorStop(.55, '#f4845f'); g.addColorStop(.56, '#1d6a86'); g.addColorStop(1, '#0c3547'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = '#ffe9b8'; x.beginPath(); x.arc(W * .62, H * .42, 34, 0, 7); x.fill(); x.fillStyle = 'rgba(255,233,184,.35)'; for (let i = 0; i < 9; i++) x.fillRect(W * .62 - 30 + i * 2, H * .58 + i * 13, 60 - i * 4, 4); x.fillStyle = '#fff'; x.font = '800 44px Heebo, Arial'; x.fillText('הקיץ', W / 2, 62); x.font = '500 22px Heebo, Arial'; x.fillText('בחוץ', W / 2, 92); },
    () => { x.fillStyle = '#f3efe6'; x.fillRect(0, 0, W, H); x.fillStyle = '#e8792b'; x.beginPath(); x.arc(W / 2, H * .5, 84, 0, 7); x.fill(); x.fillStyle = '#f6a44d'; x.beginPath(); x.arc(W / 2, H * .5, 70, 0, 7); x.fill(); x.strokeStyle = '#fbe3bd'; x.lineWidth = 5; for (let i = 0; i < 10; i++) { x.beginPath(); x.moveTo(W / 2, H * .5); x.lineTo(W / 2 + Math.cos(i * .628) * 70, H * .5 + Math.sin(i * .628) * 70); x.stroke(); } x.fillStyle = '#26382a'; x.font = '800 38px Heebo, Arial'; x.fillText('סחוט טרי', W / 2, 74); },
    () => { x.fillStyle = '#1a1c2b'; x.fillRect(0, 0, W, H); const C = ['#e84855', '#f9dc5c', '#3185fc', '#efbcd5']; for (let i = 0; i < 15; i++) { x.fillStyle = C[i % 4]; x.fillRect(22 + (i % 5) * 44, 130 + Math.floor(i / 5) * 62 + (i * 37 % 23), 34, 30 + i * 29 % 40); } x.fillStyle = '#fff'; x.font = '800 40px Heebo, Arial'; x.fillText('ערב ג׳אז', W / 2, 78); },
    () => { x.fillStyle = '#d7e3dd'; x.fillRect(0, 0, W, H); x.strokeStyle = '#1f3d36'; x.lineWidth = 9; for (const q of [78, 178]) { x.beginPath(); x.arc(q, 270, 44, 0, 7); x.stroke(); } x.beginPath(); x.moveTo(78, 270); x.lineTo(108, 200); x.lineTo(160, 200); x.lineTo(178, 270); x.moveTo(108, 200); x.lineTo(132, 270); x.lineTo(160, 200); x.moveTo(132, 270); x.lineTo(78, 270); x.stroke(); x.fillStyle = '#1f3d36'; x.font = '800 40px Heebo, Arial'; x.fillText('העיר ברכיבה', W / 2, 92, W - 20); },
    () => { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#5b2a86'); g.addColorStop(1, '#e0567b'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.roundRect(78, 120, 100, 196, 14); x.fill(); x.fillStyle = '#3a1d58'; x.beginPath(); x.roundRect(86, 134, 84, 160, 6); x.fill(); x.fillStyle = '#fff'; x.font = '800 34px Heebo, Arial'; x.fillText('יותר קשר', W / 2, 76); },
    () => { x.fillStyle = '#c9b48f'; x.fillRect(0, 0, W, H); x.fillStyle = '#6a4a32'; x.beginPath(); x.ellipse(W / 2, 252, 78, 30, 0, 0, 7); x.fill(); x.fillStyle = '#f6f1e7'; x.beginPath(); x.moveTo(62, 200); x.lineTo(194, 200); x.lineTo(172, 286); x.lineTo(84, 286); x.fill(); x.fillStyle = '#3b2618'; x.beginPath(); x.ellipse(W / 2, 200, 66, 18, 0, 0, 7); x.fill(); x.font = '800 40px Heebo, Arial'; x.fillText('בוקר טוב', W / 2, 92); },
    () => { x.fillStyle = '#0f3d5c'; x.fillRect(0, 0, W, H); x.fillStyle = '#f2f0e6'; x.fillRect(40, 150, 176, 190); x.fillStyle = '#0f3d5c'; for (let i = 0; i < 12; i++) x.fillRect(56 + (i % 4) * 40, 170 + Math.floor(i / 4) * 54, 22, 32); x.fillStyle = '#f2c14e'; x.font = '800 38px Heebo, Arial'; x.fillText('בית פתוח', W / 2, 90); },
    () => { x.fillStyle = '#e9e5da'; x.fillRect(0, 0, W, H); for (let i = 0; i < 26; i++) { x.fillStyle = ['#3f7d4f', '#6aa35a', '#24583a'][i % 3]; x.beginPath(); x.ellipse(W / 2 + Math.cos(i * 2.4) * (18 + i * 2.4), 236 + Math.sin(i * 2.4) * (16 + i * 2.2), 24, 10, i * 2.4, 0, 7); x.fill(); } x.fillStyle = '#24583a'; x.font = '800 40px Heebo, Arial'; x.fillText('שוק ירוק', W / 2, 84); }];
  x.textAlign = 'center'; x.direction = 'rtl'; P.forEach((f, i) => { x.save(); x.translate((i % 4) * W, Math.floor(i / 4) * H); x.beginPath(); x.rect(0, 0, W, H); x.clip(); f(); x.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export function shelterKit(Lit, lowq) {
  const dk = 0x3c4246, ml = 0x596066, frame = mergeGeometries([
    at(4.3, .045, 1.7, 0, 2.575, -.1, 0x2f3539), at(4.3, .085, .05, 0, 2.50, .725, dk), at(4.3, .085, .05, 0, 2.50, -.925, dk), at(.05, .085, 1.7, -2.125, 2.50, -.1, dk), at(.05, .085, 1.7, 2.125, 2.50, -.1, dk), at(4.2, .012, 1.6, 0, 2.545, -.1, 0xc9ccca), at(3.4, .02, .07, 0, 2.527, .1, 0xf4f1e6), // roof sheet in its rim, the pale ceiling, a strip of light
    ...[[-2.05, -.85], [2.05, -.85], [-2.05, .6], [2.05, .6]].flatMap(([x, z]) => [pipe(.038, 2.53, x, .02, z, ml), at(.17, .025, .17, x, 0, z, ml), at(.05, .05, .12, x, 2.44, z + (z < 0 ? .06 : -.06), ml)]),
    at(4.1, .045, .045, 0, .40, -.85, ml), at(4.1, .045, .045, 0, 2.34, -.85, ml), at(.035, 1.92, .035, -.70, .42, -.85, ml), at(.035, 1.92, .035, .72, .42, -.85, ml), at(.035, .035, 1.4, -2.05, .40, -.12, ml), at(.035, .035, 1.4, -2.05, 2.34, -.12, ml),
    ...[0, 1, 2, 3].map((i) => at(2.3, .028, .078, -.7, .455, -.64 + i * .098, 0x8c6c4c)), ...[-1.7, .3].flatMap((x) => [at(.05, .44, .05, x, 0, -.5, ml), at(.05, .035, .38, x, .425, -.5, ml), at(.14, .02, .14, x, 0, -.5, ml)]), at(.03, .16, .34, -.7, .48, -.5, ml), // slats, legs, an arm rest
    at(1.18, 1.86, .11, 1.42, .46, -.82, 0x34393c), at(.5, .46, .08, 1.42, 0, -.82, 0x34393c), // the case of the poster and its foot
    pipe(.036, 3.3, 2.55, 0, .75, 0x8b9094), at(.62, .62, .03, 2.55, 2.75, .75, 0x1f6fb4), at(.4, .2, .034, 2.55, 3.0, .75, 0xf2f2ee), at(.5, .75, .03, 2.55, 1.9, .75, 0xf0e08a), at(.44, .02, .034, 2.55, 2.5, .75, 0x34393c), at(.44, .02, .034, 2.55, 2.38, .75, 0x34393c)]);
  // Recess the glass into the side posts, mullions and both rails.
  const glass = mergeGeometries([
    at(1.328, 1.92, .010, -1.375, .427, -.85, 0xd9ece8),
    at(1.398, 1.92, .010, .01, .427, -.85, 0xd9ece8),
    at(.010, 1.92, 1.398, -2.05, .427, -.125, 0xd9ece8)
  ]);
  const face = (z, ry) => { const g = new THREE.PlaneGeometry(1.04, 1.68); g.rotateY(ry); g.translate(1.42, 1.39, z); return g; }, ad = mergeGeometries([face(-.763, 0), face(-.877, Math.PI)]);
  const tex = pictures(), adMat = new Lit({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0, ...(lowq ? {} : { roughness: .12 }) }), panes = lowq ? new Lit({ color: 0xb9d0db, transparent: true, depthWrite: false, opacity: .35 }) : glassMat(Lit);
  const posters = Array.from({ length: ADS }, (_, k) => { const g = ad.clone(), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (k % 4 + .01 + u.getX(i) * .98) / 4, 1 - (Math.floor(k / 4) + .01 + (1 - u.getY(i)) * .98) / 2); return g; });
  // At street-block distance the roof, uprights and timetable case
  // provide the silhouette. One opaque batch replaces ten separate draws.
  const distant=mergeGeometries([
    at(4.3,.112,1.7,0,2.50,-.1,dk),
    ...[-2.05,2.05].map(x=>at(.076,2.5,.076,x,0,-.84,ml)),
    at(1.18,2.28,.12,1.42,0,-.82,0x607279)
  ]);
  return { frame, distant, glass, panes, posters, adMat, night(v) { adMat.emissiveIntensity = v * .85; }, pick: (p) => (Math.imul(Math.round(p.x) + 7919, 73856093) ^ Math.imul(Math.round(p.y), 19349663)) >>> 5 & 7 };
}
