// keeps a dancer clip's own beat on the live beat by nudging its playback rate. each clip's
// beat (bpm + first beat) is found offline by scripts/analyze_dancer_beats.py

export interface ClipBeat {
  bpm: number;
  first_beat_s: number;
}

// a clip can play at half, the same or double its beats per live beat, whichever leaves it
// closest to its own speed: a 79 bpm clip under 128 bpm music steps every other beat, at 0.81x
const CLIP_BEATS_PER_LIVE_BEAT = [0.5, 1, 2];
// an error this big (clip seconds) is fixed by a seek; anything smaller by speeding up or
// slowing down until it's gone, which is smooth to watch
const MAX_DRIFT_S = 0.25;
// how quickly a small error is made up: the rate leans on it as if to close it in this long
const CATCH_UP_S = 0.5;
const MIN_RATE = 0.25;
const MAX_RATE = 4;
const SECONDS_PER_MINUTE = 60;

/** clip beats per live beat (0.5, 1 or 2) that keeps the clip nearest its own speed */
export function clipBeatsPerLiveBeat(clip: ClipBeat, liveBpm: number): number {
  const speedOff = (perLiveBeat: number) => Math.abs(Math.log((liveBpm * perLiveBeat) / clip.bpm));
  return CLIP_BEATS_PER_LIVE_BEAT.reduce((best, option) => (speedOff(option) < speedOff(best) ? option : best));
}

/** whole beats from the clip's first beat to its end */
export function clipBeatCount(clip: ClipBeat, durationS: number): number {
  return Math.floor(((durationS - clip.first_beat_s) * clip.bpm) / SECONDS_PER_MINUTE);
}

/**
 * where in the clip it should be a number of live beats into its turn: its first beat
 * plus that many clip beats, going round again past its last whole beat
 */
export function clipTimeAt(clip: ClipBeat, perLiveBeat: number, liveBeats: number, clipBeats: number): number {
  const clipBeat = (liveBeats * perLiveBeat) % clipBeats;
  return clip.first_beat_s + (clipBeat * SECONDS_PER_MINUTE) / clip.bpm;
}

export interface SyncStep {
  rate: number;
  /** jump straight here instead, when it's too far off to catch up */
  seekS: number | null;
}

/**
 * the playback rate that holds a clip on the live beat, or a seek when it's too far off
 * @param baseRate - the rate that plays clip beats at the live tempo
 * @param targetS - where the clip should be now
 * @param currentS - where it is
 */
export function syncStep(baseRate: number, targetS: number, currentS: number): SyncStep {
  const errorS = targetS - currentS;
  if (Math.abs(errorS) > MAX_DRIFT_S) return { rate: baseRate, seekS: targetS };
  const rate = Math.min(MAX_RATE, Math.max(MIN_RATE, baseRate + errorS / CATCH_UP_S));
  return { rate, seekS: null };
}

/** the rate that plays a clip's beats at the live tempo */
export function baseRate(clip: ClipBeat, perLiveBeat: number, liveBpm: number): number {
  return (liveBpm * perLiveBeat) / clip.bpm;
}
