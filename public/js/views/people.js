// Qui fait quoi (avec charge par personne) et prestataires.
import { esc, act, pill, fmtTime, dayLabel, DAYS, VENDOR_STATUS, sortMoments } from '../util.js';
import { store, update, personLabel, personShort } from '../store.js';
import { loadFor, rebalance, momentsOf } from '../logic.js';
import { personForm, vendorForm, momentForm } from '../forms.js';

export const ui = { loadDay: 'jourj' };

const initials = (s) => esc((s || '?').split(/[\s'’]+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?');
const AV = [['#1F2E5A', '#F4E4A8'], ['#F4E4A8', '#1F2E5A'], ['#F6DEDA', '#8E2A20'], ['#DCE4F2', '#1F2E5A'], ['#ECE8DD', '#1B2440']];

export function equipe() {
  const d = store.data;
  const rows = loadFor(ui.loadDay);
  const sug = rebalance(ui.loadDay);
  const hours = [6, 10, 14, 18, 22, 26].map((h) => ({ l: String(h % 24).padStart(2, '0') + 'h', left: ((h - 6) / 22) * 100 }));
  const noTeam = d.moments.filter((m) => !(m.team || []).length);
  return `
  <header class="page-head">
    <div><p class="eyebrow">Qui fait quoi</p><h1>Une personne, ses missions, son heure</h1><p class="muted">Les missions se remplissent depuis le déroulé et le matériel. Chaque carte devient une page du classeur.</p></div>
    <button type="button" class="btn btn-primary" data-act="${act(() => personForm(null))}">+ Ajouter une personne</button>
  </header>
  ${noTeam.length ? `<div class="banner banner-ko"><span><strong>${noTeam.length} moment${noTeam.length > 1 ? 's' : ''} sans personne :</strong> ${noTeam.slice().sort(sortMoments).map((m) => esc(m.title) + ' (' + dayLabel(m.day) + ' ' + fmtTime(m.start) + ')').join(' · ')}</span><a href="#/deroule">Assigner →</a></div>` : ''}

  <section class="card stack-sm" aria-labelledby="h-charge">
    <div class="row-between wrap">
      <h2 id="h-charge">Charge de la journée</h2>
      <div class="row-gap wrap">
        <div class="seg-group" role="group" aria-label="Journée">${DAYS.map((x) => `<button type="button" class="seg${ui.loadDay === x.id ? ' seg-on' : ''}" aria-pressed="${ui.loadDay === x.id}" data-act="${act(() => { ui.loadDay = x.id; window.rerender(); })}">${x.label}</button>`).join('')}</div>
        <span class="legend"><span class="sw"></span>Mission</span><span class="legend"><span class="sw ko"></span>Chevauchement</span>
      </div>
    </div>
    <div class="table-box"><div class="load">
      <div class="load-row head"><span class="load-name"></span><div class="load-hours">${hours.map((h) => `<span style="left:${h.left.toFixed(2)}%">${h.l}</span>`).join('')}</div><span class="load-tag"></span></div>
      ${rows.map((r) => `<div class="load-row">
        <span class="load-name">${esc(personLabel(r.p.id))}</span>
        <div class="load-track">${r.blocks.map((b) => `<button type="button" class="load-block${b.hit ? ' ko' : ''}" style="left:${b.left.toFixed(2)}%;width:${b.width.toFixed(2)}%" title="${esc(fmtTime(b.m.start) + ' ' + b.m.title)}" aria-label="${esc(fmtTime(b.m.start) + ' ' + b.m.title)}" data-act="${act(() => momentForm(b.m))}"></button>`).join('')}</div>
        <span class="load-tag">${r.clash ? pill('Chevauchement', 'st-ko') : r.count >= 6 ? pill(r.count + ' missions · chargé', 'st-wip') : r.count <= 1 ? pill(r.count + ' mission · dispo', 'st-ok') : pill(r.count + ' missions')}</span>
      </div>`).join('')}
    </div></div>
    ${sug ? `<div class="soft-butter row-between wrap"><span><strong>Suggestion :</strong> confier « ${esc(sug.m.title)} · ${fmtTime(sug.m.start)} » à ${esc(personLabel(sug.to.id))} pour alléger ${esc(personLabel(sug.from.id))}.</span><button type="button" class="btn btn-primary btn-sm" data-act="${act(() => update('moments', sug.m.id, { team: [...new Set((sug.m.team || []).filter((x) => x !== sug.from.id).concat(sug.to.id))] }, 'Mission réassignée'))}">Réassigner</button></div>` : ''}
  </section>

  <div class="grid-cards wide">
    ${d.people.map((p, i) => {
      const ms = momentsOf(p.id);
      const installs = d.items.filter((it) => it.installId === p.id);
      const picks = d.items.filter((it) => it.pickupId === p.id);
      const keeps = d.kits.filter((k) => k.keeperId === p.id).map((k) => k.name);
      const envel = d.vendors.filter((v) => v.balanceOnDay && v.balanceHolderId === p.id).map((v) => 'Enveloppe ' + v.cat);
      const [bg, fg] = AV[i % AV.length];
      return `<section class="card stack-sm">
        <div class="row-gap"><span class="avatar lg" style="background:${bg};color:${fg}">${initials(p.role)}</span><div class="grow"><h2>${esc(p.role)}</h2><div class="muted small">${esc(p.name || '[Prénom]')} · ${esc(p.phone || '[Téléphone]')}</div></div>${pill(ms.length + ' mission' + (ms.length > 1 ? 's' : ''))}</div>
        ${keeps.length || envel.length ? `<div class="row-gap wrap">${[...keeps, ...envel].map((k) => pill('Garde : ' + k, 'st-wip')).join('')}</div>` : ''}
        <div>${ms.map((m) => `<div class="mission"><span class="m-when">${m.day !== 'jourj' ? esc(dayLabel(m.day)) + ' ' : ''}${fmtTime(m.start)}</span><span class="grow">${esc(m.title)}</span></div>`).join('') || '<p class="muted small">Aucun moment assigné.</p>'}</div>
        ${installs.length ? `<div class="muted small"><strong class="ink">Installe :</strong> ${installs.map((it) => esc(it.name)).join(', ')}</div>` : ''}
        ${picks.length ? `<div class="muted small"><strong class="ink">Récupère après :</strong> ${picks.map((it) => esc(it.name)).join(', ')}</div>` : ''}
        <button type="button" class="link-btn" data-act="${act(() => personForm(p))}">Modifier</button>
      </section>`;
    }).join('')}
  </div>`;
}

export function prestataires() {
  const d = store.data;
  const meals = d.vendors.filter((v) => v.meal);
  const soldes = d.vendors.filter((v) => v.balanceOnDay);
  const elec = d.vendors.filter((v) => (v.needs || []).some((n) => /lectri|prise/i.test(n)));
  const time = (v) => (v.arrivalDay && v.arrivalDay !== 'jourj' ? dayLabel(v.arrivalDay) + ' ' : '') + (v.arrival ? fmtTime(v.arrival) : '<span class="ko">[Arrivée ?]</span>');
  return `
  <header class="page-head">
    <div><p class="eyebrow">Prestataires</p><h1>Qui arrive quand, et ce qu'il lui faut</h1></div>
    <button type="button" class="btn btn-primary" data-act="${act(() => vendorForm(null))}">+ Ajouter un prestataire</button>
  </header>
  <div class="grid-kpi small-kpi">
    <div class="card"><div class="muted small">Repas prestataires</div><div class="mid">${meals.length}</div><div class="muted small">${d.settings.mealsConfirmed ? 'Transmis au traiteur' : '<span class="ko">À transmettre au traiteur</span>'}</div></div>
    <div class="card"><div class="muted small">Soldes à remettre le jour J</div><div class="mid">${soldes.length} enveloppe${soldes.length > 1 ? 's' : ''}</div><div class="muted small">${soldes.filter((v) => !v.balanceHolderId).length ? '<span class="ko">' + soldes.filter((v) => !v.balanceHolderId).length + ' sans personne désignée</span>' : 'Toutes assignées'}</div></div>
    <div class="card"><div class="muted small">Besoin d'électricité</div><div class="mid">${elec.length}</div><div class="muted small">${esc(elec.map((v) => v.cat).join(', '))}</div></div>
  </div>
  <section class="card table-box" aria-label="Liste des prestataires">
    ${d.vendors.length ? `<table class="table">
      <thead><tr><th>Prestataire</th><th>Sur place</th><th>Contact jour J</th><th>Besoins sur place</th><th>Solde jour J</th><th>Statut</th></tr></thead>
      <tbody>${d.vendors.map((v) => `<tr class="clickable" tabindex="0" data-act="${act(() => vendorForm(v))}">
        <td><div class="strong">${esc(v.cat)}</div><div class="muted small">${esc(v.name || '')}</div></td>
        <td class="nowrap"><strong>${time(v)}</strong><span class="muted"> → ${esc(fmtTime(v.departure) || '—')}</span></td>
        <td class="small">${esc([v.contact, v.phone].filter(Boolean).join(' · ') || '—')}</td>
        <td><div class="row-gap wrap">${(v.needs || []).map((n) => pill(n)).join('')}${v.meal ? pill('Repas presta') : ''}</div></td>
        <td class="small">${v.balanceOnDay ? (v.balanceHolderId ? 'Enveloppe · ' + esc(personShort(v.balanceHolderId)) : '<span class="ko">Enveloppe · [À assigner]</span>') : '—'}${v.amountNote ? '<div class="muted">' + esc(v.amountNote) + '</div>' : ''}</td>
        <td>${pill((VENDOR_STATUS[v.status] || {}).label || '—', (VENDOR_STATUS[v.status] || {}).cls)}</td>
      </tr>`).join('')}</tbody></table>` : '<p class="empty">Aucun prestataire pour l’instant.</p>'}
  </section>`;
}

