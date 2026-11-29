// Pruebas de los escaparates: circuitos (src/esc-vias.js) y marcas (src/esc-eco.js), sin navegador.
//   node tests/esc.test.mjs
import {strict as assert} from 'node:assert';
import {MAPS, mapaOf, atM, BW, BD, KG, KT, KB, pondE, pisteD, AG_LOCK} from '../src/esc-vias.js';
import {marcasEsc, pedirTexto, sitioDe, FACH, ESC, VAGONES} from '../src/esc-eco.js';
import {TIENDA, enlaceTienda, MARCADOR, AVISO} from '../src/esc-tienda.js';
import {Ritmo} from '../src/esc-ritmo.js';
import {N, DIAS, estado, previa, pedido, falta, tope} from '../src/esc-historia.js';
import {readFileSync} from 'node:fs';
import {MARCAS, PRECIO_ROTULO, PRECIO_VAGON, VENDER} from '../src/esc-marcas.js';

let fails = 0;
const ok = (name, fn) => {try {fn(); console.log('  ok   ' + name)} catch (e) {fails++; console.log('  FALLO ' + name + '\n        ' + e.message)}};
const ALL = MAPS.map((_, i) => mapaOf(i)), GRANDES = [1, 4, 8, 10, 13, 17, 22, 24].map(d => ALL[d - 1]);

