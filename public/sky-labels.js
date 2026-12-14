// Place full names near their markers without covering another name or marker.
export function layoutSkyLabels(points, bounds, measureText) {
  const gap = 4, labelHeight = bounds.labelHeight ?? 16;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const overlaps = (a, b) => a.x < b.x + b.width + gap && a.x + a.width + gap > b.x
    && a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
  const occupied = points.map(({ x, y, radius = 8 }) => ({
    x: x - radius, y: y - radius, width: 2 * radius, height: 2 * radius,
  }));
  occupied.push(...(bounds.reserved ?? []));
  return points.map(point => {
    const width = measureText(point.name), preferredY = point.y - (point.radius ?? 8) - gap - labelHeight;
    const radius = (point.radius ?? 8) + gap;
    const xs = [...new Set([point.x - width / 2, point.x + radius, point.x - width - radius, bounds.left, bounds.right - width]
      .map(x => clamp(x, bounds.left, bounds.right - width)))];
    const ys = [];
    for (let y = bounds.top; y <= bounds.bottom - labelHeight; y += labelHeight + gap) ys.push(y);
    ys.push(clamp(preferredY, bounds.top, bounds.bottom - labelHeight));
    ys.sort((a, b) => Math.abs(a - preferredY) - Math.abs(b - preferredY));
    let chosen = null, bestScore = Infinity;
    for (const y of ys) {
      for (const x of xs) {
        const box = { x, y, width, height: labelHeight };
        const collisions = occupied.filter(other => overlaps(box, other)).length;
        const score = collisions * 10000 + Math.hypot(x + width / 2 - point.x, y - preferredY);
        if (score < bestScore) { chosen = box; bestScore = score; }
      }
    }
    occupied.push(chosen);
    return { ...point, labelX: chosen.x, labelY: chosen.y, width, height: labelHeight };
  });
}
