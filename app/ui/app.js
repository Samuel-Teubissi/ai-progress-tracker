const DEMO_VERSION = '1.9.0'; // synchronisée par bump-version.ps1
'use strict';
/* AI Progress Tracker — interface du flyout. Les données viennent du cœur Rust (Tauri) ;
   hors Tauri (aperçu navigateur), un jeu de démonstration est utilisé. */

const TAURI = window.__TAURI__;
const invoke = TAURI ? TAURI.core.invoke : demoInvoke;
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- icônes (Lucide, comme la maquette) ---------- */
const svg = (s, w, d) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const P = {
  spin: '<circle cx="12" cy="12" r="9" opacity=".25"/><path d="M21 12a9 9 0 0 0-9-9"/>',
  ok: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  err: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>',
  int: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  stopc: '<circle cx="12" cy="12" r="10"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  stopsq: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  details: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
  rerun: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  arrowdown: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  term: '<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  sort: '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
  expandall: '<path d="M12 22v-6"/><path d="M12 8V2"/><path d="M4 12H2"/><path d="M10 12H8"/><path d="M16 12h-2"/><path d="M22 12h-2"/><path d="m15 19-3 3-3-3"/><path d="m15 5-3-3-3 3"/>',
  collapseall: '<path d="M12 22v-6"/><path d="M12 8V2"/><path d="M4 12H2"/><path d="M10 12H8"/><path d="M16 12h-2"/><path d="M22 12h-2"/><path d="m15 19-3-3-3 3"/><path d="m15 5-3 3-3-3"/>',
};
const ICON = {
  history: svg(16, 1.75, P.history), sliders: svg(16, 1.75, P.sliders), back: svg(16, 1.75, P.back),
  bell: svg(14, 1.75, P.bell), trash14: svg(14, 1.75, P.trash), stop14: svg(14, 1.75, P.stopsq), rerun14: svg(14, 1.75, P.rerun),
  sort: svg(16, 1.75, P.sort), expandall: svg(16, 1.75, P.expandall), collapseall: svg(16, 1.75, P.collapseall),
  search: svg(14, 1.75, P.search), info: svg(14, 1.75, P.info), clock20: svg(20, 1.75, P.clock),
};
const statusIcon = (st, s = 16) => svg(s, 2, { running: P.spin, done: P.ok, failed: P.err, interrupted: P.int, stopped: P.stopc, waiting: P.chat }[st] || P.ok);

const ST = {
  running: { cls: 'st-run', badge: 'run', label: 'En cours' },
  done: { cls: 'st-ok', badge: 'ok', label: 'Terminée' },
  failed: { cls: 'st-err', badge: 'err', label: 'Échec' },
  interrupted: { cls: 'st-int', badge: 'int', label: 'Interrompue' },
  stopped: { cls: 'st-stop', badge: 'stop', label: 'Arrêtée' },
};
const isOffline = t => t.status === 'running' && !!t.offlineSince;
const OFFLINE = { cls: 'st-int', badge: 'int', label: 'Hors connexion' };
/* Claude a posé une question (ou proposé un plan) et attend l’utilisateur */
const isWaiting = t => t.status === 'running' && !!t.waitingSince && !isOffline(t);
const WAITING = { cls: 'st-wait', badge: 'wait', label: 'En attente' };
const stOf = t => isOffline(t) ? OFFLINE : isWaiting(t) ? WAITING : ST[t.status] || ST.done;
const iconOf = t => isOffline(t) ? 'interrupted' : isWaiting(t) ? 'waiting' : t.status;
const isClaude = t => t.source === 'claude';
const isProblem = t => t.status === 'failed' || t.status === 'interrupted';

/* ---------- état ---------- */
let tasks = [], settings = null, info = {}, filter = 'all', view = 'list', detailId = null;
let collapsed = new Set(JSON.parse(localStorage.getItem('pt.collapsed') || '[]'));
const openTails = new Set();
let shownProjects = [], shownDays = [];
let listQ = '', listSort = localStorage.getItem('pt.sort') || 'recent';
const SORT_OPTS = [['recent', 'Plus récentes d’abord'], ['oldest', 'Plus anciennes d’abord'], ['name', 'Nom (A → Z)'], ['status', 'Par statut']];
const STATUS_RANK = { running: 0, failed: 1, interrupted: 2, done: 3, stopped: 4 };
const viewMode = () => ['compact', 'simple'].includes(settings?.viewMode) ? settings.viewMode : 'normal';
const toolbarOn = () => settings?.showToolbar !== false;
function sortTasks(arr) {
  const byNew = (a, b) => (b.startedMs || 0) - (a.startedMs || 0);
  const cmp = {
    recent: (a, b) => (b.status === 'running') - (a.status === 'running') || byNew(a, b),
    oldest: (a, b) => (a.startedMs || 0) - (b.startedMs || 0),
    name: (a, b) => (a.name || '').localeCompare(b.name || '', 'fr'),
    status: (a, b) => (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9) || byNew(a, b),
  }[listSort] || byNew;
  return [...arr].sort(cmp);
}
const hist = { q: '', project: '', status: '' };
let follow = true, log = { id: null, lines: [], first: 1, total: 0, sig: '' }, sq = { q: '', idx: 0, hits: [] };
let logHits = new Set(), logQ = '', logTimer = null;
let dlgAction = null, lastListHtml = '', lastHistHtml = '', lastTabsHtml = '';

