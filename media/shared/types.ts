export type Kind = 'movie' | 'episode';

export interface Details { kind: Kind; title: string; season: number | null; episode: number | null }

export interface Progress { position: number; duration: number; updatedAt: number }

export interface Item extends Details {
  id: string;
  size: number;
  hasPicture: boolean;
  createdAt: number;
  /** Whether the profile asking may change or delete it. */
  mine: boolean;
  progress: Progress | null;
}

export interface Library { items: Item[]; usedBytes: number; maxBytes: number }
export interface Profile { id: number; name: string }
export interface UploadStart { id: string; partSize: number; done: number[] }
