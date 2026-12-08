/**
 * 100% 整数像素网格武器进化与街机必杀特效渲染器
 * - 预烘焙像素特效微精灵（青龙龙头、16-bit回血十字、花瓣、毒骷髅、卡普空8向受击火花、暴击血钻、飞旋巨斧、巨盾虚影）
 * - 所有刀光、落雷、八角阵纹、火球爆炸均按 2px 整数像素栅格绘制，彻底告别抗锯齿细圆环
 */

export type PixelVfxStampId =
  | 'dragon_head'
  | 'heal_cross'
  | 'petal'
  | 'poison_skull'
  | 'hit_spark'
  | 'blood_crit'
  | 'spin_axe'
  | 'shield_slam';

const VFX_STAMP_GRIDS: Readonly<Record<PixelVfxStampId, readonly string[]>> = {
  dragon_head: [
    '..GG........',
    '.GGGGGGGG...',
    'GPPPPPPPGG..',
    'PPwPPPPPPWW.',
    'PPPPPPPPWW..',
    '.PPPP..WW...',
    '..GG........',
  ],
  heal_cross: [
    '..ooo..',
    '..oPo..',
    'ooPPPoo',
    'oPWWWPp',
    'ooPPPoo',
    '..oPo..',
    '..ooo..',
  ],
  petal: ['.PPP.', 'PWWWP', '.PPP.'],
  poison_skull: ['.PPPPP.', 'PPkPkPP', 'PPPPPPP', '.PkPkP.', '..PPP..'],
  hit_spark: [
    '....W....',
    '.G..W..G.',
    '..G.W.G..',
    'WWWWWWWWW',
    '..G.W.G..',
    '.G..W..G.',
    '....W....',
  ],
  blood_crit: [
    '...R...',
    '..RGR..',
    '.RGWGR.',
    'RGWWWGR',
    '.RGWGR.',
    '..RGR..',
    '...R...',
  ],
  spin_axe: ['..RRR..', '.RWWWR.', 'RWWkWWR', '.RWWWR.', '..RRR..'],
  shield_slam: ['GGGGGG', 'GWWWWG', 'GWGGWG', 'GWGGWG', 'GWWWWG', 'GGGGGG'],
};

const stampCache = new Map<string, HTMLCanvasElement>();

function getBakedStamp(id: PixelVfxStampId, palette: Record<string, string>): HTMLCanvasElement {
  const key = `${id}:${Object.values(palette).join(',')}`;
  const cached = stampCache.get(key);
  if (cached) return cached;

  const grid = VFX_STAMP_GRIDS[id];
  const h = grid.length;
  const w = Math.max(...grid.map((r) => r.length));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  if (c) {
    for (let y = 0; y < h; y += 1) {
      const row = grid[y];
      for (let x = 0; x < row.length; x += 1) {
        const ch = row[x];
        if (ch === '.' || ch === ' ') continue;
        const col = palette[ch];
        if (!col) continue;
        c.fillStyle = col;
        c.fillRect(x, y, 1, 1);
      }
    }
  }
  stampCache.set(key, canvas);
  return canvas;
}

export function drawPixelStamp(
  ctx: CanvasRenderingContext2D,
  id: PixelVfxStampId,
  cx: number,
  cy: number,
  palette: Record<string, string>,
  scale = 2.5,
  alpha = 1
): void {
  const img = getBakedStamp(id, palette);
  const dw = Math.round(img.width * scale);
  const dh = Math.round(img.height * scale);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(img, Math.round(cx - dw / 2), Math.round(cy - dh / 2), dw, dh);
  ctx.restore();
}

/** 2px 整数栅格阶梯线段（Bresenham 像素线） */
export function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  pxSize = 2,
  thick = 1
): void {
  let gx0 = Math.round(x0 / pxSize);
  let gy0 = Math.round(y0 / pxSize);
  const gx1 = Math.round(x1 / pxSize);
  const gy1 = Math.round(y1 / pxSize);
  const dx = Math.abs(gx1 - gx0);
  const sx = gx0 < gx1 ? 1 : -1;
  const dy = -Math.abs(gy1 - gy0);
  const sy = gy0 < gy1 ? 1 : -1;
  let err = dx + dy;
  const side = Math.max(pxSize, Math.round(pxSize * thick));
  const half = Math.floor(side / 2);

  ctx.fillStyle = color;
  let guard = 0;
  while (guard < 240) {
    guard += 1;
    ctx.fillRect(gx0 * pxSize - half, gy0 * pxSize - half, side, side);
    if (gx0 === gx1 && gy0 === gy1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      gx0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      gy0 += sy;
    }
  }
}

