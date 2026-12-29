/**
 * Profils de joueurs, communs à tous les jeux : XP, niveau, statistiques, succès, tenue choisie.
 *
 * Pas de compte : chaque navigateur a une clé secrète aléatoire (localStorage) envoyée au
 * serveur après avoir rejoint une room (« profile:hello »). Le profil suit cette clé.
 * Le dépôt étant public, seule l'empreinte de la clé (SHA-256) est enregistrée.
 *
 * Stockage : dépôt GitHub, branche « data », fichier profiles/profiles.json (écriture groupée,
 * aucun redéploiement) ; sans GITHUB_TOKEN : server/data/profiles.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { githubEnabled, readText, commitFiles } from '../utils/github.js';
import { logger } from '../utils/logger.js';

const BRANCH = () => process.env.PROFILES_BRANCH || process.env.HISTORY_BRANCH || 'data';
const FILE = 'profiles/profiles.json';
const LOCAL = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../data/profiles.json');
const FLUSH_MS = 45_000;
export const KEY_RE = /^[a-z0-9-]{16,64}$/;

/** XP totale nécessaire pour atteindre le niveau L. */
export const xpForLevel = (L) => 60 * L * (L - 1);
export function levelOf(xp) { let L = 1; while (xpForLevel(L + 1) <= xp) L += 1; return L; }

/** Tenues (chasseur) et titres débloqués par niveau. */
export const SKIN_LEVELS = { survivorMaleB: 1, survivorFemaleA: 1, skaterMaleA: 3, skaterFemaleA: 5, criminalMaleA: 8, cyborgFemaleA: 12, zombieA: 16, zombieC: 20 };
export const TITLES = [[1, 'Débutant'], [3, 'Habitué'], [5, 'Compétiteur'], [8, 'Stratège'], [12, 'As du salon'], [16, 'Maître du jeu'], [20, 'Légende'], [30, 'Mythe']];
export const titleOf = (level) => TITLES.filter(([l]) => level >= l).pop()[1];

const played = (p) => Object.values(p.byGame || {}).filter((g) => g.games > 0).length;
const won = (p, id) => p.byGame?.[id]?.wins || 0;

/** Succès : id → { name, desc, test(profil, stats de la partie) }. */
export const ACHIEVEMENTS = {
  firstBlood: { name: 'Premier sang', desc: 'Trouver un caché', icon: '🎯', test: (p) => p.kills >= 1 },
  hunter25: { name: 'Fin limier', desc: 'Trouver 25 cachés', icon: '🐕', test: (p) => p.kills >= 25 },
  hunter100: { name: 'Prédateur', desc: 'Trouver 100 cachés', icon: '🦅', test: (p) => p.kills >= 100 },
  survivor: { name: 'Invisible', desc: 'Survivre à une manche', icon: '🫥', test: (p) => p.survived >= 1 },
  survivor20: { name: 'Fantôme', desc: 'Survivre à 20 manches', icon: '👻', test: (p) => p.survived >= 20 },
  taunter: { name: 'Provocateur', desc: '50 moqueries', icon: '🎺', test: (p) => p.taunts >= 50 },
  grenade: { name: 'Artificier', desc: 'Trouver un caché à la grenade', icon: '💣', test: (p) => p.grenadeKills >= 1 },
  knife: { name: 'Silencieux', desc: 'Trouver un caché au couteau', icon: '🔪', test: (p) => p.knifeKills >= 1 },
  ace: { name: 'Carton plein', desc: '3 cachés trouvés dans une même manche', icon: '🔥', test: (p, g) => (g?.bestRoundKills || 0) >= 3 },
  lastAlive: { name: 'Dernier debout', desc: 'Être le dernier caché en vie à la fin d\'une manche', icon: '🏆', test: (p, g) => !!g?.lastAlive },
  winner: { name: 'Champion', desc: 'Finir premier d\'une partie', icon: '🥇', test: (p) => p.wins >= 1 },
  veteran: { name: 'Vétéran', desc: 'Jouer 10 parties', icon: '🎖️', test: (p) => p.games >= 10 },
  legend: { name: 'Pilier du salon', desc: 'Jouer 50 parties', icon: '🏛️', test: (p) => p.games >= 50 },
  explorer: { name: 'Touche-à-tout', desc: 'Jouer à 6 jeux différents', icon: '🧭', test: (p) => played(p) >= 6 },
  collector: { name: 'Collection complète', desc: 'Jouer à 12 jeux différents', icon: '🃏', test: (p) => played(p) >= 12 },
  wins10: { name: 'Habitué du podium', desc: 'Gagner 10 parties', icon: '🏅', test: (p) => p.wins >= 10 },
  wins50: { name: 'Imbattable', desc: 'Gagner 50 parties', icon: '👑', test: (p) => p.wins >= 50 },
  brain: { name: 'Grosse tête', desc: 'Gagner 5 quiz', icon: '🧠', test: (p) => won(p, 'quiz') >= 5 },
  ear: { name: 'Oreille absolue', desc: 'Gagner 5 blind tests', icon: '🎧', test: (p) => won(p, 'blindtest') >= 5 },
  pack: { name: 'Esprit de meute', desc: 'Gagner 5 parties de Loup-Garou', icon: '🐺', test: (p) => won(p, 'werewolf') >= 5 },
  liar: { name: 'Bluffeur', desc: "Gagner 5 parties à l'Imposteur, au Liar's Bar, au Bluff ou aux Dés menteurs", icon: '🎭', test: (p) => won(p, 'imposter') + won(p, 'liarsbar') + won(p, 'bluff') + won(p, 'des') >= 5 },
  words: { name: 'Dictionnaire vivant', desc: 'Gagner 5 parties de BombParty ou de Petit Bac', icon: '📚', test: (p) => won(p, 'bombparty') + won(p, 'petitbac') >= 5 },
  artist: { name: 'Artiste', desc: 'Gagner 5 parties de Dessine, devine', icon: '🎨', test: (p) => won(p, 'dessin') >= 5 },
  partyKing: { name: 'Star de la soirée', desc: 'Finir premier d\'une soirée', icon: '🎉', test: (p) => (p.parties || 0) >= 1 },
  level10: { name: 'Niveau 10', desc: 'Atteindre le niveau 10', icon: '⭐', test: (p) => levelOf(p.xp) >= 10 },
};

