export const MIN_CLIPS = 3;
export const MAX_CLIPS = 5;
export const SOUND_RATE = 16000;

export interface ClipSound {
  id: string;
  duration: number;
  samples: Float32Array;
  peak: number;
}

export interface LineUp {
  referenceId: string;
  offsets: Record<string, number>;
  unmatched: string[];
}

export interface Laugh {
  start: number;
  end: number;
}

export interface Recording {
  clipIds: string[];
  voiceDb: number;
  quietDb: number;
  cleanDb: number;
  laughDb: number;
  peak: number;
  strip: number[];
}

export interface SoundReport {
  recordings: Recording[];
  words: number;
  laughs: number;
  quieterDb: number;
  start: number;
  end: number;
  moments: Laugh[];
  longest: Laugh | null;
  best: { start: number; seconds: number } | null;
  quietest: { start: number; seconds: number } | null;
  partial?: { id: string; from: number; to: number }[];
}