/* ---------- formats ---------- */
const pad = n => String(n).padStart(2, '0');
const clock = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`; };
const dur = s => { s = Math.max(0, Math.round(s)); if (s < 60) return `${s}\u00a0s`; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}\u00a0h ${pad(m)}\u00a0min` : `${m}\u00a0min ${pad(x)}\u00a0s`; };
const hm = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const dateLong = ms => { const d = new Date(ms); return `${d.getDate()}\u00a0${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const dayLabel = ms => {
  const d = new Date(ms), t = new Date(); t.setHours(0, 0, 0, 0);
  const dd = new Date(d); dd.setHours(0, 0, 0, 0);
  const diff = Math.round((t - dd) / 864e5);
  return diff === 0 ? 'Aujourd’hui' : diff === 1 ? 'Hier' : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
/* le temps hors connexion ne compte pas : le timer s’arrête pendant une coupure */
const elapsedOf = t => {
  const paused = t.pausedMs || 0;
  if (t.status === 'running') return ((isOffline(t) ? Date.parse(t.offlineSince) : Date.now()) - (t.startedMs || Date.now()) - paused) / 1000;
  return (t.endedMs || t.updatedMs) && t.startedMs ? ((t.endedMs || t.updatedMs) - t.startedMs - paused) / 1000 : (t.elapsed || 0);
};
const endOf = t => t.endedMs || t.updatedMs || t.startedMs || 0;
const plural = (n, one, many) => `${n}\u00a0${n > 1 ? many : one}`;
const MIN_OPTS = [[0, 'Aucune'], [10, '10 secondes'], [30, '30 secondes'], [60, '1 minute'], [120, '2 minutes'], [300, '5 minutes'], [600, '10 minutes']];
const retLabel = d => ({ 7: '7 jours', 30: '30 jours', 90: '90 jours', 365: '1 an', 0: 'Sans limite' }[d] ?? `${d} jours`);

function rightLabel(t) {
  switch (t.status) {
    case 'running': return t.percent != null ? `${Math.round(t.percent)} %` : 'En cours';
    case 'done': return `Terminée · ${dur(elapsedOf(t))}`;
    case 'failed': return `Échec · code ${t.exitCode ?? '?'}`;
    case 'interrupted': return 'Interrompue';
    default: return 'Arrêtée';
  }
}
function outLine(t) {
  if (t.status === 'stopped') return `Arrêtée à ${hm(endOf(t))} — ${t.detail || t.command}`;
  return t.detail || (t.status === 'running' ? 'Démarrage…' : t.command || '');
}
/* ---------- estimation d'après les exécutions précédentes de la même commande ---------- */
const normCmd = c => (c || '').replace(/\s+/g, ' ').trim();
function estimateOf(t) {
  if (t.status !== 'running' || t.percent != null || !normCmd(t.command)) return null;
  const key = normCmd(t.command);
  const past = tasks.filter(x => x.id !== t.id && x.status === 'done' && normCmd(x.command) === key && elapsedOf(x) >= 1)
    .sort((a, b) => endOf(b) - endOf(a)).slice(0, 5).map(elapsedOf).sort((a, b) => a - b);
  if (!past.length) return null;
  const mid = Math.floor(past.length / 2);
  const med = past.length % 2 ? past[mid] : (past[mid - 1] + past[mid]) / 2;
  const el = elapsedOf(t);
  return { n: past.length, med, left: Math.max(0, med - el), over: el > med, pct: Math.max(1, Math.min(99, Math.floor(el / med * 100))) };
}
const estNote = (t, e) => `<div class="pt-est">${svg(12, 1.75, P.info)}<span>Estimation approximative, d’après ${plural(e.n, 'exécution précédente', 'exécutions précédentes')} de cette commande (durée habituelle ≈ ${dur(e.med)}). <b data-est-left="${esc(t.id)}"></b></span></div>`;
function runText(t) {
  const e = elapsedOf(t);
  if (isOffline(t)) return `${clock(e)} · en pause depuis ${clock((Date.now() - Date.parse(t.offlineSince)) / 1000)}`;
  if (isClaude(t)) return clock(e);
  return `${clock(e)} écoulé`;
}

/* ---------- thème ---------- */
const mqLight = matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  const pref = settings?.theme || 'system';
  const light = pref === 'light' || (pref === 'system' && mqLight.matches);
  $('#root').dataset.theme = light ? 'light' : 'dark';
  document.body.classList.toggle('light', light);
}
mqLight.addEventListener('change', applyTheme);

/* ---------- vues ---------- */
function go(v, opts = {}) {
  closePop();
  view = v;
  document.querySelectorAll('.view').forEach(el => el.classList.toggle('on', el.id === 'v-' + v));
  if (v === 'detail') { detailId = opts.id; follow = true; log = { id: null, lines: [], first: 1, total: 0, sig: '' }; sq.q = ''; sq.idx = 0; renderDetail(true); const dq = $('#dq'); if (dq) dq.value = ''; loadLog(); }
  if (v === 'history') { lastHistHtml = ''; renderHistory(); }
  if (v === 'settings') renderSettings();
  if (v === 'list') { lastListHtml = ''; renderList(); }
}
let backStack = [];
function navigate(v, opts) { backStack.push(view); go(v, opts); }
function back() { go(backStack.pop() || 'list'); }

/* ---------- liste ---------- */
function taskArticle(t, histMode, mode = 'normal') {
  const s = stOf(t), id = esc(t.id), running = t.status === 'running';
  const tailOpen = openTails.has(t.id);
  const proj = histMode ? `<div class="pt-proj">${esc(t.project || 'Sans projet')} · ${hm(t.startedMs)}</div>` : '';
  const out = `<div class="pt-out"><span title="${esc(outLine(t))}">${esc(outLine(t))}</span></div>`;
  const more = `<button type="button" class="pt-more" data-act="more" data-id="${id}" aria-label="${tailOpen ? 'Masquer' : 'Afficher'} les dernières lignes" title="Afficher les dernières lignes" aria-expanded="${tailOpen}">${svg(14, 1.75, P.down)}</button>`;
  const dot = '<span class="pt-dotsep" aria-hidden="true">·</span>';
  const est = running ? estimateOf(t) : null;
  const pct = running && !isOffline(t) && !isWaiting(t) && t.percent != null ? `${Math.round(t.percent)} %` : null;
  const stLbl = pct || s.label;
  const stEl = est ? `<span class="pt-st" data-est-pct="${id}">${esc(s.label)}</span>` : `<span class="pt-st">${esc(stLbl)}</span>`;
  const estHtml = tailOpen && est ? estNote(t, est) : '';
  const barEl = isWaiting(t) ? '<div class="pt-bar wait" role="progressbar" aria-label="En attente de votre réponse"><i style="width:100%"></i></div>' : running && !isOffline(t) ? (est ? `<div class="pt-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="Progression estimée"><i data-est-bar="${id}" style="width:0%"></i></div>` : t.percent != null
    ? `<div class="pt-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(t.percent)}" aria-label="Progression"><i style="width:${Math.min(100, t.percent)}%"></i></div>`
    : `<div class="pt-bar ind" role="progressbar" aria-label="Progression indéterminée"><i></i></div>`) : '';
  const timeEl = running ? `<em data-run="${id}"></em>` : `<em>${esc(dur(elapsedOf(t)))}</em>`;
  const bar = `<div class="pt-l3">${stEl}${dot}${barEl ? barEl + dot : ''}${timeEl}</div>`;
  const tail = tailOpen ? `<div class="pt-tail">${(t.tail || []).map(l => `<div title="${esc(l)}">${esc(l)}</div>`).join('') || '<div>Aucune sortie pour le moment.</div>'}</div>` : '';
  const nameAct = isClaude(t) ? 'discussion' : 'details';
  const acts = isClaude(t)
    ? `<button type="button" class="pt-ib xs" data-act="discussion" data-id="${id}" aria-label="Ouvrir la discussion" title="Ouvrir la discussion">${svg(14, 1.75, P.chat)}</button>`
    : running
    ? `<button type="button" class="pt-ib xs" data-act="stop" data-id="${id}" aria-label="Arrêter" title="Arrêter">${svg(14, 1.75, P.stopsq)}</button>`
    : `<button type="button" class="pt-ib xs" data-act="rerun" data-id="${id}" aria-label="Relancer" title="Relancer">${svg(14, 1.75, P.rerun)}</button>`;
  if (mode !== 'normal') {
    const flatProj = mode === 'simple' ? `<div class="pt-proj">${esc(t.project || 'Sans projet')}</div>` : '';
    const badge = est ? `<span class="pt-badge ${s.badge}" data-est-pct="${id}">${esc(s.label)}</span>` : `<span class="pt-badge ${s.badge}">${esc(stLbl)}</span>`;
    const cmore = `<button type="button" class="pt-more" data-act="more" data-id="${id}" aria-label="${tailOpen ? 'Voir moins' : 'Voir plus'}" title="${tailOpen ? 'Voir moins' : 'Voir plus'}" aria-expanded="${tailOpen}">${svg(14, 1.75, P.down)}</button>`;
    const detailsBtn = `<button type="button" class="pt-ib xs" data-act="details" data-id="${id}" aria-label="Détails" title="Détails">${svg(14, 1.75, P.details)}</button>`;
    const x = tailOpen ? `<div class="pt-cx">${flatProj}${out}${bar}${estHtml}${tail}<div class="pt-cxa">${acts}${detailsBtn}</div></div>` : '';
    return `<article class="pt-task pt-cp ${s.cls}"><span class="pt-ti">${statusIcon(iconOf(t))}</span><a class="pt-name" data-act="${nameAct}" data-id="${id}" tabindex="0" title="${esc(t.name)}">${esc(t.name)}</a>${badge}${cmore}${x}</article>`;
  }
  return `<article class="pt-task ${s.cls}"><span class="pt-ti">${statusIcon(iconOf(t))}</span><div><div class="pt-l1"><a class="pt-name" data-act="${nameAct}" data-id="${id}" tabindex="0" title="${esc(t.name)}">${esc(t.name)}</a></div>${proj}${out}${bar}${estHtml}${tail}</div><div class="pt-acts">${acts}<button type="button" class="pt-ib xs" data-act="details" data-id="${id}" aria-label="Détails" title="Détails">${svg(14, 1.75, P.details)}</button>${more}</div></article>`;
}

