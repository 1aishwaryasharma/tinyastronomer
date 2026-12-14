import { layoutSkyLabels } from './sky-labels.js?v=74f8941638';
import { disk, glow, line } from './sky-landscape.js?v=257a6546c9';

export function orbitLayout(ctx, bodies, positions, width, height, projector) {
  const centerX = width / 2, centerY = height / 2;
  const maxRadius = Math.min(width, height) * .41;
  const points = bodies.map(({ key, name, dot, au }) => {
    const orbit = 28 + (maxRadius - 28) * Math.sqrt(au / 30.11);
    const { longitude } = positions[key];
    // Seen from above the north pole, the planets move counterclockwise.
    const x = centerX + Math.cos(longitude) * orbit;
    const y = centerY - Math.sin(longitude) * orbit;
    return { key, x, y, dot, orbit, name: key === 'earth' ? 'Earth (us)' : name };
  });
  const font = (projector ? '16px' : '12px') + ' system-ui';
  ctx.font = font;
  const bounds = {
    left: 5, top: 4, right: width - 5, bottom: height - 4, labelHeight: projector ? 20 : 16,
    reserved: [{ x: centerX - 15, y: centerY - 15, width: 30, height: 30 }],
  };
  const labels = layoutSkyLabels(points, bounds, name => Math.ceil(ctx.measureText(name).width) + 8);
  return { centerX, centerY, width, height, labels, font };
}

export function drawOrbit(ctx, chart, stars, time) {
  const { centerX, centerY, width, height, labels, font } = chart;
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  for (const star of stars) {
    const twinkle = 0.5 + 0.5 * Math.sin(time * 1.5 + star.phase);
    disk(ctx, star.x * width, star.y * height, star.radius, 'rgba(232,236,244,' + (0.1 + 0.18 * twinkle) + ')');
  }
  for (const p of labels) {
    ctx.strokeStyle = p.key === 'earth' ? '#6ab0ff70' : '#e8ecf423';
    ctx.lineWidth = p.key === 'earth' ? 1.4 : 1;
    ctx.beginPath();
    ctx.arc(centerX, centerY, p.orbit, 0, Math.PI * 2);
    ctx.stroke();
  }
  glow(ctx, centerX, centerY, 26, '#ffd277e6');
  disk(ctx, centerX, centerY, 7, '#ffe9b0');
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  for (const p of labels) {
    const x = p.labelX + p.width / 2, y = p.labelY + p.height / 2;
    line(ctx, p.x, p.y, x, y, '#b9d5ff70');
    if (p.key === 'earth') {
      ctx.strokeStyle = '#6ab0ffcc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    disk(ctx, p.x, p.y, p.key === 'earth' ? 4.5 : 3.6, p.dot);
  }
  for (const p of labels) {
    ctx.fillStyle = '#050d20e6';
    ctx.fillRect(p.labelX, p.labelY, p.width, p.height);
    ctx.fillStyle = p.key === 'earth' ? '#98caff' : '#e8ecf4';
    ctx.fillText(p.name, p.labelX + p.width / 2, p.labelY + p.height / 2);
  }
  ctx.restore();
}
