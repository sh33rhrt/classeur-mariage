// Règles métier : conflits, alertes, charge, cartons par moment.
import { toMin, fmtTime, fromMin, dayLabel, sortMoments } from './util.js';
import { store, byId, personLabel, zoneName } from './store.js';

const overlap = (a, b) => {
  const a1 = toMin(a.start), a2 = toMin(a.end), b1 = toMin(b.start), b2 = toMin(b.end);
  if ([a1, a2, b1, b2].some((x) => x == null)) return false;
  return a1 < b2 && b1 < a2;
};

// Cartons nécessaires pour un moment : ceux du matériel rattaché + ceux ajoutés à la main.
export function boxesForMoment(m) {
  const d = store.data;
  const fromItems = d.items.filter((i) => i.momentId === m.id && i.boxId).map((i) => i.boxId);
  const ids = [...new Set([...(m.boxIds || []), ...fromItems])];
  return ids.map((id) => byId('boxes', id)).filter(Boolean).sort((a, b) => String(a.num).localeCompare(String(b.num), 'fr', { numeric: true }));
}

export const itemsForMoment = (m) => store.data.items.filter((i) => i.momentId === m.id);

// Missions d'une personne : moments où elle est dans l'équipe.
export const momentsOf = (pid) => store.data.moments.filter((m) => (m.team || []).includes(pid)).sort(sortMoments);

