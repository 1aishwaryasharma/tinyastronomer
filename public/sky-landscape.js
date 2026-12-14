const PI = Math.PI,
  TAU = 2 * PI;
export function disk(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}
export function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  disk(ctx, x, y, r, g);
}
export function line(ctx, x1, y1, x2, y2, color, size = 1) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = size;
  ctx.stroke();
}
// A fixed seed keeps the distant lights and trees still while the sky changes.
export function terrain(ctx, w, h, base) {
  let seed = 7027;
  const rnd = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296;
  const coast = base + 25;
  function ridge(f, fill) {
    ctx.beginPath();
    ctx.moveTo(-1, h);
    for (let i = 0; i <= w; i += 1) ctx.lineTo(i, f(i));
    ctx.lineTo(w + 1, h);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ridge((x) => base - 2 + Math.sin(x * 0.038) * 2 + Math.cos(x * 0.018) * 4 + rnd() * 1.4, '#656797');
  ridge((x) => base + 6 + Math.sin(x * 0.046) * 2 + Math.sin(x * 0.023) * 5 + rnd() * 1.2, '#363f6f');
  ridge((x) => base + 12 + Math.sin(x * 0.036) * 4 + Math.sin(x * 0.016) * 6 + rnd() * 1.5, '#1e2a51');
  for (let i = 0; i < 170; i++) {
    const x = rnd() * w,
      y = base + 9 + Math.sin(x * 0.036) * 4 + Math.sin(x * 0.016) * 6 + rnd() * 5;
    ctx.fillStyle = rnd() > 0.6 ? '#ffc77bba' : '#ffe6ba66';
    ctx.fillRect(x, y, rnd() * 1.8 + 0.2, 0.9);
  }
  const water = ctx.createLinearGradient(0, base + 17, 0, base + 48);
  water.addColorStop(0, '#546193');
  water.addColorStop(1, '#0c172f');
  ctx.fillStyle = water;
  ctx.fillRect(0, coast - 3, w, 30);
  for (let i = 0; i < w * 0.9; i++) {
    const x = rnd() * w,
      y = coast - 3 + rnd() * 22,
      light = Math.abs(x / w - 0.61) < rnd() * 0.09;
    line(
      ctx,
      x,
      y,
      x + 1 + rnd() * 11,
      y,
      light ? '#fdd6989c' : rnd() < 0.5 ? '#0814316a' : '#b2d0f225',
      rnd() + 0.2,
    );
  }
  const bank = (x) => base + 18 + 29 * Math.sin((PI * x) / w) - Math.cos(x * 0.03) * 2;
  function tree(x, y, size, paint) {
    ctx.fillStyle = paint;
    ctx.fillRect(x - 0.55, y - size, 0.95, size);
    for (let i = 0; i < 8; i++) {
      const v = (i + 1) / 9,
        Y = y - size + v * size,
        r = (0.035 + v * 0.145) * size;
      ctx.beginPath();
      ctx.moveTo(x, Y - size * 0.23);
      ctx.lineTo(x - r * (0.6 + rnd() * 0.45), Y);
      ctx.lineTo(x, Y - size * 0.025);
      ctx.lineTo(x + r * (0.6 + rnd() * 0.45), Y + 1);
      ctx.closePath();
      ctx.fill();
    }
  }
  ridge((x) => bank(x) + rnd(), '#071329');
  for (let i = 0; i < Math.floor(w * 0.45); i++) {
    const x = rnd() * w,
      edge = Math.pow(Math.abs(x / w - 0.5) * 2, 2.5);
    if (x / w > 0.085 && x / w < 0.19) continue;
    tree(x, bank(x) + 2, 4 + edge * (7 + 29 * rnd()), '#071329');
  }
  const dome = w * 0.136,
    y = bank(dome);
  ctx.save();
  ctx.translate(dome, y);
  ctx.fillStyle = '#101c3c';
  ctx.fillRect(-15, -17, 30, 23);
  disk(ctx, 0, -17, 14, '#0a1531');
  for (let i = -12; i <= 11; i += 6) {
    ctx.fillStyle = i === 0 ? '#ffc778' : '#bd8d62';
    ctx.fillRect(i, -12, 2.5, 5);
  }
  ctx.beginPath();
  ctx.arc(0, -17, 14, PI, TAU);
  ctx.strokeStyle = '#8b8bae';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  line(ctx, -17, -16, 17, -16, '#060e22', 3.5);
  line(ctx, 0, -21, 17, -37, '#050e24', 4.5);
  line(ctx, 15, -38, 19, -34, '#050e24', 3);
  glow(ctx, 1, -10, 9, '#ffa24752');
  ctx.restore();
  ridge((x) => bank(x) + 3 + Math.sin(0.031 * x) * 2 + rnd(), '#050c1c');
  for (let i = 0; i < 12; i++) {
    const x = i < 5 ? rnd() * w * 0.07 : w * (0.89 + 0.11 * rnd());
    tree(x, bank(x) + 10, 15 + rnd() * 39, '#050c1c');
  }
}
