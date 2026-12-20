{
'use strict';
const W = window.WALL;
const view = document.getElementById('view');
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* сховище недоступне */ } },
};

if (!W) {
  view.innerHTML = '<div class="wrap"><h1>Немає даних</h1><p>Файл data.js не знайдено. Запустіть <code>node build.js</code> у папці сайту.</p></div>';
} else {

const S = Object.assign({ spo: false, gm: false, cur: null, lf: {}, whole: {}, fopen: false, tab: 'card' }, store.get('wall.settings', {}));
delete S.f;
const saveS = () => store.set('wall.settings', S);
const HIST = store.get('wall.dice', []);
let ADV = store.get('wall.adventures', []);
const saveA = () => store.set('wall.adventures', ADV);

// ---------- індекси ----------
const DOC = new Map(), SEC = new Map(), KIDS = new Map();
for (const d of W.docs) {
  DOC.set(d.id, d);
  for (const s of d.secs) {
    s.doc = d.id; SEC.set(s.id, s);
    if (s.parent) { if (!KIDS.has(s.parent)) KIDS.set(s.parent, []); KIDS.get(s.parent).push(s); }
  }
}
// розділи документа = «глави» книги
const CHAP = new Map(), CHOF = new Map();
for (const d of W.docs) {
  const list = [];
  let cur = { id: d.id, doc: d.id, num: '', t: 'Вступ і зміст', secs: [], intro: true };
  list.push(cur);
  for (const s of d.secs) {
    if (s.level === 2) { cur = { id: s.id, doc: d.id, num: s.num, t: s.t, secs: [] }; list.push(cur); }
    cur.secs.push(s);
    CHOF.set(s.id, cur);
  }
  CHAP.set(d.id, list);
}
const ENT = new Map(W.ents.map(e => [e.id, e]));
// у відкритій версії Довідника майстра немає
const HASGUIDE = DOC.has('guide');
if (!HASGUIDE) {
  $$('a[href="#guide"]').forEach(a => { a.hidden = true; });
  $$('.ddm .gmh').forEach(s => { s.textContent = 'Ще два пункти з\'являться, коли ввімкнете «Режим майстра» в «Налаштуваннях».'; });
}
const GMWHAT = HASGUIDE ? 'Довідник майстра, Майстерня й Пригоди' : 'Майстерня й Пригоди';
const KIND = { monster: 'Монстр', creature: 'Істота', anomaly: 'Аномалія', terminal: 'Термінал', class: 'Клас', fragment: 'Фрагмент', race: 'Раса' };
const KCAT = { monster: 'bestiary', creature: 'bestiary', anomaly: 'anomaly-list', terminal: 'terminal-list', class: 'class-list', fragment: 'fragment-list', race: 'race-list' };
const ROMAN = { I: 'механічні', II: 'стихійні', III: 'хімічні й біологічні', IV: 'просторові', V: 'ментальні', VI: 'душевні', VII: 'системні' };
const MENU = { rules: 'rul', world: 'rul', classes: 'pl', races: 'pl', resonance: 'pl', best: 'dm', wallbest: 'dm', terminals: 'dm', anomalies: 'dm', guide: 'dm' };
const byNum = (doc, num) => DOC.get(doc)?.secs.find(s => s.num === num);
const fmtF = f => !f ? '—' : (f[0] === 0 && f[1] >= 99) ? 'будь-де' : f[1] >= 99 ? `${f[0]}+` : f[0] === f[1] ? String(f[0]) : `${f[0]}–${f[1]}`;
const overlap = (f, a, b) => !!f && f[0] <= b && f[1] >= a;
const tierTxt = t => t ? (t[0] === t[1] ? String(t[0]) : `${t[0]}–${t[1]}`) : '—';
const tierH = t => t ? `<span class="tier t${t[1]}">${tierTxt(t)}</span>` : '—';
const srcH = id => { const d = DOC.get(id); return d ? `<span class="src s-${id}" title="${esc(d.short)}">${esc(d.abbr || d.short)}</span>` : ''; };
const secLabel = id => { const s = SEC.get(id); return s ? `${DOC.get(s.doc).short}${s.num ? ', ' + s.num : ''}` : id; };
const titleOf = id => ENT.has(id) ? ENT.get(id).name : SEC.has(id) ? `${DOC.get(SEC.get(id).doc).short}: ${SEC.get(id).num ? SEC.get(id).num + '. ' : ''}${SEC.get(id).title}` : DOC.has(id) ? DOC.get(id).short : id;
const refA = (id, text) => `<a class="ref" href="#${esc(id)}" data-ref="${esc(id)}">${text ?? esc(titleOf(id))}</a>`;
const visible = e => S.spo || !e.spoiler;
const rnd = a => a[Math.floor(Math.random() * a.length)];
const plain = h => h.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const SPB = '<button class="spb" type="button">Спойлер книг 20–24. Натисніть, щоб показати</button>';
const spz = html => `<div class="spz">${SPB}<div>${html}</div></div>`;
const uniq = arr => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'uk'));
const fl = e => e.floors ? fmtF(e.floors) : (e.floorText || '—');

// ---------- кубики ----------
function roll(expr) {
  const s = String(expr).replace(/−/g, '-').replace(/\s+/g, '').toLowerCase();
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(s)) return null;
  let total = 0;
  const parts = [];
  for (const m of s.matchAll(/([+-]?)(?:(\d*)d(\d+)|(\d+))/g)) {
    const sg = m[1] === '-' ? -1 : 1;
    if (m[3]) {
      const n = Math.min(+(m[2] || 1), 100), f = Math.max(+m[3], 1);
      const r = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * f));
      total += sg * r.reduce((a, b) => a + b, 0);
      parts.push((sg < 0 ? '− ' : parts.length ? '+ ' : '') + `[${r.join(', ')}]`);
    } else {
      total += sg * +m[4];
      parts.push((sg < 0 ? '− ' : '+ ') + m[4]);
    }
  }
  return { e: s, t: total, d: parts.join(' ') };
}
function d20x(adv) {
  const a = 1 + Math.floor(Math.random() * 20), b = 1 + Math.floor(Math.random() * 20);
  return { e: adv ? 'd20 з перевагою' : 'd20 з перешкодою', t: adv ? Math.max(a, b) : Math.min(a, b), d: `[${a}, ${b}]` };
}
function showRoll(r) {
  if (!r) return toast('Не розумію вираз. Приклад: 2d6+3');
  HIST.unshift({ ...r, at: new Date().toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }) });
  HIST.length = Math.min(HIST.length, 30);
  store.set('wall.dice', HIST);
  toast(`<span>${esc(r.e)}</span> <b>${r.t}</b> <small>${esc(r.d)}</small>`);
  if ($('#hist')) renderHist();
}
let tt;
function toast(html, ms = 4500) {
  const t = $('#toast');
  t.innerHTML = html;
  t.hidden = false;
  clearTimeout(tt);
  tt = setTimeout(() => { t.hidden = true; }, ms);
}

// ---------- таблиці з кубиком ----------
function inRange(t, v, f) {
  const m = /^(\d+)(?:\s*[–-]\s*(\d+))?/.exec((t || '').trim());
  if (!m) return false;
  let a = +m[1], b = m[2] != null ? +m[2] : a;
  if (f === 100) { if (m[1] === '00') a = 100; if (m[2] === '00') b = 100; }
  return v >= a && v <= b;
}
function rollTable(t) {
  const cols = t.dataset.dice.split(',').map(Number);
  const head = [...t.tHead.rows[0].cells].map(c => c.textContent.trim());
  const rows = [...t.tBodies[0].rows];
  $$('.hit', t).forEach(x => x.classList.remove('hit'));
  const out = [];
  for (const c of cols) {
    const dm = /(\d*)d(\d+)/i.exec(head[c]);
    const n = +(dm[1] || 1), f = +dm[2];
    let v = 0;
    for (let i = 0; i < n; i++) v += 1 + Math.floor(Math.random() * f);
    const row = rows.find(r => inRange(r.cells[c]?.textContent, v, f));
    let text = '—';
    if (row) {
      if (cols.length > 1) { row.cells[c].classList.add('hit'); row.cells[c + 1]?.classList.add('hit'); text = row.cells[c + 1]?.textContent.trim() || '—'; }
      else { row.classList.add('hit'); text = [...row.cells].slice(1).map(x => x.textContent.trim()).filter(Boolean).join(' · '); }
    }
    out.push({ die: dm[0], v, text, head: cols.length > 1 ? head[c + 1] : head.slice(1).join(' / '), row });
  }
  return out;
}

// ---------- оздоблення вставленого html ----------
function enhance(root) {
  for (const el of $$('.spoiler', root)) {
    if (el.classList.contains('spz')) continue;
    el.classList.add('spz');
    el.insertAdjacentHTML('afterbegin', SPB);
  }
  for (const t of $$('table.roll', root)) {
    const tw = t.closest('.tw');
    if (!tw || tw.previousElementSibling?.classList.contains('rbar')) continue;
    const head = [...t.tHead.rows[0].cells].map(c => c.textContent.trim());
    const dice = t.dataset.dice.split(',').map(i => (head[+i].match(/\d*d\d+/i) || ['d?'])[0]);
    tw.insertAdjacentHTML('beforebegin', `<div class="rbar"><button class="btn sm rb" type="button">Кинути ${esc(dice.join(', '))}</button><span class="rres"></span></div>`);
  }
}

// ---------- вікно при наведенні ----------
const pop = $('#pop');
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
let popT = 0, popFor = null;
function popHtml(id) {
  if (ENT.has(id)) {
    const e = ENT.get(id);
    const html = e.html + (e.extra && ENT.has(e.extra) ? `<h3 class="xh">У Бестіарії Стіни</h3>${ENT.get(e.extra).html}` : '');
    return `<div class="ph"><b>${esc(e.name)}</b><span>${KIND[e.kind]}</span>${srcH(e.doc)}</div><div class="pb">${e.spoiler && !S.spo ? spz(html) : html}</div>`;
  }
  const s = SEC.get(id) || (DOC.has(id) ? DOC.get(id).secs[0] : null);
  if (s) {
    const kids = KIDS.get(s.id) || [];
    let html = s.html || '';
    if (html.length < 600 && kids.length) html += `<ul>${kids.map(k => `<li>${refA(k.id, `${esc(k.num)} ${k.t}`)}</li>`).join('')}</ul>`;
    return `<div class="ph"><b>${esc(DOC.get(s.doc).short)}${s.num ? ', ' + esc(s.num) : ''}</b>${srcH(s.doc)}</div><div class="pb"><h3>${s.intro ? esc(DOC.get(s.doc).title) : (s.num ? esc(s.num) + '. ' : '') + s.t}</h3>${s.spoiler && !S.spo ? spz(html) : html}</div>`;
  }
  return '';
}
function showPop(a) {
  const html = popHtml(a.dataset.ref);
  if (!html) return;
  pop.innerHTML = html;
  enhance(pop);
  pop.hidden = false;
  pop.scrollTop = 0;
  const r = a.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
  const left = Math.max(8, Math.min(r.left, innerWidth - pw - 8));
  let top = r.bottom + 8;
  if (top + ph > innerHeight - 8) top = Math.max(8, r.top - ph - 8);
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
  popFor = a;
}
function hidePop() { clearTimeout(popT); pop.hidden = true; popFor = null; }
document.addEventListener('mouseover', e => {
  if (!fine) return;
  const a = e.target.closest('a[data-ref]');
  if (a && !a.closest('.qres')) {
    if (a === popFor) { clearTimeout(popT); return; }
    clearTimeout(popT);
    popT = setTimeout(() => showPop(a), 280);
    return;
  }
  if (e.target.closest('#pop')) { clearTimeout(popT); return; }
  if (popFor || !pop.hidden) { clearTimeout(popT); popT = setTimeout(hidePop, 320); }
  else clearTimeout(popT);
});

// ---------- пошук усюди ----------
let IDX = null;
function buildIdx() {
  IDX = [];
  for (const e of W.ents) if (!e.same) IDX.push({ id: e.id, t: e.name, l: `${e.name} ${e.rus || ''}`.toLowerCase(), k: KIND[e.kind], doc: e.doc, spo: e.spoiler });
  for (const d of W.docs) for (const s of d.secs) {
    const x = plain(s.html);
    IDX.push({ id: s.id, t: s.intro ? d.title : (s.num ? s.num + '. ' : '') + s.title, l: (s.intro ? d.title : s.title).toLowerCase(), k: s.intro ? 'Документ' : 'Розділ', doc: d.id, x, xl: x.toLowerCase(), gm: d.gm, spo: s.spoiler });
  }
}
function search(q) {
  if (!IDX) buildIdx();
  const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!toks.length) return [];
  const res = [];
  for (const it of IDX) {
    if (it.gm && !S.gm) continue;
    let sc = 0;
    if (toks.every(t => it.l.includes(t))) { sc = it.x === undefined ? 100 : 70; if (it.l.startsWith(toks[0])) sc += 30; }
    else if (it.xl && toks.every(t => it.xl.includes(t))) sc = 10 + Math.min(25, it.xl.split(toks[0]).length - 1);
    if (sc) res.push([sc - (it.spo && !S.spo ? 5 : 0), it]);
  }
  return res.sort((a, b) => b[0] - a[0]).slice(0, 40).map(r => [r[1], toks]);
}
function snippet(it, toks) {
  if (!it.x) return '';
  const i = Math.max(0, it.xl.indexOf(toks[0]));
  const a = Math.max(0, i - 60);
  let s = esc((a ? '…' : '') + it.x.slice(a, i + 110) + '…');
  for (const t of toks) s = s.replace(new RegExp(esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => `<mark>${m}</mark>`);
  return s;
}
const q = $('#q'), qres = $('#qres');
let qT = 0, qSel = -1;
q.addEventListener('input', () => {
  clearTimeout(qT);
  qT = setTimeout(() => {
    const r = search(q.value.trim());
    qSel = -1;
    if (!q.value.trim()) { qres.hidden = true; return; }
    qres.innerHTML = r.length ? r.map(([it, toks]) => `<a href="#${esc(it.id)}"><b>${esc(it.t)}</b><span class="k">${esc(it.k)}${it.spo ? ' · спойлер' : ''}</span>${srcH(it.doc)}${it.x ? `<small>${snippet(it, toks)}</small>` : ''}</a>`).join('') : '<a href="#help"><b>Нічого не знайдено</b><small>Спробуйте коротше слово: «людян», «літун», «тиша».</small></a>';
    qres.hidden = false;
  }, 120);
});
q.addEventListener('keydown', e => {
  const items = $$('a', qres);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    qSel = Math.max(0, Math.min(items.length - 1, qSel + (e.key === 'ArrowDown' ? 1 : -1)));
    items.forEach((a, i) => a.classList.toggle('sel', i === qSel));
    items[qSel]?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') {
    const a = items[Math.max(qSel, 0)];
    if (a) { location.hash = a.getAttribute('href'); qres.hidden = true; q.blur(); }
  } else if (e.key === 'Escape') { qres.hidden = true; q.blur(); }
});
q.addEventListener('focus', () => { if (q.value.trim() && qres.innerHTML) qres.hidden = false; });

// ---------- меню ----------
function closeDD() { $$('.dd.open').forEach(d => { d.classList.remove('open'); $('.ni', d).setAttribute('aria-expanded', 'false'); }); }
$('#docmenu').innerHTML = W.docs.map(d => `<a href="#${d.id}"${d.gm ? ' class="gmo"' : ''}>${srcH(d.id)}${esc(d.short)}</a>`).join('') + '<hr><a href="#books">Усі документи</a>';

// ---------- спільні кліки й клавіші ----------
let HL = null;
document.addEventListener('click', e => {
  const t = e.target;
  const ddb = t.closest('.dd > .ni');
  if (ddb) {
    const dd = ddb.parentElement, open = !dd.classList.contains('open');
    closeDD();
    if (open) { dd.classList.add('open'); ddb.setAttribute('aria-expanded', 'true'); }
    return;
  }
  if (!t.closest('.ddm') || t.closest('.ddm a')) closeDD();
  if (!t.closest('#pop') && !t.closest('a[data-ref]')) hidePop();
  if (!t.closest('.srch')) qres.hidden = true;
  if (t.closest('.qres a')) { qres.hidden = true; q.blur(); }
  const spb = t.closest('.spb');
  if (spb) { spb.parentElement.classList.add('open'); return; }
  const d = t.closest('.dice');
  if (d) { showRoll(roll(d.dataset.d)); return; }
  const rb = t.closest('.rb');
  if (rb) {
    const tbl = $('table', rb.parentElement.nextElementSibling);
    const res = rollTable(tbl);
    $('.rres', rb.parentElement).innerHTML = res.map(r => `${esc(r.die)}: <b>${r.v}</b> — ${esc(r.text)}`).join('; ');
    res[0]?.row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return;
  }
  const ra = t.closest('.rollall');
  if (ra) {
    const box = ra.closest('.box');
    const res = $$('table.roll', box).flatMap(tbl => rollTable(tbl));
    $('.sum', box).innerHTML = res.map(r => `<li><b>${esc(r.die)} = ${r.v}</b> · ${esc(r.head)}: ${esc(r.text)}</li>`).join('');
    return;
  }
  const add = t.closest('.addadv');
  if (add) { addToAdv(add.dataset.add); return; }
  const ct = t.closest('.ch-t');
  if (ct) { const li = ct.closest('li'); li.classList.toggle('open'); ct.textContent = li.classList.contains('open') ? '[−]' : '[+]'; return; }
  const wh = t.closest('[data-whole]');
  if (wh) { S.whole[wh.dataset.whole] = !S.whole[wh.dataset.whole]; saveS(); mode = ''; route(); return; }
  const hl = t.closest('[data-hl]');
  if (hl) HL = hl.dataset.hl;
});
document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if ((e.key === '/' && !typing) || (e.key === 'k' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); q.focus(); q.select(); return; }
  if (e.key === 'Escape') { hidePop(); closeDD(); }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (mode.startsWith('list:') && (e.key === 'j' || e.key === 'k' || e.key === 'о' || e.key === 'л')) { e.preventDefault(); stepList(e.key === 'j' || e.key === 'о' ? 1 : -1); }
  if (mode.startsWith('book:') && !mode.endsWith(':*') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const a = $(e.key === 'ArrowLeft' ? '.bk-nav.t .prev' : '.bk-nav.t .next', view);
    if (a) location.hash = a.getAttribute('href');
  }
});

// ---------- налаштування ----------
function applyS() {
  document.body.classList.toggle('spo', S.spo);
  document.body.classList.toggle('gm', S.gm);
  $('#spo').checked = S.spo;
  $('#gm').checked = S.gm;
}
$('#spo').addEventListener('change', e => { S.spo = e.target.checked; saveS(); applyS(); IDX = null; rerender(); });
$('#gm').addEventListener('change', e => { S.gm = e.target.checked; saveS(); applyS(); rerender(); });
function rerender() { mode = ''; route(); }

// ---------- каркас сторінки ----------
let mode = '', spy = [], spyRaf = 0;
function head(title, sub, menu) {
  $('#ptitle').textContent = title;
  $('#psub').innerHTML = sub || '';
  document.title = title === 'Довідник Стіни' ? title : `${title} · Довідник Стіни`;
  $$('#nav [data-m]').forEach(el => el.classList.toggle('on', el.dataset.m === menu));
}
function page(html, title, sub, menu, key = '') {
  mode = key; spy = [];
  view.innerHTML = html;
  head(title, sub, menu);
  scrollTo(0, 0);
  enhance(view);
}

// ---------- іконки плиток ----------
const ICON = {
  classes: '<path d="M10 38 L34 14 L38 10 L36 16 L12 40 Z"/><path d="M8 31 L17 40"/><path d="M6 42 L10 38"/>',
  races: '<circle cx="18" cy="15" r="6"/><circle cx="33" cy="18" r="5"/><path d="M6 41c0-8 5-14 12-14s12 6 12 14"/><path d="M29 28c6 0 11 4 12 12"/>',
  frag: '<path d="M24 4 L37 18 L24 44 L11 18 Z"/><path d="M11 18 H37"/><path d="M24 4 L19 18 L24 44 L29 18 Z"/>',
  floors: '<path d="M6 9h36v9H6zM6 22h36v9H6zM6 35h36v8H6z"/><path d="M19 9v9M31 22v9M14 35v8M34 35v8"/>',
  d20: '<path d="M24 4 L41 14 V34 L24 44 L7 34 V14 Z"/><path d="M24 4 L14 30 H34 Z"/><path d="M7 14 L14 30 L7 34 M41 14 L34 30 L41 34 M14 30 L24 44 L34 30"/>',
  tower: '<path d="M15 44V16l9-10 9 10v28"/><path d="M9 44h30"/><path d="M21 22h6v8h-6z"/><path d="M15 16h18"/>',
  books: '<path d="M7 8h10v34H7zM19 8h10v34H19z"/><path d="M31 11l8-2 6 31-8 2z"/><path d="M7 14h10M19 14h10"/>',
  help: '<circle cx="24" cy="24" r="18"/><path d="M24 22v12"/><path d="M24 15v.5"/>',
  beast: '<path d="M11 7c5 11 5 23 0 34"/><path d="M22 5c5 13 5 25 0 38"/><path d="M33 7c5 11 5 23 0 34"/>',
  vortex: '<path d="M24 24 a2 2 0 0 1 4 0 a4 4 0 0 1 -8 0 a8 8 0 0 1 16 0 a12 12 0 0 1 -24 0 a16 16 0 0 1 32 0"/>',
  term: '<rect x="6" y="7" width="36" height="26" rx="2"/><path d="M12 15l6 5-6 5M21 26h9"/><path d="M17 42h14M24 33v9"/>',
  eye: '<path d="M4 24s8-12 20-12 20 12 20 12-8 12-20 12S4 24 4 24z"/><circle cx="24" cy="24" r="5"/>',
  dice: '<rect x="5" y="15" width="21" height="21" rx="3"/><path d="M11 21v.5M20 30v.5M15.5 25.5v.5"/><path d="M29 10l13 4-4 15-13-4z"/><path d="M34 17v.5"/>',
  map: '<path d="M5 10l13-4 12 4 13-4v32l-13 4-12-4-13 4z"/><path d="M18 6v32M30 10v32"/>',
  sheet: '<rect x="9" y="5" width="30" height="38" rx="2"/><path d="M15 14h18M15 21h18M15 28h11"/><circle cx="31" cy="34" r="3.5"/>',
  embed: '<rect x="6" y="6" width="36" height="26" rx="2"/><path d="M24 11v16M16 19h16"/><path d="M17 42h14M24 32v10"/>',
};
const ico = k => `<svg viewBox="0 0 48 48" aria-hidden="true">${ICON[k]}</svg>`;
const tile = (href, label, k, cls = '') => `<a class="tile ${cls}" href="${href}">${ico(k)}<span>${label}</span></a>`;

