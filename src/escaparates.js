/* La calle de los trenes: un calendario de Adviento. Un niño pasea de la mano de su madre por una calle nevada y se para a
   mirar los trenes de los escaparates: uno por día, y en cada uno una escena de la historia (esc-escenas.js). El paseo va solo y la cámara va detrás del niño. Al pinchar un escaparate se entra en él y se recorre con la
   cámara de mapa (esc-vista.js). Dos escenas con la misma cámara: la calle y lo que hay dentro de los escaparates, con su
   propia luz (ahí van también el cristal y la nieve que cae). Sin servidor: las marcas salen de esc-marcas.js. */
import {TEX_TERR} from './esc-real.js';
import {ULZ} from './esc-luz.js';
import {preparaSombras, sombras, olvida} from './esc-sombra.js';
import {LDEN, sube1, subeTodas, compacta} from './esc-ligero.js';
import {Ritmo} from './esc-ritmo.js';
import {nivela, espera, enciende, todas} from './esc-nivel.js';
import {TIPOS, TREN_DE} from './esc-trenes.js';
import {haceJuguetes} from './esc-juguetes.js';
import {THREE, QS, coarse, LOWQ, REDUCED, CUT, lerp, clamp, sstep, tick, canvasTex, dotTex, puffTex, drawAd, hostOf, AD_W, AD_H, AD_BG, logoURL, loadImg, BX, BOMB_KPX} from './kit.js';
import {Post} from './esc-post.js';
import {Vista, FOVD} from './esc-vista.js';
import {Mundo} from './esc-mundos.js';
import {TEMAS} from './esc-dias.js';
import './esc-vida.js';
import {calientaFiguras} from './esc-figuras.js';
import {MAPS} from './esc-vias.js';
import {techoDe} from './esc-techo.js';
import {portalRT, hacePortal, tamañoPortal, ponPortal, seVePortal} from './esc-portal.js';
import {Local, Huellas, nevada, rotuloTex, rotuloFondo, papelTex, S, PASO, VX, VY0, VY1} from './esc-calle.js';
import {N, DIAS, estado, previa as previaDe, pedido, falta, tope} from './esc-historia.js';
import {Escenas, ROPAS, REPARTO} from './esc-escenas.js';
import {Figura} from './esc-gente.js';
import {cargaGente, VIDRIO} from './esc-cara.js';
import {cargaPersonas, LUZP} from './esc-persona.js';
import {Barrio, PER} from './esc-barrio.js';
import {cargaBloque, materiales, U as UB} from './esc-bloque.js';
import {juntar, separa} from './esc-geo.js';
import {marcasEsc, pedirTexto, cleanText, cleanUrl, isoDay, sitioDe, ESC as NESC} from './esc-eco.js';
import CFG from '../config.js';
import {VENTA, V as VPASEO, VTOP, Tren} from './esc-tren.js';
import {TIENDA, enlaceTienda, tagOk, AVISO} from './esc-tienda.js';
import {CONTACTO, PRECIO_ROTULO, PRECIO_VAGON, MARCAS} from './esc-marcas.js';
import {queToca, nubeChispas, fugaces} from './esc-toques.js';
import {tocaNieve, sacude, llama, tintin, brilla, fugaz, silbaTren} from './musica.js';
import {au, prepAu, pasos, setCerca, setSonido, sonidoOn, bells, whistle, chime, silencio, campana, suave, viento, clac, chuf, trenSuena, volumen, pista as cancion, otraPista, onPista, oyeTren, callaTren, motor, calientaSonido} from './musica.js';
clearTimeout(window.__boot);

const $ = id => document.getElementById(id), canvas = $('c'), DEBUG = QS.has('debug');
document.body.classList.toggle('lowq', LOWQ); document.body.classList.add('espera');
const K = .88, TILT = .13, mod = (a, n) => ((a % n) + n) % n;   // escala e inclinación de las maquetas
/* en qué punto del calendario estamos: por la fecha o, fuera de temporada o con ?dia=, en vista previa */
const store = {get(k) {try {return localStorage.getItem(k)} catch (e) {return null}}, set(k, v) {try {localStorage.setItem(k, v)} catch (e) {}}};
/* modo pruebas (vista previa de un día, ?dia=N, #dia-N; los 24 a la vez, ?todos, #todos): en este ordenador, en el artifact de revisión (ADVX_PRUEBAS)
   y en la web publicada solo por su dirección propia, /pruebas (vercel.json la sirve con la misma página). En la portada manda el reloj:
   antes del 1 de diciembre todo está tapado. ?publico lo simula en local */
const EN_PRUEBAS = /\/pruebas\/?$/.test(location.pathname);
const PRUEBAS = !/[?&]publico\b/.test(location.search) && (EN_PRUEBAS || window.ADVX_PRUEBAS === true || location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\]|[\w-]+\.(local|test|localhost))$/.test(location.hostname));
const PEDIDO = PRUEBAS ? pedido(location.search, location.hash) : 0, TODOS = {...previaDe(N), todos: true}; let CAL = PEDIDO ? previaDe(PEDIDO) : estado(); if (PRUEBAS && (/[?&]todos\b/.test(location.search) || location.hash === '#todos' || (!CAL.temporada && store.get('advx-esc-todos') === '1'))) CAL = TODOS; else if (PRUEBAS && !CAL.temporada) CAL = previaDe(1);

/* ================= motor ================= */
const renderer = new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance', stencil: false});
/* el lienzo va a los píxeles de la pantalla (con un tope de 3,2 millones en el móvil y 5 en ordenador) y la escena, a una parte (post.esc, en ESCS):
   el último paso la sube con nitidez */
const MAXPR = (d => Math.max(1, Math.min(d, coarse ? 3 : 2, Math.sqrt((coarse ? 3.2e6 : 5e6) / Math.max(1, innerWidth * innerHeight)))))(devicePixelRatio || 1); let dynPR = MAXPR, nativo = null;
const ESCS = []; function escalones() {ESCS.length = 0; const hi = Math.min(1, (coarse ? 2.75 : 2) / dynPR), lo = Math.min(hi, (coarse ? 1.2 : .72) / dynPR); for (let e = hi; e > lo * 1.03; e /= 1.1) ESCS.push(e); ESCS.push(lo)} escalones();
const escDe = pr => {let k = 0; while (k < ESCS.length - 1 && ESCS[k] * dynPR > pr + .02) k++; return k}; let escN = escDe(coarse ? 1.8 : 1.5);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = !LOWQ; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = true; renderer.autoClear = false; renderer.debug.checkShaderErrors = DEBUG;
const calle = new THREE.Scene(), dentro = new THREE.Scene(); calle.fog = new THREE.Fog(new THREE.Color(.040, .037, .043), 220, 1700); dentro.fog = new THREE.Fog('#b9c6e0', 5000, 6000); renderer.setClearColor('#07080c', 1);
const camera = new THREE.PerspectiveCamera(48, 1, 2, 2600); let ENV = null;
/* el reflejo del entorno es caro: solo lo llevan el metal y lo barnizado */
function reflejos(root, k) {root.traverse(o => {for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial && !m.envMap && (m.metalness > .3 || m.roughness < .36 || (m.isMeshPhysicalMaterial && m.clearcoat > 0))) {m.envMap = ENV; m.envMapIntensity = k; m.needsUpdate = true}})}
{const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({color: 0x161826, side: THREE.BackSide}))); for (const [x, y, z, c, r] of [[-30, 20, 10, [9, 5, 2], 8], [20, 30, 20, [5, 4, 3], 9], [0, 5, 40, [2, 2, 3], 10], [30, 8, -12, [1.5, 2, 5], 6]]) {const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8), new THREE.MeshBasicMaterial({color: new THREE.Color(...c)})); m.position.set(x, y, z); es.add(m)} const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(es, .03).texture; pm.dispose(); ENV = t}
// luz de la calle: luna fría y, por cada escaparate cercano, una luz cálida
const hemiC = new THREE.HemisphereLight(0x8d96b8, 0x7a6a5c, .22); calle.add(hemiC); const luna = new THREE.DirectionalLight(0xbccaff, .12); luna.position.set(160, 300, 220); calle.add(luna);
const calor = [0, 1].map(() => {const l = new THREE.PointLight(0xffb066, 0, 420, 1.3); calle.add(l); return l}), farol = new THREE.PointLight(0xffb870, LOWQ ? 420 : 800, 280, 1.5); calle.add(farol);
/* relleno suave desde la cámara, solo en las escenas, para que las caras no se queden a oscuras */
const relleno = new THREE.DirectionalLight(0xffe6d2, 0); calle.add(relleno, relleno.target);
/* la luz del escaparate más cercano: la única que da sombra en la calle */
const vent = new THREE.SpotLight(0xffbb7a, 0, 640, .98, .9, 1.22); if (!LOWQ) {vent.castShadow = true; vent.shadow.autoUpdate = false; vent.shadow.mapSize.set(1024, 1024); vent.shadow.camera.near = 60; vent.shadow.camera.far = 480; vent.shadow.bias = -.0008; vent.shadow.normalBias = .7; vent.shadow.radius = 5; calle.add(vent, vent.target)}
// luz de dentro: foco cálido con sombras sobre la maqueta que se mira, y relleno azul
/* el faro de la máquina alumbra la vía por delante */
const faV = new THREE.Vector3(); function faro(m) {const F = ULZ.faP.value; if (!m || !m.tren || !m.g.visible) {F.w = 0; return} const c = m.tren.cars[0], l = c.userData.lamp; c.updateWorldMatrix(true, false); faV.set(l ? l.x : 4.6, l ? l.y : 2.6, 0); c.localToWorld(faV); const n = m.tema && m.tema.noche; F.set(faV.x, faV.y, faV.z, (n ? 3.4 : 1.1) * (m.tren.luz ? 1 : 0)); ULZ.faD.value.set(1, -.11, 0).transformDirection(c.matrixWorld)}
/* luz de las maquetas: en la calle, la del escaparate; dentro, la de cada día (sol bajo, luna o ventisca) */
const ESCAP = {c: new THREE.Color(0xffdcb4), k: 2.1, hs: new THREE.Color(0x9fb2dc), hg: new THREE.Color(0x6f6a6e), hk: .5, lz: 1, ev: 1}, ASol = new THREE.Vector3(-46, 90, 118); let aN = -1;
function ambienta(m, md, dt) {const S = m && m.sol || ESCAP, n = m && m.sol && m.tema && m.tema.noche || m && m.sol && m.sol.k < 1 ? .55 : 0, q = Math.max(md, E.st === 'mira' || E.st === 'escena' || E.st === 'dentro' ? n : 0), k = aN === E.k || FAST ? 1 - Math.exp(-dt * 6) : 1; aN = E.k; foco.color.copy(ESCAP.c).lerp(S.c, q); hemiD.color.copy(ESCAP.hs).lerp(S.hs, q); hemiD.groundColor.copy(ESCAP.hg).lerp(S.hg, q); foco.intensity += (lerp(ESCAP.k, S.k, q) - foco.intensity) * k; hemiD.intensity += (lerp(ESCAP.hk, S.hk, q) + contraL * (S.k < 1 ? .4 : .7) - hemiD.intensity) * k; ULZ.lzK.value = lerp(ESCAP.lz, S.lz, q); if (LOWQ) {LDEN.dl.value.copy(foco.position).sub(foco.target.position).normalize(); LDEN.dlc.value.copy(foco.color).multiplyScalar(foco.intensity); LDEN.hs.value.copy(hemiD.color).multiplyScalar(hemiD.intensity); LDEN.hg.value.copy(hemiD.groundColor).multiplyScalar(hemiD.intensity)} if (post) post.u.ev.value = lerp(1, S.ev, q); ASol.set(lerp(-46, -82, md), lerp(90, 64, md), lerp(118, 78, md))}
let contraL = 0; const hemiD = new THREE.HemisphereLight(0x9fb2dc, 0x6f6a6e, .5); dentro.add(hemiD); const foco = new THREE.DirectionalLight(0xffdcb4, 2.1); foco.castShadow = !LOWQ; foco.shadow.autoUpdate = false; foco.shadow.mapSize.set(2048, 2048); Object.assign(foco.shadow.camera, {left: -104, right: 104, top: 88, bottom: -70, near: 1, far: 330}); foco.shadow.bias = -.0005; foco.shadow.normalBias = .2; dentro.add(foco, foco.target);
const post = new Post(renderer, {alto: !LOWQ}), portrait = () => camera.aspect < .8; post.esc = ESCS[escN];
/* lo que se ve del niño desde dentro: una foto de la calle que se pinta en el cristal solo cuando se mira hacia él */
if (LOWQ) enciende();
let verCalle = true, verPortal = false, frioN = -1, fr = 0, ssrOk = false;
function draw() {
  fr++; if (renderer.shadowMap.enabled && fr % (E.st === 'paseo' || E.st === 'inicio' ? 12 : 3) === 1) foco.shadow.needsUpdate = true; if (vent.castShadow) vent.shadow.needsUpdate = vent.intensity > 1 && (E.st === 'escena' || fr % 2 === 0);
  /* la calle vista desde dentro se dibuja una vez al entrar (en pleno corte), para que no dé un tirón la primera vez que se gira hacia el cristal */
  const previaP = listo && frioN === -1 && E.st === 'inicio' && portal && !document.hidden, frio = previaP || LOWQ && !verCalle && !verPortal && E.st === 'dentro' && frioN !== E.n; if (frio) frioN = previaP ? -2 : E.n; if (previaP) {portal.visible = true; portal.frustumCulled = false; requestAnimationFrame(() => {portal.frustumCulled = true})}
  if (verPortal || frio) {const ex = renderer.toneMapping, mP = MU.get(E.k); ponPortal(camera, mP && mP.bruma, mP && mP.tema && mP.tema.noche, post ? post.rt.width : vw * dynPR, post ? post.rt.height : vh * dynPR); locs.forEach(l => {l.g.visible = false}); lejos.forEach(l => {l.g.visible = false}); renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(portalRT); renderer.clear(); renderer.render(calle, camera); renderer.setRenderTarget(null); renderer.toneMapping = ex}
  BOMB_KPX.value = kpx() * (post ? post.esc : 1); if (barrio && (verCalle || verPortal)) {barrio.bloques.recorta(camera); for (const f of [nino, madre, ...ESCN.ext]) if (f && f.ca && f.ca.ve) f.ca.ve(camera.position)} const L = verCalle ? [calle, dentro] : [dentro]; if (LOWQ) {const V = [...MU.values()].filter(m => m.g.visible), m = MU.get(E.k); for (const q of V) if (q.niv) nivela(q.niv, camera, Math.min(post.rt.height, vh * 1.8) * .5 * camera.projectionMatrix.elements[5]); sombras(renderer, V, E.st === 'dentro' || E.st === 'mira' || E.st === 'escena' || E.st === 'llega' ? m && m.g.visible && SOLQ.tren ? m : null : null)} if (post) {if (post.alto) {UB.sC.value = post.half.texture; UB.sZ.value = post.ln.texture; UB.sOn.value = verCalle && ssrOk && UB.ssr !== false ? 1 : 0} post.nU.dn.value = E.st === 'mira' ? lerp(.3, .07, E.u) : E.st === 'escena' ? .2 : .34; const mF = E.st === 'dentro' && E.md > .5 && MU.get(E.k); if (mF) post.nU.dn.value = (mF.tema && mF.tema.noche ? .12 : mF.tema && mF.tema.tormenta ? .42 : .045) * E.md; post.ponLuces(mF ? mF.niebla(camera) : verCalle && barrio && E.st !== 'dentro' ? barrio.bloques.niebla(camera, lzf) : [], camera); post.render(L, camera); UB.sV.value.copy(camera.matrixWorldInverse); UB.sPV.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); ssrOk = verCalle} else {renderer.setRenderTarget(null); renderer.clear(); L.forEach(s => renderer.render(s, camera))}
}
const SOLQ = {tren: true}; let vw = 1, vh = 1, MSFIJO = false; function resize() {const w = vw = innerWidth, h = vh = innerHeight, ex = nativo && dynPR === (devicePixelRatio || 1) && Math.abs(nativo[0] - w * dynPR) < 4 && Math.abs(nativo[1] - h * dynPR) < 4; /* píxel a píxel con la pantalla cuando se puede */ if (ex) renderer.setDrawingBufferSize((nativo[0] + .01) / dynPR, (nativo[1] + .01) / dynPR, dynPR); else {renderer.setPixelRatio(dynPR); renderer.setSize(w, h, false)} const W = canvas.width, H = canvas.height; if (post) {post.size(W, H); if (!MSFIJO) post.msaa(LOWQ && post.esc * dynPR > 1.85 ? 2 : 4)} tamañoPortal(W, H); camera.aspect = w / h; camera.updateProjectionMatrix()}
addEventListener('resize', resize); try {new ResizeObserver(e => {const b = e[0].devicePixelContentBoxSize; if (!b) return; const n = [b[0].inlineSize, b[0].blockSize]; if (!nativo || n[0] !== nativo[0] || n[1] !== nativo[1]) {nativo = n; if (dynPR === (devicePixelRatio || 1)) resize()}}).observe(canvas, {box: 'device-pixel-content-box'})} catch (e) {}

