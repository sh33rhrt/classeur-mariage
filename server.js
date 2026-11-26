// Le Classeur — version locale : serveur et base de données sur votre ordinateur.
// Aucune dépendance : il suffit de Node.js (version 18 ou plus).
// Lancer : npm start   puis ouvrir http://localhost:3000

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { handleApi, freshDb, normalize } from './lib/core.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SNAP_DIR = path.join(DATA_DIR, 'snapshots');
const PUBLIC_DIR = path.join(ROOT, 'public');
const APP_PASSWORD = process.env.APP_PASSWORD || '';

fs.mkdirSync(SNAP_DIR, { recursive: true });

// ---------------------------------------------------------------- stockage fichier

function writeDb(obj) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 1));
  fs.renameSync(tmp, DB_FILE);
}

let db;
if (fs.existsSync(DB_FILE)) {
  db = normalize(JSON.parse(fs.readFileSync(DB_FILE, 'utf8')));
  // Données créées par la première version : retrouver les sauvegardes déjà présentes.
  if (!db.snaps.length) {
    for (const f of fs.readdirSync(SNAP_DIR).filter((x) => x.endsWith('.json')).sort().reverse()) {
      try {
        const s = JSON.parse(fs.readFileSync(path.join(SNAP_DIR, f), 'utf8'));
        db.snaps.push({ name: f.replace(/\.json$/, ''), at: s.at, kind: s.kind, by: s.by, label: s.label, counts: { items: (s.data.items || []).length, moments: (s.data.moments || []).length } });
      } catch { /* fichier illisible : ignoré */ }
    }
  }
} else {
  db = freshDb();
  writeDb(db);
}

const snapFile = (name) => {
  if (!/^[\w-]+$/.test(name)) throw new Error('Nom invalide');
  return path.join(SNAP_DIR, name + '.json');
};

const fileAdapter = {
  hosted: false,
  info: () => ({ hosted: false, realtime: 'sse', lanUrls: lanUrls(), port: PORT }),
  async read() { return { db: JSON.parse(JSON.stringify(db)), tag: db.version }; },
  async write(next, tag) {
    if (tag !== db.version) return false;
    db = next; writeDb(db); broadcast();
    return true;
  },
  async version() { return db.version; },
  async putSnap(name, body) { fs.writeFileSync(snapFile(name), JSON.stringify(body)); },
  async getSnap(name) { const f = snapFile(name); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; },
  async delSnap(name) { const f = snapFile(name); if (fs.existsSync(f)) fs.unlinkSync(f); }
};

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

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 5e6) { reject(new Error('Trop gros')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('JSON invalide')); } });
    req.on('error', reject);
  });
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
  const key = req.headers['x-app-key'] || url.searchParams.get('key') || '';
  try {
    if (url.pathname === '/api/events') {
      const { status } = await handleApi({ method: 'GET', path: '/api/version', key }, fileAdapter, { password: APP_PASSWORD });
      if (status !== 200) { res.writeHead(status); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write('event: change\ndata: ' + JSON.stringify({ version: db.version }) + '\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      const body = req.method === 'POST' ? await readBody(req) : null;
      const { status, json } = await handleApi({ method: req.method, path: url.pathname, key, body }, fileAdapter, { password: APP_PASSWORD });
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(json));
    }
    serveStatic(req, res, url);
  } catch (e) {
    if (!res.headersSent) { res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: e.message || String(e) })); }
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  Le Classeur est lancé.\n');
  console.log('  Sur cet ordinateur :   http://localhost:' + PORT);
  for (const u of lanUrls()) console.log('  Depuis un téléphone :  ' + u + '   (même wifi)');
  console.log('\n  Données : ' + DATA_DIR + (APP_PASSWORD ? '\n  Mot de passe : activé' : ''));
  console.log('  Pour arrêter : Ctrl + C\n');
});
