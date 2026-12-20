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
      <section class="hg pl"><h2>Гравцям</h2><div class="tiles">${tile('#class-list', 'Класи', 'classes')}${tile('#race-list', 'Раси', 'races')}${tile('#fragment-list', 'Фрагменти й моди', 'frag')}${tile('#embed', 'Вбудова', 'embed')}</div></section>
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
const EMB0 = { f: '', t: '', c: '', r: '', cb: '', rb: '', cpo: '', rar: '', cat: 0, mods: 0, b1: 'біо', b2: '', dg: 'звичайний', age: '' };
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
  if (+st.mods) parts.push([`Моди цієї категорії вже є: ${st.mods}`, Math.min(15, 5 * st.mods)]);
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
  const loss = RARB[rar][1] + (rdir === 'aff' ? ' − 2' : '');
  return { st, fr, te, cl, ra, cat, rar, keys, fams, danger, age, paradox, cmp, cmpRow, cmpWhy, cdir, cwhy, rdir, rwhy, CL, parts, sh, C, L, ideal, failTo, loss, notes };
}
const pad2 = n => n >= 100 ? '00' : String(n).padStart(2, '0');
const rng = (a, b) => a > b ? '—' : a === b ? pad2(a) : `${pad2(a)}–${pad2(b)}`;
function embOut(x) {
  if (!x.fr) return '<div class="empty">Оберіть фрагмент, щоб порахувати шанс.</div>';
  if (x.cmpRow[2] == null) return `<div class="em-bad"><b>Термінал відмовляє.</b> Категорія «${esc(x.cat)}» для нього несумісна (${esc(x.cmpWhy)}). Шукайте інший термінал або змініть сумісність вручну.</div>`;
  const out = [];
  out.push(`<div class="em-big"><div><b>${x.sh}%</b><span>Ш — шанс успіху</span></div><div><b>${x.C}%</b><span>С — спотворення</span></div><div><b>${x.L}%</b><span>Л — летальний збій</span></div><div><b><span class="dice" data-d="${esc(x.loss.replace(' − ', '-'))}" title="Кинути">${esc(x.loss)}</span></b><span>втрата людяності</span></div></div>`);
  out.push(`<table class="em-d"><tr><th>d100</th><th>Результат</th></tr>
    <tr class="o-i"><td>${rng(1, x.ideal)}</td><td>Ідеальна вбудова: мод працює, людяність не знімається</td></tr>
    <tr class="o-s"><td>${rng(x.ideal + 1, x.sh)}</td><td>Успіх: мод працює, знімається людяність</td></tr>
    <tr class="o-f"><td>${rng(x.sh + 1, x.failTo)}</td><td>Невдача: фрагмент згорів, тіло не змінилося</td></tr>
    <tr class="o-c"><td>${rng(x.failTo + 1, 100 - x.L)}</td><td>Спотворення: мод з викривленням (Правила 6.4), повна втрата людяності</td></tr>
    <tr class="o-l"><td>${rng(101 - x.L, 100)}</td><td>Летальний збій (Правила 6.5)</td></tr></table>
    <p><button class="btn pri" type="button" id="emroll">Кинути d100</button> <span id="emres" class="em-res"></span></p>`);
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
  if (k === 'f') S.emb.rar = '';
  if (k === 't') $('.em-own').hidden = ev.target.value !== 'own';
  saveS(); embDraw();
});
function embed() {
  page(`<div class="wrap"><div class="em">
    <section class="panel em-l"><h2>Що вбудовуємо</h2>${embForm()}
      <p class="sub">Рахує за Правилами 6 і Резонансом 5. Клас і раса визначають «свої» й «чужі» категорії автоматично; якщо майстер вирішив інакше, виправте в «Уточнити вручну».</p></section>
    <section class="panel em-r" id="emout"></section></div></div>`, 'Вбудова', 'Калькулятор вбудови фрагмента: шанс, спотворення, летальний збій, людяність і що саме дасть цей термінал.', 'pl', 'embed');
  const draw = () => {
    const x = embCalc();
    const o = $('#emout');
    o.innerHTML = `<h2>${x.fr ? esc(x.fr.name) : 'Результат'}${x.te ? ` <small>на «${esc(x.te.name)}»</small>` : ''}</h2>${embOut(x)}`;
    enhance(o);
    const b = $('#emroll');
    if (b) b.onclick = () => {
      const v = 1 + Math.floor(Math.random() * 100);
      const r = v <= x.ideal ? ['o-i', 'ідеально'] : v <= x.sh ? ['o-s', 'успіх'] : v <= x.failTo ? ['o-f', 'невдача'] : v <= 100 - x.L ? ['o-c', 'спотворення'] : ['o-l', 'летальний збій'];
      $('#emres').innerHTML = `<b class="${r[0]}">${pad2(v)}</b> — ${r[1]}`;
      showRoll({ e: 'd100 вбудова', t: v, d: r[1] });
    };
  };
  embDraw = draw;
  $('#emclr').onclick = () => { S.emb = Object.assign({}, EMB0); saveS(); embed(); };
  draw();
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
