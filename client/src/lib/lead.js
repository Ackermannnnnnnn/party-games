/** Qui peut faire avancer la partie (même règle que Room.canLead sur le serveur) : l'hôte, ou tout le monde quand on est réunis. */
export const canLead = (room, playerId) => !!room && !!playerId && playerId !== '__tv__' && (playerId === room.hostId || !!room.together);