/** 像素化八角法阵/冲击环（取代细平滑圆圈，致敬 Vampire Survivors 像素阵纹） */
export function drawPixelOctagonRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  opts: { pxSize?: number; thick?: number; ratioY?: number; dashed?: boolean; rot?: number } = {}
): void {
  const pxSize = opts.pxSize ?? 2;
  const thick = opts.thick ?? 1.2;
  const ratioY = opts.ratioY ?? 0.62;
  const rot = opts.rot ?? Math.PI / 8;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 8; i += 1) {
    const a = rot + (i * Math.PI) / 4;
    pts.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius * ratioY]);
  }
  for (let i = 0; i < 8; i += 1) {
    if (opts.dashed && i % 2 === 1) continue;
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % 8];
    drawPixelLine(ctx, x0, y0, x1, y1, color, pxSize, thick);
  }
}

/** 像素化三阶色弯月刀气波（致敬 Heaven Sword / 青龙偃月斩 / 街机弯月波） */
export function drawPixelArcBand(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  color: string,
  pxSize = 2.5,
  thick = 2
): void {
  const span = Math.abs(endAngle - startAngle);
  const steps = Math.max(10, Math.ceil((span * radius) / Math.max(2, pxSize * 1.1)));
  const side = Math.max(pxSize, Math.round(pxSize * thick));
  const half = Math.floor(side / 2);
  ctx.fillStyle = color;
  for (let i = 0; i <= steps; i += 1) {
    const a = startAngle + ((endAngle - startAngle) * i) / steps;
    const px = Math.round((cx + Math.cos(a) * radius) / pxSize) * pxSize;
    const py = Math.round((cy + Math.sin(a) * radius) / pxSize) * pxSize;
    ctx.fillRect(px - half, py - half, side, side);
  }
}

/** 像素锯齿落雷柱（致敬 Thunder Loop：外层色带 + 纯白电芯 + 落点8向火花） */
export function drawPixelLightningBolt(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<{ x: number; y: number }>,
  color: string,
  alpha: number
): void {
  if (points.length < 2) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  for (let i = 0; i < points.length - 1; i += 1) {
    drawPixelLine(ctx, points[i].x, points[i].y, points[i + 1].x, points[i + 1].y, color, 2.5, 2.4);
  }
  for (let i = 0; i < points.length - 1; i += 1) {
    drawPixelLine(ctx, points[i].x, points[i].y, points[i + 1].x, points[i + 1].y, '#ffffff', 2, 1.1);
  }
  const end = points[points.length - 1];
  drawPixelStamp(ctx, 'hit_spark', end.x, end.y, { W: '#ffffff', G: color }, 2.6, alpha);
  ctx.restore();
}

/** 《合金弹头》式多层阶梯像素火球簇爆炸（用于火药死士 / 烈焰火海 / 投石车） */
export function drawPixelExplosion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  progress: number
): void {
  const alpha = Math.max(0, 1 - progress * progress);
  const px = 3;
  const r = Math.max(6, radius * (0.35 + Math.sin(Math.min(1, progress) * Math.PI) * 0.7));
  const fillPixDisc = (ox: number, oy: number, rad: number, col: string) => {
    const gr = Math.max(1, Math.round(rad / px));
    const gx = Math.round((cx + ox) / px) * px;
    const gy = Math.round((cy + oy) / px) * px;
    ctx.fillStyle = col;
    for (let y = -gr; y <= gr; y += 1) {
      const span = Math.floor(Math.sqrt(Math.max(0, gr * gr - y * y)));
      ctx.fillRect(gx - span * px, gy + y * px, (span * 2 + 1) * px, px);
    }
  };
  ctx.save();
  ctx.globalAlpha = alpha;
  fillPixDisc(-r * 0.16, -r * 0.12, r * 0.92, '#291a24');
  fillPixDisc(r * 0.12, r * 0.08, r * 0.82, '#b82028');
  fillPixDisc(0, -r * 0.04, r * 0.62, '#ff771c');
  if (progress < 0.72) {
    fillPixDisc(r * 0.05, -r * 0.08, r * 0.36, '#fff5a8');
  }
  ctx.restore();
}
