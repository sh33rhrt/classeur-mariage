// Le classeur : choix du destinataire, des onglets, aperçu et impression (PDF via le navigateur).
import { esc, act, fmtTime, dayLabel, DAYS, sortMoments } from '../util.js';
import { store, personLabel, personShort, zoneName, boxLabel, byId } from '../store.js';
import { boxesForMoment, itemsForMoment, momentsOf } from '../logic.js';

export const ui = { aud: 'wp', off: {} };

const AUD = {
  wp: { label: 'Wedding planner', desc: 'Tout le dossier, plan d’installation compris', cover: 'Dossier wedding planner', secs: ['contacts', 'deroule', 'fiches', 'equipe', 'presta', 'zones', 'kits', 'demontage'] },
  temoins: { label: 'Témoins', desc: 'Leurs missions, kits, contacts et le déroulé', cover: 'Dossier témoins', secs: ['contacts', 'deroule', 'fiches', 'equipe', 'kits', 'demontage'] },
  presta: { label: 'Prestataires', desc: 'Horaires, accès, contact sur place', cover: 'Fiche prestataires', secs: ['contacts', 'deroule', 'presta'] }
};
const SEC = {
  contacts: 'Contacts & urgences', deroule: 'Déroulé heure par heure', fiches: 'Fiches des moments (cartons et matériel)', equipe: 'Qui fait quoi',
  presta: 'Prestataires', zones: 'Matériel par zone', kits: 'Kits & boîte à outils', demontage: 'Démontage & retours du lendemain'
};

const vName = (id) => (byId('vendors', id) || {}).cat || '';
const box = (cb) => `<span class="pbox">${cb ? '✓' : ''}</span>`;

function contacts(aud) {
  const d = store.data;
  return `<h2>Contacts &amp; urgences</h2>
    ${d.settings.emergency ? `<p class="lead"><strong>Urgence :</strong> ${esc(d.settings.emergency)}</p>` : ''}
    ${aud !== 'presta' ? `<table class="ptable"><thead><tr><th>Rôle</th><th>Prénom</th><th>Téléphone</th></tr></thead><tbody>${d.people.map((p) => `<tr><td>${esc(p.role)}</td><td>${esc(p.name || '')}</td><td>${esc(p.phone || '')}</td></tr>`).join('')}</tbody></table>` : ''}
    <h3>Prestataires</h3>
    <table class="ptable"><thead><tr><th>Métier</th><th>Nom</th><th>Contact</th><th>Téléphone</th></tr></thead><tbody>${d.vendors.map((v) => `<tr><td>${esc(v.cat)}</td><td>${esc(v.name || '')}</td><td>${esc(v.contact || '')}</td><td>${esc(v.phone || '')}</td></tr>`).join('')}</tbody></table>`;
}

function deroule(aud) {
  const d = store.data;
  return `<h2>Déroulé heure par heure</h2>` + DAYS.map((day) => {
    let ms = d.moments.filter((m) => m.day === day.id).sort(sortMoments);
    if (aud === 'presta') ms = ms.filter((m) => (m.vendors || []).length);
    if (!ms.length) return '';
    return `<h3>${day.label}</h3><table class="ptable"><thead><tr><th>Heure</th><th>Moment</th><th>Zone</th><th>Responsable</th><th>Prestataires</th>${aud !== 'presta' ? '<th>Cartons</th>' : ''}</tr></thead><tbody>
      ${ms.map((m) => `<tr><td class="nowrap">${fmtTime(m.start)}${m.end ? '–' + fmtTime(m.end) : ''}</td><td><strong>${esc(m.title)}</strong>${m.guests && aud !== 'presta' ? `<div class="small">Invités : ${esc(m.guests)}</div>` : ''}</td><td>${esc(zoneName(m.zoneId))}</td><td>${esc((m.team || []).map(personShort).join(', '))}</td><td>${esc((m.vendors || []).map(vName).join(', '))}</td>${aud !== 'presta' ? `<td>${esc(boxesForMoment(m).map((b) => b.num).join(', '))}</td>` : ''}</tr>`).join('')}
    </tbody></table>`;
  }).join('');
}

