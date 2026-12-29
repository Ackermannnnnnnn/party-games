/**
 * Questions du Quiz et paires de l'Imposteur, modifiables depuis la page admin.
 *
 * La banque de base est dans le code (questions.js / themes.js). On n'enregistre que les
 * MODIFICATIONS faites dans l'admin : { upserts: { id: élément }, deleted: [id] }.
 * Une mise à jour de la banque de base ne les écrase donc jamais.
 *
 * Stockage : dépôt GitHub, branche « data », content/<fichier> (le disque de Render est
 * effacé à chaque redémarrage). Sans GITHUB_TOKEN (développement) : server/data/<fichier>.
 *
 * IMPORTANT : ce module n'importe PAS questions.js / themes.js (cycle ESM). C'est eux qui
 * appellent quizStore.init() / imposterStore.init() au démarrage avec leurs données.
 */
import { readJSON, writeJSON } from './storage.js';
import { githubEnabled, readText, commitFiles, fail } from '../utils/github.js';
import { logger } from '../utils/logger.js';

const BRANCH = () => process.env.CONTENT_BRANCH || process.env.HISTORY_BRANCH || 'data';
const RETRY_MS = 60_000;

export class ContentStore {
  constructor(file, groupKey, allKey) {
    this.file = file; this.groupKey = groupKey; this.allKey = allKey;
    this.defaults = null;          // Map id → élément de base
    this.edits = { upserts: {}, deleted: [] };
    this.items = [];
    this.ready = false;            // modifications enregistrées relues ?
    this.loading = null; this.saving = null; this.dirty = false; this.timer = null;
  }

  init(defaults) {
    if (this.defaults) return;
    this.defaults = new Map(defaults.map((d) => [d.id, { ...d }]));
    this._rebuild();
  }

  _rebuild() {
    const { upserts, deleted } = this.edits;
    const gone = new Set(deleted);
    const base = [...(this.defaults || new Map()).values()].filter((d) => !gone.has(d.id)).map((d) => upserts[d.id] || d);
    const added = Object.values(upserts).filter((u) => !this.defaults?.has(u.id) && !gone.has(u.id));
    this.items = [...base, ...added];
  }

  /** Relit les modifications enregistrées (au démarrage, puis au besoin avant une écriture). */
  async load() {
    if (this.ready) return;
    this.loading ||= (async () => {
      const raw = githubEnabled() ? JSON.parse((await readText(`content/${this.file}`, BRANCH())) || 'null') : readJSON(this.file, null);
      if (raw && typeof raw.upserts === 'object' && Array.isArray(raw.deleted)) this.edits = { upserts: raw.upserts || {}, deleted: raw.deleted };
      this.ready = true;
      this._rebuild();
    })().finally(() => { this.loading = null; });
    await this.loading;
  }

  getAll() { return [...this.items]; }
  getBy(group) { return group === this.allKey ? this.getAll() : this.items.filter((x) => x[this.groupKey] === group); }

  async _write(fn) {
    // sans relecture réussie, on risquerait d'écraser les ajouts précédents
    try { await this.load(); } catch (e) { throw fail(`Impossible de relire les données enregistrées (${e.message}). Réessaie dans un instant.`, 503); }
    const out = fn();
    if (out == null || out === false) return out;
    this._rebuild();
    this.dirty = true;
    await this.flush();
    return out;
  }

  add(item) {
    return this._write(() => {
      const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      this.edits.upserts[id] = { ...item, id };
      return this.edits.upserts[id];
    });
  }

  update(id, item) {
    return this._write(() => {
      const cur = this.items.find((x) => x.id === id);
      if (!cur) return null;
      this.edits.upserts[id] = { ...cur, ...item, id };
      return this.edits.upserts[id];
    });
  }

  delete(id) {
    return this._write(() => {
      if (!this.items.some((x) => x.id === id)) return false;
      delete this.edits.upserts[id];
      if (this.defaults?.has(id)) this.edits.deleted.push(id);
      return true;
    });
  }

  /** Enregistre ; plusieurs modifications rapprochées partent dans le même commit. */
  async flush() {
    if (this.saving) { await this.saving.catch(() => {}); return this.flush(); }
    if (!this.dirty) return;
    clearTimeout(this.timer);
    this.dirty = false;
    this.saving = (async () => {
      if (!githubEnabled()) return writeJSON(this.file, this.edits);
      return commitFiles([{ path: `content/${this.file}`, content: `${JSON.stringify(this.edits, null, 1)}\n` }], `Contenu : ${this.file} (depuis l'admin)`, { branch: BRANCH(), createIfMissing: true });
    })();
    try {
      await this.saving;
    } catch (e) {
      this.dirty = true;
      logger.error({ err: e?.message, file: this.file }, 'content: save failed, will retry');
      this.timer = setTimeout(() => this.flush().catch(() => {}), RETRY_MS);
      this.timer.unref?.();
      throw fail(`Modification active, mais pas encore enregistrée sur GitHub : ${e.message} Nouvel essai automatique dans une minute.`);
    } finally {
      this.saving = null;
    }
  }
}

export const quizStore = new ContentStore('quiz-questions.json', 'category', 'all');
export const imposterStore = new ContentStore('imposter-pairs.json', 'themeId', 'random');
quizStore.getByCategory = (c) => quizStore.getBy(c);
imposterStore.getByTheme = (t) => imposterStore.getBy(t);

/** Au démarrage du serveur : relit les modifications (nouvel essai en tâche de fond si GitHub ne répond pas). */
export async function loadContent() {
  for (const s of [quizStore, imposterStore]) {
    const attempt = async () => {
      try { await s.load(); } catch (e) {
        logger.warn({ err: e?.message, file: s.file }, 'content: load failed, will retry');
        setTimeout(attempt, RETRY_MS).unref?.();
      }
    };
    await attempt();
  }
}

globalThis.__beforeExit = [...(globalThis.__beforeExit || []), () => Promise.all([quizStore.flush(), imposterStore.flush()])];
