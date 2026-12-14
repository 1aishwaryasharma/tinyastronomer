import { layoutSkyLabels } from './sky-labels.js?v=74f8941638';
import { disk, glow, line, terrain } from './sky-landscape.js?v=257a6546c9';
import { starOpacity } from './sky-stars.js?v=0637292213';

const RAD = Math.PI / 180;
const GOLD = '#ffd47c';
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N'];

// Short, recognizable figures whose vertices are all in the shipped HYG subset.
export const figures = [
  ['Betelgeuse', 'Bellatrix', 'Mintaka', 'Rigel', 'Saiph', 'Alnitak', 'Betelgeuse'],
  ['Mintaka', 'Alnilam', 'Alnitak'],
  ['Alkaid', 'Mizar', 'Alioth', 'Megrez', 'Phecda', 'Merak', 'Dubhe', 'Megrez'],
  ['Caph', 'Schedar', 'Cih', 'Ruchbah', 'Segin'],
  ['Deneb', 'Sadr', 'Albireo'], ['Aljanah', 'Sadr', 'Fawaris'],
  ['Acrux', 'Gacrux'], ['Imai', 'Mimosa'],
  ['Acrab', 'Dschubba', 'Fang', 'Alniyat', 'Antares', 'Paikauhale', 'Larawag', 'Sargas', 'Shaula', 'Lesath'],
  ['Alnasl', 'Kaus Media', 'Kaus Borealis', 'Nunki', 'Ascella', 'Kaus Australis', 'Kaus Media'],
  ['Regulus', 'Algieba', 'Adhafera', 'Rasalas', 'Ras Elased Australis'],
  ['Regulus', 'Chertan', 'Denebola', 'Zosma', 'Algieba'],
  ['Mirzam', 'Sirius', 'Wezen', 'Aludra'], ['Wezen', 'Adhara'],
  ['Alpheratz', 'Mirach', 'Almach'],
  ['Capella', 'Menkalinan', 'Mahasim', 'Hassaleh', 'Capella'],
  ['Castor', 'Mebsuta', 'Tejat', 'Propus'], ['Pollux', 'Wasat', 'Alhena'],
  ['Tarazed', 'Altair', 'Alshain'],
];

function starsAndLines(ctx, stars, sun, project, outlines) {
  const named = new Map();
  for (const star of stars) {
    if (star.altitude < 0) continue;
    const opacity = starOpacity(star.magnitude, sun.altitude);
    if (!opacity) continue;
    const { x, y } = project(star);
    if (outlines && star.name) named.set(star.name, { ...star, x, y, opacity });
    ctx.globalAlpha = Math.min(1, opacity * 1.35);
    if (star.magnitude < 2) glow(ctx, x, y, 7, '#9fc8ff55');
    disk(ctx, x, y, 1.04 + (2.8 - star.magnitude) * .24, '#dcebff');
  }
  if (outlines) {
    for (const figure of figures) {
      let from;
      for (const name of figure) {
        const to = named.get(name);
        // Do not join across the north seam, zenith or a missing vertex.
        if (from && to && Math.abs(from.azimuth - to.azimuth) < 75) {
          ctx.globalAlpha = Math.min(from.opacity, to.opacity) * .72;
          line(ctx, from.x, from.y, to.x, to.y, '#b0d7ff');
        }
        from = to;
      }
    }
  }
  ctx.globalAlpha = 1;
}

// Project the Sun onto the Moon's local tangent plane. Canvas y points down.
export function moonTilt(moon, sun) {
  const delta = (sun.azimuth - moon.azimuth) * RAD, a = moon.altitude * RAD, b = sun.altitude * RAD;
  const right = Math.cos(b) * Math.sin(delta);
  const up = Math.sin(b) * Math.cos(a) - Math.cos(b) * Math.sin(a) * Math.cos(delta);
  return Math.atan2(-up, right);
}

function lunarDisk(ctx, moon, sun, illumination) {
  const { x, y } = moon, r = 15;
  glow(ctx, x, y, 58, '#ffdda257');
  glow(ctx, x, y, 30, '#fff2c063');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(moonTilt(moon, sun));
  disk(ctx, 0, 0, r, '#505577');
  ctx.beginPath();
  ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  ctx.ellipse(0, 0, r * Math.abs(1 - 2 * illumination), r, 0, Math.PI / 2, -Math.PI / 2, illumination < .5);
  ctx.fillStyle = '#fff5d3';
  ctx.shadowBlur = 8;
  ctx.shadowColor = '#ffdb91';
  ctx.fill();
  ctx.restore();
}

function marker(ctx, point, sun, illumination) {
  if (point.key === 'moon') return lunarDisk(ctx, point, sun, illumination);
  const { x, y } = point, star = point.key.startsWith('star-');
  glow(ctx, x, y, 24, star ? '#a1cfff66' : '#ffcf7740');
  glow(ctx, x, y, 10, star ? '#8ac8ff99' : '#ffd27d99');
  if (star) {
    line(ctx, x - 7, y, x + 7, y, '#d8ecffbb', .85);
    line(ctx, x, y - 7, x, y + 7, '#d8ecffbb', .85);
  }
  disk(ctx, x, y, star ? 3 : 4, point.dot ?? '#f4fdff');
  disk(ctx, x, y, 1.5, 'white');
}

