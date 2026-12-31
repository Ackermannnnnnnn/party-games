/** Qui peut faire avancer la partie (même règle que Room.canLead sur le serveur) : l'hôte, ou tout le monde quand on est réunis. */
/** Quand le maître du jeu anime sans jouer, lui seul passe, relance ou arrête. */
const masterHere = (room) => !!room.watchers?.includes(room.hostId) && room.players?.find((p) => p.id === room.hostId)?.connected !== false;

export const canLead = (room, playerId) => !!room && !!playerId && playerId !== '__tv__' && (playerId === room.hostId || (!!room.together && !masterHere(room)));
