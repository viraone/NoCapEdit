import { ClipSound, LineUp, Laugh, Recording, SoundReport, SOUND_RATE } from './types';

const BLOCK_SIZE = 1600;
const BLOCK_DUR = 0.1;
const SAMPLE_RATE = SOUND_RATE;

function getBlockLevel(clip: ClipSound, offset: number, refStart: number, refEnd: number): number[] {
  const levels: number[] = [];
  const numBlocks = Math.floor((refEnd - refStart) / BLOCK_DUR);
  for (let i = 0; i < numBlocks; i++) {
    const refTime = refStart + i * BLOCK_DUR;
    const clipTime = refTime - offset;
    const startSample = Math.round(clipTime * SAMPLE_RATE);
    let sumSq = 0;
    for (let j = 0; j < BLOCK_SIZE; j++) {
      const idx = startSample + j;
      if (idx >= 0 && idx < clip.samples.length) {
        const s = clip.samples[idx];
        sumSq += s * s;
      }
    }
    const rms = Math.sqrt(sumSq / BLOCK_SIZE);
    levels.push(20 * Math.log10(rms + 1e-6));
  }
  return levels;
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.floor(p * (sorted.length - 1));
  return sorted[idx];
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function commonSpan(clips: ClipSound[], lineUp: LineUp): { start: number; end: number } {
  let start = -Infinity;
  let end = Infinity;
  for (const clip of clips) {
    const offset = lineUp.offsets[clip.id];
    if (offset === undefined) continue;
    if (offset > start) start = offset;
    const clipEnd = offset + clip.duration;
    if (clipEnd < end) end = clipEnd;
  }
  if (end <= start) end = start;
  return { start, end };
}

export function groupRecordings(clips: ClipSound[], lineUp: LineUp): string[][] {
  const matchedClips = clips.filter(c => lineUp.offsets[c.id] !== undefined);
  if (matchedClips.length === 0) return [];

  const span = commonSpan(matchedClips, lineUp);
  const groups: string[][] = [];
  const used = new Set<string>();

  for (const clip of matchedClips) {
    if (used.has(clip.id)) continue;
    const group = [clip.id];
    used.add(clip.id);
    const offsetA = lineUp.offsets[clip.id];
    const levelsA = getBlockLevel(clip, offsetA, span.start, span.end);

    for (const other of matchedClips) {
      if (used.has(other.id)) continue;
      const offsetB = lineUp.offsets[other.id];
      if (Math.abs(offsetA - offsetB) >= 0.005) continue;
      
      const levelsB = getBlockLevel(other, offsetB, span.start, span.end);
      if (levelsA.length !== levelsB.length) continue;

      let diffCount = 0;
      for (let i = 0; i < levelsA.length; i++) {
        if (Math.abs(levelsA[i] - levelsB[i]) >= 0.5) {
          diffCount++;
        }
      }
      const totalBlocks = levelsA.length;
      if (totalBlocks === 0 || (diffCount / totalBlocks) <= 0.01) {
        group.push(other.id);
        used.add(other.id);
      }
    }
    groups.push(group);
  }
  return groups;
}

export function mergeLaughs(found: Laugh[][]): Laugh[] {
  const allLaughs: Laugh[] = [];
  for (const list of found) {
    for (const l of list) {
      allLaughs.push({ ...l });
    }
  }
  if (allLaughs.length === 0) return [];
  
  allLaughs.sort((a, b) => a.start - b.start);
  const merged: Laugh[] = [];
  let current = { ...allLaughs[0] };

  for (let i = 1; i < allLaughs.length; i++) {
    const next = allLaughs[i];
    if (next.start <= current.end + 1.0) {
      current.end = Math.max(current.end, next.end);
    } else {
      merged.push(current);
      current = { ...next };
    }
  }
  merged.push(current);
  return merged;
}

export function buildSoundReport(clips: ClipSound[], lineUp: LineUp, groups: string[][], laughs: Laugh[]): SoundReport {
  const clipMap = new Map<string, ClipSound>();
  for (const c of clips) clipMap.set(c.id, c);

  const span = commonSpan(clips, lineUp);
  const recordings: Recording[] = [];
  const groupLevels: number[][] = [];
  const groupOffsets: number[] = [];
  const groupPeaks: number[] = [];

  for (const group of groups) {
    if (group.length === 0) continue;
    const firstId = group[0];
    const clip = clipMap.get(firstId);
    if (!clip) continue;
    const offset = lineUp.offsets[firstId];
    if (offset === undefined) continue;

    const levels = getBlockLevel(clip, offset, span.start, span.end);
    groupLevels.push(levels);
    groupOffsets.push(offset);
    
    let maxPeak = 0;
    for (const id of group) {
      const c = clipMap.get(id);
      if (c && c.peak > maxPeak) maxPeak = c.peak;
    }
    groupPeaks.push(maxPeak);
  }

  const numBlocks = groupLevels.length > 0 ? groupLevels[0].length : 0;
  const blockLaughFlags = new Array(numBlocks).fill(false);
  for (const laugh of laughs) {
    const startBlock = Math.floor((laugh.start - span.start) / BLOCK_DUR);
    const endBlock = Math.ceil((laugh.end - span.start) / BLOCK_DUR);
    for (let i = startBlock; i < endBlock; i++) {
      if (i >= 0 && i < numBlocks) blockLaughFlags[i] = true;
    }
  }

  for (let i = 0; i < groups.length; i++) {
    const levels = groupLevels[i];
    const voiceDb = percentile(levels, 0.75);
    const quietDb = percentile(levels, 0.05);
    const cleanDb = voiceDb - quietDb;
    
    const laughLevels: number[] = [];
    for (let j = 0; j < levels.length; j++) {
      if (blockLaughFlags[j]) laughLevels.push(levels[j]);
    }
    const laughDb = laughLevels.length > 0 ? median(laughLevels) - voiceDb : 0;
    
    recordings.push({
      clipIds: groups[i],
      voiceDb,
      quietDb,
      cleanDb,
      laughDb,
      peak: groupPeaks[i],
      strip: []
    });
  }

  let words = 0;
  let maxClean = -Infinity;
  for (let i = 0; i < recordings.length; i++) {
    if (recordings[i].cleanDb > maxClean) {
      maxClean = recordings[i].cleanDb;
      words = i;
    }
  }

  let laughsIdx = 0;
  let maxLaughDb = -Infinity;
  for (let i = 0; i < recordings.length; i++) {
    if (recordings[i].laughDb > maxLaughDb) {
      maxLaughDb = recordings[i].laughDb;
    }
  }
  
  let bestLaughIdx = -1;
  let bestLaughClean = -Infinity;
  for (let i = 0; i < recordings.length; i++) {
    if (recordings[i].laughDb >= maxLaughDb - 3) {
      if (recordings[i].cleanDb > bestLaughClean) {
        bestLaughClean = recordings[i].cleanDb;
        bestLaughIdx = i;
      }
    }
  }
  if (bestLaughIdx !== -1) laughsIdx = bestLaughIdx;

  const moments: Laugh[] = [];
  for (const l of laughs) {
    const s = Math.max(l.start, span.start);
    const e = Math.min(l.end, span.end);
    if (e > s) moments.push({ start: s, end: e });
  }

  let longest: Laugh | null = null;
  let maxLen = 0;
  for (const m of moments) {
    const len = m.end - m.start;
    if (len > maxLen) {
      maxLen = len;
      longest = m;
    }
  }

  for (let i = 0; i < recordings.length; i++) {
    if (!longest) {
      recordings[i].strip = [];
      continue;
    }
    const levels = groupLevels[i];
    const voiceDb = recordings[i].voiceDb;
    const stripStart = Math.max(longest.start - 4, span.start);
    const stripEnd = Math.min(longest.end + 6, span.end);
    const strip: number[] = [];
    if (stripEnd > stripStart) {
      const sliceDur = stripEnd - stripStart;
      const step = sliceDur / 160;
      for (let k = 0; k < 160; k++) {
        const sStart = stripStart + k * step;
        const sEnd = sStart + step;
        const bStart = Math.floor((sStart - span.start) / BLOCK_DUR);
        const bEnd = Math.ceil((sEnd - span.start) / BLOCK_DUR);
        let sum = 0;
        let count = 0;
        for (let b = bStart; b < bEnd; b++) {
          if (b >= 0 && b < levels.length) {
            sum += levels[b];
            count++;
          }
        }
        if (count === 0) {
          const midTime = (sStart + sEnd) / 2;
          const nearestBlock = Math.round((midTime - span.start) / BLOCK_DUR);
          if (nearestBlock >= 0 && nearestBlock < levels.length) {
            strip.push(levels[nearestBlock] - voiceDb);
          } else {
            strip.push(0);
          }
        } else {
          strip.push(sum / count - voiceDb);
        }
      }
    }
    recordings[i].strip = strip;
  }

  let quieterDb = 0;
  if (longest && words !== laughsIdx) {
    const levelsWords = groupLevels[words];
    const levelsLaughs = groupLevels[laughsIdx];
    const voiceWords = recordings[words].voiceDb;
    const voiceLaughs = recordings[laughsIdx].voiceDb;
    
    const startBlock = Math.floor((longest.start - span.start) / BLOCK_DUR);
    const endBlock = Math.ceil((longest.end - span.start) / BLOCK_DUR);
    
    const diffs: number[] = [];
    for (let i = startBlock; i < endBlock; i++) {
      if (i >= 0 && i < levelsWords.length && i < levelsLaughs.length) {
        const d = (levelsLaughs[i] - voiceLaughs) - (levelsWords[i] - voiceWords);
        diffs.push(d);
      }
    }
    if (diffs.length > 0) {
      quieterDb = Math.max(0, median(diffs));
    }
  }

  let best: { start: number; seconds: number } | null = null;
  let quietest: { start: number; seconds: number } | null = null;
  const spanDuration = span.end - span.start;
  
  if (spanDuration >= 420) {
    const windowSize = 300;
    const step = 0.5;
    let maxLaughSecs = -1;
    let minLaughSecs = Infinity;
    let bestStart = 0;
    let quietestStart = 0;

    for (let wStart = span.start; wStart + windowSize <= span.end; wStart += step) {
      let laughSecs = 0;
      for (const m of moments) {
        const overlapStart = Math.max(wStart, m.start);
        const overlapEnd = Math.min(wStart + windowSize, m.end);
        if (overlapEnd > overlapStart) {
          laughSecs += overlapEnd - overlapStart;
        }
      }
      if (laughSecs > maxLaughSecs) {
        maxLaughSecs = laughSecs;
        bestStart = wStart;
      }
      if (laughSecs < minLaughSecs) {
        minLaughSecs = laughSecs;
        quietestStart = wStart;
      }
    }
    best = { start: bestStart, seconds: maxLaughSecs };
    quietest = { start: quietestStart, seconds: minLaughSecs };
  }

  return {
    recordings,
    words,
    laughs: laughsIdx,
    quieterDb,
    start: span.start,
    end: span.end,
    moments,
    longest,
    best,
    quietest
  };
}