function renderList() {
  const live = tasks.filter(t => !t.dismissed);
  const running = live.filter(t => t.status === 'running');
  const counts = { all: live.length, running: running.length, done: live.filter(t => t.status === 'done').length, problem: live.filter(isProblem).length };

  $('#activeBadge').innerHTML = running.length
    ? badgeBtn('run', `${svg(12, 2, P.spin)}${plural(running.length, 'active', 'actives')}`, 'running')
    : badgeBtn('stop', '0 active', 'all');

  const tabs = [['all', 'Toutes'], ['running', 'En cours'], ['done', 'Terminées'], ['problem', 'Problèmes']];
  const tabsHtml = tabs.map(([k, l]) => `<button type="button" class="pt-tab${filter === k ? ' is-active' : ''}" role="tab" aria-selected="${filter === k}" data-act="tab" data-f="${k}">${l}<span class="n${k === 'problem' && counts.problem ? ' hot' : ''}">${counts[k] > 99 ? '99+' : counts[k]}</span></button>`).join('');
  if (tabsHtml !== lastTabsHtml) { $('#tabs').innerHTML = tabsHtml; lastTabsHtml = tabsHtml; }

  const finished = live.filter(t => t.status !== 'running').length;
  $('#btnDismiss').disabled = finished === 0;
  $('#retCap').textContent = settings && settings.retentionDays === 0 ? 'Historique conservé sans limite' : `Historique conservé ${retLabel(settings?.retentionDays ?? 30)}`;

  const tools = toolbarOn(), mode = viewMode();
  $('#tools').hidden = !tools;
  $('#lTog').hidden = mode === 'simple';
  shownProjects = [];
  const q = tools ? listQ.trim().toLowerCase() : '';
  const matchQ = t => !q || [t.name, t.command, t.project, t.detail, ...(t.tail || [])].some(v => (v || '').toLowerCase().includes(q)) || (logQ === q && logHits.has(t.id));
  const shown = live.filter(matchQ).filter(t => filter === 'all' || (filter === 'running' && t.status === 'running') || (filter === 'done' && t.status === 'done') || (filter === 'problem' && isProblem(t)));
  let html;
  if (!live.length) {
    html = `<div class="pt-empty" style="height:100%"><div class="pt-eg">${svg(20, 1.75, P.term)}</div><h2 class="t1">Aucune tâche en cours</h2><p class="t2">Les réponses en cours dans Claude et les commandes PowerShell longues apparaîtront ici.</p><div class="acts"><button type="button" class="pt-btn sec" data-act="go" data-view="history">${svg(14, 1.75, P.history)}Voir l’historique</button></div></div>`;
  } else if (!shown.length) {
    const msg = q ? 'Aucune tâche ne correspond à la recherche.' : { running: 'Aucune tâche en cours.', done: 'Aucune tâche terminée.', problem: 'Aucun problème : tout s’est bien passé.' }[filter];
    html = `<div class="pt-empty" style="height:100%"><div class="pt-eg">${svg(20, 1.75, filter === 'problem' ? P.ok : P.term)}</div><p class="t2">${msg}</p></div>`;
  } else {
    const order = sortTasks(shown);
    if (mode === 'simple') {
      html = `<section>${order.map(t => taskArticle(t, false, 'simple')).join('')}</section>`;
    } else {
      const groups = new Map();
      for (const t of order) { const p = t.project || 'Sans projet'; if (!groups.has(p)) groups.set(p, []); groups.get(p).push(t); }
      let entries = [...groups];
      if (listSort === 'name') entries.sort((a, b) => a[0].localeCompare(b[0], 'fr'));
      shownProjects = entries.map(e => e[0]);
      html = entries.map(([p, ts]) => {
        const open = q ? true : !collapsed.has(p);
        return `<section><button type="button" class="pt-sec" aria-expanded="${open}" data-act="sec" data-p="${esc(p)}">${svg(14, 2, P.down)}<span>${esc(p)}</span><span class="cnt">${ts.length}</span></button>${open ? ts.map(t => taskArticle(t, false, mode)).join('') : ''}</section>`;
      }).join('');
    }
  }
  const allClosed = shownProjects.length > 0 && shownProjects.every(p => collapsed.has(p));
  const tog = $('#lTog'), togKey = allClosed ? 'expandall' : 'collapseall';
  if (tog.dataset.k !== togKey) {
    tog.dataset.k = togKey; tog.innerHTML = ICON[togKey];
    const l = allClosed ? 'Tout développer' : 'Tout réduire'; tog.title = l; tog.setAttribute('aria-label', l);
  }
  if (html !== lastListHtml) {
    const el = $('#list'), top = el.scrollTop;
    el.innerHTML = html; el.scrollTop = top; lastListHtml = html;
  }
  tick();
}

