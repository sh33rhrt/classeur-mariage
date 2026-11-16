// Fenêtres d'édition : un formulaire générique + un formulaire par type de fiche.
import { esc, DAYS, KINDS, ITEM_STATUS, VENDOR_STATUS, BOX_STATUS, fmtTime, dayLabel, sortMoments } from './util.js';
import { store, create, update, remove, personLabel } from './store.js';

// ---------------------------------------------------------------- fenêtre
export function closeModal() {
  const root = document.getElementById('modal-root');
  root.innerHTML = '';
  root.hidden = true;
  document.body.classList.remove('modal-open');
}

export function openModal(inner, onMount) {
  const root = document.getElementById('modal-root');
  root.hidden = false;
  document.body.classList.add('modal-open');
  root.innerHTML = `<div class="modal-back" data-close></div><div class="modal" role="dialog" aria-modal="true">${inner}</div>`;
  root.querySelector('[data-close]').addEventListener('click', closeModal);
  root.querySelectorAll('[data-close-btn]').forEach((b) => b.addEventListener('click', closeModal));
  const first = root.querySelector('input, select, textarea, button');
  if (first) first.focus();
  if (onMount) onMount(root.querySelector('.modal'));
}

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.getElementById('modal-root').hidden) closeModal(); });

// ---------------------------------------------------------------- formulaire générique
const opt = (list, cur, empty) => (empty !== undefined ? `<option value="">${esc(empty)}</option>` : '') +
  list.map((o) => `<option value="${esc(o.v)}"${String(o.v) === String(cur ?? '') ? ' selected' : ''}>${esc(o.l)}</option>`).join('');

function fieldHtml(f, v) {
  const id = 'f-' + f.k;
  const lab = `<label class="lbl" for="${id}">${esc(f.label)}</label>`;
  const hint = f.hint ? `<div class="hint">${esc(f.hint)}</div>` : '';
  const wrap = (inner) => `<div class="field${f.half ? ' half' : ''}${f.third ? ' third' : ''}">${inner}${hint}</div>`;
  switch (f.type) {
    case 'textarea': return wrap(lab + `<textarea id="${id}" name="${f.k}" rows="${f.rows || 2}" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`);
    case 'number': return wrap(lab + `<input id="${id}" name="${f.k}" type="number" min="0" inputmode="numeric" value="${esc(v ?? 0)}">`);
    case 'time': return wrap(lab + `<input id="${id}" name="${f.k}" type="time" value="${esc(v)}">`);
    case 'select': return wrap(lab + `<select id="${id}" name="${f.k}">${opt(f.options, v, f.empty)}</select>`);
    case 'check': return wrap(`<label class="check"><input type="checkbox" name="${f.k}"${v ? ' checked' : ''}> ${esc(f.label)}</label>`);
    case 'multi': {
      const cur = new Set(v || []);
      const chips = f.options.length ? f.options.map((o) => `<button type="button" class="chip${cur.has(o.v) ? ' chip-on' : ''}" aria-pressed="${cur.has(o.v)}" data-v="${esc(o.v)}">${esc(o.l)}</button>`).join('') : `<span class="hint">${esc(f.none || 'Rien à choisir pour l’instant')}</span>`;
      return wrap(`<span class="lbl">${esc(f.label)}</span><div class="multi" data-k="${f.k}">${chips}</div>`);
    }
    default: return wrap(lab + `<input id="${id}" name="${f.k}" type="text" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}"${f.list ? ` list="${id}-l"` : ''}>` + (f.list ? `<datalist id="${id}-l">${f.list.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>` : ''));
  }
}

