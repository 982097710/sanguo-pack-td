/**
 * 吸血鬼幸存者（Vampire Survivors）复古 16-bit 哥特像素风 UI 组件套件
 * - 经典双层鎏金倒角框 + 四角阶梯铆钉角花
 * - 标志性绿/红/蓝/金立体像素街机按钮（顶亮边 + 底暗台 + 2px 纯黑外描边）
 * - 带高光条与刻度线的经典血条 / 波次经验条
 * - 燕尾绯红战报锦带（Ribbon Header）与高对比描边投影文字
 */

import type { Rect } from './layout';

export const UI_FONT = '"PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
export const MONO_FONT = '"JetBrains Mono", "SF Mono", "Menlo", "Consolas", monospace';

export interface BevelButtonColors {
  top: string;
  bottom: string;
  hi: string;
  lo: string;
  border?: string;
  text: string;
}

export const VS_BUTTON_PRESETS: Readonly<Record<'green' | 'crimson' | 'blue' | 'gold' | 'slate' | 'disabled', BevelButtonColors>> = {
  green: {
    top: '#2fa84f',
    bottom: '#1c7834',
    hi: '#74f090',
    lo: '#0f471d',
    border: '#090b12',
    text: '#ffffff',
  },
  crimson: {
    top: '#cf343e',
    bottom: '#8a1720',
    hi: '#ff7a7a',
    lo: '#4a0910',
    border: '#090b12',
    text: '#fff8e3',
  },
  blue: {
    top: '#345294',
    bottom: '#203566',
    hi: '#7ca3f2',
    lo: '#111d3b',
    border: '#090b12',
    text: '#f5f8ff',
  },
  gold: {
    top: '#d99529',
    bottom: '#9e6212',
    hi: '#ffe38a',
    lo: '#593306',
    border: '#090b12',
    text: '#fffaf0',
  },
  slate: {
    top: '#2e3854',
    bottom: '#1c2236',
    hi: '#596994',
    lo: '#0f1320',
    border: '#090b12',
    text: '#d6def5',
  },
  disabled: {
    top: '#282c3a',
    bottom: '#1b1e29',
    hi: '#3c4257',
    lo: '#10121a',
    border: '#090b12',
    text: '#777f99',
  },
};

/**
 * 经典吸血鬼幸存者深蓝/玄铁鎏金哥特面板
 * 带外黑描边、双层金属倒角金边、四角金钉及内嵌渐层底色
 */
export function drawGothicPanel(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  opts: {
    bgTop: string;
    bgBottom: string;
    frameHi: string;
    frameMid: string;
    frameLo: string;
    outerStroke?: string;
    cornerStuds?: boolean;
    borderWidth?: number;
    innerShadow?: boolean;
  }
): void {
  const { x, y, w, h } = rect;
  const bw = opts.borderWidth ?? 3;
  const outer = opts.outerStroke ?? '#090b12';

  ctx.save();
  // 外层投影与纯黑像素轮廓
  ctx.fillStyle = outer;
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);

  // 金属外框底色
  ctx.fillStyle = opts.frameMid;
  ctx.fillRect(x, y, w, h);

  // 外框左上高光 + 右下暗面（3D 金属浮雕）
  ctx.fillStyle = opts.frameHi;
  ctx.fillRect(x, y, w, 2);
  ctx.fillRect(x, y, 2, h);
  ctx.fillStyle = opts.frameLo;
  ctx.fillRect(x, y + h - 2, w, 2);
  ctx.fillRect(x + w - 2, y, 2, h);

  // 内黑分割线
  const ix = x + bw;
  const iy = y + bw;
  const iw = Math.max(2, w - bw * 2);
  const ih = Math.max(2, h - bw * 2);
  ctx.fillStyle = outer;
  ctx.fillRect(ix - 1, iy - 1, iw + 2, ih + 2);

  // 面板内部渐变底色
  const grad = ctx.createLinearGradient(ix, iy, ix, iy + ih);
  grad.addColorStop(0, opts.bgTop);
  grad.addColorStop(1, opts.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(ix, iy, iw, ih);

  // 顶部极淡内发光 & 底部暗沉，增强纵深
  if (opts.innerShadow !== false) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(ix, iy, iw, 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(ix, iy + ih - 3, iw, 3);
  }

  // 吸血鬼幸存者标志性四角黄金铆钉角花
  if (opts.cornerStuds) {
    const s = 6;
    const drawCorner = (cx: number, cy: number) => {
      ctx.fillStyle = outer;
      ctx.fillRect(cx - 1, cy - 1, s + 2, s + 2);
      ctx.fillStyle = opts.frameMid;
      ctx.fillRect(cx, cy, s, s);
      ctx.fillStyle = opts.frameHi;
      ctx.fillRect(cx, cy, s - 1, 2);
      ctx.fillRect(cx, cy, 2, s - 1);
      ctx.fillStyle = opts.frameLo;
      ctx.fillRect(cx + 2, cy + s - 2, s - 2, 2);
      ctx.fillRect(cx + s - 2, cy + 2, 2, s - 2);
    };
    drawCorner(x - 1, y - 1);
    drawCorner(x + w - s + 1, y - 1);
    drawCorner(x - 1, y + h - s + 1);
    drawCorner(x + w - s + 1, y + h - s + 1);
  }
  ctx.restore();
}

