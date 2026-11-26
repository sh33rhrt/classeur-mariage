// Stockage en ligne : Netlify Blobs.
// La base entière est un seul objet JSON « db » ; chaque écriture vérifie qu'il n'a pas changé
// depuis la lecture (onlyIfMatch), sinon core.js relit et recommence.

import { freshDb, normalize } from './core.js';

export function blobsAdapter(store) {
  return {
    hosted: true,
    info: () => ({ hosted: true, realtime: 'poll', lanUrls: [] }),

    async read() {
      let r = await store.getWithMetadata('db', { type: 'json' });
      if (!r) {
        await store.setJSON('db', freshDb(), { onlyIfNew: true, metadata: { version: 1 } });
        r = await store.getWithMetadata('db', { type: 'json' });
      }
      return { db: normalize(r.data), tag: r.etag };
    },

    async write(db, tag) {
      const { modified } = await store.setJSON('db', db, { onlyIfMatch: tag, metadata: { version: db.version } });
      return modified;
    },

    async version() {
      const m = await store.getMetadata('db');
      return m && m.metadata ? m.metadata.version || 0 : 0;
    },

    putSnap: (name, body) => store.setJSON('snap/' + name, body),
    getSnap: (name) => store.get('snap/' + name, { type: 'json' }),
    delSnap: (name) => store.delete('snap/' + name)
  };
}