function tick() {
  document.querySelectorAll('em[data-run]').forEach(em => {
    const t = tasks.find(x => x.id === em.dataset.run);
    if (t) em.textContent = runText(t);
  });
  document.querySelectorAll('[data-est-pct],[data-est-bar],[data-est-left]').forEach(el => {
    const id = el.dataset.estPct ?? el.dataset.estBar ?? el.dataset.estLeft;
    const t = tasks.find(x => x.id === id), e = t && estimateOf(t);
    if (!e) return;
    if (el.dataset.estPct !== undefined) el.textContent = `~${e.pct} %`;
    else if (el.dataset.estLeft !== undefined) el.textContent = e.over ? `~${e.pct} % : la durée habituelle est dépassée.` : `~${e.pct} % · environ ${dur(e.left)} restantes.`;
    else {
      const first = el.dataset.init !== '1';
      if (first) el.style.transition = 'none';
      el.style.width = e.pct + '%';
      el.parentElement.setAttribute('aria-valuenow', e.pct);
      if (first) { void el.offsetWidth; el.style.transition = ''; el.dataset.init = '1'; }
    }
  });
  if (view === 'detail') updateDetailTimes();
}

/* ---------- détail ---------- */
function curTask() { return tasks.find(t => t.id === detailId); }
/* un badge de statut est un lien vers l'onglet correspondant de la liste */
const tabOf = st => ({ running: 'running', done: 'done', failed: 'problem', interrupted: 'problem' }[st] || 'all');
const TAB_NAMES = { all: 'Toutes', running: 'En cours', done: 'Terminées', problem: 'Problèmes' };
const badgeBtn = (cls, inner, f) => `<button type="button" class="pt-badge ${cls}" data-act="badge-tab" data-f="${f}" title="Voir l’onglet « ${TAB_NAMES[f]} »">${inner}</button>`;
function badgeFor(t) {
  const s = stOf(t);
  return badgeBtn(s.badge, `${statusIcon(iconOf(t), 12)}${s.label}`, tabOf(t.status));
}
function badgeLong(t) {
  const s = stOf(t);
  const txt = t.status === 'failed' ? `Échec · code ${t.exitCode ?? '?'}` : t.status === 'running' && !isOffline(t) && !isWaiting(t) && t.percent != null ? `En cours · ${Math.round(t.percent)} %` : s.label;
  return badgeBtn(s.badge, `${statusIcon(iconOf(t), 12)}${txt}`, tabOf(t.status));
}
let detailSig = '';
function renderDetail(force) {
  const t = curTask();
  if (!t) { if (view === 'detail') { toast('Cette tâche n’existe plus.'); go('list'); } return; }
  const sig = [t.status, t.offlineSince, t.waitingSince, t.percent, t.exitCode, t.endedMs, t.name].join('|');
  if (!force && sig === detailSig) { updateDetailTimes(); return; }
  detailSig = sig;
  $('#dBadge').innerHTML = badgeFor(t);
  const exitV = t.exitCode == null ? '—' : esc(t.exitCode);
  const exitStyle = t.exitCode ? ' style="color:var(--err);font-weight:600"' : '';
  const cwd = t.cwd || '';
  const bodyTop = `
    <div><div class="pt-l1" style="gap:10px"><h2>${esc(t.name)}</h2></div><div style="margin-top:6px" id="dBadge2">${badgeLong(t)}</div>${(() => { const e = estimateOf(t); return e ? estNote(t, e) : ''; })()}</div>
    <div><div class="kv" style="margin-bottom:10px">
      <div style="grid-column:1/3"${isClaude(t) ? ' hidden' : ''}><div class="k">Commande</div><div class="pt-cmd${cmdOpen ? ' open' : ''}" id="dCmd"><code>${esc(t.command)}</code><div class="cmd-btns"><button type="button" class="pt-ib xs cp" data-act="copy-cmd" aria-label="Copier la commande" title="Copier la commande">${svg(14, 1.75, P.copy)}</button></div><button type="button" class="pt-ib xs exp" data-act="expand-cmd" hidden aria-label="${cmdOpen ? 'Réduire' : 'Agrandir'} la commande" title="${cmdOpen ? 'Réduire' : 'Agrandir'} la commande" aria-expanded="${cmdOpen}">${svg(14, 1.75, P.down)}</button></div></div>
      <div style="grid-column:1/3"><div class="k">Dossier de travail</div><div class="v mono"${cwd ? ` data-act="open-cwd" title="Ouvrir dans l’Explorateur" style="cursor:pointer"` : ''}>${svg(14, 1.75, P.folder)}<span>${esc(cwd || 'Non enregistré')}</span></div></div>
    </div><div class="kv">
      <div><div class="k">Début</div><div class="v">${t.startedMs ? dateLong(t.startedMs) : '—'}</div></div>
      <div><div class="k">Fin</div><div class="v">${t.status === 'running' ? 'En cours' : t.endedMs ? dateLong(t.endedMs) : '—'}</div></div>
      <div><div class="k">Durée</div><div class="v" id="dDur">${dur(elapsedOf(t))}</div></div>
      <div><div class="k">Code de sortie</div><div class="v"${exitStyle}>${exitV}</div></div>
    </div></div>`;
  const body = $('#dBody');
  if (!body.querySelector('.out')) {
    body.innerHTML = bodyTop + `
    <div class="out">
      <div style="display:flex;gap:6px;align-items:center">
        <label class="pt-field">${svg(14, 1.75, P.search)}<input type="search" id="dq" placeholder="Rechercher dans la sortie" aria-label="Rechercher dans la sortie"><span class="kbd" id="dqn"></span></label>
        <button type="button" class="pt-btn sec" data-act="follow" id="dFollow" aria-pressed="true" style="padding:0 10px" title="Suivre la fin de la sortie">${svg(14, 1.75, P.arrowdown)}Suivre</button>
      </div>
      <div class="pt-term" role="log" aria-label="Sortie de la tâche" id="term"></div>
    </div>`;
  } else {
    const out = body.querySelector('.out');
    [...body.children].forEach(c => { if (c !== out) c.remove(); });
    out.insertAdjacentHTML('beforebegin', bodyTop);
  }
  fitCmd();
  $('#dStop').disabled = t.status !== 'running' || isClaude(t);
  $('#dRerun').disabled = t.status === 'running' || isClaude(t);
  $('#dFollow').setAttribute('aria-pressed', String(follow));
}
function updateDetailTimes() {
  const t = curTask(); const d = $('#dDur');
  if (t && d && t.status === 'running') d.textContent = dur(elapsedOf(t));
}

