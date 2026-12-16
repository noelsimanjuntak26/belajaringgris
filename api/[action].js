import { createClient } from '@libsql/client/web';
import { connect } from '../server/database.js';
import { api } from '../server/lingua.js';

let database;

export default {
  async fetch(request) {
    const url = process.env.TURSO_DATABASE_URL;
    const authToken = process.env.TURSO_AUTH_TOKEN;
    if (!url || !authToken) {
      return Response.json({ error: 'Lengkapi TURSO_DATABASE_URL dan TURSO_AUTH_TOKEN di Vercel, lalu deploy ulang.' }, { status: 503 });
    }
    try {
      database ??= connect(createClient({ url, authToken }));
      return await api(request, await database);
    } catch {
      database = undefined;
      return Response.json({ error: 'Koneksi Turso gagal. Periksa URL dan token database di Vercel.' }, { status: 503 });
    }
  }
};
