'use strict';
{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (x, a, b) => clamp((x - a) / (b - a));
const ease = t => t * t * (3 - 2 * t);
const still = matchMedia('(prefers-reduced-motion: reduce)');

// Avanzamento (0..1) di una sezione con contenuto fisso durante lo scorrimento.
const progress = sec => clamp(-sec.getBoundingClientRect().top / (sec.offsetHeight - innerHeight));

// Cavo a S fra due punti, come nell'editor di Urania.
const cable = (a, b, tall) => {
  const d = Math.max(24, Math.abs(tall ? b[1] - a[1] : b[0] - a[0]) / 2);
  return tall
    ? `M${a}C${a[0]},${a[1] + d} ${b[0]},${b[1] - d} ${b}`
    : `M${a}C${a[0] + d},${a[1]} ${b[0] - d},${b[1]} ${b}`;
};

const nodeHTML = (n, cls = '') =>
  `<button type="button" class="node ${cls}">${n[0]}${n[1] ? `<small>${n[1]}</small>` : ''}</button>`;

/* ---------- La foto che si sviluppa ---------- */
const film = $('.film'), app = $('.app'), screenEl = $('.screen'), hero = $('.hero');
const caps = $$('.cap'), layers = $$('.lay'), stf = $('.stf'), tags = $$('.tag');
const START = [.2, .35, .5, .65, .8];            // inizio di ogni passaggio
const STEP_NODE = [0, 0, 1, 2, 4];               // nodo mostrato dallo Schermo
const STEP_STF = [0, 1, 1, 1, 0];
const FILM = [['Carica immagine', 'pleiadi.fit'], ['Rimozione gradiente', 'Urania'],
  ['Calibrazione colore', 'SPCC, Gaia XP'], ['Stretch', 'Urania'], ['Curve', '']];
const W = 178, H = 52, GAP = 46, TOP = 22, SCREEN_Y = 112;
const board = $('.canvas .board');
board.innerHTML = '<svg aria-hidden="true"></svg>' +
  FILM.map((n, i) => nodeHTML(n, i ? '' : 'first')).join('') +
  '<div class="node last on" style="cursor:default">Schermo 1</div>';
const filmNodes = $$('.node', board), wires = $('svg', board);
filmNodes.forEach((b, i) => {
  Object.assign(b.style, { width: W + 'px', height: H + 'px', top: (i < 5 ? TOP : SCREEN_Y) + 'px', left: i * (W + GAP) + 'px' });
  if (i < 5) b.onclick = () => {
    const step = i === 0 ? 1 : i === 3 ? 4 : STEP_NODE.indexOf(i);
    scrollTo({ top: film.offsetTop + (START[step] + .075) * (film.offsetHeight - innerHeight) });
  };
});
let fit = null, monitor = null, filmStep = -2;
const measure = () => {
  // Scala e spostamento per cui lo Schermo copre tutta la finestra.
  app.style.transform = 'none';
  const a = app.getBoundingClientRect(), s = screenEl.getBoundingClientRect(), st = film.firstElementChild.getBoundingClientRect();
  const k = Math.max(st.width / s.width, st.height / s.height) * 1.01;
  fit = { k, x: st.width / 2 - (a.left - st.left) - (s.left - a.left + s.width / 2) * k,
    y: st.height / 2 - (a.top - st.top) - (s.top - a.top + s.height / 2) * k };
};
const drawFilm = () => {
  const p = progress(film);
  const z = still.matches ? (p < .1 ? 0 : 1) : ease(ramp(p, .02, .16));
  const k = fit.k + (1 - fit.k) * z;
  app.style.transform = z === 1 ? 'none' : `translate(${fit.x * (1 - z)}px,${fit.y * (1 - z)}px) scale(${k})`;
  hero.style.opacity = 1 - ramp(p, .02, .08);
  tags.forEach(t => t.style.opacity = ramp(p, .1, .16));
  hero.style.visibility = p > .085 ? 'hidden' : '';
  layers.forEach((l, i) => l.style.opacity = ramp(p, START[i] - .015, START[i] + .025));
  const step = START.filter(s => p >= s - .005).length - 1;
  if (step !== filmStep) {
    filmStep = step;
    caps.forEach((c, i) => c.classList.toggle('on', i === step));
    stf.classList.toggle('on', !!STEP_STF[step]);
  }
  // Lo Schermo segue il nodo che sta mostrando; la lavagna scorre se è stretta.
  const node = STEP_NODE[Math.max(0, step)], view = board.clientWidth, total = 5 * W + 4 * GAP;
  const wide = view >= total + W * .75, narrow = view < 500;
  const off = narrow ? view - W - 40 : W * .62 + GAP;
  const goal = node * (W + GAP) + off;
  monitor = monitor === null || still.matches ? goal : monitor + (goal - monitor) * .12;
  const moving = Math.abs(goal - monitor) > .4;
  const pan = wide ? (view - total) / 2 - W * .3 : narrow ? 16 + off - monitor : clamp(view / 2 - monitor + W * .1, view - total - off - 16, 16);
  const pos = i => i < 5 ? i * (W + GAP) + pan : monitor + pan;
  filmNodes.forEach((b, i) => { b.style.transform = `translateX(${pos(i) - i * (W + GAP)}px)`; if (i < 5) b.classList.toggle('on', i === node); });
  const y = TOP + H / 2;
  wires.innerHTML = [0, 1, 2, 3].map(i => `<path d="${cable([pos(i) + W, y], [pos(i + 1), y])}"/>`).join('') +
    `<path d="${cable([pos(node) + W, y], [monitor + pan, SCREEN_Y + H / 2])}"/>`;
  return moving;
};

/* ---------- Ricalcolo minimo ---------- */
// [nome, motore, colonna, riga, ingressi]
const G = [
  ['Carica immagine', '', 0, 1, []],
  ['Rimozione gradiente', 'GraXpert', 1, 1, [0]],
  ['Calibrazione colore', 'SPCC', 2, 1, [1]],
  ['Separazione stelle', 'StarXTerminator', 3, 1, [2]],
  ['Stretch', 'Senza stelle', 4, 0, [3]],
  ['Stretch', 'Stelle', 4, 2, [3]],
  ['Curve', '', 5, 0, [4]],
  ['Fusione', 'Screen', 6, 1, [6, 5]],
];
const graph = $('#graph'), count = $('#count');
graph.innerHTML = '<svg aria-hidden="true"></svg>' + G.map((n, i) => nodeHTML(n, i === 0 ? 'first' : i === 7 ? 'last' : '')).join('');
const gNodes = $$('.node', graph);
const layoutGraph = () => {
  const w = graph.clientWidth, tall = w < 1000;
  graph.classList.toggle('tall', tall);
  const nw = tall ? Math.min(210, (w - 16) / 2) : 148, nh = tall ? 58 : 66;
  const at = n => tall
    ? [(w - nw) * n[3] / 2, n[2] * (nh + 34)]
    : [(w - nw) * n[2] / 6, n[3] * 92];
  graph.style.height = (tall ? 7 * nh + 6 * 34 : 184 + nh) + 'px';
  gNodes.forEach((b, i) => { const [x, y] = at(G[i]); Object.assign(b.style, { left: x + 'px', top: y + 'px', width: nw + 'px', height: nh + 'px' }); });
  $('svg', graph).innerHTML = G.flatMap(n => n[4].map(j => {
    const a = at(G[j]), b = at(n);
    return `<path d="${tall ? cable([a[0] + nw / 2, a[1] + nh], [b[0] + nw / 2, b[1]], true) : cable([a[0] + nw, a[1] + nh / 2], [b[0], b[1] + nh / 2])}"/>`;
  })).join('');
};
let run = 0;
const recompute = async start => {
  const me = ++run, todo = new Set([start]);
  G.forEach((n, i) => { if (n[4].some(j => todo.has(j))) todo.add(i); });
  gNodes.forEach((b, i) => { b.classList.remove('run', 'done'); b.classList.toggle('wait', todo.has(i)); });
  const cached = G.length - todo.size, name = G[start][0];
  count.textContent = `Cambi «${name}»: ${todo.size === 1 ? 'si ricalcola 1 nodo' : `si ricalcolano ${todo.size} nodi`} su ${G.length}. ` +
    (cached ? `${cached === 1 ? 'Uno era' : `Gli altri ${cached} erano`} già in cache.` : 'È il primo della catena, quindi riparte tutto.');
  for (const i of todo) {
    gNodes[i].classList.replace('wait', 'run');
    await new Promise(r => setTimeout(r, still.matches ? 60 : 420));
    if (me !== run) return;
    gNodes[i].classList.replace('run', 'done');
  }
};
gNodes.forEach((b, i) => b.onclick = () => recompute(i));

/* ---------- Cielo: soluzione astrometrica della foto ---------- */
// Coordinate in pixel ricavate dalla posizione delle stelle nella foto (2,52″ per pixel).
const LINES = [[618, 2819, 3182.3, -250.7], [368.4, 2609.4, 2932.7, -460.3], [118.8, 2399.8, 2683, -669.9], [-130.9, 2190.2, 2433.4, -879.5],
  [-380.5, 1980.6, 2183.8, -1089.2], [-630.1, 1770.9, 1934.2, -1298.8], [-879.7, 1561.3, 1684.5, -1508.4], [-1129.4, 1351.7, 1434.9, -1718],
  [2236.9, 2406.4, -1257.8, -528.3], [2465.9, 2132.3, -1028.9, -802.4], [2694.8, 1858.2, -799.9, -1076.4], [2923.8, 1584.1, -571, -1350.5]];
const STARS = [['Alcyone', 693.7, 448.1], ['Atlas', 227.6, 153.1], ['Merope', 839.3, 862.8], ['Electra', 1352.6, 986.1], ['Maia', 1348.2, 507.7],
  ['Taygeta', 1593.7, 528.2], ['Pleione', 297.8, 56.7], ['Celaeno', 1531.9, 808], ['Asterope', 1498.9, 285.9]];
$('#grid').innerHTML = LINES.map(l => `<path d="M${l[0]},${l[1]}L${l[2]},${l[3]}"/>`).join('');
$('#names').innerHTML = STARS.map(([n, x, y], i) => {
  const left = x > 1450 || n === 'Maia';
  return `<g style="transition-delay:${.5 + i * .14}s"><circle cx="${x}" cy="${y}" r="24"/><text x="${x + (left ? -36 : 36)}" y="${y + 10}"${left ? ' text-anchor="end"' : ''}>${n}</text></g>`;
}).join('');
const sky = $('.sky');
const skySeen = new IntersectionObserver(e => { if (e[0].isIntersecting) { sky.classList.add('in'); skySeen.disconnect(); } }, { threshold: .3 });
skySeen.observe(sky);

/* ---------- Procedure ---------- */
$('#procs').innerHTML = [
  ['Rimozione gradiente', 'Urania, GraXpert'],
  ['Riduzione rumore', 'NoiseXTerminator, GraXpert, DeepSNR, Cosmic Clarity'],
  ['Deconvoluzione e nitidezza', 'BlurXTerminator, GraXpert, Cosmic Clarity'],
  ['Separazione stelle', 'StarXTerminator, StarNet2, Cosmic Clarity'],
  ['Stretch', 'Urania, con curve GHS, arcsinh, razionale e logaritmica'],
  ['Riparazione a pennello', 'Urania'],
  ['Scie dei satelliti', 'Cosmic Clarity'],
  ['Super-risoluzione', 'Cosmic Clarity'],
].map(([a, b]) => `<li><b>${a}</b><span>${b.replace('Urania', '<em>Urania</em>')}</span></li>`).join('');
$('#more').textContent = ['Plate solving', 'calibrazione fotometrica del colore', 'curve', 'saturazione per colore', 'contrasto locale', 'HDR multiscala',
  'rimozione del verde', 'rimozione del banding', 'ricostruzione delle stelle sature', 'riduzione del colore delle stelle', 'ritaglio e rotazione',
  'allineamento di più filtri', 'fusione', 'Pixel Math'].join(', ') + '.';

/* ---------- Stacking ---------- */
const stack = $('.stack'), cv = $('#frames'), ctx = cv.getContext('2d');
const N = 613, frame = new Image(), result = new Image();
const rnd = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
let thumbs = [], size = null, shown = -1;
const sizeStack = () => {
  const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  cv.width = w * d; cv.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0);
  const cols = Math.ceil(Math.sqrt(N * (w / h) / 1.4)), rows = Math.ceil(N / cols);
  const fw = Math.min(w * .92, h * .44 * 1.4);
  size = { w, h, cols, tw: w / cols, th: h / rows, fw, fh: fw / 1.4 };
  shown = -1;
};
const makeThumbs = () => {
  // Sei varianti con grana diversa: ogni scatto singolo è rumoroso.
  thumbs = Array.from({ length: 6 }, (_, k) => {
    const c = document.createElement('canvas'); c.width = 126; c.height = 90;
    const g = c.getContext('2d'); g.drawImage(frame, 0, 0, 126, 90);
    const d = g.getImageData(0, 0, 126, 90);
    for (let i = 0; i < d.data.length; i += 4) {
      const e = (rnd(i + k * 9973) - .5) * 70;
      for (let j = 0; j < 3; j++) d.data[i + j] = d.data[i + j] * .95 + e;
    }
    g.putImageData(d, 0, 0); return c;
  });
  shown = -1;
};
const drawStack = () => {
  const p = progress(stack);
  if (p === shown || !thumbs.length || !size) return;
  shown = p;
  const { w, h, cols, tw, th, fw, fh } = size, q = ramp(p, .12, .82);
  const cx = (w - fw) / 2, cy = h * .55 - fh / 2;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
  let done = 0; const fly = [];
  for (let i = 0; i < N; i++) {
    const t = ramp(q, rnd(i) * .8, rnd(i) * .8 + .2);
    if (t >= 1) { done++; continue; }
    const x = (i % cols) * tw, y = Math.floor(i / cols) * th;
    if (t > 0) { fly.push([i, ease(t), x, y]); continue; }
    ctx.drawImage(thumbs[i % 6], x + .5, y + .5, tw - 1, th - 1);
  }
  if (done) { ctx.globalAlpha = Math.pow(done / N, .6); ctx.drawImage(result, cx, cy, fw, fh); }
  for (const [i, t, x, y] of fly) {
    ctx.globalAlpha = Math.pow(1 - t, 3);
    ctx.drawImage(thumbs[i % 6], x + (cx - x) * t, y + (cy - y) * t, tw + (fw - tw) * t, th + (fh - th) * t);
  }
  ctx.globalAlpha = 1;
};
result.src = 'img/pleiadi-900.webp';
frame.onload = makeThumbs; result.onload = () => shown = -1;
frame.src = 'img/frame.webp';

/* ---------- Ciclo ---------- */
let queued = false;
const tick = () => {
  queued = false;
  const near = e => { const r = e.getBoundingClientRect(); return r.bottom > -100 && r.top < innerHeight + 100; };
  let again = false;
  if (near(film)) again = drawFilm();
  if (near(stack)) drawStack();
  if (again) ask();
};
const ask = () => { if (!queued) { queued = true; requestAnimationFrame(tick); } };
const resize = () => { measure(); layoutGraph(); sizeStack(); drawFilm(); ask(); };
addEventListener('scroll', ask, { passive: true });
addEventListener('resize', resize);
frame.addEventListener('load', ask); result.addEventListener('load', ask);
resize();
recompute(6);
}
