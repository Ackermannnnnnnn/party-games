/** Fausse room + faux dépôt GitHub : les tests ne touchent jamais au réseau. */
import { Room } from '../src/core/Room.js';
import { Player } from '../src/core/Player.js';

export function makeRoom(n, { keys = false } = {}) {
  const sent = [];
  const io = { to: (target) => ({ emit: (event, data) => sent.push({ target, event, data }) }) };
  const room = new Room('TEST01', io);
  const players = [];
  for (let i = 0; i < n; i++) {
    const p = new Player({ pseudo: `Joueur${i + 1}`, socketId: `s${i}`, avatar: 'goku' });
    if (keys) p.profileKey = `cle-de-test-${String(i).padStart(24, '0')}`;
    room.addPlayer(p); players.push(p);
  }
  return { room, players, sent, ids: players.map((p) => p.id) };
}

/** Mini dépôt GitHub en mémoire : une branche, des commits, un conflit à la demande. */
export function fakeGitHub(files = {}) {
  const state = { files: { ...files }, exists: true, head: 0, commits: [], conflicts: 0, down: false, blobs: [], trees: [], pending: [] };
  const res = (status, body, text) => ({ status, ok: status < 300, headers: { get: () => null }, json: async () => body, text: async () => text });
  state.fetch = async (url, opts = {}) => {
    if (state.down) throw new Error('réseau coupé');
    const p = url.replace(/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+/, '');
    const body = opts.body ? JSON.parse(opts.body) : null;
    if (p.startsWith('/contents/')) {
      const path = decodeURIComponent(p.slice(10).split('?')[0]);
      return path in state.files ? res(200, null, state.files[path]) : res(404, {});
    }
    if (p.startsWith('/git/ref/')) return res(200, { object: { sha: `c${state.head}` } });
    if (p.startsWith('/git/commits/')) return res(200, { tree: { sha: `t${state.head}` } });
    if (p === '/git/blobs') { state.blobs.push(Buffer.from(body.content, 'base64').toString('utf8')); return res(201, { sha: `b${state.blobs.length - 1}` }); }
    if (p === '/git/trees') { state.trees.push(body.tree); return res(201, { sha: `x${state.trees.length - 1}` }); }
    if (p === '/git/commits') { state.pending.push(body); return res(201, { sha: `p${state.pending.length - 1}00000000` }); }
    if (p.startsWith('/git/refs/')) {
      if (state.conflicts > 0) { state.conflicts -= 1; state.head += 1; return res(422, {}); }
      const c = state.pending[Number(body.sha.slice(1, -8))];
      if (c.parents[0] !== `c${state.head}`) return res(422, {});
      for (const f of state.trees[Number(c.tree.slice(1))]) { if (f.sha === null) delete state.files[f.path]; else state.files[f.path] = state.blobs[Number(f.sha.slice(1))]; }
      state.head += 1; state.commits.push(c.message);
      return res(200, {});
    }
    throw new Error(`route inattendue ${p}`);
  };
  return state;
}