export function conflicts() {
  const d = store.data;
  const ignored = new Set(d.settings.ignored || []);
  const out = [];
  const moments = d.moments.slice().sort(sortMoments);
  const buffer = Number(d.settings.bufferMin) || 45;

  // 1. Une personne à deux endroits en même temps
  for (const p of d.people) {
    const ms = moments.filter((m) => (m.team || []).includes(p.id));
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
      const a = ms[i], b = ms[j];
      if (a.day !== b.day || !overlap(a, b)) continue;
      out.push({
        key: 'double:' + p.id + ':' + a.id + ':' + b.id, sev: 'ko', type: 'Personne en double',
        where: dayLabel(a.day) + ' · ' + fmtTime(b.start), momentIds: [a.id, b.id], personId: p.id,
        title: personLabel(p.id) + ' à deux endroits',
        detail: '« ' + a.title + ' » (' + (zoneName(a.zoneId) || 'zone ?') + ') et « ' + b.title + ' » (' + (zoneName(b.zoneId) || 'zone ?') + ') se chevauchent.',
        actions: [
          { label: 'Retirer de « ' + b.title + ' »', op: { type: 'update', coll: 'moments', id: b.id, data: { team: (b.team || []).filter((x) => x !== p.id) } } },
          { label: 'Ouvrir le moment', edit: { coll: 'moments', id: b.id } }
        ]
      });
    }
  }

  // 2. Prestataire attendu avant son arrivée, ou arrivée non renseignée (signalé une fois, au premier moment)
  const seen = new Set();
  for (const m of moments) for (const vid of m.vendors || []) {
    const v = byId('vendors', vid); if (!v) continue;
    const sameDay = (v.arrivalDay || 'jourj') === m.day;
    if (!v.arrival) {
      if (m.day !== 'jourj' || seen.has(v.id)) continue;
      seen.add(v.id);
      out.push({ key: 'arr:' + v.id, sev: 'ko', type: 'Arrivée inconnue', where: dayLabel(m.day) + ' · ' + fmtTime(m.start), momentIds: [m.id],
        title: v.cat + ' attendu à ' + fmtTime(m.start) + ', heure d’arrivée non renseignée',
        detail: 'Prévu sur « ' + m.title + ' ».',
        actions: [{ label: 'Renseigner l’arrivée', edit: { coll: 'vendors', id: v.id } }, { label: 'Retirer du moment', op: { type: 'update', coll: 'moments', id: m.id, data: { vendors: m.vendors.filter((x) => x !== v.id) } } }] });
    } else if (sameDay && toMin(v.arrival) > toMin(m.start)) {
      out.push({ key: 'late:' + v.id + ':' + m.id, sev: 'ko', type: 'Prestataire pas encore là', where: dayLabel(m.day) + ' · ' + fmtTime(m.start), momentIds: [m.id],
        title: v.cat + ' arrive à ' + fmtTime(v.arrival) + ' mais « ' + m.title + ' » commence à ' + fmtTime(m.start),
        detail: 'Il faut avancer son arrivée ou le retirer du moment.',
        actions: [{ label: 'Arrivée à ' + fmtTime(fromMin(toMin(m.start) - buffer)), op: { type: 'update', coll: 'vendors', id: v.id, data: { arrival: fromMin(toMin(m.start) - buffer) } } }, { label: 'Ouvrir le prestataire', edit: { coll: 'vendors', id: v.id } }] });
    }
  }

  // 3. Battement serré entre l'arrivée et le premier moment
  for (const v of d.vendors) {
    if (!v.arrival) continue;
    const first = moments.find((m) => (m.vendors || []).includes(v.id) && m.day === (v.arrivalDay || 'jourj'));
    if (!first) continue;
    const gap = toMin(first.start) - toMin(v.arrival);
    if (gap >= 0 && gap < buffer) out.push({ key: 'tight:' + v.id + ':' + first.id, sev: 'wip', type: 'Battement serré', where: dayLabel(first.day) + ' · ' + fmtTime(v.arrival) + ' → ' + fmtTime(first.start), momentIds: [first.id],
      title: v.cat + ' : ' + gap + ' min entre son arrivée et « ' + first.title + ' »',
      detail: 'En dessous de ' + buffer + ' min, mieux vaut prévoir de la marge.',
      actions: [{ label: 'Arrivée à ' + fmtTime(fromMin(toMin(first.start) - buffer)), op: { type: 'update', coll: 'vendors', id: v.id, data: { arrival: fromMin(toMin(first.start) - buffer) } } }, { label: 'Garder tel quel', ignore: true }] });
  }

  // 4. Élément rattaché à aucun moment
  for (const i of d.items) {
    if (i.momentId) continue;
    out.push({ key: 'orphan:' + i.id, sev: 'wip', type: 'Élément orphelin', where: 'Matériel · ' + (i.cat || ''),
      title: i.name + (i.need ? ' × ' + i.need : '') + ' ne sert à aucun moment',
      detail: 'Sans moment, il risque de rester dans le carton.',
      actions: [{ label: 'Rattacher à un moment', edit: { coll: 'items', id: i.id } }, { label: 'Ignorer', ignore: true }] });
  }

  // 5. Prestataire non confirmé alors qu'il est prévu dans le déroulé
  for (const v of d.vendors) {
    if (v.status === 'confirme') continue;
    const m = moments.find((x) => (x.vendors || []).includes(v.id));
    if (!m) continue;
    out.push({ key: 'unconf:' + v.id, sev: 'wip', type: 'Prestataire non confirmé', where: dayLabel(m.day) + ' · ' + fmtTime(m.start), momentIds: [m.id],
      title: v.cat + ' prévu à ' + fmtTime(m.start) + ', pas encore confirmé',
      detail: 'Statut actuel : ' + ({ devis: 'devis reçu', a_contacter: 'à contacter' }[v.status] || v.status) + '.',
      actions: [{ label: 'Ouvrir le prestataire', edit: { coll: 'vendors', id: v.id } }, { label: 'Ignorer', ignore: true }] });
  }

  return out.filter((c) => !ignored.has(c.key)).sort((a, b) => (a.sev === b.sev ? 0 : a.sev === 'ko' ? -1 : 1));
}

