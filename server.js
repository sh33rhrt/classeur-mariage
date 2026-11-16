// Le Classeur — serveur et base de données intégrée.
// Aucune dépendance : il suffit de Node.js (version 18 ou plus).
// Lancer : node server.js   puis ouvrir http://localhost:3000

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const seed = require('./seed');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SNAP_DIR = path.join(DATA_DIR, 'snapshots');
const PUBLIC_DIR = path.join(__dirname, 'public');
const APP_PASSWORD = process.env.APP_PASSWORD || '';
const HISTORY_MAX = 3000;
const SNAP_KEEP_DAYS = 60;

const COLLECTIONS = ['zones', 'boxes', 'items', 'moments', 'people', 'vendors', 'kits'];
const COLL_LABEL = { zones: 'la zone', boxes: 'le carton', items: 'l’élément', moments: 'le moment', people: 'la personne', vendors: 'le prestataire', kits: 'le kit', settings: 'les réglages' };

// ---------------------------------------------------------------- stockage

fs.mkdirSync(SNAP_DIR, { recursive: true });

let db = load();

function load() {
  if (fs.existsSync(DB_FILE)) {
    const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    for (const c of COLLECTIONS) raw.data[c] = raw.data[c] || [];
    raw.history = raw.history || [];
    raw.pending = raw.pending || [];
    return raw;
  }
  const fresh = { version: 1, data: seed.base(), history: [], pending: [] };
  writeFile(fresh);
  return fresh;
}

function writeFile(obj) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 1));
  fs.renameSync(tmp, DB_FILE);
}

function save() {
  db.version += 1;
  if (db.history.length > HISTORY_MAX) db.history = db.history.slice(-HISTORY_MAX);
  writeFile(db);
  broadcast();
}

const newId = () => crypto.randomBytes(5).toString('hex');
const now = () => new Date().toISOString();
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

function labelOf(coll, doc) {
  if (!doc) return '';
  if (coll === 'boxes') return 'Carton ' + (doc.num || '') + (doc.name ? ' · ' + doc.name : '');
  if (coll === 'moments') return (doc.start ? doc.start.replace(':', 'h') + ' · ' : '') + (doc.title || '');
  if (coll === 'people') return doc.role + (doc.name ? ' (' + doc.name + ')' : '');
  if (coll === 'vendors') return doc.cat + (doc.name ? ' · ' + doc.name : '');
  return doc.name || doc.title || '';
}

// ---------------------------------------------------------------- opérations

function findDoc(coll, id) {
  return (db.data[coll] || []).find((d) => d.id === id);
}

function checkOp(op) {
  if (!op || !['create', 'update', 'delete'].includes(op.type)) throw new Error('Opération inconnue');
  if (op.coll === 'settings') {
    if (op.type !== 'update') throw new Error('Réglages : mise à jour uniquement');
    return;
  }
  if (!COLLECTIONS.includes(op.coll)) throw new Error('Collection inconnue');
  if (op.type !== 'create' && !findDoc(op.coll, op.id)) throw new Error('Introuvable (déjà supprimé ?)');
}

// Applique une opération et renvoie l'entrée d'historique (sans l'enregistrer).
function applyOp(op, by) {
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
    const doc = findDoc(op.coll, op.id);
    entry.before = {}; entry.after = {};
    for (const k of Object.keys(op.data || {})) {
      if (k === 'id') continue;
      if (JSON.stringify(doc[k]) === JSON.stringify(op.data[k])) continue;
      entry.before[k] = clone(doc[k]); entry.after[k] = clone(op.data[k]);
      doc[k] = clone(op.data[k]);
    }
    if (!Object.keys(entry.after).length) return null; // rien n'a changé
    doc.updatedAt = now(); doc.updatedBy = by;
    entry.label = labelOf(op.coll, doc);
  } else {
    const i = list.findIndex((d) => d.id === op.id);
    entry.before = clone(list[i]); entry.label = labelOf(op.coll, list[i]);
    list.splice(i, 1);
  }
  return entry;
}

// Faut-il l'accord de l'autre personne ?
function needsValidation(op) {
  const r = (db.data.settings && db.data.settings.rules) || {};
  if (op.coll === 'settings') return null;
  if (op.type === 'delete' && r.delete) return 'Suppression';
  if (op.type === 'create' && r.add && (op.coll === 'moments' || op.coll === 'vendors')) return op.coll === 'moments' ? 'Nouveau moment' : 'Nouveau prestataire';
  if (op.type === 'update') {
    const doc = findDoc(op.coll, op.id);
    const changed = (keys) => keys.some((k) => k in (op.data || {}) && JSON.stringify(op.data[k]) !== JSON.stringify(doc[k]));
    if (r.schedule && op.coll === 'moments' && changed(['start', 'end', 'day'])) return 'Changement d’horaire';
    if (r.storage && op.coll === 'items' && changed(['boxId', 'place', 'need', 'have'])) return 'Rangement ou quantité';
  }
  return null;
}