// ---------- головна ----------
const FLOORS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 21];
const frange = n => n === 11 ? [11, 20] : n === 21 ? [21, 99] : [n, n];
const fname = n => n === 0 ? 'Поверхня' : n === 11 ? 'Поверхи 11–20' : n === 21 ? 'Поверхи 21+' : `Поверх ${n}`;
function ftheme(n) {
  if (n === 10) return 'десятий поверх, якого «не існує»';
  const s410 = DOC.get('best').secs.find(s => new RegExp(`^Поверх ${n}:`).test(s.title));
  if (s410) return s410.title.split(':')[1].trim();
  if (n === 11) return 'нижні поверхи, рейди й рідкісні раси';
  if (n === 21) return 'Земля аномалій і глибина Стіни';
  const ms = W.ents.filter(e => e.kind === 'monster' && e.floors && e.floors[0] === n && e.floors[1] === n && e.tier && e.tier[0] <= 2).slice(0, 3).map(e => e.name.toLowerCase());
  return (n === 0 ? 'холод, ' : '') + ms.join(', ');
}
function wallSvg() {
  const w = 640, top = 96, hs = [58, 40, 40, 40, 44, 44, 44, 44, 44, 44, 50, 66, 74];
  let y = top;
  const edges = [];
  let seed = 7;
  const rj = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const edge = yy => Array.from({ length: 9 }, (_, i) => [i * w / 8, yy + (i === 0 || i === 8 ? 0 : (rj() - 0.5) * 7)]);
  edges.push(edge(y));
  for (const h of hs) { y += h; edges.push(edge(y)); }
  const cols = ['#8d9598', '#6f6a62', '#666058', '#5d574f', '#544e47', '#4c4640', '#443f3a', '#3d3934', '#36322e', '#302c29', '#292624', '#211f1d', '#181615'];
  const pts = e => e.map(p => p.join(',')).join(' L');
  let bands = '';
  FLOORS.forEach((n, i) => {
    const t = edges[i], b = edges[i + 1];
    const d = `M${pts(t)} L${pts([...b].reverse())} Z`;
    const cy = (t[0][1] + b[0][1]) / 2 + 6;
    const label = n === 0 ? '0' : n === 11 ? '11–20' : n === 21 ? '21+' : String(n);
    const theme = ftheme(n);
    let deco = '';
    if ([1, 4, 7, 9].includes(n)) deco += `<rect x="560" y="${cy - 17}" width="26" height="20" rx="3" fill="#1c2b2a" stroke="#3cc0b2" stroke-width="1.5"/><rect x="565" y="${cy - 13}" width="16" height="8" fill="#3cc0b2" opacity=".85"/>`;
    if ([5, 8, 21].includes(n)) deco += `<path d="M600 ${cy + 4} l7 -20 l7 20 z M614 ${cy + 4} l5 -13 l5 13 z" fill="#df5555" opacity=".9"/>`;
    if (n >= 5 && n <= 9) deco += `<path d="M120 ${cy + 10} q60 -12 120 0 t120 0 t120 0" stroke="#a87be3" stroke-width="5" fill="none" opacity=".2"/>`;
    bands += `<a href="#floor-${n}" aria-label="${esc(fname(n))}"><path class="fl" d="${d}" fill="${cols[i]}" stroke="#00000066"/>
      <text x="22" y="${cy}" fill="#d29a38" font-family="Times New Roman,serif" font-size="${n === 0 ? 25 : 21}" font-weight="700">${label}</text>
      <text x="${label.length > 2 ? 86 : 64}" y="${cy}" fill="#e6e1d8" font-family="Arial,sans-serif" font-size="14.5">${esc(theme.length > 46 ? theme.slice(0, 45) + '…' : theme)}</text>${deco}</a>`;
  });
  const stairs = edges.slice(1, 12).map((e, i) => `<path d="M${520 - (i % 2) * 24} ${e[7][1] - 14} l12 0 l0 6 l12 0 l0 6 l12 0" stroke="#d8cfc2" stroke-width="2" fill="none" opacity=".3"/>`).join('');
  return `<svg viewBox="0 0 ${w} ${y + 8}" role="img" aria-label="Карта поверхів Стіни: від поверхні до глибини">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3138"/><stop offset="1" stop-color="#8f989b"/></linearGradient>
    <linearGradient id="deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#171514" stop-opacity="0"/><stop offset="1" stop-color="#5a1612" stop-opacity=".55"/></linearGradient></defs>
    <rect width="${w}" height="${top + 4}" fill="url(#sky)"/>
    <path d="M0 ${top - 10} q80 -26 170 -8 t190 -14 t160 10 t120 -6 L${w} ${top + 2} L0 ${top + 2} Z" fill="#c9cfd1"/>
    <path d="M250 ${top - 30} h34 v-26 h10 v-14 h12 v14 h10 v26 h30 v30 h-96 z" fill="#4c565c"/><rect x="290" y="${top - 52}" width="6" height="6" fill="#f3d28a"/>
    <text x="${w - 18}" y="28" text-anchor="end" fill="#e6e1d8" font-family="Times New Roman,serif" font-size="17" font-variant="small-caps">Поверхня й Місто</text>
    ${bands}${stairs}
    <rect x="0" y="${edges[11][0][1]}" width="${w}" height="${y - edges[11][0][1] + 8}" fill="url(#deep)" pointer-events="none"/>
  </svg>`;
}
function home() {
  const n = k => W.ents.filter(e => e.kind === k && !e.same && visible(e)).length;
  const docs = W.docs.filter(d => !d.gm || S.gm).map(d => `<li>${srcH(d.id)}<a href="#${d.id}">${esc(d.short)}</a><small>${esc(d.desc)}</small></li>`).join('');
  page(`<div class="home">
    <div class="hrow">
      <section class="hg pl"><h2>Гравцям</h2><div class="tiles">${tile('#sheet', 'Лист персонажа', 'sheet')}${tile('#class-list', 'Класи', 'classes')}${tile('#race-list', 'Раси', 'races')}${tile('#fragment-list', 'Фрагменти й моди', 'frag')}${tile('#embed', 'Вбудова', 'embed')}</div></section>
      <section class="hg ru"><h2>Правила</h2><div class="tiles">${tile('#rules', 'Правила гри', 'd20')}${tile('#world', 'Світ і Система', 'tower')}${tile('#books', 'Документи', 'books')}${tile('#help', 'Довідка', 'help')}</div></section>
    </div>
    <section class="hg dm"><h2>Майстру</h2><div class="tiles">${tile('#bestiary', 'Бестіарій', 'beast')}${tile('#anomaly-list', 'Аномалії', 'vortex')}${tile('#terminal-list', 'Термінали', 'term')}${HASGUIDE ? tile('#guide', 'Довідник майстра', 'eye', 'gmo') : ''}${tile('#tools', 'Майстерня', 'dice', 'gmo')}${tile('#adventures', 'Пригоди', 'map', 'gmo')}</div>
      <p class="gmh">${GMWHAT} з'являться, коли ввімкнете «Режим майстра» в меню «Налаштування».</p></section>
    <div class="home2">
      <section class="panel"><h2>Карта Стіни</h2><p class="sub">Клацніть поверх, щоб побачити, хто там живе, які там аномалії й термінали.</p><div class="wall">${wallSvg()}</div></section>
      <section class="panel"><h2>У довіднику</h2>
        <div class="cnt"><a href="#bestiary"><b>${n('monster') + n('creature')}</b>істот</a><a href="#anomaly-list"><b>${n('anomaly')}</b>аномалії</a><a href="#terminal-list"><b>${n('terminal')}</b>терміналів</a><a href="#class-list"><b>${n('class')}</b>класів</a><a href="#fragment-list"><b>${n('fragment')}</b>фрагменти</a><a href="#race-list"><b>${n('race')}</b>рас</a></div>
        <h2 class="ttl">Документи</h2><ul>${docs}</ul>
        <p class="sub">Наведіть на будь-яке посилання, щоб прочитати його, не йдучи зі сторінки. Синій кубик у тексті кидається по кліку. Клавіша <span class="kbd">/</span> відкриває пошук.</p></section>
    </div></div>`, 'Довідник Стіни', 'Правила, класи, бестіарій, аномалії й термінали настільної гри за серією «Покоривший СТЕНУ».', 'home', 'home');
}

// ---------- документи (книги) ----------
function renderChapter(d, c) {
  let body = '', inSp = false;
  for (const s of c.secs) {
    if (s.intro) { body += `<header class="dh"><h1>${esc(d.title)}</h1>${s.html}</header>`; continue; }
    if (inSp && !s.spoiler) { body += '</div></div>'; inSp = false; }
    const H = 'h' + Math.min(s.level, 4);
    const tools = `<span class="tools"><a href="#${s.id}" title="Посилання на цей розділ">#</a>${s.ent ? `<a href="#${s.ent}">у каталозі</a>` : ''}<button type="button" class="addadv gmo" data-add="${s.ent || s.id}">+ пригода</button></span>`;
    const hd = `<div class="hd"><${H}>${s.num ? `<span class="num">${esc(s.num)}</span>` : ''}${s.t}</${H}>${tools}</div>`;
    let open = '';
    if (s.spoiler && !inSp) { open = `<div class="spz">${SPB}<div>`; inSp = true; }
    body += `<section class="s l${Math.min(s.level, 4)}${s.card ? ' card' : ''}" id="${s.id}">${hd}${open}${s.html}</section>`;
  }
  if (inSp) body += '</div></div>';
  if (c.intro) {
    const chs = CHAP.get(d.id).slice(1);
    body += `<div class="bk-toc"><h2 class="ttl">Зміст</h2><ol>${chs.map(x => `<li><a href="#${x.id}">${x.num ? `<span class="num">${esc(x.num)}</span>` : ''}${x.t}</a><small>${x.secs.length > 1 ? `підрозділів: ${x.secs.length - 1}` : ''}</small></li>`).join('')}</ol></div>`;
  }
  return body;
}
function sideToc(d, cur) {
  const chs = CHAP.get(d.id);
  return `<a class="bk-all" href="#books">← Усі документи</a><div class="bk-tt"><a href="#${d.id}">${esc(d.title)}</a></div><ul class="bk-ch">${chs.map(c => {
    const subs = c.secs.filter(s => s.level === 3);
    const on = c === cur;
    return `<li class="${on ? 'cur open' : ''}"><div class="ch-r"><a href="#${c.id}" data-s="${c.id}">${c.num ? esc(c.num) + '. ' : ''}${c.t}</a>${subs.length ? `<button type="button" class="ch-t" aria-label="Розгорнути">${on ? '[−]' : '[+]'}</button>` : ''}</div>${subs.length ? `<ul>${subs.map(s => `<li><a href="#${s.id}" data-s="${s.id}">– ${s.num ? esc(s.num) + ' ' : ''}${s.t}</a></li>`).join('')}</ul>` : ''}</li>`;
  }).join('')}</ul>`;
}
function book(docId, secId) {
  const d = DOC.get(docId);
  if (d.gm && !S.gm) {
    return page(`<div class="wrap nar"><div class="note"><p><b>${esc(d.title)}</b> — документ для майстра: у ньому сюжет усіх книг і спойлери.</p><p>Щоб читати, ввімкніть «Режим майстра» в меню «Налаштування».</p></div></div>`, d.short, 'Лише для майстра.', MENU[docId], 'gm:' + docId);
  }
  const chs = CHAP.get(docId);
  const whole = !!S.whole[docId];
  const ch = (secId && CHOF.get(secId)) || chs[0];
  const key = `book:${docId}:${whole ? '*' : ch.id}`;
  if (mode !== key) {
    const ci = chs.indexOf(ch), prev = chs[ci - 1], next = chs[ci + 1];
    const nav = pos => `<div class="bk-nav ${pos}">${!whole && prev ? `<a class="btn prev" href="#${prev.id}">‹ Попередній</a>` : '<span></span>'}<button class="btn" type="button" data-whole="${docId}">${whole ? 'По розділах' : 'Весь документ'}</button>${!whole && next ? `<a class="btn next" href="#${next.id}">Наступний ›</a>` : '<span></span>'}</div>`;
    const body = (whole ? chs : [ch]).map(c => renderChapter(d, c)).join('');
    page(`<div class="bk"><aside class="bk-side">${sideToc(d, ch)}</aside><article class="bk-main">${nav('t')}${body}${nav('b')}<p class="bk-foot">${esc(d.title)} · зібрано ${esc(W.built)}</p></article></div>`,
      d.short, whole ? 'Увесь документ на одній сторінці. Зміст ліворуч.' : `${ch.intro ? 'Вступ і зміст' : `Розділ ${esc(ch.num || ci)}`} · <span class="kbd">←</span> <span class="kbd">→</span> гортають розділи, зміст ліворуч.`, MENU[docId], key);
    spy = $$('section.s', view).filter(el => SEC.get(el.id)?.level <= 3).map(el => [el.id, el]);
  }
  const target = secId && secId !== docId && (whole || secId !== ch.id) ? document.getElementById(secId) : null;
  if (target) {
    target.closest('.spz')?.classList.add('open');
    target.scrollIntoView();
    target.classList.remove('flash'); void target.offsetWidth; target.classList.add('flash');
  } else if (secId) scrollTo(0, 0);
  if (HL) {
    const el = document.getElementById(HL);
    HL = null;
    if (el) { el.closest('.spz')?.classList.add('open'); el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); }
  }
}
addEventListener('scroll', () => {
  if (!spy.length || spyRaf) return;
  spyRaf = requestAnimationFrame(() => {
    spyRaf = 0;
    let cur = null;
    for (const [id, el] of spy) {
      if (!el.offsetParent) continue;
      if (el.getBoundingClientRect().top < 120) cur = id; else break;
    }
    $$('.bk-side a.on').forEach(a => a.classList.remove('on'));
    if (cur) {
      const a = $(`.bk-side a[data-s="${cur}"]`);
      if (a) { a.classList.add('on'); const li = a.closest('.bk-ch > li'); if (li && !li.classList.contains('open')) { li.classList.add('open'); const b = $('.ch-t', li); if (b) b.textContent = '[−]'; } }
    }
  });
}, { passive: true });

function books() {
  const groups = ['Гра', 'Бестіарій', 'Світ', 'Майстру'];
  page(`<div class="wrap">${groups.map(g => {
    const ds = W.docs.filter(d => d.group === g && (!d.gm || S.gm));
    return ds.length ? `<h2 class="bh">${g}</h2><div class="bks">${ds.map(d => `<a class="bkc s-${d.id}" href="#${d.id}"><span class="cov">${esc(d.abbr || '')}</span><b>${esc(d.title)}</b><span>${esc(d.desc)}</span><small>Розділів: ${CHAP.get(d.id).length - 1} · підрозділів: ${d.secs.length - 1}</small></a>`).join('')}</div>` : '';
  }).join('')}${S.gm || !HASGUIDE ? '' : '<p class="sub">Довідник майстра з\'явиться тут у режимі майстра.</p>'}</div>`, 'Документи', 'Усі документи гри. Відкрийте будь-який, щоб читати розділ за розділом.', 'docs', 'books');
}