// Points à compléter (hors conflits) pour l'accueil.
export function alerts() {
  const d = store.data;
  const out = [];
  const holders = d.vendors.filter((v) => v.balanceOnDay && !v.balanceHolderId);
  if (holders.length) out.push({ sev: 'ko', title: 'Enveloppes de solde sans personne pour les remettre', detail: holders.map((v) => v.cat).join(', ') + ' : qui garde les enveloppes et les remet ?', href: '#/prestataires' });
  const meals = d.vendors.filter((v) => v.meal);
  if (meals.length && !d.settings.mealsConfirmed) out.push({ sev: 'ko', title: meals.length + ' repas prestataires à commander', detail: meals.map((v) => v.cat).join(', ') + '. Le traiteur attend un nombre.', settingsDone: { mealsConfirmed: true }, doneLabel: 'C’est transmis' });
  const noB = d.moments.filter((m) => m.outdoor && !m.planB);
  if (noB.length) out.push({ sev: 'wip', title: noB.length + ' moment' + (noB.length > 1 ? 's' : '') + ' en extérieur sans plan B pluie', detail: noB.map((m) => fmtTime(m.start) + ' ' + m.title).join(' · '), href: '#/deroule' });
  const noOwner = d.moments.filter((m) => !(m.team || []).length);
  if (noOwner.length) out.push({ sev: 'wip', title: noOwner.length + ' moment' + (noOwner.length > 1 ? 's' : '') + ' sans responsable', detail: noOwner.map((m) => dayLabel(m.day) + ' ' + fmtTime(m.start) + ' ' + m.title).join(' · '), href: '#/deroule' });
  const noStore = d.items.filter((i) => !i.boxId && !i.place);
  if (noStore.length) out.push({ sev: 'wip', title: noStore.length + ' élément' + (noStore.length > 1 ? 's' : '') + ' sans lieu de rangement', detail: noStore.slice(0, 5).map((i) => i.name).join(', ') + (noStore.length > 5 ? '…' : ''), href: '#/materiel' });
  const noPick = d.items.filter((i) => i.momentId && !i.pickupId);
  if (noPick.length) out.push({ sev: 'wip', title: noPick.length + ' élément' + (noPick.length > 1 ? 's' : '') + ' que personne ne récupère après', detail: noPick.slice(0, 5).map((i) => i.name).join(', ') + (noPick.length > 5 ? '…' : ''), href: '#/materiel' });
  return out;
}

// Charge par personne sur une journée : blocs positionnés entre 6h et 4h.
export const LOAD_START = 6 * 60, LOAD_END = 28 * 60;
export function loadFor(day) {
  const d = store.data;
  return d.people.map((p) => {
    const ms = d.moments.filter((m) => m.day === day && (m.team || []).includes(p.id) && toMin(m.start) != null).sort(sortMoments);
    let clash = false;
    const blocks = ms.map((m) => {
      const s = Math.max(LOAD_START, toMin(m.start));
      const e = Math.min(LOAD_END, Math.max(s + 15, toMin(m.end) ?? s + 30));
      const hit = ms.some((o) => o !== m && overlap(o, m));
      if (hit) clash = true;
      return { m, left: ((s - LOAD_START) / (LOAD_END - LOAD_START)) * 100, width: ((e - s) / (LOAD_END - LOAD_START)) * 100, hit };
    });
    const minutes = ms.reduce((t, m) => t + Math.max(0, (toMin(m.end) ?? toMin(m.start)) - toMin(m.start)), 0);
    return { p, ms, blocks, clash, count: ms.length, minutes };
  });
}

// Proposition de rééquilibrage : la mission la plus tardive du plus chargé vers le moins chargé.
export function rebalance(day) {
  const rows = loadFor(day).filter((r) => r.p);
  if (rows.length < 2) return null;
  const max = rows.reduce((a, b) => (b.count > a.count ? b : a));
  const min = rows.reduce((a, b) => (b.count < a.count ? b : a));
  if (max.count < 4 || max.count - min.count < 3) return null;
  const m = max.ms.slice().reverse().find((x) => !rows.find((r) => r.p.id === min.p.id).ms.some((y) => overlap(x, y)));
  if (!m) return null;
  return { from: max.p, to: min.p, m };
}
