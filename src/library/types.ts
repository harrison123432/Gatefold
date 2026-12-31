/** A word, or a syllable when `join` says the next piece belongs to the same word. */
export interface Word { t: number; d: number; text: string; join?: boolean }
export interface LyricLine { t: number; end: number; text: string; words?: Word[] }
export interface Lyrics { synced: boolean; lines: LyricLine[]; source: string }
export type Source = 'local' | 'audius' | 'spotify' | 'youtube';
export interface Track {
  id: string; source: Source; title: string; artist: string; album: string; albumArtist: string;
  genre: string; trackNo: number; year?: number; duration: number; art?: string; addedAt: number;
  format?: string; size?: number; lyrics?: Lyrics; peaks?: number[]; downloadable?: boolean; offline?: boolean; file?: string; checked?: number; url?: string; links?: { artist?: string; album?: string };
}
export interface Playlist { id: string; name: string; description: string; trackIds: string[]; createdAt: number }
export interface Album { id: string; name: string; artist: string; art?: string; year?: number; tracks: Track[]; addedAt: number }
export interface Artist { name: string; art?: string; tracks: Track[]; plays: number }
