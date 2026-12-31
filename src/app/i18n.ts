import { useSettings } from './settings';
/** Translations for menus, the player and main headings. The Studio's detailed controls are in English. */
const en = {
  endless: 'Endless', endlessHint: 'Music that keeps going, chosen from what you play and like', familiar: 'Familiar', balanced: 'Balanced', fresh: 'New to me', anyGenre: 'Any genre', mini: 'Mini player', fullscreen: 'Full screen',
  home: 'Home', search: 'Search', library: 'Your Library', playlists: 'Playlists', liked: 'Liked Songs', recent: 'Recently Played', offline: 'Downloads', preferences: 'Settings', studio: 'Appearance Studio', more: 'More',
  play: 'Play', pause: 'Pause', next: 'Next', previous: 'Previous', shuffle: 'Shuffle', repeat: 'Repeat', queue: 'Queue', lyrics: 'Lyrics', volume: 'Volume', mute: 'Mute', speed: 'Playback speed', output: 'Output device',
  songs: 'Songs', albums: 'Albums', artists: 'Artists', add: 'Add music', newPlaylist: 'New playlist', follow: 'Back to current line', like: 'Like', unlike: 'Remove from liked', nothing: 'Nothing playing', upNext: 'Up next',
  now: 'On now', recentS: 'Recently played', artistsS: 'Favourite artists', mixes: 'Recommended playlists', added: 'Recently added', albumsS: 'Featured albums', arrange: 'Arrange', done: 'Done', widgets: 'Widgets', back: 'Back', openPlayer: 'Open player', close: 'Close',
  searchHint: 'Songs, albums, artists, playlists', all: 'All', clear: 'Clear',
};
type Key = keyof typeof en;
const es: Record<Key, string> = {
  endless: 'Sin fin', endlessHint: 'Música que no para, elegida según lo que escuchas y te gusta', familiar: 'Conocida', balanced: 'Equilibrada', fresh: 'Nueva para mí', anyGenre: 'Cualquier género', mini: 'Minirreproductor', fullscreen: 'Pantalla completa',
  home: 'Inicio', search: 'Buscar', library: 'Tu biblioteca', playlists: 'Listas', liked: 'Canciones que te gustan', recent: 'Escuchado hace poco', offline: 'Descargas', preferences: 'Ajustes', studio: 'Estudio de apariencia', more: 'Más',
  play: 'Reproducir', pause: 'Pausar', next: 'Siguiente', previous: 'Anterior', shuffle: 'Aleatorio', repeat: 'Repetir', queue: 'Cola', lyrics: 'Letra', volume: 'Volumen', mute: 'Silenciar', speed: 'Velocidad', output: 'Dispositivo de salida',
  songs: 'Canciones', albums: 'Álbumes', artists: 'Artistas', add: 'Añadir música', newPlaylist: 'Nueva lista', follow: 'Volver a la línea actual', like: 'Me gusta', unlike: 'Quitar de favoritas', nothing: 'Nada en reproducción', upNext: 'A continuación',
  now: 'Sonando ahora', recentS: 'Escuchado hace poco', artistsS: 'Artistas favoritos', mixes: 'Listas recomendadas', added: 'Añadido hace poco', albumsS: 'Álbumes destacados', arrange: 'Organizar', done: 'Listo', widgets: 'Widgets', back: 'Atrás', openPlayer: 'Abrir reproductor', close: 'Cerrar',
  searchHint: 'Canciones, álbumes, artistas, listas', all: 'Todo', clear: 'Borrar',
};
const fr: Record<Key, string> = {
  endless: 'Sans fin', endlessHint: 'De la musique en continu, choisie selon vos écoutes et vos goûts', familiar: 'Familier', balanced: 'Équilibré', fresh: 'Nouveau pour moi', anyGenre: 'Tous les genres', mini: 'Mini-lecteur', fullscreen: 'Plein écran',
  home: 'Accueil', search: 'Rechercher', library: 'Bibliothèque', playlists: 'Playlists', liked: 'Titres aimés', recent: 'Écoutés récemment', offline: 'Téléchargements', preferences: 'Réglages', studio: 'Studio d’apparence', more: 'Plus',
  play: 'Lecture', pause: 'Pause', next: 'Suivant', previous: 'Précédent', shuffle: 'Aléatoire', repeat: 'Répéter', queue: 'File d’attente', lyrics: 'Paroles', volume: 'Volume', mute: 'Couper le son', speed: 'Vitesse de lecture', output: 'Sortie audio',
  songs: 'Titres', albums: 'Albums', artists: 'Artistes', add: 'Ajouter de la musique', newPlaylist: 'Nouvelle playlist', follow: 'Revenir à la ligne en cours', like: 'J’aime', unlike: 'Retirer des titres aimés', nothing: 'Aucune lecture', upNext: 'À suivre',
  now: 'En ce moment', recentS: 'Écoutés récemment', artistsS: 'Artistes préférés', mixes: 'Playlists recommandées', added: 'Ajouts récents', albumsS: 'Albums à la une', arrange: 'Organiser', done: 'Terminé', widgets: 'Widgets', back: 'Retour', openPlayer: 'Ouvrir le lecteur', close: 'Fermer',
  searchHint: 'Titres, albums, artistes, playlists', all: 'Tout', clear: 'Effacer',
};
const de: Record<Key, string> = {
  endless: 'Endlos', endlessHint: 'Musik ohne Ende, ausgewählt nach dem, was du hörst und magst', familiar: 'Vertraut', balanced: 'Ausgewogen', fresh: 'Neu für mich', anyGenre: 'Alle Genres', mini: 'Mini-Player', fullscreen: 'Vollbild',
  home: 'Start', search: 'Suchen', library: 'Bibliothek', playlists: 'Playlists', liked: 'Lieblingssongs', recent: 'Zuletzt gehört', offline: 'Downloads', preferences: 'Einstellungen', studio: 'Design-Studio', more: 'Mehr',
  play: 'Abspielen', pause: 'Pause', next: 'Weiter', previous: 'Zurück', shuffle: 'Zufall', repeat: 'Wiederholen', queue: 'Warteschlange', lyrics: 'Songtext', volume: 'Lautstärke', mute: 'Stumm', speed: 'Geschwindigkeit', output: 'Ausgabegerät',
  songs: 'Songs', albums: 'Alben', artists: 'Künstler', add: 'Musik hinzufügen', newPlaylist: 'Neue Playlist', follow: 'Zur aktuellen Zeile', like: 'Gefällt mir', unlike: 'Aus Lieblingssongs entfernen', nothing: 'Keine Wiedergabe', upNext: 'Als Nächstes',
  now: 'Läuft gerade', recentS: 'Zuletzt gehört', artistsS: 'Lieblingskünstler', mixes: 'Empfohlene Playlists', added: 'Neu hinzugefügt', albumsS: 'Ausgewählte Alben', arrange: 'Anordnen', done: 'Fertig', widgets: 'Widgets', back: 'Zurück', openPlayer: 'Player öffnen', close: 'Schließen',
  searchHint: 'Songs, Alben, Künstler, Playlists', all: 'Alle', clear: 'Löschen',
};
const pt: Record<Key, string> = {
  endless: 'Sem fim', endlessHint: 'Música que não para, escolhida pelo que ouve e gosta', familiar: 'Conhecida', balanced: 'Equilibrada', fresh: 'Nova para mim', anyGenre: 'Qualquer género', mini: 'Mini leitor', fullscreen: 'Ecrã inteiro', home: 'Início', search: 'Pesquisar', library: 'A tua biblioteca', playlists: 'Playlists',
  liked: 'Músicas favoritas', recent: 'Recentes', offline: 'Transferências', preferences: 'Definições', studio: 'Estúdio visual', more: 'Mais', play: 'Reproduzir', pause: 'Pausar', next: 'Seguinte', previous: 'Anterior', shuffle: 'Aleatório', repeat: 'Repetir',
  queue: 'Fila', lyrics: 'Letra', volume: 'Volume', mute: 'Silenciar', speed: 'Velocidade', output: 'Dispositivo de saída', songs: 'Músicas', albums: 'Álbuns', artists: 'Artistas', add: 'Adicionar música', newPlaylist: 'Nova playlist', follow: 'Voltar à linha atual',
  like: 'Gosto', unlike: 'Remover das favoritas', nothing: 'Nada a tocar', upNext: 'A seguir', now: 'A tocar agora', recentS: 'Ouvidas recentemente', artistsS: 'Artistas favoritos', mixes: 'Playlists recomendadas', added: 'Adicionadas recentemente', albumsS: 'Álbuns em destaque', arrange: 'Organizar', done: 'Concluído',
  widgets: 'Widgets', back: 'Voltar', openPlayer: 'Abrir leitor', close: 'Fechar', searchHint: 'Músicas, álbuns, artistas, playlists', all: 'Tudo', clear: 'Limpar',
};
const it: Record<Key, string> = {
  endless: 'Senza fine', endlessHint: 'Musica che non si ferma, scelta da ciò che ascolti e ami', familiar: 'Familiare', balanced: 'Bilanciato', fresh: 'Nuovo per me', anyGenre: 'Tutti i generi', mini: 'Mini player', fullscreen: 'Schermo intero', home: 'Home', search: 'Cerca', library: 'La tua libreria', playlists: 'Playlist',
  liked: 'Brani preferiti', recent: 'Ascoltati di recente', offline: 'Download', preferences: 'Impostazioni', studio: 'Studio aspetto', more: 'Altro', play: 'Riproduci', pause: 'Pausa', next: 'Successivo', previous: 'Precedente', shuffle: 'Casuale', repeat: 'Ripeti',
  queue: 'Coda', lyrics: 'Testo', volume: 'Volume', mute: 'Muto', speed: 'Velocità', output: 'Uscita audio', songs: 'Brani', albums: 'Album', artists: 'Artisti', add: 'Aggiungi musica', newPlaylist: 'Nuova playlist', follow: 'Torna alla riga attuale',
  like: 'Mi piace', unlike: 'Rimuovi dai preferiti', nothing: 'Nessuna riproduzione', upNext: 'Prossimi brani', now: 'In riproduzione', recentS: 'Ascoltati di recente', artistsS: 'Artisti preferiti', mixes: 'Playlist consigliate', added: 'Aggiunti di recente', albumsS: 'Album in evidenza', arrange: 'Disponi', done: 'Fine',
  widgets: 'Widget', back: 'Indietro', openPlayer: 'Apri il player', close: 'Chiudi', searchHint: 'Brani, album, artisti, playlist', all: 'Tutto', clear: 'Cancella',
};
const nl: Record<Key, string> = {
  endless: 'Eindeloos', endlessHint: 'Muziek die doorgaat, gekozen uit wat je luistert en leuk vindt', familiar: 'Vertrouwd', balanced: 'Gemengd', fresh: 'Nieuw voor mij', anyGenre: 'Elk genre', mini: 'Minispeler', fullscreen: 'Volledig scherm', home: 'Home', search: 'Zoeken', library: 'Je bibliotheek', playlists: 'Afspeellijsten',
  liked: 'Favoriete nummers', recent: 'Onlangs afgespeeld', offline: 'Downloads', preferences: 'Instellingen', studio: 'Uiterlijkstudio', more: 'Meer', play: 'Afspelen', pause: 'Pauzeren', next: 'Volgende', previous: 'Vorige', shuffle: 'Willekeurig', repeat: 'Herhalen',
  queue: 'Wachtrij', lyrics: 'Songtekst', volume: 'Volume', mute: 'Dempen', speed: 'Afspeelsnelheid', output: 'Uitvoerapparaat', songs: 'Nummers', albums: 'Albums', artists: 'Artiesten', add: 'Muziek toevoegen', newPlaylist: 'Nieuwe afspeellijst', follow: 'Terug naar huidige regel',
  like: 'Leuk', unlike: 'Verwijderen uit favorieten', nothing: 'Er speelt niets', upNext: 'Hierna', now: 'Speelt nu', recentS: 'Onlangs afgespeeld', artistsS: 'Favoriete artiesten', mixes: 'Aanbevolen afspeellijsten', added: 'Onlangs toegevoegd', albumsS: 'Uitgelichte albums', arrange: 'Indelen', done: 'Klaar',
  widgets: 'Widgets', back: 'Terug', openPlayer: 'Speler openen', close: 'Sluiten', searchHint: 'Nummers, albums, artiesten, afspeellijsten', all: 'Alles', clear: 'Wissen',
};
const pl: Record<Key, string> = {
  endless: 'Bez końca', endlessHint: 'Muzyka, która nie milknie, dobrana do tego, czego słuchasz i co lubisz', familiar: 'Znane', balanced: 'Wyważone', fresh: 'Nowe dla mnie', anyGenre: 'Dowolny gatunek', mini: 'Miniodtwarzacz', fullscreen: 'Pełny ekran', home: 'Start', search: 'Szukaj', library: 'Twoja biblioteka', playlists: 'Playlisty',
  liked: 'Polubione utwory', recent: 'Ostatnie', offline: 'Pobrane', preferences: 'Ustawienia', studio: 'Studio wyglądu', more: 'Więcej', play: 'Odtwórz', pause: 'Wstrzymaj', next: 'Następny', previous: 'Poprzedni', shuffle: 'Losowo', repeat: 'Powtarzaj',
  queue: 'Kolejka', lyrics: 'Tekst', volume: 'Głośność', mute: 'Wycisz', speed: 'Szybkość odtwarzania', output: 'Urządzenie wyjściowe', songs: 'Utwory', albums: 'Albumy', artists: 'Wykonawcy', add: 'Dodaj muzykę', newPlaylist: 'Nowa playlista', follow: 'Wróć do bieżącej linii',
  like: 'Lubię to', unlike: 'Usuń z polubionych', nothing: 'Nic nie gra', upNext: 'Następne w kolejce', now: 'Teraz odtwarzane', recentS: 'Ostatnio odtwarzane', artistsS: 'Ulubieni wykonawcy', mixes: 'Polecane playlisty', added: 'Ostatnio dodane', albumsS: 'Wyróżnione albumy', arrange: 'Rozmieść', done: 'Gotowe',
  widgets: 'Widżety', back: 'Wstecz', openPlayer: 'Otwórz odtwarzacz', close: 'Zamknij', searchHint: 'Utwory, albumy, wykonawcy, playlisty', all: 'Wszystko', clear: 'Wyczyść',
};
const tr: Record<Key, string> = {
  endless: 'Sonsuz', endlessHint: 'Dinlediklerine ve sevdiklerine göre seçilen, hiç bitmeyen müzik', familiar: 'Tanıdık', balanced: 'Dengeli', fresh: 'Benim için yeni', anyGenre: 'Tüm türler', mini: 'Mini oynatıcı', fullscreen: 'Tam ekran', home: 'Ana sayfa', search: 'Ara', library: 'Kitaplığın', playlists: 'Çalma listeleri',
  liked: 'Beğenilen şarkılar', recent: 'Son çalınanlar', offline: 'İndirilenler', preferences: 'Ayarlar', studio: 'Görünüm Stüdyosu', more: 'Daha fazla', play: 'Çal', pause: 'Duraklat', next: 'Sonraki', previous: 'Önceki', shuffle: 'Karıştır', repeat: 'Tekrarla',
  queue: 'Sıra', lyrics: 'Şarkı sözleri', volume: 'Ses', mute: 'Sesi kapat', speed: 'Çalma hızı', output: 'Çıkış cihazı', songs: 'Şarkılar', albums: 'Albümler', artists: 'Sanatçılar', add: 'Müzik ekle', newPlaylist: 'Yeni çalma listesi', follow: 'Geçerli satıra dön',
  like: 'Beğen', unlike: 'Beğenilenlerden kaldır', nothing: 'Çalan bir şey yok', upNext: 'Sıradaki', now: 'Şimdi çalıyor', recentS: 'Son çalınanlar', artistsS: 'Favori sanatçılar', mixes: 'Önerilen çalma listeleri', added: 'Son eklenenler', albumsS: 'Öne çıkan albümler', arrange: 'Düzenle', done: 'Bitti',
  widgets: 'Widget\'lar', back: 'Geri', openPlayer: 'Oynatıcıyı aç', close: 'Kapat', searchHint: 'Şarkılar, albümler, sanatçılar, çalma listeleri', all: 'Tümü', clear: 'Temizle',
};
const uk: Record<Key, string> = {
  endless: 'Без кінця', endlessHint: 'Музика без зупину, дібрана з того, що ви слухаєте й любите', familiar: 'Знайоме', balanced: 'Збалансовано', fresh: 'Нове для мене', anyGenre: 'Будь-який жанр', mini: 'Мініпрогравач', fullscreen: 'На весь екран', home: 'Головна', search: 'Пошук', library: 'Ваша медіатека', playlists: 'Плейлисти',
  liked: 'Вподобані пісні', recent: 'Нещодавні', offline: 'Завантаження', preferences: 'Налаштування', studio: 'Студія вигляду', more: 'Більше', play: 'Відтворити', pause: 'Призупинити', next: 'Наступна', previous: 'Попередня', shuffle: 'Перемішати', repeat: 'Повторювати',
  queue: 'Черга', lyrics: 'Текст пісні', volume: 'Гучність', mute: 'Вимкнути звук', speed: 'Швидкість відтворення', output: 'Пристрій виведення', songs: 'Пісні', albums: 'Альбоми', artists: 'Виконавці', add: 'Додати музику', newPlaylist: 'Новий плейлист', follow: 'До поточного рядка',
  like: 'Подобається', unlike: 'Вилучити з уподобаних', nothing: 'Нічого не грає', upNext: 'Далі', now: 'Зараз грає', recentS: 'Нещодавно прослухані', artistsS: 'Улюблені виконавці', mixes: 'Рекомендовані плейлисти', added: 'Нещодавно додані', albumsS: 'Вибрані альбоми', arrange: 'Упорядкувати', done: 'Готово',
  widgets: 'Віджети', back: 'Назад', openPlayer: 'Відкрити програвач', close: 'Закрити', searchHint: 'Пісні, альбоми, виконавці, плейлисти', all: 'Усе', clear: 'Очистити',
};
const ja: Record<Key, string> = {
  endless: 'エンドレス', endlessHint: 'よく聴く曲や好きな曲から選んで、止まらずに流します', familiar: 'おなじみ', balanced: 'バランス', fresh: '初めての曲', anyGenre: 'すべてのジャンル', mini: 'ミニプレーヤー', fullscreen: '全画面表示', home: 'ホーム', search: '検索', library: 'ライブラリ', playlists: 'プレイリスト',
  liked: 'お気に入りの曲', recent: '最近再生した曲', offline: 'ダウンロード', preferences: '設定', studio: 'デザインスタジオ', more: 'その他', play: '再生', pause: '一時停止', next: '次へ', previous: '前へ', shuffle: 'シャッフル', repeat: 'リピート',
  queue: '再生待ち', lyrics: '歌詞', volume: '音量', mute: 'ミュート', speed: '再生速度', output: '出力デバイス', songs: '曲', albums: 'アルバム', artists: 'アーティスト', add: '音楽を追加', newPlaylist: '新しいプレイリスト', follow: '現在の行に戻る',
  like: 'お気に入りに追加', unlike: 'お気に入りから削除', nothing: '再生中の曲はありません', upNext: '次に再生', now: '再生中', recentS: '最近再生した曲', artistsS: 'お気に入りのアーティスト', mixes: 'おすすめのプレイリスト', added: '最近追加した曲', albumsS: '注目のアルバム', arrange: '並べ替え', done: '完了',
  widgets: 'ウィジェット', back: '戻る', openPlayer: 'プレーヤーを開く', close: '閉じる', searchHint: '曲、アルバム、アーティスト、プレイリスト', all: 'すべて', clear: '消去',
};
const table = { en, es, fr, de, pt, it, nl, pl, tr, uk, ja };
/** The app root re-renders when the language changes, so plain calls stay up to date. */
export const t = (k: Key) => table[useSettings.getState().language][k];
export type TextKey = Key;
