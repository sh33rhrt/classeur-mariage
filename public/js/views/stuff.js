// Matériel & déco, kits, étiquettes de cartons, fiche d'un carton scanné.
import { esc, act, pill, fmtTime, dayLabel, ITEM_STATUS, BOX_STATUS, sortMoments } from '../util.js';
import { store, update, personShort, personLabel, zoneName, boxLabel, byId } from '../store.js';
import { itemForm, boxForm, kitForm } from '../forms.js';

export const ui = { cat: 'Tout', q: '', labelsOff: {}, checked: {} };

const sortBoxes = (a, b) => String(a.num).localeCompare(String(b.num), 'fr', { numeric: true });

// ---------------------------------------------------------------- Matériel
export function materiel() {
  const d = store.data;
  const cats = ['Tout', ...d.settings.categories.filter((c) => d.items.some((i) => i.cat === c))];
  if (!cats.includes(ui.cat)) ui.cat = 'Tout';
  const q = ui.q.trim().toLowerCase();
  const rows = d.items.filter((i) => (ui.cat === 'Tout' || i.cat === ui.cat) && (!q || [i.name, i.cat, boxLabel(i.boxId), i.place, zoneName(i.zoneId)].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const ready = d.items.filter((i) => ['pret', 'emballe'].includes(i.status)).length;
  const toGet = d.items.filter((i) => ['a_acheter', 'a_fabriquer'].includes(i.status)).length;
  const noStore = d.items.filter((i) => !i.boxId && !i.place).length;
  const momentOf = (id) => { const m = byId('moments', id); return m ? fmtTime(m.start) + ' · ' + m.title : ''; };
  const boxes = d.boxes.slice().sort(sortBoxes);

  return `
  <header class="page-head">
    <div><p class="eyebrow">Matériel &amp; déco</p><h1>Quoi, combien, rangé où</h1></div>
    <div class="row-gap wrap">
      <label class="sr-only" for="q-mat">Rechercher</label>
      <input id="q-mat" class="search" type="search" placeholder="Rechercher : photophores, carton 04…" value="${esc(ui.q)}" data-input="${act((el) => { ui.q = el.value; window.rerender(); })}">
      <button type="button" class="btn btn-primary" data-act="${act(() => itemForm(null, ui.cat !== 'Tout' ? { cat: ui.cat } : null))}">+ Ajouter</button>
    </div>
  </header>
  <div class="row-gap wrap" role="group" aria-label="Catégories">${cats.map((c) => `<button type="button" class="chip${ui.cat === c ? ' chip-on' : ''}" aria-pressed="${ui.cat === c}" data-act="${act(() => { ui.cat = c; window.rerender(); })}">${esc(c)} <span class="count">${c === 'Tout' ? d.items.length : d.items.filter((i) => i.cat === c).length}</span></button>`).join('')}</div>
  <div class="grid-kpi small-kpi">
    <div class="card"><div class="muted small">Éléments</div><div class="mid">${d.items.length}</div></div>
    <div class="card"><div class="muted small">Prêts &amp; emballés</div><div class="mid">${ready}</div></div>
    <div class="card"><div class="muted small">À acheter / fabriquer</div><div class="mid ko">${toGet}</div></div>
    <div class="card"><div class="muted small">Sans lieu de rangement</div><div class="mid ko">${noStore}</div></div>
  </div>
  <div class="cols">
    <section class="card col-4 table-box" aria-label="Liste du matériel">
      ${rows.length ? `<table class="table">
        <thead><tr><th>Élément</th><th>Qté</th><th>Rangé où</th><th>Va où</th><th>Apporte · installe · récupère</th><th>Statut</th></tr></thead>
        <tbody>${rows.map((i) => `<tr class="clickable" tabindex="0" data-act="${act(() => itemForm(i))}">
          <td><div class="strong">${esc(i.name)}</div><div class="muted small">${esc(i.cat)}</div></td>
          <td class="nowrap"><strong>${i.have || 0}</strong><span class="muted"> / ${i.need || 0}</span></td>
          <td>${i.boxId ? `<div>${esc(boxLabel(i.boxId))}</div><div class="muted small">${esc((byId('boxes', i.boxId) || {}).place || '')}</div>` : i.place ? esc(i.place) : '<span class="ko small">Non rangé</span>'}</td>
          <td><div>${esc(zoneName(i.zoneId) || '—')}</div><div class="muted small">${esc(momentOf(i.momentId))}</div></td>
          <td class="small muted">${[i.bringId, i.installId, i.pickupId].map((p) => esc(personShort(p) || '—')).join(' · ')}</td>
          <td>${pill((ITEM_STATUS[i.status] || {}).label || '—', (ITEM_STATUS[i.status] || {}).cls)}${i.need && i.have < i.need && ['pret', 'emballe'].includes(i.status) ? ' ' + pill('Manque ' + (i.need - i.have), 'st-ko') : ''}</td>
        </tr>`).join('')}</tbody></table>` : `<p class="empty">${d.items.length ? 'Rien ne correspond.' : 'Aucun élément pour l’instant. Commencez par « + Ajouter ».'}</p>`}
    </section>
    <aside class="card col-1 stack-sm" aria-labelledby="h-box">
      <h2 id="h-box">Cartons</h2>
      <p class="muted small">Un numéro par carton : on scanne l'étiquette, l'app dit ce qu'il y a dedans et où il va.</p>
      <div class="row-gap wrap"><button type="button" class="btn btn-ghost btn-sm" data-act="${act(() => boxForm(null))}">+ Carton</button><a class="btn btn-ghost btn-sm" href="#/etiquettes">Étiquettes</a></div>
      ${boxes.map((b) => { const n = d.items.filter((i) => i.boxId === b.id).length; return `<button type="button" class="list-row as-btn" data-act="${act(() => boxForm(b))}"><span class="box-chip lg">${esc(b.num)}</span><span class="grow"><span class="strong block">${esc(b.name || '')}</span><span class="muted small">${n} élément${n > 1 ? 's' : ''} · ${esc(b.place || '—')}</span></span></button>`; }).join('') || '<p class="muted small">Aucun carton.</p>'}
    </aside>
  </div>`;
}

// ---------------------------------------------------------------- Kits
export function kits() {
  const d = store.data;
  const setLines = (k, lines, msg) => update('kits', k.id, { lines }, msg === undefined ? false : msg);
  return `
  <header class="page-head">
    <div><p class="eyebrow">Kits &amp; boîte à outils</p><h1>Les sacs qu'on ne lâche pas</h1><p class="muted">Chaque kit a un gardien et un contenant. On coche au moment de faire le sac, la veille.</p></div>
    <button type="button" class="btn btn-primary" data-act="${act(() => kitForm(null))}">+ Nouveau kit</button>
  </header>
  <div class="grid-cards">
    ${d.kits.map((k) => {
      const done = k.lines.filter((l) => l.done).length;
      const pct = k.lines.length ? Math.round((done / k.lines.length) * 100) : 0;
      const addId = 'add-' + k.id;
      return `<section class="card stack-sm">
        <div class="row-between"><h2>${esc(k.name)}</h2>${pill(done + ' / ' + k.lines.length, done === k.lines.length && k.lines.length ? 'st-ok' : 'st-wip')}</div>
        <div class="muted small">Gardé par <strong class="ink">${esc(personLabel(k.keeperId) || '—')}</strong><br>Contenant : <strong class="ink">${esc(k.container || '—')}</strong></div>
        <span class="bar"><span style="width:${pct}%"></span></span>
        <div>${k.lines.map((l) => `<div class="check-row">
            <label class="check grow"><input type="checkbox"${l.done ? ' checked' : ''} data-change="${act((el) => setLines(k, k.lines.map((x) => (x.id === l.id ? { ...x, done: el.checked } : x))))}"><span class="${l.done ? 'done' : ''}">${esc(l.name)}</span></label>
            <span class="muted small">× ${l.qty}</span>
            <button type="button" class="icon-btn sm" aria-label="Retirer ${esc(l.name)}" data-act="${act(() => setLines(k, k.lines.filter((x) => x.id !== l.id), 'Ligne retirée'))}">×</button>
          </div>`).join('')}</div>
        <form class="inline-add" data-submit="${act((form) => { const name = form.elements.n.value.trim(); if (!name) return; setLines(k, [...k.lines, { id: Math.random().toString(36).slice(2, 9), name, qty: Math.max(1, Number(form.elements.q.value) || 1), done: false }], 'Ajouté'); })}">
          <label class="sr-only" for="${addId}">Nouvelle ligne</label>
          <input id="${addId}" name="n" placeholder="Ajouter une ligne…">
          <label class="sr-only" for="${addId}-q">Quantité</label>
          <input id="${addId}-q" name="q" type="number" min="1" value="1" class="qty">
          <button type="submit" class="btn btn-ghost btn-sm">Ajouter</button>
        </form>
        <div class="row-gap"><button type="button" class="link-btn" data-act="${act(() => kitForm(k))}">Modifier le kit</button>${done ? `<button type="button" class="link-btn muted" data-act="${act(() => setLines(k, k.lines.map((x) => ({ ...x, done: false })), 'Kit décoché'))}">Tout décocher</button>` : ''}</div>
      </section>`;
    }).join('')}
  </div>`;
}

// ---------------------------------------------------------------- Étiquettes
export function baseUrl() {
  const s = store.data.settings;
  if (s.publicUrl) return s.publicUrl.replace(/\/$/, '');
  const local = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);
  if (local && store.info && store.info.lanUrls && store.info.lanUrls[0]) return store.info.lanUrls[0];
  return location.origin;
}

function qrSvg(text) {
  /* global qrcode */
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

const KIND_BAND = { civil: '#1F2E5A', lao: '#F4E4A8', maroc: '#B23A2E', fete: '#5C7AB8', logistique: '#9AA2B5' };

export function boxInfo(b) {
  const d = store.data;
  const its = d.items.filter((i) => i.boxId === b.id);
  const mIds = new Set([...its.map((i) => i.momentId).filter(Boolean), ...d.moments.filter((m) => (m.boxIds || []).includes(b.id)).map((m) => m.id)]);
  const ms = [...mIds].map((id) => byId('moments', id)).filter(Boolean).sort(sortMoments);
  const installers = [...new Set(its.map((i) => i.installId).filter(Boolean))].map(personShort);
  const pickers = [...new Set(its.map((i) => i.pickupId).filter(Boolean))].map(personShort);
  return { its, ms, installers, pickers };
}

export function etiquettes() {
  const d = store.data;
  const base = baseUrl();
  const boxes = d.boxes.slice().sort(sortBoxes);
  const chosen = boxes.filter((b) => !ui.labelsOff[b.id]);
  const isLocal = /localhost|127\.0\.0\.1/.test(base);
  const pages = [];
  for (let i = 0; i < chosen.length; i += 6) pages.push(chosen.slice(i, i + 6));
  return `
  <header class="page-head no-print">
    <div><p class="eyebrow">Étiquettes</p><h1>Une étiquette par carton</h1><p class="muted">Papier autocollant A4, 6 par page. Le QR code ouvre la fiche du carton sur le téléphone.</p></div>
    <button type="button" class="btn btn-primary" data-act="${act(() => window.print())}"${chosen.length ? '' : ' disabled'}>Imprimer ${chosen.length} étiquette${chosen.length > 1 ? 's' : ''}</button>
  </header>
  <div class="card no-print stack-sm">
    <div class="small">Les QR codes pointent vers : <strong>${esc(base)}</strong></div>
    ${isLocal ? '<div class="banner banner-wip">Cette adresse ne marche que sur cet ordinateur. Ouvrez l’app avec l’adresse « téléphone » affichée au lancement pour des QR scannables, ou renseignez l’adresse en ligne dans Réglages.</div>' : '<div class="muted small">Scannables par tout téléphone connecté au même wifi que cet ordinateur (ou partout, une fois l’app en ligne : changez alors l’adresse dans Réglages et réimprimez).</div>'}
    <div class="row-gap wrap">${boxes.map((b) => `<label class="chip-check"><input type="checkbox"${ui.labelsOff[b.id] ? '' : ' checked'} data-change="${act((el) => { ui.labelsOff[b.id] = !el.checked; window.rerender(); })}"> ${esc(b.num)}</label>`).join('') || '<span class="muted small">Créez d’abord des cartons dans Matériel.</span>'}</div>
  </div>
  ${pages.map((pg) => `<div class="sheet">
    <div class="sheet-head"><span><span class="script">${esc(d.settings.names.join(' & '))}</span> · Étiquettes de cartons</span><span>Découper sur les pointillés</span></div>
    <div class="labels">${pg.map((b) => { const info = boxInfo(b); const band = KIND_BAND[(info.ms[0] || {}).kind] || '#1F2E5A'; return `<div class="label" style="--band:${band}">
      <div class="label-top"><div class="grow"><div class="label-xs">Carton</div><div class="label-num">${esc(b.num)}</div><div class="label-name">${esc(b.name || '')}</div></div><div class="qr" role="img" aria-label="QR code du carton ${esc(b.num)}">${qrSvg(base + '/#/carton/' + b.id)}</div></div>
      <div class="label-info"><div><strong>Va où :</strong> ${esc(zoneName(b.zoneId) || zoneName((info.its[0] || {}).zoneId) || '—')}${info.ms[0] ? ' · ' + (info.ms[0].day !== 'jourj' ? dayLabel(info.ms[0].day).toLowerCase() + ' ' : '') + fmtTime(info.ms[0].start) : ''}</div><div><strong>Installé par :</strong> ${esc(info.installers.join(', ') || '—')}</div></div>
      <div class="label-content">${esc(info.its.map((i) => i.name + (i.need > 1 ? ' × ' + i.need : '')).join(', ') || b.notes || '')}</div>
    </div>`; }).join('')}</div>
  </div>`).join('')}`;
}

// ---------------------------------------------------------------- Carton scanné
export function carton(id) {
  const b = byId('boxes', id);
  if (!b) return '<div class="card empty">Carton introuvable. Il a peut-être été supprimé.</div><a class="btn btn-ghost" href="#/materiel">← Matériel</a>';
  const { its, ms, installers, pickers } = boxInfo(b);
  const idx = Math.max(0, BOX_STATUS.findIndex((s) => s.id === b.status));
  const next = BOX_STATUS[idx + 1];
  const chk = ui.checked[b.id] || (ui.checked[b.id] = {});
  return `<div class="carton-page">
    <header class="carton-head">
      <a href="#/materiel" class="back">← Matériel</a>
      <div class="row-gap end"><span class="carton-num">${esc(b.num)}</span><div><div class="label-xs light">Carton</div><div class="carton-name">${esc(b.name || '')}</div></div></div>
    </header>
    <section class="card grid-2" aria-label="Où va ce carton">
      <div><div class="label-xs">Va où</div><div class="strong">${esc(zoneName(b.zoneId) || zoneName((its[0] || {}).zoneId) || '—')}</div></div>
      <div><div class="label-xs">Pour</div><div class="strong">${ms.map((m) => (m.day !== 'jourj' ? dayLabel(m.day) + ' ' : '') + fmtTime(m.start) + ' · ' + esc(m.title)).join('<br>') || '—'}</div></div>
      <div><div class="label-xs">Installé par</div><div class="strong">${esc(installers.join(', ') || '—')}</div></div>
      <div><div class="label-xs">Récupéré par</div><div class="strong">${esc(pickers.join(', ') || '—')}</div></div>
    </section>
    <section aria-labelledby="h-st"><h2 id="h-st" class="small strong">Où en est ce carton</h2>
      <div class="steps">${BOX_STATUS.map((s, i) => `<button type="button" class="step${i <= idx ? ' on' : ''}${i === idx ? ' cur' : ''}" data-act="${act(() => update('boxes', b.id, { status: s.id }, 'Carton : ' + s.label.toLowerCase()))}"><span class="step-bar"></span>${s.label}</button>`).join('')}</div>
    </section>
    <section class="card" aria-labelledby="h-ct"><h2 id="h-ct" class="small strong">Contenu à vérifier</h2>
      ${its.map((i) => `<label class="check-row check"><input type="checkbox"${chk[i.id] ? ' checked' : ''} data-change="${act((el) => { chk[i.id] = el.checked; })}"><span class="grow">${esc(i.name)}</span><span class="muted small">× ${i.need || 0}</span></label>`).join('') || '<p class="muted small">Aucun élément enregistré dans ce carton.</p>'}
    </section>
    ${b.notes ? `<div class="soft-butter">${esc(b.notes)}</div>` : ''}
    ${next ? `<button type="button" class="btn btn-primary btn-block" data-act="${act(() => update('boxes', b.id, { status: next.id }, 'Carton : ' + next.label.toLowerCase()))}">Marquer « ${next.label} »</button>` : '<div class="banner banner-ok">Carton récupéré.</div>'}
  </div>`;
}