export function openForm({ title, fields, value = {}, isNew, onSave, onDelete, deleteLabel, note }) {
  const html = `
    <form class="form" novalidate>
      <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close-btn aria-label="Fermer">×</button></div>
      ${note ? `<div class="note">${note}</div>` : ''}
      <div class="fields">${fields.map((f) => (f.section ? `<div class="section-title">${esc(f.section)}</div>` : fieldHtml(f, value[f.k]))).join('')}</div>
      <div class="modal-foot">
        ${onDelete && !isNew ? `<button type="button" class="btn btn-danger-ghost" data-del>${esc(deleteLabel || 'Supprimer')}</button>` : '<span></span>'}
        <div class="row-gap"><button type="button" class="btn btn-ghost" data-close-btn>Annuler</button><button type="submit" class="btn btn-primary">${isNew ? 'Ajouter' : 'Enregistrer'}</button></div>
      </div>
    </form>`;
  openModal(html, (m) => {
    const form = m.querySelector('form');
    m.querySelectorAll('.multi').forEach((box) => box.addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on); b.classList.toggle('chip-on', on);
    }));
    const del = m.querySelector('[data-del]');
    if (del) del.addEventListener('click', async () => {
      if (del.dataset.armed) { closeModal(); await onDelete(); return; }
      del.dataset.armed = '1'; del.textContent = 'Confirmer la suppression'; del.classList.add('btn-danger');
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const vals = {};
      for (const f of fields) {
        if (f.section) continue;
        if (f.type === 'multi') vals[f.k] = [...m.querySelectorAll(`.multi[data-k="${f.k}"] .chip[aria-pressed="true"]`)].map((b) => b.dataset.v);
        else if (f.type === 'check') vals[f.k] = form.elements[f.k].checked;
        else if (f.type === 'number') vals[f.k] = Math.max(0, Number(form.elements[f.k].value) || 0);
        else vals[f.k] = form.elements[f.k].value.trim();
        if (f.parse) vals[f.k] = f.parse(vals[f.k]);
      }
      const req = fields.find((f) => f.required && !vals[f.k]);
      if (req) { const el = form.elements[req.k]; if (el) { el.focus(); el.classList.add('invalid'); } return; }
      const changed = {};
      for (const k of Object.keys(vals)) if (JSON.stringify(vals[k]) !== JSON.stringify(value[k] ?? (Array.isArray(vals[k]) ? [] : typeof vals[k] === 'boolean' ? false : typeof vals[k] === 'number' ? 0 : ''))) changed[k] = vals[k];
      closeModal();
      await onSave(vals, changed);
    });
  });
}

// ---------------------------------------------------------------- listes d'options
const people = () => store.data.people.map((p) => ({ v: p.id, l: personLabel(p.id) }));
const zones = () => store.data.zones.map((z) => ({ v: z.id, l: z.name }));
const boxes = () => store.data.boxes.slice().sort((a, b) => String(a.num).localeCompare(String(b.num), 'fr', { numeric: true })).map((b) => ({ v: b.id, l: (/^\d+$/.test(b.num) ? 'Carton ' + b.num : b.num) + (b.name ? ' · ' + b.name : '') }));
const vendors = () => store.data.vendors.map((v) => ({ v: v.id, l: v.cat + (v.name && v.name !== '[Nom]' ? ' · ' + v.name : '') }));
const moments = () => store.data.moments.slice().sort(sortMoments).map((m) => ({ v: m.id, l: dayLabel(m.day) + ' ' + fmtTime(m.start) + ' · ' + m.title }));
const days = DAYS.map((d) => ({ v: d.id, l: d.label }));

function saver(coll, doc) {
  return async (vals, changed) => {
    if (!doc) await create(coll, vals, 'Ajouté');
    else if (Object.keys(changed).length) await update(coll, doc.id, changed);
  };
}

// ---------------------------------------------------------------- formulaires par fiche
export function momentForm(doc, defaults) {
  const v = doc || Object.assign({ day: 'jourj', kind: 'fete', team: [], vendors: [], boxIds: [], outdoor: false }, defaults || {});
  openForm({
    title: doc ? 'Modifier le moment' : 'Nouveau moment', isNew: !doc, value: v,
    fields: [
      { k: 'title', label: 'Titre', required: true, placeholder: 'Ex. : Cérémonie laotienne (Baci)' },
      { k: 'day', label: 'Journée', type: 'select', options: days, third: true },
      { k: 'start', label: 'Début', type: 'time', third: true },
      { k: 'end', label: 'Fin', type: 'time', third: true },
      { k: 'zoneId', label: 'Zone', type: 'select', options: zones(), empty: '—', half: true },
      { k: 'kind', label: 'Type', type: 'select', options: Object.entries(KINDS).map(([k, x]) => ({ v: k, l: x.label })), half: true },
      { k: 'team', label: 'Responsables (équipe)', type: 'multi', options: people() },
      { k: 'vendors', label: 'Prestataires présents', type: 'multi', options: vendors(), none: 'Aucun prestataire saisi' },
      { k: 'boxIds', label: 'Cartons à apporter (en plus de ceux du matériel rattaché, ajoutés automatiquement)', type: 'multi', options: boxes(), none: 'Aucun carton saisi' },
      { section: 'Ce qui se passe' },
      { k: 'guests', label: 'Les invités', type: 'textarea' },
      { k: 'couple', label: 'Les mariés', type: 'textarea' },
      { k: 'outdoor', label: 'En extérieur', type: 'check', half: true },
      { k: 'planB', label: 'Plan B pluie', half: true },
      { k: 'notes', label: 'Musique / notes', type: 'textarea' }
    ],
    onSave: saver('moments', doc),
    onDelete: () => remove('moments', doc.id)
  });
}

