import { QuizGame } from './QuizGame.js';
import { categoryLabel } from './questions.js';
import { membersOf } from '../../core/teams.js';

/**
 * Quiz avec buzzers : le maître du jeu lit la question, la première équipe qui buzze répond à voix haute, il juge.
 *   COUNTDOWN → BUZZ (question lue, buzzers ouverts) → ANSWER (une équipe a buzzé) → BUZZ (faux : aux autres)
 *                                                                                  → REVEAL (juste, ou plus personne) → … → PODIUM
 *
 * Un camp = une équipe, ou un joueur seul sans équipes. Tous les téléphones d'une équipe sont son buzzer.
 * Sans maître du jeu qui regarde, la question s'affiche partout et ce sont les adversaires qui jugent.
 */
const PH = { BUZZ: 'BUZZ', ANSWER: 'ANSWER', REVEAL: 'REVEAL', PODIUM: 'PODIUM' };
export const WORTH = { 1: 1, 2: 2, 3: 3, 4: 5 }; // points selon la difficulté
const MIN_LEFT_MS = 6000;    // après une mauvaise réponse, les autres ont au moins ce temps
const NO_MASTER_REVEAL = 7000;

export class BuzzerQuiz extends QuizGame {
  static minPlayers = 2;
  static wantsMaster = true; // l'hôte passe maître du jeu à la préparation (il peut quand même jouer)
  static live = ['timePerQuestionSec', 'buzzSec', 'showQ', 'worth', 'buzzMalus'];
  static masterActions = ['read', 'judge', 'choices', 'award', 'giveUp'];

  _reset() {
    super._reset();
    this.buzz = null;          // { by, side, at }
    this.buzzNo = 0;           // évite de juger deux fois le même buzz
    this.out = new Set();      // camps qui se sont trompés sur cette question
    this.tried = [];           // [{ by, ok, points }]
    this.choices = false;      // les quatre propositions ont été données
    this.left = null;          // temps qui reste quand le chrono est arrêté
  }

  /** Le maître du jeu qui pose les questions (il regarde, et il a accepté de voir les réponses). */
  get master() { return this.gm && this.room.masterSees !== false ? this.gm : null; }
  side(id) { return this.lineup ? this.teamOf(id) : id; }
  sides() { return this.lineup ? [...new Set(this.playerIds.map((id) => this.teamOf(id)).filter((t) => t !== null))] : this.playerIds; }
  /** Avec les propositions, la question devient facile : 1 point. */
  worth() { const q = this.questions[this.currentIdx]; return this.choices || this.options.worth === 'un' ? 1 : WORTH[q?.difficulty] || 1; }
  canJudge(id) {
    if (this.phase !== PH.ANSWER) return false;
    if (this.master) return id === this.master;
    return this.playerIds.includes(id) && this.side(id) !== this.buzz.side;
  }

  _ask(idx) {
    this.clearAllTimers();
    this.currentIdx = idx;
    this.buzz = null; this.out.clear(); this.tried = []; this.choices = false; this.lastReveal = null;
    this.left = this.options.timePerQuestionSec * 1000;
    this.phaseEndsAt = null;
    this.setPhase(PH.BUZZ);
    if (!this.master) this._run(); // la question est à l'écran : le chrono part tout de suite
  }

  _run() {
    this.clearAllTimers();
    this.phaseEndsAt = Date.now() + this.left;
    this.setTimer(this.left, () => this._close(null));
    this.room.emitGameState();
  }

  _buzz(id) {
    if (this.phase !== PH.BUZZ || !this.playerIds.includes(id)) return;
    this._addPlayer(id);
    const side = this.side(id);
    if (side === null || this.out.has(side)) return;
    if (this.phaseEndsAt) this.left = Math.max(0, this.phaseEndsAt - Date.now());
    this.running = !!this.phaseEndsAt;
    this.clearAllTimers();
    this.buzzNo += 1;
    this.buzz = { by: id, side, at: Date.now() };
    this.phaseEndsAt = Date.now() + this.options.buzzSec * 1000; // indicatif : c'est le juge qui tranche
    this.room.broadcast('game:event', { type: 'buzz', payload: { by: id } });
    this.setPhase(PH.ANSWER);
  }

