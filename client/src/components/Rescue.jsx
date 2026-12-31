import { Component } from 'react';

const AUTO = 3; // au-delà, on attend que le joueur appuie

/**
 * Filet de sécurité autour d'un jeu : si l'affichage plante, on ne laisse jamais un écran vide.
 * On relance tout seul (la partie continue côté serveur), puis on propose un bouton.
 */
export default class Rescue extends Component {
  state = { error: null, run: 0 };

  static getDerivedStateFromError(error) { return { error }; }

  componentDidCatch(error) {
    console.error('Écran relancé :', error);
    this.tries = (this.tries || 0) + 1;
    if (this.tries <= AUTO) this.timer = setTimeout(this.restart, 600 * this.tries);
  }

  componentDidUpdate(prev) { if (prev.id !== this.props.id) { this.tries = 0; if (this.state.error) this.restart(); } } // autre jeu, autre phase

  componentWillUnmount() { clearTimeout(this.timer); }

  restart = () => { clearTimeout(this.timer); this.setState((s) => ({ error: null, run: s.run + 1 })); };

  render() {
    if (!this.state.error) return <div key={this.state.run} className="contents">{this.props.children}</div>;
    return (
      <div className="card text-center space-y-3 py-8" role="alert">
        <p className="font-display text-2xl text-slate-50">L'écran a eu un souci</p>
        <p className="text-slate-300">La partie continue. On relance l'affichage.</p>
        <button type="button" className="btn btn-token" onClick={this.restart}>Relancer</button>
      </div>
    );
  }
}