function fiches() {
  const d = store.data;
  return `<h2>Fiches des moments</h2>` + d.moments.slice().sort(sortMoments).map((m) => {
    const its = itemsForMoment(m); const bs = boxesForMoment(m);
    return `<div class="pfiche">
      <div class="pfiche-time">${m.day !== 'jourj' ? esc(dayLabel(m.day)) + ' · ' : ''}${fmtTime(m.start)}${m.end ? ' → ' + fmtTime(m.end) : ''}</div>
      <h3>${esc(m.title)}</h3>
      <p class="small"><strong>Zone :</strong> ${esc(zoneName(m.zoneId) || '—')} · <strong>Responsable :</strong> ${esc((m.team || []).map(personLabel).join(', ') || '—')}${m.outdoor || m.planB ? ` · <strong>Plan B pluie :</strong> ${esc(m.planB || 'à définir')}` : ''}</p>
      ${m.guests || m.couple ? `<p class="small">${m.guests ? `<strong>Invités :</strong> ${esc(m.guests)} ` : ''}${m.couple ? `<strong>Mariés :</strong> ${esc(m.couple)}` : ''}</p>` : ''}
      ${bs.length ? `<p class="small"><strong>Cartons à apporter :</strong> ${bs.map((b) => esc(b.num + (b.name ? ' (' + b.name + ')' : ''))).join(', ')}</p>` : ''}
      ${its.length ? `<table class="ptable"><thead><tr><th></th><th>Élément</th><th>Qté</th><th>Rangé où</th><th>Installé par</th></tr></thead><tbody>${its.map((i) => `<tr><td>${box()}</td><td>${esc(i.name)}</td><td>${i.need || ''}</td><td>${esc(i.boxId ? boxLabel(i.boxId) : i.place || '')}</td><td>${esc(personShort(i.installId))}</td></tr>`).join('')}</tbody></table>` : ''}
      ${(m.vendors || []).length ? `<p class="small"><strong>Prestataires :</strong> ${esc(m.vendors.map(vName).join(', '))}</p>` : ''}
      ${m.notes ? `<p class="small"><strong>Notes :</strong> ${esc(m.notes)}</p>` : ''}
    </div>`;
  }).join('');
}

function equipe() {
  const d = store.data;
  return `<h2>Qui fait quoi</h2>` + d.people.map((p) => {
    const ms = momentsOf(p.id);
    const inst = d.items.filter((i) => i.installId === p.id); const pick = d.items.filter((i) => i.pickupId === p.id);
    const kits = d.kits.filter((k) => k.keeperId === p.id); const env = d.vendors.filter((v) => v.balanceOnDay && v.balanceHolderId === p.id);
    return `<div class="pfiche"><h3>${esc(p.role)}${p.name ? ' — ' + esc(p.name) : ''}</h3>${p.phone ? `<p class="small">${esc(p.phone)}</p>` : ''}
      ${kits.length || env.length ? `<p class="small"><strong>Garde :</strong> ${esc([...kits.map((k) => k.name + (k.container ? ' (' + k.container + ')' : '')), ...env.map((v) => 'enveloppe ' + v.cat)].join(', '))}</p>` : ''}
      ${ms.length ? `<table class="ptable"><tbody>${ms.map((m) => `<tr><td class="nowrap">${m.day !== 'jourj' ? esc(dayLabel(m.day)) + ' ' : ''}${fmtTime(m.start)}</td><td>${esc(m.title)}</td><td>${esc(zoneName(m.zoneId))}</td></tr>`).join('')}</tbody></table>` : '<p class="small">Aucun moment assigné.</p>'}
      ${inst.length ? `<p class="small"><strong>Installe :</strong> ${esc(inst.map((i) => i.name).join(', '))}</p>` : ''}
      ${pick.length ? `<p class="small"><strong>Récupère après :</strong> ${esc(pick.map((i) => i.name).join(', '))}</p>` : ''}
    </div>`;
  }).join('');
}

function presta(aud) {
  const d = store.data;
  return `<h2>Prestataires</h2><table class="ptable"><thead><tr><th>Prestataire</th><th>Arrivée</th><th>Départ</th><th>Besoins</th>${aud === 'wp' ? '<th>Solde jour J</th>' : ''}</tr></thead><tbody>
    ${d.vendors.map((v) => `<tr><td><strong>${esc(v.cat)}</strong><div class="small">${esc(v.name || '')}</div></td><td>${v.arrivalDay && v.arrivalDay !== 'jourj' ? esc(dayLabel(v.arrivalDay)) + ' ' : ''}${esc(fmtTime(v.arrival) || '?')}</td><td>${esc(fmtTime(v.departure) || '')}</td><td>${esc([...(v.needs || []), v.meal ? 'repas' : ''].filter(Boolean).join(', '))}</td>${aud === 'wp' ? `<td>${v.balanceOnDay ? 'Enveloppe · ' + esc(personShort(v.balanceHolderId) || 'à assigner') : ''}</td>` : ''}</tr>`).join('')}
  </tbody></table>`;
}

function zones() {
  const d = store.data;
  const zs = [...d.zones, { id: '', name: 'Sans zone' }];
  return `<h2>Matériel par zone</h2>` + zs.map((z) => {
    const its = d.items.filter((i) => (i.zoneId || '') === z.id);
    if (!its.length) return '';
    return `<h3>${esc(z.name)}</h3><table class="ptable"><thead><tr><th></th><th>Élément</th><th>Qté</th><th>Rangé où</th><th>Pour</th><th>Installe</th></tr></thead><tbody>${its.map((i) => { const m = byId('moments', i.momentId); return `<tr><td>${box()}</td><td>${esc(i.name)}</td><td>${i.need || ''}</td><td>${esc(i.boxId ? boxLabel(i.boxId) : i.place || '')}</td><td>${m ? fmtTime(m.start) + ' ' + esc(m.title) : ''}</td><td>${esc(personShort(i.installId))}</td></tr>`; }).join('')}</tbody></table>`;
  }).join('');
}