const blank = () => ({ name: '', xp: 0, games: 0, wins: 0, rounds: 0, kills: 0, deaths: 0, survived: 0, taunts: 0, grenadeKills: 0, knifeKills: 0, hunterRounds: 0, propRounds: 0, achievements: {}, byGame: {}, parties: 0, skin: 'survivorMaleB', createdAt: Date.now(), updatedAt: Date.now() });

/** Ce qui est écrit dans le dépôt : l'empreinte de la clé, jamais la clé. */
const HASHED = /^h_[0-9a-f]{64}$/;
export const hashKey = (key) => (HASHED.test(key) ? key : `h_${crypto.createHash('sha256').update(key).digest('hex')}`);

class ProfileStore {
  constructor() { this.map = null; this.loading = null; this.dirty = false; this.timer = null; }

  async load() {
    if (this.map) return;
    if (!this.loading) {
      this.loading = (async () => {
        let text = null;
        let failed = false;
        try {
          if (githubEnabled()) text = await readText(FILE, BRANCH());
          else if (fs.existsSync(LOCAL)) text = fs.readFileSync(LOCAL, 'utf8');
        } catch (e) { logger.warn({ err: e?.message }, 'profiles: load failed'); failed = true; }
        if (failed) throw new Error('profils indisponibles'); // surtout ne pas repartir de zéro : on réessaiera
        let obj = {};
        try { obj = JSON.parse(text || '{}') || {}; } catch { /* abîmé */ }
        // anciens profils enregistrés avec la clé en clair : convertis
        this.map = new Map(Object.entries(obj).map(([k, v]) => { const h = hashKey(k); if (h !== k) this.dirty = true; return [h, { ...v, key: undefined }]; }));
      })().finally(() => { this.loading = null; });
    }
    await this.loading;
  }

  /** Profil (créé si besoin). */
  async get(rawKey) {
    await this.load();
    const key = hashKey(rawKey);
    return { ...blank(), ...this.map.get(key) }; // pas enregistré tant qu'aucune partie n'est jouée
  }

  /** Version publique (sans la clé). */
  publicView(p) {
    const level = levelOf(p.xp);
    return {
      name: p.name, xp: p.xp, level, title: titleOf(level), levelXp: xpForLevel(level), nextXp: xpForLevel(level + 1),
      games: p.games, wins: p.wins, rounds: p.rounds, kills: p.kills, deaths: p.deaths, survived: p.survived, taunts: p.taunts,
      grenadeKills: p.grenadeKills, knifeKills: p.knifeKills, hunterRounds: p.hunterRounds, propRounds: p.propRounds,
      byGame: p.byGame || {}, parties: p.parties || 0, skin: p.skin, achievements: p.achievements,
    };
  }

