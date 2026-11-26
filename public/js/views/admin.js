// Historique (avec retour en arrière) et réglages.
import { esc, act, pill, timeAgo, dayGroup, fmtTime, dayLabel, ITEM_STATUS, VENDOR_STATUS, toast } from '../util.js';
import { store, undo, listSnapshots, createSnapshot, restoreSnapshot, resetAll, importCopy, setSettings, personShort, zoneName, boxLabel, byId } from '../store.js';
import { describe, avatar } from './home.js';
import { zoneForm } from '../forms.js';

export const ui = { who: '', snaps: null, armed: '' };

const LABELS = { start: 'Début', end: 'Fin', day: 'Journée', title: 'Titre', name: 'Nom', team: 'Équipe', vendors: 'Prestataires', boxIds: 'Cartons', zoneId: 'Zone', momentId: 'Moment', boxId: 'Carton', place: 'Stocké', need: 'Il en faut', have: 'On en a', status: 'Statut', bringId: 'Apporte', installId: 'Installe', pickupId: 'Récupère', keeperId: 'Gardé par', balanceHolderId: 'Enveloppe', arrival: 'Arrivée', departure: 'Départ', planB: 'Plan B', role: 'Rôle', phone: 'Téléphone', num: 'Numéro', lines: 'Liste', rules: 'Règles', ignored: 'Points ignorés', mealsConfirmed: 'Repas transmis' };

function val(k, v) {
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '—';
  if (k === 'start' || k === 'end' || k === 'arrival' || k === 'departure') return fmtTime(v);
  if (k === 'day' || k === 'arrivalDay') return dayLabel(v);
  if (k === 'team') return v.map(personShort).join(', ');
  if (k === 'vendors') return v.map((id) => (byId('vendors', id) || {}).cat || '?').join(', ');
  if (k === 'boxIds') return v.map(boxLabel).join(', ');
  if (k === 'zoneId') return zoneName(v);
  if (k === 'boxId') return boxLabel(v);
  if (k === 'momentId') { const m = byId('moments', v); return m ? fmtTime(m.start) + ' ' + m.title : '?'; }
  if (/Id$/.test(k)) return personShort(v) || '?';
  if (k === 'status') return (ITEM_STATUS[v] || VENDOR_STATUS[v] || {}).label || v;
  if (k === 'lines') return v.filter((l) => l.done).length + ' / ' + v.length + ' cochés';
  if (typeof v === 'boolean') return v ? 'oui' : 'non';
  if (typeof v === 'object') return '…';
  return String(v);
}

function diff(e) {
  if (e.type !== 'update' && !(e.type === 'undo' && e.before && e.after)) return '';
  const keys = Object.keys(e.after || {}).filter((k) => !['updatedAt', 'updatedBy'].includes(k)).slice(0, 4);
  return `<div class="diff-line">${keys.map((k) => `<span class="muted small">${esc(LABELS[k] || k)} :</span><span class="del">${esc(val(k, (e.before || {})[k]))}</span><span class="muted">→</span><span class="add">${esc(val(k, e.after[k]))}</span>`).join('<br>')}</div>`;
}

export function historique() {
  const names = store.data.settings.names;
  const list = store.history.slice().reverse().filter((e) => !ui.who || e.by === ui.who);
  const groups = [];
  for (const e of list) { const g = dayGroup(e.at); const last = groups[groups.length - 1]; if (last && last.g === g) last.items.push(e); else groups.push({ g, items: [e] }); }
  return `
  <header class="page-head">
    <div><p class="eyebrow">Historique</p><h1>Qui a changé quoi, et revenir en arrière</h1></div>
    <div class="seg-group" role="group" aria-label="Filtrer par personne">${[['', 'Tout'], ...names.map((n) => [n, n])].map(([v, l]) => `<button type="button" class="seg${ui.who === v ? ' seg-on' : ''}" aria-pressed="${ui.who === v}" data-act="${act(() => { ui.who = v; window.rerender(); })}">${esc(l)}</button>`).join('')}</div>
  </header>
  <div class="cols">
    <section class="card col-3" aria-label="Modifications">
      ${groups.length ? groups.map((g) => `<h2 class="group-title">${esc(g.g)}</h2>${g.items.map((e) => `<div class="hist-row${e.undone ? ' faded' : ''}">
          ${e.by ? avatar(e.by) : '<span class="avatar">·</span>'}
          <div class="grow stack-xs"><div>${esc(describe(e))}${e.approvedBy ? ` <span class="muted small">· validé par ${esc(e.approvedBy)}</span>` : ''} <span class="muted small">· ${timeAgo(e.at)}</span></div>${diff(e)}</div>
          ${e.undone ? pill('Annulé') : ['create', 'update', 'delete'].includes(e.type) ? `<button type="button" class="btn btn-ghost btn-sm" data-act="${act(() => undo(e.id))}">Annuler</button>` : ''}
        </div>`).join('')}`).join('') : '<p class="empty">Aucune modification enregistrée.</p>'}
      ${store.history.length >= 400 ? '<p class="muted small">Seules les 400 dernières modifications sont affichées.</p>' : ''}
    </section>
    <aside class="col-2 stack">
      <div class="card stack-sm">
        <h2>Points de sauvegarde</h2>
        <p class="muted small">Une copie complète de la base chaque jour, gardée 60 jours. Créez-en une à la main avant un gros changement.</p>
        ${ui.snaps === null ? '<p class="muted small">Chargement…</p>' : ui.snaps.slice(0, 15).map((s) => `<div class="list-row">
            <div class="grow"><div class="strong small">${esc(s.label || 'Sauvegarde')}</div><div class="muted small">${esc(new Date(s.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }))}${s.by ? ' · ' + esc(s.by) : ''} · ${s.counts.items} éléments, ${s.counts.moments} moments</div></div>
            <button type="button" class="btn ${ui.armed === s.name ? 'btn-danger' : 'btn-ghost'} btn-sm" data-act="${act(async () => { if (ui.armed !== s.name) { ui.armed = s.name; window.rerender(); return; } ui.armed = ''; await restoreSnapshot(s.name); loadSnaps(); })}">${ui.armed === s.name ? 'Confirmer' : 'Restaurer'}</button>
          </div>`).join('')}
        <button type="button" class="btn btn-primary btn-block" data-act="${act(async () => { await createSnapshot('Point manuel'); loadSnaps(); })}">Créer un point maintenant</button>
      </div>
      <div class="soft-butter small">Restaurer ne supprime rien : l'état actuel est d'abord sauvegardé, on peut donc toujours revenir.</div>
    </aside>
  </div>`;
}

