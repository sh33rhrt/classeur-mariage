// Déroulé : veille / jour J / lendemain, vues par public, fiche du moment avec ses cartons.
import { esc, act, pill, fmtTime, DAYS, KINDS, ITEM_STATUS, sortByTime } from '../util.js';
import { store, personLabel, zoneName, boxLabel } from '../store.js';
import { conflicts, boxesForMoment, itemsForMoment } from '../logic.js';
import { momentForm, itemForm, editDoc } from '../forms.js';

export const ui = { day: 'jourj', view: 0, sel: null };
const VIEWS = ['Tout', 'Mariés', 'Invités', 'Équipe', 'Prestataires'];

const vendorName = (id) => { const v = store.data.vendors.find((x) => x.id === id); return v ? v.cat : ''; };

function line(m) {
  const team = (m.team || []).map(personLabel).join(', ');
  switch (ui.view) {
    case 1: return m.couple ? 'Mariés : ' + m.couple : 'Mariés : —';
    case 2: return m.guests || '—';
    case 3: return team ? 'Équipe : ' + team : 'Aucun responsable';
    case 4: return (m.vendors || []).map(vendorName).filter(Boolean).join(' · ') || 'Aucun prestataire';
    default: return m.guests ? 'Invités : ' + m.guests : (team ? 'Équipe : ' + team : '');
  }
}

function flag(m, C) {
  if (C.some((c) => c.sev === 'ko' && (c.momentIds || []).includes(m.id))) return pill('Conflit', 'st-ko');
  if (m.outdoor && !m.planB) return pill('Plan B manquant', 'st-ko');
  const its = itemsForMoment(m);
  if (its.some((i) => i.status === 'a_acheter' || (i.need && i.have < i.need))) return pill('Matériel manquant', 'st-wip');
  if (!(m.team || []).length) return pill('Sans responsable', 'st-wip');
  return pill('OK', 'st-ok');
}

const boxChips = (bs) => (bs.length ? `<span class="box-chips" aria-label="Cartons">${bs.map((b) => `<span class="box-chip" title="${esc(b.name || '')}">${esc(b.num)}</span>`).join('')}</span>` : '');