export function itemForm(doc, defaults) {
  const s = store.data.settings;
  const v = doc || Object.assign({ cat: s.categories[0], need: 1, have: 0, status: 'a_acheter' }, defaults || {});
  openForm({
    title: doc ? 'Modifier l’élément' : 'Nouvel élément', isNew: !doc, value: v,
    fields: [
      { k: 'name', label: 'Nom', required: true, placeholder: 'Ex. : Photophores verre' },
      { k: 'cat', label: 'Catégorie', type: 'select', options: s.categories.map((c) => ({ v: c, l: c })), half: true },
      { k: 'status', label: 'Statut', type: 'select', options: Object.entries(ITEM_STATUS).map(([k, x]) => ({ v: k, l: x.label })), half: true },
      { k: 'need', label: 'Il en faut', type: 'number', half: true },
      { k: 'have', label: 'On en a', type: 'number', half: true },
      { section: 'Rangement' },
      { k: 'boxId', label: 'Carton', type: 'select', options: boxes(), empty: 'Pas dans un carton', half: true },
      { k: 'place', label: 'Ou stocké où', placeholder: 'Ex. : Garage, chez la famille', half: true },
      { section: 'Le jour J' },
      { k: 'momentId', label: 'Pour quel moment', type: 'select', options: moments(), empty: '—' },
      { k: 'zoneId', label: 'Va où', type: 'select', options: zones(), empty: '—' },
      { k: 'bringId', label: 'Qui l’apporte', type: 'select', options: people(), empty: '—', third: true },
      { k: 'installId', label: 'Qui l’installe', type: 'select', options: people(), empty: '—', third: true },
      { k: 'pickupId', label: 'Qui le récupère', type: 'select', options: people(), empty: '—', third: true },
      { k: 'notes', label: 'Notes', type: 'textarea' }
    ],
    onSave: saver('items', doc),
    onDelete: () => remove('items', doc.id)
  });
}

export function personForm(doc) {
  openForm({
    title: doc ? 'Modifier la personne' : 'Nouvelle personne', isNew: !doc, value: doc || {},
    fields: [
      { k: 'role', label: 'Rôle', required: true, placeholder: 'Ex. : Témoin de Yous, Maman de Dany…' },
      { k: 'name', label: 'Prénom', half: true },
      { k: 'phone', label: 'Téléphone', half: true },
      { k: 'notes', label: 'Notes', type: 'textarea' }
    ],
    onSave: saver('people', doc),
    onDelete: () => remove('people', doc.id)
  });
}

export function vendorForm(doc) {
  const v = doc ? { ...doc, needs: (doc.needs || []).join(', ') } : { status: 'a_contacter', arrivalDay: 'jourj', needs: '' };
  openForm({
    title: doc ? 'Modifier le prestataire' : 'Nouveau prestataire', isNew: !doc, value: v,
    fields: [
      { k: 'cat', label: 'Métier', required: true, placeholder: 'Ex. : Photographe', half: true },
      { k: 'name', label: 'Nom', half: true },
      { k: 'phone', label: 'Téléphone', half: true },
      { k: 'status', label: 'Statut', type: 'select', options: Object.entries(VENDOR_STATUS).map(([k, x]) => ({ v: k, l: x.label })), half: true },
      { k: 'contact', label: 'Contact sur place le jour J' },
      { k: 'arrivalDay', label: 'Arrive', type: 'select', options: days, third: true },
      { k: 'arrival', label: 'à', type: 'time', third: true },
      { k: 'departure', label: 'Repart à', type: 'time', third: true },
      { k: 'needs', label: 'Besoins sur place', placeholder: 'Électricité, loge, parking… (séparés par des virgules)', parse: (s) => s.split(',').map((x) => x.trim()).filter(Boolean) },
      { k: 'meal', label: 'Repas prestataire à prévoir', type: 'check' },
      { section: 'Paiement' },
      { k: 'balanceOnDay', label: 'Solde à remettre le jour J', type: 'check' },
      { k: 'balanceHolderId', label: 'Qui garde et remet l’enveloppe', type: 'select', options: people(), empty: '—', half: true },
      { k: 'amountNote', label: 'Montant / mode', half: true },
      { k: 'notes', label: 'Notes', type: 'textarea' }
    ],
    onSave: async (vals, changed) => {
      if (doc && 'needs' in changed && JSON.stringify(vals.needs) === JSON.stringify(doc.needs || [])) delete changed.needs;
      return saver('vendors', doc)(vals, changed);
    },
    onDelete: () => remove('vendors', doc.id)
  });
}