  _judge(ok) {
    const { by, side } = this.buzz;
    this.answers.clear();
    this.room.broadcast('game:event', { type: 'verdict', payload: { by, ok } });
    if (ok) return this._close(by);
    const lost = Math.min(this.options.buzzMalus, this.scores.get(by) || 0);
    if (lost) this.scores.set(by, (this.scores.get(by) || 0) - lost);
    this.tried.push({ by, ok: false, points: -lost });
    this.out.add(side);
    this._resume();
  }

  /** Les autres camps ont encore leur chance ; sinon on donne la réponse. */
  _resume() {
    this.buzz = null;
    if (this.sides().every((s) => this.out.has(s))) return this._close(null);
    this.phaseEndsAt = null;
    this.setPhase(PH.BUZZ);
    if (this.running || !this.master) { this.left = Math.max(MIN_LEFT_MS, this.left); this._run(); }
  }

  /** Fin de la question. by : celui qui a trouvé, ou null. */
  _close(by) {
    this.clearAllTimers();
    const q = this.questions[this.currentIdx];
    const points = by ? this.worth() : 0;
    if (by) {
      this.scores.set(by, (this.scores.get(by) || 0) + points);
      this.correctCounts.set(by, (this.correctCounts.get(by) || 0) + 1);
      this.tried.push({ by, ok: true, points });
    }
    this.buzz = null;
    this.lastReveal = { index: this.currentIdx, correct: q.correct, correctAnswer: q.answers[q.correct], by, points, tried: this.tried, counts: [], typed: [], perPlayer: this._perPlayer() };
    this.history.push({ question: q.question, answers: q.answers, correct: q.correct, correctAnswer: q.answers[q.correct], category: q.category, difficulty: q.difficulty, image: q.image, perPlayer: this.lastReveal.perPlayer });
    this.revealMs = this.master ? 0 : (this.options.revealSec || NO_MASTER_REVEAL / 1000) * 1000;
    this.phaseEndsAt = this.revealMs ? Date.now() + this.revealMs : null;
    this.setPhase(PH.REVEAL);
    if (this.revealMs) this.setTimer(this.revealMs, () => this._next());
  }

  _perPlayer() {
    const out = {};
    for (const x of this.tried) out[x.by] = { answered: true, correct: x.ok, points: x.points };
    return out;
  }

  /** Erreur d'arbitrage : le maître du jeu donne les points à un autre camp, ou à personne. */
  _award(side) {
    const r = this.lastReveal; const worth = r.points || this.worth();
    const to = side === null ? null : this.lineup ? this.playerIds.find((id) => this.teamOf(id) === side) : this.playerIds.find((id) => id === side);
    if (side !== null && !to) return;
    if (r.by) {
      this.scores.set(r.by, Math.max(0, (this.scores.get(r.by) || 0) - r.points));
      this.correctCounts.set(r.by, Math.max(0, (this.correctCounts.get(r.by) || 0) - 1));
    }
    this.tried = this.tried.filter((x) => !x.ok && x.by !== to);
    for (const x of r.tried) if (!x.ok && x.by === to && x.points) this.scores.set(to, (this.scores.get(to) || 0) - x.points); // sa pénalité est rendue
    if (to) {
      this.scores.set(to, (this.scores.get(to) || 0) + worth);
      this.correctCounts.set(to, (this.correctCounts.get(to) || 0) + 1);
      this.tried.push({ by: to, ok: true, points: worth });
    }
    Object.assign(r, { by: to, points: to ? worth : 0, tried: this.tried, perPlayer: this._perPlayer() });
    this.history[this.history.length - 1].perPlayer = r.perPlayer;
    this.room.emitGameState();
  }

  /** Un buzzer par équipe : les points s'additionnent tels quels, quelle que soit la taille de l'équipe. */
  teamBoard() {
    if (!this.lineup) return null;
    return Array.from({ length: this.lineup.n }, (_, t) => { const ids = membersOf(this.lineup.of, t); return { t, ids, score: ids.reduce((s, id) => s + (this.scores.get(id) || 0), 0) }; }).filter((x) => x.ids.length);
  }

  // ───────── Hooks room ─────────
  onPresence() {}