function runOp(op, by) {
  checkOp(op);
  const reason = needsValidation(op);
  if (reason) {
    const doc = op.id ? clone(findDoc(op.coll, op.id)) : null;
    const p = { id: newId(), at: now(), by, op: clone(op), reason, status: 'pending', label: labelOf(op.coll, op.type === 'create' ? op.data : doc), current: doc };
    db.pending.push(p);
    save();
    return { pending: true, pendingId: p.id };
  }
  const entry = applyOp(op, by);
  if (entry) { db.history.push(entry); save(); }
  return { ok: true, docId: entry ? entry.docId : op.id };
}

function undo(historyId, by) {
  const e = db.history.find((h) => h.id === historyId);
  if (!e) throw new Error('Modification introuvable');
  if (e.undone) throw new Error('Déjà annulée');
  if (!['create', 'update', 'delete'].includes(e.type)) throw new Error('Cette ligne ne peut pas être annulée (utilisez un point de sauvegarde)');
  let op;
  if (e.coll === 'settings') op = { type: 'update', coll: 'settings', data: e.before };
  else if (e.type === 'create') {
    if (!findDoc(e.coll, e.docId)) throw new Error('Déjà supprimé entre-temps');
    op = { type: 'delete', coll: e.coll, id: e.docId };
  } else if (e.type === 'update') {
    if (!findDoc(e.coll, e.docId)) throw new Error('Supprimé entre-temps : restaurez-le d’abord');
    op = { type: 'update', coll: e.coll, id: e.docId, data: e.before };
  } else {
    if (findDoc(e.coll, e.docId)) throw new Error('Existe déjà');
    db.data[e.coll].push(clone(e.before));
    const entry = { id: newId(), at: now(), by, type: 'undo', coll: e.coll, docId: e.docId, label: e.label, ref: e.id, before: null, after: clone(e.before), undone: false };
    e.undone = true; e.undoneBy = by;
    db.history.push(entry); save();
    return { ok: true };
  }
  const entry = applyOp(op, by) || { id: newId(), at: now(), by, coll: e.coll, docId: e.docId, before: null, after: null };
  entry.type = 'undo'; entry.ref = e.id; entry.label = e.label; entry.undoOf = e.type;
  e.undone = true; e.undoneBy = by;
  db.history.push(entry); save();
  return { ok: true };
}

function decide(pendingId, by, action) {
  const p = db.pending.find((x) => x.id === pendingId);
  if (!p || p.status !== 'pending') throw new Error('Demande introuvable ou déjà traitée');
  if (action === 'cancel') {
    if (p.by !== by) throw new Error('Seule la personne qui a proposé peut annuler');
    p.status = 'cancelled';
  } else {
    if (p.by === by) throw new Error('C’est à l’autre personne de valider');
    if (action === 'approve') {
      checkOp(p.op);
      const entry = applyOp(p.op, p.by);
      if (entry) { entry.approvedBy = by; db.history.push(entry); }
      p.status = 'approved';
    } else p.status = 'rejected';
  }
  p.decidedBy = by; p.decidedAt = now();
  db.pending = db.pending.filter((x) => x.status === 'pending' || Date.now() - Date.parse(x.decidedAt || x.at) < 14 * 864e5);
  save();
  return { ok: true };
}

// ---------------------------------------------------------------- sauvegardes

function snapName(kind) {
  return now().replace(/[:.]/g, '-').slice(0, 19) + '_' + kind + '.json';
}

function snapshot(kind, by, label) {
  const name = snapName(kind);
  fs.writeFileSync(path.join(SNAP_DIR, name), JSON.stringify({ at: now(), kind, by: by || null, label: label || '', data: db.data }));
  return name;
}

function listSnapshots() {
  return fs.readdirSync(SNAP_DIR).filter((f) => f.endsWith('.json')).sort().reverse().map((f) => {
    try {
      const s = JSON.parse(fs.readFileSync(path.join(SNAP_DIR, f), 'utf8'));
      return { name: f, at: s.at, kind: s.kind, by: s.by, label: s.label, counts: { items: (s.data.items || []).length, moments: (s.data.moments || []).length } };
    } catch { return null; }
  }).filter(Boolean);
}

