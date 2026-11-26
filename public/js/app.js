// Point d'entrée : menu, navigation, choix de la personne, rendu.
import { esc, act, resetActions, runAction, daysLeft } from './util.js';
import { store, subscribe, refresh, connect, loadInfo, setMe, setKey, AuthError } from './store.js';
import { conflicts } from './logic.js';
import { openAddChooser, closeModal } from './forms.js';
import { home, todo, pendingForMe } from './views/home.js';
import { deroule } from './views/plan.js';
import { materiel, kits, etiquettes, carton } from './views/stuff.js';
import { equipe, prestataires } from './views/people.js';
import { historique, reglages, loadSnaps } from './views/admin.js';
import { classeur } from './views/print.js';

const ROUTES = {
  accueil: { label: 'Accueil', view: home },
  'a-traiter': { label: 'À traiter', view: todo, badge: () => conflicts().length + pendingForMe().length },
  deroule: { label: 'Déroulé', view: deroule },
  materiel: { label: 'Matériel & déco', view: materiel },
  kits: { label: 'Kits & boîte à outils', view: kits },
  equipe: { label: 'Qui fait quoi', view: equipe },
  prestataires: { label: 'Prestataires', view: prestataires },
  classeur: { label: 'Le classeur', view: classeur },
  historique: { label: 'Historique', view: historique, onEnter: loadSnaps },
  etiquettes: { label: 'Étiquettes', view: etiquettes, hidden: true },
  carton: { label: 'Carton', view: carton, hidden: true },
  reglages: { label: 'Réglages', view: reglages, hidden: true }
};

function parseHash() {
  const [name, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  return { name: ROUTES[name] ? name : 'accueil', param: rest.join('/') };
}

let lastRoute = '';

function sidebar(route) {
  const s = store.data.settings;
  const date = new Date(s.weddingDate + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  return `
    <div class="brand"><a href="#/accueil" class="script">${esc(s.names[0])} &amp; ${esc(s.names[1])}</a><div class="brand-sub">${esc(date)} · J-${daysLeft(s.weddingDate)}</div></div>
    <div class="nav-list">${Object.entries(ROUTES).filter(([, r]) => !r.hidden).map(([k, r]) => {
      const b = r.badge ? r.badge() : 0;
      return `<a href="#/${k}" class="nav${route === k ? ' nav-on' : ''}"${route === k ? ' aria-current="page"' : ''}>${r.label}${b ? `<span class="nav-badge">${b}</span>` : ''}</a>`;
    }).join('')}</div>
    <button type="button" class="btn btn-red" data-act="${act(openAddChooser)}">+ Ajouter</button>
    <div class="side-foot">
      <div class="who">Connecté·e : <strong>${esc(store.me)}</strong> · <button type="button" class="link-light" data-act="${act(() => { setMe(''); render(); })}">changer</button></div>
      <div class="sync"><span class="sync-dot${store.online ? ' on' : ''}"></span>${store.online ? (store.info && store.info.realtime === 'poll' ? 'Synchronisé' : 'Synchronisé en direct') : 'Hors connexion : reconnexion…'}</div>
      <div class="row-gap"><a href="#/reglages" class="link-light">Réglages</a>${store.info && store.info.passwordRequired ? `<button type="button" class="link-light" data-act="${act(() => { setKey(''); location.reload(); })}">Se déconnecter</button>` : ''}</div>
    </div>`;
}

function whoPicker() {
  const names = store.data.settings.names;
  return `<div class="gate"><div class="gate-card">
    <div class="script gate-title">${esc(names[0])} &amp; ${esc(names[1])}</div>
    <p>Qui utilise l'app sur cet appareil ?</p>
    <div class="row-gap center">${names.map((n) => `<button type="button" class="btn btn-primary btn-lg" data-act="${act(() => { setMe(n); render(); })}">${esc(n)}</button>`).join('')}</div>
    <p class="muted small">Chaque modification est signée de votre prénom. Vous pourrez changer plus tard.</p>
  </div></div>`;
}

function passwordGate(err) {
  return `<div class="gate"><form class="gate-card" data-submit="${act(async (f) => { setKey(f.elements.k.value); boot(); })}">
    <div class="script gate-title">Le Classeur</div>
    <label class="lbl" for="k">Mot de passe</label><input id="k" name="k" type="password" autocomplete="current-password" required>
    ${err ? '<p class="ko small">Mot de passe incorrect.</p>' : ''}
    <button type="submit" class="btn btn-primary btn-block">Entrer</button>
  </form></div>`;
}

export function render() {
  const app = document.getElementById('app');
  if (!store.data) return;
  resetActions();
  if (!store.me || !store.data.settings.names.includes(store.me)) {
    app.innerHTML = whoPicker();
    return;
  }
  const { name, param } = parseHash();
  // garder le focus (ex. : champ de recherche) entre deux rendus
  const active = document.activeElement;
  const focusId = active && active.id && app.contains(active) ? active.id : '';
  const caret = focusId && 'selectionStart' in active ? active.selectionStart : null;
  const scroll = window.scrollY;

  document.body.dataset.route = name;
  app.innerHTML = `<nav class="side no-print" aria-label="Navigation principale">${sidebar(name)}</nav><main class="main" id="main">${ROUTES[name].view(param)}</main>`;

  if (focusId) { const el = document.getElementById(focusId); if (el) { el.focus(); if (caret != null) try { el.setSelectionRange(caret, caret); } catch { /* */ } } }
  if (name + param !== lastRoute) {
    window.scrollTo(0, 0);
    if (ROUTES[name].onEnter) ROUTES[name].onEnter();
    lastRoute = name + param;
  } else window.scrollTo(0, scroll);
}
window.rerender = render;

// ------- Événements : un seul écouteur par type pour toute l'app
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) runAction(el.dataset.act, el, e);
});
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-act]')) { e.preventDefault(); runAction(e.target.dataset.act, e.target, e); }
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el) runAction(el.dataset.change, el, e);
});
let inputTimer;
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-input]');
  if (!el) return;
  clearTimeout(inputTimer);
  inputTimer = setTimeout(() => runAction(el.dataset.input, el, e), 180);
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('form[data-submit]');
  if (!f) return;
  e.preventDefault();
  runAction(f.dataset.submit, f, e);
});
window.addEventListener('hashchange', () => { closeModal(); render(); });

let pendingRender = false;
subscribe(() => {
  // pas de re-rendu pendant qu'une fenêtre d'édition est ouverte : on rafraîchit à sa fermeture
  if (!document.getElementById('modal-root').hidden) { pendingRender = true; return; }
  render();
});
new MutationObserver(() => { if (pendingRender && document.getElementById('modal-root').hidden) { pendingRender = false; render(); } })
  .observe(document.getElementById('modal-root'), { attributes: true, attributeFilter: ['hidden'] });

async function boot() {
  const app = document.getElementById('app');
  try {
    await loadInfo();
    await refresh();
    connect();
    render();
  } catch (e) {
    resetActions();
    if (e instanceof AuthError) app.innerHTML = passwordGate(!!store.key);
    else app.innerHTML = `<div class="gate"><div class="gate-card"><p>Impossible de joindre le serveur.</p><p class="muted small">${esc(e.message)}</p><button type="button" class="btn btn-primary" data-act="${act(boot)}">Réessayer</button></div></div>`;
  }
}

boot();
