// flat bars drawn while the real waveform loads
const PLACEHOLDER_PEAK = 0.12;

/**
 * squeezes the peaks into fewer bars, keeping each group's loudest.
 *
 * @param {number[]} peaks - the full waveform, each 0 to 1.
 * @param {number} count - how many bars to draw.
 * @returns {number[]} count peaks.
 */
export function resamplePeaks(peaks: number[], count: number): number[] {
  if (peaks.length === 0) return [];
  return Array.from({ length: count }, (_, i) => {
    const start = Math.floor((i * peaks.length) / count);
    const end = Math.max(start + 1, Math.floor(((i + 1) * peaks.length) / count));
    return Math.max(...peaks.slice(start, end));
  });
}

/**
 * bars for a waveform that's still loading (or failed): flat and quiet, so the shape of
 * the thing is there without pretending to be the set.
 *
 * @param {number} count - how many bars.
 * @returns {number[]} count flat peaks.
 */
export function placeholderPeaks(count: number): number[] {
  return new Array<number>(count).fill(PLACEHOLDER_PEAK);
}
