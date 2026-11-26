// Logique de la base, commune à la version locale (server.js) et à la version Netlify (netlify/functions/api.mjs).
// Le stockage est fourni par un « adaptateur » : fichiers sur l'ordinateur, ou Netlify Blobs en ligne.

import crypto from 'node:crypto';
import { base, demo } from '../seed.js';

export const COLLECTIONS = ['zones', 'boxes', 'items', 'moments', 'people', 'vendors', 'kits'];
const HISTORY_MAX = 3000;
const SNAP_KEEP_DAYS = 60;

const newId = () => crypto.randomBytes(5).toString('hex');
const now = () => new Date().toISOString();
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

export function freshDb() {
  return { version: 1, data: base(), history: [], pending: [], snaps: [] };
}

export function normalize(db) {
  db.data = db.data || base();
  for (const c of COLLECTIONS) db.data[c] = db.data[c] || [];
  db.history = db.history || [];
  db.pending = db.pending || [];
  db.snaps = db.snaps || [];
  db.version = db.version || 1;
  return db;
}

export function labelOf(coll, doc) {
  if (!doc) return '';
  if (coll === 'boxes') return 'Carton ' + (doc.num || '') + (doc.name ? ' · ' + doc.name : '');
  if (coll === 'moments') return (doc.start ? doc.start.replace(':', 'h') + ' · ' : '') + (doc.title || '');
  if (coll === 'people') return doc.role + (doc.name ? ' (' + doc.name + ')' : '');
  if (coll === 'vendors') return doc.cat + (doc.name ? ' · ' + doc.name : '');
  return doc.name || doc.title || '';
}

// ---------------------------------------------------------------- opérations (modifient db en mémoire)

const findDoc = (db, coll, id) => (db.data[coll] || []).find((d) => d.id === id);

function checkOp(db, op) {
  if (!op || !['create', 'update', 'delete'].includes(op.type)) throw new HttpError(400, 'Opération inconnue');
  if (op.coll === 'settings') {
    if (op.type !== 'update') throw new HttpError(400, 'Réglages : mise à jour uniquement');
    return;
  }
  if (!COLLECTIONS.includes(op.coll)) throw new HttpError(400, 'Collection inconnue');
  if (op.type !== 'create' && !findDoc(db, op.coll, op.id)) throw new HttpError(400, 'Introuvable (déjà supprimé ?)');
}

// Applique une opération et renvoie l'entrée d'historique (null si rien n'a changé).
function applyOp(db, op, by) {
  const entry = { id: newId(), at: now(), by, type: op.type, coll: op.coll, docId: op.id || null, before: null, after: null, label: '', undone: false };
  if (op.coll === 'settings') {
    const s = db.data.settings;
    entry.before = {}; entry.after = {};
    for (const k of Object.keys(op.data || {})) { entry.before[k] = clone(s[k]); entry.after[k] = clone(op.data[k]); s[k] = clone(op.data[k]); }
    entry.label = 'Réglages';
    return entry;
  }
  const list = db.data[op.coll];
  if (op.type === 'create') {
    const doc = { ...clone(op.data || {}), id: op.id || newId(), createdAt: now(), createdBy: by };
    list.push(doc);
    entry.docId = doc.id; entry.after = clone(doc); entry.label = labelOf(op.coll, doc);
  } else if (op.type === 'update') {
    const doc = findDoc(db, op.coll, op.id);
    entry.before = {}; entry.after = {};
    for (const k of Object.keys(op.data || {})) {
      if (k === 'id') continue;
      if (JSON.stringify(doc[k]) === JSON.stringify(op.data[k])) continue;
      entry.before[k] = clone(doc[k]); entry.after[k] = clone(op.data[k]);
      doc[k] = clone(op.data[k]);
    }
    if (!Object.keys(entry.after).length) return null;
    doc.updatedAt = now(); doc.updatedBy = by;
    entry.label = labelOf(op.coll, doc);
  } else {
    const i = list.findIndex((d) => d.id === op.id);
    entry.before = clone(list[i]); entry.label = labelOf(op.coll, list[i]);
    list.splice(i, 1);
  }
  return entry;
}

function needsValidation(db, op) {
  const r = (db.data.settings && db.data.settings.rules) || {};
  if (op.coll === 'settings') return null;
  if (op.type === 'delete' && r.delete) return 'Suppression';
  if (op.type === 'create' && r.add && (op.coll === 'moments' || op.coll === 'vendors')) return op.coll === 'moments' ? 'Nouveau moment' : 'Nouveau prestataire';
  if (op.type === 'update') {
    const doc = findDoc(db, op.coll, op.id);
    const changed = (keys) => keys.some((k) => k in (op.data || {}) && JSON.stringify(op.data[k]) !== JSON.stringify(doc[k]));
    if (r.schedule && op.coll === 'moments' && changed(['start', 'end', 'day'])) return 'Changement d’horaire';
    if (r.storage && op.coll === 'items' && changed(['boxId', 'place', 'need', 'have'])) return 'Rangement ou quantité';
  }
  return null;
}