async function loadLog() {
  const t = curTask(); if (!t) return;
  try {
    const r = await invoke('get_log', { id: t.id });
    const sig = `${r.total}|${r.lines.length}|${r.lines[r.lines.length - 1] || ''}`;
    if (sig === log.sig && log.id === t.id) return;
    log = { id: t.id, lines: r.lines, first: r.first, total: r.total, sig };
    renderTerm();
  } catch (e) { /* tâche supprimée entre-temps */ }
}
function lineClass(l) {
  if (/^\s*(>|at |\+ |PS [A-Z]:)/.test(l) || /^\s*(debug|verbose|trace)\b/i.test(l)) return 't-dim';
  if (/\b(error|erreur|fail(ed|ure)?|échec|exception|fatal|denied|refusé)\b/i.test(l) && !/\b0 (errors?|failed)\b/i.test(l)) return 't-err';
  if (/\b(pass(ed)?|success(ful(ly)?)?|succeeded|réussi|terminé|done|ok|completed?|no issues found)\b/i.test(l)) return 't-ok';
  return '';
}
function renderTerm() {
  const term = $('#term'); if (!term) return;
  const q = sq.q.toLowerCase();
  sq.hits = [];
  const re = q ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi') : null;
  const w = String(log.first + log.lines.length).length;
  const rows = log.lines.map((l, i) => {
    const n = log.first + i;
    const hit = q && l.toLowerCase().includes(q);
    if (hit) sq.hits.push(i);
    const body = re ? esc(l).replace(new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => `<mark>${m}</mark>`) : esc(l);
    const cls = lineClass(l);
    return `<div class="tl${hit ? ' hit' : ''}" data-i="${i}"><span class="tn" style="width:${Math.max(20, w * 7.3)}px">${n}</span>${cls ? `<span class="${cls}">${body}</span>` : body}</div>`;
  });
  const trunc = log.first > 1 ? `<div class="pt-trunc">${log.first - 1} lignes plus anciennes masquées.</div>` : '';
  term.innerHTML = trunc + (rows.join('') || `<div class="tl"><span class="t-dim">Aucune sortie pour le moment.</span></div>`);
  if (sq.idx >= sq.hits.length) sq.idx = 0;
  $('#dqn').textContent = q ? (sq.hits.length ? `${sq.idx + 1}/${sq.hits.length}` : '0/0') : '';
  if (q && sq.hits.length && !follow) scrollToHit(false);
  else if (follow) term.scrollTop = term.scrollHeight;
}
function scrollToHit(user) {
  const term = $('#term'); const i = sq.hits[sq.idx]; if (i == null) return;
  const row = term.querySelector(`.tl[data-i="${i}"]`);
  if (row) term.scrollTop = row.offsetTop - term.clientHeight / 2;
  if (user) $('#dqn').textContent = `${sq.idx + 1}/${sq.hits.length}`;
}
function setFollow(on) {
  follow = on; const b = $('#dFollow'); if (b) b.setAttribute('aria-pressed', String(on));
  if (on) { const term = $('#term'); if (term) term.scrollTop = term.scrollHeight; }
}

/* ---------- historique ---------- */
const STATUS_OPTS = [['', 'Tous les statuts'], ['done', 'Terminées'], ['failed', 'Échecs'], ['interrupted', 'Interrompues'], ['stopped', 'Arrêtées']];
const daysClosed = new Set();
function renderHistory() {
  const all = tasks.filter(t => t.status !== 'running');
  const q = hist.q.trim().toLowerCase();
  const shown = all.filter(t => (!hist.project || (t.project || 'Sans projet') === hist.project) && (!hist.status || t.status === hist.status)
    && (!q || (t.name + ' ' + t.command + ' ' + (t.project || '')).toLowerCase().includes(q)))
    ;
  const shownSorted = listSort === 'recent' ? [...shown].sort((a, b) => endOf(b) - endOf(a))
    : listSort === 'oldest' ? [...shown].sort((a, b) => endOf(a) - endOf(b)) : sortTasks(shown);
  const byDay = listSort === 'recent' || listSort === 'oldest';
  $('#hProj').innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(hist.project || 'Tous les projets')}</span>${svg(14, 1.75, P.down)}`;
  $('#hStat').innerHTML = `${esc(STATUS_OPTS.find(o => o[0] === hist.status)[1])}${svg(14, 1.75, P.down)}`;
  const d = settings?.retentionDays ?? 30;
  $('#hNote').innerHTML = `${d === 0 ? 'Les tâches sont conservées sans limite.' : `Les tâches sont conservées ${retLabel(d)}.`} <a data-act="go" data-view="settings" data-scroll="gHist" tabindex="0">Modifier</a>`;
  const dayList = byDay ? [...new Set(shownSorted.map(t => dayLabel(endOf(t))))] : [];
  shownDays = dayList;
  const allDaysClosed = dayList.length > 0 && dayList.every(d => daysClosed.has(d));
  const htog = $('#hTog'), hk = allDaysClosed ? 'expandall' : 'collapseall';
  htog.hidden = !byDay;
  if (htog.dataset.k !== hk) { htog.dataset.k = hk; htog.innerHTML = ICON[hk]; const l = allDaysClosed ? 'Tout développer' : 'Tout réduire'; htog.title = l; htog.setAttribute('aria-label', l); }
  let html;
  if (!shownSorted.length) {
    html = q
      ? `<div class="pt-empty" style="height:100%"><div class="pt-eg">${svg(20, 1.75, P.search)}</div><h2 class="t1">Aucun résultat pour « ${esc(hist.q.trim())} »</h2><p class="t2">Vérifiez l’orthographe ou élargissez les filtres de projet et de statut.</p><div class="acts"><button type="button" class="pt-btn sec" data-act="clear-search">Effacer la recherche</button></div></div>`
      : `<div class="pt-empty" style="height:100%"><div class="pt-eg">${svg(20, 1.75, P.history)}</div><h2 class="t1">Historique vide</h2><p class="t2">Les tâches terminées apparaîtront ici${hist.project || hist.status ? ' pour ces filtres' : ''}.</p></div>`;
  } else {
    let cur = null; html = '';
    const perDay = {}; shownSorted.forEach(t => { const l = dayLabel(endOf(t)); perDay[l] = (perDay[l] || 0) + 1; });
    for (const t of shownSorted) {
      const lab = byDay ? dayLabel(endOf(t)) : '';
      if (byDay && lab !== cur) {
        html += `<button type="button" class="pt-dh" data-act="day" data-day="${esc(lab)}" aria-expanded="${!daysClosed.has(lab)}"><span>${esc(lab)}</span><span class="cnt">${perDay[lab]}</span>${svg(14, 1.75, P.down)}</button>`;
        cur = lab;
      }
      if (!byDay || !daysClosed.has(lab)) html += taskArticle(t, true);
    }
  }
  if (html !== lastHistHtml) { const el = $('#hList'), top = el.scrollTop; el.innerHTML = html; el.scrollTop = top; lastHistHtml = html; }
}

/* ---------- paramètres ---------- */
function renderSettings() {
  if (!settings) return;
  for (const id of ['#sAuto', '#wAuto']) $(id).setAttribute('aria-checked', String(!!settings.launchAtStartup));
  document.querySelectorAll('#sTheme button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.val === settings.theme)));
  document.querySelectorAll('#sNotif button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.val === settings.notifications)));
  document.querySelectorAll('#sLang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.val === (settings.language || 'system'))));
  document.querySelectorAll('#sView button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.val === viewMode())));
  $('#sToolbar').setAttribute('aria-checked', String(toolbarOn()));
  renderKey();
  $('#sMin').innerHTML = `${(MIN_OPTS.find(o => o[0] === (settings.minDurationSecs || 0)) || [0, `${settings.minDurationSecs} s`])[1]}${svg(14, 1.75, P.down)}`;
  $('#sRet').innerHTML = `${retLabel(settings.retentionDays)}${svg(14, 1.75, P.down)}`;
  const n = tasks.filter(t => t.status !== 'running').length;
  $('#sClearTxt').textContent = n ? `Supprime définitivement ${plural(n, 'tâche terminée', 'tâches terminées')}.` : 'L’historique est vide.';
  $('#sClear').disabled = n === 0;
  $('#sVer').textContent = $('#hVer').textContent = `AI Progress Tracker ${info.version || ''}`;
}
async function saveSettings(patch) {
  settings = { ...settings, ...patch };
  applyTheme(); renderSettings(); renderList();
  try { settings = await invoke('set_settings', { settings }); renderSettings(); if ('language' in patch) window.PT_I18N.sync(settings.language); }
  catch (e) { toast(`Réglage non enregistré : ${e}`); try { settings = await invoke('get_settings'); applyTheme(); renderSettings(); renderList(); } catch (_) {} }
}


/* ---------- raccourci clavier d'ouverture ---------- */
let recKey = false;
function renderKey() {
  const b = $('#sKey'); if (!b) return;
  const sc = settings?.shortcut || '';
  b.classList.toggle('rec', recKey);
  b.innerHTML = recKey ? 'Appuyez sur les touches…' : (sc ? sc.split('+').map(k => `<kbd>${k}</kbd>`).join('') : 'Aucun');
}
function startRecKey() { recKey = true; renderKey(); $('#sKey').focus(); }
function stopRecKey() { recKey = false; renderKey(); }
const KEY_NAMES = { Space: 'Space', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backquote: '`' };
function keyFromEvent(e) {
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3);
  if (/^Digit\d$/.test(e.code)) return e.code.slice(5);
  if (/^F([1-9]|1\d|2[0-4])$/.test(e.code)) return e.code;
  return KEY_NAMES[e.code] || null;
}
document.addEventListener('keydown', e => {
  if (!recKey) return;
  e.preventDefault(); e.stopPropagation();
  if (e.key === 'Escape') return stopRecKey();
  if (e.key === 'Backspace' || e.key === 'Delete') { stopRecKey(); saveSettings({ shortcut: '' }); return; }
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return; // attend la touche principale
  const k = keyFromEvent(e);
  if (!k) return;
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
  if (!mods.length) { toast('Ajoutez Ctrl, Alt ou Maj au raccourci.'); return; }
  stopRecKey();
  saveSettings({ shortcut: [...mods, k].join('+') });
}, true);
document.addEventListener('focusout', e => { if (recKey && e.target.id === 'sKey') stopRecKey(); });