/* ================= lo que hay en la calle ================= */
const tiendas = [], locs = [], lejos = []; let barrio = null, huellas = null, nieve = null, madre = null, nino = null, cristal = [], vaho = null, alientos = [], portal = null;
function cristales() {
  const tx = canvasTex(512, 320, (g, w, h) => {g.clearRect(0, 0, w, h); const gr = (x, y, r, a) => {const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(235,244,255,${a})`); q.addColorStop(1, 'rgba(235,244,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h)}; gr(0, h, 84, .5); gr(w, h, 84, .5); gr(0, 0, 64, .34); gr(w, 0, 64, .34); for (let x = 0; x < w; x += 26) gr(x, h + 14, 30, .3); g.globalAlpha = .035; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(w * .1, h); g.lineTo(w * .42, 0); g.lineTo(w * .52, 0); g.lineTo(w * .2, h); g.fill(); g.beginPath(); g.moveTo(w * .62, h); g.lineTo(w * .9, 0); g.lineTo(w * .93, 0); g.lineTo(w * .65, h); g.fill()}, 'cristal');
  cristal = [0, 1, 2].map(() => {const m = new THREE.Mesh(new THREE.PlaneGeometry(VX * 2, VY1 - VY0), new THREE.MeshBasicMaterial({map: tx, transparent: true, depthWrite: false, opacity: .8, fog: false})); m.position.set(0, (VY0 + VY1) / 2, -1.2); m.renderOrder = 4; dentro.add(m); return m});
  vaho = new THREE.Mesh(new THREE.PlaneGeometry(20, 16), new THREE.MeshBasicMaterial({map: puffTex, transparent: true, depthWrite: false, opacity: 0, color: 0xeaf2ff, fog: false})); vaho.position.z = -.6; vaho.renderOrder = 5; dentro.add(vaho);
  alientos = [0, 1, 2, 3, 4, 5].map(() => {const s = new THREE.Sprite(new THREE.SpriteMaterial({map: puffTex, transparent: true, depthWrite: false, opacity: 0, color: 0xdfe8ff, fog: false})); s.userData = {l: 0}; dentro.add(s); return s});
  portal = hacePortal(); dentro.add(portal);
}
let alI = 0; function aliento(f, dir) {const s = alientos[alI = (alI + 1) % alientos.length]; f.head.getWorldPosition(s.position); s.position.x += dir.x * 11; s.position.z += dir.z * 11; s.position.y += 3; const v = 8 + (f.sp || 0) * .95; s.userData = {l: 1, x: dir.x * v, z: dir.z * v}}   /* lleva la velocidad de quien anda: si no, lo adelantaba y se veía salir por la nuca */

/* ================= el paseo ================= */
/* estado: inicio → paseo → llega → mira → sale → paseo…, y «dentro» de un escaparate. n: escaparate (cualquier entero; la calle da la vuelta) */
const E = {st: 'inicio', n: 0, dir: 1, x: -262, t: 0, vel: 0, u: 0, uT: 0, zs: 0, zsT: 0, manual: false, az: 0, azT: 0, el: 0, elT: 0, idle: 0, auto: true, md: 0, k: 0};
const WX = n => n * PASO, ZM = 86, ZN = 60, DX = 7, AUTO = 80;   // ZM, ZN: por dónde andan la madre y el niño; AUTO: segundos mirando antes de seguir
const V3 = () => new THREE.Vector3(), tp = V3(), v1 = V3(), v2 = V3(), v3 = V3();
const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt)), wrap = a => {while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a};
const giro = (f, a, l, dt) => {f.yaw += wrap(a - f.yaw) * (1 - Math.exp(-l * dt))};
/* anda hasta (x, z): devuelve la velocidad a la que va (0 al llegar) */
function andar(f, x, z, v, dt) {const p = f.g.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < .6) {p.x = x; p.z = z; return 0} const s = Math.min(v, d * 3.2 + 6), m = Math.min(d, s * dt); p.x += dx / d * m; p.z += dz / d * m; if (d > 3) giro(f, Math.atan2(-dz, dx), 9, dt); return s}
const AB = () => CAL.abiertos, TOPE = () => tope(AB());
/* el escaparate n está cerrado (con papel) si aún no toca o si es el de hoy y todavía no se ha visto encender */
const vistas = new Set(CAL.todos ? [N] : []), pendiente = n => n + 1 === AB() && !vistas.has(n + 1), tapado = n => n < 0 || n >= N || n >= AB() || (pendiente(n) && E.st !== 'escena');
const cuando = () => CAL.proximo ? falta(CAL.proximo) : CAL.previa ? 'mañana a las 18:00' : 'pronto';
function ir(n) {if (E.st === 'inicio' || E.st === 'escena') return; const q = clamp(n, 0, TOPE()); if (q !== n && n > aqui() && AB() < N) toast(`El siguiente se enciende ${cuando()}`); n = q; if (n === aqui()) return; if (E.st === 'dentro') {if (n >= AB()) {toast(`Se enciende ${cuando()}`); return} cambia(n); return} if (E.st === 'llega') {E.pend = n; return} E.dir = n > E.n ? 1 : -1; E.n = n; if (E.st === 'mira') {E.st = 'sale'; E.t = 0} caption(); hideCard()}
const sigue = () => {if (E.n >= TOPE()) E.rumbo = -1; if (E.n <= 0) E.rumbo = 1; return E.n + (E.rumbo || 1)};
/* dónde se paran: el niño en medio del cristal (o a un lado del agujero) y su madre un paso atrás */
const sitioN = () => tapado(E.n) ? -24 * E.dir : 0, sitioM = () => -E.dir * (tapado(E.n) ? 52 : portrait() ? 40 : 37);
let pasoN = 0; const POLN = new THREE.Vector3();
function aLaVentana() {const X = WX(E.n); E.x = X; nino.g.position.set(X + sitioN(), 0, 10.5); madre.g.position.set(X + sitioM(), 0, 24); nino.yaw = Math.PI / 2; madre.yaw = Math.PI / 2 - .25 * E.dir}
function paseo(dt, t) {
  E.t += dt; let M = madre, N = nino, sm = 0, sn = 0, mano = false; M.reach = [null, null]; N.reach = [null, null]; if (E.st !== 'escena') for (const i of [0, 1]) N.palma[i] = damp(N.palma[i], E.st === 'mira' || E.st === 'dentro' ? 1 : 0, 6, dt); if (M.bolsaEn) M.bolsaEn((E.dir > 0) === (E.st === 'paseo' || E.st === 'inicio' || E.st === 'sale') ? 1 : 0);
  if (E.st !== 'escena') N.cara(E.st === 'mira' || E.st === 'dentro' ? 'o' : 'son');
  if (E.st === 'inicio') {M.g.position.set(E.x, 0, ZM); N.g.position.set(E.x + DX, 0, ZN); giro(M, 0, 4, dt); giro(N, .08 + Math.sin(t * .5) * .1, 3, dt); mano = true; N.tip = Math.max(0, Math.sin(t * 5.2)) * .02 * (Math.sin(t * .8) > .2 ? 1 : 0); N.look.y = damp(N.look.y, .5 + Math.sin(t * .6) * .35, 2, dt); N.look.p = damp(N.look.p, .12, 2, dt); M.look.y = damp(M.look.y, .35, 2, dt); M.look.p = damp(M.look.p, -.22, 2, dt)}
  else if (E.st === 'paseo') {
    const X = WX(E.n), fin = X - E.dir * 46, d = (fin - E.x) * E.dir; E.vel = damp(E.vel, d > 0 ? clamp(d * 1.1 + 6, 8, 42) : 0, 2.2, dt); E.x += E.vel * E.dir * dt; sm = sn = E.vel;
    M.g.position.x = damp(M.g.position.x, E.x, 8, dt); M.g.position.z = damp(M.g.position.z, ZM, 3, dt); N.g.position.x = damp(N.g.position.x, E.x + DX * E.dir, 8, dt); N.g.position.z = damp(N.g.position.z, ZN, 3, dt); const a = E.dir > 0 ? 0 : Math.PI; giro(M, a, 5, dt); giro(N, a, 5, dt); mano = true; N.tip = Math.max(0, Math.sin(t * .37)) > .93 ? Math.abs(Math.sin(t * 7)) * .05 : 0;
    const cerca = sstep(190, 50, d), s = E.dir > 0 ? 1 : -1; N.look.y = damp(N.look.y, s * (cerca * 1.05 + (d > 230 ? .75 * sstep(230, 330, d) : 0)) + Math.sin(t * .9) * .14, 3, dt); N.look.p = damp(N.look.p, .08 + .16 * Math.max(0, Math.sin(t * .4)), 3, dt); M.look.y = damp(M.look.y, s * (.42 * Math.max(0, Math.sin(t * .31)) + cerca * .3), 2, dt); M.look.p = damp(M.look.p, -.2 * Math.max(0, Math.sin(t * .31)) - .06, 2, dt);
    if (d < 300) prepara(E.n); if (d <= .5) {mundo(E.n); if (pendiente(E.n)) {if (!calAb()) escena(E.n + 1)} else {E.st = 'llega'; E.t = 0}}
  } else if (E.st === 'escena') {
    ESCN.paso(dt); sm = ESCN.vel.get(madre) || 0; sn = ESCN.vel.get(nino) || 0; for (const f of ESCN.ext) if (!f.fija) {f.update(dt, t, ESCN.vel.get(f) || 0); f.g.updateMatrixWorld(true); for (const i of [0, 1]) if (f.reach[i]) f.aim(i, f.reach[i])}
  } else if (E.st === 'llega') {
    const X = WX(E.n); sn = andar(N, X + sitioN(), 10.5, 74, dt); sm = E.t > .2 ? andar(M, X + sitioM(), 24, 36, dt) : 0; if (!sn) giro(N, Math.PI / 2, 8, dt); if (!sm && E.t > .6) giro(M, Math.PI / 2 - .25 * E.dir, 5, dt); N.look.y = damp(N.look.y, 0, 5, dt); M.look.y = damp(M.look.y, 0, 3, dt);
    if (!sn && !sm && E.t > 1.2) {E.st = 'mira'; E.t = 0; E.x = X; E.u = 0; E.uT = REDUCED ? .5 : 0; E.manual = false; E.az = E.azT = E.el = E.elT = 0; E.idle = 0; if (!FAST && !tapado(E.n)) bells(); caption(); if (E.pend !== undefined) {const p = E.pend; E.pend = undefined; ir(p)}}
  } else if (E.st === 'mira' || E.st === 'dentro') {
    const w = mundo(E.n); giro(N, Math.PI / 2, 6, dt); giro(M, Math.PI / 2 - .25 * E.dir, 4, dt);
    // el niño sigue el tren con la cabeza, se pone de puntillas y apoya las manos en el cristal
    w.tren.cars[1].getWorldPosition(tp); N.head.getWorldPosition(v1); const hy = Math.atan2(-(tp.z - v1.z), tp.x - v1.x) - N.yaw; N.look.y = damp(N.look.y, clamp(wrap(hy), -1.1, 1.1), 2.2, dt); N.look.p = damp(N.look.p, clamp((tp.y - v1.y) * .006, -.15, .2), 2, dt); N.tip = damp(N.tip || 0, Math.sin(t * .7) > .55 ? .035 : 0, 5, dt);
    for (const i of [0, 1]) {v2.set(N.g.position.x + (i ? 9 : -9), 34 + (N.tip || 0) * S + Math.sin(t * 1.3 + i) * .4, .6); N.reach[i] = v2.clone()}
    const mirando = Math.sin(t * .23) > .1; M.look.y = damp(M.look.y, mirando ? -.5 * E.dir : clamp(wrap(Math.atan2(-(tp.z - 23), tp.x - M.g.position.x) - M.yaw), -.5, .5), 1.4, dt); M.look.p = damp(M.look.p, mirando ? -.42 : 0, 1.4, dt); {const q = M.g.position, o = N.g.position; if (Math.hypot(q.x - o.x, q.z - o.z) > 90) q.set(o.x - 21 * E.dir, 0, o.z + 14); else q.x = damp(q.x, o.x - 20 * E.dir, 1.2, dt)} N.shoulder(E.dir > 0 ? 0 : 1, v3); if (E.t > 1.2) M.reach[E.dir > 0 ? 1 : 0] = v3.clone().add(v1.set(-E.dir, 3, 4));
    vaho.position.x = N.g.position.x; vaho.position.y = 41; vaho.material.opacity = E.st === 'mira' ? .34 * Math.max(0, Math.sin(t * 1.5)) * sstep(0, 2, E.t) : 0;
    if (E.st === 'mira') {if (!E.manual) E.uT = damp(E.uT, tapado(E.n) ? .34 : portrait() ? .74 : .6, E.t > .8 ? (REDUCED ? 9 : .2) : 0, dt); E.idle += dt; if (E.idle > (tapado(E.n) ? 30 : AUTO) && E.auto && !modal() && $('card').hidden) ir(sigue())}
  } else if (E.st === 'sale') {
    const X = E.x, bx = X + 6 * E.dir; sm = andar(M, bx, ZM, 32, dt); sn = E.t > .6 ? andar(N, bx + DX * E.dir, ZN, 38, dt) : 0; const a = E.dir > 0 ? 0 : Math.PI; if (!sm) giro(M, a, 5, dt); N.tip = 0; N.look.y = damp(N.look.y, E.t < .7 ? 0 : .9 * E.dir, 3, dt); M.look.y = damp(M.look.y, .25 * E.dir, 2, dt); M.look.p = damp(M.look.p, -.2, 2, dt); if (!sm && !sn && E.t > 1.2) {E.st = 'paseo'; E.t = 0; E.x = bx; E.vel = 0; E.az = wrap(E.az); E.azT = 0}
  }
  if (E.st !== 'mira') vaho.material.opacity = E.st === 'dentro' ? 0 : damp(vaho.material.opacity, 0, 4, dt);
  /* de la mano: se juntan entre los dos, a la altura a la que llega ella con el brazo estirado; el codo del niño cae hacia abajo.
     La de ella va un poco más alta y más atrás, envolviendo la manopla: si coinciden, la manopla la tapa y desde detrás no se ve */
  M.polo = N.polo = null; if (mano) {const mi = E.dir > 0 ? 0 : 1, ci = 1 - mi, qm = M.g.position, qn = N.g.position; v1.set(lerp(qm.x, qn.x, .8) + Math.sin(N.ph) * 1.3 * E.dir * Math.min(1, E.vel / 30), 34.4 + Math.abs(Math.sin(M.ph)) * .5, lerp(qm.z, qn.z, .5)); const lz = Math.sign(qm.z - qn.z) || 1; M.reach[mi] = v1.clone().add(v2.set(-.6 * E.dir, .1, .45 * lz)); N.reach[ci] = v1.clone().add(v2.set(.25 * E.dir, -.2, -.35 * lz)); (N.polo = [null, null])[ci] = POLN.set(-.35, -1, (ci ? 1 : -1) * .1)}
  M = madre; N = nino; if (SAL.size) saludos(dt, t); for (const f of ESCN.congela ? [] : [M, N]) {if (f.update(dt, t, f === M ? sm : sn)) {const p = f.g.position, sd = (pasoN++ % 2 ? 1 : -1) * (f.n ? 3 : 4); huellas.put(p.x - Math.sin(f.yaw) * sd, p.z - Math.cos(f.yaw) * sd, -f.yaw, f.n ? 4.6 : 6.4); if (!FAST) pasos(f.n ? .7 : 1)} f.g.updateMatrixWorld(true); for (const i of [0, 1]) if (f.reach[i]) f.aim(i, f.reach[i])}
  for (const s of alientos) {const d = s.userData; if (d.l <= 0) {s.material.opacity = 0; continue} d.l -= dt / 1.5; s.position.x += d.x * dt; s.position.z += d.z * dt; s.position.y += 4 * dt; s.scale.setScalar(5 + (1 - d.l) * 11); s.material.opacity = .22 * Math.max(0, d.l) * sstep(1, .8, d.l)}
}

/* ================= cámara ================= */
const cam = {p: V3(), l: V3(), fov: 48}; let FAST = false, SUAVE = false;
/* detrás del niño: a su altura, mirando calle adelante; arrastrar gira alrededor y la rueda acerca hasta su hombro */
function detras(t, P, L, lejos = 0) {
  const pt = portrait(), M = madre.g.position, N = nino.g.position, z = E.zs, cx = lerp(N.x, M.x, .2), cz = lerp(N.z, M.z, pt ? .34 : .12), a = (E.dir > 0 ? 0 : Math.PI) + E.az + (E.dir > 0 ? .1 : -.1) * (1 - Math.min(1, Math.abs(E.az) * 2)), back = lerp(pt ? 116 : 98, 44, z) + lejos, h = lerp(56, 54, z) + lejos * .26, fx = Math.cos(a), fz = -Math.sin(a), bob = Math.abs(Math.sin(madre.ph)) * .7 * Math.min(1, E.vel / 30);
  P.set(cx - fx * back, h + E.el * back * .8 + bob, Math.max(15, cz - fz * back)); L.set(cx + fx * 130, lerp(59, 58, z) - E.el * 50 + (pt ? 8 : 0) + lejos * .08, cz + fz * 130);
}
function camObjetivo(t, P, L) {
  const pt = portrait(), X = E.x;
  if (E.st === 'inicio') {detras(t, P, L, (pt ? 60 : 46) + Math.sin(t * .2) * 5); cam.fov = pt ? 60 : 46; return 1.6}
  if (E.st === 'paseo') {detras(t, P, L); cam.fov = pt ? 60 : 48; return 2.4}
  if (E.st === 'sale') {detras(t, P, L); cam.fov = pt ? 60 : 48; return 1.5}
  if (E.st === 'escena') {const p = ESCN.plan; if (!p) {detras(t, P, L); return 2} P.copy(p.p); L.copy(p.l); cam.fov = p.fov; if (pt) {cam.fov = Math.min(66, p.fov * 1.32); if (p.p.z > 0) {if (p.w) P.sub(L).setLength(Math.max(P.length(), p.w / 2 / (Math.tan(cam.fov * Math.PI / 360) * camera.aspect))).add(L); else P.lerp(L, -.22); P.z = Math.max(P.z, 5)} else {if (p.dos) cam.fov = Math.min(80, p.fov * 1.24); else if (nino.g.visible && Math.abs(L.x - nino.g.position.x) < 12) L.x = lerp(L.x, nino.g.position.x, .7); P.lerp(L, p.dos ? -.16 : -.28); P.z = Math.max(P.z, p.dos ? -56 : -50)}} if (p.corte) {p.corte = false; cam.p.copy(P); cam.l.copy(L); camera.fov = cam.fov; camera.updateProjectionMatrix()} return p.k}
  cam.fov = pt ? 46 : 40;
  if (E.st === 'llega') {const Xw = WX(E.n); P.set(Xw - E.dir * (pt ? 10 : 18), pt ? 84 : 74, pt ? 250 : 172); L.set(Xw, pt ? 80 : 76, -8); return 1.7}
  // mirando: por encima del hombro del niño hasta la nariz pegada al cristal, siguiendo un poco al tren
  const w = mundo(E.n), u = E.u, e = Math.pow(u, .85), Xw = WX(E.n), tp_ = tapado(E.n); w.tren.cars[2].getWorldPosition(tp); const fo = pt ? lerp(.15, .92, u) : lerp(.06, .72, u * u), tx = clamp(tp.x - Xw, -62, 62) * fo; {const q = ptrs.size || performance.now() - lookT < 2600 || Math.abs(E.azT) > .12 ? 0 : .8; if (q) {seg.x = damp(seg.x, tx, q, segDt); seg.y = damp(seg.y, clamp(tp.y, 34, 62), q, segDt)}}
  const z = pt ? lerp(250, 34, e) : lerp(168, tp_ ? 22 : 18, e), az = E.az + Math.sin(t * .11) * .03; L.set(Xw + (tp_ ? 0 : seg.x), lerp(pt ? 80 : 76, tp_ ? 41 : lerp(52, seg.y + 3, .7 * u), Math.min(1, u * 1.5)), -36);
  // la postura de frente (Bx, By, z) y, desde ahí, el giro alrededor del punto al que se mira
  const Bx = (Xw - L.x) * .5, By = lerp(pt ? 84 : 76, tp_ ? 50 : 68, u) + Math.sin(t * .17) * .8 - L.y, Bz = z + 36, R0 = Math.hypot(Bx, Bz), R = Math.hypot(R0, By), el = clamp(Math.atan2(By, R0) + E.el, -.1, .7), a = Math.atan2(Bx, Bz) + az, ce = Math.cos(el);
  P.set(L.x + Math.sin(a) * ce * R, L.y + Math.sin(el) * R, L.z + Math.cos(a) * ce * R); P.z = Math.max(P.z, tp_ ? 20 : 15); P.x = clamp(P.x, Xw - 92 - z * .5, Xw + 92 + z * .5); P.y = clamp(P.y, 34, 128 + z * .25); return 2.6;
}
const seg = {x: 0, y: 44}; let segDt = 0;
/* girar ante el escaparate: al soltar sigue con la velocidad del dedo y, pasado el tope, vuelve */
const IN = {a: 0, e: 0, H: []}, TOPA = () => portrait() ? .8 : 1, cedeA = (v, d, lo, hi) => {const o = v < lo && d < 0 ? lo - v : v > hi && d > 0 ? v - hi : 0; return v + d / (1 + o * 14)};
function inercia(dt) {if (E.st !== 'mira') {IN.a = IN.e = 0; return} if (ptrs.size) return; if (IN.a || IN.e) {E.azT = cedeA(E.azT, IN.a * dt, -TOPA(), TOPA()); E.elT = cedeA(E.elT, IN.e * dt, -.28, .34); IN.a *= Math.exp(-4 * dt); IN.e *= Math.exp(-5 * dt); if (Math.abs(IN.a) + Math.abs(IN.e) < .01) IN.a = IN.e = 0} E.azT = damp(E.azT, clamp(E.azT, -TOPA(), TOPA()), 8, dt); E.elT = damp(E.elT, clamp(E.elT, -.28, .34), 8, dt)}
function camara(dt, t) {
  segDt = dt; E.u = damp(E.u, E.uT, 3.2, dt); E.zs = damp(E.zs, E.zsT, 4, dt); inercia(dt); {const k = E.st === 'mira' ? 16 : 5; E.az = damp(E.az, E.azT, k, dt); E.el = damp(E.el, E.elT, k, dt)} if (E.st === 'paseo' && !ptrs.size && performance.now() - lookT > 1600) {E.azT = damp(E.azT, 0, 1.4, dt); E.elT = damp(E.elT, 0, 1.4, dt)}
  if (E.st === 'dentro') {vista.update(dt); cam.p.copy(camera.position); cam.l.copy(camera.position).add(camera.getWorldDirection(v1).multiplyScalar(60)); cam.fov = vista.cine || vista.soltando ? camera.fov : FOVD}
  else {const l = camObjetivo(t, v1, v2), k = FAST && !SUAVE ? 1 - Math.exp(-l * dt * 4) : 1 - Math.exp(-l * dt); cam.p.lerp(v1, k); cam.l.lerp(v2, k); camera.position.copy(cam.p); camera.lookAt(cam.l); camera.updateMatrixWorld()}
  const pl = E.st === 'escena' && ESCN.plan, nf = E.st === 'dentro' ? .4 : pl && pl.l.z > 0 && cam.p.z < -13 ? Math.max(2, -cam.p.z - (pl.dos ? 28 : 12)) : 2, f = FAST && !SUAVE ? cam.fov : damp(camera.fov, cam.fov, E.st === 'dentro' ? 4 : 2.2, dt); if (Math.abs(f - camera.fov) > .01 || camera.near !== nf) {camera.fov = f; camera.near = nf; camera.far = E.st === 'dentro' ? 900 : 2600; camera.updateProjectionMatrix()}
  // dentro: el decorado de caja se funde en el cielo entero y la calle deja de dibujarse
  E.md = E.st === 'dentro' ? Math.min(1, E.md + dt / .9) : Math.max(0, E.md - dt / .45); const m = MU.get(E.k), md = E.md; if (m) m.modo(md); dentro.fog.near = md > 0 ? 170 : 5000; dentro.fog.far = md > 0 ? 430 : 6000; if (m && m.bruma) dentro.fog.color.copy(m.bruma); if (md <= 0) {dentro.fog.near = 5000; dentro.fog.far = 6000}
  // a contraluz (mirando a la calle) hace falta más luz de relleno para que el tren no salga negro
  contraL = damp(contraL, E.st === 'dentro' ? sstep(.15, -.75, camera.matrixWorld.elements[10]) : 0, 12, dt); ambienta(m, md, dt); if (post) post.aoU.R.value = lerp(E.st === 'mira' ? 9 : 22, 5, md);
  {const c = E.st === 'dentro' && camera.position.z > 1; for (const f of [madre, nino]) if (E.st === 'mira') f.g.visible = Math.hypot(f.g.position.x - camera.position.x, f.g.position.z - camera.position.z) > 15; else if (E.st === 'sale' || E.st === 'paseo') f.g.visible = true; else if (E.st === 'dentro') f.g.visible = !(c && Math.hypot(f.g.position.x - camera.position.x, f.g.position.z - camera.position.z) < 78)}
  verCalle = !(E.st === 'dentro' && !vista.flying && md >= 1) || false; if (E.st === 'dentro' && md >= .6 && camera.position.z < 40) verCalle = false;
  const ms = E.st === 'dentro' && !verCalle; portal.visible = ms && camera.position.z < -4; verPortal = false; if (portal.visible) {portal.position.x = WX(E.n); portal.position.z = -2.2; portal.visible = verPortal = seVePortal(portal, camera)} nieve.m.visible = !ms; cristal.forEach((c, k) => {if (ms) c.visible = false});
  if (post) {const u = post.u; u.tilt.value = damp(u.tilt.value, E.st === 'dentro' ? (vista.cam.focus ? .1 : .16 * sstep(60, 130, vista.cam.d)) : 0, 3, dt); u.foc.value = .5; u.frio.value = damp(u.frio.value, E.st === 'dentro' ? .25 : .55, 3, dt); post.bloom = damp(post.bloom, E.st === 'dentro' ? .42 : .62, 3, dt)}
  if (post) enfoca(dt); pistaEntrar(dt, t); faro(m);
  {const F = m && E.st === 'dentro' && vista.cam.focus, c = F && m.tren.cars[F.car]; cutA = damp(cutA, F && !vista.inT ? 1 : 0, 5, dt); CUT.r.value = cutA < .02 ? 0 : cutA * 4.2; if (c && CUT.r.value) {CUT.a.value.copy(camera.position); c.getWorldPosition(CUT.b.value); CUT.b.value.y += 2}}
  const c = E.st === 'dentro' ? 1 : E.st === 'mira' ? lerp(.45, 1, E.u) : E.st === 'llega' || E.st === 'sale' ? .4 : E.st === 'paseo' ? .12 + .2 * sstep(140, 20, Math.abs(WX(Math.round(E.x / PASO)) - E.x)) : .08; setCerca(c); $('frost').style.opacity = E.st === 'mira' ? (sstep(.6, 1, E.u) * .8).toFixed(2) : 0;
}
let cutA = 0, lookT = 0;
/* a qué distancia enfoca la cámara: la cara que esté más centrada o, si no hay, el punto al que mira */
const fD = new THREE.Vector3(), fP = new THREE.Vector3(); let focD = 100, focA = 0, focP = null, focN = -1;
function enfoca(dt) {
  const es = E.st === 'escena', obj = es ? [nino, madre, ...ESCN.ext] : [nino, madre]; let d = cam.p.distanceTo(cam.l), best = 9; camera.getWorldDirection(fD); const plan = es ? ESCN.plan : null;
  if (!(plan && plan.foco)) for (const f of obj) {if (!f.g.visible || !f.head) continue; f.head.getWorldPosition(fP); fP.y += 4; fP.sub(camera.position); const z = fP.dot(fD); if (z < 8) continue; const a = fP.angleTo(fD), q = a + z * .0012 - (f.n ? .05 : 0); if (a < .5 && q < best) {best = q; d = z - 3.4}} else d = plan.foco === true ? d : plan.foco - 0;
  const ap = E.st === 'dentro' && vista.apunta, cn = ap && vista.planoN !== focN; if (ap) {d = ap.distanceTo(camera.position); focN = vista.planoN} const corte = cn || plan && plan !== focP && camera.position.distanceToSquared(plan.p) < 4; focP = plan; focD = corte ? d : Math.exp(damp(Math.log(focD), Math.log(Math.max(12, d)), 5, dt)); const A = post.sinFoco ? 0 : es ? .5 : E.st === 'paseo' || E.st === 'inicio' || E.st === 'sale' ? .28   : E.st === 'llega' ? .12 : E.st === 'dentro' && vista.cine ? .3 : 0; focA = damp(focA, A, 2.5, dt); post.foco.a = focA * (plan && plan.fa !== undefined ? plan.fa : 1); post.foco.d = focD;
}
/* las tiendas y las maquetas se recolocan delante de quien pasea; solo se mueve y se dibuja lo que se ve */
const kpx = () => renderer.getPixelRatio() * innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360));
const SON = new Float32Array(12); let sonT = 0; const lzf = x => {const n = Math.round(x / PASO), L = locs.find(l => l.n === n); return (L ? L.luz ?? 1 : tapado(n) ? .12 : 1) * (E.oscuro ?? 1)};
/* la calle vista desde la acera, para los reflejos de metales, cristales y suelo */
function entorno() {const rt = new THREE.WebGLCubeRenderTarget(LOWQ ? 64 : 128, {type: THREE.HalfFloatType, ...(LOWQ ? {generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter} : {})}), cc = new THREE.CubeCamera(4, 2600, rt), v = [nino.g.visible, madre.g.visible]; nino.g.visible = madre.g.visible = false; cc.position.set(WX(E.n) + 70, 62, 104); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; cc.update(renderer, calle); renderer.toneMapping = tm; const pm = new THREE.PMREMGenerator(renderer), t = pm.fromCubemap(rt.texture).texture; pm.dispose(); if (LOWQ) {UB.tCu.value = rt.texture; UB.cuOn.value = 1} else rt.dispose(); nino.g.visible = v[0]; madre.g.visible = v[1]; calle.traverse(o => {for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial && (m.envMap || m.userData.horno)) {const nv = !m.envMap; m.envMap = t; m.envMapIntensity = m.userData.horno ? 1 : 1.15; if (nv) m.needsUpdate = true}}); ENV2 = t}
let ENV2 = null;
/* la luz que recoge cada persona donde está */
function alumbra() {const B = barrio && barrio.bloques; if (!B) return; for (const f of [nino, madre, ...ESCN.ext, ...barrio.gente]) {if (!f || !f.U || !f.g.visible) continue; const p = f.g.position; B.sonda(p.x, f.n ? 34 : 56, clamp(p.z, 10, 400), lzf, SON); f.U.shS.value.forEach((v, i) => {const k = sonT ? .25 : 1; v.x += (SON[i * 3] - v.x) * k; v.y += (SON[i * 3 + 1] - v.y) * k; v.z += (SON[i * 3 + 2] - v.z) * k})} sonT = 1}
function colocar(dt, t) {
  alumbra();
  const cx = cam.p.x, px = kpx(), din = E.st === 'dentro', esc = E.st === 'escena', bi = cx + E.dir * (esc ? 0 : 250), vis = new Set();
  for (let k = 0; k < 3; k++) {
    const n = din && k === mod(E.n, 3) ? E.n : sitioDe(k, bi, PASO), x = WX(n), L = locs[k], F = lejos[k], cer = tapado(n); viste(L, n); L.g.position.x = x; L.g.visible = true; viste(F, n + 3 * E.dir); F.g.position.x = x + E.dir * PER; F.g.visible = !din; const c = cristal[k]; c.position.x = x;
    const cerca = din ? n === E.n : esc ? Math.abs(x - cx) < 300 : E.st === 'mira' ? Math.abs(x - cx) < 120 : Math.abs(E.az) > .7 ? Math.abs(x - cx) < 285 : ((x - cx) * E.dir > -95 && (x - cx) * E.dir < (LOWQ ? 240 : 285)) || (n === E.n && E.st !== 'paseo' && Math.abs(x - cx) < 400), abre = n >= 0 && n < N && n <= AB(); let m = null;
    if (abre && cerca) {m = MU.get(n); if (m && !m.lista && !din) m = null; if (!m && (n === E.n || (!esc && (!LOWQ || E.st !== 'paseo')))) prepara(n)} if (m) {vis.add(n); m.g.position.set(x, VY0 + 14.5, -39.5); m.g.rotation.x = TILT; m.g.visible = true; m.smU.k.value = px * K; if (m.copos) {m.copos.t.value = t; m.copos.k.value = px * K; if (din) m.copos.c.value.copy(vista.pos)} m.update(dt, t)}
    L.foto.visible = !m && !din; c.visible = !!m && verCalle; F.foto.visible = !din; F.papel.visible = F.tapado; 
    // el papel cae cuando se enciende
    L.cae = cer ? 0 : Math.min(1.2, (L.cae ?? 1.2) + dt * 1.25); if (L.ult !== n) {L.ult = n; L.cae = cer ? 0 : 1.2} const u = L.cae / 1.2; L.papel.visible = u < 1; L.papel.position.y = (VY0 + VY1) / 2 - u * u * 92; L.papel.rotation.x = u * u * .5; L.papel.position.z = -.4 + u * 2.4; L.luz = lerp(L.luz ?? 1, cer ? .12 : 1, 1 - Math.exp(-2.4 * dt)); if (!listo) L.luz = cer ? .12 : 1; barrio.bloques.luz(n, L.luz); barrio.bloques.luz(n + 3 * E.dir, tapado(n + 3 * E.dir) ? .12 : 1);
  }
  for (const [n, m] of MU) if (!vis.has(n)) {m.g.visible = false; if (!m.tren.parado) m.tren.s = (m.tren.s + 6.2 * dt) % m.tren.T.L}
  const ord = [0, 1, 2].sort((a, b) => Math.abs(locs[a].g.position.x - cx) - Math.abs(locs[b].g.position.x - cx)); calor.forEach((l, i) => {const q = locs[ord[i]], x = q.g.position.x; l.position.set(x, 82, -26); l.intensity = (LOWQ ? 430 : 1250) * (din ? .34 : 1) * q.luz * (E.oscuro ?? 1) * (esc && cam.p.z < 2 ? .24 : 1) * sstep(360, 220, Math.abs(x - cx))}); {const q = locs[ord[0]], x = q.g.position.x, k = sstep(172, 96, Math.abs(x - (esc ? WX(E.n) : cx))); if (vent.castShadow) {vent.position.set(x, 88, -92); vent.target.position.set(x, 6, 110); vent.target.updateMatrixWorld(); vent.intensity = 620 * k * (din ? .3 : 1) * q.luz * (E.oscuro ?? 1) * (esc && cam.p.z < 2 ? .16 : 1); calor[0].intensity *= 1 - .6 * k}} {const k = esc ? (cam.p.z < 2 ? .2 : .22) : E.st === 'dentro' ? 0 : .06; relleno.intensity = damp(relleno.intensity, k * (E.oscuro ?? 1), 4, dt); {const dx = cam.l.x - cam.p.x, dz = cam.l.z - cam.p.z; relleno.position.set(cam.p.x + dz * .5, cam.p.y + Math.hypot(dx, dz) * .42 + 12, cam.p.z - dx * .5)} relleno.target.position.copy(cam.l); relleno.target.updateMatrixWorld()} const fx = din || esc ? WX(E.n) : E.st === 'paseo' || E.st === 'inicio' ? locs[ord[0]].g.position.x : WX(E.st === 'sale' ? Math.round(E.x / PASO) : E.n); foco.position.set(fx + ASol.x, 40 + ASol.y, -40 + ASol.z); foco.target.position.set(fx, 40, -40); foco.target.updateMatrixWorld(); {const q = calor[0].intensity >= calor[1].intensity ? calor[0] : calor[1]; LUZP.pl.value.copy(q.position); LUZP.plc.value.copy(q.color).multiplyScalar(q.intensity); LUZP.rd.value.copy(relleno.position).sub(relleno.target.position).normalize(); LUZP.rdc.value.copy(relleno.color).multiplyScalar(relleno.intensity)} farol.position.set(Math.round((cx + E.dir * 90 + PASO / 2) / PASO) * PASO - PASO / 2 + 8, 124, 112); farol.intensity = LOWQ ? 420 : 800; farol.distance = 280; if (E.tren24) {farol.position.set(WX(E.n) + 10, 150, 170); farol.intensity = 5200; farol.distance = 900}
  const frente = E.st === 'mira' && (E.u > .12 || E.t > 1.6) && Math.abs(E.az) < .5; barrio.ver(!frente); if (frente) lejos.forEach(l => {l.g.visible = false});
  barrio.anda = E.st === 'paseo' || E.st === 'sale' || E.st === 'inicio' || E.st === 'llega'; if (!din || verPortal) barrio.mover(din ? WX(E.n) : cx, E.dir, dt, t, px); const tm = E.tormenta || 0; nieve.t.value += dt * (1 + tm * 2.6); nieve.c.value.set(cam.p.x + E.dir * (E.st === 'paseo' ? 90 : 0), 120, Math.max(90, cam.p.z - 60)); nieve.k.value = px * (1 + tm * .8); calle.fog.near = lerp(260, 20, tm); calle.fog.far = lerp(1500, 520, tm); chispas.paso(dt, px); chispasD.paso(dt, px); FUG.paso(dt); if (!FAST) sube(); {const ms = obra && !FAST ? prisa ? 14 : obraMs(obra) : 0; if (ms) {if (LOWQ && !prisa && E.st === 'mira' && MU.has(E.n) && obraPausa-- > 0); else {const t0 = performance.now(); obraPaso(ms); const d = performance.now() - t0; obraPausa = Math.min(8, Math.floor(d / 1.6))}}} if (!obra && !FAST && (E.st === 'inicio' || (E.st === 'mira' && E.t > 2.2) || E.st === 'dentro')) {const w = MU.get(E.n); if (w && !w.domo) obra = {n: E.n, m: w, q: porDentro(w), fin: true}} if (!FAST && (E.st === 'inicio' || E.st === 'mira' || (E.st === 'dentro' && (!LOWQ || vista.ocio > 2500))) && fr % 30 === 7) previo(); if (!obra && !FAST && ((E.st === 'mira' && E.t > 2.2) || E.st === 'inicio')) {for (const d of E.st === 'inicio' ? [-1] : [E.dir, -E.dir]) {const q = E.n + d; if (q >= 0 && q < N && q <= AB() && !MU.has(q)) {prepara(q); break}}}
}

/* ================= las maquetas, a medida que hacen falta ================= */
const MU = new Map(), FO = new Map(), RO = new Map(); let obra = null, version = 0, SINFOTO = false;
/* prepara los programas de una escena sin parar el hilo (los compila la GPU mientras se monta lo demás) */
const compila = (s, rt = post ? post.rt : null, en = null) => {const t = renderer.getRenderTarget(); let p = null; try {renderer.setRenderTarget(rt); p = renderer.compileAsync(s, camera, en).catch(() => {})} catch (e) {} renderer.setRenderTarget(t); return Promise.race([p, new Promise(r => setTimeout(r, 4000))])};
const nueva = n => {const m = new Mundo(n, TEMAS[MAPS[n].id], armadoDe(n)); return {n, m, q: m.pasos()}};
/* empieza a montar la maqueta n, un paso por fotograma */
function prepara(n) {if (n < 0 || n >= N || MU.has(n) || obra) return; obra = nueva(n)}
/* lo que se ve al entrar: se monta después de la maqueta, también a trozos */
const porDentro = m => [() => m.envuelve(), ...(LOWQ ? [() => compacta(m.domo, m.niv), Object.assign(() => espera(m.niv), {espera: true})] : []), () => {m.domoIt = null; separa(m.domo, 'dentro'); reflejos(m.domo, .5); enCola(m.domo); compila(dentro).then(() => {m.dentroOk = true})}, () => techoDe(renderer, m)];
/* cuánto se puede montar en este fotograma: con la cámara quieta, más; andando o en una escena, solo lo que hace falta ya */
let obraPausa = 0;   // en el móvil, tras un trozo caro se descansan unos fotogramas
const obraMs = o => {const urge = !MU.has(o.n) && o.n === E.n; return E.st === 'inicio' ? 6 : E.st === 'mira' ? E.t > 1.5 || urge ? LOWQ ? .5 : 4 : 0 : E.st === 'dentro' ? urge || o.n === E.n ? 2.5 : LOWQ ? 0 : 1.5 : urge ? 2.5 : LOWQ || E.st === 'escena' ? 0 : 2};
/* avanza el montaje unos milisegundos: los pasos largos son generadores que ceden a trozos */
function obraPaso(ms = 4) {const o = obra; if (!o) return; const t0 = performance.now(); do {if (o.it) {const r = o.it.next(); if (r.done) o.it = null; else if (r.value === 'W') return} else if (o.q.length) {const f = o.q.shift(), r = f(); o.esp = f.espera; if (r && r.next) o.it = r} else if (!o.fin) {o.fin = true; termina(o, true); o.q.push(...porDentro(o.m))} else {obra = null; return}} while (performance.now() - t0 < ms)}
const acaba = o => {o.m.sinc = true; if (o.m.niv) o.m.niv.sinc = true; if (o.it) {if (!o.esp) while (!o.it.next().done); o.it = null} o.q.forEach(f => {if (f.espera) return; const r = f(); if (r && r.next) while (!r.next().done);})};
/* la maqueta n, montada ya */
function mundo(n) {n = clamp(n, 0, N - 1); if (MU.has(n)) return MU.get(n); const o = obra && obra.n === n && !obra.fin ? obra : nueva(n); if (obra === o) obra = null; acaba(o); termina(o); if (LOWQ) subeTodas(renderer); return o.m}
/* monta la maqueta n sin congelar la imagen y sigue cuando está lista (si entretanto se pide otra, gana la última) */
let cita = 0, prisa = false;
async function conMundo(n, fn) {
  const c = ++cita; if (MU.has(n) || FAST || HOLD) {fn(); return} if (obra && obra.n !== n) obra = null;
  for (const t0 = performance.now(); !MU.has(n) && performance.now() - t0 < 8000;) {prisa = true; prepara(n); await new Promise(r => requestAnimationFrame(r)); if (c !== cita) {prisa = false; return}} prisa = false;
  await Promise.race([compila(dentro), new Promise(r => setTimeout(r, 1500))]); if (c === cita) fn();
}
/* sube a la gráfica la geometría de una maqueta recién montada, poco a poco, para que no se note la primera vez que se ve */
const VISTAS = new WeakSet(), SUBE = [], TEXS = []; let sT = null, sS = null, sM = null; function sube() {
  if (LOWQ) sube1(renderer);   if (PEND.length && fr % 20 === 0) PEND.splice(0).forEach(encolaTex); if (TEXS.length && fr % 2) {renderer.initTexture(TEXS.pop()); return} if (!SUBE.length) return; if (!sT) {sT = new THREE.WebGLRenderTarget(1, 1); sS = new THREE.Scene(); sM = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({colorWrite: false, depthWrite: false})); sM.frustumCulled = false; sS.add(sM)}
  let v = 0, k = 0; const t0 = performance.now(); renderer.setRenderTarget(sT); while (SUBE.length && v < (LOWQ ? 14000 : 40000) && k++ < 10 && performance.now() - t0 < 3) {const g = SUBE.pop(); v += g.attributes.position.count; sM.geometry = g; renderer.render(sS, camera)} renderer.setRenderTarget(null);
}
/* apunta lo que hay que subir de un grupo: geometrías y texturas (descodificadas antes fuera del hilo) */
const PEND = []; function encolaTex(x) {if (!x || !x.isTexture || x.isRenderTargetTexture || VISTAS.has(x)) return; const im = x.image; if (!im) {PEND.push(x); return} VISTAS.add(x); if (im.decode) im.decode().then(() => TEXS.push(x)).catch(() => {}); else TEXS.push(x)}
function enCola(g) {const G = new Set(), T = encolaTex; g.traverse(o => {if (o.geometry && o.geometry.attributes.position) G.add(o.geometry); const mt = o.material; if (!mt) return; for (const k of ['map', 'normalMap', 'roughnessMap', 'alphaMap']) T(mt[k]); if (mt.uniforms) for (const k in mt.uniforms) T(mt.uniforms[k].value)}); TEX_TERR.forEach(T); for (const q of G) {if (!q.morphAttributes.position) {SUBE.push(q); continue} const h = new THREE.BufferGeometry(); h.attributes = q.attributes; h.index = q.index; h.boundingSphere = q.boundingSphere; SUBE.push(h)}}
function termina({n, m}, luego) {
  m.g.scale.setScalar(K); m.g.position.set(WX(n), VY0 + 14.5, -39.5); m.g.rotation.x = TILT; m.g.visible = false; ULZ.lzI.value.compose(new THREE.Vector3(0, VY0 + 14.5, -39.5), m.g.quaternion, new THREE.Vector3(K, K, K)).invert(); ULZ.lzP.value = PASO; if (LOWQ) ligero(m.g); separa(m.g, 'dentro'); reflejos(m.g, .5); dentro.add(m.g); m.tren.s = m.T.L * .04; MU.set(n, m); const A = SITIOS[n + 1] || {}; if (!DIAS[n].sinMarca || !VENTA) for (let v = 1; v <= 4; v++) m.tren.setAd(v - 1, A[v] || null); {const foto = !FO.has(n) && !SINFOTO && !(LOWQ && VITR), f = () => {m.lista = true; if (foto && MU.get(n) === m && !FO.has(n)) {fotografia(n); version++}}; if (FAST) f(); else compila(dentro, foto ? FOTORT : undefined).then(f)} enCola(m.g);
  for (const q of [...MU.keys()].sort((a, b) => Math.abs(b - E.n) - Math.abs(a - E.n))) {if (MU.size <= (LOWQ ? 3 : 5) || Math.abs(q - E.n) <= 1 || q === n || q === E.k) continue; const w = MU.get(q); olvida(w); if (w.niv) w.niv.fuera = true; dentro.remove(w.g); w.g.traverse(o => {if (o.geometry) o.geometry.dispose()}); MU.delete(q)}
}
/* foto de un escaparate: la de verdad si ya se ha montado alguna vez; si no, la de m/esc/vitrinas.webp (las 24 en una imagen, se pide al
   arrancar y la hace scripts/miniaturas.py); mientras llega, el cielo de su maqueta */
let VITR = null; const VIT = new Map(); function pideVitrinas() {new THREE.TextureLoader().load('m/esc/vitrinas.webp', t => {t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = LOWQ ? 2 : 4; const f = () => {TEXS.push(t); VITR = t; version++}; t.image.decode ? t.image.decode().then(f, f) : f()}, undefined, () => {})}
function fotoDe(n) {
  if (FO.has(n)) return FO.get(n); if (n < 0 || n >= N) return null; if (VITR) {if (!VIT.has(n)) {const t = VITR.clone(); t.repeat.set(1 / 6 - .002, 1 / 4 - .003); t.offset.set((n % 6) / 6 + .001, 1 - (Math.floor(n / 6) + 1) / 4 + .0015); t.version = VITR.version || 1; /* sin needsUpdate: la imagen ya está subida y es la misma */ VIT.set(n, t)} return VIT.get(n)}
  const T = TEMAS[MAPS[n].id], c = T ? T.cielo : ['#0a1440', '#24408a', '#c98a7a', '#f3c79a']; return canvasTex(64, 64, (g, w, h) => {const gr = g.createLinearGradient(0, 0, 0, h); c.forEach((q, i) => gr.addColorStop(i / 3 * .7, q)); gr.addColorStop(1, '#c8ccd8'); g.fillStyle = gr; g.globalAlpha = .55; g.fillStyle = '#20242c'; g.globalAlpha = 1; g.fillRect(0, 0, w, h); g.globalAlpha = .5; g.fillStyle = gr; g.fillRect(0, 0, w, h)}, 'boceto' + n);
}
/* rótulos y papeles de las tiendas de al lado, uno cada medio segundo, para que no se pinten al pasar por delante */
function previo() {for (const d of [1, -1, 2, -2, 3, -3, 4, 5, 6]) {const n = E.n + d; if (n < 0 || n >= N) continue; if (!RO.has(n)) {encolaTex(rotDe(n)); return} if (tapado(n)) {const k = `${n}|${AB()}`; if (!PREV.has(k)) {PREV.add(k); encolaTex(papelTex(n + 1, n === AB())); return}}}}
const PREV = new Set();
const rotDe = n => {if (n < 0 || n >= N) return null; if (!RO.has(n)) RO.set(n, rotuloTex(DIAS[n].rotulo, '', rotuloFondo(n), null)); return RO.get(n)};
async function ponRotulo(n, ad) {const im = ad ? await loadImg(ad.img) : null; RO.set(n, rotuloTex(ad ? ad.text || '' : DIAS[n].rotulo, ad ? ad.sub || '' : '', ad ? ad.bg : rotuloFondo(n), im)); version++}
function viste(L, n) {const c = tapado(n), key = `${n}|${version}|${c}|${AB()}`; if (L.key === key) return; L.key = key; L.pon(n, {rot: rotDe(n), papel: c ? papelTex(n >= 0 && n < N ? n + 1 : 0, n === AB()) : null, foto: fotoDe(n)})}

/* ================= las escenas de la historia ================= */
function vestir() {if (nino) return; nino = new Figura('nino', ROPAS.nino); madre = new Figura('madre', ROPAS.madre); calle.add(nino.g, madre.g)}
const snd = Object.fromEntries(Object.entries({bells, chime, whistle, suave, campana, viento, clac, chuf, tren: trenSuena, tocaNieve, sacude, llama, tintin, brilla, fugaz, silbaTren}).map(([k, f]) => [k, (...a) => {if (!FAST) f(...a)}]));
/* chispas: fuegos artificiales y polvo de nieve (un solo dibujo) */
const chispas = nubeChispas(calle, LOWQ ? 500 : 1100), chispasD = nubeChispas(dentro, LOWQ ? 260 : 520, 40), FUG = fugaces();
const COLF = [[[2.2, 1.4, .4], [2.4, 2, 1]], [[2.4, .4, .4], [2.4, 1.4, .8]], [[.4, 1, 2.6], [.9, 1.8, 2.6]], [[.5, 2.2, .8], [1.6, 2.4, .8]], [[2.2, .6, 2], [2.6, 1.6, 2.2]]];
const dipEsc = (fn, ms) => dip(fn, ms), ESCN = new Escenas({
  calle, dentro, WX, nino: () => nino, madre: () => madre, andar, mundo: n => MU.get(clamp(n, 0, N - 1)), snd,
  polvo: (x, y, z, q = 24) => chispas.lanza(x, y, z, q, 34, 74, .75, [[.75, .8, .95], [.6, .65, .8]], 3.4), vidrio: v => {VIDRIO.value = v ?? -1e5}, oscurece: v => {E.oscuro = v},
  aliento: (f, d) => aliento(f, {x: Math.cos(f.yaw) + d.x * 0, z: -Math.sin(f.yaw)}), vapor: p => {const q = alientos[alI = (alI + 1) % alientos.length]; q.position.copy(p); q.userData = {l: 1, x: 2, z: 2}},
  puesto: x => 214 + PER * Math.round((x - 214) / PER), castanera: () => {const f = barrio.gente[0]; f.fija = true; return f},
  flash: () => {const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on')}, sepia: v => document.body.classList.toggle('sepia', v), texto: t => {$('texto').textContent = t; $('texto').classList.toggle('on', !!t)}, silencio: v => silencio(v),
  luces: u => barrio.encender(u), luzTren: v => {E.tren24 = v}, tormenta: v => {E.tormenta = v}, fuegos: (x, y, z) => {chispas.lanza(x, y, z, LOWQ ? 60 : 130, 150, 46, 2.1, COLF[Math.floor(Math.random() * 5)], 11, .75); if (!FAST) {clac(); chime()}},
  hoy: v => {E.hoy = v; barrio.hoy(v)}, limpia() {this.vidrio(null); E.oscuro = 1; E.tren24 = false; barrio.encender(1); E.tormenta = 0; document.body.classList.remove('sepia'); this.texto(''); this.hoy(false); silencio(false); ESCN.congela = false},
  acaba: (id, final) => {vistas.add(id); document.body.classList.remove('escena'); E.oscuro = 1; const fin = () => {E.st = 'mira'; E.t = 0; E.x = WX(E.n); E.u = E.uT = .06; E.manual = false; E.idle = 0; E.az = E.azT = E.el = E.elT = 0; caption()}; if (final === 'llamala') {fin(); aLaVentana(); cam.p.set(WX(E.n), 76, 168); cam.l.set(WX(E.n), 76, -8); $('fin').classList.add('on'); return} dip(() => {fin(); aLaVentana(); cam.p.set(WX(E.n), 76, 168); cam.l.set(WX(E.n), 76, -8)}); E.st = 'mira'; E.t = 0},
});
/* lanza una escena en el escaparate en el que están */
function escena(id) {hideCard(); E.st = 'escena'; E.t = 0; E.manual = false; E.az = E.azT = E.el = E.elT = 0; E.x = WX(E.n) - E.dir * 46; mundo(E.n); document.body.classList.add('escena'); document.body.classList.remove('quieto'); if (!ESCN.lanza(id, E.n, E.dir)) {E.st = 'llega'; document.body.classList.remove('escena')}}
/* volver a ver la escena de un escaparate ya abierto */
function verEscena(n = E.n) {if (E.st !== 'mira' || n >= AB()) return; dip(() => {E.dir = 1; madre.g.position.set(WX(n) - 46, 0, ZM); nino.g.position.set(WX(n) - 31, 0, ZN); madre.yaw = nino.yaw = 0; detras(tG, cam.p, cam.l); escena(n + 1)})}
$('bSaltar').onclick = () => dip(() => ESCN.fin()); $('bEsc').onclick = () => {au(); verEscena()};
$('finX').onclick = () => $('fin').classList.remove('on'); $('finGo').onclick = async () => {const text = 'Acuérdate de cuando íbamos a ver los escaparates. Te llamo ahora.'; if (navigator.share) try {await navigator.share({title: 'La calle de los trenes', text, url: url()}); return} catch (e) {if (e && e.name === 'AbortError') return} try {await navigator.clipboard.writeText(`${text} ${url()}`); toast('Enlace copiado: mándaselo')} catch (e) {toast('No se ha podido copiar el enlace')}};

/* ================= entrar en un escaparate ================= */
/* cambio de plano: la imagen de ahora se queda encima y se desvanece sobre la nueva (fundido encadenado). Si no se puede copiar el
   lienzo, fundido a la luz de la calle como antes */
let dipT = 0; function dip(fn, ms = 210) {
  if (FAST) {fn(); return} const c = $('dipC'); clearTimeout(dipT);
  try {draw(); const s = Math.min(1, 900 / Math.max(canvas.width, canvas.height)), w = Math.round(canvas.width * s), h = Math.round(canvas.height * s); if (c.width !== w || c.height !== h) {c.width = w; c.height = h} c.getContext('2d').drawImage(renderer.domElement, 0, 0, w, h); c.classList.add('on'); fn(); requestAnimationFrame(() => requestAnimationFrame(() => c.classList.remove('on'))); return} catch (e) {c.classList.remove('on')}
  const el = $('dip'); el.classList.add('on'); dipT = setTimeout(() => {fn(); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('on')))}, ms);
}
/* que se note que el escaparate se pincha: un botón sobre el cristal y un marco de luz que respira */
const marcoL = (() => {const sh = new THREE.Shape(), w = VX + 2, y0 = VY0 - 1, y1 = VY1 + 1, r = 3, t = 1.7, rr = (o, w0, a, b, q) => {o.moveTo(-w0 + q, a); o.lineTo(w0 - q, a); o.quadraticCurveTo(w0, a, w0, a + q); o.lineTo(w0, b - q); o.quadraticCurveTo(w0, b, w0 - q, b); o.lineTo(-w0 + q, b); o.quadraticCurveTo(-w0, b, -w0, b - q); o.lineTo(-w0, a + q); o.quadraticCurveTo(-w0, a, -w0 + q, a)}; rr(sh, w, y0, y1, r); const h = new THREE.Path(); rr(h, w - t, y0 + t, y1 - t, r); sh.holes.push(h); const m = new THREE.Mesh(new THREE.ShapeGeometry(sh, 5), new THREE.MeshBasicMaterial({color: new THREE.Color(1.9, 1.35, .62), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false})); m.position.z = 1.6; m.visible = false; calle.add(m); return m})();
let entT = 0, entX = -1, entY = -1, sobre = false; const entV = new THREE.Vector3();
function pistaEntrar(dt, t) {
  const on = E.st === 'mira' && !tapado(E.n) && listo, b = $('entra'); entT = on ? entT + dt : 0; b.classList.toggle('on', on && entT > .5 && E.u < .97); b.classList.toggle('hov', on && sobre);
  if (on) {entV.set(WX(E.n), 97, 0).project(camera); const x = Math.round((entV.x * .5 + .5) * innerWidth), y = Math.round(clamp((.5 - entV.y * .5) * innerHeight, innerHeight * .15 + 56, innerHeight * .5)), px = clamp(x, 120, innerWidth - 120); if (Math.abs(px - entX) > .4 || Math.abs(y - entY) > .4) {entX = px; entY = y; b.style.transform = `translate(${px}px,${y}px) translate(-50%,-50%)`}}
  const o = marcoL.material, q = on ? (sobre ? .85 : (.2 + .24 * Math.sin(t * 2.2)) * sstep(.4, 1.2, entT)) : 0; o.opacity = damp(o.opacity, q, 6, dt); marcoL.visible = o.opacity > .01; if (on) marcoL.position.x = WX(E.n);
}
$('entra').onclick = () => {despierta(); entrar(E.n)};
/* al entrar, la cámara de cine graba el tren (con menos movimiento, solo si se pide) */
let CINE = !REDUCED;
function onCine(v) {const b = $('bCine'); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); document.body.classList.toggle('decine', v)}
function entrar(n, {car, ya} = {}) {
  if (E.st === 'inicio' || E.st === 'escena' || !listo) return; if (n < 0 || n >= N) return; if (tapado(n)) {if (n === E.n && E.st === 'mira') {E.manual = true; E.uT = E.uT > .5 ? .1 : 1; toca()} else if (n <= TOPE()) {ir(n); if (E.st === 'dentro') return} toast(n === AB() - 1 ? 'Ya está a punto de encenderse' : `Se enciende ${n === AB() ? cuando() : `el ${n + 1} de diciembre`}`); return}
  if (E.st === 'dentro') {if (n !== E.n) cambia(n); else if (car !== undefined) vista.setFocus({car}); return} au(); hideCard(); if (!FAST && !HOLD && !ya && !dispuesta(n)) {preparaEntrada(n, car); return}
  const X = WX(n), cerca = Math.abs(X - camera.position.x) < 270 && camera.position.z > 12, fn = directo => {if (n !== E.n) {E.dir = n > E.n ? 1 : -1; E.n = n} E.pend = undefined; E.st = 'dentro'; E.t = 2; E.k = n; E.x = X; E.md = directo ? .35 : 0; aLaVentana(); const m = mundo(n); m.g.position.set(X, VY0 + 14.5, -39.5); m.g.rotation.x = TILT; m.g.visible = true; m.envolver(); separa(m.domo, 'dentro'); reflejos(m.domo, .5); vista.entra(m, {...(directo ? {desde: {p: V3().set(0, 46, 118), l: V3().set(0, 8, 0)}, dur: 1.5} : {dur: 1.9}), cine: car === undefined && CINE}); document.body.classList.add('dentro'); E.az = E.azT = E.el = E.elT = 0; caption(); pista(); if (car !== undefined) vista.setFocus({car}); if (!FAST) {whistle()}};
  if (cerca) fn(false); else dip(() => fn(true));
}
/* entrar sin congelar la imagen: si a la maqueta le falta algo (montarse, su envoltura o que la gráfica compile sus programas), la cámara
   se arrima al cristal mientras se termina, deprisa, y entra en cuanto está */
let entrando = null; const dispuesta = n => {const m = MU.get(n); return !!m && !!m.lista && !!m.dentroOk};
async function preparaEntrada(n, car) {
  if (entrando && entrando.n === n) return; const yo = entrando = {n}, b = $('entra'), t0 = performance.now(), vale = () => entrando === yo && E.st !== 'escena' && E.st !== 'dentro' && E.st !== 'inicio';
  b.classList.add('va'); if (E.st === 'mira' && n === E.n) {E.manual = true; E.uT = Math.max(E.uT, .9)}
  while (vale() && performance.now() - t0 < 15000) {
    const m = MU.get(n); if (m && m.lista && m.domo && !m.domoIt && !(obra && obra.n === n)) {await compila(dentro); m.dentroOk = true; break}
    prisa = true; if (!m) {if (obra && obra.n !== n) obra = null; prepara(n)} else if (!m.domo && !(obra && obra.n === n)) obra = {n, m, q: porDentro(m), fin: true};
    await new Promise(r => requestAnimationFrame(r));
  }
  prisa = false; b.classList.remove('va'); const ok = vale(); if (entrando === yo) entrando = null; if (ok) entrar(n, {car, ya: true});
}
let yendo = null; const aqui = () => E.st === 'dentro' && yendo !== null ? yendo : E.n;   // a qué escaparate se está yendo, mientras se monta
function cambia(n) {yendo = n; if (!MU.has(n)) {$('capN').textContent = MAPS[n].nombre; $('capS').textContent = 'Encendiendo…'} conMundo(n, () => {if (E.st === 'dentro' && n !== E.n) cambiaYa(n); else {yendo = null; clearTimeout(dipT); $('dip').classList.remove('on'); caption()}})}
function cambiaYa(n) {yendo = n; dip(() => {yendo = null; if (E.st !== 'dentro') return; const v = MU.get(E.k); if (v) {v.modo(0); v.g.visible = false} E.md = 0; vista.sale(); E.dir = n > E.n ? 1 : -1; E.n = E.k = n; E.x = WX(n); aLaVentana(); const m = mundo(n); m.g.position.set(E.x, VY0 + 14.5, -39.5); m.g.rotation.x = TILT; m.envolver(); E.md = 1; vista.entra(m, {desde: {p: V3().set(0, 74, 150), l: V3().set(0, 6, 0)}, dur: 1.5, cine: CINE}); caption(); diCual(); hideCard(); if (!FAST) bells()})}
function salir() {
  if (E.st !== 'dentro') return; if (yendo !== null) {yendo = null; cita++} hideCard(); camera.getWorldDirection(v1); const lej = camera.position.z < -30 || v1.z > -.25; const fn = corte => {vista.sale(); madre.g.visible = nino.g.visible = true; E.st = 'mira'; E.t = 0; E.idle = 0; E.u = corte ? .7 : .95; E.uT = .12; E.manual = false; E.az = E.azT = E.el = E.elT = 0; if (corte) {E.md = 0; const m = MU.get(E.k); if (m) m.modo(0); cam.p.set(WX(E.n), 66, 34); cam.l.set(WX(E.n), 52, -36)} document.body.classList.remove('dentro'); verCalle = true; caption()};
  if (lej) dip(() => fn(true)); else fn(false);
}
function onFocus(f) {const b = $('bCam'); b.classList.toggle('on', !!(f && f.chase)); b.setAttribute('aria-pressed', !!(f && f.chase)); $('bVolverT').textContent = f ? 'Volver a la maqueta' : 'Volver a la calle'; document.body.classList.toggle('foc', !!f); if (E.st !== 'dentro') return; const w = f ? f.car - 1 : 0; if (f && !f.chase && w >= 1 && w <= 4) showCard(E.n, w); else hideCard()}
const vista = Vista({camera, canvas, onFocus, onCine, cut: v => {$('tun').style.opacity = v}, onHint: () => {E.idle = 0; despierta(); fuera()}, over: (x, y) => vista.hitCar(x, y, 6) >= 0, pick(x, y, slop) {au(); const c = vista.hitCar(x, y, slop); if (c < 0) {if (!vista.cam.focus) hideCard(); tocaMaqueta(x, y); return false} if (c === 0) {snd.silbaTren(); ultimo = 'maquina'} const f = vista.cam.focus; if (!(f && f.car === c && !f.chase)) vista.setFocus({car: c}); return true}});
let pistaOn = false; function pista() {if (store.get('advx-esc-nav') || FAST) return; pistaOn = true; const h = $('navHint'); h.innerHTML = coarse ? '<b>Un dedo</b> gira · <b>dos dedos</b> mueven y acercan · <b>toca</b> el tren para ir con él, y lo demás, a ver qué pasa' : '<b>Arrastra</b> para girar · <b>botón derecho</b> para moverte · <b>rueda</b> para acercarte · <b>pincha</b> el tren para ir con él, y lo demás, a ver qué pasa'; h.hidden = false; h.classList.remove('bye')}
function fuera() {if (!pistaOn) return; pistaOn = false; store.set('advx-esc-nav', '1'); $('navHint').classList.add('bye'); setTimeout(() => {$('navHint').hidden = true}, 260)}

/* ================= gestos en la calle: mirar alrededor, acercarse y pinchar un escaparate ================= */
const ptrs = new Map(); let pin = 0, tap = null, hov = null;
const toca = () => {E.idle = 0; lookT = performance.now(); despierta()}, enCalle = () => E.st !== 'dentro' && E.st !== 'escena';
canvas.addEventListener('pointerdown', e => {if (!enCalle()) return; try {canvas.setPointerCapture(e.pointerId)} catch (_) {} ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY}); tap = ptrs.size === 1 ? {x: e.clientX, y: e.clientY, t: e.timeStamp} : null; if (ptrs.size === 2) {const [a, b] = [...ptrs.values()]; pin = Math.hypot(a.x - b.x, a.y - b.y)} canvas.classList.add('dr'); toca()});
canvas.addEventListener('pointermove', e => {if (!enCalle()) return; const p = ptrs.get(e.pointerId); if (!p) {if (e.pointerType === 'mouse') hov = {x: e.clientX, y: e.clientY}; despierta(); return} const dx = e.clientX - p.x, dy = e.clientY - p.y; if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < (e.pointerType === 'touch' ? 10 : 5)) return; p.x = e.clientX; p.y = e.clientY; tap = null; toca();
  if (ptrs.size === 2) {const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pin > 0) zoom((d / pin - 1) * .9); pin = d; return} const k = 1.7 / Math.min(innerWidth, 900); if (E.st === 'mira') {const q = 2.3 / clamp(innerWidth, 360, 760); E.azT = cedeA(E.azT, -dx * q, -TOPA(), TOPA()); E.elT = cedeA(E.elT, dy * q * .7, -.28, .34); IN.a = IN.e = 0; IN.H.push({t: e.timeStamp, a: -dx * q, e: dy * q * .7}); if (IN.H.length > 10) IN.H.shift()} else {E.azT = clamp(E.azT + dx * k * 1.3, -2.4, 2.4); E.elT = clamp(E.elT + dy * k, -.22, .5)}});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => {if (!ptrs.has(e.pointerId)) return; const was = ev === 'pointerup' && tap && e.timeStamp - tap.t < 500; ptrs.delete(e.pointerId); if (!ptrs.size) {canvas.classList.remove('dr'); if (E.st === 'mira' && ev === 'pointerup') {const H = IN.H.filter(h => e.timeStamp - h.t < 100); if (H.length > 1) {const T0 = Math.max(.03, (H[H.length - 1].t - H[0].t) / 1000); H.shift(); IN.a = clamp(H.reduce((v, h) => v + h.a, 0) / T0, -3.5, 3.5); IN.e = clamp(H.reduce((v, h) => v + h.e, 0) / T0, -2, 2)}} IN.H.length = 0} tap = null; if (was && enCalle()) tocar(e.clientX, e.clientY)});
function zoom(d) {toca(); if (E.st === 'mira') {E.manual = true; const v = E.uT + d; if (v > 1.14) {entrar(E.n); return} E.uT = clamp(v, 0, 1.15)} else if (E.st === 'paseo') E.zsT = clamp(E.zsT + d, 0, 1)}
canvas.addEventListener('wheel', e => {if (!enCalle()) return; e.preventDefault(); const px = e.deltaY * (e.deltaMode === 1 ? 33 : 1); zoom(-clamp(px, -160, 160) * (e.ctrlKey ? .006 : .0009))}, {passive: false});
canvas.addEventListener('contextmenu', e => e.preventDefault());
const RC = new THREE.Raycaster(), ND = new THREE.Vector2(), inv = new THREE.Matrix4(), bx = new THREE.Box3(), ry = new THREE.Ray();
function rayo(x, y) {ND.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); RC.setFromCamera(ND, camera); return RC.ray}
/* qué hay bajo el dedo: un vagón o un rótulo (su marca) o el hueco de un escaparate */
function queHay(x, y) {
  const R = rayo(x, y), px = 2 * Math.tan(camera.fov * Math.PI / 360) / innerHeight; let best = null, bt = 1e9;
  {const m = MU.get(E.n); if (m && m.g.visible && E.st === 'mira' && !tapado(E.n) && m.tren.g.visible) m.tren.wag.forEach((W, i) => {if (m.tren.inTunnel(W.userData.ci)) return; W.updateWorldMatrix(true, false); inv.copy(W.matrixWorld).invert(); ry.copy(R).applyMatrix4(inv); const e = 7 * px * v3.setFromMatrixPosition(W.matrixWorld).distanceTo(R.origin) / K; bx.min.set(-3.7 - e, .4 - e, -1.6 - e); bx.max.set(3.7 + e, 4.7 + e, 1.6 + e); const h = ry.intersectBox(bx, v2); if (h) {const t = h.applyMatrix4(W.matrixWorld).distanceTo(R.origin); if (t < bt) {bt = t; best = {n: E.n, sitio: i + 1}}}})}
  for (const L of locs) {if (!L.rot.visible) continue; L.g.updateMatrixWorld(); const h = RC.intersectObject(L.rot, false)[0]; if (h && h.distance < bt) {bt = h.distance; best = {n: L.n, sitio: 'rotulo'}}}
  if (best) return best; const t = -R.origin.z / R.direction.z; if (!(t > 0)) return null; const X = R.origin.x + R.direction.x * t, Y = R.origin.y + R.direction.y * t, n = Math.round(X / PASO); return n >= 0 && n < N && Math.abs(X - n * PASO) < VX + 16 && Y > 4 && Y < VY1 + 8 && Math.abs(X - camera.position.x) < 1300 ? {n, sitio: 'cristal'} : null;
}
function tocar(x, y) {if (!listo || E.st === 'inicio') return; au(); const q = queHay(x, y); if (!q) {hideCard(); tocaCalle(x, y); return} if (q.sitio === 'rotulo') {if (q.n < AB()) {if (SITIOS[q.n + 1].rotulo || VENTA) showCard(q.n, q.sitio); else showTienda(q.n)} return} if (q.sitio === 'cristal') {entrar(q.n); return} entrar(E.n, {car: q.sitio + 1})}

/* ================= tocar el escenario: lo que no es el tren, un escaparate ni un rótulo también responde ================= */
const NIEVE_C = [[.8, .85, 1], [.62, .68, .85]], HIELO_C = [[.9, 1.1, 1.5], [.5, .7, 1.2]], LUCES_C = [[2.2, 1.5, .5], [2.2, .5, .4], [.5, 1.8, .7], [1.8, 1.6, 1.2]], SAL = new Map(); let ultimo = null;
/* estrella fugaz: cruza la pantalla hacia el centro y un poco hacia abajo, a d unidades por el rayo R (mundo) */
function estrella(R, d, sx, tam) {const r = v2.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(sx < innerWidth / 2 ? 1 : -1), u = v3.setFromMatrixColumn(camera.matrixWorld, 1); FUG.lanza(E.st === 'dentro' ? chispasD : chispas, R.at(d, v1), r.addScaledVector(u, -.42), d * 1.25, tam); snd.fugaz()}
function tocaMaqueta(x, y) {
  const m = MU.get(E.k); if (!m || E.st !== 'dentro') return null; const R = vista.ray(x, y).clone(), tg = vista.groundT(R), q = queToca(m, R, tg), r = Math.random, s = m.g.scale.x, W = (a, b, c) => m.g.localToWorld(v1.set(a, b, c));
  if (q.k === 'nieve') {for (let i = 0; i < 8; i++) m.puff(q.x + (r() - .5) * 1.2, q.y + .3, q.z + (r() - .5) * 1.2, (r() - .5) * 4, 2.4 + r() * 3, (r() - .5) * 4, .9 + r() * .7, .6, .8 + r() * .5); const p = W(q.x, q.y + .4, q.z); chispasD.lanza(p.x, p.y, p.z, 26, 9 * s, 18 * s, .8, NIEVE_C, .8 * s); snd.tocaNieve()}
  else if (q.k === 'abeto') {for (let i = 0; i < 14; i++) {const a = r() * 6.28, d = q.h * (.1 + r() * .22); m.puff(q.x + Math.cos(a) * d, q.y + q.h * (.3 + r() * .65), q.z + Math.sin(a) * d, Math.cos(a) * .8, -1.6 - r() * 2.6, Math.sin(a) * .8, .7 + r() * .6, .65, 1.1 + r() * .7)} const p = W(q.x, q.y + q.h * .7, q.z); chispasD.lanza(p.x, p.y, p.z, 34, q.h * .5 * s, 6 * s, 1.5, NIEVE_C, .7 * s, .3); snd.sacude()}
  else if (q.k === 'casa') {const on = m.casaLuz(q.ib), c = Math.cos(q.ry), sn = Math.sin(q.ry); if (on === false) {snd.clac(); for (let i = 0; i < 4; i++) m.puff(q.x + (r() - .5) * q.hw, q.y + q.hh * 1.1, q.z + (r() - .5) * q.hd, (r() - .5) * 1.2, -1 - r(), (r() - .5) * 1.2, .8 + r() * .5, .55, 1 + r() * .4)} else {if (on) {const p = W(q.x, q.y + q.hh * .55, q.z); chispasD.lanza(p.x, p.y, p.z, 18, 3.2 * s, 5 * s, .8, [[2.6, 1.9, .8], [2.2, 1.5, .6]], .8 * s, .4)} for (const sd of [-1, 1]) for (let i = 0; i < 7; i++) {const u = (r() * 2 - 1) * q.hw * .95, w = sd * (q.hd + .7); m.puff(q.x + u * c + w * sn, q.y + q.hh * (.8 + r() * .2), q.z - u * sn + w * c, sn * sd * .6, -1.2 - r() * 1.8, c * sd * .6, 1 + r() * .7, .7, 1.1 + r() * .5)} if (q.chim) for (let k = 0; k < 4; k++) m.puff(q.chim.x, q.chim.y + .2, q.chim.z, .2, 2 + k * 1.4, 0, 1.3 + k * .4, .55, 2.6 + k * .3); snd.llama()}}
  else if (q.k === 'arbol') {{const p = W(q.x, q.y + q.h * 1.02, q.z); chispasD.lanza(p.x, p.y, p.z, 30, q.r * .5 * s, s * 2, 1, [[2.6, 2.1, .9], [2.4, 2.2, 1.6]], 1.1 * s, .6)} for (let k = 0; k < 4; k++) {const p = W(q.x, q.y + q.h * (.25 + k * .22), q.z); chispasD.lanza(p.x, p.y, p.z, 26, q.r * (1 - k * .2) * s * 1.3, -s, 1.3, LUCES_C, .9 * s, .85)} snd.brilla()}
  else if (q.k === 'hielo') {const p = W(q.x, q.y + .15, q.z); chispasD.lanza(p.x, p.y, p.z, 22, 7 * s, 0, .7, HIELO_C, .75 * s, .9, v2.set(0, 2 * s, 0)); snd.tintin()}
  else if (q.k === 'aguja') {if (cambiaAguja()) {const A = m.ag, p = W(A.st.x, A.st.y + 3.86, A.st.z); chispasD.lanza(p.x, p.y, p.z, 16, 2.4 * s, 3 * s, .7, A.lado ? [[2.6, 1.6, .3], [2.2, 1.3, .3]] : [[.5, 2.4, .8], [.4, 2, .7]], .7 * s, .5)}}
  else estrella(rayo(x, y), 110 * s, x, 1.8 * s);
  return ultimo = q.k;
}
/* en la calle: el niño y la madre se vuelven y saludan; la nieve del suelo salta; de la fachada cae la nieve de la cornisa; en el cielo, una estrella fugaz */
function tocaCalle(x, y) {
  const R = rayo(x, y), d = R.direction, tg = d.y < -.004 ? -R.origin.y / d.y : Infinity, tf = d.z < -.004 ? -R.origin.z / d.z : Infinity, lim = Math.min(tg, tf);
  for (const [f, h, rr] of [[nino, 50, 11], [madre, 76, 13]]) {if (!f || !f.g.visible) continue; const p = f.g.position; for (const k of [.3, .55, .8]) {v3.set(p.x, h * k, p.z); if (R.distanceSqToPoint(v3) < rr * rr && v3.sub(R.origin).dot(d) < lim) {saluda(f); return ultimo = f === nino ? 'nino' : 'madre'}}}
  if (tf < tg && tf < 700) {const p = R.at(tf, v1); if (p.y < 420) {chispas.lanza(p.x, p.y + 12, 4, 14, 9, 70, 1.1, NIEVE_C, 2.4); snd.tocaNieve(); return ultimo = 'fachada'}}
  if (tg < 2600 && tg < tf) {const p = R.at(tg, v1); chispas.lanza(p.x, 2, p.z, 30, 32, 74, .9, NIEVE_C, 3.6); snd.tocaNieve(); return ultimo = 'nieve'}
  if (d.y > .02) {estrella(R, 420, x, 4.5); return ultimo = 'cielo'}
  return null;
}
/* se vuelve hacia ti, sonríe y saluda con la mano que lleva libre */
function saluda(f) {const s = SAL.get(f); if (s && s.t < s.d - .5) return; SAL.set(f, {t: 0, d: 2.6, g: s ? s.g : f.gesto}); f.cara(f === nino ? 'risa' : 'son'); snd.suave()}
function saludos(dt, t) {
  for (const [f, s] of SAL) {
    s.t += dt; if (s.t > s.d || E.st === 'escena') {f.cara(s.g); SAL.delete(f); continue} const k = sstep(0, .35, s.t) * sstep(s.d, s.d - .5, s.t);
    f.head.getWorldPosition(v1); let a = wrap(Math.atan2(-(camera.position.z - v1.z), camera.position.x - v1.x) - f.yaw); if (Math.abs(a) > 2.3) a = (s.lado ??= f.look.y >= 0 ? 1 : -1) * Math.PI; a = clamp(a, -1.15, 1.15); f.look.y = lerp(f.look.y, a, k); f.look.p = lerp(f.look.p, clamp((camera.position.y - v1.y) * .004, -.2, .25), k);
    const i = f.reach[1] === null ? 1 : f.reach[0] === null ? 0 : 1, o = i ? 1 : -1, sy = Math.sin(f.yaw), cy = Math.cos(f.yaw), w = Math.sin(t * 11) * (f.n ? 2.2 : 2.8); if (k < .05) continue; f.shoulder(i, v2); v2.x += sy * o * ((f.n ? 4 : 6) + w); v2.z += cy * o * ((f.n ? 4 : 6) + w); v2.y += (f.n ? 9 : 10) * k; f.reach[i] = f.reach[i] ? f.reach[i].lerp(v2, k) : v2.clone();
  }
}
/* ================= marcas ================= */
const SITIOS = Object.fromEntries(Array.from({length: NESC}, (_, i) => [i + 1, {}]));
const EJ = {1: {rotulo: null, 1: {text: 'Pastelería La Estrella', sub: 'Turrón artesano · ejemplo', bg: '#1d3a78', img: logoURL, tag: 'Patrocinado', url: 'https://www.example.com/'}, 2: {text: '¡Feliz Navidad, amama Maite!', sub: 'Ejemplo de mensaje', bg: '#b3162a'}}, 4: {1: {text: '¡Feliz Navidad, aita!', sub: 'Ejemplo de mensaje', bg: '#1c6b45'}}, 8: {1: {text: 'Juguetería El Abeto', sub: 'Ejemplo de marca', bg: '#7a1020', tag: 'Patrocinado', url: 'https://www.example.com/'}}};
async function ponMarcas() {const M = MARCAS.length || !VENTA ? marcasEsc(MARCAS, isoDay()) : EJ; for (let e = 1; e <= N; e++) {SITIOS[e] = DIAS[e - 1].sinMarca ? {} : {...M[e]}; if (SITIOS[e].rotulo) await ponRotulo(e - 1, SITIOS[e].rotulo)}}
function showCard(n, sitio) {if (DIAS[n].sinMarca || (!VENTA && !SITIOS[n + 1][sitio])) return; $('caFine').hidden = true; $('caVer').textContent = 'Visitar'; const k = n, A = SITIOS[k + 1][sitio], u = A && A.url ? cleanUrl(A.url) : '', rot = sitio === 'rotulo'; $('card').hidden = false; $('caTag').textContent = `${rot ? 'Rótulo' : 'Vagón ' + sitio} · escaparate ${k + 1}${A ? A.tag ? ' · patrocinado' : '' : ' · libre'}`; $('caName').textContent = A ? A.text || 'Imagen sin texto' : rot ? `Tu marca en «${DIAS[k].rotulo}»` : 'Pon aquí tu marca o un mensaje'; $('caSub').textContent = A ? A.sub || '' : 'Con tu imagen y un enlace a tu web'; $('caGo').hidden = !u; if (u) {$('caGo').href = u; $('caHost').textContent = hostOf(u)} $('caFree').hidden = !!A; Object.assign($('card').dataset, {k, sitio}); E.idle = 0}
function hideCard() {$('card').hidden = true}
/* lo que se vende en la tienda n: ficha con su enlace de afiliado */
const COMISION = `Si compras, la web se lleva una comisión y a ti te cuesta lo mismo. ${AVISO}`, FALTA = tagOk(CFG.TAG) ? '' : ' (Enlace de prueba: falta el código de afiliado.)', hayTienda = n => !!TIENDA[n] && !tapado(n);
function showTienda(n) {const q = TIENDA[n]; if (!q || n >= AB()) return; $('card').hidden = false; $('caTag').textContent = `${DIAS[n].rotulo} · enlace de afiliado`; $('caName').textContent = q.titulo; $('caSub').textContent = q.texto; $('caGo').hidden = false; $('caGo').href = enlaceTienda(q, CFG.TAG); $('caVer').textContent = 'Verlo en Amazon'; $('caHost').textContent = ''; $('caFree').hidden = true; const f = $('caFine'); f.hidden = false; f.textContent = COMISION + FALTA + ' '; const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Ver todas las tiendas'; b.onclick = abreTienda; f.append(b); delete $('card').dataset.sitio; $('card').dataset.k = n; E.idle = 0}
function abreTienda() {hideCard(); const L = $('tiList'); L.textContent = ''; TIENDA.forEach((q, n) => {if (!q || n >= AB()) return; const li = document.createElement('li'), a = document.createElement('a'); Object.assign(a, {href: enlaceTienda(q, CFG.TAG), target: '_blank', rel: 'noopener noreferrer nofollow sponsored'}); a.innerHTML = '<i></i><span><b></b><small></small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 16 8M9 8h7v7"/></svg>'; a.querySelector('i').textContent = n + 1; a.querySelector('b').textContent = q.titulo; a.querySelector('small').textContent = q.texto; li.append(a); L.append(li)}); $('tiFine').textContent = `Enlaces de afiliado. ${COMISION}${FALTA}`; $('tiSheet').classList.add('on'); $('tiX').focus({preventScroll: true})}
function cierraTienda() {$('tiSheet').classList.remove('on'); $('bTi').focus({preventScroll: true})}
$('tiX').onclick = cierraTienda; $('tiSheet').addEventListener('click', e => {if (e.target === $('tiSheet')) cierraTienda()}); $('bTi').onclick = () => {au(); if (!$('card').hidden && !$('caFine').hidden) hideCard(); else showTienda(E.n)}; $('bAd').hidden = !VENTA;
$('caX').onclick = hideCard; $('caFree').onclick = () => openAd($('card').dataset.sitio === 'rotulo' ? 'rot' : 'vag');
const modal = () => document.querySelector('.modal.on'), ed = {tab: 'rot', img: '', text: '', sub: '', url: '', bg: AD_BG[0]};
const edAd = () => ({text: cleanText(ed.text, 32), sub: cleanText(ed.sub, 40), bg: ed.bg, img: ed.img, url: cleanUrl(ed.url) || ''}), vacio = () => !ed.img && !cleanText(ed.text, 32) && !cleanText(ed.sub, 40);
async function drawPrev() {const a = edAd(), im = await loadImg(a.img), cv = $('adPrev'), rot = ed.tab === 'rot'; cv.height = rot ? 128 : AD_H; cv.width = AD_W; if (rot) {const t = rotuloTex(vacio() ? 'Tu marca aquí' : a.text, vacio() ? '' : a.sub, a.bg, im); cv.getContext('2d').drawImage(t.image, 0, 0); t.dispose()} else drawAd(cv, vacio() ? {text: 'Tu marca aquí', sub: 'Sube una imagen o escribe un mensaje', bg: a.bg} : {...a, im, host: a.url ? hostOf(a.url) : ''})}
function syncAd() {const rot = ed.tab === 'rot', pr = rot ? PRECIO_ROTULO : PRECIO_VAGON; $('tabRot').setAttribute('aria-selected', rot); $('tabVag').setAttribute('aria-selected', !rot); $('adLead').innerHTML = rot ? `Tu nombre en <b>el letrero de una tienda</b>, encima del escaparate, por <b>${pr} € al día</b>. Quien lo toca ve tu ficha con tu enlace.` : `Tu imagen o mensaje en los dos costados de <b>un vagón</b>, dando vueltas detrás del cristal, por <b>${pr} € al día</b>.`; $('adAsk').textContent = `Pedir este sitio · ${pr} €`; drawPrev()}
function openAd(tab) {if (tab) ed.tab = tab; hideCard(); $('adOk').hidden = true; $('adErr').textContent = ''; syncAd(); $('adSheet').classList.add('on')}
const closeAd = () => $('adSheet').classList.remove('on');
$('bAd').onclick = () => {au(); openAd()}; $('adX').onclick = closeAd; $('adSheet').addEventListener('click', e => {if (e.target === $('adSheet')) closeAd()}); $('tabRot').onclick = () => {ed.tab = 'rot'; syncAd()}; $('tabVag').onclick = () => {ed.tab = 'vag'; syncAd()};
for (const [id, k] of [['adText', 'text'], ['adSub', 'sub'], ['adUrl', 'url']]) $(id).addEventListener('input', e => {ed[k] = e.target.value; $('adErr').textContent = ''; drawPrev()});
$('adBg').innerHTML = AD_BG.map((c, i) => `<button type="button" role="radio" aria-checked="${i === 0}" aria-label="Color ${i + 1}" style="--c:${c}" data-c="${c}"></button>`).join(''); $('adBg').onclick = e => {const b = e.target.closest('button'); if (!b) return; ed.bg = b.dataset.c; $('adBg').querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x === b)); drawPrev()};
$('adFile').addEventListener('change', async e => {const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return; if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 8e6) {$('adErr').textContent = 'Usa una imagen PNG, JPG o WebP de menos de 8 MB.'; return} const u = URL.createObjectURL(f), im = await loadImg(u); URL.revokeObjectURL(u); if (!im) {$('adErr').textContent = 'No se ha podido leer la imagen.'; return} const k = Math.min(1, 800 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ed.img = c.toDataURL(f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', .9); $('adFileLbl').textContent = 'Cambiar imagen'; drawPrev()});
function adOk() {if (vacio()) {$('adErr').textContent = 'Sube una imagen o escribe un mensaje.'; return false} if (cleanUrl(ed.url) === null) {$('adErr').textContent = 'Revisa el enlace: tiene que ser una web, por ejemplo tumarca.com o instagram.com/tumarca.'; $('adUrl').focus(); return false} return true}
$('adAsk').onclick = () => {if (!adOk()) return; const rot = ed.tab === 'rot', txt = pedirTexto(edAd(), rot ? 'rotulo' : 'vagon', E.n + 1, rot ? PRECIO_ROTULO : PRECIO_VAGON), fin = ok => {$('adOk').hidden = false; $('adOk').textContent = CONTACTO ? 'Se abre tu correo con los datos puestos.' : ok ? 'Datos copiados. Pégalos en un mensaje y adjunta tu imagen.' : 'No se han podido copiar los datos.'}; try {navigator.clipboard.writeText(txt).then(() => fin(true), () => fin(false))} catch (e) {fin(false)} if (CONTACTO) {const a = document.createElement('a'); a.href = `mailto:${CONTACTO}?subject=${encodeURIComponent('Mi marca en el escaparate')}&body=${encodeURIComponent(txt)}`; a.click()}};
let previa = null; async function finPrevia() {if (!previa) return; const p = previa; previa = null; $('prevBack').hidden = true; if (p.rot) await ponRotulo(p.k, SITIOS[p.k + 1].rotulo || null); else await mundo(p.k).tren.setAd(p.i, SITIOS[p.k + 1][p.i + 1] || null)}
$('adSee').onclick = async () => {if (cleanUrl(ed.url) === null) {adOk(); return} await finPrevia(); if (E.st === 'escena' || tapado(E.n) || DIAS[E.n].sinMarca) {closeAd(); toast('Elige un escaparate ya encendido'); return} const k = E.n, rot = ed.tab === 'rot', libre = [1, 2, 3, 4].find(v => !SITIOS[k + 1][v]) || 1; previa = {k, rot, i: libre - 1}; if (rot && E.st === 'dentro') salir(); else if (!rot && E.st === 'mira') entrar(E.n, {car: libre + 1}); const a = vacio() ? {text: 'Tu marca aquí', sub: '', bg: ed.bg, img: ''} : edAd(); if (rot) await ponRotulo(k, a); else await mundo(k).tren.setAd(libre - 1, a); closeAd(); $('prevBack').hidden = false; E.manual = true; E.uT = rot ? 0 : .6; if (!rot && E.st === 'dentro') vista.setFocus({car: libre + 1}); hideCard()};
$('prevBack').onclick = async () => {await finPrevia(); openAd()};

/* ================= interfaz ================= */
const nomTren = n => TIPOS[TREN_DE[n]].nombre; let cualT = 0;
/* en el modo de fondo, el nombre del tren al cambiar de escaparate */
function diCual() {if (!FON) return; $('cuN').textContent = nomTren(E.n); $('cuS').textContent = `Escaparate ${E.n + 1} · ${MAPS[E.n].nombre}`; $('cual').classList.add('on'); clearTimeout(cualT); cualT = setTimeout(() => $('cual').classList.remove('on'), 6500)}
function caption() {const n = E.n, c = tapado(n); $('capN').textContent = c ? `${n + 1} de diciembre` : MAPS[n].nombre; $('capS').textContent = E.st === 'dentro' ? `${nomTren(n)} · ${n + 1} de ${N}` : c ? n === AB() - 1 ? 'A punto de encenderse' : `Se enciende ${n === AB() ? cuando() : `el ${n + 1}`}` : E.st === 'mira' ? `Escaparate ${n + 1} de ${N} · entrar` : E.st === 'inicio' ? '' : `De camino al escaparate ${n + 1}`; $('bPrev').disabled = n <= 0; $('bNext').disabled = n >= TOPE(); document.body.classList.toggle('conesc', E.st === 'mira' && !c); document.body.classList.toggle('contienda', (E.st === 'mira' || E.st === 'dentro') && hayTienda(n)); document.body.classList.toggle('previa', !!CAL.previa); document.body.classList.toggle('todos', !!CAL.todos); if (CAL.previa) $('pvT').textContent = CAL.todos ? 'Los 24 abiertos' : `${CAL.previa} de diciembre`}
/* vista previa: cambiar de día */
function ponDia(d) {d = clamp(d, 1, N); store.set('advx-esc-todos', '0'); dip(() => {if (E.st === 'dentro') {vista.sale(); document.body.classList.remove('dentro'); const m = MU.get(E.k); if (m) m.modo(0); E.md = 0} ESCN.fin(true); document.body.classList.remove('escena'); $('fin').classList.remove('on'); CAL = previaDe(d); vistas.clear(); E.oscuro = 1; coloca0(); E.st = 'paseo'; caption()})}
function coloca0() {E.n = CAL.todos ? 0 : Math.max(0, AB() - 1); E.dir = 1; E.rumbo = 1; E.x = WX(E.n) - 262; E.vel = 0; E.t = 0; E.k = E.n; vestir(); madre.g.position.set(E.x, 0, ZM); nino.g.position.set(E.x + DX, 0, ZN); madre.yaw = nino.yaw = 0; E.az = E.azT = E.el = E.elT = E.zs = E.zsT = 0; detras(0, cam.p, cam.l, 46)}
$('pvA').onclick = () => ponDia((CAL.previa || 1) - 1); $('pvB').onclick = () => ponDia((CAL.previa || 1) + 1); $('pvS').onclick = () => CAL.todos ? abreDias() : ponDia(CAL.previa || 1);
/* deja a los dos delante del escaparate n sin andar hasta él (si se enciende hoy y aún no se ha visto, llegan andando los últimos pasos) */
function planta(n) {
  yendo = null; if (E.st === 'dentro') {vista.sale(); document.body.classList.remove('dentro'); const m = MU.get(E.k); if (m) m.modo(0)} if (E.st === 'escena') ESCN.fin(true); document.body.classList.remove('escena'); $('fin').classList.remove('on'); hideCard();
  E.md = 0; verCalle = true; E.oscuro = 1; madre.g.visible = nino.g.visible = true; E.n = E.k = n; E.dir = E.rumbo = 1; E.pend = undefined; E.t = E.idle = 0; E.manual = false; E.az = E.azT = E.el = E.elT = E.zs = E.zsT = 0;
  if (pendiente(n)) {E.st = 'paseo'; E.x = WX(n) - 150; E.vel = 24; madre.g.position.set(E.x, 0, ZM); nino.g.position.set(E.x + DX, 0, ZN); madre.yaw = nino.yaw = 0; detras(tG, cam.p, cam.l)}
  else {mundo(n); aLaVentana(); E.st = 'mira'; E.u = E.uT = .06; cam.p.set(WX(n), 76, 168); cam.l.set(WX(n), 60, -8); if (!FAST && !tapado(n)) bells()}
  camera.position.copy(cam.p); caption();
}
/* el calendario: los 24 escaparates en pequeño; se va directo a cualquiera de los encendidos y, al de mañana, a asomarse */
const calAb = () => $('diSheet').classList.contains('on'), pronto = () => {const t = CAL.proximo ? falta(CAL.proximo) : 'mañana'; return t.startsWith('mañana') ? 'Mañana' : t.charAt(0).toUpperCase() + t.slice(1).replace(' a las', ',')};
let calFoto = null; function fotoCal() {return calFoto ||= new Promise(ok => {const im = new Image(); im.onload = () => ok(true); im.onerror = () => {calFoto = null; ok(false)}; im.src = 'm/esc/dias.webp'})}
function pintaCal() {
  const L = $('diList'), ab = AB(); if (!L.children.length) DIAS.forEach((q, n) => {const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.style.setProperty('--i', n); b.style.setProperty('--x', `${n % 6 * 20}%`); b.style.setProperty('--y', `${Math.floor(n / 6) * 100 / 3}%`); b.innerHTML = '<span class="ven-r"></span><span class="ven-c"><i></i></span><b></b>'; b.querySelector('b').textContent = n + 1; b.onclick = () => irDia(n); li.append(b); L.append(li)});
  [...L.children].forEach((li, n) => {
    const b = li.firstChild, nuevo = pendiente(n), lit = n < ab && !nuevo, man = n === ab; b.className = `ven r${n % 3} ${lit ? 'lit' : nuevo ? 'papel nuevo' : man ? 'papel man' : 'papel'}`; b.querySelector('.ven-r').textContent = lit ? DIAS[n].rotulo : nuevo ? '¡Nuevo!' : man ? pronto() : '';
    b.setAttribute('aria-label', lit ? `${n + 1} de diciembre: ${DIAS[n].rotulo}, ${nomTren(n)}` : nuevo ? `${n + 1} de diciembre: a punto de encenderse` : `${n + 1} de diciembre: se enciende ${man ? cuando() : `el ${n + 1}`}`); if (lit || nuevo || man) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true'); if (n === E.n) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current')});
  $('diLead').textContent = ab >= N ? 'Los 24 están encendidos, hasta el 10 de enero.' : ab ? `${ab} de ${N} encendidos. El siguiente, ${cuando()}.` : `El primero se enciende ${cuando()}.`;
}
function abreCal() {
  if (E.st === 'inicio' || E.st === 'escena' || FON || modal()) return; abreSon(false); hideCard(); pintaCal(); const L = $('diList'); L.classList.remove('listo'); $('diSheet').classList.add('on'); $('diSheet').firstElementChild.scrollTop = 0; $('diX').focus({preventScroll: true});
  fotoCal().then(ok => {if (!ok) return; L.style.setProperty('--sp', `url("${new URL('m/esc/dias.webp', document.baseURI)}")`); requestAnimationFrame(() => requestAnimationFrame(() => L.classList.add('listo')))});
}
function cierraCal(foco = true) {if (!calAb()) return; cita++; $('diList').querySelectorAll('.va').forEach(b => b.classList.remove('va')); $('diSheet').classList.remove('on'); if (foco) $('bDias').focus({preventScroll: true}); else if (document.activeElement) document.activeElement.blur()}
function irDia(n) {
  if (n > AB()) {$('diLead').textContent = `El ${n + 1} se enciende el ${n + 1} de diciembre a las 18:00.`; return} au(); despierta();
  if (n === E.n && (E.st === 'mira' || E.st === 'llega' || (E.st === 'dentro' && !tapado(n)))) {cierraCal(false); return} $('diList').children[n]?.firstChild.classList.add('va'); conMundo(n, () => {cierraCal(false); if (E.st === 'escena') return; if (E.st === 'dentro' && !tapado(n)) cambiaYa(n); else dip(() => {if (E.st !== 'escena') planta(n)})});
}
$('bDias').onclick = () => {au(); despierta(); abreCal()}; $('bDias').addEventListener('pointerenter', fotoCal); $('diX').onclick = () => cierraCal(); $('diSheet').addEventListener('click', e => {if (e.target === $('diSheet')) cierraCal()});
/* modo pruebas: la lista de todos los días, para entrar en cualquier circuito o ver cualquier escena */
function verDia(n, que) {
  au(); if (E.st === 'inicio') empezar(); store.set('advx-esc-todos', '1');
  conMundo(n, () => {cierraDias(); dip(() => {CAL = TODOS; vistas.add(N); planta(n); setTimeout(() => {if (E.st !== 'mira' || E.n !== n) return; if (que === 'escena') verEscena(n); else if (que === 'tren') entrar(n)}, FAST ? 0 : 420)})});
}
function abreDias() {
  hideCard(); const L = $('pdList'); if (!L.children.length) {
    const boton = (t, aria, fn) => {const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-label', aria); b.onclick = fn; return b};
    DIAS.forEach((q, n) => {const li = document.createElement('li'); li.innerHTML = '<i></i><span><b></b><small></small></span>'; li.querySelector('i').textContent = n + 1; li.querySelector('b').textContent = nomTren(n); li.querySelector('small').textContent = `${q.rotulo} · «${q.momento}»`; li.append(boton('Circuito', `Entrar en el circuito del ${n + 1}`, () => verDia(n, 'tren')), boton('Escena', `Ver la escena del ${n + 1}`, () => verDia(n, 'escena'))); L.append(li)});
  }
  $('pvSheet').classList.add('on'); [...L.children].forEach((li, n) => li.classList.toggle('hoy', n === E.n && E.st !== 'inicio')); $('pdX').focus({preventScroll: true});
}
function cierraDias() {$('pvSheet').classList.remove('on')}
$('pvD').onclick = $('iTodos').onclick = abreDias; $('pdX').onclick = cierraDias; $('pvSheet').addEventListener('click', e => {if (e.target === $('pvSheet')) cierraDias()}); $('pdFin').onclick = () => {cierraDias(); if (E.st === 'inicio') empezar(); ponDia(1)};
let toastT = 0; function toast(m) {const el = $('toast'); el.textContent = m; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600)}
let quietoT = 0; function despierta() {document.body.classList.remove('quieto'); quietoT = performance.now()}
$('bPrev').onclick = () => {au(); despierta(); ir(aqui() - 1)}; $('bNext').onclick = () => {au(); despierta(); ir(aqui() + 1)}; $('cap').onclick = () => {despierta(); if (E.st === 'dentro') vista.home(true); else entrar(E.n)};
$('bVolver').onclick = () => {au(); if (previa) return finPrevia().then(() => openAd()); if (vista.cam.focus) vista.setFocus(null); else salir()};
const mid = () => [innerWidth / 2, innerHeight / 2]; $('nIn').onclick = () => vista.zoomAt(...mid(), .62); $('nOut').onclick = () => vista.zoomAt(...mid(), 1.6); $('nRot').onclick = () => vista.turn(Math.PI / 4); $('nHome').onclick = restablece; $('bCine').onclick = () => {au(); CINE = !vista.cine; vista.setCine(CINE); E.idle = 0}; $('bCam').onclick = () => {au(); const f = vista.cam.focus; vista.toca(); vista.setFocus(f && f.chase ? null : {car: 0, chase: true})};
const pintaSon = () => $('bSon').classList.toggle('off', !sonidoOn()); pintaSon(); pintaMudo();
/* ---------- música y sonido ---------- */
const sonAb = () => $('son').classList.contains('on');
function abreSon(v) {const p = $('son'); p.classList.toggle('on', v); p.inert = !v; $('bSon').setAttribute('aria-expanded', v); if (v) {au(); pintaPista(cancion()); for (const [id, k] of SLID) {const q = $(id); q.value = Math.round(volumen(k) * 100); q.style.setProperty('--v', q.value + '%')}}}
const SLID = [['vMus', 'musica'], ['vTren', 'tren'], ['vAmb', 'amb']]; for (const [id, k] of SLID) $(id).oninput = e => {volumen(k, e.target.value / 100); e.target.style.setProperty('--v', e.target.value + '%'); pintaSon(); pintaMudo()};
function pintaMudo() {const m = !sonidoOn(); $('son').classList.toggle('mudo', m); $('sonM').setAttribute('aria-pressed', m); $('sonM').textContent = m ? 'Activar sonido' : 'Silenciar'}
const mudo = () => {setSonido(!sonidoOn()); au(); pintaSon(); pintaMudo()};
let ahT = 0; function pintaPista(p) {$('sonT').textContent = $('fonT').textContent = $('ahT').textContent = p.t; $('sonN').textContent = p.n; $('ahN').textContent = `${p.o} · ${p.n}`}
function anuncia() {if (!FON) return; $('ahora').classList.add('on'); clearTimeout(ahT); ahT = setTimeout(() => $('ahora').classList.remove('on'), 7000)}
onPista(p => {pintaPista(p); anuncia()}); $('bSon').onclick = e => {e.stopPropagation(); despierta(); abreSon(!sonAb())}; $('sonM').onclick = mudo; $('sonS').onclick = $('fonS').onclick = () => {otraPista(1); pintaSon(); pintaMudo()}; $('sonA').onclick = () => {otraPista(-1); pintaSon(); pintaMudo()}; $('sonF').onclick = () => fondo(true); $('bFon').onclick = () => fondo(true);
addEventListener('pointerdown', e => {if (sonAb() && !e.target.closest('#son,#bSon')) abreSon(false)}, true);
/* ---------- de fondo: solo el tren, con la cámara de cine, y otro escaparate cada pocos minutos ---------- */
let FON = null; const CAMBIO = 200, FULL = document.documentElement, abiertos = () => Array.from({length: Math.max(0, AB())}, (_, k) => k).filter(k => !tapado(k));
const bloqueo = async v => {try {if (v) {if (navigator.wakeLock && !document.hidden) FON.wl = await navigator.wakeLock.request('screen')} else if (FON && FON.wl) FON.wl.release()} catch (e) {}};
function fondo(v) {
  if (!!v === !!FON) return; abreSon(false);
  if (v) {
    if (E.st === 'escena' || !listo) return; if (E.st === 'inicio') empezar(); const L = abiertos(); if (!L.length) {toast('Primero mira cómo se enciende el escaparate de hoy'); return}
    au(); if (!sonidoOn()) mudo(); FON = {t: 0, mov: performance.now(), wl: null, full: false}; document.body.classList.add('fondo'); hideCard(); cierraDias(); cierraCal(false); $('tiSheet').classList.remove('on'); if (modal()) closeAd(); CINE = true;
    if (E.st !== 'dentro' || tapado(E.n)) entrar(tapado(E.n) ? L[L.length - 1] : E.n); else {vista.setFocus(null); vista.setCine(true)} bloqueo(true); mueve(); anuncia(); diCual(); pintaPista(cancion());
    if (FULL.requestFullscreen && !document.fullscreenElement && !FAST) FULL.requestFullscreen({navigationUI: 'hide'}).then(() => {if (FON) FON.full = true}).catch(() => {});
  } else {bloqueo(false); const f = FON.full; FON = null; document.body.classList.remove('fondo', 'mueve'); $('ahora').classList.remove('on'); $('cual').classList.remove('on'); if (f && document.fullscreenElement) document.exitFullscreen().catch(() => {}); despierta()}
}
function mueve() {if (!FON) return; FON.mov = performance.now(); document.body.classList.add('mueve')}
function otroTren() {const L = abiertos(); if (L.length < 2 || !FON) return; FON.t = 0; const i = L.indexOf(aqui()); cambia(L[(i + 1) % L.length])}
function pasoFondo(dt, now) {if (!FON) return; if (now - FON.mov > 3200 && !sonAb()) document.body.classList.remove('mueve'); if (E.st !== 'dentro') {if (E.st === 'escena') fondo(false); return} FON.t += dt; if (FON.t > CAMBIO && now - FON.mov > 5000) otroTren(); if (!vista.cine && !vista.flying && now - FON.mov > 14000) {if (vista.cam.focus) vista.setFocus(null); vista.setCine(true)}}
addEventListener('pointermove', e => {if (FON && (e.movementX || e.movementY || e.pointerType !== 'mouse')) mueve()}, {passive: true}); addEventListener('pointerdown', () => mueve(), {passive: true, capture: true}); $('fonX').onclick = () => fondo(false); $('fonV').onclick = otroTren;
document.addEventListener('fullscreenchange', () => {if (FON && FON.full && !document.fullscreenElement) {FON.full = false; fondo(false)}}); document.addEventListener('visibilitychange', () => {if (FON && !document.hidden) bloqueo(true)});
/* lo que se oye del tren desde donde está la cámara */
const oI = new THREE.Matrix4(), oV = new THREE.Vector3(), oO = {T: null, s: 0, w: 0, off: null, c: [0, 14, 58], d: [1, 0], nivel: 0};
function escucha() {
  const m = MU.get(E.k), st = E.st, nv = st === 'dentro' ? 1 : st === 'mira' ? .5 + .4 * E.u : st === 'escena' ? .45 : st === 'llega' || st === 'sale' ? .16 : 0; if (!m || !nv || tapado(E.n)) {callaTren(); return}
  oO.T = m.tren.T; oO.s = m.tren.s; oO.w = m.tren.w; oO.v = m.tren.v; oO.off = m.tren.off; oO.clase = m.tren.clase; oO.nivel = nv; if (st === 'dentro') {oI.copy(m.g.matrixWorld).invert(); oV.copy(camera.position).applyMatrix4(oI); oO.c[0] = oV.x; oO.c[1] = oV.y; oO.c[2] = oV.z; const e = camera.matrixWorld.elements; oO.d[0] = e[0]; oO.d[1] = e[2]} else {oO.c[0] = 0; oO.c[1] = 14; oO.c[2] = 56; oO.d[0] = 1; oO.d[1] = 0} oyeTren(oO);
}
const url = () => window.ADVX_ESC_URL || location.origin + location.pathname.replace(/pruebas\/?$/, '');   // desde /pruebas se comparte la portada
$('bShare').onclick = async () => {const m = AB() ? `🚂 Día ${AB()} · «${DIAS[AB() - 1].momento}»\n` : '🚂 ', text = `${m}¿Te acuerdas de cuando te quedabas embobado mirando los trenes de Navidad de los escaparates?`; if (navigator.share) try {await navigator.share({title: 'La calle de los trenes', text, url: url()}); return} catch (e) {if (e && e.name === 'AbortError') return} try {await navigator.clipboard.writeText(url()); toast('Enlace copiado: pégalo donde quieras')} catch (e) {toast('No se ha podido copiar el enlace')}};
/* El mando del tren («poder manejarlos», pedido por Jon el 29 de noviembre de 2026): una palanca de velocidad como la del transformador de un tren de juguete, y el silbato.
   En la muesca «Paseo» el tren va como siempre (VPASEO); hacia abajo frena hasta parar y hacia arriba va deprisa (hasta VTOP), con inercia (Tren.step). Mandas el tren de la
   maqueta en que estás: al salir a la calle, al cambiar de escaparate o al empezar una escena, vuelve a su paso. Sin servidor ni puntos: es un juguete */
const PASEO = .4, MD = {p: PASEO, k: -1, luz: true}; let mPista = store.get('advx-esc-mando') !== '1', mhT = 0;
const velDe = p => p < PASEO ? VPASEO * p / PASEO : VPASEO + (p - PASEO) / (1 - PASEO) * (VTOP - VPASEO);
const palabraMando = p => p < .02 ? 'Parado' : p === PASEO ? 'Paseo' : p < PASEO ? 'Despacio' : p > .93 ? 'A tope' : 'Deprisa';
function pintaMando() {const k = $('mK'), t = palabraMando(MD.p); k.style.setProperty('--p', MD.p); k.setAttribute('aria-valuenow', Math.round(MD.p * 100)); k.setAttribute('aria-valuetext', t); if ($('mV').textContent !== t) $('mV').textContent = t}
function mUsado() {E.idle = 0; despierta(); if (!mPista) return; mPista = false; store.set('advx-esc-mando', '1'); $('mHint').hidden = true; $('mK').classList.remove('pulsa')}
function ponMando(p) {p = clamp(p, 0, 1); if (p < .035) p = 0; else if (Math.abs(p - PASEO) < .03) p = PASEO; if (p !== MD.p) {if ((p === PASEO || p === 0) && navigator.vibrate) try {navigator.vibrate(7)} catch (e) {} MD.p = p; pintaMando()} mUsado()}
/* cada fotograma: la palanca manda en el tren de la maqueta en que estás; los demás van a su paso */
function mando() {
  if (RE) pasoRe(); const din = E.st === 'dentro', k = din ? E.k : -1;
  if (k !== MD.k) {MD.k = k; if (MD.p !== PASEO) {MD.p = PASEO; pintaMando()} if (!MD.luz) {MD.luz = true; pintaLuz()} if (din && mPista) {$('mHint').hidden = false; clearTimeout(mhT); mhT = setTimeout(() => {$('mHint').hidden = true}, 9000)} agEntra(din && MU.get(k))}
  for (const [n, m] of MU) {const t = m.tren; if (din && n === E.k) {t.vObj = velDe(MD.p); t.luces(MD.luz)} else {if (t.vObj !== VPASEO || t.v !== VPASEO) t.vObj = t.v = VPASEO; t.luces(true); if (m.apagadas) m.enciendeTodo(); if (m.ag && m.ag.lado) m.ag.lado = 0}}
  pintaAguja();
}
function pintaLuz() {const b = $('mLuz'); b.setAttribute('aria-pressed', MD.luz); b.title = MD.luz ? 'Apagar las luces del tren' : 'Encender las luces del tren'}
{const mK = $('mK'); let ded = null; const pDe = e => {const r = mK.getBoundingClientRect(); return 1 - (e.clientY - r.top - 17) / (r.height - 34)};
  if (mPista) mK.classList.add('pulsa'); pintaMando();
  mK.addEventListener('pointerdown', e => {if (e.button > 0) return; e.preventDefault(); au(); ded = e.pointerId; mK.setPointerCapture(e.pointerId); mK.classList.add('arr'); ponMando(pDe(e))});
  mK.addEventListener('pointermove', e => {if (ded === e.pointerId) ponMando(pDe(e))});
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) mK.addEventListener(ev, e => {if (ded === e.pointerId) {ded = null; mK.classList.remove('arr')}});
  mK.addEventListener('wheel', e => {e.preventDefault(); ponMando(MD.p - Math.sign(e.deltaY) * .05)}, {passive: false});
  $('mSil').onclick = () => {au(); snd.silbaTren(); ultimo = 'maquina'; mUsado()};
  $('mLuz').onclick = () => {au(); MD.luz = !MD.luz; pintaLuz(); snd.clac(); mUsado()}; pintaLuz();
  $('mMas').onclick = () => armaTren(1, false); $('mMenos').onclick = () => armaTren(-1, false); $('mCol').onclick = () => armaTren(0, true)}
/* La aguja («agujas», lo último de lo que aprobó Jon el 29-11-2026): en algunas maquetas un ramal sale de la vía principal y vuelve a ella más adelante.
   Se cambia tocándola (la palanca o la vía en la aguja), con el botón «Aguja» del mando o con la Y, y el tren va por donde esté cuando llegue a ella.
   Con el tren encima no se mueve: se queda pedida y cambia en cuanto pasa. Al salir, al cambiar de escaparate o en una escena vuelve a recto */
let agPista = store.get('advx-esc-aguja') !== '1', aghT = 0, agVis = '';
function pintaAguja() {
  const m = MU.get(E.k), A = E.st === 'dentro' && m && m.ag, v = A ? A.lado + '' + (A.lado !== A.pos ? 1 : 0) : ''; if (v === agVis) return; agVis = v; const b = $('mAg'); b.hidden = !A; if (!A) {$('agHint').hidden = true; return}
  b.dataset.lado = A.lado; b.classList.toggle('pide', A.lado !== A.pos); b.setAttribute('aria-label', A.lado ? `Aguja: por ${A.nom}` : 'Aguja: recto'); b.title = (A.lado ? `La aguja manda el tren por ${A.nom}` : 'La aguja deja el tren recto') + ' (Y para cambiarla)';
}
/* al entrar en una maqueta con aguja, la primera vez, una pista junto al botón (después de la del mando, si sale) */
function agEntra(m) {clearTimeout(aghT); $('agHint').hidden = true; if (!m || !m.ag || !agPista) {$('mAg').classList.remove('pulsa'); return} $('mAg').classList.add('pulsa'); aghT = setTimeout(() => {if (E.st !== 'dentro' || !agPista) return; const b = $('mAg'), h = $('agHint'); h.style.setProperty('--agy', Math.round(b.offsetTop + b.offsetHeight / 2 - 22) + 'px'); h.hidden = false; aghT = setTimeout(() => {h.hidden = true}, 9000)}, mPista ? 9400 : 1200)}
function agUsada() {if (!agPista) return; agPista = false; store.set('advx-esc-aguja', '1'); clearTimeout(aghT); $('agHint').hidden = true; $('mAg').classList.remove('pulsa')}
function cambiaAguja() {
  const m = MU.get(E.k); if (E.st !== 'dentro' || !m || !m.ag || !m.agG) return false; au(); const A = m.ag; A.lado ^= 1; snd.clac(); E.idle = 0; despierta(); agUsada();
  mDice(A.bloq ? 'Con el tren encima no se mueve: cambia en cuanto pase' : A.lado ? `El tren irá por ${A.nom}` : 'El tren irá recto'); pintaAguja(); return true;
}
$('mAg').onclick = () => {if (cambiaAguja()) {ultimo = 'aguja'; mUsado()}};
/* Armar tu tren («armar tu tren, para adelante», Jon, 29-11-2026): más o menos vagones y otros colores para la máquina y los vagones. Se guarda en este navegador (advx-esc-tren) y cada
   maqueta nace ya con tu tren (Mundo recibe `armado`). Al cambiarlo dentro, se monta un tren nuevo (repartido entre fotogramas) mientras el viejo sigue dando vueltas, y se cambia en cuanto está */
const PALETA = [
  {n: 'Los colores de siempre'},
  {n: 'Rojo y negro', body: 0x9c1420, trim: 0x20242c, cols: ['#a3161f', '#e6d8b8', '#7a1220', '#23405f']},
  {n: 'Verde y oro', body: 0x0e4a31, trim: 0xd9a63a, cols: ['#16492f', '#b3162a', '#e6d8b8', '#1f3a6b']},
  {n: 'Azul y oro', body: 0x1d3f8a, trim: 0xd9a63a, cols: ['#1f3a6b', '#b3162a', '#f0e4cc', '#1c6b45']},
  {n: 'Negro y rojo', body: 0x17181d, trim: 0xc8242e, cols: ['#2b2f3a', '#c8242e', '#e6d8b8', '#1c6b45']},
  {n: 'Crema y verde', body: 0xe6d8b8, trim: 0x1b5a40, cols: ['#1b5a40', '#e6d8b8', '#8f1d24', '#23405f']},
  {n: 'Morado y oro', body: 0x5a2a6e, trim: 0xe0ad45, cols: ['#5a2a6e', '#e0ad45', '#e6d8b8', '#16492f']},
];
/* escaparate → {w: vagones (1–8; sin él, los de siempre), c: colores (índice de PALETA; sin él, los de siempre)} */
const ARM = (() => {try {const o = JSON.parse(store.get('advx-esc-tren') || '{}'), r = {}; for (const k in o) {const n = +k, a = o[k]; if (n >= 0 && n < N && a && typeof a === 'object') {const w = Number.isInteger(a.w) && a.w >= 1 && a.w <= 8 ? a.w : 0, c = Number.isInteger(a.c) && a.c > 0 && a.c < PALETA.length ? a.c : 0; if (w || c) r[n] = {...(w ? {w} : null), ...(c ? {c} : null)}}} return r} catch (e) {return {}}})();
function armadoDe(n) {const a = ARM[n]; if (!a) return null; const {n: _, ...p} = PALETA[a.c || 0]; return {...p, ...(a.w ? {wagons: a.w} : null)}}
const vagonesBase = n => TIPOS[TREN_DE[n] || 'americana'].v.length;
/* cuántos vagones caben: que el tren no ocupe más de la mitad de la vía */
function maxVagones(m) {const t = m.tren, k = t.cars.length - t.maq, cola = k - t.wag.length, per = (t.off[t.maq - 1] - t.off[t.cars.length - 1]) / Math.max(1, k), fijo = t.len - per * k; return clamp(Math.floor((Math.min(m.T.L, m.ag ? m.ag.R[1].L : 1e9) * .5 - fijo) / per) - cola, 2, 8)}
let RE = null, mdT = 0;
/* lo que dice el mando junto a los botones (cuántos vagones, qué colores) */
function mDice(t) {const e = $('mDice'); e.textContent = t; e.hidden = false; clearTimeout(mdT); mdT = setTimeout(() => {e.hidden = true}, 2400)}
function armaTren(dw, col) {
  const n = E.k, m = MU.get(n); if (E.st !== 'dentro' || !m) return; mUsado(); if (RE) quitaRe();   // si pulsas otra vez con uno a medio montar, se tira y se monta el nuevo con todo lo que has pedido
  const a = {...(ARM[n] || {})}, w0 = a.w || vagonesBase(n);
  if (dw) {const w = clamp(w0 + dw, 1, maxVagones(m)); if (w === w0) {mDice(dw > 0 ? 'No caben más vagones en esta vía' : 'Un tren sin vagones no es un tren'); return} if (w === vagonesBase(n)) delete a.w; else a.w = w}
  if (col) {a.c = ((a.c || 0) + 1) % PALETA.length; if (!a.c) delete a.c}
  if (Object.keys(a).length) ARM[n] = a; else delete ARM[n]; store.set('advx-esc-tren', JSON.stringify(ARM));
  if (vista.cam.focus) vista.setFocus(null);
  const cfg = {...m.cfg0, ...armadoDe(n)}, t = new Tren(m.g, m.tren.T, {...cfg, trozos: true}); t.it.next(); t.g.visible = false; RE = {n, m, t, cfg};
  const w = a.w || vagonesBase(n); mDice(col ? PALETA[a.c || 0].n : `Tu tren: ${w} ${w === 1 ? 'vagón' : 'vagones'}`);
}
function quitaRe() {RE.m.g.remove(RE.t.g); RE.t.g.traverse(x => {if (x.isInstancedMesh) x.dispose()}); RE = null}
function pasoRe() {
  const {n, m, t, cfg} = RE; if (E.st !== 'dentro' || E.k !== n || MU.get(n) !== m) {quitaRe(); return}
  const t0 = performance.now(); for (;;) {if (t.it.next().done) break; if (!FAST && performance.now() - t0 > 3.5) return}
  // listo: el tren nuevo ocupa el sitio del viejo, a su velocidad
  const o = m.tren; t.g.userData.esTren = true; t.T = o.T; t.s = o.s; t.w = o.w; t.v = o.v; t.vObj = o.vObj; t.pose();
  if (LOWQ) {for (const _ of compacta(t.g, null)); ligero(t.g)} separa(t.g, 'dentro'); reflejos(t.g, .5);
  const A = SITIOS[n + 1] || {}; if (!DIAS[n].sinMarca || !VENTA) for (let v = 1; v <= 4; v++) t.setAd(v - 1, A[v] || null);
  enCola(t.g); t.g.visible = true; m.g.remove(o.g); o.g.traverse(x => {if (x.isInstancedMesh) x.dispose()}); m.tren = t; m.cfg = cfg; RE = null;
}
const NAVK = {ArrowLeft: [-34, 0], ArrowRight: [34, 0], ArrowUp: [0, -34], ArrowDown: [0, 34], a: [-34, 0], d: [34, 0], w: [0, -34], s: [0, 34]};
addEventListener('keydown', e => {
  if (E.st === 'escena') {if (e.key === 'Escape') $('bSaltar').click(); return}
  if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Escape') {if (sonAb()) abreSon(false); else if (FON) fondo(false); else if (calAb()) cierraCal(); else if ($('pvSheet').classList.contains('on')) cierraDias(); else if ($('tiSheet').classList.contains('on')) cierraTienda(); else if (modal()) closeAd(); else if (E.st === 'dentro' && vista.cam.focus) vista.setFocus(null); else if (!$('card').hidden) hideCard(); else salir(); return} if (modal() || (/INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range') || !listo) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (!e.repeat) {if (k === 'f') {fondo(!FON); return} if (k === 'm') {mudo(); return} if (k === 'l') {abreCal(); return} if (k === 'n') {otraPista(1); pintaSon(); pintaMudo(); return}} if (FON) {mueve(); if (k === 'ArrowRight' || k === 'ArrowLeft') otroTren(); return} if (e.target.closest && e.target.closest('#son')) return;
  if (E.st === 'dentro') {if (e.target.closest && e.target.closest('#mK') && (k === 'Home' || k === 'End' || k.startsWith('Arrow'))) {e.preventDefault(); ponMando(k === 'Home' ? 0 : k === 'End' ? 1 : MD.p + (k === 'ArrowUp' || k === 'ArrowRight' ? .05 : -.05)); return} if (NAVK[k]) {e.preventDefault(); vista.nudge(...NAVK[k])} else if (k === ']' || k === '[') ponMando(MD.p + (k === ']' ? .05 : -.05)); else if (k === ' ' && e.target === document.body) {e.preventDefault(); $('mSil').click()} else if (k === '+' || k === '=') vista.zoomAt(...mid(), .75); else if (k === '-') vista.zoomAt(...mid(), 1.34); else if (k === 'q' && !e.repeat) vista.turn(-Math.PI / 6); else if (k === 'e' && !e.repeat) vista.turn(Math.PI / 6); else if (k === '0') restablece(); else if (k === 'c' && !e.repeat) $('bCam').click(); else if (k === 'v' && !e.repeat) $('bCine').click(); else if (k === 'y' && !e.repeat && cambiaAguja()) ultimo = 'aguja'; return}
  if (k === '0') restablece(); else if (k === 'ArrowRight') ir(E.n + 1); else if (k === 'ArrowLeft') ir(E.n - 1); else if (k === 'ArrowUp' || (k === 'Enter' && e.target === document.body)) entrar(E.n); else if (k === '+' || k === '=') zoom(.12); else if (k === '-') zoom(-.12)});
/* «Restablecer la vista»: vuelve a como estaba al llegar. Dentro, a la cámara de cine (o a toda la maqueta si la apagaste); ante el cristal, sin zoom ni giro */
function restablece() {
  if (E.st === 'dentro') {vista.toca(); if (CINE) vista.setCine(true); else vista.home(true)}
  else if (E.st === 'mira') {E.manual = false; E.uT = tapado(E.n) ? .34 : portrait() ? .74 : .6; E.azT = E.elT = 0; IN.a = IN.e = 0}
  else if (E.st === 'paseo') {E.azT = E.elT = 0; E.zsT = 0}
  E.idle = 0; movido();
}
/* el botón solo sale si hay algo que restablecer */
let MOV = null; function movido() {const v = E.st === 'dentro' ? !vista.cine : E.st === 'mira' ? E.manual || Math.abs(E.azT) > .05 || Math.abs(E.elT) > .05 : E.st === 'paseo' && E.zsT > .03; if (v !== MOV) {MOV = v; document.body.classList.toggle('movido', v)}}
function empezar() {if (E.st !== 'inicio' || !listo) return; au(); $('intro').classList.add('ido'); document.body.classList.remove('espera'); E.st = 'paseo'; E.t = 0; caption(); despierta(); if (!FAST) bells()}
$('go').onclick = empezar;

/* ================= bucle ================= */
let last = performance.now(), listo = false, tG = 0, alT = 0, HOLD = false; const dbg = DEBUG || location.hash === '#medir' ? Object.assign(document.body.appendChild(document.createElement('div')), {id: 'dbg'}) : null; if (dbg) renderer.info.autoReset = false; let dN = 0, dT = 0, dM = 0, dG = 0, gpuN = ''; if (dbg) try {const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); gpuN = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 60)} catch (e) {}
function paso(dt) {tG += dt; mando(); paseo(dt, tG); camara(dt, tG); colocar(dt, tG); alT += dt; if (alT > 1.7) {alT = 0; const f = alI % 2 ? madre : nino; if (E.st !== 'dentro' && !E.hoy && (E.st !== 'mira' || f === madre)) aliento(f, {x: Math.cos(f.yaw), z: -Math.sin(f.yaw)})}}
/* pantallas de 120 o 144 Hz: se dibuja un refresco de cada dos (60 o 72 por segundo, siempre al mismo ritmo) en vez de ir a trompicones. Las de
   90 Hz van a 90 si el móvil puede y, si no, a 45 fijos */
let UMB = 10.5; const RIT = {n: 0, uno: 0, dos: 0, v: 0};
function ritmo(ms) {if (UMB > 12 || ms > 40) return; RIT.n++; if (ms > 10.4 && ms < 12.4) RIT.uno++; else if (ms > 20.4 && ms < 24.4) RIT.dos++; if (RIT.n < 180) return; if (RIT.uno > RIT.n * .12 && RIT.dos > RIT.n * .12 && RIT.uno + RIT.dos > RIT.n * .8) {if (++RIT.v >= 3 && post && post.esc <= ESCMIN + .03) UMB = 20} else RIT.v = 0; RIT.n = RIT.uno = RIT.dos = 0}
let calT = 0; function loop(now) {requestAnimationFrame(loop); if (now - last < UMB) return; const raw = (now - last) / 1000; ritmo(raw * 1000); if (TOPE30 && !ptrs.size && !vista.ptrs.size && raw < 1 / 40) return; last = now; if (!listo) return; if (!HOLD) paso(Math.min(.05, raw)); movido();
  if (!FAST || SUAVE) escucha(); pasoFondo(Math.min(.2, raw), now); if (!CAL.previa && now - calT > 20000) {calT = now; const c = estado(); if (c.abiertos !== CAL.abiertos) {CAL = c.temporada || !PRUEBAS ? c : previaDe(1)} caption(); if (calAb()) pintaCal()} if (hov && !ptrs.size && enCalle()) {const q = E.st !== 'inicio' && queHay(hov.x, hov.y); canvas.classList.toggle('pt', !!q); sobre = !!(q && q.n === E.n && q.sitio !== 'rotulo'); hov = null} if (now - quietoT > 6000 && E.st !== 'escena') document.body.classList.add('quieto'); if (post) post.fu.t.value = now / 1000;
  if (dbg) renderer.info.reset(); draw(); if (dbg) {dN++; dT += raw; dM = Math.max(dM, raw * 1000); const t = post.tq; if (t && t.n > 8) dG = t.ms / t.n; if (dT > .5) {dbg.textContent = `${Math.round(dN / dT)} fps · peor ${dM.toFixed(0)} ms · gráfica ${t ? dG.toFixed(1) + ' ms' : '—'} · escena ${(dynPR * post.esc).toFixed(2)}× de ${dynPR.toFixed(2)}× · ${renderer.info.render.calls} dc · ${(renderer.info.render.triangles / 1000).toFixed(0)}k · ${E.st}${quita ? ' · −' + quita : ''} · ${gpuN}`; dN = dT = dM = 0}}
  adapta(raw, now)}
/* 60 por segundo: se mide lo que tarda la gráfica y se ajusta a cuánta resolución se dibuja la escena (el pase final la sube con nitidez).
   Si ni al mínimo llega, se quita lo caro por orden; en un móvil que no puede, se fija a 30 para que al menos vaya parejo */
let TOPE30 = false; /* con muchos píxeles por punto bastan dos muestras por píxel */
const muestras = () => {if (!MSFIJO) post.msaa(LOWQ && post.esc * dynPR > 1.85 ? 2 : 4)};
function ponEsc(v) {post.esc = v; muestras(); post.size(post.w, post.h)}
const MS2 = [() => {MSFIJO = true; post.msaa(2)}, () => {MSFIJO = false; muestras()}], P30 = [() => {TOPE30 = true; tope30T = performance.now()}, () => {TOPE30 = false}]; let tope30T = 0;
/* lo que se quita cuando ni al mínimo llega, y cómo se devuelve */
const QUITA = LOWQ ? [[() => {SOLQ.tren = false}, () => {SOLQ.tren = true}], MS2, P30] : [MS2, [() => {UB.ssr = false}, () => {UB.ssr = true}], [() => {foco.shadow.mapSize.set(1024, 1024); if (foco.shadow.map) {foco.shadow.map.dispose(); foco.shadow.map = null}}, () => {}], [() => {post.sinFoco = true}, () => {post.sinFoco = false}], [() => {post.sinAO = true}, () => {post.sinAO = false}], [() => {foco.castShadow = vent.castShadow = false; renderer.shadowMap.enabled = false}, () => {foco.castShadow = vent.castShadow = true; renderer.shadowMap.enabled = true}], ...(coarse ? [P30] : [])];
const marcha = new Ritmo({n: ESCS.length, ini: escN, quitas: QUITA.length, holgura: coarse ? 9.2 : 10.8}); let quita = 0, estA = '', estT = 0, fT = 99, rap = 0, rapNo = false;   // en ordenador, si a la gráfica le sobra, se dibuja a lo que dé la pantalla
function aplica() {if (marcha.k !== escN) {escN = marcha.k; ponEsc(ESCS[escN])} while (quita < marcha.q) QUITA[quita++][0](); while (quita > marcha.q) QUITA[--quita][1]()}
function adapta(raw, now) {
  if (window.__noAdapt || document.hidden) return; const e = E.st + E.n + (E.st === 'dentro' ? vista.cine : ''); if (e !== estA) {estA = e; estT = now; marcha.olvida(); aplica(); const t = post.tq; if (t) {t.ms = 0; t.n = 0}}
  if (TOPE30 && now - tope30T > 20000) {marcha.q = Math.max(0, marcha.q - 1); aplica(); marcha.olvida()}
  /* solo cuentan los fotogramas en los que no se está cargando, montando ni subiendo nada: si no, la carga parece una gráfica lenta */
  const limpio = listo && E.st !== 'inicio' && raw < .12 && now - estT > 1400 && !obra && !prisa && !SUBE.length && !TEXS.length; marcha.foto(raw * 1000, limpio, now); if (limpio) fT = Math.min(fT, Math.max(raw * 1000, UMB)); if (!marcha.lista) return;
  const z = UMB > 12 ? 1.3 : clamp(fT / 16.4, .4, 1), t = post.tq, g = t && t.n > 8 ? t.ms / t.n : 0; fT = 99; if (t) {t.ms = 0; t.n = 0}
  if (!coarse && !LOWQ && g) {if (UMB === 10.5 && !rapNo && escN === 0 && g < 4.2 && marcha.D.reduce((a, b) => a + b, 0) / marcha.D.length < 17.2) {if (++rap > 2) UMB = 5.9} else if (UMB < 10 && g > 6.2) {UMB = 10.5; rapNo = true} else rap = 0}
  if (marcha.cierra(now, {g, z, tocando: E.st === 'dentro' && vista.ocio < 700, tope: TOPE30 || (UMB < 10 && g > 4.6)})) aplica();
}
const prog = (p, t) => {$('lBar').style.transform = `scaleX(${p})`; if (t) $('go').textContent = t};
/* móvil: materiales con barniz pasados a estándar */
const LIGERO = new WeakMap();
function ligero(root) {const c = LIGERO; root.traverse(o => {if (!o.isMesh || !o.material.isMeshPhysicalMaterial) return; let m = c.get(o.material); if (!m) {const p = o.material; m = new THREE.MeshStandardMaterial({color: p.color, map: p.map, roughness: Math.max(.35, p.roughness), metalness: Math.min(.6, p.metalness), emissive: p.emissive, emissiveIntensity: p.emissiveIntensity, transparent: p.transparent, opacity: p.opacity, side: p.side, vertexColors: p.vertexColors}); if (Object.hasOwn(p, 'onBeforeCompile')) {m.onBeforeCompile = p.onBeforeCompile; m.customProgramCacheKey = p.customProgramCacheKey} c.set(p, m)} o.material = m})}
/* foto de cada escaparate, para verlo de lejos sin dibujar la maqueta entera */
const FOTORT = new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType});
function fotografia(n) {const w = LOWQ ? 512 : 1024, h = Math.round(w * (VY1 - VY0) / (VX * 2)), rt = new THREE.WebGLRenderTarget(w, h, {type: THREE.HalfFloatType, samples: LOWQ ? 0 : 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter}), c = new THREE.PerspectiveCamera(2 * Math.atan((VY1 - VY0) / 2 / 170) * 180 / Math.PI, w / h, 2, 900); rt.texture.anisotropy = 8; const m = MU.get(n), oc = new Map(); todas(m.niv); dentro.children.forEach(o => {if (!o.isLight && o !== m.g && o !== foco.target) {oc.set(o, o.visible); o.visible = false}}); const p0 = m.g.position.clone(), v0 = m.g.visible; m.g.visible = true; m.g.position.set(0, VY0 + 14.5, -39.5); m.g.rotation.x = TILT; const f0 = foco.position.clone(), f1 = foco.target.position.clone(); ULZ.lzF.value = m.i % 8; const L0 = [foco.color.clone(), foco.intensity, hemiD.color.clone(), hemiD.groundColor.clone(), hemiD.intensity, ULZ.lzK.value, ULZ.faP.value.w]; {const q = m.sol && m.sol.k < 1 ? .55 : 0, S = m.sol || ESCAP; foco.color.copy(ESCAP.c).lerp(S.c, q); hemiD.color.copy(ESCAP.hs).lerp(S.hs, q); hemiD.groundColor.copy(ESCAP.hg).lerp(S.hg, q); foco.intensity = lerp(ESCAP.k, S.k, q); hemiD.intensity = lerp(ESCAP.hk, S.hk, q); ULZ.lzK.value = lerp(ESCAP.lz, S.lz, q); ULZ.faP.value.w = 0} foco.position.set(-46, 130, 78); foco.target.position.set(0, 40, -40); foco.target.updateMatrixWorld(); c.position.set(0, (VY0 + VY1) / 2, 170); c.lookAt(0, (VY0 + VY1) / 2, 0); m.update(0, 0); const tm = renderer.toneMapping, fn = dentro.fog.near, ff = dentro.fog.far; dentro.fog.near = 5000; dentro.fog.far = 6000; renderer.toneMapping = THREE.NoToneMapping; foco.shadow.needsUpdate = true; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(dentro, c); ULZ.lzF.value = -1; foco.color.copy(L0[0]); foco.intensity = L0[1]; hemiD.color.copy(L0[2]); hemiD.groundColor.copy(L0[3]); hemiD.intensity = L0[4]; ULZ.lzK.value = L0[5]; ULZ.faP.value.w = L0[6]; renderer.setRenderTarget(null); renderer.toneMapping = tm; dentro.fog.near = fn; dentro.fog.far = ff; oc.forEach((v, o) => {o.visible = v}); m.g.position.copy(p0); m.g.visible = v0; foco.position.copy(f0); foco.target.position.copy(f1); foco.target.updateMatrixWorld(); foco.shadow.needsUpdate = true; FO.set(n, rt.texture)}
/* las fotos de los materiales, antes de enseñar nada (sin esperar más de 5 s) */
const LM = THREE.DefaultLoadingManager, fotos = {n: 0, t: 0}; LM.onProgress = (u, n, t) => {fotos.n = n; fotos.t = t}; LM.onStart = (u, n, t) => {fotos.n = n; fotos.t = t};
const texturas = async () => {const t0 = performance.now(); while (fotos.n < fotos.t && performance.now() - t0 < 5000) await new Promise(r => setTimeout(r, 40))};
/* compilar no basta: la gráfica aún prepara cosas la primera vez que dibuja algo. Se dibuja ya, lejos, mientras está la portada */
function estrena(g) {
  if (E.st !== 'inicio' || g.parent || document.hidden) return; const y = g.position.y, v = g.visible, F = []; g.visible = true; g.position.y = -4000; g.traverse(o => {if (o.isMesh) {F.push([o, o.frustumCulled]); o.frustumCulled = false}}); calle.add(g); g.updateMatrixWorld(true); if (foco.shadow) vent.shadow.needsUpdate = true; let n = 0; const f = () => {if (++n < 4) {requestAnimationFrame(f); return} calle.remove(g); g.position.y = y; g.visible = v; F.forEach(([o, c]) => {o.frustumCulled = c})}; requestAnimationFrame(f);
}
async function boot() {
  resize(); preparaSombras(renderer, TILT); $('intro').classList.add('carga'); prog(.05); const fonts = document.fonts ? Promise.all(['400 80px "Alfa Slab One"', '500 40px Rubik', '400 40px Yesteryear'].map(f => document.fonts.load(f))).catch(() => {}) : null;
  await Promise.all([cargaGente(['manos', 'juguetes']), cargaPersonas(LOWQ ? ['nino', 'madre', 'madre_l'] : ['nino', 'madre', 'madre_l', 'hombre_l'])]); haceJuguetes(); prog(.4); await fonts; const QUIEN = {10: ['viejo'], 12: ['hombre'], 20: ['viejo'], 24: ['mayor', 'hombre']}, resto = cargaPersonas(QUIEN[CAL.abiertos] || []); if (REPARTO[CAL.abiertos]) await resto;
  for (let k = 0; k < 3; k++) {prog(.5 + k * .08, 'Abriendo las tiendas…'); await tick(); const t = {g: new THREE.Group()}, cp = new THREE.Group(); calle.add(t.g, cp); tiendas.push(t); locs.push(new Local(t.g, k)); lejos.push(new Local(cp, k))}
  prog(.76, 'Colgando las luces…'); await tick(); barrio = new Barrio(calle, await cargaBloque(renderer), await materiales()); huellas = new Huellas(calle); nieve = nevada(dentro, LOWQ ? 420 : 900); cristales(); await ponMarcas();
  prog(.86, 'Poniendo la bufanda…'); await tick(); vestir(); if (LOWQ) {ligero(dentro); ligero(calle)} separa(calle, 'calle'); separa(dentro, 'dentro'); reflejos(calle, .22);
  prog(.93, 'Encendiendo el escaparate…'); await tick(); const T0 = performance.now(), mar = n => {if (DEBUG) console.log(n, Math.round(performance.now() - T0))}; SINFOTO = true; pideVitrinas(); coloca0(); mar('coloca'); const pc = compila(calle); mar('compila calle'); await tick(); const m0 = mundo(E.n); mar('mundo'); m0.g.visible = true; const cd = () => {const ps = [compila(dentro, FOTORT)]; if (LOWQ) ps.push(compila(dentro, null)); return Promise.all(ps)}; const pd = cd(); mar('compila dentro'); if (E.n > 0) {await tick(); mundo(E.n - 1).g.visible = true; await cd()} mar('mundo 2'); await pd; await texturas(); if (LOWQ) subeTodas(renderer); mar('texturas'); mar('esperar dentro'); SINFOTO = false; for (const q of [E.n, E.n - 1]) if (q >= 0) {fotografia(q); version++} mar('fotos'); await pc; mar('esperar calle');
  FAST = true; paso(1 / 60); entorno(); E.st = 'inicio'; for (let i = 0; i < 30; i++) paso(1 / 30); mar('pasos'); await compila(calle); mar('programas'); FAST = false; listo = true; enCola(nino.g); enCola(madre.g); setTimeout(() => cargaPersonas(['mayor', 'hombre', 'viejo'], true).catch(() => {}), 1200); setTimeout(calientaSonido, 900); {const it = calientaFiguras(), f = () => {if (!it.next().done) setTimeout(f, 70)}; setTimeout(f, 1500)} draw(); mar('primer dibujo'); prepAu(); const cal = () => {if (E.st !== 'escena' && ESCN.calienta(AB())) {ESCN.arm.forEach(f => {if (!f.subida) {f.subida = true; enCola(f.g); compila(f.g, post ? post.rt : null, calle).then(() => estrena(f.g))}}); setTimeout(cal, 180)}}; setTimeout(cal, 400); setTimeout(() => {const g = ESCN.muestrario(); compila(g, post ? post.rt : null, calle).then(() => estrena(g))}, 700); $('intro').classList.remove('carga'); $('go').disabled = false; prog(1, 'Dame la mano'); caption();
}
boot().catch(e => {console.error(e); const f = $('fatal'); f.textContent = 'No se ha podido montar la calle. Recarga la página.'; f.hidden = false});
requestAnimationFrame(loop);

/* gancho para las pruebas */
const aPantalla = v => {v.project(camera); return {x: (v.x * .5 + .5) * innerWidth, y: (.5 - v.y * .5) * innerHeight, z: v.z}};
/* para scripts/miniaturas.py: la foto del escaparate n como imagen */
function fotoPx(n, w = 320, h = 190) {const m = mundo(n); if (!FO.has(n)) fotografia(n); const t = FO.get(n), sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({map: t, toneMapped: false})), rt = new THREE.WebGLRenderTarget(w, h, {type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace}); rt.texture.colorSpace = THREE.SRGBColorSpace; sc.add(q); renderer.setRenderTarget(rt); renderer.render(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1)); const b = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, b); renderer.setRenderTarget(null); rt.dispose(); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(b.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; g.putImageData(im, 0, 0); return c.toDataURL('image/png')}
window.__esc = {dib: () => draw(), fotoPx, nueva, fg: () => ({n: nino, m: madre}), girar(a, e) {E.azT = E.az = a; E.elT = E.el = e; lookT = performance.now()}, pasosDe: n => {MU.delete(n); const o = nueva(n), r = o.q.map(f => {let t = performance.now(), mx = 0, tot = 0; const q = () => {const d = performance.now() - t; mx = Math.max(mx, d); tot += d; t = performance.now()}, it = f(); q(); if (it && it.next) for (;;) {const e = it.next().done; q(); if (e) break} return Math.round(tot) + '/' + Math.round(mx)}); const t = performance.now(); termina(o); r.push('fin ' + Math.round(performance.now() - t)); return r}, son: motor, fondo, get fon() {return FON}, eng: {renderer, post, foco, camera, esc: v => ponEsc(v), get verCalle() {return verCalle}, get verPortal() {return verPortal}}, get listo() {return listo}, get st() {return E.st}, get n() {return E.n}, get E() {return {...E}}, empezar, ir, entrar, salir, vista, mundo, MU, locs, escena, verEscena, ponDia, abreCal, irDia, get cal() {return CAL}, get ESCN() {return ESCN}, tapado, sitios: () => SITIOS, zoom, queHay, hold: v => {HOLD = v}, scene: {calle, dentro}, get fly() {return FAST}, mando: p => {if (p !== undefined) ponMando(p); const m = MU.get(E.k), t = m && m.tren; return {p: MD.p, txt: palabraMando(MD.p), vObj: t && t.vObj, v: t && t.v, s: t && t.s, luz: t && t.luz}}, arma: {armaTren, ARM, get RE() {return !!RE}, maxVagones: () => maxVagones(MU.get(E.k))},
  aguja(l) {const m = MU.get(E.k), A = m && m.ag; if (l !== undefined && A && A.lado !== l) cambiaAguja(); const b = $('mAg'); if (!A) return {hay: false, boton: !b.hidden}; const t = m.tren, P = m.g.localToWorld(new THREE.Vector3(A.st.x, A.st.y + 2.4, A.st.z)).project(camera);
    return {hay: true, lado: A.lado, pos: A.pos, bloq: A.bloq, ruta: t.T === A.R[1] ? 1 : 0, s: t.s, L: t.T.L, v: t.v, sA: A.s, m: A.m, largo: A.largo, len: t.len, u: A.u, boton: !b.hidden, pide: b.classList.contains('pide'), dl: b.dataset.lado, pista: !$('agHint').hidden, px: [(P.x * .5 + .5) * innerWidth, (-P.y * .5 + .5) * innerHeight, P.z]}},
  step(sec, d = 1 / 30, suave = false) {const f = FAST; SUAVE = suave; for (let i = 0; i < sec / d; i++) {FAST = true; paso(d); if (obra) obraPaso(1e4)} FAST = f; SUAVE = false},
  restablece, movido: () => MOV, pruebas: PRUEBAS, enlace: () => url(), mirar(u) {E.manual = true; E.u = E.uT = u}, cam: () => ({p: cam.p.toArray().map(v => +v.toFixed(1)), l: cam.l.toArray().map(v => +v.toFixed(1))}), setCam: (p, l) => {cam.p.set(...p); cam.l.set(...l); camera.position.copy(cam.p); camera.lookAt(cam.l); camera.updateMatrixWorld(); colocar(0, tG); draw()}, pos: () => ({m: madre.g.position.toArray(), n: nino.g.position.toArray(), ym: madre.yaw, yn: nino.yaw, hn: nino.look.y}),
  fig: q => q === 'nino' ? nino : madre, toque: (x, y) => E.st === 'dentro' ? tocaMaqueta(x, y) : tocaCalle(x, y), ultimoToque: () => ultimo, chispasVivas: () => chispas.vivas + chispasD.vivas, fugaces: () => FUG.n, saludando: () => [...SAL.keys()].map(f => f === nino ? 'nino' : 'madre'),
  manos() {const mi = E.dir > 0 ? 0 : 1, a = v1.clone(), b = v1.clone(), t = (f, i, o) => {f.g.updateMatrixWorld(true); return f.manoPos(i, o)}; t(madre, mi, a); t(nino, 1 - mi, b); return a.distanceTo(b)},
  vagon(n, i) {const W = mundo(n).tren.wag[i]; W.updateWorldMatrix(true, false); return aPantalla(new THREE.Vector3(0, 3, 0).applyMatrix4(W.matrixWorld))}, ventana: n => aPantalla(new THREE.Vector3(WX(n), 70, 0)), rotulo: n => {const L = locs.find(l => l.n === n); return L ? aPantalla(L.rot.getWorldPosition(new THREE.Vector3())) : null}, figura: q => aPantalla((q === 'nino' ? nino : madre).head.getWorldPosition(new THREE.Vector3())),
  perf(n = 60, pr = 1) {const ip = dynPR, ar = renderer.info.autoReset, gl = renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const ie = post.esc; post.esc = 1; dynPR = pr; resize(); renderer.info.autoReset = false; for (let i = 0; i < 3; i++) {draw(); sync()} fr = 1; renderer.info.reset(); draw(); const c = renderer.info.render.calls, tr = renderer.info.render.triangles; const t0 = performance.now(); for (let i = 0; i < n; i++) {renderer.info.reset(); draw(); sync()} const ms = (performance.now() - t0) / n; renderer.info.autoReset = ar; post.esc = ie; dynPR = ip; resize(); return {ms: +ms.toFixed(2), calls: c, tris: tr}}};
