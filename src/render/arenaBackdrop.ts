/**
 * 吸血鬼幸存者风格预烘焙战场瓦片底图（Mad Forest / Gallo Tower / 古卷石庭）
 * - 每套主题仅离屏烘焙一次，战斗帧直接单次 drawImage，60fps 零性能开销
 * - 包含：青石板瓦片纹理、裂纹与青苔细节、十字古道、中军八角石坛、驿道连桥、暗角氛围压暗
 * - 提供动态四隅烽火铜盆（动画火焰 + 暖色火光晕），赋予战场鲜活夜间哥特氛围
 */

import { LAYOUT, TENT_POS } from '../core/constants';
import type { ThemeId, ThemePalette } from './themes';

const backdropCache = new Map<ThemeId, HTMLCanvasElement>();

function hash2d(ix: number, iy: number, seed: number): number {
  let n = ix * 374761393 + iy * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function getThemeTileColors(theme: ThemePalette): {
  baseA: string;
  baseB: string;
  baseC: string;
  grout: string;
  moss: string;
  pebble: string;
  roadTileA: string;
  roadTileB: string;
  roadEdge: string;
  daisFill: string;
  daisTrim: string;
  vignetteColor: string;
} {
  if (theme.id === 'dark_lacquer') {
    // 血月暗夜（Mad Forest 暗夜青苔石庭）
    return {
      baseA: '#1d2522',
      baseB: '#212b27',
      baseC: '#19201d',
      grout: '#121716',
      moss: '#283d2e',
      pebble: '#323c3a',
      roadTileA: '#2e3038',
      roadTileB: '#262830',
      roadEdge: '#15171f',
      daisFill: '#333442',
      daisTrim: '#755c35',
      vignetteColor: 'rgba(6, 7, 14, 0.56)',
    };
  }
  if (theme.id === 'jade_scroll') {
    // 幽城古塔（Gallo Tower 青石玄瓦）
    return {
      baseA: '#17282e',
      baseB: '#1c3138',
      baseC: '#132126',
      grout: '#0d171c',
      moss: '#214547',
      pebble: '#2c4a52',
      roadTileA: '#273a45',
      roadTileB: '#20303a',
      roadEdge: '#101c24',
      daisFill: '#293e4a',
      daisTrim: '#639e96',
      vignetteColor: 'rgba(5, 11, 16, 0.58)',
    };
  }
  // 苍冥古卷（Inlaid Library 暗金古卷石廊）
  return {
    baseA: '#2f2720',
    baseB: '#362d24',
    baseC: '#28211b',
    grout: '#1c1612',
    moss: '#423728',
    pebble: '#4c4032',
    roadTileA: '#43382c',
    roadTileB: '#3a3026',
    roadEdge: '#211a14',
    daisFill: '#4a3d2f',
    daisTrim: '#9e7c44',
    vignetteColor: 'rgba(18, 12, 8, 0.52)',
  };
}

function bakeArenaBackdrop(theme: ThemePalette): HTMLCanvasElement {
  const w = LAYOUT.arenaRight - LAYOUT.arenaLeft;
  const h = LAYOUT.arenaBottom - LAYOUT.arenaTop;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const palette = getThemeTileColors(theme);
  const cx = TENT_POS.x - LAYOUT.arenaLeft;
  const cy = TENT_POS.y - LAYOUT.arenaTop;

  const tile = 24;
  const cols = Math.ceil(w / tile);
  const rows = Math.ceil(h / tile);

  // 1. 哥特暗夜青石地砖与青苔裂纹平铺
  for (let gy = 0; gy < rows; gy += 1) {
    for (let gx = 0; gx < cols; gx += 1) {
      const px = gx * tile;
      const py = gy * tile;
      const r = hash2d(gx, gy, 11);
      const r2 = hash2d(gx, gy, 37);

      ctx.fillStyle = r < 0.34 ? palette.baseA : r < 0.7 ? palette.baseB : palette.baseC;
      ctx.fillRect(px, py, tile, tile);

      // 石砖缝隙与砖面微高光
      ctx.fillStyle = palette.grout;
      ctx.fillRect(px, py + tile - 1, tile, 1);
      ctx.fillRect(px + tile - 1, py, 1, tile);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
      ctx.fillRect(px + 1, py + 1, tile - 3, 1);

      // 随机青苔簇 / 碎石块 / 砖裂纹（增加细节但保持低对比，不抢单位视觉）
      if (r2 > 0.78) {
        ctx.fillStyle = palette.moss;
        const mx = px + 3 + Math.floor(hash2d(gx, gy, 53) * 10);
        const my = py + 4 + Math.floor(hash2d(gx, gy, 71) * 10);
        ctx.fillRect(mx, my, 4, 2);
        ctx.fillRect(mx + 2, my - 2, 3, 2);
      } else if (r2 < 0.16) {
        ctx.fillStyle = palette.pebble;
        const sx = px + 5 + Math.floor(hash2d(gx, gy, 89) * 10);
        const sy = py + 5 + Math.floor(hash2d(gx, gy, 97) * 10);
        ctx.fillRect(sx, sy, 3, 2);
      } else if (r2 > 0.42 && r2 < 0.5) {
        // 石砖小裂纹
        ctx.fillStyle = palette.grout;
        ctx.fillRect(px + 6, py + 8, 5, 1);
        ctx.fillRect(px + 10, py + 9, 1, 4);
      }
    }
  }

  // 2. 四向石板十字古道（通往中军大帐）
  const roadHalf = 30;
  const drawStoneRoadTile = (px: number, py: number, rw: number, rh: number, idx: number) => {
    ctx.fillStyle = idx % 2 === 0 ? palette.roadTileA : palette.roadTileB;
    ctx.fillRect(px, py, rw, rh);
    ctx.fillStyle = palette.roadEdge;
    ctx.fillRect(px, py + rh - 1, rw, 1);
    ctx.fillRect(px + rw - 1, py, 1, rh);
    ctx.fillStyle = 'rgba(255, 240, 210, 0.04)';
    ctx.fillRect(px + 1, py + 1, rw - 2, 1);
  };

  // 纵道
  for (let py = 0; py < h; py += 16) {
    const rowIdx = Math.floor(py / 16);
    const offset = (rowIdx % 2) * 8;
    drawStoneRoadTile(cx - roadHalf, py, 30 - offset / 2, 16, rowIdx);
    drawStoneRoadTile(cx - offset / 2, py, 30 + offset / 2, 16, rowIdx + 1);
  }
  // 横道
  for (let px = 0; px < w; px += 16) {
    const colIdx = Math.floor(px / 16);
    const offset = (colIdx % 2) * 8;
    drawStoneRoadTile(px, cy - roadHalf, 16, 30 - offset / 2, colIdx);
    drawStoneRoadTile(px, cy - offset / 2, 16, 30 + offset / 2, colIdx + 1);
  }

  // 古道暗色镶边
  ctx.fillStyle = palette.roadEdge;
  ctx.fillRect(cx - roadHalf - 2, 0, 2, h);
  ctx.fillRect(cx + roadHalf, 0, 2, h);
  ctx.fillRect(0, cy - roadHalf - 2, w, 2);
  ctx.fillRect(0, cy + roadHalf, w, 2);

  // 3. 古代战术同心刻纹环（微弱青铜地刻，非草图虚线）
  for (const r of [100, 195, 290]) {
    ctx.strokeStyle = theme.arenaRing;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // 环上 8 方位小刻度石钉
    ctx.fillStyle = theme.arenaRing;
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      ctx.fillRect(Math.round(cx + Math.cos(a) * r - 1.5), Math.round(cy + Math.sin(a) * r - 1.5), 3, 3);
    }
  }

  // 4. 中军八角石坛基座（驿台与箭塔的石基/连桥改为解锁建造后动态绘制）
  const drawOctagon = (ox: number, oy: number, rad: number) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const px = ox + Math.cos(a) * rad;
      const py = oy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  drawOctagon(cx, cy, 62);
  ctx.fillStyle = '#0d0f17';
  ctx.fill();
  drawOctagon(cx, cy, 58);
  ctx.fillStyle = palette.daisFill;
  ctx.fill();
  ctx.strokeStyle = palette.daisTrim;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  drawOctagon(cx, cy, 48);
  ctx.strokeStyle = 'rgba(255, 220, 140, 0.2)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 6. 吸血鬼幸存者氛围中心微亮 + 四周暗角压暗（让角色与弹幕高对比跳出）
  const vignette = ctx.createRadialGradient(cx, cy, 90, cx, cy, 485);
  vignette.addColorStop(0, 'rgba(255, 210, 140, 0.05)');
  vignette.addColorStop(0.55, 'rgba(0, 0, 0, 0.05)');
  vignette.addColorStop(1, palette.vignetteColor);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  return canvas;
}