export function deroule() {
  const d = store.data;
  const C = conflicts();
  const list = d.moments.filter((m) => m.day === ui.day).sort(sortByTime);
  if (!list.find((m) => m.id === ui.sel)) ui.sel = list[0] ? list[0].id : null;
  const sel = list.find((m) => m.id === ui.sel);

  return `
  <header class="page-head">
    <div><p class="eyebrow">Déroulé</p><h1>Heure par heure</h1></div>
    <button type="button" class="btn btn-primary" data-act="${act(() => momentForm(null, { day: ui.day }))}">+ Ajouter un moment</button>
  </header>
  <div class="row-between wrap">
    <div class="seg-group" role="group" aria-label="Journée">${DAYS.map((x) => `<button type="button" class="seg${ui.day === x.id ? ' seg-on' : ''}" aria-pressed="${ui.day === x.id}" data-act="${act(() => { ui.day = x.id; ui.sel = null; window.rerender(); })}">${x.label} <span class="count">${d.moments.filter((m) => m.day === x.id).length}</span></button>`).join('')}</div>
    <div class="seg-group" role="group" aria-label="Vue">${VIEWS.map((v, i) => `<button type="button" class="seg${ui.view === i ? ' seg-on' : ''}" aria-pressed="${ui.view === i}" data-act="${act(() => { ui.view = i; window.rerender(); })}">${v}</button>`).join('')}</div>
  </div>
  <div class="cols">
    <section class="col-3 stack-xs" aria-label="Moments">
      ${list.length ? list.map((m) => `
        <button type="button" class="moment${m.id === ui.sel ? ' moment-on' : ''}" data-act="${act(() => { ui.sel = m.id; window.rerender(); if (window.innerWidth < 900) document.getElementById('detail')?.scrollIntoView({ behavior: 'smooth' }); })}">
          <span class="m-time">${fmtTime(m.start) || '—'}</span>
          <span class="m-bar" style="background:${(KINDS[m.kind] || KINDS.logistique).color}"></span>
          <span class="m-body"><span class="strong">${esc(m.title)}</span><span class="muted small">${esc(line(m))}</span></span>
          <span class="m-side"><span class="muted small">${esc(zoneName(m.zoneId))}</span>${boxChips(boxesForMoment(m))}${flag(m, C)}</span>
        </button>`).join('') : `<div class="card empty">Aucun moment ${ui.day === 'veille' ? 'la veille' : ui.day === 'lendemain' ? 'le lendemain' : 'le jour J'} pour l'instant.</div>`}
    </section>
    <aside id="detail" class="card col-2 stack" aria-label="Détail du moment">${sel ? detail(sel, C) : '<p class="empty">Sélectionnez un moment.</p>'}</aside>
  </div>`;
}

function detail(m, C) {
  const mc = C.filter((c) => (c.momentIds || []).includes(m.id));
  const bs = boxesForMoment(m);
  const its = itemsForMoment(m);
  const manual = new Set(m.boxIds || []);
  return `
    <div>
      <div class="row-gap wrap">${pill(fmtTime(m.start) + (m.end ? ' → ' + fmtTime(m.end) : ''), 'st-ok')}${m.zoneId ? pill(zoneName(m.zoneId)) : ''}${pill((KINDS[m.kind] || KINDS.logistique).label)}</div>
      <h2 class="detail-title">${esc(m.title)}</h2>
      <p class="muted">Responsable : <strong class="ink">${esc((m.team || []).map(personLabel).join(', ') || '—')}</strong></p>
    </div>
    ${mc.map((c) => `<div class="banner ${c.sev === 'ko' ? 'banner-ko' : 'banner-wip'}"><span><strong>${esc(c.type)} :</strong> ${esc(c.title)}</span><a href="#/a-traiter">Résoudre →</a></div>`).join('')}
    <div class="grid-2">
      <div class="soft"><div class="label-xs">Les invités</div><div>${esc(m.guests || '—')}</div></div>
      <div class="soft"><div class="label-xs">Les mariés</div><div>${esc(m.couple || '—')}</div></div>
    </div>
    <div><div class="strong small mb">Prestataires sur ce moment</div><div class="row-gap wrap">${(m.vendors || []).map((id) => pill(vendorName(id))).join('') || '<span class="muted small">Aucun</span>'}</div></div>

    <div>
      <div class="row-between mb"><span class="strong small">Cartons à apporter</span><a class="link-btn" href="#/etiquettes">Étiquettes</a></div>
      ${bs.length ? bs.map((b) => `<div class="list-row">
          <span class="box-chip lg">${esc(b.num)}</span>
          <span class="grow"><span class="strong">${esc(b.name || boxLabel(b.id))}</span><span class="muted small block">Stocké : ${esc(b.place || '—')}${b.zoneId ? ' · va en ' + esc(zoneName(b.zoneId)) : ''}</span></span>
          <span class="muted small">${manual.has(b.id) ? 'ajouté à la main' : 'via le matériel'}</span>
        </div>`).join('') : '<p class="muted small">Aucun carton : rattachez du matériel rangé en carton, ou ajoutez un carton dans « Modifier ».</p>'}
    </div>

    <div>
      <div class="row-between mb"><span class="strong small">Éléments à prévoir</span><button type="button" class="link-btn" data-act="${act(() => itemForm(null, { momentId: m.id, zoneId: m.zoneId }))}">+ Ajouter</button></div>
      ${its.length ? its.map((i) => `<button type="button" class="list-row as-btn" data-act="${act(() => editDoc('items', i.id))}">
          <span class="grow">${esc(i.name)} <span class="muted">× ${i.need || 0}</span></span>
          <span class="muted small">${esc(i.boxId ? boxLabel(i.boxId) : i.place || 'Non rangé')}</span>
          ${pill((ITEM_STATUS[i.status] || {}).label || '', (ITEM_STATUS[i.status] || {}).cls)}
        </button>`).join('') : '<p class="muted small">Aucun élément rattaché.</p>'}
    </div>
    ${m.outdoor || m.planB ? `<div class="soft-butter"><strong>Plan B pluie :</strong> ${esc(m.planB || 'à renseigner')}</div>` : ''}
    ${m.notes ? `<div class="muted"><strong class="ink">Musique / notes :</strong> ${esc(m.notes)}</div>` : ''}
    <div class="row-gap"><button type="button" class="btn btn-ghost" data-act="${act(() => momentForm(m))}">Modifier</button></div>`;
}