function restore(name, by) {
  if (!/^[\w-]+\.json$/.test(name)) throw new Error('Nom invalide');
  const file = path.join(SNAP_DIR, name);
  if (!fs.existsSync(file)) throw new Error('Sauvegarde introuvable');
  const s = JSON.parse(fs.readFileSync(file, 'utf8'));
  snapshot('avant-restauration', by, 'Avant restauration');
  db.data = s.data;
  for (const c of COLLECTIONS) db.data[c] = db.data[c] || [];
  db.history.push({ id: newId(), at: now(), by, type: 'restore', coll: null, label: 'Retour au point du ' + new Date(s.at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }), before: null, after: null, undone: false });
  save();
}

function autoSnapshot() {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const files = fs.readdirSync(SNAP_DIR);
  if (!files.some((f) => f.endsWith('_auto.json') && f.startsWith(today))) snapshot('auto', null, 'Sauvegarde automatique');
  const limit = Date.now() - SNAP_KEEP_DAYS * 864e5;
  for (const f of files) {
    const st = fs.statSync(path.join(SNAP_DIR, f));
    if (f.endsWith('_auto.json') && st.mtimeMs < limit) fs.unlinkSync(path.join(SNAP_DIR, f));
  }
}

// ---------------------------------------------------------------- temps réel (SSE)

const clients = new Set();
function broadcast() {
  const msg = 'event: change\ndata: ' + JSON.stringify({ version: db.version }) + '\n\n';
  for (const res of clients) res.write(msg);
}
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 25000);

// ---------------------------------------------------------------- HTTP

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push('http://' + a.address + ':' + PORT);
  return out;
}

function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 5e6) { reject(new Error('Trop gros')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('JSON invalide')); } });
    req.on('error', reject);
  });
}

function authorized(req, url) {
  if (!APP_PASSWORD) return true;
  const key = req.headers['x-app-key'] || url.searchParams.get('key') || '';
  const a = Buffer.from(String(key)); const b = Buffer.from(APP_PASSWORD);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function whoOf(body) {
  const names = db.data.settings.names || [];
  if (!body || !names.includes(body.by)) throw new Error('Qui êtes-vous ? (choisissez votre prénom dans l’app)');
  return body.by;
}

async function api(req, res, url) {
  const p = url.pathname;
  if (p === '/api/info' && req.method === 'GET') return send(res, 200, { lanUrls: lanUrls(), port: PORT, passwordRequired: !!APP_PASSWORD });
  if (!authorized(req, url)) return send(res, 401, { error: 'Mot de passe requis' });

  if (p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write('event: change\ndata: ' + JSON.stringify({ version: db.version }) + '\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (p === '/api/state' && req.method === 'GET') {
    return send(res, 200, { version: db.version, data: db.data, history: db.history.slice(-400), pending: db.pending });
  }
  if (req.method !== 'POST') return send(res, 404, { error: 'Introuvable' });

  const body = await readBody(req);
  const by = whoOf(body);
  let m;
  if (p === '/api/op') return send(res, 200, runOp(body.op, by));
  if (p === '/api/undo') return send(res, 200, undo(body.historyId, by));
  if ((m = p.match(/^\/api\/pending\/(\w+)\/(approve|reject|cancel)$/))) return send(res, 200, decide(m[1], by, m[2]));
  if (p === '/api/snapshots/list') return send(res, 200, { snapshots: listSnapshots() });
  if (p === '/api/snapshots/create') { const name = snapshot('manuel', by, String(body.label || '').slice(0, 120)); return send(res, 200, { ok: true, name }); }
  if (p === '/api/snapshots/restore') { restore(String(body.name || ''), by); return send(res, 200, { ok: true }); }
  if (p === '/api/reset') {
    snapshot('avant-reinitialisation', by, 'Avant réinitialisation');
    const keepNames = db.data.settings.names;
    db.data = body.mode === 'demo' ? seed.demo() : seed.base();
    db.data.settings.names = keepNames;
    db.pending = [];
    db.history.push({ id: newId(), at: now(), by, type: 'restore', coll: null, label: body.mode === 'demo' ? 'Chargement des données d’exemple' : 'Remise à zéro', before: null, after: null, undone: false });
    save();
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'Introuvable' });
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || !path.extname(rel)) rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Introuvable'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else serveStatic(req, res, url);
  } catch (e) {
    if (!res.headersSent) send(res, 400, { error: e.message || String(e) });
  }
});

autoSnapshot();
setInterval(autoSnapshot, 60 * 60 * 1000);

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  Le Classeur est lancé.\n');
  console.log('  Sur cet ordinateur :   http://localhost:' + PORT);
  for (const u of lanUrls()) console.log('  Depuis un téléphone :  ' + u + '   (même wifi)');
  console.log('\n  Données : ' + DATA_DIR + (APP_PASSWORD ? '\n  Mot de passe : activé' : ''));
  console.log('  Pour arrêter : Ctrl + C\n');
});
