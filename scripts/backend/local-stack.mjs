// A stand-in for Supabase and Clerk that runs on this computer, so the backend can be developed and tested without
// either account:  node scripts/backend/local-stack.mjs
//
//   - a real Postgres (PGlite) with supabase/migrations applied, behind the same /rest/v1/rpc/<function> interface the
//     server talks to Supabase with (it also checks the `apikey` header, like Supabase does);
//   - a freshly generated login key pair: students' tokens are signed with the private key, and the server checks them
//     with the public key (CLERK_JWT_KEY), exactly as it does with Clerk's.
//
// It prints the environment variables to start the app's server with, and writes the keys to a file that the end-to-end
// test uses to sign in as test students.  Nothing here is for production.
import { generateKeyPairSync } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

import { PGlite } from '@electric-sql/pglite';

const PORT = Number(process.env.STACK_PORT ?? 8791);
const SECRET = 'sb_secret_local_only';
const KEYS_FILE = process.env.STACK_KEYS_FILE ?? join(process.env.TMPDIR ?? '/tmp', 'boshplus-local-stack-keys.json');
const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url);

const db = new PGlite();
for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) await db.exec(readFileSync(new URL(file, MIGRATIONS), 'utf8'));

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicPem = publicKey.export({ type: 'spki', format: 'pem' });
const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' });
writeFileSync(KEYS_FILE, JSON.stringify({ privatePem, publicPem, issuer: 'https://clerk.example.com', secret: SECRET }));

const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

// PostgREST calls a function with named arguments: select public.fn(p_user => $1, ...)
createServer(async (req, res) => {
  const match = req.url?.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/);
  if (req.method !== 'POST' || !match) return send(res, 404, { message: 'not found' });
  if (req.headers.apikey !== SECRET) return send(res, 401, { message: 'Invalid API key' });
  let body = '';
  for await (const chunk of req) body += chunk;
  try {
    const args = JSON.parse(body || '{}');
    const names = Object.keys(args);
    const params = names.map((n) => (args[n] !== null && typeof args[n] === 'object' ? JSON.stringify(args[n]) : args[n]));
    const casts = names.map((n, i) => (args[n] !== null && typeof args[n] === 'object' ? `$${i + 1}::jsonb` : `$${i + 1}`));
    const sql = `select public.${match[1]}(${names.map((n, i) => `${n} => ${casts[i]}`).join(', ')}) as r`;
    send(res, 200, (await db.query(sql, params)).rows[0].r);
  } catch (error) {
    send(res, 400, { message: String(error.message ?? error) });
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Local database ready on http://127.0.0.1:${PORT}   (keys written to ${KEYS_FILE})\n`);
  console.log('Start the app\'s server with:\n');
  console.log(`  EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_Y2xlcmsuZXhhbXBsZS5jb20k \\`);
  console.log(`  SUPABASE_URL=http://127.0.0.1:${PORT} SUPABASE_SECRET_KEY=${SECRET} \\`);
  console.log(`  CLERK_JWT_KEY='${publicPem.trim().replace(/\n/g, '\\n')}' \\`);
  console.log('  npx expo start --port 8090\n');
});