function ring(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function compass(ctx, project, row, selected, projector) {
  if (selected) {
    const { x, y, radius } = selected;
    ctx.setLineDash([2, 4]);
    line(ctx, x, y + radius, x, row - 6, '#ffe2a1b0');
    ctx.setLineDash([]);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(x - 4, row - 6); ctx.lineTo(x + 4, row - 6); ctx.lineTo(x, row); ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.font = (projector ? '16px' : '12px') + ' system-ui';
  for (let azimuth = 0; azimuth <= 360; azimuth += 5) {
    const { x } = project({ azimuth, altitude: 0 });
    const main = azimuth % 45 === 0;
    line(ctx, x, row - 1, x, row + (main ? 7 : azimuth % 15 === 0 ? 4 : 2), '#a2acc87d');
    if (main) {
      ctx.fillStyle = selected && Math.abs(azimuth - selected.azimuth) <= 22.5 ? GOLD : '#c0d1e7';
      ctx.fillText(COMPASS[azimuth / 45], x, row + 23);
    }
  }
}

function background(ctx, width, height, base, sun) {
  const sky = ctx.createLinearGradient(0, 0, 0, base + 8);
  for (const [at, color] of [[0, '#050d20'], [.38, '#0c1935'], [.66, '#182e57'], [.81, '#324b7e'], [.935, '#675f91'], [1, '#d69080']]) {
    sky.addColorStop(at, color);
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  const twilight = Math.min(1, Math.max(0, (sun.altitude + 18) / 18));
  if (twilight) {
    const light = ctx.createLinearGradient(0, 0, 0, base);
    light.addColorStop(0, 'transparent');
    light.addColorStop(.7, 'rgba(143, 188, 255, ' + twilight * .75 + ')');
    light.addColorStop(1, 'rgba(255, 183, 117, ' + twilight + ')');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, base);
    glow(ctx, sun.x, base, width * .43, 'rgba(255, 210, 143, ' + twilight * .8 + ')');
  }
}

export function drawHorizon(ctx, { width, height, sun, stars, targets, selectedKey, previous, illumination, outlines, projector }) {
  const base = height - 82, pad = 24;
  const project = ({ azimuth, altitude }) => ({
    x: pad + azimuth / 360 * (width - pad * 2),
    y: base - altitude / 90 * (base - 28),
  });
  ctx.save();
  background(ctx, width, height, base, { ...sun, ...project(sun) });
  starsAndLines(ctx, stars, sun, project, outlines);
  terrain(ctx, width, height, base);
  const points = [];
  for (const body of targets) {
    const { x, y } = project(body);
    // Keep the five-star list available below. On phones only label stars
    // with room around them, always including the one the reader picked.
    if (width < 540 && body.key.startsWith('star-') && body.key !== selectedKey) {
      if (points.length >= 4 || points.some(p => Math.hypot(x - p.x, y - p.y) < 62)) continue;
    }
    points.push({ ...body, x, y, radius: body.key === 'moon' ? 22 : 13 });
  }
  const selected = points.find(p => p.key === selectedKey);
  compass(ctx, project, height - 32, selected, projector);
  const old = previous && { ...project(previous), key: 'before', name: 'Before', radius: 8 };
  if (selected && old && points.every(p => Math.hypot(old.x - p.x, old.y - p.y) > p.radius + old.radius + 2)) {
    points.push(old);
    ctx.setLineDash([2, 3]);
    ring(ctx, old.x, old.y, old.radius, '#fff2c6');
    ctx.setLineDash([]);
  }
  const size = projector ? 18 : width < 540 ? 13 : 14;
  const bounds = { left: 6, right: width - 6, top: 4, bottom: base + 9, labelHeight: size + 6 };
  ctx.font = '600 ' + size + 'px system-ui';
  const labels = layoutSkyLabels(points, bounds, text => Math.ceil(ctx.measureText(text).width) + 8);
  for (const p of labels) {
    const x = p.labelX + p.width / 2, y = p.labelY + p.height / 2;
    if (Math.abs(p.x - x) > p.width / 2 || Math.abs(p.y - y) > p.radius + p.height) {
      line(ctx, p.x, p.y, x, y, '#dcebff73');
    }
  }
  if (labels.at(-1)?.key === 'before') {
    const label = labels.pop();
    ctx.fillStyle = '#fff2d4';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#050d20';
    ctx.shadowBlur = 4;
    ctx.fillText(label.name, label.labelX + label.width / 2, label.labelY + label.height / 2);
    ctx.shadowBlur = 0;
  }
  for (const p of points) if (p !== old) marker(ctx, p, sun, illumination);
  if (selected) ring(ctx, selected.x, selected.y, selected.radius, GOLD);
  ctx.restore();
  return { labels, size };
}