  /** Le maître du jeu a changé ou joue : sans personne pour lire, la question s'affiche et le chrono part. */
  onHostChanged() { if (this.phase === PH.BUZZ && !this.master && !this.phaseEndsAt) this._run(); }

  onPlayerJoinedMidGame(id) {
    super.onPlayerJoinedMidGame(id);
    this.onHostChanged();
  }

  onPlayerLeft(id) {
    if (this.phase === PH.ANSWER && this.buzz.by === id) this._resume(); // celui qui répondait est parti : sans pénalité
    else if (this.phase === PH.BUZZ) {
      if (this.sides().length && this.sides().every((s) => this.out.has(s))) return this._close(null);
      if (!this.master && !this.phaseEndsAt) this._run(); // le maître du jeu est parti : la question s'affiche et le chrono part
    }
    this.room.emitGameState();
    return undefined;
  }

  // ───────── Actions ─────────
  handleAction(id, type, payload) {
    const lead = this.room.canLead(id);
    switch (type) {
      case 'buzz': return this._buzz(id);
      case 'judge': if (this.canJudge(id) && payload?.no === this.buzzNo) this._judge(payload.ok === true); return undefined;
      case 'read': if (lead && this.phase === PH.BUZZ && !this.phaseEndsAt) this._run(); return undefined;
      case 'choices': if (lead && this.phase === PH.BUZZ && !this.choices) { this.choices = true; this.room.emitGameState(); } return undefined;
      case 'giveUp': if (lead && this.phase === PH.BUZZ) this._close(null); return undefined;
      case 'award': {
        if (this.phase !== PH.REVEAL || id !== (this.master || this.room.hostId)) return undefined;
        const s = payload?.side ?? null;
        if (s === null || this.sides().includes(s)) this._award(s);
        return undefined;
      }
      case 'next':
        if (lead && this.phase === PH.REVEAL) return this._next();
        if (lead && this.phase === PH.BUZZ) return this._close(null);
        return undefined;
      case 'answer': case 'joker': return undefined;
      default: return super.handleAction(id, type, payload);
    }
  }

  // ───────── États ─────────
  getPublicState() {
    const base = super.getPublicState();
    const q = this.questions[this.currentIdx];
    if (q && [PH.BUZZ, PH.ANSWER, PH.REVEAL].includes(this.phase)) {
      const open = this.phase === PH.REVEAL; const shown = open || !this.master || this.options.showQ === 'tous';
      Object.assign(base, {
        question: shown ? q.question : null, image: shown ? q.image || null : null,
        answers: open || this.choices ? q.answers : null,
        category: q.category, categoryLabel: categoryLabel(q.category), difficulty: q.difficulty,
        worth: open ? this.lastReveal.points || this.worth() : this.worth(), choices: this.choices,
        buzz: this.buzz ? { by: this.buzz.by, side: this.buzz.side, no: this.buzzNo } : null,
        out: [...this.out], masterId: this.master, reading: this.phase === PH.BUZZ && !this.phaseEndsAt,
        questionMs: this.options.timePerQuestionSec * 1000, buzzMs: this.options.buzzSec * 1000,
      });
    }
    return { ...base, buzzer: true };
  }

  /** Ce que lit le maître du jeu. */
  getMasterState() {
    const q = this.questions[this.currentIdx];
    if (!q || ![PH.BUZZ, PH.ANSWER].includes(this.phase)) return {};
    return { ask: { question: q.question, answers: q.answers, correct: q.correct, answer: q.answers[q.correct], image: q.image || null }, judge: this.phase === PH.ANSWER };
  }

  getPrivateStateFor(id) {
    const q = this.questions[this.currentIdx];
    const judge = this.canJudge(id);
    return { canBuzz: this.phase === PH.BUZZ && !this.out.has(this.side(id)), locked: this.phase === PH.BUZZ && this.out.has(this.side(id)), judge, answer: judge ? q.answers[q.correct] : null, side: this.side(id) };
  }
}

/** Un seul jeu dans la liste, deux moteurs : le réglage « Buzzer » choisit celui-ci. */
QuizGame.variant = (o) => (o?.buzzer ? BuzzerQuiz : QuizGame);
