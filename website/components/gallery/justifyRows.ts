export interface TileSize {
  width: number;
  height: number;
}

/**
 * sizes tiles into rows that fill the container edge to edge, like google photos.
 * each row grows or shrinks from targetHeight until it fits; the last row stays at
 * targetHeight so a lone leftover photo doesn't blow up to full width.
 */
export function justifyRows(
  aspects: number[],
  containerWidth: number,
  targetHeight: number,
  gap: number
): TileSize[] {
  const sizes: TileSize[] = [];
  let rowStart = 0;
  let aspectSum = 0;
  aspects.forEach((aspect, i) => {
    aspectSum += aspect;
    const gaps = gap * (i - rowStart);
    const full = aspectSum * targetHeight + gaps >= containerWidth;
    if (!full && i < aspects.length - 1) return;
    const height = full ? (containerWidth - gaps) / aspectSum : targetHeight;
    let used = 0;
    for (let j = rowStart; j <= i; j++) {
      // the row's last tile takes the rounding leftovers so the right edge lines up
      const width = full && j === i ? containerWidth - gaps - used : Math.floor(aspects[j] * height);
      used += width;
      sizes.push({ width, height: Math.floor(height) });
    }
    rowStart = i + 1;
    aspectSum = 0;
  });
  return sizes;
}