/* amène l'utilisateur sur une section des Paramètres et la fait clignoter */
function flashSection(id) {
  setTimeout(() => {
    const el = document.getElementById(id); if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 2400);
  }, 80);
}

/* ---------- liste déroulante ---------- */
let popKind = null;
function openPop(kind, anchor) {
  const pop = $('#pop');
  if (popKind === kind && !pop.hidden) { closePop(); return; }
  let opts, cur;
  if (kind === 'project') {
    const ps = [...new Set(tasks.filter(t => t.status !== 'running').map(t => t.project || 'Sans projet'))].sort((a, b) => a.localeCompare(b, 'fr'));
    opts = [['', 'Tous les projets'], ...ps.map(p => [p, p])]; cur = hist.project;
  } else if (kind === 'status') { opts = STATUS_OPTS; cur = hist.status; }
  else if (kind === 'sort') { opts = SORT_OPTS; cur = listSort; }
  else if (kind === 'minDuration') { opts = MIN_OPTS; cur = settings.minDurationSecs || 0; }
  else { opts = [[7, '7 jours'], [30, '30 jours'], [90, '90 jours'], [365, '1 an'], [0, 'Sans limite']]; cur = settings.retentionDays; }
  pop.innerHTML = opts.map(([v, l]) => `<div class="pt-opt${v === cur ? ' sel' : ''}" role="option" tabindex="0" aria-selected="${v === cur}" data-act="opt" data-val="${esc(v)}"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l)}</span>${v === cur ? svg(14, 2, P.check) : ''}</div>`).join('');
  pop.style.maxHeight = '260px'; pop.style.overflowY = 'auto';
  const r = anchor.getBoundingClientRect(), root = $('#root').getBoundingClientRect();
  pop.hidden = false;
  const w = Math.max(196, r.width);
  pop.style.width = w + 'px';
  let left = Math.min(r.left, root.width - w - 8);
  let top = r.bottom + 4;
  if (top + pop.offsetHeight > root.height - 8) top = r.top - pop.offsetHeight - 4;
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
  popKind = kind;
  pop.querySelector('.sel, .pt-opt')?.focus();
}
function closePop() { $('#pop').hidden = true; popKind = null; }
function pickOpt(val) {
  const kind = popKind; closePop();
  if (kind === 'project') { hist.project = val; renderHistory(); }
  else if (kind === 'status') { hist.status = val; renderHistory(); }
  else if (kind === 'sort') { listSort = val; localStorage.setItem('pt.sort', val); renderList(); renderHistory(); }
  else if (kind === 'minDuration') saveSettings({ minDurationSecs: Number(val) });
  else if (kind === 'retention') saveSettings({ retentionDays: Number(val) });
}

/* ---------- dialogue ---------- */
function confirmDlg(title, text, okLabel, okIcon, action) {
  $('#dlgT').textContent = title; $('#dlgP').textContent = text;
  $('#dlgOk').innerHTML = `${okIcon}${esc(okLabel)}`;
  dlgAction = action; $('#scrim').hidden = false;
  setTimeout(() => $('#scrim [data-act=dlg-cancel]').focus(), 0);
}
function closeDlg() { $('#scrim').hidden = true; dlgAction = null; }

let toastTimer;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