ok('hay 24 circuitos, cerrados y dentro del tablero', () => {
  assert.equal(MAPS.length, 24); assert.equal(new Set(MAPS.map(m => m.id)).size, 24);
  for (const M of ALL) {const {T} = M; assert.ok(T.L > 380, `${M.id}: ${T.L}`); for (let i = 0; i < T.N; i++) {assert.ok(Math.abs(T.x[i]) < BW - 3.5 && Math.abs(T.z[i]) < BD - 3.5, `${M.id} se sale en ${T.x[i].toFixed(0)}, ${T.z[i].toFixed(0)}`); const j = (i + 1) % T.N; assert.ok(Math.hypot(T.x[j] - T.x[i], T.y[j] - T.y[i], T.z[j] - T.z[i]) < T.ds * 1.3)}}
});
ok('curvas suaves y cuestas de tren de juguete', () => {
  for (const M of ALL) {const {T} = M; for (let i = 0; i < T.N; i++) {const w = 8, da = Math.abs(((T.a[(i + w) % T.N] - T.a[(i - w + T.N) % T.N] + Math.PI * 3) % (Math.PI * 2)) - Math.PI); assert.ok(2 * w * T.ds / Math.max(da, 1e-6) > 9, `${M.id}: curva cerrada en ${T.x[i].toFixed(0)}, ${T.z[i].toFixed(0)}`); assert.ok(Math.abs(Math.tan(T.p[i])) < .11, `${M.id}: cuesta en ${T.x[i].toFixed(0)}, ${T.z[i].toFixed(0)}`)}}
});
ok('los circuitos tienen túnel o puentes, y los grandes casi todos las dos cosas', () => {for (const M of ALL) assert.ok(M.T.k.includes(KG), M.id); assert.ok(ALL.filter(M => M.T.runs.length).length >= 23); assert.ok(GRANDES.filter(M => M.T.runs.some(r => r.k === KT) && M.T.runs.some(r => r.k === KB)).length >= 7)});
ok('donde la vía se cruza a sí misma pasa con hueco de sobra', () => {
  let cruces = 0; for (const M of ALL) {const {T} = M, far = Math.round(40 / T.ds); for (let i = 0; i < T.N; i += 2) for (let j = i + far; j < T.N; j += 2) {if (T.N - j + i < far) continue; if (Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j]) < 4.6) {cruces++; assert.ok(Math.abs(T.y[i] - T.y[j]) > 6.8, M.id)}}} assert.ok(cruces > 0);
});
ok('el suelo llega a los raíles a ras, deja hueco bajo los puentes y cubre los túneles', () => {
  for (const M of ALL) {const {T} = M; for (let i = 0; i < T.N; i += 5) {const h = M.h(T.x[i], T.z[i]), near = [-10, -5, 5, 10].some(q => T.k[(i + q + T.N) % T.N] !== T.k[i]); if (near) continue; if (T.k[i] === KG) assert.ok(Math.abs(h - T.y[i]) < .9, `${M.id}: suelo ${h.toFixed(1)}, vía ${T.y[i].toFixed(1)}`); if (T.k[i] === KT) assert.ok(h > T.y[i] + 5.2, `${M.id}: túnel sin techo en ${T.x[i].toFixed(0)}, ${T.z[i].toFixed(0)} (${(h - T.y[i]).toFixed(1)})`); if (T.k[i] === KB) assert.ok(h < T.y[i] - .8)}}
});
ok('las agujas: el ramal sale y vuelve tangente, a ras, con curvas y cuestas de juguete, lejos de la vía principal', () => {
  const AG = ALL.filter(M => M.ag); assert.ok(AG.length >= 3, 'maquetas con aguja: ' + AG.length);
  for (const M of AG) {const {ag, T} = M, R = ag.R[1], A = ag.ramal;
    for (let i = 0; i < R.N; i++) {const j = (i + 1) % R.N, w = 8, da = Math.abs(((R.a[(i + w) % R.N] - R.a[(i - w + R.N) % R.N] + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      assert.ok(Math.hypot(R.x[j] - R.x[i], R.y[j] - R.y[i], R.z[j] - R.z[i]) < R.ds * 1.3, `${M.id}: salto en ${R.x[i].toFixed(0)}, ${R.z[i].toFixed(0)}`);
      assert.ok(2 * w * R.ds / Math.max(da, 1e-6) > 12, `${M.id}: curva cerrada en ${R.x[i].toFixed(0)}, ${R.z[i].toFixed(0)}`); assert.ok(Math.abs(Math.tan(R.p[i])) < .11, M.id); assert.ok(Math.abs(R.x[i]) < BW - 3.5 && Math.abs(R.z[i]) < BD - 3.5, M.id)}
    for (let i = 0; i < A.N; i++) assert.equal(R.k[A.i0 + i], KG, `${M.id}: el ramal va a ras`);
    for (let i = 0; i < A.N; i += 3) {assert.ok(Math.abs(M.h(A.x[i], A.z[i]) - A.y[i]) < .9, `${M.id}: suelo bajo el ramal en ${A.x[i].toFixed(0)}, ${A.z[i].toFixed(0)}`); if (i > 40 / R.ds && i < A.N - 40 / R.ds) assert.ok(A.sep[i] > 8, `${M.id}: el ramal pasa pegado a la vía principal`)}
    // la pala: los carriles se separan poco a poco, ni de golpe ni pegados mucho rato
    for (const n of [A.t0, A.N - 1 - A.t1]) assert.ok(n * R.ds > 3 && n * R.ds < 12, `${M.id}: pala de ${(n * R.ds).toFixed(1)} m`);
  }
});
ok('las agujas: las dos vueltas coinciden antes de la aguja y desde la llegada, y cabe un tren de 8 vagones', () => {
  for (const M of ALL.filter(M => M.ag)) {const {ag, T} = M, R = ag.R[1];
    for (let s = 0; s < ag.s; s += .7) {const a = atM(T, s), b = atM(R, s); assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-3, `${M.id}: s=${s}`)}
    for (let d = 0; d < T.L - ag.m[0]; d += .7) {const a = atM(T, ag.m[0] + d), b = atM(R, ag.m[1] + d); assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-3, `${M.id}: d=${d}`)}
    // el tren solo cambia de vuelta antes de la aguja: tiene que haber sitio, y los coches de atrás tienen que ir aún por el tramo común del final
    assert.ok(ag.s > AG_LOCK + 20, M.id); assert.ok(T.L - ag.m[0] > 105 && Math.abs((T.L - ag.m[0]) - (R.L - ag.m[1])) < 1e-3, M.id); assert.ok(ag.largo[1] < ag.largo[0], `${M.id}: el atajo es más corto`);
  }
});
ok('el estanque y la pista de esquí no los pisa la vía a ras',() => {for (const M of ALL) for (let i = 0; i < M.T.N; i += 3) if (M.T.k[i] === KG) {assert.ok(pondE(M, M.T.x[i], M.T.z[i]) > 1.02, M.id); assert.ok(pisteD(M, M.T.x[i], M.T.z[i]) > 5, M.id)}});
ok('las tres fachadas se reparten los escaparates: siempre hay una cerca y cada una cae en los suyos', () => {
  for (let x = -600; x < 9000; x += 37) {const n = Array.from({length: FACH}, (_, k) => sitioDe(k, x, 340)); n.forEach((q, k) => {assert.equal(((q % FACH) + FACH) % FACH, k); assert.ok(Math.abs(q * 340 - x) <= 340 * 1.5 + 1)}); assert.equal(new Set(n).size, 3)}
});
ok('el calendario: se enciende uno al día a las 18:00 y el 24 están todos', () => {
  const e = (...a) => estado(new Date(...a)); assert.equal(e(2026, 10, 24).temporada, false); assert.equal(e(2026, 11, 1, 10).abiertos, 0); assert.equal(e(2026, 11, 1, 18).abiertos, 1); assert.equal(e(2026, 11, 7, 17, 59).abiertos, 6); assert.equal(e(2026, 11, 7, 18).abiertos, 7); assert.equal(e(2026, 11, 24, 12).abiertos, 23); assert.equal(e(2026, 11, 24, 18).abiertos, 24); assert.equal(e(2026, 11, 28).abiertos, 24); assert.equal(e(2026, 11, 28).proximo, null); assert.equal(e(2026, 11, 31, 20).abiertos, 24); assert.equal(e(2027, 0, 10, 9).abiertos, 24); assert.equal(e(2027, 0, 11).temporada, false); for (const q of [e(2026, 11, 31, 20), e(2027, 0, 5, 19), e(2027, 0, 6, 9)]) assert.deepEqual(q, {abiertos: 24, proximo: null, temporada: true});
  const p = e(2026, 11, 7, 12).proximo; assert.equal(p.getDate(), 7); assert.equal(p.getHours(), 18); assert.equal(e(2026, 11, 7, 19).proximo.getDate(), 8); assert.equal(e(2026, 10, 24).proximo.getMonth(), 11);
});
ok('cuánto falta se dice con palabras y la vista previa no se sale del calendario', () => {
  const h = new Date(2026, 11, 7, 18); assert.equal(falta(h, new Date(2026, 11, 7, 17, 48)), 'en 12 min'); assert.equal(falta(h, new Date(2026, 11, 7, 9)), 'hoy a las 18:00'); assert.equal(falta(h, new Date(2026, 11, 6, 20)), 'mañana a las 18:00'); assert.equal(falta(h, new Date(2026, 10, 24)), 'el 7 de diciembre'); assert.equal(falta(h, new Date(2026, 11, 8)), 'ahora');
  assert.equal(previa(7).abiertos, 7); assert.equal(previa(0).abiertos, 1); assert.equal(previa(99).previa, 24); assert.equal(pedido('?dia=7', ''), 7); assert.equal(pedido('', '#dia-24'), 24); assert.equal(pedido('', '#dia-25'), 0); assert.equal(pedido('?dia=99', ''), 0); assert.equal(pedido('', '#otra'), 0); assert.equal(tope(0), 0); assert.equal(tope(7), 7); assert.equal(tope(24), 23);
});
ok('cada día tiene escaparate, tema, momento y escena; solo el 24 va sin marca', () => {
  const es = readFileSync(new URL('../src/esc-escenas.js', import.meta.url), 'utf8'), di = readFileSync(new URL('../src/esc-dias.js', import.meta.url), 'utf8'); assert.equal(DIAS.length, N); for (let d = 1; d <= N; d++) assert.ok(es.includes(`*d${d}()`), `escena ${d}`); assert.equal((es.match(/^  \*d\d+\(\)/gm) || []).length, N); for (const m of MAPS) if (!['pueblo', 'esqui', 'polo'].includes(m.id)) assert.ok(di.includes(`  ${m.id}: T(`) && di.includes(`  *${m.id}() {`) || di.includes(`  *${m.id}() {yield`), m.id); assert.deepEqual(DIAS.filter(d => d.sinMarca).map(d => d.d), [24]); assert.equal(new Set(DIAS.map(d => d.momento)).size, N); assert.ok(DIAS.every(d => d.momento && d.momento.length < 30)); for (const q of ['vendido', 'abrigoVacio', 'ropaDe', 'campanadas', 'cabalgata']) assert.ok(!es.toLowerCase().includes(q.toLowerCase()) && !di.toLowerCase().includes(q.toLowerCase()), q);
});
ok('las marcas salen solo en sus fechas y en sitios que existen, y una línea mal escrita no rompe nada', () => {
  const L = [{escaparate: 1, sitio: 'rotulo', desde: '2026-12-05', hasta: '2026-12-06', texto: 'Panadería <b>Ogi</b>', url: 'panaderiaogi.es', img: 'm/marcas/ogi.png', fondo: '#1d3a78'}, {escaparate: 2, sitio: 4, desde: '2026-12-05', texto: 'Un día', fondo: 'rojo'}, {escaparate: 25, sitio: 1, desde: '2026-12-05', texto: 'No existe'}, {escaparate: 2, sitio: 9, desde: '2026-12-05', texto: 'No existe'}, {escaparate: 3, sitio: 1, desde: '2026-12-05', texto: '', img: 'https://otra/x.png'}, null, 7, {escaparate: 3, sitio: 2, desde: '2026-12-05', texto: 'Raro', url: 'javascript:alert(1)'}];
  const d = marcasEsc(L, '2026-12-05'); assert.deepEqual(Object.keys(d[1]), ['rotulo']); assert.deepEqual(Object.keys(d[2]), ['4']); assert.deepEqual(Object.keys(d[3]), ['2']); assert.equal(d[3][2].url, ''); assert.equal(d[2][4].bg, '#7a1020'); assert.equal(d[1].rotulo.url, 'https://panaderiaogi.es/'); assert.ok(!/[<>]/.test(d[1].rotulo.text));
  const vacio = Object.fromEntries(Array.from({length: ESC}, (_, i) => [i + 1, {}])); assert.equal(ESC, N); assert.deepEqual(marcasEsc(L, '2026-12-07'), vacio); assert.deepEqual(marcasEsc(undefined, 'x'), vacio); assert.equal(VAGONES, MAPS[0].wagons);
});
ok('el fichero de marcas está bien escrito y la petición lleva los datos', () => {
  assert.ok(Array.isArray(MARCAS) && PRECIO_ROTULO > 0 && PRECIO_VAGON > 0); for (const m of MARCAS) assert.ok(Object.values(marcasEsc([m], m.desde)).some(e => Object.keys(e).length), 'línea que no sale nunca: ' + JSON.stringify(m));
  const t = pedirTexto({text: 'Ogi', sub: 'Roscón', url: 'https://ogi.es/', bg: '#1d3a78', img: 'x'}, 'rotulo', 2, 10); for (const q of ['rótulo', 'escaparate 2', '10 €', 'Ogi', 'Roscón', 'https://ogi.es/', 'adjunto']) assert.ok(t.includes(q), q);
});
ok('cada tienda vende algo menos el 24, y los enlaces son de Amazon con el código bien puesto', () => {
  assert.equal(TIENDA.length, N); assert.equal(TIENDA[23], null); for (const q of TIENDA.slice(0, 23)) {assert.ok(q.titulo && q.titulo.length <= 34, q.titulo); assert.ok(q.texto.length <= 70, q.texto); assert.ok(q.busqueda); assert.ok(!/€|\d+,\d\d/.test(q.titulo + q.texto), 'sin precios'); assert.ok(q.asin === '' || /^[A-Z0-9]{10}$/.test(q.asin), q.titulo)}
  const q = TIENDA[0]; assert.ok(!enlaceTienda(q, MARCADOR).includes('tag=')); assert.ok(!enlaceTienda(q, 'x"><script>').includes('tag=')); assert.ok(enlaceTienda(q, 'jon-21').startsWith('https://www.amazon.es/s?k=') && enlaceTienda(q, 'jon-21').endsWith('&tag=jon-21')); assert.equal(enlaceTienda({...q, asin: 'B0ABCDEFGH'}, 'jon-21'), 'https://www.amazon.es/dp/B0ABCDEFGH?tag=jon-21'); assert.equal(enlaceTienda(null, 'jon-21'), ''); assert.ok(AVISO.includes('Afiliado de Amazon')); assert.equal(VENDER, false);
});
/* un móvil de mentira: lo que tardan su gráfica (según el escalón) y su procesador, a 60 Hz */
const movil = ({gpu, cpu = 4, seg = 60, n = 10, ini = 5, crono = false, tiron = null}) => {const R = new Ritmo({n, ini, quitas: 3}); let now = 0, cambios = 0; while (now < seg * 1000) {const g = gpu * Math.pow(1.1, -2 * R.k), t = Math.max(g, cpu), dt = tiron && tiron(now) ? 70 : t < 16 ? 16.7 : t < 33 ? (now / 16.7 | 0) % 10 < (t - 16) / 1.67 ? 33.3 : 16.7 : 50; now += dt; R.foto(dt, true, now); if (R.lista && R.cierra(now, {g: crono ? g : 0})) cambios++} return {k: R.k, q: R.q, cambios}};
ok('el ritmo: si sobra gráfica, se dibuja a lo más fino, con cronómetro o sin él', () => {for (const crono of [true, false]) {const r = movil({gpu: 5, crono}); assert.equal(r.k, 0, JSON.stringify(r)); assert.equal(r.q, 0)}});
ok('el ritmo: si la gráfica no llega, baja hasta que llega', () => {for (const crono of [true, false]) {const r = movil({gpu: 34, crono, seg: 90}); assert.ok(r.k >= 3 && r.k <= 8, JSON.stringify(r)); assert.ok(r.cambios < 24, JSON.stringify(r))}});
ok('el ritmo: si lo lento es el procesador, no se emborrona la imagen', () => {const r = movil({gpu: 6, cpu: 24, seg: 120}); assert.ok(r.k <= 1 && r.q === 0, JSON.stringify(r))});
ok('el ritmo: con gráfica y procesador justos, no se pasa de resolución', () => {const r = movil({gpu: 30, cpu: 20, seg: 180}); assert.ok(r.k >= 2 && r.cambios < 45, JSON.stringify(r))});
ok('el ritmo: en un ordenador a 9,8 ms de gráfica vuelve a lo más fino y devuelve lo quitado', () => {const R = new Ritmo({n: 6, ini: 4, quitas: 4, holgura: 10.8}); R.q = 4; let now = 0; for (let w = 0; w < 60; w++) {const g = 6.7 * Math.pow(1.1, -2 * R.k) * (1 + R.q * .1); for (let i = 0; i < 45; i++) {now += 16.7; R.foto(16.7, true, now)} R.cierra(now, {g})} assert.equal(R.k, 0); assert.equal(R.q, 0)});
ok('el ritmo: los tirones de la carga se olvidan y vuelve a lo más fino', () => {const r = movil({gpu: 5, seg: 90, tiron: n => n < 8000 && (n / 70 | 0) % 2 === 0}); assert.equal(r.k, 0, JSON.stringify(r)); assert.equal(r.q, 0)});
console.log(fails ? `\n${fails} fallos` : '\nTodo OK'); process.exit(fails ? 1 : 0);
