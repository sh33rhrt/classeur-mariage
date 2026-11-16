// Accueil et « À traiter » (conflits + modifications à valider).
import { esc, act, pill, timeAgo, daysLeft, fmtTime } from '../util.js';
import { store, op, setSettings, decide } from '../store.js';
import { conflicts, alerts } from '../logic.js';
import { editDoc, openAddChooser } from '../forms.js';

const COLL_NOUN = { moments: 'un moment', items: 'un élément', people: 'une personne', vendors: 'un prestataire', boxes: 'un carton', kits: 'un kit', zones: 'une zone', settings: 'les réglages' };
const FIELD = { start: 'début', end: 'fin', day: 'journée', boxId: 'carton', place: 'rangement', need: 'quantité nécessaire', have: 'quantité prête', title: 'titre', name: 'nom' };

export const pendingForMe = () => store.pending.filter((p) => p.status === 'pending' && p.by !== store.me);
export const pendingMine = () => store.pending.filter((p) => p.status === 'pending' && p.by === store.me);

function initial(name) { return esc((name || '?').slice(0, 1).toUpperCase()); }
export function avatar(name) {
  const i = (store.data.settings.names || []).indexOf(name);
  return `<span class="avatar ${i === 1 ? 'av-2' : 'av-1'}">${initial(name)}</span>`;
}

function conflictAction(c, a) {
  if (a.op) return act(() => op(a.op, 'Conflit résolu'));
  if (a.edit) return act(() => editDoc(a.edit.coll, a.edit.id));
  if (a.ignore) return act(() => setSettings({ ignored: [...(store.data.settings.ignored || []), c.key] }, 'Ignoré'));
  return '';
}

export function conflictCard(c) {
  return `<article class="card conflict">
    <div class="row-between">${pill(c.type, c.sev === 'ko' ? 'st-ko' : 'st-wip')}<span class="muted small">${esc(c.where)}</span></div>
    <div class="strong">${esc(c.title)}</div>
    <div class="muted">${esc(c.detail)}</div>
    <div class="row-gap wrap">${c.actions.map((a, i) => `<button type="button" class="btn ${i === 0 ? 'btn-primary' : 'btn-ghost'} btn-sm" data-act="${conflictAction(c, a)}">${esc(a.label)}</button>`).join('')}</div>
  </article>`;
}

