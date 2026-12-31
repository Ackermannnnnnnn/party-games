/**
 * Adresses du jeu. L'adresse officielle est un nom de domaine loué à l'année ; l'ancienne (gratuite, chez Render) reste
 * valable. On n'envoie les joueurs vers la nouvelle que si elle affiche vraiment le jeu : tant que le nom n'est pas
 * relié, ou le jour où il n'est plus payé, l'ancienne adresse continue toute seule.
 */
const HOME = process.env.HOME_URL || 'https://onjoue.click';
const OK_MS = 10 * 60_000;
const KO_MS = 60_000;

export const homeAddress = () => HOME.replace(/\/+$/, '');

/** Sites autorisés à parler au serveur. CORS_ORIGIN peut en contenir plusieurs, séparés par des virgules. */
export function allowedOrigins(env = process.env.CORS_ORIGIN) {
  const list = String(env || '').split(',').map((x) => x.trim().replace(/\/+$/, '')).filter(Boolean);
  if (list.includes('*')) return '*';
  const home = homeAddress();
  return [...new Set([...list, home, home.replace('://', '://www.')])];
}

const state = { ok: false, at: 0, pending: null };
export const http = { fetch: (...a) => fetch(...a) };

/** L'adresse officielle si elle répond avec notre jeu, sinon null. Le résultat est gardé quelques minutes. */
export async function liveAddress(now = Date.now()) {
  if (state.at && now - state.at < (state.ok ? OK_MS : KO_MS)) return state.ok ? homeAddress() : null;
  state.pending ||= (async () => {
    let ok = false;
    try {
      const r = await http.fetch(`${homeAddress()}/adresse.json`, { signal: AbortSignal.timeout(6000), redirect: 'error' });
      ok = r.ok && (await r.json())?.app === 'party-games';
    } catch { /* pas encore reliée, ou plus payée */ }
    state.ok = ok; state.at = now; state.pending = null;
  })();
  await state.pending;
  return state.ok ? homeAddress() : null;
}
