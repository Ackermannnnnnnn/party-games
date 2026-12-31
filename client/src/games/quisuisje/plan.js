/** Mêmes règles que le serveur (QuiSuisJeGame) : un test vérifie qu'elles restent identiques. */
export const formatFor = (format) => (format === 'tournant' ? 'tournant' : 'fixe');
/** size : joueurs de la plus grande équipe (1 : chacun pour soi). */
export const roundsFor = (format, n, size, laps) => (formatFor(format) === 'fixe' ? Math.max(1, size) * laps : (n % 2 ? n : n - 1) * laps);