  async update(rawKey, fn) {
    const key = hashKey(rawKey);
    const p = await this.get(key);
    fn(p);
    p.updatedAt = Date.now();
    this.map.set(key, p);
    this.dirty = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush().catch(() => {}), FLUSH_MS);
    return p;
  }

  async flush() {
    if (!this.dirty || !this.map) return;
    this.dirty = false;
    const json = JSON.stringify(Object.fromEntries(this.map));
    try {
      if (githubEnabled()) await commitFiles([{ path: FILE, content: json }], `Profils (${this.map.size})`, { branch: BRANCH(), createIfMissing: true });
      else { fs.mkdirSync(path.dirname(LOCAL), { recursive: true }); fs.writeFileSync(LOCAL, json); }
    } catch (e) {
      logger.error({ err: e?.message }, 'profiles: flush failed, will retry');
      this.dirty = true;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.flush().catch(() => {}), FLUSH_MS * 2);
    }
  }
}

export const profileStore = new ProfileStore();

/** Applique une progression à un profil et renvoie ce qu'on montre au joueur. */
async function progress(key, name, gained, change, stats) {
  let before = 0; const newAchievements = [];
  const p = await profileStore.update(key, (pr) => {
    before = levelOf(pr.xp);
    pr.name = name || pr.name;
    pr.xp += gained;
    change(pr);
    for (const [id, a] of Object.entries(ACHIEVEMENTS)) {
      if (!pr.achievements[id] && a.test(pr, stats)) { pr.achievements = { ...pr.achievements, [id]: Date.now() }; newAchievements.push({ id, name: a.name, icon: a.icon }); }
    }
  });
  const level = levelOf(p.xp);
  return { gained, xp: p.xp, level, leveledUp: level > before, newAchievements, title: titleOf(level), levelXp: xpForLevel(level), nextXp: xpForLevel(level + 1) };
}

const countGame = (pr, gameId, win) => {
  pr.games += 1; if (win) pr.wins += 1;
  const g = pr.byGame?.[gameId] || { games: 0, wins: 0 };
  pr.byGame = { ...pr.byGame, [gameId]: { games: g.games + 1, wins: g.wins + (win ? 1 : 0) } };
};

/**
 * Fin de partie Prop Hunt : XP et statistiques pour chaque joueur qui a un profil.
 * entries : [{ key, name, score, rank, stats: { kills, deaths, survived, taunts, grenadeKills, knifeKills, hunterRounds, propRounds, rounds, bestRoundKills, lastAlive } }]
 * Renvoie { [key]: { gained, xp, level, leveledUp, newAchievements: [{ id, name, icon }] } }.
 */
export async function awardGame(entries) {
  const out = {};
  for (const e of entries) {
    if (!e.key || !KEY_RE.test(e.key)) continue;
    const s = e.stats || {};
    const gained = 25 + Math.max(0, e.score) * 8 + (e.rank === 1 ? 40 : e.rank === 2 ? 20 : e.rank === 3 ? 10 : 0);
    out[e.key] = await progress(e.key, e.name, gained, (pr) => {
      countGame(pr, 'prophunt', e.rank === 1);
      for (const k of ['kills', 'deaths', 'survived', 'taunts', 'grenadeKills', 'knifeKills', 'hunterRounds', 'propRounds', 'rounds']) pr[k] = (pr[k] || 0) + (s[k] || 0);
    }, s);
  }
  return out;
}

/** XP d'une partie (hors Prop Hunt) : participation + durée + place. */
export function matchXp({ kind, players, durationSec }, { rank, win }) {
  if (players < 2) return 10;
  const time = Math.min(30, Math.floor((durationSec || 0) / 60) * 2);
  if (kind === 'coop') return 30 + time;
  if (kind === 'camp') return 20 + time + (win ? 35 : 0);
  return 20 + time + (rank === 1 ? 40 : rank === 2 ? 20 : rank === 3 ? 10 : 0);
}

const MIN_MATCH_SEC = 15; // une partie arrêtée tout de suite ne rapporte rien
const PARTY_WIN_XP = 100;

/** Fin de partie de n'importe quel autre jeu, ou victoire d'une soirée (partyWin). */
export async function awardMatch({ gameId, kind, players, durationSec, entries, partyWin }) {
  const out = {};
  if (!partyWin && (durationSec ?? 0) < MIN_MATCH_SEC) return out;
  for (const e of entries) {
    if (!e.key || !KEY_RE.test(e.key)) continue;
    if (partyWin) out[e.key] = await progress(e.key, e.name, PARTY_WIN_XP, (pr) => { pr.parties = (pr.parties || 0) + 1; });
    else out[e.key] = await progress(e.key, e.name, matchXp({ kind, players, durationSec }, e), (pr) => countGame(pr, gameId, e.win && players >= 2));
  }
  return out;
}

// écrit les profils avant l'arrêt du serveur (voir history.js qui attend ces fonctions)
globalThis.__beforeExit = [...(globalThis.__beforeExit || []), () => profileStore.flush()];
