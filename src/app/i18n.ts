import { useSettings } from './settings';
/** Translations for menus, the player and main headings. The Studio's detailed controls are in English. */
const en = {
  home: 'Home', search: 'Search', library: 'Your Library', playlists: 'Playlists', liked: 'Liked Songs', recent: 'Recently Played', offline: 'Downloads', preferences: 'Settings', studio: 'Appearance Studio', more: 'More',
  play: 'Play', pause: 'Pause', next: 'Next', previous: 'Previous', shuffle: 'Shuffle', repeat: 'Repeat', queue: 'Queue', lyrics: 'Lyrics', volume: 'Volume', mute: 'Mute', speed: 'Playback speed', output: 'Output device',
  songs: 'Songs', albums: 'Albums', artists: 'Artists', add: 'Add music', newPlaylist: 'New playlist', follow: 'Back to current line', like: 'Like', unlike: 'Remove from liked', nothing: 'Nothing playing', upNext: 'Up next',
  now: 'On now', recentS: 'Recently played', artistsS: 'Favourite artists', mixes: 'Recommended playlists', added: 'Recently added', albumsS: 'Featured albums', arrange: 'Arrange', done: 'Done', widgets: 'Widgets', back: 'Back', openPlayer: 'Open player', close: 'Close',
  searchHint: 'Songs, albums, artists, playlists', all: 'All', clear: 'Clear',
};
type Key = keyof typeof en;
const es: Record<Key, string> = {
  home: 'Inicio', search: 'Buscar', library: 'Tu biblioteca', playlists: 'Listas', liked: 'Canciones que te gustan', recent: 'Escuchado hace poco', offline: 'Descargas', preferences: 'Ajustes', studio: 'Estudio de apariencia', more: 'Más',
  play: 'Reproducir', pause: 'Pausar', next: 'Siguiente', previous: 'Anterior', shuffle: 'Aleatorio', repeat: 'Repetir', queue: 'Cola', lyrics: 'Letra', volume: 'Volumen', mute: 'Silenciar', speed: 'Velocidad', output: 'Dispositivo de salida',
  songs: 'Canciones', albums: 'Álbumes', artists: 'Artistas', add: 'Añadir música', newPlaylist: 'Nueva lista', follow: 'Volver a la línea actual', like: 'Me gusta', unlike: 'Quitar de favoritas', nothing: 'Nada en reproducción', upNext: 'A continuación',
  now: 'Sonando ahora', recentS: 'Escuchado hace poco', artistsS: 'Artistas favoritos', mixes: 'Listas recomendadas', added: 'Añadido hace poco', albumsS: 'Álbumes destacados', arrange: 'Organizar', done: 'Listo', widgets: 'Widgets', back: 'Atrás', openPlayer: 'Abrir reproductor', close: 'Cerrar',
  searchHint: 'Canciones, álbumes, artistas, listas', all: 'Todo', clear: 'Borrar',
};
const fr: Record<Key, string> = {
  home: 'Accueil', search: 'Rechercher', library: 'Bibliothèque', playlists: 'Playlists', liked: 'Titres aimés', recent: 'Écoutés récemment', offline: 'Téléchargements', preferences: 'Réglages', studio: 'Studio d’apparence', more: 'Plus',
  play: 'Lecture', pause: 'Pause', next: 'Suivant', previous: 'Précédent', shuffle: 'Aléatoire', repeat: 'Répéter', queue: 'File d’attente', lyrics: 'Paroles', volume: 'Volume', mute: 'Couper le son', speed: 'Vitesse de lecture', output: 'Sortie audio',
  songs: 'Titres', albums: 'Albums', artists: 'Artistes', add: 'Ajouter de la musique', newPlaylist: 'Nouvelle playlist', follow: 'Revenir à la ligne en cours', like: 'J’aime', unlike: 'Retirer des titres aimés', nothing: 'Aucune lecture', upNext: 'À suivre',
  now: 'En ce moment', recentS: 'Écoutés récemment', artistsS: 'Artistes préférés', mixes: 'Playlists recommandées', added: 'Ajouts récents', albumsS: 'Albums à la une', arrange: 'Organiser', done: 'Terminé', widgets: 'Widgets', back: 'Retour', openPlayer: 'Ouvrir le lecteur', close: 'Fermer',
  searchHint: 'Titres, albums, artistes, playlists', all: 'Tout', clear: 'Effacer',
};
const de: Record<Key, string> = {
  home: 'Start', search: 'Suchen', library: 'Bibliothek', playlists: 'Playlists', liked: 'Lieblingssongs', recent: 'Zuletzt gehört', offline: 'Downloads', preferences: 'Einstellungen', studio: 'Design-Studio', more: 'Mehr',
  play: 'Abspielen', pause: 'Pause', next: 'Weiter', previous: 'Zurück', shuffle: 'Zufall', repeat: 'Wiederholen', queue: 'Warteschlange', lyrics: 'Songtext', volume: 'Lautstärke', mute: 'Stumm', speed: 'Geschwindigkeit', output: 'Ausgabegerät',
  songs: 'Songs', albums: 'Alben', artists: 'Künstler', add: 'Musik hinzufügen', newPlaylist: 'Neue Playlist', follow: 'Zur aktuellen Zeile', like: 'Gefällt mir', unlike: 'Aus Lieblingssongs entfernen', nothing: 'Keine Wiedergabe', upNext: 'Als Nächstes',
  now: 'Läuft gerade', recentS: 'Zuletzt gehört', artistsS: 'Lieblingskünstler', mixes: 'Empfohlene Playlists', added: 'Neu hinzugefügt', albumsS: 'Ausgewählte Alben', arrange: 'Anordnen', done: 'Fertig', widgets: 'Widgets', back: 'Zurück', openPlayer: 'Player öffnen', close: 'Schließen',
  searchHint: 'Songs, Alben, Künstler, Playlists', all: 'Alle', clear: 'Löschen',
};
const table = { en, es, fr, de };
/** The app root re-renders when the language changes, so plain calls stay up to date. */
export const t = (k: Key) => table[useSettings.getState().language][k];
export type TextKey = Key;