// ---------------------------------------------------------------- Accueil
export function home() {
  const d = store.data;
  const C = conflicts();
  const A = alerts();
  const P = pendingForMe();
  const items = d.items;
  const ready = items.filter((i) => ['pret', 'emballe'].includes(i.status)).length;
  const confirmed = d.vendors.filter((v) => v.status === 'confirme').length;
  const kitsDone = d.kits.filter((k) => k.lines.length && k.lines.every((l) => l.done)).length;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0) + '%';
  const noOwner = d.moments.filter((m) => !(m.team || []).length).length;
  const noStore = items.filter((i) => !i.boxId && !i.place).length;
  const kpi = (href, label, value, unit, p, warn) => `<a class="card kpi" href="${href}"><span class="muted small strong">${label}</span><span class="big">${value}<span class="unit"> ${unit}</span></span><span class="bar"><span style="width:${p}"></span></span><span class="warn">${warn || '&nbsp;'}</span></a>`;

  const firstConf = C.slice(0, 3).map((c) => ({ sev: c.sev, title: c.title, detail: c.detail, href: '#/a-traiter' }));
  const list = [...firstConf, ...A];

  const recent = store.history.slice(-6).reverse();
  return `
  <header class="page-head">
    <div><p class="eyebrow">Tableau de bord</p><h1>Tout le jour J, au même endroit</h1></div>
    <div class="row-gap wrap"><a class="btn btn-ghost" href="#/classeur">Sortir le classeur</a><button type="button" class="btn btn-primary" data-act="${act(openAddChooser)}">+ Ajouter</button></div>
  </header>
  ${P.length ? `<a class="banner banner-wip" href="#/a-traiter"><strong>${P.length} modification${P.length > 1 ? 's' : ''} à valider</strong> proposée${P.length > 1 ? 's' : ''} par ${esc(P[0].by)} →</a>` : ''}
  <section class="grid-kpi" aria-label="Avancement">
    <div class="card kpi kpi-dark"><span class="small">Jour J dans</span><span class="big">${daysLeft(d.settings.weddingDate)} j</span><span class="small">Civil · Laotien · Marocain</span></div>
    ${kpi('#/deroule', 'Déroulé', d.moments.length, 'moments', pct(d.moments.length - noOwner, d.moments.length), noOwner ? noOwner + ' sans responsable' : '')}
    ${kpi('#/materiel', 'Matériel & déco', ready, '/ ' + items.length + ' prêts', pct(ready, items.length), noStore ? noStore + ' sans lieu de rangement' : '')}
    ${kpi('#/prestataires', 'Prestataires', confirmed, '/ ' + d.vendors.length + ' confirmés', pct(confirmed, d.vendors.length), '')}
    ${kpi('#/kits', 'Kits', kitsDone, '/ ' + d.kits.length + ' complets', pct(kitsDone, d.kits.length), '')}
  </section>
  <div class="cols">
    <section class="card col-3" aria-labelledby="h-al">
      <div class="row-between"><h2 id="h-al">À régler avant le jour J</h2>${list.length ? pill((C.length + A.length) + ' points ouverts', 'st-ko') : pill('Rien à signaler', 'st-ok')}</div>
      <p class="muted small">Détecté automatiquement à chaque modification.</p>
      ${list.length ? list.map((a) => `<div class="alert-row"><span class="dot ${a.sev}"></span><div class="grow"><div class="strong">${esc(a.title)}</div><div class="muted small">${esc(a.detail)}</div></div>${a.settingsDone ? `<button type="button" class="link-btn" data-act="${act(() => setSettings(a.settingsDone))}">${esc(a.doneLabel)}</button>` : `<a class="link-btn" href="${a.href}">Voir →</a>`}</div>`).join('') : '<p class="empty">Tout est en ordre pour l’instant.</p>'}
      ${C.length > 3 ? `<a class="link-btn" href="#/a-traiter">Voir les ${C.length} conflits →</a>` : ''}
    </section>
    <section class="card col-2" aria-labelledby="h-act">
      <div class="row-between"><h2 id="h-act">Dernières modifs</h2><a class="link-btn" href="#/historique">Tout voir</a></div>
      ${recent.length ? recent.map((e) => `<div class="feed-row">${e.by ? avatar(e.by) : '<span class="avatar">·</span>'}<div><div>${esc(describe(e))}</div><div class="muted small">${timeAgo(e.at)}</div></div></div>`).join('') : '<p class="empty">Aucune modification pour l’instant.</p>'}
    </section>
  </div>`;
}

export function describe(e) {
  const who = e.by || 'Sauvegarde';
  const noun = COLL_NOUN[e.coll] || '';
  if (e.type === 'create') return `${who} a ajouté ${noun} « ${e.label} »`;
  if (e.type === 'delete') return `${who} a supprimé ${noun} « ${e.label} »`;
  if (e.type === 'update') {
    const keys = Object.keys(e.after || {});
    if (e.coll === 'kits' && keys.includes('lines')) return `${who} a mis à jour la liste du kit « ${e.label} »`;
    const f = keys.map((k) => FIELD[k]).filter(Boolean);
    return `${who} a modifié ${noun} « ${e.label} »${f.length ? ' (' + f.join(', ') + ')' : ''}`;
  }
  if (e.type === 'undo') return `${who} a annulé une modification sur « ${e.label} »`;
  return `${who} : ${e.label}`;
}

