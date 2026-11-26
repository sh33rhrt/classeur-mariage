// Version en ligne : toutes les routes /api/* passent par cette fonction Netlify.
// Le mot de passe est lu dans la variable d'environnement APP_PASSWORD (à créer dans Netlify, jamais dans le code).

import { getStore } from '@netlify/blobs';
import { handleApi } from '../../lib/core.js';
import { blobsAdapter } from '../../lib/blobs-adapter.js';

export default async (req) => {
  const password = (globalThis.Netlify && Netlify.env.get('APP_PASSWORD')) || process.env.APP_PASSWORD || '';
  if (!password) {
    // Par sécurité, aucune donnée n'est servie en ligne sans mot de passe.
    return Response.json({ error: 'Mot de passe non configuré : ajoutez la variable APP_PASSWORD dans Netlify, puis redéployez.' }, { status: 503 });
  }
  const url = new URL(req.url);
  let body = null;
  if (req.method === 'POST') {
    try { body = await req.json(); } catch { return Response.json({ error: 'JSON invalide' }, { status: 400 }); }
  }
  const adapter = blobsAdapter(getStore({ name: 'classeur', consistency: 'strong' }));
  const { status, json } = await handleApi({
    method: req.method,
    path: url.pathname,
    key: req.headers.get('x-app-key') || url.searchParams.get('key') || '',
    body
  }, adapter, { password });
  return Response.json(json, { status, headers: { 'Cache-Control': 'no-store' } });
};

export const config = { path: '/api/*' };
