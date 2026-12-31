/**
 * Historique des parties (page admin → onglet « Historique »).
 *
 * Chaque partie terminée (podium, révélation, album…) devient un « récap » :
 *   { id, game, label, room, startedAt, endedAt, durationSec, host, players, winner, ranking, recap, options }
 *
 * Stockage : Render (offre gratuite) efface disque et mémoire à chaque mise en veille.
 * Les récaps sont donc enregistrés dans le dépôt GitHub, sur la branche « data »
 * (fichiers history/AAAA-MM.json), qui ne déclenche aucun déploiement.
 * Sans GITHUB_TOKEN (développement local) : fichier server/data/history.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { logger } from '../utils/logger.js';
import { githubEnabled, readText, commitFiles } from '../utils/github.js';
import { standingKind, computeStandings, teamStandings } from '../core/standings.js';
import { TEAM_NAMES } from '../core/teams.js';
import { CHARACTERS } from '../games/whoisit/characters.js';

const DATA_BRANCH = () => process.env.HISTORY_BRANCH || 'data';
const FLUSH_DELAY_MS = 8000;
const MAX_RECORD_BYTES = 60_000;
const LOCAL_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../data/history.json');

export const GAME_LABELS = {
  imposter: "Jeu de l'imposteur", quiz: 'Quiz culture G', petitbac: 'Petit Bac', werewolf: 'Loup-Garou',
  telephone: 'Gartic Phone', bombparty: 'BombParty', cemantix: 'Cémantix', codenames: 'Codenames', blindtest: 'Blind Test', liarsbar: "Liar's Bar", whoisit: 'Qui est-ce ?', prophunt: 'Prop Hunt',
  mimes: 'Mimes et mots', front: 'Sur le front', verite: 'Action ou vérité',
  dessin: 'Dessine, devine', bluff: 'Le Bluff', quidenous: 'Qui de nous ?', des: 'Dés menteurs', quisuisje: 'Qui suis-je ?',
};

const CHAR_NAMES = new Map(CHARACTERS.map((c) => [c.id, c.name]));

/** Phase qui marque la fin d'une partie, par jeu. */
export const FINAL_PHASES = {
  quiz: 'PODIUM', blindtest: 'PODIUM', petitbac: 'PODIUM', bombparty: 'GAME_OVER', codenames: 'GAME_OVER',
  werewolf: 'GAME_OVER', imposter: 'RESULTS', telephone: 'ALBUM', cemantix: 'REVEAL', liarsbar: 'GAME_OVER', whoisit: 'GAME_OVER', prophunt: 'GAME_OVER', mimes: 'GAME_OVER', front: 'GAME_OVER', verite: 'GAME_OVER',
  dessin: 'GAME_OVER', bluff: 'GAME_OVER', quidenous: 'GAME_OVER', des: 'GAME_OVER', quisuisje: 'GAME_OVER',
};

// ───────────────────────── Construction du récap ─────────────────────────

const WEREWOLF_WINNER = { piper: 'Le joueur de flûte', village: 'Le village', wolves: 'Les loups-garous', lovers: 'Les amoureux', white_wolf: 'Le loup blanc', nobody: 'Personne' };
const IMPOSTER_WINNER = { civils: 'Les civils', imposter: "L'imposteur", mr_white: 'Mr White' };
const TEAM = { red: 'Équipe rouge', blue: 'Équipe bleue' };

function safe(fn, fallback = null) {
  try { return fn(); } catch (e) { logger.warn({ err: e?.message }, 'history: extractor failed'); return fallback; }
}

