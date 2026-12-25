/**
 * Return potentially colliding ball pairs using a uniform spatial grid.
 * Coordinates are normalized to the [0, 1] table space.
 */
export function spatialPairs(balls = [], cellSize = 0.1, radius = 0.035) {
  const size = Math.max(cellSize, Number.EPSILON);
  const buckets = new Map();
  const add = (key, index) => {
    const bucket = buckets.get(key) || [];
    bucket.push(index);
    buckets.set(key, bucket);
  };

  balls.forEach((ball, index) => {
    const minX = Math.floor((ball.x - radius) / size);
    const maxX = Math.floor((ball.x + radius) / size);
    const minY = Math.floor((ball.y - radius) / size);
    const maxY = Math.floor((ball.y + radius) / size);
    for (let x = minX; x <= maxX; x += 1) {
      for (let y = minY; y <= maxY; y += 1) add(`${x}:${y}`, index);
    }
  });

  const pairs = new Set();
  for (const indexes of buckets.values()) {
    for (let first = 0; first < indexes.length; first += 1) {
      for (let second = first + 1; second < indexes.length; second += 1) {
        const a = Math.min(indexes[first], indexes[second]);
        const b = Math.max(indexes[first], indexes[second]);
        pairs.add(`${a}:${b}`);
      }
    }
  }
  return [...pairs].map(pair => pair.split(':').map(Number)).sort((left, right) => left[0] - right[0] || left[1] - right[1]);
}