// ---------- каталоги ----------
const FV = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11–20', '21+'];
const fkeys = f => {
  if (!f) return [];
  const o = [];
  for (let n = 0; n <= 10; n++) if (f[0] <= n && f[1] >= n) o.push(String(n));
  if (f[0] <= 20 && f[1] >= 11) o.push('11–20');
  if (f[1] >= 21) o.push('21+');
  return o;
};
const fhref = k => `#floor-${k === '11–20' ? 11 : k === '21+' ? 21 : k}`;
const tkeys = t => t ? Array.from({ length: t[1] - t[0] + 1 }, (_, i) => String(t[0] + i)) : [];
const ctype = e => { const t = e.type || (e.extra && ENT.get(e.extra)?.type) || ''; return /Спойлер/.test(t) ? '' : t; };
const of = kinds => W.ents.filter(e => kinds.includes(e.kind) && !e.same);
const RORD = ['звичайний', 'незвичайний', 'рідкісний', 'епічний', 'епічний чи легендарний', 'легендарний', 'міфічний', 'особливий'];
const docsOf = kinds => W.docs.filter(d => W.ents.some(e => kinds.includes(e.kind) && e.doc === d.id && !e.same)).map(d => d.id);
const srcF = kinds => ({ k: 'src', h: 'Джерело', vals: () => docsOf(kinds), fmt: v => DOC.get(v).abbr, tip: v => DOC.get(v).short, get: e => [e.doc] });
const fcat = e => (e.cat || '').split(/,\s*/).map(x => x.replace(/\s*\(.*$/, '').trim()).filter(Boolean).map(x => x[0].toUpperCase() + x.slice(1));
const tcomp = e => { const c = e.comp || ''; return /^чист/.test(c) ? 'чистий' : /^змішан/.test(c) ? 'змішаний' : /^три/.test(c) ? 'три основи' : c ? 'особливий' : ''; };
const tstate = e => /заражен/.test(e.state || '') ? 'заражений' : /справн/.test(e.state || '') ? 'справний' : 'невідомо';
const tdanger = e => ((e.danger || '').match(/^[^\s,;(]+/) || [''])[0];
const clean = s => String(s || '').replace(/\*\*/g, '');
const fTier = { k: 'tier', h: 'Тир', vals: () => ['1', '2', '3', '4', '5'], get: e => tkeys(e.tier) };
const fFloor = { k: 'floor', h: 'Поверх', vals: () => FV, get: e => fkeys(e.floors) };
const cName = ['Назва', e => e.name.replace(/^[«"'(]+/, ''), e => `<b>${esc(e.name)}</b>${e.rus ? `<small>${esc(plain(e.rus))}</small>` : ''}`];
const cTier = ['Тир', e => e.tier ? e.tier[0] * 10 + e.tier[1] : 99, e => tierH(e.tier), 'c'];
const cFloor = ['Поверх', e => e.floors ? e.floors[0] * 100 + Math.min(e.floors[1], 99) : 99999, e => esc(fl(e)), 'c'];
const cSrc = ['Джер.', e => e.doc, e => srcH(e.doc), 'c'];
const LISTS = {
  bestiary: {
    title: 'Бестіарій', menu: 'dm', kinds: ['monster', 'creature'], grid: 'minmax(0,2.4fr) minmax(0,1.5fr) 3.2em 4.4em 4.6em',
    sub: 'Шукайте й фільтруйте зліва, клацніть назву, щоб побачити картку праворуч. <span class="kbd">J</span> <span class="kbd">K</span> гортають список.',
    cols: [cName, ['Тип', e => e.cat || ctype(e), e => esc(e.cat || ctype(e) || '—')], cTier, cFloor, cSrc],
    filters: [
      srcF(['monster', 'creature']),
      fTier, fFloor,
      { k: 'type', h: 'Тип істоти', vals: () => uniq(of(['monster', 'creature']).map(ctype)), get: e => [ctype(e)].filter(Boolean) },
      { k: 'card', h: 'Картка', vals: () => ['повна', 'коротка'], get: e => [e.kind === 'monster' ? 'повна' : 'коротка'] },
    ],
  },
  'anomaly-list': {
    title: 'Аномалії', menu: 'dm', kinds: ['anomaly'], grid: 'minmax(0,2.6fr) minmax(0,1.6fr) 3.2em 4.6em 4em',
    sub: 'Повні картки аномалій: ознаки, дія, логічний вихід, кому легше, що охороняють і що з них узяти.',
    cols: [cName, ['Клас', e => Object.keys(ROMAN).indexOf(e.cls), e => `${esc(e.cls)} <small>${esc(ROMAN[e.cls] || '')}</small>`], cTier, cFloor, ['Звідки', e => /кн\./.test(e.src || '') ? 0 : 1, e => /кн\./.test(e.src || '') ? `<span class="kn">${esc((e.src.match(/кн\.\s*[\d, ]+\d/) || ['кн.'])[0])}</span>` : '<span class="tg">гра</span>', 'c']],
    filters: [
      { k: 'cls', h: 'Клас', vals: () => Object.keys(ROMAN), fmt: v => `${v}. ${ROMAN[v]}`, get: e => [e.cls] },
      srcF(['anomaly']),
      fTier, fFloor,
      { k: 'origin', h: 'Походження', vals: () => uniq(of(['anomaly']).map(e => e.origin)), get: e => [e.origin].filter(Boolean) },
      { k: 'from', h: 'Звідки', vals: () => ['з книг', 'нова для гри'], get: e => [/кн\./.test(e.src || '') ? 'з книг' : 'нова для гри'] },
    ],
  },
  'terminal-list': {
    title: 'Термінали', menu: 'dm', kinds: ['terminal'], grid: 'minmax(0,2fr) minmax(0,2fr) minmax(0,1fr) minmax(0,1fr) 3.6em',
    sub: 'Модифікаційні термінали з книг і нові для гри. Основи, службові термінали й генератор — у документі «Термінали».',
    cols: [cName, ['Склад', e => e.comp || '', e => esc(e.comp || '—')], ['Стан', e => tstate(e), e => esc(tstate(e))], ['Небезпека', e => tdanger(e), e => esc(tdanger(e) || '—')], ['Пов.', e => e.floors ? e.floors[0] : 999, e => esc(fl(e)), 'c']],
    filters: [
      { k: 'comp', h: 'Склад', vals: () => ['чистий', 'змішаний', 'три основи', 'особливий'], get: e => [tcomp(e)] },
      { k: 'fam', h: 'Родина основ', vals: () => FAMS, get: e => famsOf(e.bases || []) },
      srcF(['terminal']),
      { k: 'state', h: 'Стан', vals: () => ['справний', 'заражений', 'невідомо'], get: e => [tstate(e)] },
      { k: 'danger', h: 'Небезпека', vals: () => uniq(of(['terminal']).map(tdanger)), get: e => [tdanger(e)] },
      fFloor,
    ],
  },
  'class-list': {
    title: 'Класи', menu: 'pl', kinds: ['class'], grid: 'minmax(0,2fr) 3em 4em minmax(0,1.4fr) minmax(0,2fr)', sort: null,
    sub: `${W.ents.filter(e => e.kind === 'class' && e.tierN === 1).length} стартових класів і ${W.ents.filter(e => e.kind === 'class' && e.tierN === 2).length} класів II тиру. Напрям показує, які фрагменти «свої», а які «чужі»; резонанс — що свій фрагмент дає саме цьому класу. Порахувати вбудову — сторінка <a href="#embed">Вбудова</a>.`,
    cols: [cName, ['Тир', e => e.tierN, e => e.tierN === 1 ? 'I' : 'II', 'c'], ['Кістка', e => e.die || '', e => esc(e.die || (classBase(e)?.die) || '—'), 'c'], ['Ключ', e => e.key || '', e => esc(plain(e.key || '—'))], ['Напрям чи основа', e => e.dir || e.base || '', e => esc(e.tierN === 1 ? e.dir || '' : `II тир для: ${e.base}`)]],
    filters: [
      { k: 'tierN', h: 'Тир', vals: () => ['I', 'II'], get: e => [e.tierN === 1 ? 'I' : 'II'] },
      { k: 'line', h: 'Гілка', vals: () => of(['class']).filter(e => e.tierN === 1).map(e => e.name), get: e => [e.tierN === 1 ? e.name : e.base] },
      { k: 'die', h: 'Кістка здоров\'я', vals: () => ['d6', 'd8', 'd10', 'd12'], get: e => [e.die || classBase(e)?.die].filter(Boolean) },
    ],
  },
  'race-list': {
    title: 'Раси', menu: 'pl', kinds: ['race'], grid: 'minmax(0,1.6fr) minmax(0,1.6fr) minmax(0,1.4fr) 5.5em', sort: null,
    sub: 'Раси, які відкриває еволюція на терміналі-корректорі: з книг (Правила 8) і нові (документ «Раси»). Спорідненість, відторгнення й відгук на фрагменти — у картці кожної раси.',
    cols: [cName, ['Геном', e => e.genome, e => esc(e.genome || '—')], ['Характеристики', e => e.stats, e => esc(e.stats || '—')], ['Людяність', e => parseInt(e.base, 10) || 0, e => esc(e.base || '—'), 'c']],
    filters: [],
  },
  'fragment-list': {
    title: 'Фрагменти', menu: 'pl', kinds: ['fragment'], grid: 'minmax(0,2fr) minmax(0,1.5fr) minmax(0,1.3fr) 3.4em 4.6em',
    sub: 'Фрагменти з бестіаріїв і модифікації, які вони дають: тілесні <span class="ct ct-t">Т</span> і класові <span class="ct ct-k">К</span>. Клацніть, щоб побачити, хто їх дає.',
    cols: [cName, ['Категорія', e => e.cat || '', e => esc(e.cat || '—')], ['Рідкість', e => RORD.indexOf(e.rarity), e => esc(e.rarity || '—')], ['Мод', e => (e.mtypes || []).join(), e => (e.mtypes || []).map(m => m === 'тілесна' ? '<span class="ct ct-t" title="Тілесна">Т</span>' : '<span class="ct ct-k" title="Класова">К</span>').join(' '), 'c'], cSrc],
    filters: [
      srcF(['fragment']),
      { k: 'fam', h: 'Родина терміналу', vals: () => [...FAMS, 'будь-яка'], get: e => e.vars ? [...new Set(e.vars.flatMap(v => v.g))] : ['будь-яка'] },
      { k: 'rar', h: 'Рідкість', vals: () => RORD, get: e => [e.rarity].filter(Boolean) },
      { k: 'mt', h: 'Модифікація', vals: () => ['тілесна', 'класова'], get: e => e.mtypes || [] },
      { k: 'cat', h: 'Категорія', vals: () => uniq(of(['fragment']).flatMap(fcat)), get: fcat },
    ],
  },
};
for (const k in LISTS) if (!('sort' in LISTS[k])) LISTS[k].sort = 0;
function classBase(e) { return e.tierN === 2 ? W.ents.find(x => x.kind === 'class' && x.tierN === 1 && x.name === e.base) : null; }
function lst(cat) { return (S.lf[cat] = Object.assign({ q: '', sort: LISTS[cat].sort, dir: 1, p: {} }, S.lf[cat] || {})); }
let ITEMS = [], SELID = null;
function filtered(cat) {
  const C = LISTS[cat], st = lst(cat);
  const qq = st.q.trim().toLowerCase();
  let hidden = 0;
  const items = of(C.kinds).filter(e => {
    if (qq && !`${e.name} ${e.rus || ''} ${e.cat || ''}`.toLowerCase().includes(qq)) return false;
    for (const f of C.filters) {
      const p = st.p[f.k];
      if (!p) continue;
      const inc = Object.keys(p).filter(v => p[v] === 1), exc = Object.keys(p).filter(v => p[v] === -1);
      if (!inc.length && !exc.length) continue;
      const vs = f.get(e);
      if (inc.length && !vs.some(v => inc.includes(v))) return false;
      if (exc.length && vs.some(v => exc.includes(v))) return false;
    }
    if (!visible(e)) { hidden++; return false; }
    return true;
  });
  if (st.sort != null && C.cols[st.sort]) {
    const g = C.cols[st.sort][1];
    items.sort((a, b) => { const x = g(a), y = g(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'uk')) * st.dir || a.name.localeCompare(b.name, 'uk'); });
  }
  return { items, hidden, total: of(C.kinds).length };
}
function pillsHtml(cat) {
  const C = LISTS[cat], st = lst(cat);
  return C.filters.map(f => `<div class="fg"><div class="fg-h">${esc(f.h)}<button type="button" data-fclr="${f.k}">скинути</button></div><div class="pills">${f.vals().map(v => `<button type="button" class="pill" data-k="${f.k}" data-v="${esc(v)}" data-s="${st.p[f.k]?.[v] || 0}"${f.tip ? ` title="${esc(f.tip(v))}"` : ''}>${esc(f.fmt ? f.fmt(v) : v)}</button>`).join('')}</div></div>`).join('') + '<p class="fnote">Клацання по кнопці: синя — показати лише це, червона — сховати це, ще раз — вимкнути.</p>';
}
function sumHtml(cat) {
  const C = LISTS[cat], st = lst(cat);
  return C.filters.flatMap(f => Object.entries(st.p[f.k] || {}).filter(([, s]) => s).map(([v, s]) => `<button type="button" class="${s < 0 ? 'ex' : ''}" data-k="${f.k}" data-v="${esc(v)}" title="Прибрати фільтр">${esc(f.h)}: ${s < 0 ? 'не ' : ''}${esc(f.fmt ? f.fmt(v) : v)}</button>`)).join('');
}
function listPage(cat, selId) {
  const C = LISTS[cat], st = lst(cat);
  const key = 'list:' + cat;
  if (mode !== key) {
    page(`<div class="lp" style="--cols:${C.grid}"><div class="lp-l">
      <div class="fbar">${C.filters.length ? `<button class="btn${S.fopen ? ' on' : ''}" type="button" id="ftog" aria-expanded="${S.fopen}">Фільтр</button>` : ''}<input type="search" id="fq" placeholder="Шукати серед ${of(C.kinds).length}…" value="${esc(st.q)}" aria-label="Фільтр за назвою" autocomplete="off"><button class="btn" type="button" id="frnd" title="Випадковий запис" aria-label="Випадковий запис"><svg viewBox="0 0 24 24"><path d="M3 7h3c4 0 6 10 10 10h4M3 17h3c1.6 0 2.8-1.6 3.9-3.6M13.8 9.4C14.9 8.1 15.6 7 17 7h3"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3"/></svg></button><button class="btn" type="button" id="frst">Скинути</button></div>
      <div class="fpan" id="fpan"${S.fopen && C.filters.length ? '' : ' hidden'}>${pillsHtml(cat)}</div>
      <div class="fsum" id="fsum"></div>
      <div class="lh">${C.cols.map((c, i) => `<button type="button" data-c="${i}"></button>`).join('')}</div>
      <div class="lst" id="lb" role="list"></div>
      <div class="lcount" id="cnt"></div>
    </div><div class="lp-r"><div class="pane" id="det"></div></div></div>`, C.title, C.sub, C.menu, key);
    const upd = () => { saveS(); renderList(cat); detail(cat, SELID, false); };
    $('#fq').addEventListener('input', e => { st.q = e.target.value; upd(); });
    $('#ftog')?.addEventListener('click', e => { S.fopen = !S.fopen; saveS(); $('#fpan').hidden = !S.fopen; e.currentTarget.classList.toggle('on', S.fopen); e.currentTarget.setAttribute('aria-expanded', S.fopen); });
    $('#frnd').addEventListener('click', () => { if (ITEMS.length) location.hash = rnd(ITEMS).id; });
    $('#frst').addEventListener('click', () => { st.q = ''; st.p = {}; st.sort = C.sort; st.dir = 1; $('#fq').value = ''; $('#fpan').innerHTML = pillsHtml(cat); upd(); });
    $('#fpan').addEventListener('click', e => {
      const p = e.target.closest('.pill'), clr = e.target.closest('[data-fclr]');
      if (p) {
        const k = p.dataset.k, v = p.dataset.v, s = +p.dataset.s, n = s === 0 ? 1 : s === 1 ? -1 : 0;
        (st.p[k] = st.p[k] || {})[v] = n;
        if (!n) delete st.p[k][v];
        p.dataset.s = n;
        upd();
      } else if (clr) { delete st.p[clr.dataset.fclr]; $('#fpan').innerHTML = pillsHtml(cat); upd(); }
    });
    $('#fsum').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      delete st.p[b.dataset.k]?.[b.dataset.v];
      $('#fpan').innerHTML = pillsHtml(cat);
      upd();
    });
    $$('.lh button', view).forEach(b => b.addEventListener('click', () => { const c = +b.dataset.c; st.dir = st.sort === c ? -st.dir : 1; st.sort = c; saveS(); renderList(cat); }));
    $('#det').addEventListener('click', e => { const tb = e.target.closest('[data-tab]'); if (tb) { S.tab = tb.dataset.tab; saveS(); detail(cat, SELID, false); } });
    renderList(cat);
  }
  const id = selId && ENT.has(selId) ? selId : (SELID && ITEMS.some(e => e.id === SELID) ? SELID : ITEMS[0]?.id);
  detail(cat, id, !!selId);
}
function renderList(cat) {
  const C = LISTS[cat], st = lst(cat);
  const { items, hidden, total } = filtered(cat);
  ITEMS = items;
  $('#cnt').textContent = `Показано ${items.length} з ${total}${hidden ? ` · ще ${hidden} сховано як спойлери 20–24 (Налаштування)` : ''}`;
  $('#lb').innerHTML = items.map(e => `<a class="lr${e.id === SELID ? ' on' : ''}" href="#${e.id}" data-id="${e.id}" role="listitem">${C.cols.map(c => `<span${c[3] ? ` class="${c[3]}"` : ''}>${c[2](e)}</span>`).join('')}</a>`).join('') || '<div class="lempty">Нічого не знайдено. Спробуйте скинути фільтри.</div>';
  $$('.lh button', view).forEach(b => { const c = +b.dataset.c; b.classList.toggle('on', st.sort === c); b.textContent = C.cols[c][0] + (st.sort === c ? (st.dir > 0 ? ' ▲' : ' ▼') : ''); });
  $('#fsum').innerHTML = sumHtml(cat);
}
function stepList(dir) {
  if (!ITEMS.length) return;
  const i = ITEMS.findIndex(e => e.id === SELID);
  const n = ITEMS[Math.max(0, Math.min(ITEMS.length - 1, i < 0 ? 0 : i + dir))];
  if (n) location.replace('#' + n.id);
}
function related(e) {
  const out = [];
  const L = (h, items) => { if (items.length) out.push(`<h3 class="rh">${h}</h3><ul class="rl">${items.join('')}</ul>`); };
  const li = x => `<li>${refA(x.id, esc(x.name))} <small>${esc(KIND[x.kind])}${x.tier ? ', тир ' + tierTxt(x.tier) : ''}${x.floors ? ', поверх ' + fmtF(x.floors) : ''}</small></li>`;
  if (e.floors) {
    const ks = fkeys(e.floors);
    out.push(`<h3 class="rh">Поверхи</h3>${ks.length === FV.length ? '<p>Трапляється будь-де.</p>' : `<div class="chips">${ks.map(k => `<a class="chip" href="${fhref(k)}">${k === '0' ? 'Поверхня' : 'Поверх ' + k}</a>`).join('')}</div>`}`);
  }
  if (e.kind === 'monster' || e.kind === 'creature') {
    const fr = W.ents.filter(f => f.kind === 'fragment' && f.from && f.from.includes(e.id));
    if (fr.length) L('Фрагмент', fr.map(f => `<li>${refA(f.id, esc(f.name))} <small>${esc(f.rarity || '')}${f.mtypes?.length ? ' · ' + f.mtypes.join(', ') : ''}</small></li>`));
    else if (e.frag) out.push(`<h3 class="rh">Фрагмент</h3><p>${esc(e.frag)}</p>`);
    if (e.cat) L(`Та сама категорія: ${esc(e.cat)}`, of(['monster', 'creature']).filter(x => x !== e && x.cat === e.cat && visible(x)).slice(0, 14).map(li));
  }
  if (e.kind === 'fragment') {
    if (e.from) L('Хто дає', e.from.map(id => ENT.get(id)).filter(Boolean).map(li));
    const cs = fcat(e);
    const ts = of(['terminal']).filter(visible).map(t => { const k = ['ідеальн', 'покращен'].find(k => listHit(t.compat?.[k] || [], e.cat || '')); return k ? [t, k] : null; }).filter(Boolean).sort((a, b) => a[1].localeCompare(b[1], 'uk'));
    if (ts.length) L('Термінали, де ця категорія ідеальна чи покращена', ts.slice(0, 16).map(([t, k]) => { const fm = famsOf(t.bases || []); const vs = e.vars ? e.vars.filter(v => v.g.some(g => fm.includes(g))).map(v => plain(v.h).replace(/^[ТК]\s*/, '').split(':')[0]) : []; return `<li>${refA(t.id, esc(t.name))} <small>${k === 'ідеальн' ? 'ідеальна' : 'покращена'}${fm.length ? ' · ' + fm.join(', ') : ''}${vs.length ? ' → ' + esc(vs.join(' / ')) : ''}</small></li>`; }));
    out.push(`<p><a class="btn sm" href="#embed:${e.id}">Порахувати вбудову</a></p>`);
    if (cs.length) L('Інші фрагменти цієї категорії', of(['fragment']).filter(x => x !== e && fcat(x).some(c => cs.includes(c))).slice(0, 14).map(x => `<li>${refA(x.id, esc(x.name))} <small>${esc(x.rarity || '')}</small></li>`));
  }
  if (e.kind === 'terminal') {
    const fm = famsOf(e.bases || []);
    if (fm.length) out.push(`<h3 class="rh">Родини основ</h3><p>${fm.map(esc).join(', ')} — термінал пропонує варіанти фрагментів цих родин (${refA('resonance-1', 'Резонанс 1')}).</p>`);
    const ideal = e.compat?.['ідеальн'] || [];
    if (ideal.length) L('Фрагменти з ідеальною сумісністю', of(['fragment']).filter(f => visible(f) && listHit(ideal, f.cat || '')).slice(0, 16).map(f => `<li>${refA(f.id, esc(f.name))} <small>${esc(f.rarity || '')}</small></li>`));
    out.push(`<p><a class="btn sm" href="#embed:${e.id}">Порахувати вбудову на ньому</a></p>`);
  }
  if (e.kind === 'anomaly') L(`Інші аномалії класу ${esc(e.cls)} (${esc(ROMAN[e.cls] || '')})`, of(['anomaly']).filter(x => x !== e && x.cls === e.cls && visible(x)).map(li));
  if (e.kind === 'class') {
    if (e.tierN === 1) L('Класи II тиру', of(['class']).filter(x => x.tierN === 2 && x.base === e.name).map(x => `<li>${refA(x.id, esc(x.name))} <small>ключ: ${esc(plain(x.key || ''))}</small></li>`));
    else { const b = classBase(e); if (b) L('Основа', [`<li>${refA(b.id, esc(b.name))} <small>кістка ${esc(b.die)}, напрям: ${esc(b.dir || '')}</small></li>`]); L('Інший клас II тиру тієї ж гілки', of(['class']).filter(x => x.tierN === 2 && x.base === e.base && x !== e).map(x => `<li>${refA(x.id, esc(x.name))}</li>`)); }
    out.push(`<h3 class="rh">Правила</h3><p>${refA('rules-7-5', 'Напрям класу (Правила 7.5)')}</p>`);
  }
  if (e.kind === 'race') {
    const gs = (e.genome || '').toLowerCase().split(/,\s*/).map(x => x.trim()).filter(x => x && x !== '—');
    L('Фрагменти цього геному', of(['fragment']).filter(f => fcat(f).some(c => gs.some(g => c.toLowerCase().startsWith(g.slice(0, 5))))).slice(0, 16).map(f => `<li>${refA(f.id, esc(f.name))} <small>${esc(f.rarity || '')}</small></li>`));
    out.push(`<h3 class="rh">Правила</h3><p>${refA('rules-8', 'Еволюція (Правила 8)')}</p>`);
  }
  out.push(`<h3 class="rh">У документі</h3><p>${refA(e.sec, esc(secLabel(e.sec)))}${e.extra && ENT.has(e.extra) ? ' і ' + refA(ENT.get(e.extra).sec, esc(secLabel(ENT.get(e.extra).sec))) : ''}</p>`);
  return out.join('');
}
function detail(cat, id, user) {
  const det = $('#det');
  if (!det) return;
  SELID = id || null;
  $$('#lb .lr.on').forEach(r => r.classList.remove('on'));
  if (!id || !ENT.has(id)) { det.innerHTML = '<div class="empty">Нічого не вибрано. Змініть фільтри або оберіть запис зі списку.</div>'; return; }
  const e = ENT.get(id);
  const row = $(`#lb .lr[data-id="${id}"]`);
  if (row) { row.classList.add('on'); const lb = $('#lb'); const r = row.getBoundingClientRect(), b = lb.getBoundingClientRect(); if (r.top < b.top || r.bottom > b.bottom) lb.scrollTop += r.top - b.top - b.height / 3; }
  const tab = S.tab === 'rel' ? 'rel' : 'card';
  let card = e.html;
  if (e.extra && ENT.has(e.extra)) card += `<h3 class="xh">У Бестіарії Стіни</h3>${ENT.get(e.extra).html}`;
  const body = tab === 'card' ? (e.spoiler && !S.spo ? spz(card) : card) : related(e);
  det.innerHTML = `<div class="tabs" role="tablist"><button type="button" role="tab" data-tab="card" class="${tab === 'card' ? 'on' : ''}" aria-selected="${tab === 'card'}">Картка</button><button type="button" role="tab" data-tab="rel" class="${tab === 'rel' ? 'on' : ''}" aria-selected="${tab === 'rel'}">Пов'язане</button><span class="sp"></span><a class="ib" href="#${e.sec}" data-hl="${e.id}">У документі</a><button type="button" class="ib addadv gmo" data-add="${e.id}">+ Пригода</button></div>
    <div class="pane-b">${body}</div><div class="pane-f"><b>Джерело:</b> ${refA(e.sec, esc(secLabel(e.sec)))}${e.extra && ENT.has(e.extra) ? `, ${refA(ENT.get(e.extra).sec, esc(secLabel(ENT.get(e.extra).sec)))}` : ''}</div>`;
  enhance(det);
  $('.lp-r').scrollTop = 0;
  document.title = `${e.name} · ${LISTS[cat].title} · Довідник Стіни`;
  if (user && innerWidth <= 1000) det.scrollIntoView({ block: 'start' });
}

// ---------- поверхи ----------
function secFloors(s) {
  const m = /(?:Поверх(?:и|ня)?|поверх(?:и)?)\s*(?:\(поверх\s*)?(\d+)(?:\s*[–-]\s*(\d+))?/.exec(s.title);
  return m ? [+m[1], +(m[2] || m[1])] : null;
}
function parseRange(t) {
  const m = /(\d+)\s*(?:[–-]\s*(\d+)|і нижче)/.exec(t);
  if (!m) return null;
  return [+m[1], m[2] ? +m[2] : 99];
}
const onFloor = (k, a, b) => W.ents.filter(e => e.kind === k && !e.same && overlap(e.floors, a, b) && !(e.floors[0] === 0 && e.floors[1] >= 99) && visible(e));
function floors() {
  const rows = FLOORS.map(n => {
    const [a, b] = frange(n);
    return `<tr><td><a href="#floor-${n}">${fname(n)}</a></td><td>${esc(ftheme(n))}</td><td class="n">${onFloor('monster', a, b).length + onFloor('creature', a, b).length}</td><td class="n">${onFloor('anomaly', a, b).length}</td><td class="n">${onFloor('terminal', a, b).length}</td></tr>`;
  }).join('');
  page(`<div class="wrap"><div class="two"><section class="panel"><h2>Карта</h2><div class="wall">${wallSvg()}</div></section>
    <section class="panel"><h2>Поверхи</h2><div class="tw"><table class="ftab"><thead><tr><th>Поверх</th><th>Що там</th><th>Істоти</th><th>Аномалії</th><th>Термінали</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="sub">Лічильники без спойлерів 20–24, якщо їх не ввімкнено в «Налаштуваннях».</p></section></div></div>`, 'Поверхи Стіни', 'Клацніть поверх на карті чи в таблиці, щоб побачити все, що там є.', 'dm', 'floors');
}
function floor(n) {
  if (!FLOORS.includes(n)) n = 0;
  const [a, b] = frange(n);
  const pick = k => W.ents.filter(e => e.kind === k && !e.same && overlap(e.floors, a, b) && !(e.floors[0] === 0 && e.floors[1] >= 99));
  let hid = 0;
  const vis = arr => arr.filter(e => visible(e) || (hid++, false));
  const mons = vis(pick('monster')), cres = vis(pick('creature')), anos = vis(pick('anomaly')), ters = vis(pick('terminal'));
  const anyw = W.ents.filter(e => e.kind === 'anomaly' && e.floors && e.floors[0] === 0 && e.floors[1] >= 99);
  const li = (e, extra) => `<li>${refA(e.id, esc(e.name))} ${e.tier ? tierH(e.tier) : ''}<small>${esc(extra(e))}</small></li>`;
  const tabs = [];
  for (const s of DOC.get('anomalies').secs) if (/^5\.\d/.test(s.num) && overlap(secFloors(s) || parseRange(s.title), a, b)) tabs.push(s);
  if (b <= 3) tabs.push(byNum('best', '1.3'), byNum('best', '1.1'));
  if (a >= 4 && a <= 10) tabs.push(byNum('best', '8'));
  if (a >= 5 && a <= 9) tabs.push(byNum('best', '5.3'));
  if (n === 10) tabs.push(byNum('best', '7.3'));
  const secs = W.docs.filter(d => !d.gm || S.gm).flatMap(d => d.secs.filter(s => !s.intro && s.level <= 3 && overlap(secFloors(s), a, b))).filter(s => visible(s));
  const nav = FLOORS.map(f => `<a class="chip${f === n ? ' on' : ''}" href="#floor-${f}">${f === 0 ? 'Поверхня' : f === 11 ? '11–20' : f === 21 ? '21+' : f}</a>`).join('');
  page(`<div class="wrap"><div class="fl-nav"><a class="chip" href="#floors">← Усі поверхи</a>${nav}</div>
    ${hid ? `<p class="count">Ще ${hid} записів сховано як спойлери 20–24.</p>` : ''}
    <div class="cols">
      <section class="panel"><h2>Монстри з картками (${mons.length})</h2><ul class="lst2">${mons.map(e => li(e, x => `${x.cat || ''} · РЗ ${x.rz || '—'}`)).join('') || '<li>Немає карток для цього поверху.</li>'}</ul></section>
      <section class="panel"><h2>Аномалії (${anos.length})</h2><ul class="lst2">${anos.map(e => li(e, x => `клас ${x.cls}, ${ROMAN[x.cls] || ''} · ${x.origin || ''}`)).join('') || '<li>Немає.</li>'}</ul>
        <p class="count">Будь-де: ${anyw.filter(visible).map(e => refA(e.id, esc(e.name))).join(', ')}</p>
        <h2 class="ttl">Термінали (${ters.length})</h2><ul class="lst2">${ters.map(e => li(e, x => `${x.comp || ''} · ${clean(x.state)}`)).join('') || '<li>Немає прив\'язаних. Дивіться Термінали, розділ 9.</li>'}</ul></section>
      <section class="panel"><h2>Інші істоти (${cres.length})</h2><ul class="lst2">${cres.map(e => li(e, x => `${ctype(x)} · ${x.cat || ''}`)).join('') || '<li>Немає.</li>'}</ul></section>
    </div>
    <section class="panel"><h2>Таблиці для кидків</h2>${tabs.filter(Boolean).map(s => `<div class="box"><div class="hd"><h3>${refA(s.id, s.t)}</h3>${srcH(s.doc)}</div>${s.spoiler && !S.spo ? spz(s.html) : s.html}</div>`).join('') || '<p>Для цих поверхів таблиць немає.</p>'}</section>
    <section class="panel"><h2>Розділи про цей поверх</h2><ul class="lst2">${secs.map(s => `<li>${refA(s.id, `${s.num ? esc(s.num) + '. ' : ''}${s.t}`)}<small>${esc(DOC.get(s.doc).short)}</small></li>`).join('') || '<li>Немає.</li>'}</ul></section></div>`,
  fname(n), esc(ftheme(n)), 'dm', 'floor-' + n);
}

// ---------- довідка ----------
function help() {
  page(`<div class="wrap nar">
    <section class="panel"><h2>Як читати довідник</h2><div class="legend">
      <div>${refA('rules-10-4', 'Правила 10.4')} — посилання. Наведіть мишку, щоб прочитати, не йдучи зі сторінки.</div>
      <div><span class="dice" data-d="2d6+3">2d6 + 3</span> — кубик. Клацніть, щоб кинути, результат з'явиться внизу праворуч.</div>
      <div><span class="kn" title="Книга 5">кн. 5</span> — у якій книзі серії це сказано.</div>
      <div><span class="tg">гра</span> — придумано для гри, у книгах цього немає.</div>
      <div><span class="ct ct-z">З</span> <span class="ct ct-zb">Зб</span> <span class="ct ct-a">А</span> — що можна скрафтити: зілля, зброю чи броню, артефакт.</div>
      <div><span class="ct ct-t">Т</span> <span class="ct ct-k">К</span> — тілесна чи класова модифікація.</div>
      <div><span class="tier t1">1</span> <span class="tier t3">3</span> <span class="tier t5">5</span> — тир загрози, від 1 до 5.</div>
      <div>${srcH('best')} ${srcH('wallbest')} ${srcH('anomalies')} — з якого документа запис. Наведіть, щоб побачити назву.</div>
    </div></section>
    <section class="panel" id="help-sheet"><h2>Лист персонажа</h2>
      <p><a href="#sheet">Лист персонажа</a> (меню «Гравцю») сам рахує всі числа й пояснює кожне. Як створити персонажа:</p>
      <ol class="hl">
        <li><b>Новий персонаж.</b> Натисніть «Створити персонажа». Угорі з'явиться список «Як створити персонажа»: зроблені кроки позначаються ✔, кнопка «Перейти» веде до потрібного поля.</li>
        <li><b>Хто це.</b> Ім'я і ким ти був до Стіни. Статус розхідник, ранг 1, людяність і духовний ресурс 100% уже стоять.</li>
        <li><b>Характеристики.</b> Впишіть 15, 14, 13, 12, 10, 8 у колонку «База» — лист підкаже, які числа ще вільні. Людина ставить «+1» у двох рядках. Модифікатори й рятівні кидки рахуються самі, поруч написано, за що відповідає кожна характеристика.</li>
        <li><b>Навички.</b> У колонці «Володіння» оберіть, звідки навичка: дві «до Стіни», одна «людина», а після вибору класу — «клас» (такі позначені «к»). Лист рахує, скільки ще можна взяти.</li>
        <li><b>Клас.</b> Його обирають на першому терміналі зі списку майстра. Після вибору з'являться кістка здоров'я, енергія, Захист, СК навичок, класовий предмет, напрям і риси на всіх рангах: отримані позначені, наступна підсвічена.</li>
        <li><b>Модифікації.</b> «+ Додати модифікацію»: оберіть фрагмент, і назва, категорія, рідкість та ефект підставляться. «Кинути» рахує втрату людяності за правилами: категорія раси — 0, третій мод категорії — половина, спорідненість — ще −2. Бонуси модів самі додаються до характеристик, Захисту й здоров'я, а класові моди займають слоти. Ще зручніше почати з <a href="#embed">Вбудови</a>: оберіть персонажа, фрагмент і термінал, киньте d100 і натисніть «Записати в лист персонажа».</li>
        <li><b>Що далі.</b> Цей блок показує, що дасть наступний ранг, як перейти в клас II тиру, скільки модів бракує до еволюції й які раси вже відкриті, скільки видів ще вбити до нового статусу. Коли майстер дає ранг, натисніть «записати».</li>
        <li><b>Еволюція.</b> Коли вона вдалася, оберіть расу й натисніть «Еволюція вдалася»: лист поставить нову расу й норму людяності, зробить моди расовими (вони звільнять слоти) і додасть 1 до КЗ.</li>
      </ol>
      <p>Сині числа — це кидки: клацніть, щоб кинути d20 з цим бонусом. Лист зберігається в цьому браузері. «Перенести на інший пристрій» дає текст, який можна вставити на іншому пристрої. «Друк» друкує лист без меню й кнопок.</p></section>
    <section class="panel"><h2>Каталоги</h2>
      <p>Бестіарій, аномалії, термінали, класи, раси й фрагменти влаштовані однаково: список зліва, картка праворуч. Поле пошуку фільтрує за назвою. Кнопка «Фільтр» відкриває кнопки-фільтри: перше клацання показує лише вибране (синя), друге ховає вибране (червона), третє вимикає. Заголовки стовпців сортують список. Кнопка з перехрещеними стрілками відкриває випадковий запис.</p>
      <p>Вкладка «Пов'язане» показує поверхи, фрагмент, схожих істот, класи II тиру. «У документі» відкриває місце в повному тексті.</p></section>
    <section class="panel"><h2>Документи</h2><p>Кожен документ читається розділ за розділом, як книга: зміст ліворуч, кнопки «‹ Попередній» і «Наступний ›» угорі й унизу. «Весь документ» показує все на одній сторінці. Таблиці з кубиком мають кнопку «Кинути»: випадений рядок підсвічується.</p></section>
    <section class="panel"><h2>Клавіші</h2><ul class="lst2">
      <li><span class="kbd">/</span> або <span class="kbd">Ctrl</span> + <span class="kbd">K</span> — пошук усюди; стрілки й <span class="kbd">Enter</span> вибирають результат.</li>
      <li><span class="kbd">J</span> і <span class="kbd">K</span> — наступний і попередній запис у каталозі.</li>
      <li><span class="kbd">←</span> і <span class="kbd">→</span> — попередній і наступний розділ документа.</li>
      <li><span class="kbd">Esc</span> — закрити меню, пошук чи підказку.</li></ul></section>
    <section class="panel"><h2>Налаштування</h2><p>«Показувати спойлери книг 20–24» відкриває все з пізніх книг. Без нього такі місця згорнуті, а записи сховані з каталогів.</p>
      <p>«Режим майстра» показує ${HASGUIDE ? 'Довідник майстра, ' : ''}Майстерню з генераторами й конструктор Пригод, а також кнопки «+ пригода» біля розділів і карток. Пригоди зберігаються в цьому браузері; щоб перенести їх, скопіюйте JSON на сторінці «Пригоди».</p></section>
  </div>`, 'Довідка', 'Як користуватися довідником.', 'help', 'help');
}

// ---------- майстерня ----------
function renderHist() {
  $('#hist').innerHTML = HIST.map(h => `<li><b>${h.t}</b> ${esc(h.e)} <small>${esc(h.d)} · ${esc(h.at || '')}</small></li>`).join('') || '<li>Ще нічого не кидали.</li>';
  $('#last').textContent = HIST[0] ? HIST[0].t : '—';
}
function genBox(title, secs, note) {
  secs = secs.filter(Boolean);
  return `<div class="box"><div class="hd"><h3>${esc(title)}</h3><button class="btn sm pri rollall" type="button">Кинути все</button></div>${note ? `<p class="sub">${note}</p>` : ''}<ul class="sum"></ul>${secs.map(s => `<p class="count">${refA(s.id, `${esc(DOC.get(s.doc).short)}: ${s.num ? esc(s.num) + '. ' : ''}${s.t}`)}</p>${s.html}`).join('')}</div>`;
}
function tools() {
  const distort = DOC.get('rules').secs.find(s => /<th>Спотворення<\/th>/.test(s.html));
  page(`<div class="wrap">
    <div class="cols c2">
      <div class="box"><div class="hd"><h3>Кубики</h3></div>
        <div class="dicebar">${['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'].map(d => `<button class="btn" type="button" data-e="${d}">${d}</button>`).join('')}</div>
        <div class="dicebar"><button class="btn" type="button" data-e="adv">d20 з перевагою</button><button class="btn" type="button" data-e="dis">d20 з перешкодою</button></div>
        <form class="expr" id="exf"><input id="ex" placeholder="Вираз, наприклад 2d6+3" aria-label="Вираз кубиків" autocomplete="off"><button class="btn pri" type="submit">Кинути</button></form>
        <p class="big" id="last">—</p><ul class="hist" id="hist"></ul></div>
      <div class="box"><div class="hd"><h3>Випадкова зустріч</h3></div><p class="sub">Монстр і аномалія для поверху, плюс тупик зі скарбом.</p>
        <div class="row"><select id="encf" aria-label="Поверх">${FLOORS.map(f => `<option value="${f}">${fname(f)}</option>`).join('')}</select><button class="btn pri" type="button" id="enc">Згенерувати</button></div>
        <div id="encr"></div></div>
    </div>
    ${genBox('Нова аномалія', [byNum('anomalies', '6')])}
    ${genBox('Тупик і скарб', [byNum('anomalies', '4.2'), byNum('anomalies', '4.4')])}
    ${genBox('Новий термінал', [byNum('terminals', '5'), byNum('terminals', '2.1')])}
    ${genBox('Спотворення при вбудові', [distort])}
    ${genBox('Тип міазму', [byNum('best', '5.3')])}
    ${genBox('Зустрічі на поверхах 0–3', [byNum('best', '1.3')])}
    ${genBox('Зустрічі на поверхах 4–10', [byNum('best', '8')])}
  </div>`, 'Майстерня', 'Кубики, генератори й таблиці для імпровізації. «Кинути все» збирає результат усіх таблиць блоку.', 'dm', 'tools');
  renderHist();
  $$('.dicebar .btn', view).forEach(b => b.addEventListener('click', () => { const e = b.dataset.e; showRoll(e === 'adv' ? d20x(true) : e === 'dis' ? d20x(false) : roll(e)); }));
  $('#exf').addEventListener('submit', e => { e.preventDefault(); showRoll(roll($('#ex').value)); });
  $('#encf').value = String(S.encf ?? 0);
  $('#enc').addEventListener('click', () => {
    S.encf = +$('#encf').value; saveS();
    const sc = makeScene(S.encf);
    $('#encr').innerHTML = `<h3 class="rh">${esc(sc.title)}</h3><p>${esc(sc.text).replace(/\n/g, '<br>')}</p><div class="chips">${sc.refs.map(r => refA(r.id, esc(r.t))).join(' · ')}</div><p><button class="btn sm" type="button" id="encadd">Додати сценою до пригоди</button></p>`;
    $('#encadd').addEventListener('click', () => { const a = curAdv(); a.scenes.push({ id: 's' + Date.now(), ...sc }); saveA(); toast(`Сцену додано до «${esc(a.title)}»`); });
  });
}
function tableFrom(sec) {
  if (!sec) return null;
  const div = document.createElement('div');
  div.innerHTML = sec.html;
  return $('table.roll', div);
}
function makeScene(n) {
  const [a, b] = frange(n);
  const ok = e => !e.same && visible(e) && overlap(e.floors, a, b);
  const mons = W.ents.filter(e => (e.kind === 'monster' || e.kind === 'creature') && ok(e) && !(e.floors[0] === 0 && e.floors[1] >= 99));
  const anos = W.ents.filter(e => e.kind === 'anomaly' && ok(e));
  const m = mons.length ? rnd(mons) : null, an = anos.length ? rnd(anos) : null;
  const dead = tableFrom(byNum('anomalies', '4.2')), tre = tableFrom(byNum('anomalies', '4.4'));
  const r1 = dead ? rollTable(dead)[0] : null, r2 = tre ? rollTable(tre)[0] : null;
  const refs = [m, an].filter(Boolean).map(e => ({ id: e.id, t: e.name }));
  if (byNum('anomalies', '4.2')) refs.push({ id: byNum('anomalies', '4.2').id, t: 'Що в тупику' });
  return {
    title: `${fname(n)}: ${an ? an.name : 'тупик'}`,
    text: [an ? `Аномалія: ${an.name} (клас ${an.cls}, тир ${an.tier ? an.tier.join('–') : '?'}).` : '', m ? `Поруч: ${m.name}${m.tier ? `, тир ${m.tier[0]}` : ''}.` : '', r1 ? `У тупику (d6 = ${r1.v}): ${r1.text}` : '', r2 ? `Скарб (d20 = ${r2.v}): ${r2.text}` : ''].filter(Boolean).join('\n'),
    refs,
  };
}

// ---------- пригоди ----------
function curAdv() {
  let a = ADV.find(x => x.id === S.cur);
  if (!a) {
    a = ADV[0];
    if (!a) { a = { id: 'a' + Date.now(), title: 'Нова пригода', floor: 0, note: '', scenes: [{ id: 's' + Date.now(), title: 'Сцена 1', text: '', refs: [] }] }; ADV.push(a); saveA(); }
    S.cur = a.id; saveS();
  }
  return a;
}
function addToAdv(id) {
  const a = curAdv();
  if (!a.scenes.length) a.scenes.push({ id: 's' + Date.now(), title: 'Сцена 1', text: '', refs: [] });
  const sc = a.scenes[a.scenes.length - 1];
  if (!sc.refs.some(r => r.id === id)) sc.refs.push({ id, t: titleOf(id) });
  saveA();
  toast(`«${esc(titleOf(id))}» додано до «${esc(a.title)}», ${esc(sc.title)}`);
  if (location.hash === '#adventures') adventures();
}
let undo = null;
function adventures() {
  const a = ADV.length ? curAdv() : null;
  const list = ADV.map(x => `<a href="#adventures" data-a="${esc(x.id)}" class="${a && x.id === a.id ? 'on' : ''}">${esc(x.title || 'Без назви')}<small>${esc(fname(+x.floor || 0))} · сцен: ${x.scenes.length}</small></a>`).join('');
  const ed = !a ? '<div class="box"><div class="hd"><h3>Пригод ще немає</h3></div><p>Створіть першу пригоду або додавайте монстрів, аномалії й розділи кнопкою «+ Пригода» в каталогах і документах: пригода з\'явиться сама.</p></div>' : `
    <div class="box"><label class="fld"><span>Назва пригоди</span><input id="at" value="${esc(a.title)}"></label>
      <div class="row"><label class="fld" style="flex:1"><span>Поверх</span><select id="afl">${FLOORS.map(f => `<option value="${f}"${+a.floor === f ? ' selected' : ''}>${fname(f)}</option>`).join('')}</select></label>
      <button class="btn" type="button" id="agen">Згенерувати сцену для поверху</button></div>
      <label class="fld"><span>Задум, мета, зачіпки для гравців</span><textarea id="an">${esc(a.note || '')}</textarea></label></div>
    ${a.scenes.map((s, i) => `<div class="box scene" data-i="${i}"><div class="row"><input class="sct" value="${esc(s.title)}" aria-label="Назва сцени">
      <button class="btn sm" type="button" data-mv="-1" title="Вище" aria-label="Вище">↑</button><button class="btn sm" type="button" data-mv="1" title="Нижче" aria-label="Нижче">↓</button><button class="btn sm dng" type="button" data-del="1">Видалити</button></div>
      <label class="fld"><span>Що відбувається</span><textarea class="stx">${esc(s.text || '')}</textarea></label>
      <div class="chips">${s.refs.map((r, j) => `<span class="chip">${refA(r.id, esc(r.t))}<button type="button" data-rm="${j}" aria-label="Прибрати">×</button></span>`).join('') || '<span class="count">Додавайте сюди монстрів, аномалії й розділи кнопкою «+ Пригода».</span>'}</div></div>`).join('')}
    <div class="row"><button class="btn pri" type="button" id="addsc">Додати сцену</button><button class="btn dng" type="button" id="dela">Видалити пригоду</button></div>`;
  page(`<div class="wrap"><div class="adv"><aside class="advl"><button class="btn pri" type="button" id="newa">Нова пригода</button><div style="margin:12px 0">${list}</div>
      <details class="box"><summary>Експорт і імпорт</summary><label class="fld"><span>Усі пригоди як JSON</span><textarea id="exp" readonly>${esc(JSON.stringify(ADV, null, 1))}</textarea></label><button class="btn sm" type="button" id="cpy">Копіювати</button>
      <label class="fld"><span>Вставте JSON, щоб додати пригоди</span><textarea id="imp"></textarea></label><div class="row"><button class="btn sm" type="button" id="impb">Імпортувати</button><input type="file" id="impf" accept=".json,application/json" aria-label="Імпорт з файлу"></div></details></aside>
      <div id="aed">${ed}</div></div></div>`, 'Пригоди', 'Конструктор пригод. Зберігається в цьому браузері; щоб перенести на інший пристрій, скопіюйте JSON і вставте там.', 'dm', 'adventures');
  $('#newa').addEventListener('click', () => { const x = { id: 'a' + Date.now(), title: 'Нова пригода', floor: 0, note: '', scenes: [{ id: 's' + Date.now(), title: 'Сцена 1', text: '', refs: [] }] }; ADV.push(x); S.cur = x.id; saveS(); saveA(); adventures(); $('#at')?.focus(); });
  $$('[data-a]', view).forEach(el => el.addEventListener('click', e => { e.preventDefault(); S.cur = el.dataset.a; saveS(); adventures(); }));
  $('#cpy').addEventListener('click', async () => { const t = $('#exp'); try { await navigator.clipboard.writeText(t.value); toast('JSON скопійовано'); } catch (e) { t.select(); toast('Виділено: натисніть Ctrl+C'); } });
  const imp = txt => {
    try {
      const data = JSON.parse(txt);
      const arr = Array.isArray(data) ? data : data.adventures;
      if (!Array.isArray(arr)) throw new Error('not array');
      let n = 0;
      for (const x of arr) if (x && x.id && Array.isArray(x.scenes)) { const i = ADV.findIndex(y => y.id === x.id); if (i >= 0) ADV[i] = x; else ADV.push(x); n++; }
      saveA(); adventures(); toast(`Імпортовано пригод: ${n}`);
    } catch (e) { toast('Це не схоже на JSON пригод'); }
  };
  $('#impb').addEventListener('click', () => imp($('#imp').value));
  $('#impf').addEventListener('change', e => { const f = e.target.files[0]; if (f) f.text().then(imp); });
  if (!a) return;
  const save = () => { saveA(); $('#exp').value = JSON.stringify(ADV, null, 1); };
  $('#at').addEventListener('input', e => { a.title = e.target.value; save(); });
  $('#afl').addEventListener('input', e => { a.floor = +e.target.value; save(); });
  $('#an').addEventListener('input', e => { a.note = e.target.value; save(); });
  $('#agen').addEventListener('click', () => { a.scenes.push({ id: 's' + Date.now(), ...makeScene(+a.floor || 0) }); save(); adventures(); });
  $('#addsc').addEventListener('click', () => { a.scenes.push({ id: 's' + Date.now(), title: `Сцена ${a.scenes.length + 1}`, text: '', refs: [] }); save(); adventures(); });
  const dela = $('#dela');
  dela.addEventListener('click', () => {
    if (dela.dataset.sure) { const i = ADV.indexOf(a); ADV.splice(i, 1); undo = () => { ADV.splice(i, 0, a); }; S.cur = ADV[0]?.id || null; saveS(); saveA(); adventures(); offerUndo(`Пригоду «${esc(a.title)}» видалено`); }
    else { dela.dataset.sure = '1'; dela.textContent = 'Точно видалити?'; }
  });
  for (const box of $$('.scene', view)) {
    const i = +box.dataset.i, s = a.scenes[i];
    $('.sct', box).addEventListener('input', e => { s.title = e.target.value; save(); });
    $('.stx', box).addEventListener('input', e => { s.text = e.target.value; save(); });
    box.addEventListener('click', e => {
      const t = e.target;
      if (t.dataset.mv) { const j = i + +t.dataset.mv; if (j >= 0 && j < a.scenes.length) { [a.scenes[i], a.scenes[j]] = [a.scenes[j], a.scenes[i]]; save(); adventures(); } }
      if (t.dataset.del) { a.scenes.splice(i, 1); undo = () => { a.scenes.splice(i, 0, s); }; save(); adventures(); offerUndo(`Сцену «${esc(s.title)}» видалено`); }
      if (t.dataset.rm != null) { const r = s.refs.splice(+t.dataset.rm, 1)[0]; undo = () => { s.refs.splice(+t.dataset.rm, 0, r); }; save(); adventures(); offerUndo('Посилання прибрано'); }
    });
  }
}
function offerUndo(msg) {
  toast(`<span>${msg}</span><button type="button" id="undo">Повернути</button>`, 7000);
  $('#undo').addEventListener('click', () => { if (undo) { undo(); undo = null; saveA(); adventures(); $('#toast').hidden = true; } });
}
function gmOnly(title) {
  page(`<div class="wrap nar"><div class="note"><p><b>${esc(title)}</b> — інструмент для майстра.</p><p>Щоб відкрити, ввімкніть «Режим майстра» в меню «Налаштування».</p></div></div>`, title, 'Лише для майстра.', 'dm', 'gm:' + title);
}

// ---------- вбудова (калькулятор) ----------
const RARB = { 'звичайний': [85, '1d4'], 'незвичайний': [75, '1d6'], 'рідкісний': [60, '1d10'], 'епічний': [45, '2d8'], 'легендарний': [30, '3d8'], 'міфічний': [15, '4d10'] };
const RARS = Object.keys(RARB);
const RARX = { 'епічний': [3, 5], 'легендарний': [5, 10], 'міфічний': [10, 15] };
const DANG = { 'безпечний': [0, 5], 'звичайний': [2, 10], 'небезпечний': [10, 20], 'заборонений': [50, 30] };
const CMPL = [['ідеальн', 'ідеальна', 20], ['покращен', 'покращена', 10], ['задовільн', 'задовільна', 0], ['мінімальн', 'мінімальна', -20], ['несумісн', 'несумісна', null]];
const FAMS = ['Плоть', 'Механізм', 'Дух', 'Сила', 'Тінь'];
const ELEM = [['вог', 'вогонь'], ['полум', 'вогонь'], ['холод', 'холод'], ['крижан', 'холод'], ['вод', 'вода'], ['віт', 'вітер'], ['землі', 'земля'], ['земля', 'земля'], ['блиск', 'блискавка']];
const STOPW = new Set(['породження', 'істоти', 'своєї', 'стихії', 'для', 'ще', 'чи', 'та']);
const ctoks = s => String(s || '').toLowerCase().replace(/[«»"'’()]/g, ' ').split(/[\s,;/]+/).filter(w => w.length > 1 && !STOPW.has(w)).map(w => { const el = ELEM.find(([p]) => w.startsWith(p)); return el ? el[1] : w.slice(0, 4); });
const splitL = s => String(s || '').split(/[,;]\s*|\s+й\s+|\s+і\s+/).map(x => x.trim()).filter(x => x && x !== '—');
const catHit = (item, cat) => { const a = ctoks(item), b = new Set(ctoks(cat)); return a.length > 0 && a.every(t => b.has(t)); };
const listHit = (list, cat) => (Array.isArray(list) ? list : splitL(list)).find(it => catHit(it, cat)) || '';
const baseOf = k => W.rez?.bases.find(b => b.key.startsWith(k) || k.startsWith(b.key));
const famsOf = keys => [...new Set(keys.map(k => baseOf(k)?.fam).filter(Boolean))];
const rarN = r => /міфічн/.test(r) ? 'міфічний' : /легендарн/.test(r) ? 'легендарний' : /епічн/.test(r) ? 'епічний' : /незвичайн/.test(r) ? 'незвичайний' : /рідкісн|особлив/.test(r) ? 'рідкісний' : 'звичайний';
const tAge = num => !num ? '' : num.length <= 4 ? 'древній' : num.length >= 6 ? 'новий' : '';
const EMB0 = { ch: '', f: '', t: '', c: '', r: '', cb: '', rb: '', cpo: '', rar: '', cat: 0, mods: 0, b1: 'біо', b2: '', dg: 'звичайний', age: '' };
function embState() { return (S.emb = Object.assign({}, EMB0, S.emb || {})); }
function clsLists(c) {
  if (!c) return { own: [], foreign: [], res: [] };
  const b = classBase(c);
  const own = [...splitL(b ? b.own : c.own), ...splitL(c.ownX)];
  const foreign = [...splitL(b ? b.foreign : c.foreign), ...splitL(c.foreignX)];
  const res = [b && b.res ? [b.name, b.res] : null, c.res ? [c.name, c.res] : null].filter(Boolean);
  return { own, foreign, res };
}
function embCalc() {
  const st = embState();
  const chr = st.ch ? CH.list.find(y => y.id === st.ch) : null;
  const fr = ENT.get(st.f), te = st.t && st.t !== 'own' ? ENT.get(st.t) : null, cl = ENT.get(st.c), ra = ENT.get(st.r);
  const cat = fr ? fr.cat || '' : '';
  const rar = st.rar || (fr ? rarN(fr.rarity || '') : 'звичайний');
  const keys = te ? te.bases || [] : [st.b1, st.b2].filter(Boolean);
  const fams = famsOf(keys);
  const danger = te ? (tdanger(te) || 'звичайний') : st.dg;
  const age = te ? tAge(te.num) : st.age;
  const paradox = keys.some(k => /парадокс/.test(k));
  // сумісність
  let cmp = 'задовільн', cmpWhy = 'категорії немає в картці — задовільна';
  if (te && te.compat && cat) for (const [k] of CMPL) { const hit = listHit(te.compat[k] || [], cat); if (hit) { cmp = k; cmpWhy = `«${hit}» у картці терміналу`; break; } }
  if (!te) cmpWhy = 'власний термінал — оберіть вручну';
  if (st.cpo) { cmp = st.cpo; cmpWhy = 'вибрано вручну'; }
  const cmpRow = CMPL.find(x => x[0] === cmp);
  // клас і раса
  const CL = clsLists(cl);
  let cdir = '', cwhy = '';
  if (cl && cat) { const o = listHit(CL.own, cat), f = listHit(CL.foreign, cat); if (o) { cdir = 'own'; cwhy = `«${o}» — свої`; } else if (f) { cdir = 'foreign'; cwhy = `«${f}» — чужі`; } else cwhy = 'ні свої, ні чужі'; }
  if (st.cb) { cdir = st.cb === 'none' ? '' : st.cb; cwhy = 'вибрано вручну'; }
  let rdir = '', rwhy = '';
  if (ra && cat) { const a = listHit(ra.aff, cat), j = listHit(ra.rej, cat); if (a) { rdir = 'aff'; rwhy = `«${a}» — спорідненість`; } else if (j) { rdir = 'rej'; rwhy = `«${j}» — відторгнення`; } else rwhy = 'нейтрально'; }
  if (st.rb) { rdir = st.rb === 'none' ? '' : st.rb; rwhy = 'вибрано вручну'; }
  // числа
  const parts = [[`Рідкість: ${rar}`, RARB[rar][0]]];
  if (cmpRow[2] != null) parts.push([`Сумісність: ${cmpRow[1]}`, cmpRow[2]]);
  if (cdir === 'own') parts.push(['Клас: свої', 10]); else if (cdir === 'foreign') parts.push(['Клас: чужі', -10]);
  if (rdir === 'aff') parts.push(['Раса: спорідненість', 10]); else if (rdir === 'rej') parts.push(['Раса: відторгнення', -10]);
  if (+st.cat) parts.push(['Каталізатор', +st.cat]);
  const autoMods = chr && cat ? chr.mods.filter(m => !m.racial && catKeys(m.cat).some(k => catKeys(cat).includes(k))).length : 0;
  const nMods = +st.mods || autoMods;
  if (nMods) parts.push([`Моди цієї категорії вже є: ${nMods}${+st.mods ? '' : ' (з листа)'}`, Math.min(15, 5 * nMods)]);
  if (age === 'новий') parts.push(['Новий термінал (6 цифр)', 5]);
  let sh = parts.reduce((a, p) => a + p[1], 0);
  const raw = sh;
  const dg = DANG[danger] || DANG['звичайний'], rx = RARX[rar] || [0, 0];
  let L = paradox ? 0 : dg[0] + rx[0];
  let C = dg[1] + rx[1] + (cdir === 'foreign' ? 5 : 0) + (rdir === 'rej' ? 5 : 0) + (age === 'древній' ? 5 : 0);
  const notes = [];
  if (sh > 95) { sh = 95; notes.push(`Ш ${raw}% обрізано до 95%.`); }
  if (sh + C + L > 100) { notes.push(`Ш + С + Л = ${sh + C + L} > 100, тож Ш зменшено до ${Math.max(0, 100 - C - L)}%.`); sh = Math.max(0, 100 - C - L); }
  sh = Math.max(0, sh);
  const ideal = Math.floor(sh / 10), failTo = 100 - C - L;
  const raceOwn = !!(ra && ra.id !== HUMAN && cat && splitL(ra.genome).some(it => catHit(it, cat)));
  const lossD = raceOwn ? '' : RARB[rar][1] + (rdir === 'aff' ? '-2' : '');
  const loss = raceOwn ? '0' : (nMods >= 2 ? '½ × ' : '') + RARB[rar][1] + (rdir === 'aff' ? ' − 2' : '');
  return { st, fr, te, cl, ra, cat, rar, keys, fams, danger, age, paradox, cmp, cmpRow, cmpWhy, cdir, cwhy, rdir, rwhy, CL, parts, sh, C, L, ideal, failTo, loss, lossD, chr, notes };
}
const pad2 = n => n >= 100 ? '00' : String(n).padStart(2, '0');
const rng = (a, b) => a > b ? '—' : a === b ? pad2(a) : `${pad2(a)}–${pad2(b)}`;
function embOut(x) {
  if (!x.fr) return '<div class="empty">Оберіть фрагмент, щоб порахувати шанс.</div>';
  if (x.cmpRow[2] == null) return `<div class="em-bad"><b>Термінал відмовляє.</b> Категорія «${esc(x.cat)}» для нього несумісна (${esc(x.cmpWhy)}). Шукайте інший термінал або змініть сумісність вручну.</div>`;
  const out = [];
  out.push(`<div class="em-big"><div><b>${x.sh}%</b><span>Ш — шанс успіху</span></div><div><b>${x.C}%</b><span>С — спотворення</span></div><div><b>${x.L}%</b><span>Л — летальний збій</span></div><div><b>${x.lossD ? `<span class="dice" data-d="${esc(x.lossD)}" title="Кинути">${esc(x.loss)}</span>` : esc(x.loss)}</b><span>втрата людяності${x.loss === '0' ? ': категорія раси' : x.loss.startsWith('½') ? ': уже є 2 моди' : ''}</span></div></div>`);
  out.push(`<table class="em-d"><tr><th>d100</th><th>Результат</th></tr>
    <tr class="o-i"><td>${rng(1, x.ideal)}</td><td>Ідеальна вбудова: мод працює, людяність не знімається</td></tr>
    <tr class="o-s"><td>${rng(x.ideal + 1, x.sh)}</td><td>Успіх: мод працює, знімається людяність</td></tr>
    <tr class="o-f"><td>${rng(x.sh + 1, x.failTo)}</td><td>Невдача: фрагмент згорів, тіло не змінилося</td></tr>
    <tr class="o-c"><td>${rng(x.failTo + 1, 100 - x.L)}</td><td>Спотворення: мод з викривленням (Правила 6.4), повна втрата людяності</td></tr>
    <tr class="o-l"><td>${rng(101 - x.L, 100)}</td><td>Летальний збій (Правила 6.5)</td></tr></table>
    <p><button class="btn pri" type="button" id="emroll">Кинути d100</button> <span id="emres" class="em-res"></span></p>
    <p><button class="btn sm" type="button" id="emsheet">Записати в лист персонажа</button> <span class="sub">${x.chr ? `у лист «${esc(x.chr.name || 'Без імені')}»: результат кидка, варіант і термінал підставляться` : 'відкриє лист персонажа з уже заповненою формою модифікації'}</span></p>`);
  out.push(`<h3 class="rh">Звідки числа</h3><ul class="em-w">${x.parts.map(p => `<li><span>${esc(p[0])}</span><b>${p[1] > 0 && p !== x.parts[0] ? '+' : ''}${p[1]}%</b></li>`).join('')}
    <li class="sm"><span>Небезпека «${esc(x.danger)}»${x.paradox ? ', парадоксальний: Л = 0' : ''}${RARX[x.rar] ? `, рідкість «${x.rar}»` : ''}${x.cdir === 'foreign' ? ', чужий клас' : ''}${x.rdir === 'rej' ? ', відторгнення' : ''}${x.age === 'древній' ? ', древній термінал' : ''}</span><b>С ${x.C} · Л ${x.L}</b></li></ul>
    ${x.notes.map(n => `<p class="sub">${esc(n)}</p>`).join('')}
    <p class="sub">Сумісність: ${esc(x.cmpWhy)}.${x.cl ? ` Клас: ${esc(x.cwhy)}.` : ''}${x.ra ? ` Раса: ${esc(x.rwhy)}.` : ''}</p>`);
  // що пропонує термінал
  const vh = [];
  if (x.fr.vars) {
    const on = x.fr.vars.filter(v => v.g.some(g => x.fams.includes(g)));
    const off = x.fr.vars.filter(v => !on.includes(v));
    if (on.length) vh.push(...on.map(v => `<p class="fv on"><span class="fvf">${v.g.map(esc).join(' · ')}</span> ${v.h}</p>`));
    else vh.push('<p class="sub">У фрагмента немає варіанта родин цього терміналу: майстер бере будь-який варіант і накладає почерк основи (Резонанс 1).</p>');
    if (x.age === 'древній') vh.push('<p class="sub">Древній термінал пропонує ще один варіант будь-якої родини.</p>');
    if (x.age === 'новий') vh.push('<p class="sub">Новий термінал пропонує не більше двох варіантів.</p>');
    if (off.length) vh.push(`<details class="em-off"><summary>Варіанти інших родин (${off.length})</summary>${off.map(v => `<p class="fv"><span class="fvf">${v.g.map(esc).join(' · ')}</span> ${v.h}</p>`).join('')}</details>`);
  } else {
    vh.push('<p class="sub">Фрагмент без позначок родин: будь-який термінал пропонує всі його модифікації (Резонанс 1).</p>');
    vh.push(x.fr.html.replace(/^<div class="fr">/, '<div class="fr em-fr">'));
  }
  out.push(`<h3 class="rh">Що пропонує термінал${x.fams.length ? `: ${x.fams.map(esc).join(', ')}` : ''}</h3>${vh.join('')}`);
  const bs = x.keys.map(baseOf).filter(Boolean);
  if (bs.length) out.push(`<h3 class="rh">Почерк основи</h3>${bs.map(b => `<p class="em-b"><b>${esc(b.name)}</b> <small>${esc(b.fam)}</small><br><span class="ok">+</span> ${b.bonus}<br><span class="no">−</span> ${b.price}</p>`).join('')}`);
  if (x.cdir === 'own' && x.CL.res.length) out.push(`<h3 class="rh">Резонанс класу</h3>${x.CL.res.map(r => `<p class="rz"><b>${esc(r[0])}.</b> ${r[1]}</p>`).join('')}`);
  if (x.rdir === 'aff' && x.ra.res) out.push(`<h3 class="rh">Відгук раси</h3><p class="rz"><b>${esc(x.ra.name)}.</b> ${x.ra.res}</p>`);
  return out.join('');
}
function embSel(id, label, opts, val, extra = '') {
  return `<label class="em-f"><span>${label}</span><select data-k="${id}"${extra}>${opts}</select></label>`;
}
const opt = (v, t, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(t)}</option>`;
function embForm() {
  const st = embState();
  const chapOf = id => { let x = SEC.get(id); if (!x) return null; const deep = x.level >= 4; let l3 = null; while (x && x.level > 2 && x.parent && SEC.has(x.parent)) { if (x.level === 3) l3 = x; x = SEC.get(x.parent); } if (!x || x.level !== 2) return null; return deep && l3 ? { id: l3.id, title: x.title.replace(/\s*\[гра\]/, '') + ' · ' + l3.title } : x; };
  const byDoc = kind => { const g = new Map(); for (const e of of([kind]).filter(visible)) { const c = chapOf(e.sec); const k = c ? c.id : e.doc; if (!g.has(k)) g.set(k, { label: c ? c.title.replace(/\s*\[гра\]/, '') : DOC.get(e.doc).short, xs: [] }); g.get(k).xs.push(e); } return [...g.values()].map(({ label, xs }) => `<optgroup label="${esc(label)}">${xs.sort((a, b) => a.name.localeCompare(b.name, 'uk')).map(e => opt(e.id, kind === 'fragment' ? `${e.name} — ${e.cat || ''}, ${e.rarity || ''}` : e.name, st[kind === 'fragment' ? 'f' : 't'])).join('')}</optgroup>`).join(''); };
  const cls = [1, 2].map(t => `<optgroup label="Тир ${t === 1 ? 'I' : 'II'}">${of(['class']).filter(c => c.tierN === t).map(c => opt(c.id, t === 2 ? `${c.name} (${c.base})` : c.name, st.c)).join('')}</optgroup>`).join('');
  const races = of(['race']).map(r => opt(r.id, r.name, st.r)).join('');
  const bopts = cur => opt('', '—', cur) + FAMS.map(f => `<optgroup label="${f}">${(W.rez?.bases || []).filter(b => b.fam === f).map(b => opt(b.key, `${b.name} (${b.key})`, cur)).join('')}</optgroup>`).join('');
  return `<div class="em-form">
    ${CH.list.length ? embSel('ch', 'Персонаж з листа', opt('', '— не брати —', st.ch) + CH.list.map(y => opt(y.id, y.name || 'Без імені', st.ch)).join(''), st.ch) : ''}
    ${embSel('f', 'Фрагмент', opt('', '— оберіть —', st.f) + byDoc('fragment'), st.f)}
    ${embSel('t', 'Термінал', opt('', '— без терміналу —', st.t) + opt('own', '— власний: основи й небезпека —', st.t) + byDoc('terminal'), st.t)}
    <div class="em-own"${st.t === 'own' ? '' : ' hidden'}>
      ${embSel('b1', 'Основа 1', bopts(st.b1), st.b1)}${embSel('b2', 'Основа 2', bopts(st.b2), st.b2)}
      ${embSel('dg', 'Небезпека', Object.keys(DANG).map(d => opt(d, d, st.dg)).join(''), st.dg)}
      ${embSel('age', 'Номер', opt('', '5 цифр — звичайний', st.age) + opt('древній', '3–4 цифри — древній', st.age) + opt('новий', '6 цифр — новий', st.age), st.age)}
    </div>
    ${embSel('c', 'Клас', opt('', '— не враховувати —', st.c) + cls, st.c)}
    ${embSel('r', 'Раса', opt('', '— не враховувати —', st.r) + races, st.r)}
    <details class="em-more"${st.rar || st.cpo || st.cb || st.rb || +st.cat || +st.mods ? ' open' : ''}><summary>Уточнити вручну</summary>
      ${embSel('rar', 'Рідкість', opt('', 'як у фрагмента', st.rar) + RARS.map(r => opt(r, r, st.rar)).join(''), st.rar)}
      ${embSel('cpo', 'Сумісність', opt('', 'з картки терміналу', st.cpo) + CMPL.map(c => opt(c[0], c[1], st.cpo)).join(''), st.cpo)}
      ${embSel('cb', 'Напрям класу', opt('', 'автоматично', st.cb) + opt('own', 'свої', st.cb) + opt('none', 'нейтрально', st.cb) + opt('foreign', 'чужі', st.cb), st.cb)}
      ${embSel('rb', 'Раса', opt('', 'автоматично', st.rb) + opt('aff', 'спорідненість', st.rb) + opt('none', 'нейтрально', st.rb) + opt('rej', 'відторгнення', st.rb), st.rb)}
      ${embSel('cat', 'Каталізатор', [0, 5, 10, 15, 20].map(v => opt(v, v ? `+${v}%` : 'немає', st.cat)).join(''), st.cat)}
      ${embSel('mods', 'Моди цієї категорії вже є', [0, 1, 2, 3].map(v => opt(v, v ? `${v} (+${5 * v}%)` : 'немає', st.mods)).join(''), st.mods)}
    </details>
    <p><button class="btn sm" type="button" id="emclr">Скинути</button></p>
  </div>`;
}
let embDraw = null;
view.addEventListener('change', ev => {
  const k = ev.target.dataset && ev.target.dataset.k;
  if (!k || mode !== 'embed' || !embDraw) return;
  S.emb[k] = ev.target.value;
  if (k === 'ch') { const y = CH.list.find(z => z.id === ev.target.value); if (y) { S.emb.c = y.cls2 || y.cls || ''; S.emb.r = y.race || ''; S.emb.mods = 0; } saveS(); return embed(); }
  if (k === 'f') S.emb.rar = '';
  if (k === 't') $('.em-own').hidden = ev.target.value !== 'own';
  saveS(); embDraw();
});
function embed() {
  page(`<div class="wrap"><div class="em">
    <section class="panel em-l"><h2>Що вбудовуємо</h2>${embForm()}
      <p class="sub">Рахує за Правилами 6 і Резонансом 5. Оберіть персонажа з листа: клас, раса й наявні моди підставляться самі. Клас і раса визначають «свої» й «чужі» категорії автоматично; якщо майстер вирішив інакше, виправте в «Уточнити вручну».</p></section>
    <section class="panel em-r" id="emout"></section></div></div>`, 'Вбудова', 'Калькулятор вбудови фрагмента: шанс, спотворення, летальний збій, людяність і що саме дасть цей термінал.', 'pl', 'embed');
  let lastEm = '';
  const draw = () => {
    lastEm = '';
    const x = embCalc();
    const o = $('#emout');
    o.innerHTML = `<h2>${x.fr ? esc(x.fr.name) : 'Результат'}${x.te ? ` <small>на «${esc(x.te.name)}»</small>` : ''}</h2>${embOut(x)}`;
    enhance(o);
    const b = $('#emroll');
    if (b) b.onclick = () => {
      const v = 1 + Math.floor(Math.random() * 100);
      const r = v <= x.ideal ? ['o-i', 'ідеально'] : v <= x.sh ? ['o-s', 'успіх'] : v <= x.failTo ? ['o-f', 'невдача'] : v <= 100 - x.L ? ['o-c', 'спотворення'] : ['o-l', 'летальний збій'];
      lastEm = r[1];
      $('#emres').innerHTML = `<b class="${r[0]}">${pad2(v)}</b> — ${r[1]}`;
      showRoll({ e: 'd100 вбудова', t: v, d: r[1] });
    };
    const bs = $('#emsheet');
    if (bs) bs.onclick = () => {
      const on = x.fr.vars ? x.fr.vars.findIndex(w => w.g.some(g => x.fams.includes(g))) : -1;
      const d = Object.assign({}, ADD0, { f: x.fr.id, v: x.fr.vars ? String(Math.max(0, on)) : '', term: x.te ? x.te.id : '', floor: !(/заборон/.test(x.danger) || x.keys.some(k => /іоно/.test(k))), res: ['ідеально', 'успіх', 'спотворення'].includes(lastEm) ? lastEm : 'успіх' });
      fillFromFrag(d);
      if (d.res === 'ідеально') d.hum = 0;
      if (lastEm === 'невдача' || lastEm === 'летальний збій') toast('Останній кидок — ' + lastEm + ': модифікації немає. Форму все одно відкрито, якщо майстер вирішив інакше.', 7000);
      S.shAdd = d; SHOPEN.add('add');
      if (x.st.ch && CH.list.some(y => y.id === x.st.ch)) CH.cur = x.st.ch;
      saveS(); saveCH(); location.hash = '#sheet';
    };
  };
  embDraw = draw;
  $('#emclr').onclick = () => { S.emb = Object.assign({}, EMB0); saveS(); embed(); };
  draw();
}

// ---------- лист персонажа ----------
const STATS = [
  ['СИЛ', 'Сила', 'удари, носіння ваги, ламання'],
  ['СПР', 'Спритність', 'влучність, ухиляння, ініціатива, тиша'],
  ['СТА', 'Статура', "здоров'я, витримка, опір отрутам і модифікаціям"],
  ['ІНТ', 'Інтелект', 'аналіз, техніка, магічні формули, читання Системи'],
  ['ЧУТ', 'Чуття', 'уважність, виживання, інтуїція, природна магія'],
  ['ВОЛ', 'Воля', 'опір страху й впливу на розум, лідерство, контракти, людяність'],
];
const SKILLS = [
  ['Атлетика', 'СИЛ', 'лазіння по Стіні, плавання, боротьба'],
  ['Акробатика', 'СПР', 'рівновага, падіння, вивертання'],
  ['Непомітність', 'СПР', 'сховатися, прокрастися повз монстра'],
  ['Спритність рук', 'СПР', 'замки, кишені, пастки'],
  ['Аналіз', 'ІНТ', 'повідомлення Системи, слабкі місця монстра, логіка аномалій'],
  ['Техніка', 'ІНТ', 'механізми, зброя, ремонт, «злам» терміналів'],
  ['Магознавство', 'ІНТ', 'стихії, ритуали, сигіли, джерела мани'],
  ['Медицина', 'ЧУТ', "перев'язки, отрути, стабілізація; розбирання гуманоїдів"],
  ['Виживання', 'ЧУТ', 'сліди, їжа, орієнтування, добування фрагментів'],
  ['Уважність', 'ЧУТ', 'помітити засідку, пастку, аномалію'],
  ['Інтуїція', 'ЧУТ', 'розпізнати брехню, відчути небезпеку'],
  ['Переконання', 'ВОЛ', 'домовитися, торгуватися'],
  ['Обман', 'ВОЛ', 'брехня, маскування'],
  ['Залякування', 'ВОЛ', 'тиск, погрози'],
];
const SKSRC = { к: 'клас', д: 'до Стіни', р: 'людина', і: 'інше' };
const ARR = [15, 14, 13, 12, 10, 8];
const AVG = { d6: 4, d8: 5, d10: 6, d12: 7 };
const PB = r => r >= 9 ? 6 : r >= 7 ? 5 : r >= 5 ? 4 : r >= 3 ? 3 : 2;
const SKR = r => ['I', 'I', 'II', 'II', 'III', 'III', 'IV', 'IV', 'V', 'V'][r - 1];
const SPARK = r => r >= 9 ? '3d10' : r >= 5 ? '2d10' : '1d10';
const sgn = n => (n < 0 ? '−' : '+') + Math.abs(n);
const d20 = (m, t = '') => `<span class="dice" data-d="d20${m < 0 ? '-' : '+'}${Math.abs(m)}" title="Кинути d20 ${sgn(m)}${t ? ' — ' + esc(t) : ''}">${sgn(m)}</span>`;
const HUMAN = 'rac-lyudyna';
const STATUS = {
  'розхідник': 'Старт. Лише три запити до терміналу: реєстрація, зміна імені, зміна класу. Фрагменти сам не вбудовує: термінал для нього має активувати прохідник.',
  'прохідник': 'Повний доступ до терміналів, квестів і нагород. Десятина: раз на 10 днів убити монстра всередині Стіни.',
  'юстиціар': 'Окрема гілка поруч із прохідником. Квести на порушників і бедствия; десятина — літун раз на 10 днів.',
  'мирний': 'Мирне населення й ті, хто зламав десятину. Квестів і десятини немає, мирне життя повертає людяність.',
};
const HZ = h => h >= 76 ? ['Людина', 'Зміни непомітні або їх легко сховати.', 'z1']
  : h >= 51 ? ['Позначений', 'Мутації видно. Ті, хто боїться монстрів, насторожені: перешкода на Переконання з ними.', 'z2']
  : h === 50 ? ['Нижня планка', 'Звичайні термінали нижче не опускають і більше нічого не вбудовують. Відкривається еволюція.', 'z3']
  : h >= 1 ? ['Бедствие', `Система позначає тебе як загрозу, юстиціари отримують нагороду за тебе. Після кожного довгого відпочинку — рятівний ВОЛ зі СК ${10 + Math.floor((50 - h) / 5)}; провал — сцену тілом керує інстинкт ланцюга.`, 'z4']
  : ['Монстр Стіни', 'Особистості більше немає: персонаж переходить до майстра. Повернути його можна лише великим сюжетним квестом.', 'z5'];
const SOULW = ['Ран немає.', 'Перешкода на рятівні кидки ВОЛ.', 'Кошмари: довгий відпочинок відновлює лише половину енергії.', 'Перешкода на всі перевірки й атаки; під час вбудови Ш −10%.', 'Кожна нова рана знімає ще 1d4 ДР; перешкода на рятівні проти тьми й пустоти.', 'На початку кожної сцени — рятівний ВОЛ зі СК 15, інакше сценою керує те, що тебе поранило.', 'Душа тріскає: ДР −2d10, людяність −1d10, рани опускаються до 3.'];
const EXH = ['Виснаження немає.', 'Перешкода на перевірки.', 'Швидкість удвічі менша.', 'Перешкода на атаки й рятівні кидки.', "Максимум здоров'я удвічі менший.", 'Швидкість 0.', 'Смерть.'];
const ELW = /^(вогонь|холод|вода|вітер|земля|блискавка)$/;
const catKeys = cat => String(cat || '').split(/,\s*/).map(x => {
  const m = /^([^(]+?)\s*(?:\((.*)\))?$/.exec(x.trim());
  if (!m) return '';
  const main = m[1].trim().toLowerCase(), sub = (m[2] || '').trim().toLowerCase();
  return /^елементал/.test(main) && ELW.test(sub) ? `${main} (${sub})` : main;
}).filter(Boolean);
const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const yes = (ok, t) => `<li class="${ok ? 'ok' : 'no'}"><b>${ok ? '✔' : '✘'}</b> ${t}</li>`;

const CH = Object.assign({ list: [], cur: null }, store.get('wall.chars', {}));
const saveCH = () => store.set('wall.chars', CH);
const curCh = () => CH.list.find(c => c.id === CH.cur) || CH.list[0] || null;
const newId = () => 'ch' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const CH0 = () => ({ id: newId(), name: '', player: '', before: '', look: '', status: 'розхідник', smot: false, korr: false, mk: {}, rank: 1, race: HUMAN, hpick: [], cls: '', cls2: '', kz: 0, base: {}, sk: {}, hp: '', en: '', hd: '', armor: 0, shield: 0, defx: 0, enx: 0, hpx: 0, spd: 9, hum: 100, dr: 100, drk: false, sw: 0, exh: 0, rad: 0, cond: '', kills: [], days: 0, mods: [], bag: [], gear: 'Обдерте вбрання; одна річ, знайдена в Місті.', notes: '', guide: true });
for (let i = 0; i < CH.list.length; i++) CH.list[i] = Object.assign(CH0(), CH.list[i]);
const ADD0 = { edit: -1, f: '', v: '', name: '', cat: '', rar: 'звичайний', type: 'тілесна', eff: '', st: '', sn: 1, def: 0, hp: 0, hum: '', term: '', res: 'успіх', apply: true, floor: true, racial: false, ether: false, bag: -1 };
const addState = () => (S.shAdd = Object.assign({}, ADD0, S.shAdd || {}));
const SHOPEN = new Set(['guide']);
let shFocus = null;

function fillFromFrag(d) {
  const fr = ENT.get(d.f);
  if (!fr) return;
  d.name = fr.name; d.cat = fr.cat || ''; d.rar = rarN(fr.rarity || '');
  const v = fr.vars ? fr.vars[+d.v || 0] : null;
  const h = v ? v.h : fr.html.replace(/^[\s\S]*?<div class="sb-m">[\s\S]*?<\/div>/, '').replace(/<\/div>\s*$/, '');
  d.eff = plain(h).replace(/\s+/g, ' ').trim();
  d.type = v ? (/ct-k/.test(v.h) ? 'класова' : 'тілесна') : (fr.mtypes && fr.mtypes.length === 1 ? fr.mtypes[0] : d.type);
  const sm = /\+\s*(\d)\s*(?:до\s+)?(СИЛ|СПР|СТА|ІНТ|ЧУТ|ВОЛ)|(СИЛ|СПР|СТА|ІНТ|ЧУТ|ВОЛ)\s*\+\s*(\d)/.exec(d.eff);
  d.st = sm ? sm[2] || sm[3] : ''; d.sn = sm ? +(sm[1] || sm[4]) : 1;
  const dm = /\+\s*(\d)\s*(?:до\s+)?Захисту/.exec(d.eff);
  d.def = dm ? +dm[1] : 0;
}

function chCalc(c) {
  const ra = ENT.get(c.race) || ENT.get(HUMAN);
  let c1 = ENT.get(c.cls), c2 = ENT.get(c.cls2);
  if (c1 && c1.tierN !== 1) c1 = null;
  if (!c1 || !c2 || c2.tierN !== 2 || c2.base !== c1.name) c2 = null;
  const human = ra.id === HUMAN;
  const rb = {}, mb = {};
  if (human) for (const k of (c.hpick || []).slice(0, 2)) rb[k] = (rb[k] || 0) + 1;
  else for (const m of String(ra.stats).matchAll(/(СИЛ|СПР|СТА|ІНТ|ЧУТ|ВОЛ)\s*\+\s*(\d+)/g)) rb[m[1]] = (rb[m[1]] || 0) + +m[2];
  for (const m of c.mods) if (m.st && +m.sn) mb[m.st] = (mb[m.st] || 0) + +m.sn;
  const cap = human && !+c.kz ? 24 : 30;
  const st = {};
  for (const [k] of STATS) {
    const b = c.base[k] === '' || c.base[k] == null ? null : +c.base[k];
    const raw = (b ?? 10) + (rb[k] || 0) + (mb[k] || 0), v = Math.min(cap, raw);
    st[k] = { b, r: rb[k] || 0, m: mb[k] || 0, raw, v, mod: Math.floor((v - 10) / 2) };
  }
  const r = Math.min(10, Math.max(1, +c.rank || 1)), pb = PB(r);
  const die = c1 ? c1.die : '', dmax = +die.slice(1) || 0, con = st['СТА'].mod;
  const sum = f => c.mods.reduce((a, m) => a + (+m[f] || 0), 0);
  const hpMax = c1 ? Math.max(r, dmax + con + (r - 1) * ((AVG[die] || 0) + con) + sum('hp') + (+c.hpx || 0)) : null;
  const keys = c1 ? (c1.key.match(/СИЛ|СПР|СТА|ІНТ|ЧУТ|ВОЛ/g) || []) : [];
  const keyK = keys.length ? keys.reduce((a, k) => st[k].mod > st[a].mod ? k : a) : '';
  const keyM = keyK ? st[keyK].mod : 0;
  const enMax = c1 ? Math.max(0, 2 * r + keyM + (+c.enx || 0)) : null;
  const defMods = sum('def');
  const def = 10 + st['СПР'].mod + (+c.armor || 0) + (+c.shield || 0) + (+c.defx || 0) + defMods;
  const tier = c2 ? 2 : c1 ? 1 : 0, slotCap = [0, 4, 6][tier];
  const CL = clsLists(c2 || c1);
  const mods = c.mods.map(m => {
    const o = c1 ? listHit(CL.own, m.cat) : '', f = c1 && !o ? listHit(CL.foreign, m.cat) : '';
    const dir = o ? 'own' : f ? 'foreign' : '';
    return { m, dir, slots: m.type === 'класова' && !m.racial ? (dir === 'foreign' ? 2 : 1) : 0 };
  });
  const used = mods.reduce((a, x) => a + x.slots, 0);
  const live = c.mods.filter(m => !m.racial);
  const gmap = new Map();
  for (const m of live) for (const k of catKeys(m.cat)) gmap.set(k, (gmap.get(k) || 0) + 1);
  const genome = [...gmap].map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n || a.k.localeCompare(b.k, 'uk'));
  const ownRace = k => !human && splitL(ra.genome).some(it => catHit(it, k));
  const affRace = k => !!listHit(ra.aff, k);
  const evo = of(['race']).filter(x => x.id !== ra.id && x.id !== HUMAN).map(x => {
    const items = splitL(x.genome);
    const best = items.map(it => ({ it, n: live.filter(m => catHit(it, m.cat)).length })).sort((a, b) => b.n - a.n)[0] || { it: '', n: 0 };
    const dir = !!c1 && items.some(it => listHit(CL.own, it));
    return { x, best, dir, ch: Math.max(0, 90 - 10 * (+c.kz || 0)) + (dir ? 10 : 0) };
  }).sort((a, b) => b.best.n - a.best.n || a.x.name.localeCompare(b.x.name, 'uk'));
  const kills = c.kills.filter(k => !k.fly).length, flyK = c.kills.filter(k => k.fly).length;
  return { ra, c1, c2, human, st, cap, r, pb, die, con, hpMax, keyK, keyM, enMax, def, defMods, tier, slotCap, CL, mods, used, live, genome, ownRace, affRace, evo, kills, flyK, hz: HZ(+c.hum), baseHum: parseInt(ra.base) || 100 };
}

// --- поля ---
const fld = (label, inner, hint = '', cls = '') => `<label class="sf ${cls}"><span>${label}</span>${inner}${hint ? `<small>${hint}</small>` : ''}</label>`;
const inp = (k, v, attrs = '') => `<input data-s="${k}" value="${esc(v ?? '')}" ${attrs}>`;
const num = (k, v, min, max, attrs = '') => `<input type="number" data-s="${k}" data-n value="${esc(v ?? '')}"${min != null ? ` min="${min}"` : ''}${max != null ? ` max="${max}"` : ''} ${attrs}>`;
const txa = (k, v, rows = 2) => `<textarea data-s="${k}" rows="${rows}">${esc(v ?? '')}</textarea>`;
const sel = (k, opts, attrs = '') => `<select data-s="${k}" ${attrs}>${opts}</select>`;
const chk = (k, on, label, val = '') => `<label class="sh-cb"><input type="checkbox" data-s="${k}"${val ? ` value="${esc(val)}"` : ''}${on ? ' checked' : ''}> ${label}</label>`;
const ph = (id, title, why, body, cls = '') => `<section class="panel sh-p ${cls}" id="${id}"><h2>${title}</h2>${why ? `<p class="sub why">${why}</p>` : ''}${body}</section>`;
const box = (label, val, hint = '') => `<div class="sh-box"><span>${label}</span><b>${val}</b>${hint ? `<small>${hint}</small>` : ''}</div>`;

function shBar(c) {
  return `<section class="panel sh-bar">
    <label class="em-f"><span>Персонаж</span><select id="shpick">${CH.list.map(x => opt(x.id, (x.name || 'Без імені') + (x.cls ? ` — ${ENT.get(x.cls)?.name || ''}` : ''), c.id)).join('')}</select></label>
    <div class="sh-btns"><button class="btn sm pri" type="button" data-act="new">+ Новий персонаж</button><button class="btn sm" type="button" data-act="copy">Копія</button><button class="btn sm" type="button" data-act="print">Друк</button><button class="btn sm dng" type="button" data-act="del">Видалити</button></div>
    <details class="sh-io" data-d="io"${SHOPEN.has('io') ? ' open' : ''}><summary>Перенести на інший пристрій</summary>
      <p class="sub">Лист зберігається лише в цьому браузері. Щоб перенести його, скопіюйте текст і на іншому пристрої вставте в це саме поле, потім натисніть «Додати з тексту».</p>
      <textarea id="shjson" rows="3" spellcheck="false">${esc(JSON.stringify(c))}</textarea>
      <p><button class="btn sm" type="button" data-act="copyjson">Скопіювати</button> <button class="btn sm" type="button" data-act="import">Додати з тексту</button></p></details>
  </section>`;
}

function shGuide(c, x) {
  const base = STATS.map(([k]) => c.base[k]).filter(v => v !== '' && v != null).map(Number).sort((a, b) => b - a);
  const arrOk = base.length === 6 && base.join() === ARR.join();
  const cnt = s => Object.values(c.sk).filter(v => v === s).length;
  const steps = [
    [!!(c.name && c.before), 'Ім\'я і ким ти був до Стіни', 'Професія, звичка чи спогад: це зачепить твою особисту лінію (Правила 13).', 'sh-who'],
    [arrOk, 'Характеристики', 'Розподіли 15, 14, 13, 12, 10, 8. Найбільше — у ключову характеристику класу, який хочеш (Правила 2).', 'sh-stats'],
    [!x.human || (c.hpick || []).length === 2, 'Раса', 'На старті всі люди: +1 до двох характеристик і одна додаткова навичка. Людяність 100%.', 'sh-stats'],
    [cnt('д') >= 2 && (!x.human || cnt('р') >= 1), 'Навички', 'Дві навички від того, ким ти був до Стіни, і одна будь-яка від людини.', 'sh-skills'],
    [!!x.c1 && cnt('к') >= (x.c1?.skillN || 3), 'Клас', 'Після сесії 0 майстер запропонує три класи, обереш один на першому терміналі. Тоді візьми навички класу. До того поле лишається порожнім.', 'sh-who'],
    [!!c.gear, 'Спорядження', 'Обдерте вбрання й одна річ, знайдена в Місті. Класовий предмет Система видасть разом із класом.', 'sh-gear'],
  ];
  const done = steps.filter(s => s[0]).length;
  return `<details class="panel sh-guide" data-d="guide"${SHOPEN.has('guide') ? ' open' : ''}><summary><h2>Як створити персонажа</h2><span class="sub">${done} з ${steps.length} кроків</span></summary>
    <ol class="sh-steps">${steps.map(s => `<li class="${s[0] ? 'ok' : ''}"><b>${s[0] ? '✔' : '○'} ${s[1]}.</b> ${s[2]} <button class="lnk" type="button" data-act="goto" data-v="${s[3]}">Перейти</button></li>`).join('')}</ol>
    <p class="sub">Решту лист заповнить сам: статус розхідник, ранг 1, людяність 100%, духовний ресурс 100% (його веде майстер). Кожне число на листі пояснене поруч, а сині числа можна клацнути, щоб кинути d20 із цим бонусом.</p></details>`;
}

function shWho(c, x) {
  const clsOpts = opt('', '— ще немає (обирається на першому терміналі) —', c.cls) + of(['class']).filter(k => k.tierN === 1).map(k => opt(k.id, `${k.name} (${k.die}, ${k.key})`, c.cls)).join('');
  const br = x.c1 ? of(['class']).filter(k => k.tierN === 2 && k.base === x.c1.name) : [];
  const c2Opts = opt('', x.c1 ? '— ще немає —' : '— спершу клас I тиру —', c.cls2) + br.map(k => opt(k.id, k.name, c.cls2)).join('');
  const races = of(['race']);
  const raceOpts = [['rules', 'Правила 8.1'], ['races', 'Документ «Раси»']].map(([d, l]) => `<optgroup label="${l}">${races.filter(r => r.doc === d).map(r => opt(r.id, r.name + (r.id === HUMAN ? ' (старт)' : ` — ${r.genome}`), c.race)).join('')}</optgroup>`).join('');
  return ph('sh-who', 'Хто це', 'Основне про персонажа. Ранг, раса й клас визначають усі числа нижче.', `<div class="sh-grid">
    ${fld('Ім\'я', inp('name', c.name, 'placeholder="Як тебе звуть у Стіні"'))}
    ${fld('Гравець', inp('player', c.player))}
    ${fld('Ким був до Стіни', txa('before', c.before), 'Звідки ти, що вмієш, одна річ чи спогад (Правила 13). Звідси дві навички.', 'w2')}
    ${fld('Зовнішність і мутації', txa('look', c.look), 'Що видно з модифікацій: пір\'я, луска, очі. Від людяності 75 і нижче мутації вже не сховати.', 'w2')}
    ${fld('Статус Системи', sel('status', Object.keys(STATUS).map(s => opt(s, s, c.status)).join('')), esc(STATUS[c.status] || ''))}
    <div class="sf"><span>Надбудови й мітки</span><div class="sh-cbs">${chk('smot', c.smot, 'смотритель')}${chk('korr', c.korr, 'корректор')}${chk('mk.ren', c.mk.ren, 'ренегат')}${chk('mk.por', c.mk.por, 'порушник')}${chk('mk.dez', c.mk.dez, 'дезертир')}${+c.hum < 50 ? '<span class="tagw">бедствие</span>' : ''}</div><small>Смотритель і корректор — нагорода за Вершника й Далахана. ${refA('rules-10-5', 'Правила 10.5')}</small></div>
    ${fld('Ранг (1–10)', `<span class="sh-num"><button class="btn sm" type="button" data-act="rank" data-v="-1" aria-label="Знизити ранг">−</button>${num('rank', c.rank, 1, 10)}<button class="btn sm" type="button" data-act="rank" data-v="1" aria-label="Підвищити ранг">+</button></span>`, `Освоєння ${sgn(x.pb)}, найвищий ранг навичок з фрагментів ${SKR(x.r)}. Ранг підвищує майстер за віхи, не за досвід (${refA('rules-4-1', 'Правила 4.1')}).`)}
    ${fld('Критичні зміни (КЗ)', num('kz', c.kz, 0, 9), 'Скільки еволюцій уже пройдено. Кожна знижує шанс наступної на 10%.')}
    ${fld('Раса', sel('race', raceOpts), `Базова людяність ${x.baseHum}%. ${x.human ? 'Інші раси відкриває еволюція.' : 'Геном: ' + esc(x.ra.genome) + '.'} ${refA(x.ra.id, 'Картка раси')}`, 'w2')}
    ${fld('Клас I тиру', sel('cls', clsOpts), x.c1 ? `Кістка ${x.c1.die}, ключова ${esc(x.c1.key)}, рятівні ${esc(x.c1.saves.join(', '))}. ${refA(x.c1.id, 'Картка класу')}` : 'Майстер пропонує три класи після сесії 0 (Правила 7.1).')}
    ${fld('Клас II тиру', sel('cls2', c2Opts, x.c1 ? '' : 'disabled'), x.c2 ? `Ключ: ${esc(x.c2.key)}. ${refA(x.c2.id, 'Картка класу')}` : 'Перехід з рангу 3: ключ із фрагментів і сумісний термінал (Правила 7.4).')}
  </div>`);
}

function shStats(c, x) {
  const left = ARR.slice();
  for (const [k] of STATS) { const v = c.base[k]; if (v === '' || v == null) continue; const i = left.indexOf(+v); if (i >= 0) left.splice(i, 1); }
  const vals = STATS.map(([k]) => c.base[k]).filter(v => v !== '' && v != null).map(Number);
  const odd = vals.filter(v => !ARR.includes(v));
  const rows = STATS.map(([k, n, w]) => {
    const s = x.st[k], prof = x.c1 && x.c1.saves.includes(k);
    const race = x.human ? chk('hpick', (c.hpick || []).includes(k), '+1', k) : (s.r ? sgn(s.r) : '—');
    return `<tr${x.keyK === k ? ' class="key"' : ''}><th scope="row"><b>${k}</b><small>${n}</small></th>
      <td>${num('base.' + k, c.base[k], 3, 20, 'class="sn" aria-label="' + n + ': база"')}</td><td class="c">${race}</td><td class="c">${s.m ? sgn(s.m) : '—'}</td>
      <td class="c"><b>${s.v}</b>${s.raw > x.cap ? `<small class="no">межа ${x.cap}</small>` : ''}</td><td class="c big">${d20(s.mod, n)}</td>
      <td class="c">${d20(s.mod + (prof ? x.pb : 0), 'рятівний ' + k)}${prof ? ' <span class="pf" title="Клас дає володіння: + Освоєння">✓</span>' : ''}</td><td class="sm wd">${w}</td></tr>`;
  }).join('');
  return ph('sh-stats', 'Характеристики', `Модифікатор = (значення − 10) ÷ 2, униз: 10 дає +0, 14 дає +2, 8 дає −1. Рятівний кидок = модифікатор + Освоєння (${sgn(x.pb)}), якщо клас дає володіння (✓). Окремого підвищення характеристик за ранг немає: сила береться з фрагментів (${refA('rules-2', 'Правила 2')}).`, `
    <div class="tw"><table class="sh-t"><thead><tr><th>Хар.</th><th>База</th><th>Раса</th><th>Моди</th><th>Разом</th><th>Мод.</th><th>Рятівний</th><th class="wd">Для чого</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="sub">${left.length ? `Стандартний набір 15, 14, 13, 12, 10, 8 — ще не розподілено: <b>${left.join(', ')}</b>.` : 'Стандартний набір розподілено.'}${odd.length ? ` <span class="no">Значення ${odd.join(', ')} не з набору: так можна лише з дозволу майстра.</span>` : ''}
    ${x.human ? ` Людина: познач «+1» у двох рядках.` : ` Бонус раси «${esc(x.ra.name)}»: ${esc(x.ra.stats)}.`} Межа: людина — 20, з модифікаціями — 24, раса після еволюції — 30. Зараз межа ${x.cap}.${x.keyK ? ` Ключова характеристика класу підсвічена: від неї енергія й СК навичок.` : ''}</p>`);
}

function shSkills(c, x) {
  const cnt = s => Object.values(c.sk).filter(v => v === s).length;
  const allow = new Set(x.c1 ? x.c1.skills : []);
  const rows = SKILLS.map(([n, k, w]) => {
    const src = c.sk[n] || '', bonus = x.st[k].mod + (src ? x.pb : 0);
    const opts = opt('', '—', src) + Object.entries(SKSRC).filter(([s]) => s !== 'р' || x.human || src === 'р').map(([s, l]) => opt(s, l, src)).join('');
    const warn = src === 'к' && x.c1 && !allow.has(n);
    return `<tr${src ? ' class="on"' : ''}><th scope="row">${n}${allow.has(n) ? ' <span class="pf" title="Є у списку навичок класу">к</span>' : ''}<small>${k}</small></th>
      <td>${sel('sk.' + n, opts, `aria-label="${n}: звідки володіння"`)}${warn ? '<small class="no">не з класу</small>' : ''}</td><td class="c big">${d20(bonus, n)}</td><td class="sm wd">${w}</td></tr>`;
  }).join('');
  const lim = x.c1 ? x.c1.skillN : 3;
  return ph('sh-skills', 'Навички', `Перевірка = d20 + модифікатор характеристики + Освоєння (${sgn(x.pb)}), якщо персонаж володіє навичкою, проти Складності: 10 звичайна, 15 важка, 20 дуже важка (${refA('rules-3', 'Правила 3')}). У колонці «Володіння» вкажи, звідки воно.`, `
    <p class="sh-cnt"><span class="${cnt('д') === 2 ? 'ok' : ''}">До Стіни: ${cnt('д')} з 2</span>${x.human ? `<span class="${cnt('р') === 1 ? 'ok' : ''}">Людина: ${cnt('р')} з 1</span>` : ''}<span class="${x.c1 && cnt('к') === lim ? 'ok' : ''}">Клас: ${cnt('к')} з ${x.c1 ? lim : '—'}</span><span>Інше: ${cnt('і')}</span></p>
    ${x.c1 ? `<p class="sub">Клас «${esc(x.c1.name)}» дає ${lim} на вибір із: ${esc(x.c1.skills.join(', '))} (позначені «к»). «Інше» — від модифікації, предмета чи рішення майстра.</p>` : '<p class="sub">Навички класу з\'являться, коли оберете клас.</p>'}
    <div class="tw"><table class="sh-t"><thead><tr><th>Навичка</th><th>Володіння</th><th>Бонус</th><th class="wd">Для чого</th></tr></thead><tbody>${rows}</tbody></table></div>`);
}

function shFight(c, x) {
  if (!x.c1) return ph('sh-fight', 'Бій і ресурси', '', `<div class="sh-boxes">${box('Захист', x.def, `10 + СПР ${sgn(x.st['СПР'].mod)} + броня й моди`)}${box('Ініціатива', d20(x.st['СПР'].mod, 'ініціатива'), 'd20 + СПР')}${box('Освоєння', sgn(x.pb), 'за рангом')}</div><p class="sub">Здоров'я, енергія й СК навичок рахуються від класу: кістка здоров'я, ключова характеристика. Вони з'являться, коли оберете клас. До того персонаж — розхідник без класу.</p>${shArmor(c)}`);
  const avg = AVG[x.die];
  return ph('sh-fight', 'Бій і ресурси', `Усе тут рахується автоматично з рангу, класу й характеристик (${refA('rules-9', 'Правила 9')}, ${refA('classes-0-1', 'Класи 0.1')}). Поточні значення (здоров'я, енергія, кістки) міняйте під час гри.`, `
    <div class="sh-boxes">
      <div class="sh-box"><span>Здоров'я</span><b>${num('hp', c.hp === '' ? x.hpMax : c.hp, 0, 999, 'class="sn" aria-label="Поточне здоров\'я"')} / ${x.hpMax}</b><small>Ранг 1: максимум ${x.die} (${+x.die.slice(1)}) + СТА ${sgn(x.con)}; кожен наступний ранг: середнє ${avg} + СТА.</small></div>
      <div class="sh-box"><span>Кістки здоров'я</span><b>${num('hd', c.hd === '' ? x.r : c.hd, 0, 10, 'class="sn" aria-label="Кістки здоров\'я"')} / ${x.r} <small>${x.die}</small></b><small>Короткий відпочинок: кидаєш їх, щоб лікуватися. Довгий: усі повертаються.</small></div>
      <div class="sh-box"><span>Енергія (ЕН)</span><b>${num('en', c.en === '' ? x.enMax : c.en, 0, 99, 'class="sn" aria-label="Поточна енергія"')} / ${x.enMax}</b><small>2 × ранг (${2 * x.r}) + ${x.keyK} ${sgn(x.keyM)}${+c.enx ? ` + джерело ${sgn(+c.enx)}` : ''}. Навичка I рангу коштує 1 ЕН, II — 2, III — 4.</small></div>
      ${box('Захист', x.def, `10 + СПР ${sgn(x.st['СПР'].mod)}${+c.armor ? ` + броня ${c.armor}` : ''}${+c.shield ? ` + щит ${c.shield}` : ''}${x.defMods ? ` + моди ${x.defMods}` : ''}${+c.defx ? ` + інше ${c.defx}` : ''}. Атака ворога влучає, якщо кидок ≥ Захисту.`)}
      ${box('Ініціатива', d20(x.st['СПР'].mod, 'ініціатива'), 'd20 + СПР. Хто більше, той ходить першим.')}
      ${box('Освоєння', sgn(x.pb), 'Додається до атак, навичок і рятівних, якими володієш. Росте на рангах 3, 5, 7, 9.')}
      ${box('Атака зброєю', `${d20(x.st['СИЛ'].mod + x.pb, 'атака СИЛ')} / ${d20(x.st['СПР'].mod + x.pb, 'атака СПР')}`, 'd20 + СИЛ (ближній бій) або СПР (дальній, легка зброя) + Освоєння.')}
      ${box('Іскра', `<span class="dice" data-d="${SPARK(x.r)}">${SPARK(x.r)}</span>`, 'Магічний удар без енергії: 1d10 на рангах 1–4, 2d10 на 5–8, 3d10 на 9–10.')}
      ${box('СК навичок', 8 + x.pb + x.keyM, `8 + Освоєння ${sgn(x.pb)} + ${x.keyK} ${sgn(x.keyM)}. Стільки має перекинути ціль твоєї навички.`)}
      ${box('Найвищий ранг навичок', SKR(x.r), 'Навичку вищого рангу з фрагмента можна вжити за +2 ЕН і рятівний СТА зі СК 12.')}
      ${box('Класові слоти', `${x.used} / ${x.slotCap}`, 'Під навички з фрагментів. Тілесні моди слотів не займають.')}
      <div class="sh-box"><span>Швидкість</span><b>${num('spd', c.spd, 0, 60, 'class="sn" aria-label="Швидкість, м"')} м</b><small>Рух за хід. У людини 9 м.</small></div>
    </div>
    ${shArmor(c)}
    <p class="sh-rest"><button class="btn sm" type="button" data-act="short">Короткий відпочинок</button><button class="btn sm" type="button" data-act="long">Довгий відпочинок</button><span class="sub">Короткий (1 год): половина енергії, кістки здоров'я на лікування. Довгий (8 год): усе повністю.</span></p>`);
}
const shArmor = c => `<div class="sh-grid g4">${fld('Броня', num('armor', c.armor, 0, 20), '+ до Захисту')}${fld('Щит', num('shield', c.shield, 0, 5), '+ до Захисту')}${fld('Захист: інше', num('defx', c.defx, -5, 20), 'риса класу, предмет')}${fld('Енергія: джерело', num('enx', c.enx, 0, 20), 'наприклад +2 у Стихійного мага')}${fld("Здоров'я: інше", num('hpx', c.hpx, -50, 200), 'предмет, рішення майстра')}</div>`;

function shClass(c, x) {
  if (!x.c1) return ph('sh-class', 'Клас', '', `<p>Класу ще немає. Кожна людина в Стіні має особистий список класів: Система складає його з того, як людина поводилася. Майстер пропонує три класи після сесії 0, а обираєш ти на першому терміналі, без кидка (${refA('rules-7-1', 'Правила 7.1')}).</p><p>Подивитися всі класи: ${refA('classes-1', 'Класи, розділ 1')} або <a href="#class-list">каталог класів</a>.</p>`);
  const own = uniq(x.CL.own), foreign = uniq(x.CL.foreign);
  const rows = x.c1.ranks.map(([n, h]) => `<tr class="${n <= x.r ? 'got' : n === x.r + 1 ? 'next' : ''}"><td class="c">${n}</td><td>${h}</td><td class="c sm">${n <= x.r ? 'є' : n === x.r + 1 ? 'наступна' : ''}</td></tr>`).join('');
  const f2 = x.c2 ? x.c2.feats.map(([n, h]) => { const got = n === 0 || n <= x.r; return `<tr class="${got ? 'got' : (n > x.r && !x.c2.feats.some(f => f[0] > x.r && f[0] < n)) ? 'next' : ''}"><td class="c">${n === 0 ? 'Перехід' : n}</td><td>${h.replace(/^<strong>(?:Перехід|\d+)\s*—\s*/, '<strong>')}</td><td class="c sm">${got ? 'є' : ''}</td></tr>`; }).join('') : '';
  return ph('sh-class', `Клас: ${esc(x.c1.name)}${x.c2 ? ' → ' + esc(x.c2.name) : ''}`, `Клас дає кістку здоров'я, рятівні, навички, класову рису на кожному ранзі, класові слоти й напрям. ${refA(x.c1.id, 'Повна картка')}${x.c2 ? ' · ' + refA(x.c2.id, 'картка ' + x.c2.name) : ''}`, `
    <ul class="sh-kv"><li><b>Класовий предмет</b> ${esc(x.c1.item)}</li><li><b>Броня</b> ${esc(x.c1.armor)} · <b>зброя</b> ${esc(x.c1.weapons)}</li>
    <li><b>Напрям</b> ${esc(x.c1.dir)}. <span class="ok">Свої:</span> ${esc(own.join(', ') || '—')}. <span class="no">Чужі:</span> ${esc(foreign.join(', ') || '—')}.</li></ul>
    <p class="sub">Свої категорії: шанс вбудови +10%, на парних рангах можна навчитися (підняти класову навичку свого напряму на ранг). Чужі: шанс −10%, спотворення +5%, класова навичка займає два слоти й не росте (${refA('rules-7-5', 'Правила 7.5')}).</p>
    ${x.CL.res.map(r => `<p class="rz"><b>Резонанс ${esc(r[0])}.</b> ${r[1]}</p>`).join('')}
    <h3 class="rh">Риси I тиру за рангами</h3><div class="tw"><table class="sh-t sh-r"><tbody>${rows}</tbody></table></div>
    ${x.c2 ? `<h3 class="rh">Риси II тиру: ${esc(x.c2.name)}</h3><div class="tw"><table class="sh-t sh-r"><tbody>${f2}</tbody></table></div><p class="sub">Усі риси I тиру лишаються й далі ростуть з рангом. Якщо перехід стався пізно, пропущені риси II тиру видаються одразу (${refA('classes-0-3', 'Класи 0.3')}).</p>` : ''}`);
}

function shRace(c, x) {
  return ph('sh-race', `Раса: ${esc(x.ra.name)}`, `Раса дає бонуси характеристик, риси, слабкість і базову людяність. ${x.human ? 'Усі починають людьми; інші раси відкриває еволюція.' : `Після еволюції модифікації стали расовими й більше не важать для людяності.`} ${refA('rules-8', 'Правила 8')}`, `${x.ra.html.replace(/^<div class="ra">/, '<div class="ra sh-ra">')}`);
}

function shHum(c, x) {
  const h = Math.max(0, Math.min(100, +c.hum || 0));
  return ph('sh-hum', 'Людяність', `Ціна сили. Кожна чужа частина тіла забирає трохи тебе. Модифікації знімають людяність за рідкістю фрагмента; на 50% звичайні термінали зупиняються, і відкривається еволюція (${refA('rules-5', 'Правила 5')}).`, `
    <div class="sh-hum"><span class="sh-num"><button class="btn sm" type="button" data-act="hum" data-v="-1">−1</button>${num('hum', c.hum, 0, 100, 'class="sn big" aria-label="Людяність, %"')}<b>%</b><button class="btn sm" type="button" data-act="hum" data-v="1">+1</button></span>
    <div><b class="${x.hz[2]}">${x.hz[0]}</b> — ${x.hz[1]}</div></div>
    <div class="hbar" role="img" aria-label="Людяність ${h}%"><i style="left:${h}%"></i><span style="left:50%">50</span><span style="left:75%">75</span></div>
    <ul class="sh-kv"><li><b>Норма раси</b> ${x.baseHum}%: до неї людяність повертає еволюція й фрагменти розумних істот.</li>
    ${h < 25 ? '<li class="no"><b>Нижче 25.</b> Кожне падіння нижче 25 і смерть із такою людяністю знімають ще й духовний ресурс (Правила 10.2).</li>' : ''}</ul>
    <details data-d="humhow"${SHOPEN.has('humhow') ? ' open' : ''}><summary>Як людяність падає й повертається</summary><ul class="lst2">
      <li><b>Падає:</b> модифікації з фрагментів (за рідкістю: звичайний 1d4, незвичайний 1d6, рідкісний 1d10, епічний 2d8, легендарний 3d8, міфічний 4d10), спотворення, деякі аномалії, магія хаосу й пустоти, смерть і воскресіння.</li>
      <li><b>Дешевше:</b> фрагмент категорії твоєї раси — 0. Якщо вже є 2 моди цієї категорії — наполовину. Спорідненість раси — ще −2. Ідеальна вбудова — 0.</li>
      <li><b>Повертається:</b> еволюція ставить норму нової раси; фрагменти розумних істот +1d10 (не вище норми); мирне життя в Місті +1 за тиждень (не вище 75).</li></ul></details>`);
}

function shNext(c, x) {
  const out = [];
  // ранг
  if (x.r < 10) {
    const n = x.r + 1, li = [];
    if (x.c1) li.push(`Здоров'я +${AVG[x.die] + x.con}: середнє ${x.die} (${AVG[x.die]}) + СТА ${sgn(x.con)}.`, 'Енергія +2.');
    if (PB(n) > x.pb) li.push(`Освоєння ${sgn(x.pb)} → ${sgn(PB(n))}: усі володіння, атаки й СК навичок +1.`);
    if (SKR(n) !== SKR(x.r)) li.push(`Найвищий ранг навичок з фрагментів: ${SKR(x.r)} → ${SKR(n)}.`);
    if (SPARK(n) !== SPARK(x.r)) li.push(`Іскра: ${SPARK(x.r)} → ${SPARK(n)}.`);
    const row = x.c1 && x.c1.ranks.find(rr => rr[0] === n);
    if (row) li.push(`<b>Риса «${esc(x.c1.name)}», ранг ${n}:</b> ${row[1]}`);
    const f2 = x.c2 && x.c2.feats.find(ff => ff[0] === n);
    if (f2) li.push(`<b>Риса «${esc(x.c2.name)}»:</b> ${f2[1]}`);
    if (n % 2 === 0 && x.c1) li.push('Навчання: можна підняти одну класову навичку свого напряму на один ранг навички.');
    if (n === 3 && !x.c2) li.push('Відкривається перехід у клас II тиру.');
    if (n === 6) li.push('Відкриваються класи III тиру (будуть у наступній версії правил).');
    if (!x.c1) li.push('Поки класу немає, ранг майже нічого не дає: здоров\'я, енергію й риси приносить клас.');
    out.push(`<h3 class="rh">Ранг ${n}</h3><ul class="sh-li">${li.map(t => `<li>${t}</li>`).join('')}</ul>
      <p class="sub">Ранг підвищує майстер за віхи: уперше спуститися на новий значущий поверх (1-й, 3-й, 5-й з міазмами, 7-й, 10-й…), пережити загрозу, вищу за силу групи, завершити велику особисту чи сюжетну лінію. Орієнтир: ранги 1–3 — поверхи 0–3, 4–6 — поверхи 4–10, 7–10 — 10–20 і глибше.</p>
      <p><button class="btn sm" type="button" data-act="rank" data-v="1">Майстер дав ранг ${n}: записати</button></p>`);
  } else out.push('<h3 class="rh">Ранг 10</h3><p>Найвищий ранг. Далі ростуть лише модифікації, класи й еволюції.</p>');
  // клас
  if (!x.c1) out.push(`<h3 class="rh">Клас</h3><p>Спершу клас: його обирають на першому терміналі зі списку, який майстер складе після сесії 0.</p>`);
  else if (!x.c2) {
    const br = of(['class']).filter(k => k.tierN === 2 && k.base === x.c1.name);
    const bagHit = key => c.bag.map(b => ENT.get(b.f)).filter(fr => fr && ctoks(fr.cat).some(t => ctoks(key).includes(t))).map(fr => fr.name);
    out.push(`<h3 class="rh">Клас II тиру</h3><ul class="sh-chk">${yes(x.r >= 3, `Ранг 3 або вище (зараз ${x.r})`)}<li><b>•</b> Ключ із фрагментів: потрібні категорії вказані біля кожної гілки. Під час переходу фрагменти витрачаються.</li><li><b>•</b> Сумісний термінал (ідеальна чи покращена сумісність із категорією ключа) або термінал-корректор.</li></ul>
      <ul class="sh-li">${br.map(k => { const hit = bagHit(k.key); return `<li>${refA(k.id, esc(k.name))} — ключ: ${esc(k.key)}.${hit.length ? ` <span class="ok">У рюкзаку можуть підійти: ${esc(hit.join(', '))}.</span>` : ''}</li>`; }).join('')}</ul>
      <p class="sub">Кидок d100: 75% + сумісність, спотворення 10%, летального збою немає. Людяність не знімається (крім ключів, де сказано інакше). Невдача — ключ згорів. Коли перехід вдався, оберіть клас у полі «Клас II тиру» вгорі (${refA('rules-7-4', 'Правила 7.4')}).</p>`);
  } else out.push(`<h3 class="rh">Клас III тиру</h3><p>${x.r >= 6 ? 'Ранг уже дозволяє, але класи III тиру будуть у наступній версії правил.' : `Відкриваються з рангу 6 (зараз ${x.r}). Їх опишуть у наступній версії правил.`}</p>`);
  // еволюція
  const dom = x.genome.filter(g => g.n >= 3), top = x.genome[0];
  const avail = x.evo.filter(e => e.best.n >= 3), near = x.evo.filter(e => e.best.n === 2);
  const lowOk = +c.hum <= 50 || c.korr;
  out.push(`<h3 class="rh">Еволюція в нову расу</h3><ul class="sh-chk">
    ${yes(lowOk, `Людяність 50% або нижче (зараз ${c.hum}%)${c.korr ? ' — корректор може раз на 30 днів і без планки' : ''}`)}
    ${yes(dom.length > 0, dom.length ? `Домінантний геном: ${dom.map(g => `${esc(g.k)} (${g.n})`).join(', ')}` : `Домінантний геном: 3 моди однієї категорії. ${top ? `Найближче: ${esc(top.k)} — ${top.n} з 3` : 'Модів ще немає'}`)}
    <li><b>•</b> Термінал-корректор: у Місті, в Обсерваторії, у лісі на 10-му поверсі, рідко деінде.</li></ul>
    <p>Шанс: 90% − 10% × КЗ (${+c.kz || 0}) = <b>${Math.max(0, 90 - 10 * (+c.kz || 0))}%</b>, ще +10%, якщо раса з напряму твого класу. Спотворення 10%, летального збою немає. Невдача: людяність −1d10, і персонаж стає бедствием.${x.evo.some(e => e.best.n >= 3 && e.ch > 95) ? ' Якщо сума понад 95%: у вбудові Система більше 95% не дає, чи діє це для еволюції, вирішує майстер.' : ''}</p>
    ${avail.length ? `<p><b>Відкриті раси за геномом:</b></p><ul class="sh-li">${avail.map(e => `<li>${refA(e.x.id, esc(e.x.name))} — ${esc(cap1(e.best.it))} (${e.best.n}), шанс ${e.ch}%${e.dir ? ' (напрям класу +10%)' : ''}, норма людяності ${esc(e.x.base)}</li>`).join('')}</ul>` : ''}
    ${near.length ? `<p class="sub"><b>Ще один мод — і відкриються:</b> ${near.map(e => `${refA(e.x.id, esc(e.x.name))} (${esc(cap1(e.best.it))})`).join(', ')}.</p>` : ''}
    <p class="sub">Що дає еволюція: нова раса; моди стають расовими — слоти звільняються, людяність за них більше не рахується, однакові бонуси зливаються; людяність стає нормою нової раси; Система пропонує класи під нову расу; КЗ +1 (${refA('rules-8', 'Правила 8')}).</p>
    <div class="sh-evo"><select id="shevo" aria-label="Раса для еволюції">${(avail.length ? `<optgroup label="Відкриті за геномом">${avail.map(e => opt(e.x.id, e.x.name, '')).join('')}</optgroup>` : '') + `<optgroup label="Усі раси">${of(['race']).filter(r => r.id !== HUMAN && r.id !== x.ra.id).map(r => opt(r.id, r.name, '')).join('')}</optgroup>`}</select>
      <button class="btn sm" type="button" data-act="evo">Еволюція вдалася</button><button class="btn sm dng" type="button" data-act="evofail">Не вдалася: −1d10</button></div>`);
  // статус
  const st = c.status;
  const sl = [];
  if (st === 'розхідник') sl.push(`Прохідник: убити 10 різних видів монстрів Стіни — <b>${x.kills} з 10</b>. Літуни не рахуються; вид, убитий групою, рахується всім. Список — у панелі «Полювання».`, `Юстиціар (інша гілка): 10 різних видів літунів — <b>${x.flyK} з 10</b>.`);
  if (st === 'прохідник') sl.push(`Десятина: днів без полювання — <b>${+c.days || 0}</b>. ${daysTxt(+c.days || 0, false)}`, `Юстиціар: 10 різних видів літунів — <b>${x.flyK} з 10</b>.`, c.smot ? 'Корректор: перемогти Далахана й не стати на його місце.' : 'Смотритель: перемогти Вершника Івенту й не стати ним (потрібен ДР 50+).');
  if (st === 'юстиціар') sl.push(`Десятина юстиціара: днів без літуна — <b>${+c.days || 0}</b>. ${daysTxt(+c.days || 0, true)}`, 'Не сходити з поверхні Стіни довше ніж на 10 днів.');
  if (st === 'мирний') sl.push('Повернутися в прохідники: убити 20 + 1d10 різних видів (майстер кидає таємно). Або піти в юстиціари: 10 видів літунів.');
  out.push(`<h3 class="rh">Статус</h3><ul class="sh-li">${sl.map(t => `<li>${t}</li>`).join('')}</ul>`);
  // слоти
  if (x.c1) out.push(`<h3 class="rh">Класові слоти</h3><p>Зайнято ${x.used} з ${x.slotCap}${x.used > x.slotCap ? ' — <span class="no">більше, ніж дозволяє тир</span>' : `, вільно ${x.slotCap - x.used}`}. Тілесні моди слотів не займають, їх обмежує лише людяність. ${x.tier === 1 ? 'Клас II тиру дасть 6 слотів.' : ''} Після еволюції всі навички з фрагментів стають расовими, і слоти звільняються.</p>`);
  return ph('sh-next', 'Що далі', 'Що дасть наступне покращення і що для нього потрібно. Лист рахує це з того, що вже записано.', out.join(''));
}
const daysTxt = (d, j) => d >= 11 ? `<span class="no">Мітка дезертира: щодня рятівний СТА зі СК ${d}${j ? ' з перешкодою' : ''}; провали накопичуються. Убий ${j ? 'літуна' : 'монстра Стіни'}, щоб зняти.</span>` : d >= 8 ? 'Поклик Стіни: сни, де тонеш у Стіні; довгий відпочинок дає лише половину енергії.' : d >= 5 ? 'Система тимчасово показує тебе «мирним» і не дає нових квестів.' : `Усе гаразд: раз на 10 днів треба вбити ${j ? 'літуна' : 'монстра всередині Стіни'}.`;

function humRule(c, x, d) {
  const dice = (RARB[d.rar] || RARB['звичайний'])[1];
  if (d.res === 'ідеально') return { zero: true, dice, why: 'ідеальна вбудова — людяність не знімається' };
  const keys = catKeys(d.cat);
  if (keys.some(k => x.ownRace(k))) return { zero: true, dice, why: 'категорія твоєї раси — 0 людяності' };
  const have = Math.max(0, ...keys.map(k => (x.genome.find(g => g.k === k) || {}).n || 0)) - (d.edit >= 0 ? 1 : 0);
  const half = have >= 2, aff = keys.some(k => x.affRace(k));
  return { dice, half, aff, why: [`${dice} за рідкість «${d.rar}»`, half ? `наполовину: уже є ${have} моди цієї категорії` : '', aff ? 'спорідненість раси −2' : '', d.res === 'спотворення' ? 'спотворення — повна втрата' : ''].filter(Boolean).join(', ') };
}

function shMods(c, x) {
  const d = addState();
  const rows = x.mods.map(({ m, dir, slots }, i) => {
    const fr = ENT.get(m.f);
    const tags = [m.racial ? '<span class="tg2">расова</span>' : '', m.ether ? '<span class="tg2 e">ефірна</span>' : '', m.res === 'спотворення' ? '<span class="tg2 w">спотворення</span>' : '', dir === 'own' ? '<span class="ok sm">свої</span>' : dir === 'foreign' ? '<span class="no sm">чужі</span>' : ''].join(' ');
    const bon = [m.st && +m.sn ? `${m.st} ${sgn(+m.sn)}` : '', +m.def ? `Захист ${sgn(+m.def)}` : '', +m.hp ? `здоров'я ${sgn(+m.hp)}` : ''].filter(Boolean).join(', ');
    return `<tr><td class="c">${i + 1}</td><td><b>${fr ? refA(fr.id, esc(m.name || fr.name)) : esc(m.name || 'Без назви')}</b> ${tags}<small>${esc(m.eff || '')}</small></td>
      <td class="sm">${esc(m.cat || '—')}<br>${esc(m.rar || '')}</td><td class="c"><span class="ct ${m.type === 'класова' ? 'ct-k' : 'ct-t'}" title="${esc(m.type)}">${m.type === 'класова' ? 'К' : 'Т'}</span></td>
      <td class="sm">${bon || '—'}</td><td class="c">${m.hum === '' || m.hum == null ? '—' : +m.hum ? '−' + m.hum : '0'}</td><td class="c">${slots || '—'}</td>
      <td class="c nw"><button class="lnk" type="button" data-act="editmod" data-v="${i}" title="Змінити">✎</button> <button class="lnk no" type="button" data-act="delmod" data-v="${i}" title="Видалити">×</button></td></tr>`;
  }).join('');
  const hr = humRule(c, x, d);
  const fr = ENT.get(d.f);
  const fopts = opt('', '— свій мод, без фрагмента з каталогу —', d.f) + [...new Set(of(['fragment']).filter(visible).map(e => e.rarity ? rarN(e.rarity) : 'звичайний'))].sort((a, b) => RARS.indexOf(a) - RARS.indexOf(b)).map(r => `<optgroup label="${cap1(r)}">${of(['fragment']).filter(visible).filter(e => rarN(e.rarity || '') === r).sort((a, b) => a.name.localeCompare(b.name, 'uk')).map(e => opt(e.id, `${e.name} — ${e.cat || ''}`, d.f)).join('')}</optgroup>`).join('');
  const vopts = fr && fr.vars ? fr.vars.map((v, i) => opt(i, `${v.g.join(' · ')}: ${plain(v.h).replace(/\s+/g, ' ').trim().slice(0, 70)}…`, d.v)).join('') : '';
  const aopt = (k, list, v) => `<select data-a="${k}">${list.map(o => Array.isArray(o) ? opt(o[0], o[1], v) : opt(o, o, v)).join('')}</select>`;
  const ai = (k, v, attrs = '') => `<input data-a="${k}" value="${esc(v ?? '')}" ${attrs}>`;
  const terms = of(['terminal']).filter(visible).sort((a, b) => a.name.localeCompare(b.name, 'uk'));
  const form = `<details class="sh-add" data-d="add"${SHOPEN.has('add') ? ' open' : ''}><summary>${d.edit >= 0 ? `Змінити модифікацію №${d.edit + 1}` : '+ Додати модифікацію'}</summary>
    <p class="sub">Оберіть фрагмент: назва, категорія, рідкість і ефект підставляться самі. Шанс і варіанти терміналу зручно порахувати у ${'<a href="#embed">Вбудові</a>'}, звідти кнопка «Записати в лист» відкриє цю форму вже заповненою.</p>
    <div class="sh-grid">
      ${fld('Фрагмент', `<select data-a="f">${fopts}</select>`, '', 'w2')}
      ${vopts ? fld('Варіант (родина терміналу)', `<select data-a="v">${vopts}</select>`, 'Термінал пропонує варіант своєї родини (Резонанс 1).', 'w2') : ''}
      ${fld('Назва модифікації', ai('name', d.name))}
      ${fld('Категорія', ai('cat', d.cat, 'list="shcats"'), 'Від неї геном і «свої/чужі».')}
      ${fld('Рідкість', aopt('rar', RARS, d.rar))}
      ${fld('Тип', aopt('type', [['тілесна', 'тілесна (Т): тіло, без слота'], ['класова', 'класова (К): навичка, займає слот']], d.type))}
      ${fld('Що дає', `<textarea data-a="eff" rows="2">${esc(d.eff)}</textarea>`, '', 'w2')}
      ${fld('Бонус характеристики', `<span class="sh-pair">${aopt('st', [['', '—'], ...STATS.map(s => [s[0], s[0]])], d.st)}<input type="number" data-a="sn" value="${esc(d.sn)}" min="-5" max="5" aria-label="Скільки"></span>`, 'Додається до колонки «Моди».')}
      ${fld('Бонус Захисту', `<input type="number" data-a="def" value="${esc(d.def)}" min="-5" max="10">`)}
      ${fld("Бонус здоров'я", `<input type="number" data-a="hp" value="${esc(d.hp)}" min="-50" max="100">`)}
      ${fld('Термінал', `<select data-a="term">${opt('', '—', d.term)}${terms.map(t => opt(t.id, t.name, d.term)).join('')}</select>`)}
      ${fld('Результат d100', aopt('res', ['ідеально', 'успіх', 'спотворення'], d.res), 'Невдача й летальний збій мод не дають.')}
      ${fld('Втрата людяності', `<span class="sh-pair"><input type="number" data-a="hum" value="${esc(d.hum)}" min="0" max="60" aria-label="Втрата людяності">${hr.zero ? '' : '<button class="btn sm" type="button" data-act="rollhum">Кинути</button>'}</span>`, hr.zero ? `0: ${hr.why}.` : `Кидок: ${hr.why}.`)}
      <div class="sf w2"><span>Позначки</span><div class="sh-cbs">
        <label class="sh-cb"><input type="checkbox" data-a="apply"${d.apply ? ' checked' : ''}${d.edit >= 0 ? ' disabled' : ''}> списати людяність зараз</label>
        <label class="sh-cb"><input type="checkbox" data-a="floor"${d.floor ? ' checked' : ''}> звичайний термінал: не нижче 50</label>
        <label class="sh-cb"><input type="checkbox" data-a="ether"${d.ether ? ' checked' : ''}> ефірна (у душі)</label>
        <label class="sh-cb"><input type="checkbox" data-a="racial"${d.racial ? ' checked' : ''}> уже расова</label></div>
        <small>Іонітські й заборонені термінали нижню планку ігнорують. Ефірну модифікацію не стирає еволюція, а одна переживає смерть.</small></div>
    </div>
    <p><button class="btn pri sm" type="button" data-act="addmod">${d.edit >= 0 ? 'Зберегти зміни' : 'Додати в лист'}</button> <button class="btn sm" type="button" data-act="clradd">Очистити форму</button></p>
    <datalist id="shcats">${uniq(of(['fragment']).map(e => e.cat)).map(v => `<option value="${esc(v)}">`).join('')}</datalist></details>`;
  const gen = x.genome.length ? `<div class="tw"><table class="sh-t"><thead><tr><th>Категорія</th><th>Модів</th><th>Наступний мод цієї категорії</th><th>Клас</th></tr></thead><tbody>${x.genome.map(g => {
    const zero = x.ownRace(g.k), half = g.n >= 2, aff = x.affRace(g.k);
    const dir = x.c1 ? (listHit(x.CL.own, g.k) ? '<span class="ok">свої: Ш +10%</span>' : listHit(x.CL.foreign, g.k) ? '<span class="no">чужі: Ш −10%</span>' : 'нейтрально') : '—';
    return `<tr${g.n >= 3 ? ' class="got"' : ''}><td>${esc(cap1(g.k))}${g.n >= 3 ? ' <b class="ok">домінантний</b>' : ''}</td><td class="c">${g.n}${g.n < 3 ? ' з 3' : ''}</td><td class="sm">${zero ? '0 людяності (раса)' : half ? 'половина людяності' : 'повна втрата'}${aff ? ', −2 спорідненість' : ''}; шанс +${Math.min(15, 5 * g.n)}% за наявні моди</td><td class="sm">${dir}</td></tr>`;
  }).join('')}</tbody></table></div>` : '<p class="sub">Модів після останньої еволюції ще немає.</p>';
  const totH = c.mods.filter(m => !m.racial).reduce((a, m) => a + (+m.hum || 0), 0);
  return ph('sh-mods', 'Модифікації', `Усе, що вбудовано з фрагментів. Тілесна (Т) змінює тіло й слотів не займає; класова (К) — навичка за енергію, займає класовий слот (чужа категорія — два). Бонуси модів самі додаються до характеристик, Захисту й здоров'я (${refA('rules-6', 'Правила 6')}).`, `
    ${c.mods.length ? `<div class="tw"><table class="sh-t sh-m"><thead><tr><th>№</th><th>Модифікація</th><th>Категорія</th><th>Тип</th><th>Бонус</th><th>Людяність</th><th>Слоти</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="sub">Модів: ${c.mods.length} (расових ${c.mods.filter(m => m.racial).length}). Класові слоти: ${x.used} з ${x.slotCap || '—'}. Людяність, знята модами після останньої еволюції: ${totH}.</p>` : '<p>Модифікацій ще немає. Розхідник сам не вбудовує: потрібен статус прохідника або прохідник, який активує термінал.</p>'}
    ${form}
    <h3 class="rh">Геном</h3><p class="sub">Моди після останньої еволюції за категоріями. 3 моди однієї категорії — домінантний геном, він відкриває раси для еволюції. Що більше модів категорії, то легше наступний: +5% шансу за кожен (до +15%) і половина людяності з третього.</p>${gen}`);
}

function shBag(c) {
  const items = c.bag.map((b, i) => { const fr = ENT.get(b.f); return fr ? `<li>${refA(fr.id, esc(fr.name))} <small>${esc(fr.cat || '')}, ${esc(fr.rarity || '')}</small><span class="nw"><button class="btn sm" type="button" data-act="bagemb" data-v="${i}">Вбудувати</button> <button class="btn sm" type="button" data-act="bagcalc" data-v="${i}">Порахувати шанс</button> <button class="lnk no" type="button" data-act="bagdel" data-v="${i}" title="Прибрати">×</button></span></li>` : ''; }).join('');
  const fopts = opt('', '— оберіть фрагмент —', '') + of(['fragment']).filter(visible).sort((a, b) => a.name.localeCompare(b.name, 'uk')).map(e => opt(e.id, `${e.name} — ${e.cat || ''}, ${e.rarity || ''}`, '')).join('');
  return ph('sh-bag', 'Рюкзак: фрагменти', 'Фрагменти, які ще не вбудовані: для модифікацій і для ключа класу II тиру. Фрагмент не псується, його береже Система; псуються лише матеріали тіла за добу (Правила 6.1).', `
    ${items ? `<ul class="sh-bag">${items}</ul>` : '<p class="sub">Порожньо.</p>'}
    <div class="sh-evo"><select id="shbagf" aria-label="Фрагмент у рюкзак">${fopts}</select><button class="btn sm" type="button" data-act="bagadd">Покласти</button></div>`);
}

function shSoul(c) {
  const sw = Math.max(0, Math.min(6, +c.sw || 0)), ex = Math.max(0, Math.min(6, +c.exh || 0)), rad = +c.rad || 0;
  const dr = +c.dr;
  const drTxt = dr >= 90 ? 'Міцна душа: перевага на рятівні проти ілюзій і контролю розуму.' : dr >= 50 ? 'Звичайна душа. Доступні службові статуси; після смерті — переродження у своєму секторі.' : dr >= 1 ? 'Слабка душа: перешкода на рятівні проти контролю розуму; після смерті — сусідній сектор.' : 'Душі прохідника немає: після смерті Стіна відродить монстром.';
  return ph('sh-soul', 'Душа й стан', `Людяність — це тіло й розум, а духовний ресурс (ДР) — душа. Гравець дізнається ДР лише запитом на терміналі, доти його веде майстер (${refA('rules-10-2', 'Правила 10.2')}).`, `
    <div class="sh-grid">
      ${fld('Духовний ресурс, %', num('dr', c.dr, 0, 150), c.drk ? esc(drTxt) : 'Таємне число: на старті 100% у тих, хто прийшов із Землі.')}
      <div class="sf"><span>&nbsp;</span>${chk('drk', c.drk, 'гравець уже знає свій ДР')}</div>
      ${fld('Рани душі (0–6)', num('sw', c.sw, 0, 6), SOULW.slice(1, sw + 1).map((t, i) => `${i + 1}: ${t}`).join(' ') || SOULW[0])}
      ${fld('Виснаження (0–6)', num('exh', c.exh, 0, 6), EXH.slice(1, ex + 1).map((t, i) => `${i + 1}: ${t}`).join(' ') || EXH[0])}
      ${fld('Радіація', num('rad', c.rad, 0, 30), rad >= 25 ? '<span class="no">25 — смерть.</span>' : rad >= 10 ? "Щодня −1d6 максимального здоров'я; від 5 — перешкода на кидки СТА." : rad >= 5 ? 'Перешкода на кидки СТА.' : 'Накопичується. 5 — перешкода на СТА, 10 — втрата здоров\'я щодня, 25 — смерть. Магія не лікує.')}
      ${fld('Стани', txa('cond', c.cond, 2), 'Отруєний, наляканий, кровотеча, горіння… (Правила 9.5)')}
    </div>
    <p class="sub">Рани душі лікує довгий відпочинок у безпечній зоні (−1), навички й зілля з тіл духів та ангелоїдів. Смерть їх не лікує (${refA('rules-10-3', 'Правила 10.3')}).</p>`);
}

function shHunt(c, x) {
  const chips = c.kills.map((k, i) => `<li class="${k.fly ? 'fly' : ''}"><span>${esc(k.n)}</span><button class="lnk" type="button" data-act="killfly" data-v="${i}" title="Літун: рахується для юстиціара, не для прохідника">${k.fly ? 'літун' : 'монстр'}</button><button class="lnk no" type="button" data-act="killdel" data-v="${i}" title="Прибрати">×</button></li>`).join('');
  const names = uniq(of(['monster', 'creature']).filter(visible).map(e => e.name));
  return ph('sh-hunt', 'Полювання й десятина', `Система веде список убитих видів і лічильник днів без полювання. Від них залежать статуси (${refA('rules-10-5', 'Правила 10.5')}).`, `
    <p class="sh-cnt"><span class="${x.kills >= 10 ? 'ok' : ''}">Видів монстрів: ${x.kills}</span><span class="${x.flyK >= 10 ? 'ok' : ''}">Видів літунів: ${x.flyK}</span></p>
    ${chips ? `<ul class="sh-kills">${chips}</ul>` : '<p class="sub">Ще нікого.</p>'}
    <div class="sh-evo"><input id="shkill" list="shmon" placeholder="Вид, наприклад «Слайм»" aria-label="Убитий вид"><button class="btn sm" type="button" data-act="killadd">Додати вид</button></div>
    <datalist id="shmon">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <div class="sh-grid">${fld('Днів без полювання', num('days', c.days, 0, 60), daysTxt(+c.days || 0, c.status === 'юстиціар'))}</div>`);
}

function shGear(c, x) {
  return ph('sh-gear', 'Спорядження й нотатки', '', `<div class="sh-grid">
    ${x.c1 ? `<div class="sf w2"><span>Класовий предмет</span><p>${esc(x.c1.item)} <small class="sub">— Система видає разом із класом, звичайної рідкості.</small></p></div>` : ''}
    ${fld('Спорядження', txa('gear', c.gear, 4), 'Зброя, броня, зілля, матеріали тіл для крафту.', 'w2')}
    ${fld('Нотатки', txa('notes', c.notes, 4), 'Квести, борги, НПС, підказки майстра.', 'w2')}</div>`);
}

function shHtml(c) {
  const x = chCalc(c);
  return `${shBar(c)}${shGuide(c, x)}<div class="sh-cols"><div>${shWho(c, x)}${shStats(c, x)}${shSkills(c, x)}${shFight(c, x)}${shClass(c, x)}${shRace(c, x)}</div><div>${shHum(c, x)}${shNext(c, x)}${shMods(c, x)}${shBag(c)}${shSoul(c)}${shHunt(c, x)}${shGear(c, x)}</div></div>`;
}
const shEmpty = () => `<section class="panel"><h2>Лист персонажа</h2>
  <p>Тут можна створити персонажа й вести його всю гру: характеристики, навички, клас і расу, модифікації з фрагментів, людяність і душу. Лист сам рахує бонуси, здоров'я, енергію й Захист і пояснює кожне число. Окремий блок «Що далі» показує, що дасть наступний ранг, коли відкриється клас II тиру й що потрібно для еволюції.</p>
  <p>Лист зберігається в цьому браузері. Можна вести кількох персонажів і переносити їх на інший пристрій.</p>
  <p><button class="btn pri" type="button" data-act="new">Створити персонажа</button></p>
  <details data-d="io0"><summary>Додати з тексту (перенесений лист)</summary><textarea id="shjson" rows="3" spellcheck="false"></textarea><p><button class="btn sm" type="button" data-act="import">Додати з тексту</button></p></details></section>`;

function shDraw() {
  const box = $('#sh');
  if (!box) return;
  const c = curCh();
  if (c && CH.cur !== c.id) { CH.cur = c.id; saveCH(); }
  box.innerHTML = c ? shHtml(c) : shEmpty();
  enhance(box);
  const key = shFocus;
  if (key) {
    const [t, k, v] = key.split('|');
    const el = t === 's' ? $$(`[data-s]`, box).find(e => e.dataset.s === k && (!v || e.value === v)) : t === 'a' ? $$('[data-a]', box).find(e => e.dataset.a === k) : document.getElementById(k);
    if (el) el.focus({ preventScroll: true });
  }
}
let shTimer = null;
const shLater = () => { clearTimeout(shTimer); shTimer = setTimeout(shDraw, 0); };
function setPath(o, path, v) { const ks = path.split('.'); let t = o; for (const k of ks.slice(0, -1)) t = t[k] = t[k] && typeof t[k] === 'object' ? t[k] : {}; t[ks[ks.length - 1]] = v; }
view.addEventListener('focusin', ev => {
  if (mode !== 'sheet') return;
  const t = ev.target;
  shFocus = t.dataset.s ? `s|${t.dataset.s}|${t.type === 'checkbox' ? t.value : ''}` : t.dataset.a ? `a|${t.dataset.a}` : t.id ? `id|${t.id}` : null;
});
view.addEventListener('toggle', ev => { const d = ev.target; if (mode === 'sheet' && d.dataset && d.dataset.d) { if (d.open) SHOPEN.add(d.dataset.d); else SHOPEN.delete(d.dataset.d); } }, true);
view.addEventListener('change', ev => {
  if (mode !== 'sheet') return;
  const t = ev.target, c = curCh();
  if (t.id === 'shpick') { CH.cur = t.value; saveCH(); S.shAdd = null; return shLater(); }
  if (!c) return;
  if (t.dataset.s) {
    const k = t.dataset.s;
    if (k === 'hpick') { let a = (c.hpick || []).filter(s => s !== t.value); if (t.checked) a = [...a, t.value].slice(-2); c.hpick = a; }
    else setPath(c, k, t.type === 'checkbox' ? t.checked : 'n' in t.dataset ? (t.value === '' ? '' : +t.value) : t.value);
    if (k === 'cls') { c.cls2 = ''; const cl = ENT.get(c.cls); for (const [n, s] of Object.entries(c.sk)) if (s === 'к' && !(cl && cl.skills.includes(n))) delete c.sk[n]; }
    if (k === 'rank') c.rank = Math.min(10, Math.max(1, +c.rank || 1));
    if (k === 'hum') c.hum = Math.min(100, Math.max(0, +c.hum || 0));
    if (k.startsWith('sk.') && !t.value) delete c.sk[k.slice(3)];
    saveCH(); return shLater();
  }
  if (t.dataset.a) {
    const d = addState(), k = t.dataset.a;
    d[k] = t.type === 'checkbox' ? t.checked : t.value;
    if (k === 'f') { d.v = ENT.get(d.f)?.vars ? '0' : ''; if (d.f) fillFromFrag(d); }
    if (k === 'v') fillFromFrag(d);
    if (k === 'res' && d.res === 'ідеально') d.hum = 0;
    saveS(); return shLater();
  }
});
view.addEventListener('click', ev => {
  if (mode !== 'sheet') return;
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const a = b.dataset.act, v = b.dataset.v, c = curCh();
  const done = () => { saveCH(); shDraw(); };
  if (a === 'new') { const n = CH0(); CH.list.push(n); CH.cur = n.id; SHOPEN.add('guide'); done(); $('#sh-who input[data-s="name"]')?.focus(); return; }
  if (a === 'import') {
    try {
      const j = JSON.parse($('#shjson').value);
      const arr = Array.isArray(j) ? j : j.list ? j.list : [j];
      for (const o of arr) { if (!o || typeof o !== 'object') continue; const n = Object.assign(CH0(), o, { id: newId() }); CH.list.push(n); CH.cur = n.id; }
      toast(`Додано персонажів: ${arr.length}.`); done();
    } catch (e) { toast('Не вдалося прочитати текст. Скопіюйте його повністю, з дужками { }.'); }
    return;
  }
  if (!c) return;
  if (a === 'copy') { const n = Object.assign(JSON.parse(JSON.stringify(c)), { id: newId(), name: (c.name || 'Без імені') + ' (копія)' }); CH.list.push(n); CH.cur = n.id; return done(); }
  if (a === 'del') { if (!confirm(`Видалити лист «${c.name || 'Без імені'}»? Відновити його не вийде.`)) return; CH.list = CH.list.filter(x => x.id !== c.id); CH.cur = CH.list[0]?.id || null; return done(); }
  if (a === 'print') { SHOPEN.delete('io'); shDraw(); return setTimeout(() => print(), 50); }
  if (a === 'copyjson') { const t = $('#shjson'); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(() => toast('Скопійовано.'), () => { document.execCommand('copy'); toast('Скопійовано.'); }); return; }
  if (a === 'goto') { const el = document.getElementById(v); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); $('input, select, textarea', el)?.focus({ preventScroll: true }); } return; }
  if (a === 'rank') { c.rank = Math.min(10, Math.max(1, (+c.rank || 1) + +v)); if (+v > 0) toast(`Ранг ${c.rank}. Подивіться «Що далі»: там нова риса класу.`); return done(); }
  if (a === 'hum') { c.hum = Math.min(100, Math.max(0, (+c.hum || 0) + +v)); return done(); }
  if (a === 'short') { const x = chCalc(c); const en = c.en === '' ? x.enMax : +c.en; c.en = Math.min(x.enMax, en + Math.ceil(x.enMax / 2)); toast('Короткий відпочинок: повернулася половина енергії. Кістки здоров\'я кидайте окремо й зменшуйте їх лічильник.'); return done(); }
  if (a === 'long') { const x = chCalc(c); c.hp = x.hpMax; c.en = x.enMax; c.hd = x.r; toast('Довгий відпочинок: здоров\'я, енергія й кістки здоров\'я повні.'); return done(); }
  if (a === 'rollhum') { const d = addState(), x = chCalc(c), hr = humRule(c, x, d); const r0 = roll(hr.dice); let n = r0.t; if (hr.half) n = Math.floor(n / 2); if (hr.aff) n = Math.max(0, n - 2); d.hum = n; saveS(); showRoll({ e: `${hr.dice} людяність`, t: n, d: `${r0.d}${hr.half ? ' ÷ 2' : ''}${hr.aff ? ' − 2' : ''}` }); return shDraw(); }
  if (a === 'addmod') {
    const d = addState();
    if (!d.name && !d.f) return toast('Оберіть фрагмент або впишіть назву модифікації.');
    const m = { f: d.f, name: d.name, cat: d.cat, rar: d.rar, type: d.type, eff: d.eff, st: d.st, sn: +d.sn || 0, def: +d.def || 0, hp: +d.hp || 0, hum: d.hum === '' ? '' : +d.hum, term: d.term, res: d.res, racial: !!d.racial, ether: !!d.ether, v: d.v };
    let msg = '';
    if (d.edit >= 0 && c.mods[d.edit]) { c.mods[d.edit] = m; msg = 'Модифікацію змінено.'; }
    else {
      c.mods.push(m);
      if (d.bag >= 0 && c.bag[d.bag] && c.bag[d.bag].f === d.f) c.bag.splice(d.bag, 1);
      if (d.apply && +m.hum) {
        const was = +c.hum; let nh = was - m.hum;
        if (d.floor && nh < 50) { nh = Math.min(was, 50); if (was > 50) msg = ' Термінал: «Досягнуто нижньої межі» — людяність зупинилась на 50.'; else msg = ' Увага: звичайний термінал при людяності 50 і нижче вже не вбудовує — потрібна еволюція або іонітський термінал.'; }
        c.hum = nh; msg = `Додано. Людяність ${was} → ${nh}.` + msg;
      } else msg = 'Модифікацію додано.';
    }
    S.shAdd = null; SHOPEN.delete('add'); saveS(); toast(msg, 7000); return done();
  }
  if (a === 'clradd') { S.shAdd = null; saveS(); return shDraw(); }
  if (a === 'editmod') { const m = c.mods[+v]; S.shAdd = Object.assign({}, ADD0, m, { edit: +v, apply: false, floor: true, v: m.v ?? '' }); SHOPEN.add('add'); saveS(); shDraw(); $('#sh-mods .sh-add')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (a === 'delmod') { const m = c.mods[+v]; if (!confirm(`Прибрати модифікацію «${m.name || 'без назви'}» з листа? Людяність це не поверне.`)) return; c.mods.splice(+v, 1); return done(); }
  if (a === 'evo') {
    const id = $('#shevo')?.value, r = ENT.get(id);
    if (!r) return;
    const base = parseInt(r.base) || 70;
    if (!confirm(`Записати еволюцію в «${r.name}»? Людяність стане ${base}%, усі ${c.mods.filter(m => !m.racial && !m.ether).length} модифікацій стануть расовими, КЗ +1. Клас лишається, поки ви його не зміните.`)) return;
    c.race = id; c.hum = base; c.kz = (+c.kz || 0) + 1; c.hpick = [];
    for (const m of c.mods) if (!m.ether) m.racial = true;
    toast(`Еволюція: тепер ${r.name}. Система пропонує класи під нову расу — якщо змінюєте клас, оберіть його вгорі.`, 8000); return done();
  }
  if (a === 'evofail') { const r0 = roll('1d10'); const was = +c.hum; c.hum = Math.max(0, was - r0.t); showRoll({ e: '1d10 невдала еволюція', t: r0.t, d: r0.d }); toast(`Еволюція не вдалася: людяність ${was} → ${c.hum}.${c.hum < 50 ? ' Тепер це бедствие.' : ''}`, 8000); return done(); }
  if (a === 'bagadd') { const f = $('#shbagf')?.value; if (!f) return; c.bag.push({ f }); return done(); }
  if (a === 'bagdel') { c.bag.splice(+v, 1); return done(); }
  if (a === 'bagemb') { const f = c.bag[+v].f; S.shAdd = Object.assign({}, ADD0, { f, v: ENT.get(f)?.vars ? '0' : '', bag: +v }); fillFromFrag(S.shAdd); SHOPEN.add('add'); saveS(); shDraw(); $('#sh-mods .sh-add')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (a === 'bagcalc') { const f = c.bag[+v].f; S.emb = Object.assign({}, EMB0, S.emb || {}, { f, rar: '', ch: c.id, c: c.cls2 || c.cls || '', r: c.race }); saveS(); location.hash = '#embed'; return; }
  if (a === 'killadd') { const n = ($('#shkill')?.value || '').trim(); if (!n) return; if (c.kills.some(k => k.n.toLowerCase() === n.toLowerCase())) return toast('Цей вид уже є в списку.'); const m = W.ents.find(e => (e.kind === 'monster' || e.kind === 'creature') && e.name === n); const fly = /літун/i.test(n) || !!(m && /літун/i.test(`${m.fragCat || ''} ${m.cat || ''} ${m.frag || ''}`)); c.kills.push({ n, fly }); shFocus = 'id|shkill'; return done(); }
  if (a === 'killfly') { c.kills[+v].fly = !c.kills[+v].fly; return done(); }
  if (a === 'killdel') { c.kills.splice(+v, 1); return done(); }
});
function sheet() {
  page('<div class="wrap sh" id="sh"></div>', 'Лист персонажа', 'Створіть персонажа й ведіть його: числа рахуються самі, кожне пояснене, а «Що далі» показує наступне покращення.', 'pl', 'sheet');
  shFocus = null;
  shDraw();
}

// ---------- маршрутизація ----------
function route() {
  hidePop(); closeDD();
  const h = decodeURIComponent(location.hash.slice(1)) || 'home';
  if (h === 'home') return home();
  if (LISTS[h]) return listPage(h, null);
  if (ENT.has(h)) { const e = ENT.get(h); const id = e.same || h; return listPage(KCAT[ENT.get(id).kind], id); }
  const m = /^floor-(\d+)$/.exec(h);
  if (m) return floor(+m[1]);
  if (h === 'floors') return floors();
  if (h === 'books') return books();
  if (h === 'help') return help();
  if (h === 'embed') return embed();
  if (h === 'sheet') return sheet();
  if (h.startsWith('embed:')) {
    const e = ENT.get(h.slice(6)); embState();
    if (e?.kind === 'fragment') { S.emb.f = e.id; S.emb.rar = ''; } else if (e?.kind === 'terminal') S.emb.t = e.id; else if (e?.kind === 'class') S.emb.c = e.id; else if (e?.kind === 'race') S.emb.r = e.id;
    saveS(); history.replaceState(null, '', '#embed'); return embed();
  }
  if (h === 'tools') return S.gm ? tools() : gmOnly('Майстерня');
  if (h === 'adventures') return S.gm ? adventures() : gmOnly('Пригоди');
  if (DOC.has(h)) return book(h, null);
  if (SEC.has(h)) return book(SEC.get(h).doc, h);
  home();
}
addEventListener('hashchange', route);
$('#built').textContent = `Зібрано ${W.built}.`;
applyS();
route();
}
}