/** Remplace partout les identifiants de joueurs par leur pseudo (clés et valeurs), retire les données lourdes. */
function humanize(value, names, depth = 0) {
  if (depth > 8 || value == null) return value;
  if (typeof value === 'string') {
    if (value.startsWith('data:')) return '[image]';
    const text = names.get(value) ?? [...names].reduce((s, [id, n]) => (id.length >= 8 && s.includes(id) ? s.replaceAll(id, n || '?') : s), value);
    return text.length > 400 ? `${text.slice(0, 400)}…` : text;
  }
  if (Array.isArray(value)) return value.slice(0, 120).map((v) => humanize(v, names, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === 'strokes') continue; // dessins : trop lourds pour l'historique
      if (k === 'avatar' || k === 'cover' || k === 'image') { out[k] = typeof v === 'string' && !v.startsWith('data:') ? v : null; continue; }
      out[names.get(k) ?? k] = humanize(v, names, depth + 1);
    }
    return out;
  }
  return value;
}

/** Infos par jeu : vainqueur, classement, récap détaillé. */
const EXTRACTORS = {
  quiz(g) {
    const ranking = g._leaderboard().map((r) => ({ id: r.playerId, score: r.points, detail: `${g.correctCounts.get(r.playerId) || 0} bonne(s) réponse(s)` }));
    const recap = {
      questions: g.history.map((h) => ({
        question: h.question, answer: h.correctAnswer, category: h.category,
        found: Object.entries(h.perPlayer || {}).filter(([, p]) => p.correct).map(([id]) => id),
      })),
    };
    return { ranking, recap };
  },
  blindtest(g) {
    const ranking = g._leaderboard().map((r) => ({ id: r.playerId, score: r.points, detail: `${r.found} trouvé(s)` }));
    const recap = { rounds: g.history.map((h) => ({ universe: h.universe, answer: h.answer, artist: h.artist, song: h.song, found: h.finders })) };
    return { ranking, recap };
  },
  petitbac(g) {
    const ranking = [...g.scores.entries()].sort((a, b) => b[1] - a[1]).map(([id, points]) => ({ id, score: points }));
    return { ranking, recap: { rounds: g.history } };
  },
  bombparty(g, pub) {
    const ranking = (pub.ranking || []).map((r) => ({ id: r.id, score: null, detail: `${r.words || 0} mot(s)${r.longest ? ` · plus long : ${r.longest}` : ''}` }));
    return { ranking, winnerId: pub.winnerId || null, recap: { rounds: pub.round, wordsUsed: pub.usedCount } };
  },
  codenames(g, pub) {
    const teams = {};
    for (const p of pub.players || []) if (p.team) (teams[p.team] ||= []).push({ id: p.id, role: p.role });
    return {
      winnerText: pub.coop ? (pub.winner === 'red' ? 'Tout le monde, contre le jeu' : 'Le jeu') : pub.winner ? TEAM[pub.winner] || pub.winner : null,
      winnerIds: (pub.players || []).filter((p) => p.team === pub.winner).map((p) => p.id),
      ranking: (pub.players || []).map((p) => ({ id: p.id, score: null, detail: `${TEAM[p.team] || 'Sans équipe'}${p.role === 'spy' ? ' · espion' : ''}`, win: p.team === pub.winner })),
      recap: { reason: pub.reason, teams, board: (pub.board || []).map((c) => ({ word: c.word, color: c.color, revealed: c.revealed })), clues: (pub.history || []).map((h) => ({ team: h.team, spy: h.spyId, word: h.word, count: h.count })) },
    };
  },
  werewolf(g, pub) {
    const res = pub.result || {};
    const winners = new Set(res.winners || []);
    return {
      winnerText: WEREWOLF_WINNER[res.winner] || res.winner || null,
      winnerIds: [...winners],
      ranking: (pub.players || []).map((p) => ({ id: p.id, score: null, detail: `${p.role || '?'}${p.alive ? ' · survivant' : ` · mort (nuit ${p.deathNight ?? '?'})`}${p.mayor ? ' · maire' : ''}`, win: winners.has(p.id) })),
      recap: { nights: pub.night, deaths: pub.deaths, lovers: pub.lovers },
    };
  },
  imposter(g, pub) {
    const r = pub.result || {};
    // un coupable démasqué ne gagne pas, même si l'autre s'en sort
    const won = (x) => !!x && (r.winner === 'civils' ? x.role === 'civil' : r.winner === 'mr_white' ? x.role === 'mr_white' : r.winner === 'imposter' && x.role !== 'civil' && !x.eliminated);
    const winners = (r.roles || []).filter(won);
    return {
      winnerText: (r.winner === 'imposter' && winners.length && winners.every((x) => x.role === 'mr_white') ? 'Mr White' : IMPOSTER_WINNER[r.winner]) || r.winner || null,
      winnerIds: winners.map((x) => x.id),
      ranking: (pub.scores || []).map((s) => {
        const me = (r.roles || []).find((x) => x.id === s.id); const role = me?.role;
        return { id: s.id, score: s.points, detail: role === 'imposter' ? 'Imposteur' : role === 'mr_white' ? 'Mr White' : 'Civil', win: won(me) };
      }),
      recap: {
        civilWord: r.civilWord ?? g.civilWord, imposterWord: r.imposterWord ?? g.imposterWord, theme: r.themeLabel,
        reason: r.reason, mrWhiteGuess: r.mrWhiteGuess, votes: r.votesBy,
        clues: pub.descriptions,
      },
    };
  },
  telephone(g) {
    return {
      ranking: g.order.map((id) => ({ id, score: null })),
      recap: {
        albums: g.chains.map((c) => ({
          owner: c.ownerId,
          entries: c.entries.map((e) => ({ type: e.type, author: e.authorId, text: e.type === 'text' ? e.text : undefined, auto: e.auto || undefined })),
        })),
      },
    };
  },
  mimes(g, pub) {
    const wins = new Set(pub.winners || []);
    const names = wins.size ? [...wins].map((t) => pub.teams[t].color).join(' et ') : null;
    return {
      winnerText: names ? `Équipe ${names}` : null,
      winnerIds: pub.players.filter((p) => wins.has(p.team)).map((p) => p.id),
      ranking: [...pub.players].filter((p) => p.team !== null).sort((a, b) => pub.teams[b.team].total - pub.teams[a.team].total)
        .map((p) => ({ id: p.id, score: pub.teams[p.team].total, detail: `Équipe ${pub.teams[p.team].color}`, win: wins.has(p.team) })),
      recap: { teams: pub.teams.map((t) => ({ color: t.color, rounds: t.rounds })) },
    };
  },
  front(g, pub) {
    return { ranking: pub.ranking.map((r) => ({ id: r.id, score: r.score })), recap: {} };
  },
  verite(g, pub) {
    return { ranking: pub.ranking.map((r) => ({ id: r.id, score: r.score, detail: `${r.verite} vérité(s) · ${r.action} action(s) · ${r.refus} refus` })), recap: {} };
  },
  dessin(g, pub) { return { ranking: pub.ranking.map((r) => ({ id: r.id, score: r.score })), recap: { words: g.gallery.map((x) => ({ by: x.by, word: x.word, found: x.found })) } }; },
  bluff(g, pub) { return { ranking: pub.ranking.map((r) => ({ id: r.id, score: r.score, detail: `${g.fooled.get(r.id) || 0} joueur(s) piégé(s)` })), recap: {} }; },
  quidenous(g, pub) { return { ranking: pub.ranking.map((r) => ({ id: r.id, score: r.score, detail: `désigné ${g.named.get(r.id) || 0} fois` })), recap: {} }; },
  des(g, pub) { return { winnerId: pub.ranking[0]?.id || null, ranking: pub.ranking.map((r) => ({ id: r.id, score: null })), recap: { rounds: pub.round } }; },
  quisuisje(g, pub) {
    const wins = new Set((pub.winners || []).flatMap((t) => g.fixed[t] || []));
    const fixe = pub.format === 'fixe' && !g.solo;
    return {
      ...(fixe ? { winnerIds: [...wins] } : {}),
      ranking: pub.ranking.map((r) => ({ id: r.id, score: r.score, ...(fixe ? { win: wins.has(r.id) } : {}) })),
      recap: {
        mode: g.solo ? 'Chacun pour soi' : fixe ? 'En équipes' : 'Duos qui tournent',
        events: g.history.flatMap((h) => {
          const name = (id) => g.person(id).pseudo;
          return [
            { round: h.round, text: `Manche ${h.round}${h.master ? ` · maître du jeu : ${name(h.master)}` : ''}` },
            ...h.cards.map((c) => ({ text: `${name(c.by)} était « ${c.w} » · ${c.ms === null ? 'pas trouvé' : `${Math.round(c.ms / 1000)} s`}`, accent: !!h.winner?.includes(c.by) })),
          ];
        }),
      },
    };
  },
  prophunt(g, pub) {
    const top = (pub.ranking || [])[0];
    return {
      winnerIds: top ? [top.id] : [],
      ranking: (pub.ranking || []).map((r) => ({ id: r.id, score: r.score, detail: `${r.kills} trouvé(s) · ${r.survived} manche(s) survécue(s)`, win: top && r.id === top.id })),
      recap: {
        events: (g.log || []).map((e) => {
          if (e.t === 'round') return { round: e.round, text: `Manche ${e.round} · ${e.map} · chasseurs : ${e.hunters.join(', ')}` };
          if (e.t === 'kill') return { text: `${e.by} a trouvé ${e.target}${e.model ? ` (déguisé en ${e.model})` : ''}`, accent: true };
          if (e.t === 'exhausted') return { text: `${e.target} s'est épuisé à tirer sur des objets`, danger: true };
          if (e.t === 'end') return { text: e.winner === 'hunters' ? 'Les chasseurs gagnent la manche' : `Les cachés gagnent : ${e.survivors.join(', ')} ont survécu`, accent: true };
          return null;
        }).filter(Boolean),
      },
    };
  },
  whoisit(g, pub) {
    const MODE = { duel: 'Duel', akinator: "L'app devine", postit: 'Qui suis-je ? chacun pour soi', meneur: 'Un meneur, tous devinent' };
    const ANS = { yes: 'oui', no: 'non', idk: 'je ne sais pas', probably: 'probablement', probably_not: 'probablement pas' };
    const ch = (id) => CHAR_NAMES.get(id) || id;
    const winners = pub.mode === 'duel' && pub.result?.winnerSide ? (g.sides?.[pub.result.winnerSide]?.members || []) : (pub.ranking || []).filter((r, i) => i === 0 && (r.score > 0 || r.found)).map((r) => r.id);
    return {
      winnerIds: winners,
      ranking: (pub.ranking || []).map((r) => ({ id: r.id, score: pub.mode === 'postit' ? null : r.score, detail: pub.mode === 'postit' ? (r.found ? `trouvé en ${r.questions} question(s)` : 'pas trouvé') : null, win: winners.includes(r.id) })),
      recap: {
        mode: MODE[pub.mode] || pub.mode,
        events: (g.log || []).map((e) => {
          if (e.t === 'start' || e.t === 'round' || e.t === 'aki_start' || e.t === 'aki_end') return { text: e.text, accent: e.t === 'aki_end' };
          if (e.t === 'q') return { text: `${e.by} : ${e.text} → ${ANS[e.answer] || e.answer}${e.auto ? '' : e.answeredBy ? ` (répondu par ${e.answeredBy})` : ''}` };
          if (e.t === 'aki_q') return { text: `L'app : ${e.text} → ${ANS[e.answer] || e.answer}` };
          if (e.t === 'aki_guess') return { text: `L'app propose ${ch(e.char)} : ${e.ok ? 'gagné' : 'raté'}`, accent: true };
          if (e.t === 'guess') return { text: `${e.by} propose ${ch(e.char)} : ${e.ok ? 'bonne réponse !' : 'raté'}`, accent: true, danger: !e.ok };
          if (e.t === 'time') return { text: `${e.by} : temps écoulé` };
          if (e.t === 'left') return { text: `${e.by} est parti` };
          return null;
        }).filter(Boolean),
      },
    };
  },
  liarsbar(g, pub) {
    const RANK = { K: 'Roi', Q: 'Dame', A: 'As', J: 'Joker', D: 'Diable' };
    return {
      winnerIds: pub.winnerId ? [pub.winnerId] : [],
      ranking: (pub.ranking || []).map((r) => ({ id: r.id, score: null, detail: `${r.shots} tir(s) au revolver${r.id === pub.winnerId ? ' · survivant' : ''}`, win: r.id === pub.winnerId })),
      recap: {
        events: (g.log || []).map((e) => {
          if (e.t === 'round') return { round: e.round, text: `Manche ${e.round} : table de ${RANK[e.tableCard]}s (${e.players} joueurs)` };
          if (e.t === 'play') return { text: `${e.by} pose ${e.count} carte(s)${e.auto ? ' (temps écoulé)' : ''}` };
          if (e.t === 'accuse') return { text: `${e.by} crie « Menteur ! » à ${e.target}${e.forced ? ' (obligé)' : ''} → ${e.cards.map((c) => RANK[c]).join(', ')} : ${e.devil ? 'carte du Diable !' : e.lie ? 'mensonge' : 'vérité'}`, accent: true };
          if (e.t === 'shot') return { text: `${e.by} tire (${e.n}/6) : ${e.fired ? '💥 BANG, éliminé' : 'clic, survit'}`, danger: e.fired };
          if (e.t === 'left') return { text: `${e.by} a quitté la table` };
          if (e.t === 'timeout') return { text: `${e.by} : temps écoulé` };
          return null;
        }).filter(Boolean),
      },
    };
  },
  cemantix(g, pub) {
    const players = [...(pub.players || [])].sort((a, b) => (a.found === b.found ? (a.foundRank || 99) - (b.foundRank || 99) || b.bestTemp - a.bestTemp : a.found ? -1 : 1));
    return {
      winnerIds: players.filter((p) => p.foundRank === 1).map((p) => p.id),
      ranking: players.map((p) => ({ id: p.id, score: null, detail: p.found ? `trouvé en ${p.count} essai(s)${p.foundAfterSec != null ? `, ${p.foundAfterSec}s` : ''}` : `pas trouvé · ${p.count} essai(s)`, win: p.foundRank === 1 })),
      recap: { secret: pub.secret, reason: pub.reason, top: (pub.top || []).slice(0, 10) },
    };
  },
};

