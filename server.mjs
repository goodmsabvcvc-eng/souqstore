// Node HTTP entry point for hosts that run a long-lived server (Render).
// Serves the built static site and routes /api/* to the existing handlers
// through the same bridge the Netlify build uses. No business logic here.
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PUB = join(ROOT, '.netlify-public');
const FN = join(ROOT, 'deploy/netlify/functions');
const REVIEW_KEY = process.env.REVIEW_KEY || '';
const PORT = Number(process.env.PORT || 3000);

const TYPES = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};

const mods = new Map();
async function load(name) {
  if (!mods.has(name)) mods.set(name, (await import(join(FN, name + '.mjs'))).default);
  return mods.get(name);
}

function gate(req, url, res) {
  if (!REVIEW_KEY) return true;
  if (url.searchParams.get('k') === REVIEW_KEY) {
    res.setHeader('Set-Cookie', 'af_review=' + REVIEW_KEY + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800');
    return true;
  }
  const cookie = String(req.headers.cookie || '');
  return cookie.split(/;\s*/).some(function (c) { return c === 'af_review=' + REVIEW_KEY; });
}

const server = http.createServer(async function (req, res) {
  try {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
    if (!gate(req, url, res)) {
      res.writeHead(401, {'content-type':'text/html; charset=utf-8'});
      res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Private preview</title><p style="font:16px system-ui;padding:2rem">This preview needs its review link.</p>');
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      const name = url.pathname.slice(5).replace(/[^a-z0-9-]/g, '');
      let handler;
      try { handler = await load(name); }
      catch (e) { res.writeHead(404, {'content-type':'application/json'}); res.end(JSON.stringify({ok:false,error:'no_function'})); return; }
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks).toString('utf8') : undefined;
      const headers = {};
      for (const [k, v] of Object.entries(req.headers)) headers[k] = Array.isArray(v) ? v.join(',') : v;
      headers['x-vercel-forwarded-for'] = req.socket.remoteAddress || 'unknown';
      const init = {method: req.method, headers};
      if (body !== undefined && req.method !== 'GET' && req.method !== 'HEAD') init.body = body;
      const request = new Request('http://' + (req.headers.host || 'localhost') + req.url, init);
      const context = {ip: req.socket.remoteAddress || '', waitUntil(p) { Promise.resolve(p).catch(function () {}); }};
      const out = await handler(request, context);
      const buf = Buffer.from(await out.arrayBuffer());
      const outHeaders = {};
      out.headers.forEach(function (v, k) { outHeaders[k] = v; });
      res.writeHead(out.status, outHeaders);
      res.end(buf);
      return;
    }
    let p = decodeURIComponent(url.pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = join(PUB, p);
    if (!file.startsWith(PUB)) { res.writeHead(403); res.end(); return; }
    const s = await stat(file).catch(function () { return null; });
    if (!s || !s.isFile()) { res.writeHead(404, {'content-type':'text/plain; charset=utf-8'}); res.end('not found'); return; }
    const data = await readFile(file);
    const noStore = /\.(html|json)$/.test(file);
    res.writeHead(200, {'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': noStore ? 'no-store, must-revalidate' : 'public, max-age=300'});
    res.end(data);
  } catch (e) {
    res.writeHead(500, {'content-type':'text/plain; charset=utf-8'});
    res.end('server error');
  }
});
server.listen(PORT, '0.0.0.0', function () { console.log('store server listening on ' + PORT); });