export async function loadSnaps() {
  try { ui.snaps = (await listSnapshots()).snapshots; } catch { ui.snaps = []; }
  window.rerender();
}

// ---------------------------------------------------------------- Réglages
export function reglages() {
  const s = store.data.settings;
  const info = store.info || {};
  const field = (k, label, type, extra) => `<div class="field ${extra || ''}"><label class="lbl" for="s-${k}">${label}</label><input id="s-${k}" type="${type || 'text'}" value="${esc(s[k] ?? '')}" data-change="${act((el) => setSettings({ [k]: type === 'number' ? Number(el.value) || 0 : el.value.trim() }))}"></div>`;
  const arm = (key, label, fn) => `<button type="button" class="btn ${ui.armed === key ? 'btn-danger' : 'btn-ghost'}" data-act="${act(async () => { if (ui.armed !== key) { ui.armed = key; window.rerender(); return; } ui.armed = ''; await fn(); })}">${ui.armed === key ? 'Confirmer : ' + label.toLowerCase() : label}</button>`;
  return `
  <header class="page-head"><div><p class="eyebrow">Réglages</p><h1>L'app et la base</h1></div></header>
  <div class="cols">
    <div class="col-3 stack">
      <section class="card stack-sm"><h2>Le mariage</h2>
        <div class="fields">
          <div class="field half"><label class="lbl" for="s-n1">Prénom 1</label><input id="s-n1" value="${esc(s.names[0])}" data-change="${act((el) => el.value.trim() && setSettings({ names: [el.value.trim(), s.names[1]] }))}"></div>
          <div class="field half"><label class="lbl" for="s-n2">Prénom 2</label><input id="s-n2" value="${esc(s.names[1])}" data-change="${act((el) => el.value.trim() && setSettings({ names: [s.names[0], el.value.trim()] }))}"></div>
          ${field('weddingDate', 'Date du mariage', 'date', 'half')}
          ${field('bufferMin', 'Battement minimum avant un moment (min)', 'number', 'half')}
          ${field('emergency', 'Contact urgence (imprimé sur le classeur)')}
        </div>
      </section>
      <section class="card stack-sm"><h2>Zones du lieu</h2>
        <div class="row-gap wrap">${store.data.zones.map((z) => `<button type="button" class="chip" data-act="${act(() => zoneForm(z))}">${esc(z.name)}</button>`).join('')}<button type="button" class="chip chip-add" data-act="${act(() => zoneForm(null))}">+ Zone</button></div>
      </section>
      <section class="card stack-sm"><h2>Catégories de matériel</h2>
        <div class="field"><label class="lbl" for="s-cats">Séparées par des virgules</label><textarea id="s-cats" rows="2" data-change="${act((el) => setSettings({ categories: el.value.split(',').map((x) => x.trim()).filter(Boolean) }))}">${esc(s.categories.join(', '))}</textarea></div>
      </section>
    </div>
    <div class="col-2 stack">
      <section class="card stack-sm"><h2>Adresse de l'app</h2>
        ${info.hosted ? `<p class="small">En ligne, protégée par mot de passe :<br><strong>${esc(location.origin)}</strong></p>` : ''}
        ${(info.lanUrls || []).length ? `<p class="small">Depuis un téléphone sur le même wifi :<br>${info.lanUrls.map((u) => `<strong>${esc(u)}</strong>`).join('<br>')}</p>` : ''}
        ${field('publicUrl', 'Adresse imprimée dans les QR codes (facultatif, sinon l’adresse actuelle)', 'url')}
      </section>
      <section class="card stack-sm"><h2>Données</h2>
        <p class="muted small">${info.hosted ? 'Tout est enregistré dans la base en ligne de l\u2019app (Netlify).' : 'Tout est enregistré dans le dossier <code>data/</code> à côté de l\u2019app.'} Une sauvegarde est faite avant chaque action ci-dessous.</p>
        <a class="btn btn-ghost" href="/api/state${store.key ? '?key=' + encodeURIComponent(store.key) : ''}" download="classeur-mariage.json">Télécharger une copie (JSON)</a>
        <label class="btn btn-ghost" for="imp">Importer une copie (JSON)</label>
        <input id="imp" type="file" accept="application/json,.json" class="sr-only" data-change="${act(async (el) => { const f = el.files[0]; if (!f) return; let payload; try { payload = JSON.parse(await f.text()); } catch { toast('Fichier illisible', 'ko'); el.value = ''; return; } await importCopy(payload); el.value = ''; })}">
        <p class="muted small">Pour passer de la version sur l’ordinateur à la version en ligne : « Télécharger une copie » d’un côté, « Importer une copie » de l’autre. L’import remplace tout, après une sauvegarde automatique.</p>
        ${arm('demo', 'Charger les données d’exemple', () => resetAll('demo'))}
        ${arm('empty', 'Repartir de zéro', () => resetAll('empty'))}
      </section>
    </div>
  </div>`;
}