/** Construit le récap d'une partie qui vient de se terminer. */
export function buildRecord(room, game, startedAt) {
  const pub = safe(() => game.getPublicState(), {}) || {};
  // Tous les noms connus : joueurs présents + ceux mémorisés par le jeu
  const names = new Map();
  const avatars = new Map();
  for (const p of room.players.values()) { names.set(p.id, p.pseudo); avatars.set(p.id, p.avatar); }
  for (const src of [game.snapshot, game.stats, game.players]) {
    if (src instanceof Map) for (const [id, v] of src) if (v?.pseudo && !names.has(id)) { names.set(id, v.pseudo); avatars.set(id, v.avatar || null); }
  }
  for (const p of [...(pub.players || []), ...(pub.leaderboard || []), ...(pub.ranking || [])]) {
    const id = p.id || p.playerId;
    if (id && p.pseudo && !names.has(id)) { names.set(id, p.pseudo); avatars.set(id, p.avatar || null); }
  }

  const ex = safe(() => EXTRACTORS[game.id]?.(game, pub), null) || {};
  // Partie en équipes : c'est l'équipe qui gagne
  const board = safe(() => game.lineup && game.teamBoard(), null);
  const teamPlaces = board?.length ? teamStandings(board) : null;
  if (teamPlaces) {
    const won = teamPlaces.filter((x) => x.win).map((x) => x.id);
    const label = [...new Set(won.map((id) => game.teamOf(id)))].map((t) => `Équipe ${TEAM_NAMES[t]}`).join(' et ');
    ex.winnerIds = won; delete ex.winnerId;
    if (label) ex.winnerText = label;
    ex.ranking = (ex.ranking || []).map((r) => { const t = game.teamOf(r.id); return { ...r, win: won.includes(r.id), detail: [t === null ? null : `Équipe ${TEAM_NAMES[t]}`, r.detail].filter(Boolean).join(' · ') || null }; });
  }
  const ranking = (ex.ranking || []).filter((r) => names.has(r.id)).map((r, i) => ({
    rank: i + 1, pseudo: names.get(r.id), avatar: avatars.get(r.id) || null,
    score: r.score ?? null, detail: r.detail || null, win: r.win ?? undefined,
  }));
  let winnerIds = ex.winnerIds || (ex.winnerId ? [ex.winnerId] : null);
  if (!winnerIds && ranking.length && ranking[0].score != null && ranking[0].score > 0) {
    const top = ranking[0].score;
    winnerIds = (ex.ranking || []).filter((r) => r.score === top).map((r) => r.id);
  }
  const winnerNames = (winnerIds || []).map((id) => names.get(id)).filter(Boolean);
  const winner = ex.winnerText
    ? `${ex.winnerText}${winnerNames.length ? ` (${winnerNames.join(', ')})` : ''}`
    : winnerNames.join(', ') || null;

  const endedAt = Date.now();
  const players = room.players.size
    ? [...room.players.values()].map((p) => ({ pseudo: p.pseudo, avatar: p.avatar || null }))
    : ranking.map((r) => ({ pseudo: r.pseudo, avatar: r.avatar }));
  const record = {
    id: `${new Date(endedAt).toISOString().slice(0, 10)}-${crypto.randomBytes(4).toString('hex')}`,
    game: game.id,
    label: GAME_LABELS[game.id] || game.id,
    room: room.code,
    startedAt: startedAt || null,
    endedAt,
    durationSec: startedAt ? Math.round((endedAt - startedAt) / 1000) : null,
    host: names.get(room.hostId) || null,
    players,
    winner,
    ranking,
    recap: humanize(ex.recap || {}, names),
    options: humanize(game.options || {}, names),
  };
  // Classement avec les identifiants (points de soirée, XP) : jamais écrit dans l'historique
  const kind = teamPlaces ? 'score' : standingKind(game);
  const standings = teamPlaces ? teamPlaces.filter((x) => names.has(x.id)) : computeStandings(kind, (ex.ranking || []).filter((r) => names.has(r.id)), ex.winnerIds || (ex.winnerId ? [ex.winnerId] : null));
  Object.defineProperty(record, 'standings', { value: { kind, list: standings, person: (id) => ({ pseudo: names.get(id), avatar: avatars.get(id) || null }) }, enumerable: false });
  // Garde-fou : un récap reste petit
  let json = JSON.stringify(record);
  if (json.length > MAX_RECORD_BYTES) { record.recap = { note: 'Récap trop volumineux, résumé seulement.' }; json = JSON.stringify(record); }
  return record;
}