function runOp(db, op, by) {
  checkOp(db, op);
  const reason = needsValidation(db, op);
  if (reason) {
    const doc = op.id ? clone(findDoc(db, op.coll, op.id)) : null;
    db.pending.push({ id: newId(), at: now(), by, op: clone(op), reason, status: 'pending', label: labelOf(op.coll, op.type === 'create' ? op.data : doc), current: doc });
    return { result: { pending: true } };
  }
  const entry = applyOp(db, op, by);
  if (!entry) return { result: { ok: true }, unchanged: true };
  db.history.push(entry);
  return { result: { ok: true, docId: entry.docId } };
}

function undo(db, historyId, by) {
  const e = db.history.find((h) => h.id === historyId);
  if (!e) throw new HttpError(400, 'Modification introuvable');
  if (e.undone) throw new HttpError(400, 'Déjà annulée');
  if (!['create', 'update', 'delete'].includes(e.type)) throw new HttpError(400, 'Cette ligne ne peut pas être annulée (utilisez un point de sauvegarde)');
  let entry;
  if (e.coll === 'settings') entry = applyOp(db, { type: 'update', coll: 'settings', data: e.before }, by);
  else if (e.type === 'create') {
    if (!findDoc(db, e.coll, e.docId)) throw new HttpError(400, 'Déjà supprimé entre-temps');
    entry = applyOp(db, { type: 'delete', coll: e.coll, id: e.docId }, by);
  } else if (e.type === 'update') {
    if (!findDoc(db, e.coll, e.docId)) throw new HttpError(400, 'Supprimé entre-temps : restaurez-le d’abord');
    entry = applyOp(db, { type: 'update', coll: e.coll, id: e.docId, data: e.before }, by);
  } else {
    if (findDoc(db, e.coll, e.docId)) throw new HttpError(400, 'Existe déjà');
    db.data[e.coll].push(clone(e.before));
    entry = { id: newId(), at: now(), by, coll: e.coll, docId: e.docId, before: null, after: clone(e.before) };
  }
  entry = entry || { id: newId(), at: now(), by, coll: e.coll, docId: e.docId, before: null, after: null };
  Object.assign(entry, { type: 'undo', ref: e.id, label: e.label, undoOf: e.type, undone: false });
  e.undone = true; e.undoneBy = by;
  db.history.push(entry);
  return { result: { ok: true } };
}

function decide(db, pendingId, by, action) {
  const p = db.pending.find((x) => x.id === pendingId);
  if (!p || p.status !== 'pending') throw new HttpError(400, 'Demande introuvable ou déjà traitée');
  if (action === 'cancel') {
    if (p.by !== by) throw new HttpError(400, 'Seule la personne qui a proposé peut annuler');
    p.status = 'cancelled';
  } else {
    if (p.by === by) throw new HttpError(400, 'C’est à l’autre personne de valider');
    if (action === 'approve') {
      checkOp(db, p.op);
      const entry = applyOp(db, p.op, p.by);
      if (entry) { entry.approvedBy = by; db.history.push(entry); }
      p.status = 'approved';
    } else p.status = 'rejected';
  }
  p.decidedBy = by; p.decidedAt = now();
  db.pending = db.pending.filter((x) => x.status === 'pending' || Date.now() - Date.parse(x.decidedAt || x.at) < 14 * 864e5);
  return { result: { ok: true } };
}

// ---------------------------------------------------------------- sauvegardes (index dans db.snaps, contenu stocké à part)

const parisStamp = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T').replace(/:/g, '-');
const parisDay = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

async function snapshot(db, adapter, kind, by, label) {
  const name = parisStamp() + '_' + kind + '_' + newId().slice(0, 4);
  const at = now();
  await adapter.putSnap(name, { at, kind, by: by || null, label: label || '', data: db.data });
  db.snaps.unshift({ name, at, kind, by: by || null, label: label || '', counts: { items: db.data.items.length, moments: db.data.moments.length } });
  return name;
}

// Une sauvegarde automatique par jour (avant la première modification du jour), gardée 60 jours.
async function autoSnapshot(db, adapter) {
  const today = parisDay();
  if (db.snaps.some((s) => s.kind === 'auto' && s.name.startsWith(today))) return;
  await snapshot(db, adapter, 'auto', null, 'Sauvegarde automatique');
  const limit = Date.now() - SNAP_KEEP_DAYS * 864e5;
  const old = db.snaps.filter((s) => s.kind === 'auto' && Date.parse(s.at) < limit);
  for (const s of old) { try { await adapter.delSnap(s.name); } catch { /* déjà absent */ } }
  db.snaps = db.snaps.filter((s) => !old.includes(s));
}

// ---------------------------------------------------------------- API