// ---------------------------------------------------------------- À traiter
function pendingCard(p, mine) {
  const o = p.op;
  let before = '', after = '';
  if (o.type === 'delete') { before = p.label; after = 'Supprimé'; }
  else if (o.type === 'create') { before = '—'; after = p.label + (o.data.start ? ' · ' + (o.data.day === 'jourj' ? '' : o.data.day + ' ') + fmtTime(o.data.start) + '–' + fmtTime(o.data.end) : ''); }
  else {
    const cur = p.current || {};
    const keys = Object.keys(o.data);
    before = keys.map((k) => (FIELD[k] || k) + ' : ' + show(cur[k], k)).join(' · ');
    after = keys.map((k) => (FIELD[k] || k) + ' : ' + show(o.data[k], k)).join(' · ');
  }
  return `<article class="card">
    <div class="row-gap">${avatar(p.by)}<div><strong>${esc(mine ? 'Tu' : p.by)}</strong> ${mine ? 'as proposé' : 'propose'} : ${esc(p.reason.toLowerCase())} — « ${esc(p.label)} »<div class="muted small">${timeAgo(p.at)}</div></div></div>
    <div class="diff"><span class="del">${esc(before)}</span><span class="add">${esc(after)}</span></div>
    <div class="row-gap wrap">${mine
      ? `<span class="muted small grow">En attente de ${esc((store.data.settings.names || []).find((n) => n !== store.me) || '')}</span><button type="button" class="btn btn-ghost btn-sm" data-act="${act(() => decide(p.id, 'cancel'))}">Retirer</button>`
      : `<button type="button" class="btn btn-primary btn-sm" data-act="${act(() => decide(p.id, 'approve'))}">Valider</button><button type="button" class="btn btn-ghost btn-sm" data-act="${act(() => decide(p.id, 'reject'))}">Refuser</button>`}</div>
  </article>`;
}

function show(v, k) {
  if (v == null || v === '') return '—';
  if (k === 'start' || k === 'end') return fmtTime(v);
  if (k === 'boxId') { const b = store.data.boxes.find((x) => x.id === v); return b ? 'Carton ' + b.num : '—'; }
  if (k === 'day') return { veille: 'veille', jourj: 'jour J', lendemain: 'lendemain' }[v] || v;
  return String(v);
}

export function todo() {
  const C = conflicts();
  const P = pendingForMe();
  const M = pendingMine();
  const r = store.data.settings.rules || {};
  const rule = (k, label) => `<label class="check"><input type="checkbox" data-change="${act((el) => setSettings({ rules: { ...r, [k]: el.checked } }, 'Règle mise à jour'))}"${r[k] ? ' checked' : ''}> ${label}</label>`;
  const ignored = (store.data.settings.ignored || []).length;
  return `
  <header class="page-head"><div><p class="eyebrow">À traiter</p><h1>Ce qui coince, ce qui attend ton avis</h1><p class="muted">L'app recroise le déroulé, le matériel, l'équipe et les prestataires à chaque modification. Rien ne se corrige tout seul : on choisit la solution.</p></div></header>
  <div class="cols">
    <section class="col-3 stack" aria-labelledby="h-c">
      <div class="row-gap"><h2 id="h-c">Conflits</h2>${pill(C.length + ' ouvert' + (C.length > 1 ? 's' : ''), C.length ? 'st-ko' : 'st-ok')}</div>
      ${C.length ? C.map(conflictCard).join('') : '<div class="card empty">Aucun conflit. Bravo.</div>'}
      ${ignored ? `<button type="button" class="link-btn" data-act="${act(() => setSettings({ ignored: [] }, 'Conflits ignorés réaffichés'))}">Réafficher les ${ignored} point${ignored > 1 ? 's' : ''} ignoré${ignored > 1 ? 's' : ''}</button>` : ''}
    </section>
    <section class="col-2 stack" aria-labelledby="h-v">
      <div class="row-gap"><h2 id="h-v">À valider par toi</h2>${pill(String(P.length), P.length ? 'st-wip' : 'st-ok')}</div>
      ${P.length ? P.map((p) => pendingCard(p, false)).join('') : '<div class="card empty">Rien à valider.</div>'}
      ${M.length ? `<h3>En attente de l'autre</h3>${M.map((p) => pendingCard(p, true)).join('')}` : ''}
      <div class="card card-flat stack-sm">
        <div class="strong small">Ce qui demande la validation de l'autre</div>
        ${rule('delete', 'Supprimer quelque chose')}
        ${rule('schedule', 'Changer un horaire du déroulé')}
        ${rule('add', 'Ajouter un moment ou un prestataire')}
        ${rule('storage', 'Changer un rangement ou une quantité')}
      </div>
    </section>
  </div>`;
}
