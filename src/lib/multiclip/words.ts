import type { Recording, SoundReport } from './types';

export function clipName(fileName: string): string {
  const lastDot = fileName.lastIndexOf('.');
  return lastDot > 0 ? fileName.slice(0, lastDot) : fileName;
}

export function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function voiceText(r: Recording): string {
  if (r.cleanDb >= 35) return 'Voice: very clean';
  if (r.cleanDb >= 22) return 'Voice: good, some room noise';
  return 'Voice: noisy';
}

export function laughText(r: Recording, best: number): string {
  if (r.laughDb >= best - 3 && r.laughDb >= -8) return 'Laughs: loud and full';
  if (r.laughDb >= -8) return 'Laughs: medium';
  return 'Laughs: faint';
}

export function volumeText(r: Recording): string {
  if (r.peak >= 0.99) return 'Volume: peaks too hot';
  if (r.voiceDb < -28) return 'Volume: low, can be turned up';
  return 'Volume: fine';
}

export function badge(report: SoundReport, index: number): string {
  const inWords = report.words === index;
  const inLaughs = report.laughs === index;
  if (inWords && inLaughs) return 'USE FOR BOTH';
  if (inWords) return 'USE FOR WORDS';
  if (inLaughs) return 'USE FOR LAUGHS';
  return 'SKIP';
}