/* ---------- actions ---------- */
function askStop(id) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  confirmDlg('Arrêter cette tâche ?', `« ${t.name} » sera arrêtée. Tous les processus qu’elle a lancés seront aussi arrêtés.`, 'Arrêter la tâche', svg(14, 1.75, P.stopsq), async () => {
    try { await invoke('stop_task', { id }); toast('Tâche arrêtée.'); }
    catch (e) { toast(`Impossible d’arrêter la tâche : ${e}`); }
    await refresh();
  });
}
async function rerun(id) {
  try { await invoke('rerun_task', { id }); toast('Tâche relancée.'); filter = 'all'; if (view !== 'list') { backStack = []; go('list'); } }
  catch (e) { toast(`Impossible de relancer : ${e}`); }
  setTimeout(refresh, 600);
}
let cmdOpen = false;
/* le bouton d'agrandissement n'apparaît que si la commande dépasse la hauteur minimale */
function fitCmd() {
  const box = $('#dCmd'); if (!box) return;
  const code = box.querySelector('code'), btn = box.querySelector('.exp');
  const over = cmdOpen || code.scrollHeight > code.clientHeight + 1;
  btn.hidden = !over; box.classList.toggle('has-exp', over);
}
window.addEventListener('resize', () => fitCmd());
async function copyCmd(btn) {
  try { await navigator.clipboard.writeText(curTask()?.command || ''); } catch { toast('Copie impossible.'); return; }
  const icon = btn.innerHTML;
  clearTimeout(btn._t);
  btn.classList.remove('done'); void btn.offsetWidth; // relance l'animation
  btn.classList.add('done');
  btn.innerHTML = svg(14, 2, P.check) + '<span class="tip">Copié</span>';
  btn.setAttribute('aria-label', 'Commande copiée');
  btn._t = setTimeout(() => { btn.classList.remove('done'); btn.innerHTML = icon; btn.setAttribute('aria-label', 'Copier la commande'); }, 1600);
}
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast('Copie impossible.'); }
}

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!$('#pop').hidden && !e.target.closest('#pop') && !(el && el.dataset.act === 'pop')) closePop();
  if (!el) return;
  const { act, id } = el.dataset;
  switch (act) {
    case 'go': navigate(el.dataset.view); if (el.dataset.scroll) flashSection(el.dataset.scroll); break;
    case 'day': { const d = el.dataset.day; daysClosed.has(d) ? daysClosed.delete(d) : daysClosed.add(d); lastHistHtml = ''; renderHistory(); break; }
    case 'open-url': e.preventDefault(); invoke('open_url', { url: el.dataset.url }).catch(() => window.open(el.dataset.url, '_blank')); break;
    case 'back': back(); break;
    case 'tab': filter = el.dataset.f; renderList(); break;
    case 'badge-tab': filter = el.dataset.f; backStack = []; go('list'); break;
    case 'sec': { const p = el.dataset.p; collapsed.has(p) ? collapsed.delete(p) : collapsed.add(p); localStorage.setItem('pt.collapsed', JSON.stringify([...collapsed])); renderList(); break; }
    case 'more': openTails.has(id) ? openTails.delete(id) : openTails.add(id); renderList(); break;
    case 'discussion': invoke('open_discussion', { id }).catch(err => toast(String(err))); break;
    case 'details': navigate('detail', { id }); break;
    case 'stop': askStop(id || detailId); break;
    case 'rerun': rerun(id || detailId); break;
    case 'dismiss': try { const n = await invoke('dismiss_finished'); toast(n ? `${plural(n, 'tâche retirée', 'tâches retirées')} de la liste. Elles restent dans l’historique.` : 'Rien à effacer.'); } catch (err) { toast(String(err)); } refresh(); break;
    case 'copy-cmd': copyCmd(el); break;
    case 'expand-cmd': {
      cmdOpen = !cmdOpen;
      const box = $('#dCmd'); box.classList.toggle('open', cmdOpen);
      el.setAttribute('aria-expanded', String(cmdOpen));
      if (!cmdOpen) setTimeout(fitCmd, 260);
      const l = (cmdOpen ? 'Réduire' : 'Agrandir') + ' la commande'; el.title = l; el.setAttribute('aria-label', l);
      break;
    }
    case 'open-cwd': invoke('open_folder', { path: curTask()?.cwd || '' }).catch(err => toast(String(err))); break;
    case 'follow': setFollow(!follow); break;
    case 'pop': openPop(el.dataset.pop, el); break;
    case 'opt': pickOpt(el.dataset.val); break;
    case 'clear-search': hist.q = ''; $('#hq').value = ''; renderHistory(); break;
    case 'set': saveSettings({ [el.dataset.key]: el.dataset.val }); break;
    case 'rec-key': startRecKey(); break;
    case 'toggle-all': { const allClosed = shownProjects.length > 0 && shownProjects.every(p => collapsed.has(p)); if (allClosed) shownProjects.forEach(p => collapsed.delete(p)); else shownProjects.forEach(p => collapsed.add(p)); localStorage.setItem('pt.collapsed', JSON.stringify([...collapsed])); renderList(); break; }
    case 'test-notif': try { await invoke('test_notification'); toast('Notification envoyée — vérifiez le coin de l’écran.'); } catch (e) { toast(`Notification refusée : ${e}`); } break;
    case 'toggle-days': { const allC = shownDays.length > 0 && shownDays.every(d => daysClosed.has(d)); shownDays.forEach(d => allC ? daysClosed.delete(d) : daysClosed.add(d)); renderHistory(); break; }
    case 'toggle-toolbar': saveSettings({ showToolbar: !toolbarOn() }); break;
    case 'toggle-autostart': saveSettings({ launchAtStartup: !settings.launchAtStartup }); break;
    case 'welcome-ok': await saveSettings({ welcomed: true }); backStack = []; go('list'); break;
    case 'clear-history': {
      const n = tasks.filter(t => t.status !== 'running').length;
      confirmDlg('Vider l’historique ?', `${plural(n, 'tâche terminée sera supprimée', 'tâches terminées seront supprimées')} définitivement, avec leur sortie. Les tâches en cours ne sont pas touchées.`, 'Vider l’historique', svg(14, 1.75, P.trash), async () => {
        try { const k = await invoke('clear_history'); toast(`${plural(k, 'tâche supprimée', 'tâches supprimées')}.`); } catch (err) { toast(String(err)); }
        await refresh();
      });
      break;
    }
    case 'dlg-cancel': closeDlg(); break;
    case 'dlg-ok': { const a = dlgAction; closeDlg(); if (a) a(); break; }
  }
});
document.addEventListener('keydown', e => {
  const a = e.target.closest?.('[data-act]');
  if ((e.key === 'Enter' || e.key === ' ') && a && !/^(BUTTON|INPUT)$/.test(e.target.tagName)) { e.preventDefault(); a.click(); return; }
  if (e.key === 'Escape') {
    if (!$('#pop').hidden) return closePop();
    if (!$('#scrim').hidden) return closeDlg();
    if (e.target.id === 'dq' && sq.q) return;
    if (view !== 'list' && view !== 'welcome') return back();
    invoke('hide_window').catch(() => {});
  }
  if (!$('#pop').hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    const o = [...document.querySelectorAll('#pop .pt-opt')]; const i = o.indexOf(document.activeElement);
    o[(i + (e.key === 'ArrowDown' ? 1 : -1) + o.length) % o.length]?.focus(); e.preventDefault();
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'lq') {
    listQ = e.target.value; renderList();
    clearTimeout(logTimer);
    const q = listQ.trim().toLowerCase();
    if (q.length < 2) { logHits = new Set(); logQ = ''; }
    else logTimer = setTimeout(async () => {
      try { const ids = await invoke('search_logs', { query: q }); if (listQ.trim().toLowerCase() === q) { logHits = new Set(ids || []); logQ = q; renderList(); } } catch (_) {}
    }, 250);
  }
  if (e.target.id === 'hq') { hist.q = e.target.value; renderHistory(); }
  if (e.target.id === 'dq') { sq.q = e.target.value; sq.idx = 0; if (sq.q) setFollow(false); renderTerm(); if (sq.hits.length) scrollToHit(true); }
});
document.addEventListener('keydown', e => {
  if (e.target.id === 'dq' && e.key === 'Enter' && sq.hits.length) {
    sq.idx = (sq.idx + (e.shiftKey ? -1 : 1) + sq.hits.length) % sq.hits.length; scrollToHit(true);
  }
});
document.addEventListener('scroll', e => {
  if (e.target.id === 'term' && follow) {
    const t = e.target; if (t.scrollHeight - t.scrollTop - t.clientHeight > 24) setFollow(false);
  }
}, true);