/**
 * 凹陷暗槽框（用于吸血鬼幸存者武器槽、备战卡包格、节点小图标座、顶部数据格）
 */
export function drawInsetSlot(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  opts: {
    bg: string;
    border: string;
    highlight?: string;
    outerStroke?: string;
    activeGlow?: string;
  }
): void {
  const { x, y, w, h } = rect;
  ctx.save();
  if (opts.activeGlow) {
    ctx.fillStyle = opts.activeGlow;
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  }
  ctx.fillStyle = opts.outerStroke ?? '#090b12';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);

  ctx.fillStyle = opts.border;
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = opts.bg;
  ctx.fillRect(x + 2, y + 2, Math.max(1, w - 4), Math.max(1, h - 4));

  // 内凹顶部暗影与底边细亮
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(x + 2, y + 2, Math.max(1, w - 4), 2);
  if (opts.highlight) {
    ctx.fillStyle = opts.highlight;
    ctx.fillRect(x + 2, y + h - 3, Math.max(1, w - 4), 1);
  }
  ctx.restore();
}

/**
 * 吸血鬼幸存者经典立体像素按钮（绿 CONFIRM / 红 START / 金 NEXT / 蓝 TAB）
 */
export function drawBevelButton(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  colors: BevelButtonColors,
  opts: {
    goldTrim?: boolean;
    pulsePhase?: number;
    sheenPhase?: number;
  } = {}
): void {
  const { x, y, w, h } = rect;
  const border = colors.border ?? '#090b12';

  ctx.save();
  // 底部按钮投影
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillRect(x, y + 3, w, h);

  // 黑色像素外框
  ctx.fillStyle = border;
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);

  // 可选鎏金细外镶边（主 CTA 与激活状态）
  let bx = x;
  let by = y;
  let bw = w;
  let bh = h;
  if (opts.goldTrim) {
    ctx.fillStyle = '#e6b84c';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#fff0a8';
    ctx.fillRect(x, y, w, 1.5);
    ctx.fillStyle = '#8c5a14';
    ctx.fillRect(x, y + h - 1.5, w, 1.5);
    bx += 2;
    by += 2;
    bw -= 4;
    bh -= 4;
    ctx.fillStyle = border;
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  }

  // 主渐变填充
  const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
  grad.addColorStop(0, colors.top);
  grad.addColorStop(1, colors.bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(bx, by, bw, bh);

  // 3D 顶左高光与底右厚台
  ctx.fillStyle = colors.hi;
  ctx.fillRect(bx, by, bw, 3);
  ctx.fillRect(bx, by, 2, bh - 2);
  ctx.fillStyle = colors.lo;
  ctx.fillRect(bx, by + bh - 4, bw, 4);
  ctx.fillRect(bx + bw - 2, by + 2, 2, bh - 2);

  // 流光扫过效果（用于重点主 CTA）
  if (opts.sheenPhase !== undefined) {
    const t = opts.sheenPhase % 1;
    if (t < 0.35) {
      const p = t / 0.35;
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, by, bw, bh);
      ctx.clip();
      const sx = bx - 40 + (bw + 80) * p;
      const sheen = ctx.createLinearGradient(sx, by, sx + 36, by + bh);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
      sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.24)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.beginPath();
      ctx.moveTo(sx, by);
      ctx.lineTo(sx + 28, by);
      ctx.lineTo(sx + 8, by + bh);
      ctx.lineTo(sx - 20, by + bh);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // 呼吸高亮外框（可选）
  if (opts.pulsePhase !== undefined) {
    const a = 0.28 + 0.35 * Math.sin(opts.pulsePhase);
    ctx.strokeStyle = `rgba(255, 232, 128, ${a})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
  }
  ctx.restore();
}

/**
 * 经典吸血鬼幸存者风格像素进度条 / 血条（带高光带、延迟扣血白条与可选刻度）
 */
export function drawPixelBar(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  ratio: number,
  opts: {
    track: string;
    fill: string;
    fillHi?: string;
    border?: string;
    trailRatio?: number;
    segments?: number;
    frameColor?: string;
  }
): void {
  const { x, y, w, h } = rect;
  const clamped = Math.max(0, Math.min(1, ratio));
  const border = opts.border ?? '#090b12';

  ctx.save();
  if (opts.frameColor) {
    ctx.fillStyle = border;
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = opts.frameColor;
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  } else {
    ctx.fillStyle = border;
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  }

  // 暗槽底
  ctx.fillStyle = opts.track;
  ctx.fillRect(x, y, w, h);

  // 延迟扣血白/黄缓冲条（game-feel 受击反馈）
  if (opts.trailRatio !== undefined && opts.trailRatio > clamped) {
    const tw = Math.ceil(w * Math.min(1, opts.trailRatio));
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(x, y, tw, h);
  }

  // 主填充条
  if (clamped > 0) {
    const fw = Math.max(2, Math.round(w * clamped));
    ctx.fillStyle = opts.fill;
    ctx.fillRect(x, y, fw, h);
    if (h >= 5) {
      ctx.fillStyle = opts.fillHi ?? 'rgba(255, 255, 255, 0.32)';
      ctx.fillRect(x, y, fw, Math.max(1, Math.floor(h * 0.32)));
    }
  }

  // 刻度分割线（Boss 血条 / 顶栏 EXP 波次条）
  if (opts.segments && opts.segments > 1) {
    ctx.fillStyle = 'rgba(9, 11, 18, 0.45)';
    for (let i = 1; i < opts.segments; i += 1) {
      const sx = Math.round(x + (w * i) / opts.segments);
      ctx.fillRect(sx, y, 1, h);
    }
  }
  ctx.restore();
}

/**
 * 吸血鬼幸存者风格绯红鎏金燕尾锦带标题条
 */
export function drawRibbonBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    bgTop: string;
    bgBottom: string;
    gold: string;
    goldHi: string;
  }
): void {
  ctx.save();
  const notch = 10;
  // 黑色像素阴影外框
  ctx.fillStyle = '#090b12';
  ctx.beginPath();
  ctx.moveTo(x - 2, y - 2);
  ctx.lineTo(x + w + 2, y - 2);
  ctx.lineTo(x + w - notch + 2, y + h / 2);
  ctx.lineTo(x + w + 2, y + h + 2);
  ctx.lineTo(x - 2, y + h + 2);
  ctx.lineTo(x + notch - 2, y + h / 2);
  ctx.closePath();
  ctx.fill();

  // 主锦带渐变
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, opts.bgTop);
  grad.addColorStop(1, opts.bgBottom);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - notch, y + h / 2);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + notch, y + h / 2);
  ctx.closePath();
  ctx.fill();

  // 上下金边
  ctx.fillStyle = opts.goldHi;
  ctx.fillRect(x + 2, y, w - 4, 2);
  ctx.fillStyle = opts.gold;
  ctx.fillRect(x + 2, y + h - 2, w - 4, 2);
  ctx.restore();
}

/**
 * 锐利街机投影文字（避免浅/暗背景下文字糊成一片）
 */
export function drawShadowText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: {
    font: string;
    color: string;
    align?: CanvasTextAlign;
    shadowColor?: string;
    shadowOffset?: number;
    outline?: boolean;
  }
): void {
  const offset = opts.shadowOffset ?? 1.5;
  ctx.save();
  ctx.font = opts.font;
  ctx.textAlign = opts.align ?? 'left';
  if (opts.outline) {
    ctx.strokeStyle = opts.shadowColor ?? '#090b12';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  } else {
    ctx.fillStyle = opts.shadowColor ?? 'rgba(8, 10, 18, 0.88)';
    ctx.fillText(text, x + offset, y + offset);
  }
  ctx.fillStyle = opts.color;
  ctx.fillText(text, x, y);
  ctx.restore();
}
