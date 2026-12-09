import type { Person, Site, SearchHit, VisitPage, Via } from '@small-web/shared';
import type { NavState } from '@small-web/shared';

const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(BASE + path, init);
  } catch {
    throw new ApiError(0, 'Cannot reach the API. Is it running on :4000?');
  }
  const body = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) {
    const m = body?.error ?? body?.message;
    throw new ApiError(r.status, Array.isArray(m) ? m.join(', ') : String(m ?? `HTTP ${r.status}`));
  }
  return body as T;
}
const json = (method: string, body: unknown): RequestInit => ({
  method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

export const api = {
  people: () => call<Person[]>('/people'),
  addPerson: (name: string, role: Person['role']) => call<Person>('/people', json('POST', { name, role })),
  setAvatar: (id: string, image: string) => call<null>(`/people/${id}/avatar`, json('PUT', { image })),
  clearAvatar: (id: string) => call<null>(`/people/${id}/avatar`, { method: 'DELETE' }),
  sites: () => call<{ address: string; title: string; version: number; icon?: string }[]>('/sites'),
  site: (address: string) => call<Site>(`/sites/${encodeURIComponent(address)}`),
  search: (q: string) => call<SearchHit[]>(`/search?q=${encodeURIComponent(q)}`),
  getNav: (id: string) => call<NavState>(`/people/${id}/nav`),
  getTabs: (id: string) => call<{ tabs: { id: string; entries: NavState['entries']; index: number }[]; active: string }>(`/people/${id}/tabs`),
  putTabs: (id: string, tabs: { id: string; entries: NavState['entries']; index: number }[], active: string) =>
    call<null>(`/people/${id}/tabs`, json('PUT', { tabs, active })),
  putNav: (id: string, nav: NavState) => call<null>(`/people/${id}/nav`, json('PUT', nav)),
  addVisit: (id: string, address: string, via: Via, found: boolean) =>
    call<null>(`/people/${id}/visits`, json('POST', { address, via, found })),
  visits: (id: string, before?: string | null) =>
    call<VisitPage>(`/people/${id}/visits?limit=40${before ? `&before=${encodeURIComponent(before)}` : ''}`),
  preview: (html: string) => call<{ html: string }>('/sites/preview', json('POST', { html })),
  publish: (b: { personId: string; address: string; title: string; html: string; icon?: string }) =>
    call<{ address: string; version: number }>('/sites', json('POST', b)),
};
