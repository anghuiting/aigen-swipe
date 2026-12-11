// Thin Spotify Web API client: auth header, 401 refresh, 429 backoff, paging.
// Only GET, POST /me/playlists and POST /playlists/{id}/items are ever used.

const BASE = 'https://api.spotify.com/v1/';
const MAX_RATE_RETRIES = 5;

// New API puts the track in `item`; the old `track` field may now be a boolean.
export function trackOf(entry) {
  const t = entry?.item ?? entry?.track;
  return t && typeof t === 'object' ? t : null;
}

export function createApi({ getAccess, refresh, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  function urlFor(pathOrUrl, params) {
    const u = new URL(pathOrUrl, BASE);
    if (params) for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    return u.toString();
  }

  async function request(method, pathOrUrl, { params, body } = {}) {
    const url = urlFor(pathOrUrl, params);
    let token = await getAccess();
    let refreshed = false;
    for (let rateRetries = 0; ; ) {
      const res = await fetchImpl(url, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 429 && rateRetries < MAX_RATE_RETRIES) {
        rateRetries++;
        await sleep(Number(res.headers.get('Retry-After') || 1) * 1000);
        continue;
      }
      if (res.status === 401 && !refreshed) {
        refreshed = true;
        token = await refresh();
        continue;
      }
      const data = res.status === 204 ? null : await res.json().catch(() => null);
      if (!res.ok) throw new Error(`Spotify ${res.status}: ${data?.error?.message || data?.error || '请求失败'}`);
      return data;
    }
  }

  const get = (pathOrUrl, params) => request('GET', pathOrUrl, { params });
  const post = (path, body) => request('POST', path, { body });

  async function* paginate(pathOrUrl, params) {
    let page = await get(pathOrUrl, params);
    while (page) {
      yield* page.items;
      page = page.next ? await get(page.next) : null;
    }
  }

  const collect = async (gen) => { const out = []; for await (const x of gen) out.push(x); return out; };

  return {
    get,
    post,
    paginate,
    getMe: () => get('me'),
    async getOwnPlaylists(meId) {
      const all = await collect(paginate('me/playlists', { limit: 50 }));
      return all
        .filter((p) => p && p.owner?.id === meId)
        .map((p) => ({ id: p.id, name: p.name, total: (p.items ?? p.tracks)?.total ?? 0 }));
    },
    getPlaylistEntries: (id) => collect(paginate(`playlists/${id}/items`, { limit: 100, market: 'from_token' })),
    getLikedEntries: () => collect(paginate('me/tracks', { limit: 50, market: 'from_token' })),
    async createPrivatePlaylist(name, description = 'Created by aigen-swipe') {
      const p = await post('me/playlists', { name, public: false, description });
      return { id: p.id, name: p.name };
    },
    async addItems(id, uris) {
      for (let i = 0; i < uris.length; i += 100) await post(`playlists/${id}/items`, { uris: uris.slice(i, i + 100) });
    },
    async getPlaylistTrackIds(id) {
      const entries = await collect(paginate(`playlists/${id}/items`, { limit: 100 }));
      return new Set(entries.map(trackOf).filter((t) => t?.id).map((t) => t.id));
    },
  };
}