export function drawArenaBackdrop(
  ctx: CanvasRenderingContext2D,
  theme: ThemePalette,
  animTime: number
): void {
  let cached = backdropCache.get(theme.id);
  if (!cached) {
    cached = bakeArenaBackdrop(theme);
    backdropCache.set(theme.id, cached);
  }
  ctx.drawImage(cached, LAYOUT.arenaLeft, LAYOUT.arenaTop);

  // 中军石坛四隅动态烽火铜盆（营造吸血鬼幸存者哥特火把氛围）
  const braziers = [
    { x: TENT_POS.x - 45, y: TENT_POS.y - 43 },
    { x: TENT_POS.x + 45, y: TENT_POS.y - 43 },
    { x: TENT_POS.x - 45, y: TENT_POS.y + 45 },
    { x: TENT_POS.x + 45, y: TENT_POS.y + 45 },
  ];

  for (let i = 0; i < braziers.length; i += 1) {
    const b = braziers[i];
    const flicker = 0.85 + 0.15 * Math.sin(animTime * 11 + i * 2.1);
    const lightR = 30 * flicker;

    // 地面暖色火光池
    const glow = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, lightR);
    glow.addColorStop(0, 'rgba(255, 168, 64, 0.24)');
    glow.addColorStop(0.6, 'rgba(235, 92, 34, 0.08)');
    glow.addColorStop(1, 'rgba(235, 92, 34, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(b.x, b.y, lightR, 0, Math.PI * 2);
    ctx.fill();

    // 像素铜盆底座
    ctx.fillStyle = '#090b12';
    ctx.fillRect(b.x - 5, b.y - 2, 10, 7);
    ctx.fillStyle = '#6b5030';
    ctx.fillRect(b.x - 4, b.y - 1, 8, 5);
    ctx.fillStyle = '#c4964c';
    ctx.fillRect(b.x - 4, b.y - 1, 8, 1.5);

    // 跳动像素火焰
    const flameH = Math.round(4 + Math.sin(animTime * 15 + i * 1.7) * 1.5);
    ctx.fillStyle = '#ff6a26';
    ctx.fillRect(b.x - 3, b.y - flameH - 1, 6, flameH);
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(b.x - 1.5, b.y - Math.max(2, flameH - 1), 3, Math.max(2, flameH - 1));
  }
}
