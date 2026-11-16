// Connexion à la base : lecture, écriture, temps réel.
import { toast } from './util.js';

const LS_ME = 'classeur.me';
const LS_KEY = 'classeur.key';

export const store = {
  data: null, history: [], pending: [], version: 0, info: null,
  me: localStorage.getItem(LS_ME) || '',
  key: localStorage.getItem(LS_KEY) || '',
  online: false,
  listeners: new Set()
};

export const subscribe = (fn) => store.listeners.add(fn);
const emit = () => store.listeners.forEach((fn) => fn());

export function setMe(name) { store.me = name; localStorage.setItem(LS_ME, name); emit(); }
export function setKey(k) { store.key = k; localStorage.setItem(LS_KEY, k); }

export class AuthError extends Error {}

async function call(path, body) {
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'x-app-key': store.key },
    body: body ? JSON.stringify({ by: store.me, ...body }) : undefined
  });
  if (res.status === 401) throw new AuthError('Mot de passe requis');
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Erreur ' + res.status);
  return json;
}

export async function loadInfo() { store.info = await call('/api/info'); return store.info; }

export async function refresh() {
  const s = await call('/api/state');
  store.data = s.data; store.history = s.history; store.pending = s.pending; store.version = s.version;
  emit();
}

let es = null;
export function connect() {
  if (es) es.close();
  es = new EventSource('/api/events' + (store.key ? '?key=' + encodeURIComponent(store.key) : ''));
  es.addEventListener('change', (e) => {
    store.online = true;
    const v = JSON.parse(e.data).version;
    if (v !== store.version) refresh().catch(() => {});
  });
  es.onerror = () => { if (store.online) { store.online = false; emit(); } };
  es.onopen = () => { store.online = true; emit(); };
}

const other = () => (store.data.settings.names || []).find((n) => n !== store.me) || 'l’autre';

// Écrit une modification. Renvoie true si appliquée, 'pending' si en attente de validation.
export async function op(o, msg) {
  try {
    const r = await call('/api/op', { op: o });
    await refresh();
    if (r.pending) { toast('Envoyé à ' + other() + ' pour validation', 'wip'); return 'pending'; }
    if (msg !== false) toast(msg || 'Enregistré');
    return true;
  } catch (e) { toast(e.message, 'ko'); return false; }
}

export const create = (coll, data, msg) => op({ type: 'create', coll, data }, msg);
export const update = (coll, id, data, msg) => op({ type: 'update', coll, id, data }, msg);
export const remove = (coll, id, msg) => op({ type: 'delete', coll, id }, msg || 'Supprimé');
export const setSettings = (data, msg) => op({ type: 'update', coll: 'settings', data }, msg);

export async function post(path, body, msg) {
  try { const r = await call(path, body || {}); await refresh(); if (msg) toast(msg); return r; }
  catch (e) { toast(e.message, 'ko'); return null; }
}

export const undo = (historyId) => post('/api/undo', { historyId }, 'Modification annulée');
export const decide = (id, action) => post('/api/pending/' + id + '/' + action, {}, { approve: 'Validé', reject: 'Refusé', cancel: 'Demande retirée' }[action]);
export const listSnapshots = () => call('/api/snapshots/list', {});
export const createSnapshot = (label) => post('/api/snapshots/create', { label }, 'Point de sauvegarde créé');
export const restoreSnapshot = (name) => post('/api/snapshots/restore', { name }, 'Base restaurée');
export const resetAll = (mode) => post('/api/reset', { mode }, mode === 'demo' ? 'Exemple chargé' : 'Base remise à zéro');

// Raccourcis de lecture
export const D = () => store.data;
export const byId = (coll, id) => (id ? (store.data[coll] || []).find((x) => x.id === id) : null);
export const personLabel = (id) => { const p = byId('people', id); return p ? p.role + (p.name ? ' (' + p.name + ')' : '') : ''; };
export const personShort = (id) => { const p = byId('people', id); return p ? (p.name || p.role) : ''; };
export const zoneName = (id) => (byId('zones', id) || {}).name || '';
export const boxLabel = (id) => { const b = byId('boxes', id); return b ? (/^\d+$/.test(b.num) ? 'Carton ' + b.num : b.name || b.num) : ''; };