/* ---------- données ---------- */
async function refresh() {
  try { tasks = await invoke('list_tasks'); } catch { return; }
  renderList();
  if (view === 'history') renderHistory();
  if (view === 'settings') renderSettings();
  if (view === 'detail') { renderDetail(false); const t = curTask(); if (t && (t.status === 'running' || log.id !== t.id)) loadLog(); }
}

/* à l'ouverture : onglet « En cours » s'il y a des tâches actives */
function defaultTab() {
  filter = tasks.some(t => !t.dismissed && t.status === 'running') ? 'running' : 'all';
  renderList();
}
async function init() {
  document.querySelectorAll('[data-icon]').forEach(el => { const k = el.dataset.icon; if (ICON[k]) el.insertAdjacentHTML('afterbegin', ICON[k]); if (el.tagName === 'SPAN') el.outerHTML = ICON[k] || ''; });
  try { info = await invoke('app_info'); } catch { info = {}; }
  settings = await invoke('get_settings');
  if (!window.PT_I18N.sync(settings.language)) return; // recharge dans la bonne langue
  applyTheme(); renderSettings();
  await refresh();
  defaultTab();
  if (!settings.welcomed) go('welcome');
  setInterval(refresh, 1000);
  setInterval(tick, 1000);
  if (TAURI) {
    TAURI.event.listen('flyout-shown', async () => { await refresh(); if (view === 'list') defaultTab(); if (!settings.welcomed && view !== 'welcome') go('welcome'); });
    TAURI.event.listen('settings-changed', async () => { settings = await invoke('get_settings'); if (!window.PT_I18N.sync(settings.language)) return; applyTheme(); renderSettings(); renderList(); });
  }
}
init();

/* ---------- aperçu hors Tauri ---------- */
function demoInvoke(cmd, args) {
  const now = Date.now(), m = 60e3;
  window.__demo ||= {
    settings: { launchAtStartup: true, theme: 'system', notifications: 'all', retentionDays: 30, shortcut: 'Ctrl+Alt+P', welcomed: true, showToolbar: true, viewMode: 'normal', language: 'system', minDurationSecs: 0 },
    tasks: [
      { id: 'a', name: 'Installation des dépendances npm du site vitrine', project: 'Site vitrine', status: 'running', percent: 62, eta: 29, startedMs: now - 48e3, updatedMs: now, command: 'npm install', cwd: 'C:\\Dev\\site', detail: 'npm http fetch GET 200 registry.npmjs.org/postcss 112ms', tail: ['npm http fetch GET 200 registry.npmjs.org/postcss 112ms'] },
      { id: 'h', name: 'Build Flutter Android en mode release', project: 'Application mobile Flutter', status: 'done', dismissed: true, exitCode: 0, startedMs: now - 3 * 36e5, endedMs: now - 3 * 36e5 + 200e3, command: 'flutter build apk --release', cwd: 'C:\\Dev\\app', tail: [] },
      { id: 'b', name: 'Build Flutter Android en mode release', project: 'Application mobile Flutter', status: 'running', percent: null, startedMs: now - 127e3, updatedMs: now, command: 'flutter build apk --release', cwd: 'C:\\Dev\\app', detail: "Running Gradle task 'assembleRelease'...", tail: [] },
      { id: 'c', name: 'Analyse statique du code Dart', project: 'Application mobile Flutter', status: 'done', startedMs: now - 5 * m, endedMs: now - 5 * m + 23e3, command: 'dart analyze', cwd: 'C:\\Dev\\app', detail: 'No issues found! (ran in 4.1s)', exitCode: 0, tail: [] },
      { id: 'd', name: 'Tests unitaires de l’API de facturation', project: 'API de facturation', status: 'failed', exitCode: 1, startedMs: now - 20 * m, endedMs: now - 20 * m + 94e3, command: 'npm run test -- --runInBand --coverage', cwd: 'C:\\Dev\\billing-api', detail: 'FAIL src/invoices/tax.test.ts — Expected: 119.25', tail: [] },
      { id: 'e', name: 'Migration de la base de préproduction', project: 'API de facturation', status: 'interrupted', startedMs: now - 30 * m, updatedMs: now - 28 * m, command: 'npm run migrate', detail: 'Applying migration 0042_add_invoice_status...', tail: [] },
      { id: 'f', name: 'Génération du client OpenAPI', project: 'API de facturation', status: 'stopped', startedMs: now - 40 * m, endedMs: now - 36 * m, command: 'openapi-generator-cli generate', detail: '', tail: [] },
      { id: 'g', name: 'Build Docker de l’image de l’API', project: 'API de facturation', status: 'done', dismissed: true, exitCode: 0, startedMs: now - 26 * 60 * m, endedMs: now - 26 * 60 * m + 231e3, command: 'docker build .', detail: '', tail: [] },
    ],
  };
  const D = window.__demo;
  const r = {
    app_info: () => ({ version: DEMO_VERSION, stateDir: 'D:\\…\\Progress Tracker\\state' }),
    get_settings: () => D.settings,
    set_settings: () => (D.settings = { ...D.settings, ...args.settings }),
    list_tasks: () => D.tasks,
    get_log: () => ({ first: 1, total: 11, lines: ['> billing-api@2.4.1 test', '> jest --runInBand', 'PASS src/invoices/numbering.test.ts (1.8 s)', 'PASS src/invoices/pdf.test.ts (3.2 s)', 'FAIL src/invoices/tax.test.ts', '  ● Calcul de la TVA › 19,25 % sur un HT', '    Expected: 119.25', '    Received: 119', '    at tax.test.ts:27:31', 'Tests:  1 failed, 41 passed, 42 total', 'Time:   94.2 s'] }),
    search_logs: () => /expected|jest|119/i.test(args.query) ? D.tasks.filter(t => /Tests unitaires/.test(t.name)).map(t => t.id) : [],
    test_notification: () => null,
    dismiss_finished: () => { let n = 0; D.tasks.forEach(t => { if (t.status !== 'running' && !t.dismissed) { t.dismissed = true; n++; } }); return n; },
    clear_history: () => { const n = D.tasks.filter(t => t.status !== 'running').length; D.tasks = D.tasks.filter(t => t.status === 'running'); return n; },
    stop_task: () => { const t = D.tasks.find(x => x.id === args.id); t.status = 'stopped'; t.endedMs = Date.now(); },
    rerun_task: () => null, open_folder: () => null, open_url: () => null, hide_window: () => null,
  }[cmd];
  return Promise.resolve(r ? r() : null);
}

/* contour de focus : visible seulement à la navigation clavier (Tab) */
document.addEventListener('keydown', e => { if (e.key === 'Tab') $('#root').classList.add('kbd'); }, true);
document.addEventListener('mousedown', () => $('#root').classList.remove('kbd'), true);
