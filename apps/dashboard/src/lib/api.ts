import type { ArenaSummary, ArenaView, DeskFlags, DeskMarket, DeskView } from '../../../server/src/api-types.ts';

export type { ArenaSummary, ArenaView, DeskFlags, DeskMarket, DeskView };
/* The server passes the arena's files through untyped. These are the shapes the runner and the arena CLI write. */
export type { ArenaState, Totals } from '../../../../packages/arena/src/ledger.ts';
export type { ArenaCheck } from '../../../../packages/arena/src/check.ts';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function get<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path);
  } catch {
    throw new ApiError(0, 'Cannot reach the Oakenshield server. Is it running?');
  }
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error ?? `${res.status} ${res.statusText}`;
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

export const api = {
  /** Every arena the server knows, the default one first. */
  arenas: () => get<{ arenas: ArenaSummary[] }>('/api/arenas').then(r => r.arenas),
  /** One arena by its directory name, or the default one. Null when the default arena does not exist yet. */
  arena: (id?: string) => get<ArenaView | null>(id ? `/api/arena?id=${encodeURIComponent(id)}` : '/api/arena'),
  /** One market at the trading desk, called by the traders its arena sealed. */
  desk: (market: DeskMarket, asset: string) => get<DeskView>(`/api/desk?market=${market}&asset=${encodeURIComponent(asset)}`),
  /** The desk's switches in Flagsmith. Null when the server has none. */
  deskFlags: () => get<DeskFlags | null>('/api/desk/flags'),
};