function passwordOk(given, expected) {
  if (!expected) return true;
  const a = Buffer.from(String(given || '')); const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Lit, modifie et réécrit la base. Si quelqu'un a écrit entre-temps, on relit et on recommence.
async function mutate(adapter, fn) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { db, tag } = await adapter.read();
    await autoSnapshot(db, adapter); // photo de la base AVANT la première modification du jour
    const out = await fn(db);
    if (out.unchanged) return out.result;
    db.version += 1;
    if (db.history.length > HISTORY_MAX) db.history = db.history.slice(-HISTORY_MAX);
    if (await adapter.write(db, tag)) return out.result;
    await sleep(60 + Math.random() * 200);
  }
  throw new HttpError(409, 'L’autre personne modifie en même temps : réessayez.');
}

// req : { method, path, key, body }   →   { status, json }
export async function handleApi(req, adapter, { password = '' } = {}) {
  try {
    const p = req.path;
    if (p === '/api/info' && req.method === 'GET') return { status: 200, json: { ...adapter.info(), passwordRequired: !!password } };
    if (!passwordOk(req.key, password)) {
      if (adapter.hosted) await sleep(800); // ralentit les essais au hasard
      return { status: 401, json: { error: 'Mot de passe requis' } };
    }
    if (req.method === 'GET') {
      if (p === '/api/version') return { status: 200, json: { version: await adapter.version() } };
      if (p === '/api/state') {
        const { db } = await adapter.read();
        return { status: 200, json: { version: db.version, data: db.data, history: db.history.slice(-400), pending: db.pending } };
      }
      return { status: 404, json: { error: 'Introuvable' } };
    }
    if (req.method !== 'POST') return { status: 404, json: { error: 'Introuvable' } };

    const body = req.body || {};
    const by = body.by;
    const checkWho = (db) => { if (!(db.data.settings.names || []).includes(by)) throw new HttpError(400, 'Qui êtes-vous ? (choisissez votre prénom dans l’app)'); };
    let m;
    if (p === '/api/op') return { status: 200, json: await mutate(adapter, (db) => { checkWho(db); return runOp(db, body.op, by); }) };
    if (p === '/api/undo') return { status: 200, json: await mutate(adapter, (db) => { checkWho(db); return undo(db, body.historyId, by); }) };
    if ((m = p.match(/^\/api\/pending\/(\w+)\/(approve|reject|cancel)$/))) return { status: 200, json: await mutate(adapter, (db) => { checkWho(db); return decide(db, m[1], by, m[2]); }) };
    if (p === '/api/snapshots/list') { const { db } = await adapter.read(); return { status: 200, json: { snapshots: db.snaps } }; }
    if (p === '/api/snapshots/create') {
      return { status: 200, json: await mutate(adapter, async (db) => { checkWho(db); const name = await snapshot(db, adapter, 'manuel', by, String(body.label || '').slice(0, 120)); return { result: { ok: true, name } }; }) };
    }
    if (p === '/api/snapshots/restore') {
      const name = String(body.name || '');
      return { status: 200, json: await mutate(adapter, async (db) => {
        checkWho(db);
        const meta = db.snaps.find((s) => s.name === name);
        if (!meta) throw new HttpError(400, 'Sauvegarde introuvable');
        const s = await adapter.getSnap(name);
        if (!s) throw new HttpError(400, 'Sauvegarde introuvable');
        await snapshot(db, adapter, 'avant-restauration', by, 'Avant restauration');
        db.data = s.data; normalize(db);
        db.history.push({ id: newId(), at: now(), by, type: 'restore', coll: null, label: 'Retour au point du ' + new Date(s.at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }), before: null, after: null, undone: false });
        return { result: { ok: true } };
      }) };
    }
    if (p === '/api/import') {
      const incoming = body.payload && (body.payload.data || body.payload);
      if (!incoming || !incoming.settings || !Array.isArray(incoming.items)) throw new HttpError(400, 'Ce fichier n’est pas une copie du Classeur.');
      return { status: 200, json: await mutate(adapter, async (db) => {
        checkWho(db);
        await snapshot(db, adapter, 'avant-import', by, 'Avant import d’une copie');
        db.data = JSON.parse(JSON.stringify(incoming)); normalize(db);
        db.pending = [];
        db.history.push({ id: newId(), at: now(), by, type: 'restore', coll: null, label: 'Import d’une copie', before: null, after: null, undone: false });
        return { result: { ok: true } };
      }) };
    }
    if (p === '/api/reset') {
      return { status: 200, json: await mutate(adapter, async (db) => {
        checkWho(db);
        await snapshot(db, adapter, 'avant-reinitialisation', by, 'Avant réinitialisation');
        const keepNames = db.data.settings.names;
        db.data = body.mode === 'demo' ? demo() : base();
        db.data.settings.names = keepNames;
        db.pending = [];
        db.history.push({ id: newId(), at: now(), by, type: 'restore', coll: null, label: body.mode === 'demo' ? 'Chargement des données d’exemple' : 'Remise à zéro', before: null, after: null, undone: false });
        return { result: { ok: true } };
      }) };
    }
    return { status: 404, json: { error: 'Introuvable' } };
  } catch (e) {
    return { status: e.status || 500, json: { error: e.message || String(e) } };
  }
}
