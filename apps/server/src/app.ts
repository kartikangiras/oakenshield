/*
 * The arena's server: it shows what the runners report and serves the built pages. It holds no
 * Flagsmith admin key and decides nothing. For the trading desk it reads public prices, and the
 * desk's switches from Flagsmith with the Desk environment's client side key. A runner trades on another machine and pushes its state here;
 * the pages read it back.
 */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import type { Health } from './api-types.ts';
import { Arenas } from './arena.ts';
import { Desk, tradersOf } from './desk.ts';
import { deskEnvironment, Operator } from './operator.ts';

export const VERSION: string = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

export interface AppOptions {
  /** The built landing page and dashboard (apps/dashboard/dist). Without it only the API answers. */
  dashboardDir?: string;
  /** What a runner must send to report its state. Without it nobody can write. */
  ingestToken?: string;
  startedAt?: string;
  /** Where the default trading arena's files live (arenas/up-or-down). The directories beside it are the other arenas. */
  arenaDir?: string;
  /** The folder name of the arena the pages open on. Without it, or until it exists, that is the default arena. */
  primaryArena?: string;
  /** The desk's switches in Flagsmith. Without it, the Desk environment named beside the server, if any. */
  operator?: Operator;
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.map': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};

function send(res: ServerResponse, status: number, body: unknown) {
  const json = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(json);
}

async function readJson(req: IncomingMessage, limit = 2 * 1024 * 1024): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new HttpError(413, 'Request body too large');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Body must be JSON');
  }
}

export function createApp(opts: AppOptions): { server: Server } {
  const startedAt = opts.startedAt ?? new Date().toISOString();
  const arenas = new Arenas(opts.arenaDir, opts.primaryArena);

  const health = (): Health => ({ ok: true, version: VERSION, startedAt, arenas: arenas.list().length, ingestProtected: !!opts.ingestToken });

  type Handler = (req: IncomingMessage, res: ServerResponse, url: URL) => Promise<void> | void;
  const routes = new Map<string, Handler>();
  const route = (method: string, path: string, handler: Handler) => routes.set(`${method} ${path}`, handler);

  /** The arena a request names with ?id=, or the one the pages open on. */
  const arenaId = (url: URL) => {
    const id = arenas.resolve(url.searchParams.get('id'));
    if (id === undefined) throw new HttpError(404, 'No such arena');
    return id;
  };

  route('GET', '/api/health', (_q, res) => send(res, 200, health()));
  route('GET', '/api/arenas', (_q, res) => send(res, 200, { arenas: arenas.list() }));
  route('GET', '/api/arena', (_q, res, url) => send(res, 200, arenas.view(arenaId(url))));
  // The trading desk: the sealed traders of an arena on a market a visitor picks, from public prices. Reads only.
  const operator = opts.operator ?? new Operator(deskEnvironment());
  const desk = new Desk(id => {
    const view = arenas.has(id) ? arenas.view(id) : null;
    const traders = view && tradersOf(view.record);
    return traders ? { traders, names: view.names } : null;
  }, operator);
  // The desk's switches in Flagsmith, for the page to follow while it is open.
  route('GET', '/api/desk/flags', async (_q, res) => send(res, 200, await operator.flags()));
  route('GET', '/api/desk', async (_q, res, url) => {
    // The operator's kill switch closes the desk before any price is asked for.
    if ((await operator.flags())?.open === false) throw new HttpError(503, 'The desk is closed: its operator switched desk_open off in Flagsmith.');
    let view;
    try { view = desk.view(url.searchParams.get('market') ?? '', (url.searchParams.get('asset') ?? '').toLowerCase()); }
    catch (e) { throw new HttpError(404, (e as Error).message); }
    try { send(res, 200, await view); }
    catch (e) { throw new HttpError(502, `The price feed did not answer: ${(e as Error).message}`); }
  });
  // A runner's own report of its paper trades. Without a token configured nobody can write it.
  route('POST', '/api/arena/state', async (req, res, url) => {
    if (!opts.ingestToken || req.headers.authorization !== `Bearer ${opts.ingestToken}`) throw new HttpError(401, 'Bad or missing token');
    // A runner that names no arena is the default arena's, whichever arena the pages open on.
    const id = url.searchParams.has('id') ? arenaId(url) : arenas.own;
    arenas.push(id, await readJson(req));
    send(res, 200, { ok: true });
  });

  const dashboardDir = opts.dashboardDir && existsSync(join(opts.dashboardDir, 'index.html')) ? resolve(opts.dashboardDir) : null;

  const serveStatic = (res: ServerResponse, pathname: string) => {
    if (!dashboardDir) {
      send(res, 200, { name: 'Oakenshield API', version: VERSION, hint: 'The pages are not built. Run `npm run build` or `npm run dev`.' });
      return;
    }
    let file = normalize(join(dashboardDir, decodeURIComponent(pathname)));
    if (!file.startsWith(dashboardDir)) throw new HttpError(403, 'Forbidden');
    // The landing page is /index.html and the dashboard /app/index.html.
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    let status = 200;
    if (!existsSync(file)) {
      const notFound = join(dashboardDir, '404.html');
      [file, status] = existsSync(notFound) ? [notFound, 404] : [join(dashboardDir, 'index.html'), 200];
    }
    const type = MIME[extname(file)] ?? 'application/octet-stream';
    const immutable = pathname.startsWith('/assets/');
    res.writeHead(status, { 'content-type': type, 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' });
    createReadStream(file).pipe(res);
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) {
        const handler = routes.get(`${req.method} ${url.pathname}`);
        if (!handler) throw new HttpError(404, `No route for ${req.method} ${url.pathname}`);
        await handler(req, res, url);
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed');
      serveStatic(res, url.pathname);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) console.error(err);
      if (!res.headersSent) send(res, status, { error: (err as Error).message });
      else res.end();
    }
  });

  return { server };
}