export function boxForm(doc) {
  openForm({
    title: doc ? 'Modifier le carton' : 'Nouveau carton', isNew: !doc, value: doc || { status: 'emballe' },
    note: doc ? '' : 'Donnez-lui un numéro court à écrire au feutre (01, 02…) ou un nom (« Caisse rouge »).',
    fields: [
      { k: 'num', label: 'Numéro', required: true, half: true, placeholder: '01' },
      { k: 'name', label: 'Nom', half: true, placeholder: 'Ex. : Papeterie accueil' },
      { k: 'place', label: 'Stocké chez', half: true, placeholder: 'Garage, bureau…' },
      { k: 'zoneId', label: 'Va où le jour J', type: 'select', options: zones(), empty: '—', half: true },
      { k: 'status', label: 'Où en est-il', type: 'select', options: BOX_STATUS.map((b) => ({ v: b.id, l: b.label })) },
      { k: 'notes', label: 'Notes', type: 'textarea' }
    ],
    onSave: saver('boxes', doc),
    onDelete: () => remove('boxes', doc.id)
  });
}

export function kitForm(doc) {
  openForm({
    title: doc ? 'Modifier le kit' : 'Nouveau kit', isNew: !doc, value: doc || { lines: [] },
    fields: [
      { k: 'name', label: 'Nom', required: true },
      { k: 'keeperId', label: 'Gardé par', type: 'select', options: people(), empty: '—', half: true },
      { k: 'container', label: 'Contenant', placeholder: 'Sac bleu, caisse rouge…', half: true }
    ],
    onSave: async (vals, changed) => {
      if (!doc) await create('kits', { ...vals, lines: [] }, 'Kit créé');
      else if (Object.keys(changed).length) await update('kits', doc.id, changed);
    },
    onDelete: () => remove('kits', doc.id)
  });
}

export function zoneForm(doc) {
  openForm({
    title: doc ? 'Modifier la zone' : 'Nouvelle zone', isNew: !doc, value: doc || {},
    fields: [{ k: 'name', label: 'Nom', required: true, placeholder: 'Ex. : Chapiteau' }],
    onSave: saver('zones', doc),
    onDelete: () => remove('zones', doc.id)
  });
}

const FORMS = { moments: momentForm, items: itemForm, people: personForm, vendors: vendorForm, boxes: boxForm, kits: kitForm, zones: zoneForm };
export function editDoc(coll, id) {
  const doc = (store.data[coll] || []).find((x) => x.id === id);
  if (doc && FORMS[coll]) FORMS[coll](doc);
}

export function openAddChooser() {
  const opts = [
    ['items', 'Un élément', 'Déco, papeterie, matériel…'],
    ['moments', 'Un moment', 'Dans le déroulé'],
    ['boxes', 'Un carton', 'Pour ranger et étiqueter'],
    ['people', 'Une personne', 'Témoin, famille, aide'],
    ['vendors', 'Un prestataire', 'Horaires, besoins, solde'],
    ['kits', 'Un kit', 'Sac ou caisse à checklist']
  ];
  openModal(`<div class="modal-head"><h2>Ajouter…</h2><button type="button" class="icon-btn" data-close-btn aria-label="Fermer">×</button></div>
    <div class="chooser">${opts.map(([k, t, s]) => `<button type="button" class="choice" data-k="${k}"><strong>${t}</strong><span>${s}</span></button>`).join('')}</div>`, (m) => {
    m.querySelectorAll('.choice').forEach((b) => b.addEventListener('click', () => { closeModal(); FORMS[b.dataset.k](null); }));
  });
}