function kits() {
  return `<h2>Kits &amp; boîte à outils</h2>` + store.data.kits.map((k) => `<div class="pfiche"><h3>${esc(k.name)}</h3><p class="small">Gardé par ${esc(personLabel(k.keeperId) || '—')} · ${esc(k.container || '')}</p>
    <div class="pcols">${k.lines.map((l) => `<div class="small">${box()} ${esc(l.name)} × ${l.qty}</div>`).join('')}</div></div>`).join('');
}

function demontage() {
  const d = store.data;
  const ms = d.moments.filter((m) => m.day === 'lendemain').sort(sortMoments);
  const byP = {};
  for (const i of d.items.filter((x) => x.momentId || x.boxId)) { const k = i.pickupId || ''; (byP[k] = byP[k] || []).push(i); }
  return `<h2>Démontage &amp; retours du lendemain</h2>
    ${ms.length ? `<h3>Lendemain</h3><table class="ptable"><tbody>${ms.map((m) => `<tr><td class="nowrap">${fmtTime(m.start)}</td><td>${esc(m.title)}</td><td>${esc((m.team || []).map(personShort).join(', ') || 'à assigner')}</td></tr>`).join('')}</tbody></table>` : ''}
    <h3>Qui récupère quoi</h3>
    ${Object.entries(byP).map(([pid, its]) => `<p class="small"><strong>${esc(pid ? personLabel(pid) : 'Personne désignée')} :</strong> ${esc(its.map((i) => i.name).join(', '))}</p>`).join('')}
    <h3>Cartons à rapporter</h3>
    <div class="pcols">${d.boxes.map((b) => `<div class="small">${box()} ${esc(b.num)} ${esc(b.name || '')} → ${esc(b.place || '?')}</div>`).join('')}</div>`;
}

const RENDER = { contacts, deroule, fiches, equipe, presta, zones, kits, demontage };

export function classeur() {
  const d = store.data;
  const a = AUD[ui.aud];
  const secs = a.secs.filter((s) => !ui.off[ui.aud + ':' + s]);
  const version = new Date().toLocaleDateString('fr-FR');
  return `
  <div class="no-print stack">
    <header class="page-head"><div><p class="eyebrow">Le classeur</p><h1>Tout remettre en pages</h1><p class="muted">Choisissez pour qui, puis « Imprimer » : votre navigateur propose aussi « Enregistrer en PDF ». Chaque destinataire ne reçoit que ce qui le concerne.</p></div></header>
    <div class="grid-aud">${Object.entries(AUD).map(([k, x]) => `<button type="button" class="aud${ui.aud === k ? ' aud-on' : ''}" aria-pressed="${ui.aud === k}" data-act="${act(() => { ui.aud = k; window.rerender(); })}"><span class="aud-title">${x.label}</span><span class="muted small">${x.desc}</span></button>`).join('')}</div>
    <div class="card stack-xs"><div class="strong small">Onglets</div>
      ${a.secs.map((s, i) => `<label class="check check-row"><input type="checkbox"${ui.off[ui.aud + ':' + s] ? '' : ' checked'} data-change="${act((el) => { ui.off[ui.aud + ':' + s] = !el.checked; window.rerender(); })}"><span class="tab-num">${String(i + 1).padStart(2, '0')}</span> ${SEC[s]}</label>`).join('')}
    </div>
    <div class="row-gap wrap"><button type="button" class="btn btn-primary" data-act="${act(() => window.print())}">Imprimer / PDF</button><span class="muted small">Chaque page porte la date du ${version}, pour savoir quelle version est à jour.</span></div>
    <h2>Aperçu</h2>
  </div>
  <div class="print-doc" data-foot="${esc(d.settings.names.join(' & ') + ' · ' + a.cover + ' · version du ' + version)}">
    <section class="ppage pcover">
      <div class="eyebrow">${esc(a.cover)}</div>
      <div class="script big-script">${esc(d.settings.names[0])}<br>&amp; ${esc(d.settings.names[1])}</div>
      <div class="pcover-date">${esc(new Date(d.settings.weddingDate + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }))} · Le classeur du jour J</div>
      <ol class="ptoc">${secs.map((s) => `<li>${SEC[s]}</li>`).join('')}</ol>
      <div class="pcover-foot">${d.settings.emergency ? 'Urgence : ' + esc(d.settings.emergency) + ' — ' : ''}Version du ${version}</div>
    </section>
    ${secs.map((s, i) => `<section class="ppage"><div class="prun">${esc(d.settings.names.join(' & '))} · Onglet ${String(i + 1).padStart(2, '0')} · ${esc(a.cover)} · version du ${version}</div>${RENDER[s](ui.aud)}</section>`).join('')}
  </div>`;
}