// ───────────────────────── Stockage ─────────────────────────

const monthOf = (ts) => new Date(ts).toISOString().slice(0, 7); // AAAA-MM (UTC)
const fileOf = (month) => `history/${month}.json`;

class HistoryStore {
  constructor() {
    this.pending = [];        // récaps pas encore écrits
    this.cache = new Map();   // mois → { records, at }
    this.flushTimer = null;
    this.flushing = null;
  }

  add(record) {
    this.pending.push(record);
    const c = this.cache.get(monthOf(record.endedAt));
    if (c) c.records.unshift(record);
    clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => this.flush().catch(() => {}), FLUSH_DELAY_MS);
    logger.info({ game: record.game, room: record.room, players: record.players.length }, 'history: match recorded');
  }

  async _readMonth(month) {
    if (!githubEnabled()) {
      try { return JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf8')).filter((r) => monthOf(r.endedAt) === month); } catch { return []; }
    }
    const text = await readText(fileOf(month), DATA_BRANCH());
    try { return text ? JSON.parse(text) : []; } catch { return []; }
  }

  /** Écrit les récaps en attente (un commit par mois concerné). */
  async flush() {
    if (this.flushing) return this.flushing;
    if (!this.pending.length) return null;
    const batch = this.pending.splice(0);
    this.flushing = (async () => {
      try {
        if (!githubEnabled()) {
          let all = [];
          try { all = JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf8')); } catch {}
          fs.mkdirSync(path.dirname(LOCAL_FILE), { recursive: true });
          fs.writeFileSync(LOCAL_FILE, JSON.stringify([...batch.slice().reverse(), ...all], null, 1));
          return;
        }
        const byMonth = new Map();
        for (const r of batch) { const m = monthOf(r.endedAt); if (!byMonth.has(m)) byMonth.set(m, []); byMonth.get(m).push(r); }
        const files = [];
        for (const [month, recs] of byMonth) {
          const existing = await this._readMonth(month);
          const ids = new Set(existing.map((r) => r.id));
          const merged = [...recs.filter((r) => !ids.has(r.id)).reverse(), ...existing];
          files.push({ path: fileOf(month), content: `${JSON.stringify(merged, null, 1)}\n` });
          this.cache.set(month, { records: merged, at: Date.now() });
        }
        await commitFiles(files, `Historique : ${batch.length} partie(s)`, { branch: DATA_BRANCH(), createIfMissing: true });
      } catch (e) {
        logger.error({ err: e?.message }, 'history: flush failed, will retry');
        this.pending.unshift(...batch);
        clearTimeout(this.flushTimer);
        this.flushTimer = setTimeout(() => this.flush().catch(() => {}), 60_000);
      } finally {
        this.flushing = null;
      }
      return null;
    })();
    return this.flushing;
  }

  /** Récaps d'un mois (les plus récents d'abord), y compris ceux pas encore écrits. */
  async list(month) {
    let c = this.cache.get(month);
    if (!c || Date.now() - c.at > 60_000) {
      c = { records: await this._readMonth(month), at: Date.now() };
      this.cache.set(month, c);
    }
    const ids = new Set(c.records.map((r) => r.id));
    const extra = this.pending.filter((r) => monthOf(r.endedAt) === month && !ids.has(r.id)).reverse();
    return [...extra, ...c.records];
  }

  /** Mois qui ont un historique (du plus récent au plus ancien). */
  async months() {
    const now = monthOf(Date.now());
    const set = new Set([now, ...this.pending.map((r) => monthOf(r.endedAt))]);
    if (githubEnabled()) {
      try {
        const { listDir } = await import('../utils/github.js');
        for (const f of await listDir('history', DATA_BRANCH())) { const m = /^(\d{4}-\d{2})\.json$/.exec(f); if (m) set.add(m[1]); }
      } catch {}
    } else {
      try { for (const r of JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf8'))) set.add(monthOf(r.endedAt)); } catch {}
    }
    return [...set].sort().reverse();
  }
}

export const historyStore = new HistoryStore();

/** Appelé par les jeux quand une phase change : enregistre la partie si elle vient de se terminer. */
export function onGamePhase(game, phase) {
  if (!game?.room || FINAL_PHASES[game.id] !== phase) return;
  if (game._historyRecordedAt && Date.now() - game._historyRecordedAt < 2000) return;
  game._historyRecordedAt = Date.now();
  const startedAt = game._matchStartedAt || null;
  game._matchStartedAt = null;
  try {
    const record = buildRecord(game.room, game, startedAt);
    historyStore.add(record);
    game.room.onMatchEnd?.(game, record);
  } catch (e) {
    logger.error({ err: e?.stack || String(e), game: game.id }, 'history: record failed');
  }
}

// Avant l'arrêt du serveur (mise en veille Render), on écrit ce qui reste
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.once(sig, () => {
    Promise.all([historyStore.flush(), ...(globalThis.__beforeExit || []).map((f) => f())].map((p) => Promise.resolve(p).catch(() => {}))).finally(() => setTimeout(() => process.exit(0), 200));
    setTimeout(() => process.exit(0), 8000).unref();
  });
}
