import {
  ARROW_TOWER_RADIUS,
  LAYOUT,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  SUPPLY_TOWER_RADIUS,
  TENT_POS,
  TENT_RADIUS,
} from '../core/constants';
import {
  getAllBranchProgress,
  getAllMissionStatus,
  getAllUpgradeStatus,
  getCollectionBonuses,
  getMaxUnlockedAscension,
  getMaxUnlockedChapter,
  getRelicLevel,
  hasUpgrade,
  isCardUnlocked,
  isPackUnlocked,
} from '../core/meta';
import { getActiveFactionSynergies } from '../core/combat';
import { getAscensionProfile } from '../data/ascension';
import { getChapterDef } from '../data/waves';
import { getDecreeDef } from '../data/decrees';
import { getRelicRefineCost, MAX_RELIC_LEVEL, RELICS } from '../data/relics';
import { getBaseCardPower } from '../core/pack';
import type {
  ArrowTowerState,
  CardRarity,
  EnemyEntity,
  Faction,
  GameState,
  MapPackEntity,
  PackTier,
  Projectile,
  SkillDropEntity,
  UnitEntity,
} from '../core/types';
import { COLLECTIBLE_CARDS } from '../data/cards';
import { getPackDef, PACKS } from '../data/packs';
import { getSkillDropDef } from '../data/skills';
import {
  getBranchNodes,
  getUpgradeNodeDef,
  UPGRADE_BRANCHES,
  UPGRADE_BRANCH_MAP,
  UPGRADE_NODES,
} from '../data/tech';
import { drawArenaBackdrop } from './arenaBackdrop';
import {
  getBranchNodeRect,
  getCollectionCardRect,
  getQueuedMiniPackRect,
  getRelicRefineBtnRect,
  getRelicSlotRect,
  TREE_BRANCH_TABS,
  TREE_GROUP_LABELS,
  TREE_VIEW_RECT,
  UI_RECTS,
  type Rect,
  type UiViewState,
} from './layout';
import { drawPackSprite, drawPixelIcon, drawPixelSprite, getBranchIconId } from './sprites';
import {
  drawPixelArcBand,
  drawPixelExplosion,
  drawPixelLightningBolt,
  drawPixelLine,
  drawPixelOctagonRing,
  drawPixelStamp,
} from './pixelVfx';
import { THEME_MAP, THEMES, type ThemePalette } from './themes';
import {
  drawBevelButton,
  drawGothicPanel,
  drawInsetSlot,
  drawPixelBar,
  drawRibbonBanner,
  drawShadowText,
  MONO_FONT,
  UI_FONT,
  VS_BUTTON_PRESETS,
} from './uiPrimitives';
import type { VfxManager } from './vfx';

interface EntityAnimState {
  prevX: number;
  prevY: number;
  facing: 1 | -1;
  walkCycle: number;
  moving: boolean;
  prevAttackCd: number;
  lungeTimer: number;
  hpTrail: number;
}

const FACTION_RING: Record<Faction, string> = {
  wei: '#5690f5',
  shu: '#4cd985',
  wu: '#ff6454',
  qun: '#f2b844',
  neutral: '#b8c4d9',
};

const PACK_TIER_STYLE: Record<
  PackTier,
  { border: string; glow: string; beam: string; tag: string; chipBg: string }
> = {
  militia: {
    border: '#e5b86e',
    glow: 'rgba(229, 184, 110, 0.52)',
    beam: 'rgba(229, 184, 110, 0.14)',
    tag: '乡勇',
    chipBg: '#2e2217',
  },
  elite: {
    border: '#76c8ff',
    glow: 'rgba(104, 194, 255, 0.6)',
    beam: 'rgba(104, 194, 255, 0.18)',
    tag: '精锐',
    chipBg: '#162942',
  },
  legend: {
    border: '#ffd84d',
    glow: 'rgba(255, 212, 72, 0.72)',
    beam: 'rgba(255, 216, 84, 0.24)',
    tag: '无双',
    chipBg: '#3d171c',
  },
};

function formatClock(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function wrapLinesByWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  if (ctx.measureText(text).width <= maxWidth) return [text];
  // 按不可拆分语义片段切分，避免把 "15%" / "+20%" / "15s➔11s" 断成孤字
  const tokens = text.match(/[+-]?\d+(?:\.\d+)?[%倍秒s令★]*|[\u2190-\u27bf]|./gu) ?? [...text];
  const lines: string[] = [];
  let current = '';
  for (const tk of tokens) {
    const next = current + tk;
    if (ctx.measureText(next).width > maxWidth && current.length > 0) {
      lines.push(current.trim());
      if (lines.length >= maxLines) break;
      current = tk;
    } else {
      current = next;
    }
  }
  if (lines.length < maxLines && current.trim().length > 0) {
    lines.push(current.trim());
  }
  return lines;
}

function fitTextToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function drawPaletteGems(ctx: CanvasRenderingContext2D, cx: number, cy: number, theme: ThemePalette): void {
  const gems = [
    { dx: -6, dy: -4, c: theme.swatch[0] },
    { dx: 3, dy: -4, c: theme.swatch[1] },
    { dx: -1.5, dy: 2.5, c: theme.swatch[2] },
  ];
  for (const g of gems) {
    ctx.fillStyle = '#090b12';
    ctx.fillRect(Math.round(cx + g.dx - 1), Math.round(cy + g.dy - 1), 8, 8);
    ctx.fillStyle = g.c;
    ctx.fillRect(Math.round(cx + g.dx), Math.round(cy + g.dy), 6, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(Math.round(cx + g.dx), Math.round(cy + g.dy), 2, 2);
  }
}

/**
 * 吸血鬼幸存者（Vampire Survivors）暗黑哥特像素风 9:16 竖屏渲染器
 * - 单位 / 敌军 / 建筑 / 卡包：全量 16-bit 像素精灵 + 双帧动作 + 朝向翻转 + 攻击前冲 + 受击白影
 * - 单位微 UI：像素边框血条 + 延迟白条 + 英雄/闪卡地阵光环 + 减速冰霜/灼烧火焰可视化
 * - 页面 UI：双层鎏金倒角面板 + 顶栏全宽波次条 + 左上角实时兵种方格 + 绿/红经典立体按钮
 */
export class GameRenderer {
  private animTime = 0;
  private entityAnims = new Map<number, EntityAnimState>();
  private tentHpTrail = 1;

  public render(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    vfx: VfxManager,
    ui: UiViewState,
    isMuted: boolean,
    realDt: number
  ): void {
    this.animTime += realDt;
    this.syncEntityAnimations(state, realDt);
    const theme = THEME_MAP[ui.themeId];

    ctx.save();
    const shake = vfx.getShakeOffset();
    if (shake.x !== 0 || shake.y !== 0) {
      ctx.translate(shake.x, shake.y);
    }

    ctx.fillStyle = theme.canvasBg;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    this.drawArena(ctx, state, vfx, theme);
    this.drawTopHud(ctx, state, isMuted, theme);
    this.drawVfxOverlay(ctx, vfx);

    if (state.phase === 'settled') {
      this.drawSettlementOverlay(ctx, state, ui, vfx, theme);
      this.drawUiVfxOverlay(ctx, vfx);
    } else if (state.phase === 'playing' && state.pendingEndlessPrompt) {
      this.drawEndlessPromptModal(ctx, state, theme);
    } else if (state.phase === 'playing' && state.pendingDecreeChoices) {
      this.drawDecreeChoiceModal(ctx, state, theme);
    }

    if (ui.themePickerOpen) {
      this.drawThemePickerPopover(ctx, ui, theme);
    }

    ctx.restore();
  }

  private syncEntityAnimations(state: GameState, dt: number): void {
    const aliveIds = new Set<number>();

    const tentRatio = state.tentMaxHp > 0 ? Math.max(0, state.tentHp / state.tentMaxHp) : 0;
    if (tentRatio > this.tentHpTrail) {
      this.tentHpTrail = tentRatio;
    } else {
      this.tentHpTrail = Math.max(tentRatio, this.tentHpTrail - dt * 0.45);
    }

    const updateEntity = (
      id: number,
      x: number,
      y: number,
      hp: number,
      maxHp: number,
      attackCd: number,
      defaultFacing: 1 | -1
    ) => {
      aliveIds.add(id);
      const hpRatio = maxHp > 0 ? Math.max(0, hp / maxHp) : 0;
      let anim = this.entityAnims.get(id);
      if (!anim) {
        anim = {
          prevX: x,
          prevY: y,
          facing: defaultFacing,
          walkCycle: (id * 0.73) % (Math.PI * 2),
          moving: false,
          prevAttackCd: attackCd,
          lungeTimer: 0,
          hpTrail: hpRatio,
        };
        this.entityAnims.set(id, anim);
        return;
      }

      const dx = x - anim.prevX;
      const dy = y - anim.prevY;
      const dist = Math.hypot(dx, dy);
      anim.moving = dist > 0.25;
      if (Math.abs(dx) > 0.25) {
        anim.facing = dx > 0 ? 1 : -1;
      }
      if (anim.moving) {
        anim.walkCycle += dt * 11;
      } else {
        anim.walkCycle += dt * 2.8;
      }

      // 冷却重新拉高视为刚出招，触发短促前冲/弹跳感
      if (attackCd > anim.prevAttackCd + 0.15) {
        anim.lungeTimer = 0.15;
      } else if (anim.lungeTimer > 0) {
        anim.lungeTimer = Math.max(0, anim.lungeTimer - dt);
      }

      if (hpRatio > anim.hpTrail) {
        anim.hpTrail = hpRatio;
      } else {
        anim.hpTrail = Math.max(hpRatio, anim.hpTrail - dt * 0.9);
      }

      anim.prevX = x;
      anim.prevY = y;
      anim.prevAttackCd = attackCd;
    };

    for (const u of state.units) {
      updateEntity(u.id, u.x, u.y, u.hp, u.maxHp, u.attackCooldown, u.x >= TENT_POS.x ? 1 : -1);
    }
    for (const e of state.enemies) {
      updateEntity(e.id, e.x, e.y, e.hp, e.maxHp, e.attackCooldown, e.x <= TENT_POS.x ? 1 : -1);
    }

    for (const key of this.entityAnims.keys()) {
      if (!aliveIds.has(key)) this.entityAnims.delete(key);
    }
  }

  // ==================== 顶部战斗 HUD（吸血鬼幸存者风格） ====================

  private drawTopHud(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    isMuted: boolean,
    theme: ThemePalette
  ): void {
    // 1. 顶部主底栏
    const grad = ctx.createLinearGradient(0, 9, 0, LAYOUT.hudBottom);
    grad.addColorStop(0, theme.hudTop);
    grad.addColorStop(1, theme.hudBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 9, LOGICAL_WIDTH, LAYOUT.hudBottom - 9);

    // 底部鎏金镶边 + 暗黑分界线
    ctx.fillStyle = theme.panelBorderHi;
    ctx.fillRect(0, LAYOUT.hudBottom - 3, LOGICAL_WIDTH, 1);
    ctx.fillStyle = theme.hudBorder;
    ctx.fillRect(0, LAYOUT.hudBottom - 2, LOGICAL_WIDTH, 2);
    ctx.fillStyle = '#090b12';
    ctx.fillRect(0, LAYOUT.hudBottom, LOGICAL_WIDTH, 2);

    // 2. 吸血鬼幸存者标志性最顶缘全宽波次进度条（EXP 风格）
    const progRatio =
      state.wave.totalToSpawn > 0
        ? Math.min(1, state.wave.killedInWave / state.wave.totalToSpawn)
        : 0;
    const bossPulse = 0.5 + 0.5 * Math.sin(this.animTime * 8);
    drawPixelBar(ctx, { x: 0, y: 0, w: LOGICAL_WIDTH, h: 9 }, progRatio, {
      track: '#0a0e1c',
      fill: state.wave.isBossWave
        ? bossPulse > 0.5
          ? '#eb384a'
          : '#ff7042'
        : '#357ef5',
      fillHi: state.wave.isBossWave ? '#ffd670' : '#94d0ff',
      border: '#090b12',
      segments: 10,
    });

    // 3. 左：主帐护盾与生命槽（x: 8..120）
    const hpBox: Rect = { x: 8, y: 14, w: 112, h: 42 };
    drawInsetSlot(ctx, hpBox, {
      bg: theme.hudPillBg,
      border: state.tentHitFlash > 0 ? '#ff6b6b' : theme.hudPillStroke,
      highlight: 'rgba(255,255,255,0.06)',
    });
    drawPixelIcon(ctx, 'shield_hud', hpBox.x + 14, hpBox.y + 14, 14);
    drawShadowText(ctx, '主帐', hpBox.x + 25, hpBox.y + 18, {
      font: `bold 11.5px ${UI_FONT}`,
      color: theme.textSecondary,
    });
    const hpRatio = state.tentMaxHp > 0 ? Math.max(0, state.tentHp / state.tentMaxHp) : 0;
    drawShadowText(ctx, `${Math.ceil(state.tentHp)}`, hpBox.x + hpBox.w - 7, hpBox.y + 18, {
      font: `bold 12.5px ${MONO_FONT}`,
      color: hpRatio > 0.35 ? '#fff2cc' : '#ff6b6b',
      align: 'right',
    });
    drawPixelBar(ctx, { x: hpBox.x + 7, y: hpBox.y + 26, w: hpBox.w - 14, h: 9 }, hpRatio, {
      track: '#1c0c12',
      fill: hpRatio > 0.35 ? '#d93240' : '#ff2424',
      fillHi: '#ff8a8a',
      trailRatio: this.tentHpTrail,
      segments: 4,
    });

    // 4. 中：大号计时器 + 章节波次徽标（x: 124..208）
    const clockBox: Rect = { x: 124, y: 14, w: 84, h: 42 };
    drawInsetSlot(ctx, clockBox, {
      bg: theme.hudPillBg,
      border: state.wave.isBossWave ? '#ff6675' : theme.hudBorder,
      highlight: 'rgba(255,232,160,0.12)',
    });
    drawShadowText(ctx, formatClock(state.elapsed), clockBox.x + clockBox.w / 2, clockBox.y + 21, {
      font: `bold 17px ${MONO_FONT}`,
      color: '#ffffff',
      align: 'center',
      outline: true,
    });
    drawShadowText(
      ctx,
      state.wave.isBossWave
        ? `★第${state.wave.chapterId}章 BOSS★`
        : `第${state.wave.chapterId}章 ${state.wave.waveNumber}/${state.wave.totalWavesInChapter}`,
      clockBox.x + clockBox.w / 2,
      clockBox.y + 37,
      {
        font: `bold 10px ${UI_FONT}`,
        color: state.wave.isBossWave ? '#ff7078' : theme.textAccent,
        align: 'center',
      }
    );

    // 5. 中右：金币与击杀数面板（x: 212..294）
    const resBox: Rect = { x: 212, y: 14, w: 82, h: 42 };
    drawInsetSlot(ctx, resBox, {
      bg: theme.hudPillBg,
      border: theme.hudPillStroke,
      highlight: 'rgba(255,255,255,0.06)',
    });
    drawPixelIcon(ctx, 'coin', resBox.x + 13, resBox.y + 13, 12);
    const totalGoldNow = state.save.gold + state.runGold;
    drawShadowText(ctx, `${totalGoldNow}`, resBox.x + resBox.w - 6, resBox.y + 17, {
      font: `bold 12.5px ${MONO_FONT}`,
      color: theme.textAccent,
      align: 'right',
    });
    drawPixelIcon(ctx, 'skull', resBox.x + 13, resBox.y + 30, 12);
    drawShadowText(ctx, `${state.kills}`, resBox.x + resBox.w - 6, resBox.y + 34, {
      font: `bold 12.5px ${MONO_FONT}`,
      color: '#e8eefc',
      align: 'right',
    });

    // 6. 驿台空投充能小格（x: 298..350）
    const towerBox: Rect = { x: 298, y: 14, w: 52, h: 42 };
    if (state.supplyTower.unlocked) {
      const towerProg =
        1 - Math.max(0, Math.min(1, state.supplyTower.timer / Math.max(1, state.supplyTower.interval)));
      drawInsetSlot(ctx, towerBox, {
        bg: theme.hudPillBg,
        border: theme.towerRingFill,
        highlight: 'rgba(110,235,255,0.12)',
      });
      drawPixelIcon(ctx, 'tower_hud', towerBox.x + 11, towerBox.y + 15, 11);
      drawShadowText(
        ctx,
        `${Math.ceil(state.supplyTower.timer)}s`,
        towerBox.x + towerBox.w - 5,
        towerBox.y + 19,
        {
          font: `bold 11px ${MONO_FONT}`,
          color: '#8ff2ff',
          align: 'right',
        }
      );
      drawPixelBar(ctx, { x: towerBox.x + 5, y: towerBox.y + 29, w: towerBox.w - 10, h: 6 }, towerProg, {
        track: '#0e1d26',
        fill: theme.towerRingFill,
        fillHi: '#d4fcff',
      });
    } else {
      drawInsetSlot(ctx, towerBox, {
        bg: '#121521',
        border: '#343c54',
      });
      drawPixelIcon(ctx, 'lock', towerBox.x + 11, towerBox.y + 15, 11);
      drawShadowText(ctx, '驿台', towerBox.x + towerBox.w - 5, towerBox.y + 19, {
        font: `bold 10px ${UI_FONT}`,
        color: '#6e7794',
        align: 'right',
      });
      drawShadowText(ctx, '未解锁', towerBox.x + towerBox.w / 2, towerBox.y + 35, {
        font: `bold 9.5px ${UI_FONT}`,
        color: '#58607a',
        align: 'center',
      });
    }

    // 7. 右侧 4 枚工具按钮：鸣金收兵(撤) / 倍速(1x-3x) / 静音 / 主题
    drawBevelButton(ctx, UI_RECTS.retreatBtn, VS_BUTTON_PRESETS.crimson);
    drawShadowText(
      ctx,
      '撤',
      UI_RECTS.retreatBtn.x + UI_RECTS.retreatBtn.w / 2,
      UI_RECTS.retreatBtn.y + 26,
      {
        font: `bold 14px ${UI_FONT}`,
        color: '#fff6e0',
        align: 'center',
      }
    );

    const isFast = state.speedMultiplier > 1;
    drawBevelButton(
      ctx,
      UI_RECTS.speedBtn,
      isFast ? VS_BUTTON_PRESETS.gold : VS_BUTTON_PRESETS.slate,
      { goldTrim: isFast }
    );
    drawShadowText(
      ctx,
      `${state.speedMultiplier}x`,
      UI_RECTS.speedBtn.x + UI_RECTS.speedBtn.w / 2,
      UI_RECTS.speedBtn.y + 26,
      {
        font: `bold 13.5px ${MONO_FONT}`,
        color: isFast ? '#fffdf0' : '#d6def5',
        align: 'center',
      }
    );

    drawBevelButton(
      ctx,
      UI_RECTS.muteBtn,
      isMuted ? VS_BUTTON_PRESETS.crimson : VS_BUTTON_PRESETS.slate
    );
    drawPixelIcon(
      ctx,
      isMuted ? 'sound_off' : 'sound_on',
      UI_RECTS.muteBtn.x + UI_RECTS.muteBtn.w / 2,
      UI_RECTS.muteBtn.y + UI_RECTS.muteBtn.h / 2,
      16
    );

    drawBevelButton(ctx, UI_RECTS.themeBtn, VS_BUTTON_PRESETS.slate, { goldTrim: true });
    drawPaletteGems(
      ctx,
      UI_RECTS.themeBtn.x + UI_RECTS.themeBtn.w / 2,
      UI_RECTS.themeBtn.y + UI_RECTS.themeBtn.h / 2,
      theme
    );
  }

  // ==================== 战场主画面 ====================

  private drawArena(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    vfx: VfxManager,
    theme: ThemePalette
  ): void {
    const area = UI_RECTS.arenaArea;

    // 战场外框鎏金哥特边框
    ctx.save();
    ctx.fillStyle = '#090b12';
    ctx.fillRect(area.x - 3, area.y - 3, area.w + 6, area.h + 6);
    ctx.fillStyle = theme.arenaBorder;
    ctx.fillRect(area.x - 2, area.y - 2, area.w + 4, area.h + 4);
    ctx.fillStyle = '#090b12';
    ctx.fillRect(area.x - 1, area.y - 1, area.w + 2, area.h + 2);

    ctx.beginPath();
    ctx.rect(area.x, area.y, area.w, area.h);
    ctx.clip();

    // 1. 预烘焙青石古道瓦片底图 + 动态烽火铜盆
    drawArenaBackdrop(ctx, theme, this.animTime);

    // 1.5 已解锁额外建筑（军需驿台 / 独立防御箭塔）的石桥与石基
    this.drawUnlockedBuildingFoundations(ctx, state, theme);

    // 2. 地面法术域（火烧连营 / 八卦雷阵）
    this.drawGroundZones(ctx, state);

    // 3. 张角 Boss 落雷预警魔法阵
    for (const warn of state.warnings) {
      const progress = 1 - warn.remaining / Math.max(0.05, warn.duration);
      ctx.save();
      ctx.fillStyle = 'rgba(176, 40, 224, 0.16)';
      ctx.beginPath();
      ctx.arc(warn.x, warn.y, warn.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 52, 98, 0.34)';
      ctx.beginPath();
      ctx.arc(warn.x, warn.y, warn.radius * progress, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#e86bff';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(warn.x, warn.y, warn.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 中心十字落雷准星
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(warn.x - 10, warn.y);
      ctx.lineTo(warn.x + 10, warn.y);
      ctx.moveTo(warn.x, warn.y - 10);
      ctx.lineTo(warn.x, warn.y + 10);
      ctx.stroke();
      ctx.restore();
    }

    // 4. 主公中军大帐 & 已解锁额外建筑（军需驿台 / 独立防御箭塔）参与 Y 轴排序
    type DrawItem = { y: number; draw: () => void };
    const drawables: DrawItem[] = [
      { y: TENT_POS.y, draw: () => this.drawCenterTent(ctx, state, theme) },
    ];
    if (state.supplyTower.unlocked) {
      drawables.push({
        y: state.supplyTower.y,
        draw: () => this.drawLinkedSupplyTower(ctx, state, theme),
      });
    }
    for (const arrowTower of state.arrowTowers) {
      drawables.push({
        y: arrowTower.y,
        draw: () => this.drawArrowTower(ctx, arrowTower),
      });
    }
    for (const unit of state.units) {
      drawables.push({ y: unit.y, draw: () => this.drawUnit(ctx, unit, vfx) });
    }
    for (const enemy of state.enemies) {
      drawables.push({ y: enemy.y, draw: () => this.drawEnemy(ctx, enemy, vfx) });
    }
    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) item.draw();

    // 5. 地图空投虎符卡包
    state.mapPacks.forEach((pack, idx) => {
      const showVisualGuide = state.packsOpened === 0 && idx === 0;
      this.drawMapPack(ctx, pack, showVisualGuide);
    });

    // 5.5 战场掉落的多样化主动计策卷轴（点击或划过立即触发）
    for (const drop of state.skillDrops) {
      this.drawSkillDrop(ctx, drop);
    }

    // 6. 有方向的箭矢 / 暴击金矢 / 冰霜矢 / 妖术弹
    for (const proj of state.projectiles) {
      this.drawProjectile(ctx, proj);
    }

    // 7. 战场掉落像素铜钱（含闪卡额外金币星辉）
    for (const coin of state.pickups) {
      const bob = Math.sin(this.animTime * 9 + coin.id) * 1.6;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(coin.x, coin.y + 6, 5.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      if (coin.isFoilBonus) {
        ctx.fillStyle = 'rgba(255, 232, 110, 0.35)';
        ctx.beginPath();
        ctx.arc(coin.x, coin.y + bob, 9.5, 0, Math.PI * 2);
        ctx.fill();
      }
      drawPixelIcon(ctx, 'coin', coin.x, coin.y + bob, coin.isFoilBonus ? 14 : 11);
    }

    // 8. 战场内特效（刀光、冲击环、天雷）
    this.drawArenaVfx(ctx, vfx);

    // 9. 吸血鬼幸存者标志性左上角实时军阵小方格（展示场上已部署兵种与数量/星级）
    this.drawBattleRosterStrip(ctx, state, theme);

    // 10. 单一紧凑 Boss 哥特血条（位于兵种小格下方 y: 112..142，卡包/卷轴生成区严格避让在 y >= 176 以下）
    const boss = state.enemies.find((e) => e.isBoss && e.hp > 0);
    if (boss) {
      const bx = 70;
      const by = area.y + 42;
      const bw = 400;
      drawGothicPanel(
        ctx,
        { x: bx, y: by, w: bw, h: 30 },
        {
          bgTop: '#240f24',
          bgBottom: '#140817',
          frameHi: '#ffe680',
          frameMid: '#d99e38',
          frameLo: '#6e430f',
          borderWidth: 2,
          cornerStuds: true,
        }
      );
      const ratio = boss.maxHp > 0 ? Math.max(0, boss.hp / boss.maxHp) : 0;
      drawPixelBar(ctx, { x: bx + 28, y: by + 16, w: bw - 36, h: 9 }, ratio, {
        track: '#1c0a1c',
        fill: '#d6296b',
        fillHi: '#ff87b8',
        segments: 10,
      });
      drawPixelIcon(ctx, 'skull', bx + 15, by + 15, 14);
      drawShadowText(ctx, `第${state.wave.roundNumber}轮 · ${boss.name}`, bx + 30, by + 13, {
        font: `bold 11.5px ${UI_FONT}`,
        color: '#ffe073',
      });
      drawShadowText(ctx, `${Math.ceil(boss.hp)} / ${boss.maxHp}`, bx + bw - 10, by + 13, {
        font: `bold 11px ${MONO_FONT}`,
        color: '#fff5e0',
        align: 'right',
      });
    }

    // 11. 吸血鬼幸存者燕尾绯红波次横幅
    if (vfx.banner) {
      const b = vfx.banner;
      const fade =
        b.age < 0.16
          ? b.age / 0.16
          : b.age > b.duration - 0.28
            ? Math.max(0, (b.duration - b.age) / 0.28)
            : 1;
      const slideY = b.age < 0.16 ? (1 - b.age / 0.16) * -10 : 0;
      ctx.save();
      ctx.globalAlpha = fade;
      const by = (boss ? area.y + 84 : area.y + 46) + slideY;
      const bw = 380;
      const bx = (LOGICAL_WIDTH - bw) / 2;
      drawRibbonBanner(ctx, bx, by, bw, 38, {
        bgTop: b.isBoss ? '#bd1f36' : theme.panelBg,
        bgBottom: b.isBoss ? '#660c1a' : theme.panelBgBottom,
        gold: b.isBoss ? '#ffd44d' : theme.panelBorder,
        goldHi: '#fff2b0',
      });
      drawShadowText(ctx, b.title, LOGICAL_WIDTH / 2, by + 25, {
        font: `bold 17px ${UI_FONT}`,
        color: b.isBoss ? '#ffe875' : '#fff6dc',
        align: 'center',
        outline: true,
      });
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * 吸血鬼幸存者标志性左上角装备/兵种方格栏：半透明展示当前场上已上阵兵种与数量/星级
   */
  private drawBattleRosterStrip(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    theme: ThemePalette
  ): void {
    if (state.units.length === 0) return;

    const grouped = new Map<
      string,
      { cardId: string; count: number; maxStar: number; isHero: boolean; hasFoil: boolean }
    >();
    for (const u of state.units) {
      const prev = grouped.get(u.cardId);
      if (prev) {
        prev.count += 1;
        prev.maxStar = Math.max(prev.maxStar, u.star);
        prev.hasFoil = prev.hasFoil || u.isFoil;
      } else {
        grouped.set(u.cardId, {
          cardId: u.cardId,
          count: 1,
          maxStar: u.star,
          isHero: u.isHero,
          hasFoil: u.isFoil,
        });
      }
    }

    const entries = [...grouped.values()]
      .sort((a, b) => Number(b.isHero) - Number(a.isHero) || b.count - a.count)
      .slice(0, 8);

    const startX = LAYOUT.arenaLeft + 8;
    const startY = LAYOUT.arenaTop + 8;
    const slotSize = 28;
    const gap = 4;

    ctx.save();
    ctx.globalAlpha = 0.92;
    entries.forEach((entry, idx) => {
      const sx = startX + idx * (slotSize + gap);
      const rect: Rect = { x: sx, y: startY, w: slotSize, h: slotSize };
      drawInsetSlot(ctx, rect, {
        bg: 'rgba(14, 19, 34, 0.86)',
        border: entry.isHero || entry.hasFoil ? '#ffd452' : theme.cardBorder,
        highlight: 'rgba(255,255,255,0.08)',
      });
      drawPixelSprite(ctx, entry.cardId, sx + slotSize / 2, startY + slotSize / 2 + 1, {
        scale: entry.isHero ? 1.05 : 1.2,
        anchorY: 0.54,
      });

      // 右下角数量或星级微标
      const tag = entry.isHero ? `★${entry.maxStar}` : `${entry.count}`;
      drawShadowText(ctx, tag, sx + slotSize - 2, startY + slotSize - 2, {
        font: `bold 9.5px ${MONO_FONT}`,
        color: entry.isHero ? '#ffe055' : '#ffffff',
        align: 'right',
        outline: true,
      });
    });

    // 右侧小人口数标
    const popX = startX + entries.length * (slotSize + gap) + 4;
    drawShadowText(
      ctx,
      `${state.units.length}/${state.modifiers.maxFriendlyUnits}`,
      popX,
      startY + 18,
      {
        font: `bold 11px ${MONO_FONT}`,
        color: theme.textSecondary,
        outline: true,
      }
    );

    // V2-C 阵营战旗羁绊徽标行（激活蜀/群/魏战旗或已选军策时高亮显示）
    const syn = getActiveFactionSynergies(state);
    const pills: Array<{ text: string; bg: string; border: string; color: string }> = [];
    if (syn.shuTier > 0) {
      pills.push({
        text: `🚩蜀${syn.shuCount} · 攻速+${syn.shuTier === 2 ? 32 : 18}%`,
        bg: 'rgba(18, 66, 36, 0.9)',
        border: '#57eb87',
        color: '#a8ffca',
      });
    }
    if (syn.qunTier > 0) {
      pills.push({
        text: `🚩群${syn.qunCount} · 暴+${syn.qunTier === 2 ? 22 : 12}%`,
        bg: 'rgba(78, 18, 32, 0.9)',
        border: '#ff6b7a',
        color: '#ffc2ca',
      });
    }
    if (syn.weiTier > 0) {
      pills.push({
        text: `🚩魏${syn.weiCount} · 盾+${syn.weiTier === 2 ? 20 : 12}%`,
        bg: 'rgba(18, 44, 78, 0.9)',
        border: '#5ce1ff',
        color: '#b8f2ff',
      });
    }
    if (state.activeDecreeIds.length > 0) {
      pills.push({
        text: `📜军策×${state.activeDecreeIds.length}`,
        bg: 'rgba(66, 46, 14, 0.9)',
        border: '#ffd452',
        color: '#ffe994',
      });
    }
    if (state.ascensionTier > 0) {
      pills.push({
        text: `🔥天劫${state.ascensionTier}`,
        bg: 'rgba(84, 16, 22, 0.92)',
        border: '#ff5964',
        color: '#ffb3b8',
      });
    }
    if (state.endlessMode) {
      pills.push({
        text: `∞轮${state.endlessLoop}·W${state.totalWaveNumber}`,
        bg: 'rgba(62, 16, 84, 0.92)',
        border: '#e066ff',
        color: '#f2c2ff',
      });
    }
    if (pills.length > 0) {
      let px = startX;
      const py = startY + slotSize + 6;
      for (const pill of pills) {
        ctx.font = `bold 10.5px ${UI_FONT}`;
        const pw = Math.ceil(ctx.measureText(pill.text).width) + 12;
        if (px + pw > LAYOUT.arenaRight - 6) break;
        drawInsetSlot(ctx, { x: px, y: py, w: pw, h: 20 }, {
          bg: pill.bg,
          border: pill.border,
        });
        drawShadowText(ctx, pill.text, px + pw / 2, py + 14, {
          font: `bold 10.5px ${UI_FONT}`,
          color: pill.color,
          align: 'center',
        });
        px += pw + 4;
      }
    }
    ctx.restore();
  }

  private drawGroundZones(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const zone of state.zones) {
      const alpha = Math.min(1, zone.remaining / Math.max(0.2, zone.duration));
      if (zone.kind === 'poison') {
        const g = ctx.createRadialGradient(zone.x, zone.y, 6, zone.x, zone.y, zone.radius);
        g.addColorStop(0, `rgba(74, 214, 96, ${0.42 * alpha})`);
        g.addColorStop(0.7, `rgba(34, 130, 56, ${0.26 * alpha})`);
        g.addColorStop(1, 'rgba(20, 72, 34, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(126, 245, 107, ${0.78 * alpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(zone.x, zone.y, zone.radius * (0.95 + Math.sin(this.animTime * 9 + zone.id) * 0.04), 0, Math.PI * 2);
        ctx.stroke();
      } else if (zone.kind === 'fire') {
        const g = ctx.createRadialGradient(zone.x, zone.y, 8, zone.x, zone.y, zone.radius);
        g.addColorStop(
          0,
          zone.isFoil ? `rgba(255, 224, 92, ${0.46 * alpha})` : `rgba(255, 110, 32, ${0.44 * alpha})`
        );
        g.addColorStop(0.65, `rgba(214, 48, 22, ${0.26 * alpha})`);
        g.addColorStop(1, 'rgba(180, 28, 12, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = zone.isFoil
          ? `rgba(255, 212, 72, ${0.85 * alpha})`
          : `rgba(255, 126, 46, ${0.8 * alpha})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(
          zone.x,
          zone.y,
          zone.radius * (0.94 + Math.sin(this.animTime * 14 + zone.id) * 0.04),
          0,
          Math.PI * 2
        );
        ctx.stroke();

        // 跳动的像素火星舌
        for (let i = 0; i < 6; i += 1) {
          const a = (i * Math.PI) / 3 + this.animTime * 1.4 + zone.id;
          const dist = zone.radius * (0.35 + 0.35 * ((i * 37) % 10) / 10);
          const fx = Math.round(zone.x + Math.cos(a) * dist);
          const fy = Math.round(zone.y + Math.sin(a) * dist - ((this.animTime * 28 + i * 7) % 10));
          ctx.fillStyle = i % 2 === 0 ? `rgba(255, 224, 96, ${0.85 * alpha})` : `rgba(255, 98, 36, ${0.8 * alpha})`;
          ctx.fillRect(fx - 2, fy - 3, 4, 5);
        }
      } else {
        ctx.save();
        ctx.translate(zone.x, zone.y);
        ctx.rotate(this.animTime * 2.1);
        ctx.strokeStyle = `rgba(92, 224, 255, ${0.9 * alpha})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = (i * Math.PI) / 4;
          const px = Math.cos(a) * zone.radius;
          const py = Math.sin(a) * zone.radius;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = `rgba(68, 206, 245, ${0.18 * alpha})`;
        ctx.fill();

        // 内八卦刻度线
        ctx.strokeStyle = `rgba(204, 250, 255, ${0.65 * alpha})`;
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 8; i += 1) {
          const a = (i * Math.PI) / 4 + Math.PI / 8;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (zone.radius * 0.56), Math.sin(a) * (zone.radius * 0.56));
          ctx.lineTo(Math.cos(a) * (zone.radius * 0.8), Math.sin(a) * (zone.radius * 0.8));
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  private drawUnlockedBuildingFoundations(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    theme: ThemePalette
  ): void {
    const pads: Array<{ x: number; y: number; accent: string }> = [];
    if (state.supplyTower.unlocked) {
      pads.push({ x: state.supplyTower.x, y: state.supplyTower.y, accent: theme.towerRingFill });
    }
    for (const tower of state.arrowTowers) {
      pads.push({ x: tower.x, y: tower.y, accent: '#e0a94c' });
    }
    if (pads.length === 0) return;

    ctx.save();
    for (const pad of pads) {
      // 主城至建筑的石阶连桥
      ctx.strokeStyle = '#12151f';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(TENT_POS.x, TENT_POS.y);
      ctx.lineTo(pad.x, pad.y);
      ctx.stroke();

      ctx.strokeStyle = '#2c3140';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(TENT_POS.x, TENT_POS.y);
      ctx.lineTo(pad.x, pad.y);
      ctx.stroke();

      ctx.strokeStyle = pad.accent;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(TENT_POS.x, TENT_POS.y);
      ctx.lineTo(pad.x, pad.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // 圆形石基
      ctx.beginPath();
      ctx.arc(pad.x, pad.y + 4, 27, 0, Math.PI * 2);
      ctx.fillStyle = '#0d0f17';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(pad.x, pad.y + 4, 24, 0, Math.PI * 2);
      ctx.fillStyle = '#2c3140';
      ctx.fill();
      ctx.strokeStyle = pad.accent;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawArrowTower(ctx: CanvasRenderingContext2D, tower: ArrowTowerState): void {
    const r = ARROW_TOWER_RADIUS;
    const recoilY = tower.recoilTimer > 0 ? -(tower.recoilTimer / 0.14) * 3.5 : 0;

    ctx.save();
    // 地面淡金防卫圈
    ctx.strokeStyle = tower.shots >= 2 ? 'rgba(255, 214, 92, 0.35)' : 'rgba(224, 169, 76, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tower.x, tower.y + 4, r + 6, 0, Math.PI * 2);
    ctx.stroke();

    // 塔顶暖焰火光
    const glowR = 16 + Math.sin(this.animTime * 6 + tower.id) * 3;
    const g = ctx.createRadialGradient(tower.x, tower.y - 12, 2, tower.x, tower.y - 12, glowR);
    g.addColorStop(0, 'rgba(255, 185, 76, 0.42)');
    g.addColorStop(1, 'rgba(255, 185, 76, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(tower.x, tower.y - 12, glowR, 0, Math.PI * 2);
    ctx.fill();

    // 哥特像素独立箭塔精灵
    const frame = Math.floor(this.animTime * 4.5 + tower.id) % 2;
    drawPixelSprite(ctx, 'arrow_tower', tower.x, tower.y + 6 + recoilY, {
      scale: 2.15,
      frame,
      anchorY: 0.62,
    });

    drawShadowText(ctx, tower.shots >= 2 ? '连弩塔' : '箭塔', tower.x, tower.y + r + 16, {
      font: `bold 10.5px ${UI_FONT}`,
      color: tower.shots >= 2 ? '#ffe47a' : '#f2ca7e',
      align: 'center',
      outline: true,
    });
    ctx.restore();
  }

  private drawLinkedSupplyTower(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    theme: ThemePalette
  ): void {
    const tower = state.supplyTower;
    const prog = 1 - Math.max(0, Math.min(1, tower.timer / Math.max(1, tower.interval)));
    const r = SUPPLY_TOWER_RADIUS;

    ctx.save();
    // 地面充能进度环
    ctx.strokeStyle = theme.towerRingTrack;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(tower.x, tower.y + 4, r + 6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = theme.towerRingFill;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(tower.x, tower.y + 4, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
    ctx.stroke();

    // 塔顶青色脉冲微光（快出包时脉冲加速）
    const pulseSpeed = tower.timer < 3 ? 12 : 4;
    const glowR = 22 + Math.sin(this.animTime * pulseSpeed) * 4;
    const g = ctx.createRadialGradient(tower.x, tower.y - 16, 2, tower.x, tower.y - 16, glowR);
    g.addColorStop(0, 'rgba(102, 240, 255, 0.45)');
    g.addColorStop(1, 'rgba(102, 240, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(tower.x, tower.y - 16, glowR, 0, Math.PI * 2);
    ctx.fill();

    // 像素驿台精灵
    const frame = Math.floor(this.animTime * 4) % 2;
    drawPixelSprite(ctx, 'supply_tower', tower.x, tower.y + 6, {
      scale: 2.2,
      frame,
      anchorY: 0.62,
    });

    // 紧凑像素倒计时牌
    drawShadowText(ctx, `${Math.ceil(tower.timer)}s`, tower.x, tower.y + r + 17, {
      font: `bold 11px ${MONO_FONT}`,
      color: '#8cf5ff',
      align: 'center',
      outline: true,
    });
    ctx.restore();
  }

  private drawCenterTent(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    _theme: ThemePalette
  ): void {
    const { x, y } = TENT_POS;
    const r = TENT_RADIUS;
    const flashing = state.tentHitFlash > 0;
    const hpRatio = state.tentMaxHp > 0 ? Math.max(0, state.tentHp / state.tentMaxHp) : 0;

    ctx.save();
    // 地面厚重阴影
    ctx.fillStyle = 'rgba(6, 7, 14, 0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, r + 8, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();

    // 石坛边缘血量光环
    ctx.strokeStyle = 'rgba(20, 12, 16, 0.72)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y + 2, r + 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = hpRatio > 0.35 ? '#e03c48' : '#ff2424';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y + 2, r + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
    ctx.stroke();

    // 像素主公中军帅堡（双帧旗帜飘扬 + 受击闪白）
    const frame = Math.floor(this.animTime * 4.5) % 2;
    drawPixelSprite(ctx, 'center_tent', x, y + 8, {
      scale: 2.7,
      frame,
      flash: flashing,
      anchorY: 0.58,
    });

    // 帅堡底部居中像素血条
    drawPixelBar(ctx, { x: x - 32, y: y + r + 8, w: 64, h: 6 }, hpRatio, {
      track: '#1c0b10',
      fill: hpRatio > 0.35 ? '#e03c48' : '#ff2424',
      fillHi: '#ff9494',
      trailRatio: this.tentHpTrail,
      frameColor: '#d9a84a',
    });
    ctx.restore();
  }

  private drawMapPack(
    ctx: CanvasRenderingContext2D,
    pack: MapPackEntity,
    showVisualGuide: boolean
  ): void {
    const style = PACK_TIER_STYLE[pack.tier];
    const easeDrop = 1 - Math.pow(1 - pack.dropProgress, 3);
    const liftY = (1 - easeDrop) * 95;
    const bob = pack.dropProgress >= 1 ? Math.sin(this.animTime * 5.2 + pack.id) * 2.8 : 0;
    const shakeX =
      pack.shakeTimer > 0 ? Math.sin(this.animTime * 75) * 5 * (pack.shakeTimer / 0.16) : 0;
    const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 6 + pack.id);

    ctx.save();
    // 地面投影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(
      pack.x,
      pack.y + 20,
      20 * (0.5 + 0.5 * easeDrop),
      7.5 * (0.5 + 0.5 * easeDrop),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // 吸血鬼幸存者宝箱级光柱（无双/精锐落地后自带氛围光柱）
    if (pack.dropProgress >= 1) {
      if (pack.tier === 'legend' || pack.tier === 'elite') {
        const beamH = pack.tier === 'legend' ? 76 : 48;
        const beamGrad = ctx.createLinearGradient(pack.x, pack.y - beamH, pack.x, pack.y + 12);
        beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        beamGrad.addColorStop(1, style.beam);
        ctx.fillStyle = beamGrad;
        ctx.fillRect(pack.x - 16, pack.y - beamH, 32, beamH + 12);
      }

      ctx.strokeStyle = style.glow;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(pack.x, pack.y + 18, 22 + pulse * 4, 8 + pulse * 1.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (showVisualGuide) {
        const ringT = (this.animTime * 1.15) % 1;
        ctx.strokeStyle = `rgba(255, 214, 72, ${1 - ringT})`;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(pack.x, pack.y, 26 + ringT * 28, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    const cx = pack.x + shakeX;
    const cy = pack.y - liftY + bob;

    // 空投降落伞绳
    if (pack.dropProgress < 1) {
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 18);
      ctx.lineTo(cx - 16, cy - 38);
      ctx.moveTo(cx + 12, cy - 18);
      ctx.lineTo(cx + 16, cy - 38);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 232, 175, 0.88)';
      ctx.beginPath();
      ctx.arc(cx, cy - 38, 17, Math.PI, 0);
      ctx.fill();
    }

    // 像素虎符卡包主体
    const p = pack.tearProgress;
    ctx.save();
    ctx.translate(cx, cy);
    if (p > 0.01) {
      ctx.rotate(-p * 0.14);
    }
    drawPackSprite(ctx, pack.tier, 0, 0, 2.55);

    // 撕口金色裂光
    if (p > 0.01) {
      ctx.fillStyle = `rgba(255, 242, 148, ${0.55 + p * 0.45})`;
      ctx.fillRect(-20, -13, 40 * p, 5);
    }

    // 无双包动态彩虹星点
    if (pack.tier === 'legend') {
      const a = this.animTime * 3.5 + pack.id;
      ctx.fillStyle = '#fff9c4';
      ctx.fillRect(Math.round(Math.cos(a) * 20) - 1, Math.round(Math.sin(a) * 16) - 1, 3, 3);
      ctx.fillStyle = '#75f5e3';
      ctx.fillRect(
        Math.round(Math.cos(a + Math.PI) * 20) - 1,
        Math.round(Math.sin(a + Math.PI) * 16) - 1,
        3,
        3
      );
    }

    // 首次拆包滑动流光提示
    if (showVisualGuide && pack.dropProgress >= 1) {
      const sweepX = -16 + ((this.animTime * 48) % 32);
      drawShadowText(ctx, '»', sweepX, -9, {
        font: `bold 14px ${UI_FONT}`,
        color: '#ffe875',
        align: 'center',
        outline: true,
      });
    }

    // 顶部拆包滑动次数点格（自动适配 1~7 格）
    const dotY = -31;
    const dotStep = pack.tapsRequired > 5 ? 7 : 9;
    const dotSize = pack.tapsRequired > 5 ? 5 : 6;
    const half = Math.floor(dotSize / 2);
    const span = (pack.tapsRequired - 1) * dotStep;
    for (let i = 0; i < pack.tapsRequired; i += 1) {
      const filled = i < pack.taps || pack.tearProgress >= (i + 1) / pack.tapsRequired;
      const dx = -span / 2 + i * dotStep;
      ctx.fillStyle = '#090b12';
      ctx.fillRect(dx - half - 1, dotY - half - 1, dotSize + 2, dotSize + 2);
      ctx.fillStyle = filled ? '#ffd84d' : '#1b2238';
      ctx.fillRect(dx - half, dotY - half, dotSize, dotSize);
    }

    // 下方带深色底衬的品质铭牌（彻底告别被光环穿透）
    drawInsetSlot(ctx, { x: -18, y: 23, w: 36, h: 16 }, {
      bg: style.chipBg,
      border: style.border,
    });
    drawShadowText(ctx, style.tag, 0, 35, {
      font: `bold 10.5px ${UI_FONT}`,
      color: '#fff6dc',
      align: 'center',
    });
    ctx.restore();
    ctx.restore();
  }

  private drawSkillDrop(ctx: CanvasRenderingContext2D, drop: SkillDropEntity): void {
    const def = getSkillDropDef(drop.skillId);
    const bob = Math.sin(this.animTime * 6.5 + drop.id) * 3.2;
    const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 7 + drop.id);
    const cx = drop.x;
    const cy = drop.y + bob;
    const iconChar =
      drop.skillId === 'fire_storm'
        ? '🔥'
        : drop.skillId === 'frost_nova'
          ? '❄️'
          : drop.skillId === 'thunder_chain'
            ? '⚡'
            : drop.skillId === 'tent_repair'
              ? '🛠️'
              : '🥁';

    ctx.save();
    // 地面阴影与脉冲光环（无使用时间限制，常亮待玩家择机点击释放）
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(drop.x, drop.y + 18, 17, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = def.color;
    ctx.globalAlpha = 0.45 + pulse * 0.45;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, 20 + pulse * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 卷轴核心徽章与满环边框
    ctx.fillStyle = '#090b12';
    ctx.beginPath();
    ctx.arc(cx, cy, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = def.bg;
    ctx.beginPath();
    ctx.arc(cx, cy, 16.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 17.5, 0, Math.PI * 2);
    ctx.stroke();

    drawShadowText(ctx, iconChar, cx, cy + 6, {
      font: `bold 16px ${UI_FONT}`,
      color: '#ffffff',
      align: 'center',
    });

    drawInsetSlot(ctx, { x: cx - 18, y: cy + 16, w: 36, h: 15 }, {
      bg: def.bg,
      border: def.color,
    });
    drawShadowText(ctx, def.shortLabel, cx, cy + 27, {
      font: `bold 10px ${UI_FONT}`,
      color: '#fff8e6',
      align: 'center',
    });
    ctx.restore();
  }

  // ==================== 像素单位与单位微 UI ====================

  private drawUnit(ctx: CanvasRenderingContext2D, unit: UnitEntity, vfx: VfxManager): void {
    const { x, y, radius } = unit;
    const anim = this.entityAnims.get(unit.id);
    const meleePose = vfx.getMeleeAnimPose(unit.id);
    const factionColor = FACTION_RING[unit.faction];

    ctx.save();
    // 1. 地面接触阴影
    ctx.fillStyle = 'rgba(6, 7, 14, 0.44)';
    ctx.beginPath();
    ctx.ellipse(x, y + radius * 0.62, radius * 0.92, radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 英雄 / 精锐 / 无双闪卡脚底光阵
    if (unit.isFoil) {
      const hue = (this.animTime * 130 + unit.id * 45) % 360;
      ctx.strokeStyle = `hsl(${hue}, 95%, 65%)`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(x, y + radius * 0.6, radius + 4.5, (radius + 4.5) * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (unit.isHero) {
      const auraColor =
        unit.cardId === 'lu_bu'
          ? '#ff4258'
          : unit.cardId === 'zhao_yun'
            ? '#7ceeff'
            : unit.cardId === 'diao_chan'
              ? '#ff85d0'
              : unit.cardId === 'guan_yu'
                ? '#4cf59c'
                : '#64ebff';
      ctx.globalAlpha = 0.78;
      drawPixelOctagonRing(ctx, x, y + radius * 0.6, radius + 5, auraColor, {
        pxSize: 2,
        thick: 1.1,
        ratioY: 0.48,
        rot: this.animTime * 0.9,
      });
      ctx.globalAlpha = 1;
    } else if (unit.cardId === 'xianzhen') {
      // 陷阵营：常驻《噬魂者》脉冲暗红像素荆棘光环
      const pulseR = radius + 4 + Math.sin(this.animTime * 6 + unit.id) * 1.8;
      ctx.globalAlpha = 0.65;
      drawPixelOctagonRing(ctx, x, y + radius * 0.58, pulseR, '#ff6e38', {
        pxSize: 2,
        thick: 1,
        ratioY: 0.48,
        dashed: true,
        rot: this.animTime * 1.4,
      });
      ctx.globalAlpha = 1;
    } else if (unit.rarity === 'epic' || unit.promoted) {
      ctx.globalAlpha = 0.55;
      drawPixelOctagonRing(ctx, x, y + radius * 0.6, radius + 2.5, factionColor, {
        pxSize: 2,
        thick: 1,
        ratioY: 0.46,
      });
      ctx.globalAlpha = 1;
    }

    // 3. 像素精灵主体（含双帧走路、近战专属攻击帧、2D 定向前冲挤压与受击白影）
    const isBuilding = unit.category === 'building';
    const frame = anim ? Math.floor(anim.walkCycle / 2.2) % 2 : 0;
    const hopY = !isBuilding && !meleePose && anim && anim.moving ? -Math.abs(Math.sin(anim.walkCycle)) * 2.6 : 0;
    const tilt = meleePose
      ? meleePose.rotation
      : !isBuilding && anim && anim.moving
        ? Math.sin(anim.walkCycle) * 0.055
        : 0;
    const lungeT = anim ? anim.lungeTimer / 0.15 : 0;
    const scaleX = meleePose ? meleePose.scaleX : 1 + lungeT * 0.14;
    const scaleY = meleePose ? meleePose.scaleY : 1 - lungeT * 0.08;
    const offsetX = meleePose ? meleePose.offsetX : anim ? anim.facing * lungeT * 3 : 0;
    const offsetY = meleePose ? meleePose.offsetY : 0;
    const facing = meleePose ? meleePose.facing : anim ? anim.facing : 1;

    const spriteScale = unit.isHero
      ? 2.25
      : unit.cardId === 'white_horse'
        ? 2.1
        : unit.cardId === 'elite_shield' || unit.cardId === 'xianzhen'
          ? 2.1
          : 2.05;

    drawPixelSprite(ctx, unit.cardId, x + offsetX, y + offsetY + hopY + 2, {
      scale: spriteScale,
      frame,
      attack: Boolean(meleePose?.useAttackFrame) || (unit.isHero && lungeT > 0.25),
      flipX: !isBuilding && facing < 0,
      flash: unit.hitFlashTimer > 0,
      anchorY: 0.62,
      rotation: tilt,
      scaleX,
      scaleY,
    });

    // 无双闪卡环绕像素星芒
    if (unit.isFoil) {
      const a = this.animTime * 4 + unit.id;
      const sx = Math.round(x + Math.cos(a) * (radius + 5));
      const sy = Math.round(y - 6 + Math.sin(a * 1.3) * 8);
      ctx.fillStyle = '#fff9c4';
      ctx.fillRect(sx - 1, sy - 1, 3, 3);
    }

    // 4. 单位脚底微 UI（不遮挡角色头部剪影）
    const hpW = unit.isHero ? 36 : isBuilding ? 34 : 26;
    const hpH = unit.isHero ? 5 : 4;
    const hpY = Math.round(y + radius * 0.72 + 2);
    const hpRatio = unit.maxHp > 0 ? Math.max(0, unit.hp / unit.maxHp) : 0;
    drawPixelBar(ctx, { x: Math.round(x - hpW / 2), y: hpY, w: hpW, h: hpH }, hpRatio, {
      track: '#151926',
      fill: unit.isHero ? '#ffd447' : '#3ee07d',
      fillHi: unit.isHero ? '#fff5b8' : '#a8ffd0',
      trailRatio: anim?.hpTrail,
      frameColor: unit.isHero ? '#d9a236' : undefined,
    });

    // 乡勇晋升击杀进度点（6 颗金点）
    if (unit.cardId === 'militia' && unit.kills > 0) {
      const need = 6;
      const pipY = hpY + 7;
      for (let i = 0; i < need; i += 1) {
        const px = Math.round(x - 13 + i * 5);
        ctx.fillStyle = '#090b12';
        ctx.fillRect(px - 1, pipY - 1, 4, 4);
        ctx.fillStyle = i < unit.kills ? '#ffd84d' : '#2a324a';
        ctx.fillRect(px, pipY, 2, 2);
      }
    }

    // 白马义从三连暴击充能钻
    if (unit.cardId === 'white_horse') {
      const charge = unit.hitCount % 3;
      const pipY = hpY + 7;
      for (let i = 0; i < 3; i += 1) {
        const px = Math.round(x - 8 + i * 7);
        ctx.fillStyle = '#090b12';
        ctx.fillRect(px - 1, pipY - 1, 5, 5);
        ctx.fillStyle = i < charge || charge === 2 ? '#ffe055' : '#2c3650';
        ctx.fillRect(px, pipY, 3, 3);
      }
    }

    // 5. 头顶极简勋章（仅橙将名牌 / 升星标记，避免杂兵满屏文字）
    const headY = Math.round(y - radius - 14);
    if (unit.isHero) {
      const label = unit.star > 1 ? `${unit.name}★${unit.star}` : unit.name;
      drawShadowText(ctx, label, x, headY, {
        font: `bold 11px ${UI_FONT}`,
        color: '#ffe066',
        align: 'center',
        outline: true,
      });
    } else if (unit.star > 1) {
      drawShadowText(ctx, `★${unit.star}`, x, headY + 2, {
        font: `bold 10px ${MONO_FONT}`,
        color: '#ffd44d',
        align: 'center',
        outline: true,
      });
    }

    ctx.restore();
  }

  // ==================== 黄巾敌军像素精灵与状态 UI ====================

  private drawEnemy(ctx: CanvasRenderingContext2D, enemy: EnemyEntity, vfx: VfxManager): void {
    const { x, y, radius } = enemy;
    const anim = this.entityAnims.get(enemy.id);
    const meleePose = vfx.getMeleeAnimPose(enemy.id);

    ctx.save();
    // 1. 地面阴影
    ctx.fillStyle = 'rgba(6, 7, 14, 0.44)';
    ctx.beginPath();
    ctx.ellipse(x, y + radius * 0.62, radius * 0.92, radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Boss / 精英 / 冰冻 / 灼烧脚底光环
    if (enemy.isBoss) {
      const pulse = 0.65 + 0.35 * Math.sin(this.animTime * 6);
      ctx.strokeStyle = `rgba(232, 92, 255, ${pulse})`;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(x, y + radius * 0.6, radius + 7, (radius + 7) * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (enemy.isElite) {
      ctx.strokeStyle = 'rgba(255, 118, 56, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + radius * 0.6, radius + 3.5, (radius + 3.5) * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (enemy.slowTimer > 0) {
      ctx.strokeStyle = '#5ee8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + radius * 0.6, radius + 3, (radius + 3) * 0.46, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. 敌军双帧像素精灵（含近战攻击帧、2D 定向前扑、朝向翻转与纯白受击闪白）
    const frame = anim ? Math.floor(anim.walkCycle / 2.2) % 2 : 0;
    const hopY = !meleePose && anim && anim.moving ? -Math.abs(Math.sin(anim.walkCycle)) * 2.4 : 0;
    const tilt = meleePose
      ? meleePose.rotation
      : anim && anim.moving
        ? Math.sin(anim.walkCycle) * 0.065
        : 0;
    const lungeT = anim ? anim.lungeTimer / 0.15 : 0;
    const scaleX = meleePose ? meleePose.scaleX : 1 + lungeT * 0.14;
    const scaleY = meleePose ? meleePose.scaleY : 1 - lungeT * 0.08;
    const offsetX = meleePose ? meleePose.offsetX : 0;
    const offsetY = meleePose ? meleePose.offsetY : 0;
    const facing = meleePose ? meleePose.facing : anim ? anim.facing : 1;

    const spriteScale = enemy.isBoss ? 2.55 : enemy.isElite ? 2.3 : 2.05;

    drawPixelSprite(ctx, enemy.enemyId, x + offsetX, y + offsetY + hopY + 2, {
      scale: spriteScale,
      frame,
      attack: Boolean(meleePose?.useAttackFrame),
      flipX: facing < 0,
      flash: enemy.hitFlashTimer > 0,
      anchorY: 0.62,
      rotation: tilt,
      scaleX,
      scaleY,
    });

    // 灼烧状态：跳动像素火焰颗粒
    if (enemy.burnTimer > 0) {
      const f1 = Math.round(((this.animTime * 36 + enemy.id * 5) % 14));
      ctx.fillStyle = '#ff6a26';
      ctx.fillRect(Math.round(x - 6), Math.round(y - f1), 4, 4);
      ctx.fillStyle = '#ffe055';
      ctx.fillRect(Math.round(x + 3), Math.round(y - ((f1 + 7) % 14)), 3, 3);
    }

    // 减速状态：飘浮冰晶点
    if (enemy.slowTimer > 0) {
      ctx.fillStyle = '#a8f4ff';
      ctx.fillRect(Math.round(x - radius * 0.7), Math.round(y - 8), 3, 3);
      ctx.fillRect(Math.round(x + radius * 0.5), Math.round(y - 2), 3, 3);
    }

    // V2-B：西凉铁骑霸体冲锋红光 / 张角护法金钟罩 / 吕布拼刀破招进度条 / 眩晕金星
    if (enemy.charging) {
      ctx.strokeStyle = 'rgba(255, 72, 72, 0.9)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (enemy.bossShielded) {
      ctx.strokeStyle = 'rgba(255, 218, 92, 0.92)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, radius + 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (enemy.bossChargeTimer > 0) {
      const pulse = 0.55 + 0.45 * Math.sin(this.animTime * 18);
      ctx.strokeStyle = `rgba(255, 56, 82, ${pulse})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(x, y, radius + 12, 0, Math.PI * 2);
      ctx.stroke();
      // 头顶 4 格拼刀破招进度条
      const pw = 44;
      const py = Math.round(y - radius - 16);
      drawPixelBar(ctx, { x: Math.round(x - pw / 2), y: py, w: pw, h: 6 }, enemy.bossParryHits / 4, {
        track: '#290a12',
        fill: '#ffe066',
        fillHi: '#ffffff',
        frameColor: '#ff4d6d',
        segments: 4,
      });
    }
    if (enemy.stunTimer > 0) {
      ctx.fillStyle = '#ffe066';
      for (let s = 0; s < 3; s += 1) {
        const sa = this.animTime * 6 + (s * Math.PI * 2) / 3;
        ctx.fillRect(Math.round(x + Math.cos(sa) * 12) - 2, Math.round(y - radius - 6 + Math.sin(sa) * 3) - 2, 4, 4);
      }
    }

    // 4. 敌军像素血条（小怪仅在受伤或高威胁时清晰高亮，Boss 由顶部大血条负责主显）
    const hpRatio = enemy.maxHp > 0 ? Math.max(0, enemy.hp / enemy.maxHp) : 0;
    if (!enemy.isBoss && (enemy.isElite || hpRatio < 0.999)) {
      const hpW = enemy.isElite ? 36 : 24;
      const hpH = enemy.isElite ? 5 : 3.5;
      const hpY = Math.round(y + radius * 0.72 + 2);
      drawPixelBar(ctx, { x: Math.round(x - hpW / 2), y: hpY, w: hpW, h: hpH }, hpRatio, {
        track: '#1c0c10',
        fill: enemy.isElite ? '#ff5938' : '#e03c48',
        fillHi: '#ff9c94',
        trailRatio: anim?.hpTrail,
        frameColor: enemy.isElite ? '#ffd44d' : undefined,
      });
    }

    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, proj: Projectile): void {
    const angle = Math.atan2(proj.targetY - proj.y, proj.targetX - proj.x);
    ctx.save();
    ctx.translate(proj.x, proj.y);
    ctx.rotate(angle);

    if (proj.fromFriendly) {
      // 像素箭矢 / 暴击金光矢 / 冰霜矢
      const len = proj.isCrit ? 15 : 11;
      const shaftColor = proj.slowOnHit ? '#7cf2ff' : proj.isCrit ? '#ffe055' : '#f2dfc0';
      const tipColor = proj.slowOnHit ? '#ffffff' : proj.isCrit ? '#ffffff' : proj.color;

      // 拖尾微光
      ctx.fillStyle = proj.isCrit
        ? 'rgba(255, 218, 72, 0.42)'
        : proj.slowOnHit
          ? 'rgba(100, 235, 255, 0.36)'
          : 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(-len - 4, -2.5, len + 2, 5);

      // 箭杆与箭簇
      ctx.fillStyle = '#090b12';
      ctx.fillRect(-len / 2 - 1, -2.5, len + 3, 5);
      ctx.fillStyle = shaftColor;
      ctx.fillRect(-len / 2, -1.2, len - 2, 2.4);
      ctx.fillStyle = tipColor;
      ctx.fillRect(len / 2 - 3, -2, 5, 4);
    } else {
      // 敌军箭矢 / 妖术紫球
      ctx.fillStyle = '#090b12';
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius + 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = proj.color;
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1, -1, 2, 2);
    }
    ctx.restore();
  }

  // ==================== 战场与全局 VFX ====================

  private drawArenaVfx(ctx: CanvasRenderingContext2D, vfx: VfxManager): void {
    // 1. 近战兵器挥砍 / 突刺 / 青龙回旋斩 / 双匕交叉斩 / 巨锤重砸特效
    for (const sw of vfx.meleeSwings) {
      const t = Math.min(1, sw.age / sw.duration);
      const alpha = Math.max(0, 1 - t * t);
      ctx.save();
      ctx.globalAlpha = alpha;

      if (sw.kind === 'cleave') {
        // 关羽 / 吕布 / 魔吕布：三色阶像素新月巨刃波 + 领衔手绘像素青龙首 + 街机十字受击星芒
        const sweep = sw.angle - 2.2 + t * 4.6;
        const r = Math.min(56, Math.max(30, sw.radius * 0.66));
        const darkCol = sw.isFoil ? '#9e6814' : sw.fromFriendly ? '#126e3b' : '#6b149e';
        const midCol = sw.isFoil ? '#ffd84d' : sw.fromFriendly ? '#42f59b' : '#d954ff';
        drawPixelArcBand(ctx, sw.x, sw.y, r, sweep - 1.75, sweep, darkCol, 3, 2.4);
        drawPixelArcBand(ctx, sw.x, sw.y, r, sweep - 1.45, sweep, midCol, 2.5, 1.8);
        drawPixelArcBand(ctx, sw.x, sw.y, r + 2, sweep - 0.95, sweep, '#fff5b8', 2, 1);
        if (sw.fromFriendly) {
          const hx = sw.x + Math.cos(sweep) * r;
          const hy = sw.y + Math.sin(sweep) * r;
          drawPixelStamp(
            ctx,
            'dragon_head',
            hx,
            hy,
            { G: '#ffd84d', P: midCol, W: '#ffffff', w: '#ff3b4a' },
            2.1,
            alpha
          );
        }
        if (t > 0.15 && t < 0.72) {
          drawPixelStamp(ctx, 'hit_spark', sw.targetX, sw.targetY, { W: '#ffffff', G: midCol }, 2.2, alpha);
        }
      } else if (sw.kind === 'thrust') {
        // 乡勇长矛 / 赵云银枪 / 西凉铁骑：阶梯像素锥形突刺枪芒
        const extend = Math.sin(Math.min(1, t * 2.1) * (Math.PI / 2));
        const dist = Math.max(22, Math.min(40, Math.hypot(sw.targetX - sw.x, sw.targetY - sw.y)));
        const len = dist * (0.48 + 0.62 * extend);
        const ux = Math.cos(sw.angle);
        const uy = Math.sin(sw.angle);
        const px = -uy;
        const py = ux;
        const tipX = sw.x + ux * (len + 8);
        const tipY = sw.y + uy * (len + 8);
        const baseX = sw.x + ux * 6;
        const baseY = sw.y + uy * 6;
        const mainCol = sw.fromFriendly ? (sw.isFoil ? '#ffe066' : '#85e8ff') : '#ffbe42';
        drawPixelLine(ctx, baseX + px * 4, baseY + py * 4, tipX, tipY, mainCol, 2, 1.5);
        drawPixelLine(ctx, baseX - px * 4, baseY - py * 4, tipX, tipY, mainCol, 2, 1.5);
        drawPixelLine(ctx, baseX, baseY, tipX, tipY, '#ffffff', 2, 1);
      } else if (sw.kind === 'slash' || sw.kind === 'heavy') {
        // 刀盾兵 / 精锐刀盾 / 陷阵营：像素化定向弯月刃光 + 陷阵飞旋巨斧印章
        const isHeavy = sw.kind === 'heavy';
        const span = isHeavy ? 2.1 : 1.7;
        const head = sw.angle - span * 0.55 + t * span * 1.15;
        const tail = Math.max(sw.angle - span * 0.65, head - span * 0.72);
        const r = isHeavy ? 28 : 23;
        const col = isHeavy ? '#ff5b36' : sw.isFoil ? '#ffe066' : '#8ad4ff';
        drawPixelArcBand(ctx, sw.x, sw.y, r, tail, head, col, 2.5, isHeavy ? 2.2 : 1.7);
        drawPixelArcBand(ctx, sw.x, sw.y, r + 2, Math.max(tail, head - 0.7), head, '#ffffff', 2, 1);
        if (isHeavy && t < 0.75) {
          drawPixelStamp(
            ctx,
            'spin_axe',
            sw.x + Math.cos(head) * r,
            sw.y + Math.sin(head) * r,
            { R: '#ff6a2b', W: '#fff0a6', k: '#590d14' },
            2.2,
            alpha
          );
        }
      } else if (sw.kind === 'twin') {
        // 黄巾疾行兵：目标点像素 X 形双匕交叉斩
        const size = 12 + t * 8;
        const c1 = Math.cos(sw.angle + 0.68) * size;
        const s1 = Math.sin(sw.angle + 0.68) * size;
        const c2 = Math.cos(sw.angle - 0.68) * size;
        const s2 = Math.sin(sw.angle - 0.68) * size;
        drawPixelLine(ctx, sw.targetX - c1, sw.targetY - s1, sw.targetX + c1, sw.targetY + s1, '#ffbe42', 2, 1.8);
        drawPixelLine(ctx, sw.targetX - c2, sw.targetY - s2, sw.targetX + c2, sw.targetY + s2, '#ffbe42', 2, 1.8);
        drawPixelLine(ctx, sw.targetX - c1 * 0.7, sw.targetY - s1 * 0.7, sw.targetX + c1 * 0.7, sw.targetY + s1 * 0.7, '#ffffff', 2, 1);
      } else if (sw.kind === 'smash') {
        // 黄巾力士 / 董卓：重锤像素八角冲击波 + 裂地芒线
        const r = 12 + t * 24;
        drawPixelOctagonRing(ctx, sw.targetX, sw.targetY + 4, r, '#ff6e36', {
          pxSize: 2.5,
          thick: 1.5,
          ratioY: 0.56,
        });
        for (let i = 0; i < 6; i += 1) {
          const a = (i * Math.PI) / 3 + 0.25;
          drawPixelLine(
            ctx,
            sw.targetX + Math.cos(a) * (r * 0.45),
            sw.targetY + 4 + Math.sin(a) * (r * 0.26),
            sw.targetX + Math.cos(a) * (r * 1.1),
            sw.targetY + 4 + Math.sin(a) * (r * 0.62),
            '#ffe08a',
            2,
            1
          );
        }
      }
      ctx.restore();
    }

    for (const slash of vfx.slashes) {
      const alpha = Math.max(0, 1 - slash.age / slash.duration);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = slash.bright
        ? `rgba(255, 212, 64, ${alpha})`
        : `rgba(176, 224, 255, ${alpha * 0.82})`;
      ctx.lineWidth = (slash.bright ? 9 : 6) * alpha;
      ctx.beginPath();
      ctx.moveTo(slash.x1, slash.y1);
      ctx.lineTo(slash.x2, slash.y2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.lineWidth = 2.6 * alpha;
      ctx.stroke();
      ctx.restore();
    }

    for (const ring of vfx.rings) {
      const t = Math.min(1, ring.age / ring.duration);
      const alpha = Math.max(0, 1 - t);
      const r = ring.startRadius + (ring.endRadius - ring.startRadius) * (1 - (1 - t) * (1 - t));
      ctx.save();
      ctx.globalAlpha = alpha;
      if (ring.style === 'explosion') {
        drawPixelExplosion(ctx, ring.x, ring.y, ring.endRadius * 0.72, t);
        drawPixelOctagonRing(ctx, ring.x, ring.y, r, ring.color, { pxSize: 2.5, thick: 1.5, ratioY: 0.65 });
      } else if (ring.style === 'heal') {
        drawPixelOctagonRing(ctx, ring.x, ring.y, r, '#ff85d0', { pxSize: 2.5, thick: 1.4, ratioY: 0.6, rot: t * 1.6 });
        const rise = t * 28;
        drawPixelStamp(ctx, 'heal_cross', ring.x - 16, ring.y - 8 - rise, { o: '#0b2416', P: '#38e078', W: '#d9ffe8' }, 2.2, alpha);
        drawPixelStamp(ctx, 'heal_cross', ring.x + 15, ring.y - 14 - rise, { o: '#0b2416', P: '#38e078', W: '#d9ffe8' }, 2.2, alpha);
        drawPixelStamp(ctx, 'petal', ring.x + Math.cos(t * 6) * 20, ring.y - 6 - rise * 0.5, { P: '#ff6bc9', W: '#ffe8f7' }, 2.2, alpha);
      } else if (ring.style === 'blood') {
        drawPixelOctagonRing(ctx, ring.x, ring.y, r, ring.color, { pxSize: 2.5, thick: 1.6, ratioY: 0.65 });
        drawPixelStamp(ctx, 'blood_crit', ring.x, ring.y - 8, { R: '#ff334b', G: '#ffd84d', W: '#ffffff' }, 2.8, alpha);
      } else if (ring.style === 'shield') {
        drawPixelOctagonRing(ctx, ring.x, ring.y, r, ring.color, { pxSize: 2.5, thick: 1.5, ratioY: 0.6 });
        drawPixelStamp(ctx, 'shield_slam', ring.x, ring.y - 6, { G: ring.color, W: '#ffffff' }, 2.4, alpha);
      } else if (ring.style === 'bagua') {
        drawPixelOctagonRing(ctx, ring.x, ring.y, r, ring.color, { pxSize: 2.5, thick: 1.5, ratioY: 0.6, rot: t * 2.1 });
        drawPixelOctagonRing(ctx, ring.x, ring.y, r * 0.62, '#ffd84d', { pxSize: 2, thick: 1, ratioY: 0.6, dashed: true, rot: -t * 2.1 });
      } else {
        drawPixelOctagonRing(ctx, ring.x, ring.y, r, ring.color, {
          pxSize: 2.5,
          thick: Math.max(1, ring.lineWidth * 0.42 * (1 - t * 0.4)),
          ratioY: ring.style === 'thorns' ? 0.58 : 0.72,
          dashed: ring.style === 'thorns',
        });
      }
      ctx.restore();
    }

    for (const bolt of vfx.bolts) {
      const alpha = Math.max(0, 1 - bolt.age / bolt.duration);
      drawPixelLightningBolt(ctx, bolt.points, bolt.color, alpha);
    }
  }

  private drawVfxOverlay(ctx: CanvasRenderingContext2D, vfx: VfxManager): void {
    for (const p of vfx.particles) {
      const alpha = Math.max(0, 1 - p.age / p.duration);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = '#090b12';
      ctx.fillRect(-p.size / 2 - 1, -p.size / 2 - 1, p.size + 2, p.size + 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    }

    // 吸血鬼幸存者风格弹跳描边伤害数字
    for (const txt of vfx.texts) {
      const t = txt.age / txt.duration;
      const alpha = t < 0.72 ? 1 : Math.max(0, (1 - t) / 0.28);
      const pop =
        txt.age < 0.1
          ? 0.75 + (txt.age / 0.1) * (txt.isCrit ? 0.55 : 0.32)
          : txt.age < 0.18
            ? (txt.isCrit ? 1.3 : 1.07) - ((txt.age - 0.1) / 0.08) * (txt.isCrit ? 0.3 : 0.07)
            : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(txt.x, txt.y);
      ctx.scale(pop, pop);
      drawShadowText(ctx, txt.text, 0, 0, {
        font: `bold ${txt.size}px ${txt.isCrit ? MONO_FONT : UI_FONT}`,
        color: txt.color,
        align: 'center',
        outline: true,
      });
      ctx.restore();
    }
  }

  private drawUiVfxOverlay(ctx: CanvasRenderingContext2D, vfx: VfxManager): void {
    for (const r of vfx.uiRings) {
      const p = r.age / r.duration;
      const radius = r.startRadius + (r.endRadius - r.startRadius) * (1 - (1 - p) ** 2);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth * (1 - p * 0.55);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const part of vfx.uiParticles) {
      const p = part.age / part.duration;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.translate(part.x, part.y);
      ctx.rotate(part.rotation);
      ctx.fillStyle = '#090b12';
      ctx.fillRect(-part.size / 2 - 1, -part.size / 2 - 1, part.size + 2, part.size + 2);
      ctx.fillStyle = part.color;
      ctx.fillRect(-part.size / 2, -part.size / 2, part.size, part.size);
      ctx.restore();
    }
  }

  // ==================== 战后强化与备战页面（吸血鬼幸存者 PowerUp 哥特风） ====================

  private drawSettlementOverlay(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    ui: UiViewState,
    vfx: VfxManager,
    theme: ThemePalette
  ): void {
    const summary = state.summary;
    if (!summary) return;

    // 暗夜半透明蒙层
    ctx.fillStyle = theme.overlayBackdrop;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // 主鎏金双框哥特大面板（四角金钉）
    const panel = UI_RECTS.settlementPanel;
    drawGothicPanel(ctx, panel, {
      bgTop: theme.panelBg,
      bgBottom: theme.panelBgBottom,
      frameHi: theme.panelBorderHi,
      frameMid: theme.panelBorder,
      frameLo: theme.panelBorderLo,
      borderWidth: 4,
      cornerStuds: true,
    });

    // 顶部燕尾锦带标题（通关大捷金绿 / 败北战后强化绯红）
    drawRibbonBanner(ctx, 28, 24, 152, 34, {
      bgTop: summary.victory ? '#268c44' : theme.ribbonTop,
      bgBottom: summary.victory ? '#145226' : theme.ribbonBottom,
      gold: theme.panelBorder,
      goldHi: theme.panelBorderHi,
    });
    drawShadowText(ctx, summary.victory ? '大 捷 凯 旋' : '战 后 强 化', 104, 47, {
      font: `bold 18px ${UI_FONT}`,
      color: '#fff9e6',
      align: 'center',
      outline: true,
    });

    // 本局军功突破徽章
    if (summary.gainedPackPoints > 0) {
      const badge: Rect = { x: 188, y: 26, w: 146, h: 30 };
      drawBevelButton(ctx, badge, VS_BUTTON_PRESETS.green, { goldTrim: true });
      drawPixelIcon(ctx, 'trophy', badge.x + 17, badge.y + 15, 14);
      drawShadowText(ctx, `军令上限 +${summary.gainedPackPoints}`, badge.x + 30, badge.y + 20, {
        font: `bold 12px ${UI_FONT}`,
        color: '#ffffff',
      });
    } else {
      // 展示本局斩获金币提示
      const earnedPill: Rect = { x: 192, y: 26, w: 132, h: 30 };
      drawInsetSlot(ctx, earnedPill, {
        bg: theme.cardBgMuted,
        border: theme.hudPillStroke,
      });
      drawPixelIcon(ctx, 'coin', earnedPill.x + 16, earnedPill.y + 15, 13);
      drawShadowText(ctx, `本局 +${summary.earnedGold}`, earnedPill.x + 28, earnedPill.y + 20, {
        font: `bold 12.5px ${UI_FONT}`,
        color: theme.textAccent,
      });
    }

    // 右上角风格按钮（严格对齐 UI_RECTS.prepThemeBtn）
    drawBevelButton(ctx, UI_RECTS.prepThemeBtn, VS_BUTTON_PRESETS.slate, { goldTrim: true });
    drawPaletteGems(
      ctx,
      UI_RECTS.prepThemeBtn.x + 17,
      UI_RECTS.prepThemeBtn.y + UI_RECTS.prepThemeBtn.h / 2,
      theme
    );
    drawShadowText(
      ctx,
      '风格',
      UI_RECTS.prepThemeBtn.x + UI_RECTS.prepThemeBtn.w - 9,
      UI_RECTS.prepThemeBtn.y + 22,
      {
        font: `bold 12px ${UI_FONT}`,
        color: '#fff6dc',
        align: 'right',
      }
    );

    // 战绩与永久金库四格条（像素图标 + 高对比等宽字）
    const statsBox: Rect = { x: 28, y: 68, w: 484, h: 48 };
    const cellW = Math.floor((statsBox.w - 18) / 4);
    const statItems = [
      { icon: 'sword', label: `第${summary.reachedWave}波`, color: '#ffffff' },
      { icon: 'clock', label: formatClock(summary.survivalSec), color: '#c8d6f5' },
      { icon: 'skull', label: `${summary.kills}`, color: '#ffb8b8' },
      { icon: 'coin', label: `${state.save.gold}`, color: theme.textAccent },
    ];
    statItems.forEach((it, idx) => {
      const cell: Rect = {
        x: statsBox.x + idx * (cellW + 6),
        y: statsBox.y,
        w: idx === 3 ? statsBox.x + statsBox.w - (statsBox.x + idx * (cellW + 6)) : cellW,
        h: statsBox.h,
      };
      drawInsetSlot(ctx, cell, {
        bg: theme.cardBg,
        border: idx === 3 ? theme.panelBorder : theme.cardBorder,
        highlight: idx === 3 ? 'rgba(255, 224, 112, 0.16)' : 'rgba(255, 255, 255, 0.05)',
      });
      drawPixelIcon(ctx, it.icon, cell.x + 18, cell.y + cell.h / 2, 16);
      drawShadowText(ctx, it.label, cell.x + cell.w - 10, cell.y + 30, {
        font: `bold 16px ${MONO_FONT}`,
        color: it.color,
        align: 'right',
      });
    });

    // 步骤切换页签：[ 1 技能树 ] » [ 2 买卡包 ] | [ 图鉴 ] | [ 任务 ]
    const upgradeStatuses = getAllUpgradeStatus(state.save);
    const affordableCount = upgradeStatuses.filter((u) => u.affordable).length;
    const missionStatuses = getAllMissionStatus(state.save);
    const completedMissions = missionStatuses.filter((m) => m.completed).length;
    const colBonus = getCollectionBonuses(state.save);

    const drawStepTab = (
      rect: Rect,
      active: boolean,
      iconId: string,
      title: string,
      badge?: string,
      highlight = false
    ) => {
      drawBevelButton(
        ctx,
        rect,
        active ? VS_BUTTON_PRESETS.blue : VS_BUTTON_PRESETS.slate,
        {
          goldTrim: active || highlight,
          pulsePhase: highlight && !active ? this.animTime * 6 : undefined,
        }
      );
      drawPixelIcon(ctx, iconId, rect.x + 15, rect.y + rect.h / 2, 14);
      drawShadowText(ctx, title, rect.x + 26, rect.y + 28, {
        font: `bold 12.5px ${UI_FONT}`,
        color: active ? '#fff9e6' : '#c4d0f0',
      });

      if (badge) {
        const bw = Math.max(22, badge.length * 7 + 10);
        const bx = rect.x + rect.w - bw - 6;
        const by = rect.y + 12;
        drawInsetSlot(ctx, { x: bx, y: by, w: bw, h: 22 }, {
          bg: active ? '#1b7837' : '#248f44',
          border: '#7af09a',
        });
        drawShadowText(ctx, badge, bx + bw / 2, by + 15, {
          font: `bold 11px ${MONO_FONT}`,
          color: '#ffffff',
          align: 'center',
        });
      }
    };

    drawStepTab(
      UI_RECTS.tabs.tree,
      ui.activeTab === 'tree',
      'branch_hero',
      '1 技能树',
      affordableCount > 0 ? `${affordableCount}` : undefined,
      ui.activeTab !== 'tree' && affordableCount > 0
    );

    drawShadowText(ctx, '»', 158, 154, {
      font: `bold 18px ${MONO_FONT}`,
      color: theme.textAccent,
      align: 'center',
    });

    drawStepTab(
      UI_RECTS.tabs.shop,
      ui.activeTab === 'shop',
      'branch_pack',
      '2 买卡包',
      state.packPoints > 0 ? `${state.packPoints}` : 'OK',
      ui.activeTab !== 'shop' && state.packPoints > 0 && state.queuedPacks.length === 0
    );

    drawStepTab(
      UI_RECTS.tabs.collection,
      ui.activeTab === 'collection',
      'album',
      `图鉴 ${colBonus.discoveredCount}/${colBonus.totalCollectible}`,
      summary.newlyDiscoveredCardIds.length > 0 ? '新' : undefined,
      summary.newlyDiscoveredCardIds.length > 0 && ui.activeTab !== 'collection'
    );

    drawStepTab(
      UI_RECTS.tabs.missions,
      ui.activeTab === 'missions',
      'trophy',
      `${completedMissions}/${missionStatuses.length}`,
      undefined,
      summary.gainedPackPoints > 0 && ui.activeTab !== 'missions'
    );

    // 页签主体
    if (ui.activeTab === 'tree') {
      this.drawUpgradeTreeTab(ctx, state, ui, vfx, upgradeStatuses, theme);
    } else if (ui.activeTab === 'shop') {
      this.drawPrepShopTab(ctx, state, theme);
    } else if (ui.activeTab === 'collection') {
      this.drawCollectionTab(ctx, state, ui, theme);
    } else {
      this.drawMissionsTab(ctx, state, missionStatuses, theme);
    }

    // 底部吸血鬼幸存者标志性大红/大金立体 CTA 按钮
    const showNextStep =
      ui.activeTab !== 'shop' && state.queuedPacks.length === 0 && state.packPoints > 0;

    if (showNextStep) {
      drawBevelButton(ctx, UI_RECTS.quickLaunchBtn, VS_BUTTON_PRESETS.slate);
      drawShadowText(
        ctx,
        '直接开战',
        UI_RECTS.quickLaunchBtn.x + UI_RECTS.quickLaunchBtn.w / 2,
        UI_RECTS.quickLaunchBtn.y + 39,
        {
          font: `bold 15px ${UI_FONT}`,
          color: '#d6def5',
          align: 'center',
        }
      );

      drawBevelButton(ctx, UI_RECTS.nextToShopBtn, VS_BUTTON_PRESETS.gold, {
        goldTrim: true,
        sheenPhase: this.animTime * 0.45,
      });
      const nextLabel = `下一步 · 购包 (${state.packPoints}令) »`;
      ctx.font = `bold 19px ${UI_FONT}`;
      const nextTextW = ctx.measureText(nextLabel).width;
      const nextCenter = UI_RECTS.nextToShopBtn.x + UI_RECTS.nextToShopBtn.w / 2;
      drawPixelIcon(
        ctx,
        'tally',
        nextCenter - nextTextW / 2 - 4,
        UI_RECTS.nextToShopBtn.y + UI_RECTS.nextToShopBtn.h / 2,
        18
      );
      drawShadowText(ctx, nextLabel, nextCenter + 10, UI_RECTS.nextToShopBtn.y + 40, {
        font: `bold 19px ${UI_FONT}`,
        color: '#fffcf0',
        align: 'center',
        outline: true,
      });
    } else {
      const queuedCount = state.queuedPacks.length;
      const launchLabel = queuedCount > 0 ? `带 ${queuedCount} 包 出 征` : '出 征 再 战';
      drawBevelButton(ctx, UI_RECTS.fullLaunchBtn, VS_BUTTON_PRESETS.crimson, {
        goldTrim: true,
        sheenPhase: this.animTime * 0.42,
      });
      ctx.font = `bold 22px ${UI_FONT}`;
      const launchW = ctx.measureText(launchLabel).width;
      const launchCenter = UI_RECTS.fullLaunchBtn.x + UI_RECTS.fullLaunchBtn.w / 2;
      drawPixelIcon(
        ctx,
        'sword',
        launchCenter - launchW / 2 - 6,
        UI_RECTS.fullLaunchBtn.y + UI_RECTS.fullLaunchBtn.h / 2,
        20
      );
      drawShadowText(ctx, launchLabel, launchCenter + 12, UI_RECTS.fullLaunchBtn.y + 41, {
        font: `bold 22px ${UI_FONT}`,
        color: '#fff9e6',
        align: 'center',
        outline: true,
      });
    }

    // 底部左半：战役章节选择器；右半：乱世天劫 1~10 阶难度选择器
    const maxUnlocked = getMaxUnlockedChapter(state.save);
    const curChapter = getChapterDef(state.chapterId);
    const canPrev = state.chapterId > 1;
    const canNext = state.chapterId < maxUnlocked;

    drawBevelButton(
      ctx,
      UI_RECTS.chapterPrevBtn,
      canPrev ? VS_BUTTON_PRESETS.slate : VS_BUTTON_PRESETS.disabled
    );
    drawShadowText(
      ctx,
      '◀',
      UI_RECTS.chapterPrevBtn.x + UI_RECTS.chapterPrevBtn.w / 2,
      UI_RECTS.chapterPrevBtn.y + 25,
      {
        font: `bold 13px ${UI_FONT}`,
        color: canPrev ? '#e4ecff' : '#6f7791',
        align: 'center',
      }
    );

    drawInsetSlot(ctx, UI_RECTS.chapterLabelBox, {
      bg: theme.cardBgMuted,
      border: theme.panelBorder,
    });
    drawShadowText(
      ctx,
      `第${curChapter.id}章 · ${curChapter.name}`,
      UI_RECTS.chapterLabelBox.x + UI_RECTS.chapterLabelBox.w / 2,
      UI_RECTS.chapterLabelBox.y + 25,
      {
        font: `bold 12px ${UI_FONT}`,
        color: theme.textAccent,
        align: 'center',
      }
    );

    drawBevelButton(
      ctx,
      UI_RECTS.chapterNextBtn,
      canNext ? VS_BUTTON_PRESETS.slate : VS_BUTTON_PRESETS.disabled
    );
    drawShadowText(
      ctx,
      '▶',
      UI_RECTS.chapterNextBtn.x + UI_RECTS.chapterNextBtn.w / 2,
      UI_RECTS.chapterNextBtn.y + 25,
      {
        font: `bold 13px ${UI_FONT}`,
        color: canNext ? '#e4ecff' : '#6f7791',
        align: 'center',
      }
    );

    // 右半：乱世天劫 1~10 阶难度切换
    const maxAsc = getMaxUnlockedAscension(state.save);
    const ascProfile = getAscensionProfile(state.ascensionTier);
    const canAscPrev = maxAsc > 0 && state.ascensionTier > 0;
    const canAscNext = maxAsc > 0 && state.ascensionTier < maxAsc;

    drawBevelButton(
      ctx,
      UI_RECTS.ascPrevBtn,
      canAscPrev ? VS_BUTTON_PRESETS.slate : VS_BUTTON_PRESETS.disabled
    );
    drawShadowText(
      ctx,
      '◀',
      UI_RECTS.ascPrevBtn.x + UI_RECTS.ascPrevBtn.w / 2,
      UI_RECTS.ascPrevBtn.y + 25,
      {
        font: `bold 13px ${UI_FONT}`,
        color: canAscPrev ? '#ffc4c4' : '#6f7791',
        align: 'center',
      }
    );

    drawInsetSlot(ctx, UI_RECTS.ascLabelBox, {
      bg: state.ascensionTier > 0 ? '#3a141b' : theme.cardBgMuted,
      border: state.ascensionTier > 0 ? '#ff5964' : theme.panelBorder,
    });
    const ascLabel =
      maxAsc === 0
        ? '🔒通6章解锁天劫'
        : state.ascensionTier === 0
          ? state.save.bestEndlessWave > 0
            ? `普通 · 无尽W${state.save.bestEndlessWave}`
            : `普通 (可切劫${maxAsc})`
          : `🔥${ascProfile.name} (+${Math.round((ascProfile.goldBonusMult - 1) * 100)}%金)`;
    ctx.font = `bold 11.5px ${UI_FONT}`;
    drawShadowText(
      ctx,
      fitTextToWidth(ctx, ascLabel, UI_RECTS.ascLabelBox.w - 10),
      UI_RECTS.ascLabelBox.x + UI_RECTS.ascLabelBox.w / 2,
      UI_RECTS.ascLabelBox.y + 25,
      {
        font: `bold 11.5px ${UI_FONT}`,
        color: maxAsc === 0 ? '#8590b0' : state.ascensionTier > 0 ? '#ff99a1' : '#ffe599',
        align: 'center',
      }
    );

    drawBevelButton(
      ctx,
      UI_RECTS.ascNextBtn,
      canAscNext ? VS_BUTTON_PRESETS.slate : VS_BUTTON_PRESETS.disabled
    );
    drawShadowText(
      ctx,
      '▶',
      UI_RECTS.ascNextBtn.x + UI_RECTS.ascNextBtn.w / 2,
      UI_RECTS.ascNextBtn.y + 25,
      {
        font: `bold 13px ${UI_FONT}`,
        color: canAscNext ? '#ffc4c4' : '#6f7791',
        align: 'center',
      }
    );
  }

  // ==================== Tab 1: 8 专页哥特技能树 ====================

  private drawUpgradeTreeTab(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    ui: UiViewState,
    vfx: VfxManager,
    statuses: ReturnType<typeof getAllUpgradeStatus>,
    theme: ThemePalette
  ): void {
    const statusMap = new Map(statuses.map((s) => [s.node.id, s]));
    const branchProgressList = getAllBranchProgress(state.save);
    const branchProgressMap = new Map(branchProgressList.map((bp) => [bp.branch, bp]));

    // 左侧「系统 / 兵种」鎏金标签牌
    const drawGroupTag = (rect: Rect, label: string, accent: boolean) => {
      drawInsetSlot(ctx, rect, {
        bg: accent ? '#3a2b14' : theme.cardBgMuted,
        border: accent ? theme.panelBorder : theme.cardBorder,
      });
      drawShadowText(ctx, label, rect.x + rect.w / 2, rect.y + 22, {
        font: `bold 11px ${UI_FONT}`,
        color: accent ? theme.textAccent : theme.textSecondary,
        align: 'center',
      });
    };
    drawGroupTag(TREE_GROUP_LABELS.system, '系统', false);
    drawGroupTag(TREE_GROUP_LABELS.unit, '兵种', true);

    // 顶部 2×4 兵种/系统专页按钮（全量像素图标）
    for (const branch of UPGRADE_BRANCHES) {
      const rect = TREE_BRANCH_TABS[branch.id];
      const active = ui.activeBranch === branch.id;
      const prog = branchProgressMap.get(branch.id)!;
      const maxed = prog.ownedCount === prog.totalCount;

      drawInsetSlot(ctx, rect, {
        bg: active ? '#28365c' : theme.cardBgMuted,
        border: active ? branch.color : theme.cardBorder,
        activeGlow: active ? 'rgba(255, 224, 112, 0.2)' : undefined,
      });

      if (active) {
        ctx.fillStyle = branch.color;
        ctx.fillRect(rect.x + 2, rect.y + 2, rect.w - 4, 3);
      }

      drawPixelIcon(ctx, getBranchIconId(branch.id), rect.x + 15, rect.y + rect.h / 2 + 1, 14);
      drawShadowText(ctx, branch.shortName, rect.x + 26, rect.y + 23, {
        font: `bold 12.5px ${UI_FONT}`,
        color: active ? '#ffffff' : theme.textSecondary,
      });
      drawShadowText(
        ctx,
        maxed ? '满' : `${prog.ownedCount}/${prog.totalCount}`,
        rect.x + rect.w - 8,
        rect.y + 23,
        {
          font: `bold 11px ${MONO_FONT}`,
          color: maxed
            ? theme.textAccent
            : active
              ? '#ffffff'
              : prog.affordableCount > 0
                ? theme.textPositive
                : theme.textMuted,
          align: 'right',
        }
      );

      // 可升级脉冲翡翠宝石点
      if (prog.affordableCount > 0) {
        const pulse = 0.65 + 0.35 * Math.sin(this.animTime * 6.5);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#090b12';
        ctx.fillRect(rect.x + rect.w - 9, rect.y + 1, 8, 8);
        ctx.fillStyle = '#57f287';
        ctx.fillRect(rect.x + rect.w - 8, rect.y + 2, 6, 6);
        ctx.restore();
      }
    }

    // 树主殿堂容器（深暗哥特底纹 + 细格纹）
    const activeBranchDef = UPGRADE_BRANCH_MAP[ui.activeBranch];
    const branchNodes = getBranchNodes(ui.activeBranch);
    drawGothicPanel(ctx, TREE_VIEW_RECT, {
      bgTop: theme.treeBg,
      bgBottom: '#0b0e1a',
      frameHi: theme.cardBorder,
      frameMid: '#313c5c',
      frameLo: '#121626',
      borderWidth: 2,
      cornerStuds: false,
    });

    // 树背景极淡石砖辅助格
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
    ctx.lineWidth = 1;
    for (let gx = TREE_VIEW_RECT.x + 24; gx < TREE_VIEW_RECT.x + TREE_VIEW_RECT.w; gx += 32) {
      ctx.beginPath();
      ctx.moveTo(gx, TREE_VIEW_RECT.y + 38);
      ctx.lineTo(gx, TREE_VIEW_RECT.y + TREE_VIEW_RECT.h - 4);
      ctx.stroke();
    }
    ctx.restore();

    // 专页标题横条
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.fillRect(TREE_VIEW_RECT.x + 3, TREE_VIEW_RECT.y + 3, TREE_VIEW_RECT.w - 6, 30);
    drawPixelIcon(
      ctx,
      getBranchIconId(activeBranchDef.id),
      TREE_VIEW_RECT.x + 20,
      TREE_VIEW_RECT.y + 19,
      15
    );
    drawShadowText(ctx, activeBranchDef.name, TREE_VIEW_RECT.x + 33, TREE_VIEW_RECT.y + 24, {
      font: `bold 14px ${UI_FONT}`,
      color: activeBranchDef.color,
    });
    ctx.font = `bold 14px ${UI_FONT}`;
    const headingW = ctx.measureText(activeBranchDef.name).width;
    drawShadowText(
      ctx,
      `· ${activeBranchDef.appliesTo}`,
      TREE_VIEW_RECT.x + 40 + headingW,
      TREE_VIEW_RECT.y + 24,
      {
        font: `bold 11.5px ${UI_FONT}`,
        color: theme.textSecondary,
      }
    );

    const ownedTotal = statuses.filter((s) => s.owned).length;
    const totalBadge: Rect = {
      x: TREE_VIEW_RECT.x + TREE_VIEW_RECT.w - 86,
      y: TREE_VIEW_RECT.y + 8,
      w: 74,
      h: 22,
    };
    drawInsetSlot(ctx, totalBadge, { bg: theme.cardBg, border: theme.panelBorder });
    drawPixelIcon(ctx, 'star', totalBadge.x + 12, totalBadge.y + 11, 11);
    drawShadowText(ctx, `${ownedTotal}/${statuses.length}`, totalBadge.x + totalBadge.w - 8, totalBadge.y + 15, {
      font: `bold 11px ${MONO_FONT}`,
      color: theme.textAccent,
      align: 'right',
    });

    // 正交符文能量导管连线
    const edges: Array<{
      parentOwned: boolean;
      childOwned: boolean;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }> = [];
    for (const node of branchNodes) {
      const parents = [...(node.requiresAll ?? []), ...(node.requiresAny ?? [])];
      if (parents.length === 0) continue;
      const childRect = getBranchNodeRect(node);
      const childOwned = hasUpgrade(state.save, node.id);
      for (const parentId of parents) {
        const parentNode = getUpgradeNodeDef(parentId);
        const parentRect = getBranchNodeRect(parentNode);
        edges.push({
          parentOwned: hasUpgrade(state.save, parentId),
          childOwned,
          x1: parentRect.x + parentRect.w / 2,
          y1: parentRect.y + parentRect.h,
          x2: childRect.x + childRect.w / 2,
          y2: childRect.y,
        });
      }
    }
    edges.sort((a, b) => Number(a.parentOwned && a.childOwned) - Number(b.parentOwned && b.childOwned));

    for (const edge of edges) {
      const { parentOwned, childOwned, x1, y1, x2, y2 } = edge;
      ctx.save();
      let edgeColor = theme.edgeLocked;
      if (parentOwned && childOwned) {
        edgeColor = activeBranchDef.color;
        ctx.lineWidth = 4;
      } else if (parentOwned) {
        edgeColor = theme.edgeUnlocked;
        ctx.lineWidth = 2.8;
      } else {
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
      }
      ctx.strokeStyle = edgeColor;
      ctx.beginPath();
      if (Math.abs(x1 - x2) < 2) {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2 - 4);
      } else {
        const midY = Math.round((y1 + y2) / 2);
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1, midY);
        ctx.lineTo(x2, midY);
        ctx.lineTo(x2, y2 - 4);
      }
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = edgeColor;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - 5, y2 - 7);
      ctx.lineTo(x2 + 5, y2 - 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 5 张吸血鬼幸存者 PowerUp 风格大节点卡片
    for (const node of branchNodes) {
      const item = statusMap.get(node.id)!;
      const rect = getBranchNodeRect(node);
      const selected = ui.selectedUpgradeId === node.id;
      const popScale = vfx.getNodePopScale(node.id);

      let bgTop = theme.nodeLockedBg;
      let bgBot = '#0f1321';
      let frameMid = theme.edgeLocked;
      let frameHi = '#556185';
      let frameLo = '#1e2438';

      if (item.owned) {
        bgTop = node.isSynergy ? '#4f3a18' : '#1e4532';
        bgBot = node.isSynergy ? '#2b1e0c' : '#11291e';
        frameMid = node.isSynergy ? '#f0be4a' : '#4be082';
        frameHi = node.isSynergy ? '#fff3b0' : '#a8ffd0';
        frameLo = node.isSynergy ? '#7d500d' : '#175e33';
      } else if (item.affordable) {
        bgTop = '#293761';
        bgBot = '#19223d';
        frameMid = '#4be082';
        frameHi = '#b0ffd0';
        frameLo = '#196938';
      } else if (item.unlocked) {
        bgTop = theme.nodeUnlockedBg;
        bgBot = '#151c33';
        frameMid = node.isSynergy ? theme.panelBorder : theme.edgeUnlocked;
        frameHi = '#ffe8a3';
        frameLo = '#6e4e18';
      }

      if (selected) {
        frameMid = '#ff6b57';
        frameHi = '#ffd699';
        frameLo = '#8c1d18';
      }

      ctx.save();
      if (popScale !== 1) {
        const cx = rect.x + rect.w / 2;
        const cy = rect.y + rect.h / 2;
        ctx.translate(cx, cy);
        ctx.scale(popScale, popScale);
        ctx.translate(-cx, -cy);
      }

      // 可点亮节点脉冲绿金光边
      if (item.affordable && !selected) {
        const p = 0.35 + 0.45 * Math.sin(this.animTime * 6);
        ctx.strokeStyle = `rgba(92, 245, 146, ${p})`;
        ctx.lineWidth = 3;
        ctx.strokeRect(rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6);
      }

      drawGothicPanel(ctx, rect, {
        bgTop,
        bgBottom: bgBot,
        frameHi,
        frameMid,
        frameLo,
        borderWidth: selected ? 3 : 2,
        cornerStuds: node.isSynergy && (item.owned || item.unlocked),
      });

      // 左上角状态像素小图标 + 节点名
      const statusIcon = item.owned
        ? node.isSynergy
          ? 'star'
          : 'check'
        : item.unlocked
          ? getBranchIconId(node.branch)
          : 'lock';
      drawPixelIcon(ctx, statusIcon, rect.x + 19, rect.y + 20, 14);
      drawShadowText(ctx, node.name, rect.x + 31, rect.y + 25, {
        font: `bold 14.5px ${UI_FONT}`,
        color: item.owned || item.unlocked ? '#fff8e6' : theme.textMuted,
      });

      // 右上角价格/激活铭牌
      const badgeW = item.owned ? 58 : 62;
      const badgeRect: Rect = {
        x: rect.x + rect.w - badgeW - 9,
        y: rect.y + 9,
        w: badgeW,
        h: 22,
      };
      if (item.owned) {
        drawInsetSlot(ctx, badgeRect, {
          bg: node.isSynergy ? '#7d5612' : '#1b6336',
          border: node.isSynergy ? '#ffe066' : '#6cf59b',
        });
        drawShadowText(ctx, node.isSynergy ? '核心' : '激活', badgeRect.x + badgeRect.w / 2, badgeRect.y + 15, {
          font: `bold 11px ${UI_FONT}`,
          color: '#ffffff',
          align: 'center',
        });
      } else if (item.unlocked) {
        drawInsetSlot(ctx, badgeRect, {
          bg: item.affordable ? '#1e7a3a' : '#181e30',
          border: item.affordable ? '#78f59d' : theme.cardBorder,
        });
        drawPixelIcon(ctx, 'coin', badgeRect.x + 12, badgeRect.y + 11, 11);
        drawShadowText(ctx, `${item.cost}`, badgeRect.x + badgeRect.w - 7, badgeRect.y + 15, {
          font: `bold 11.5px ${MONO_FONT}`,
          color: item.affordable ? '#ffffff' : theme.textSecondary,
          align: 'right',
        });
      } else {
        drawInsetSlot(ctx, badgeRect, { bg: '#121624', border: theme.edgeLocked });
        drawShadowText(ctx, `${item.cost}`, badgeRect.x + badgeRect.w / 2, badgeRect.y + 15, {
          font: `bold 11px ${MONO_FONT}`,
          color: theme.textMuted,
          align: 'center',
        });
      }

      // 分割线
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(rect.x + 10, rect.y + 36, rect.w - 20, 1);

      // 清晰直读短效文案
      const descColor = item.owned
        ? '#fff5d6'
        : item.unlocked
          ? '#d2ddf8'
          : theme.textMuted;
      if (node.tier === 1) {
        drawShadowText(ctx, node.shortText, rect.x + rect.w / 2, rect.y + 61, {
          font: `bold 13.5px ${UI_FONT}`,
          color: descColor,
          align: 'center',
        });
      } else {
        const bullets = node.shortText
          .split(' · ')
          .map((s) => s.trim())
          .filter(Boolean);
        ctx.font = `bold 12.5px ${UI_FONT}`;
        if (bullets.length >= 2) {
          drawShadowText(ctx, `▪ ${fitTextToWidth(ctx, bullets[0], rect.w - 32)}`, rect.x + 11, rect.y + 57, {
            font: `bold 12.5px ${UI_FONT}`,
            color: descColor,
          });
          drawShadowText(ctx, `▪ ${fitTextToWidth(ctx, bullets[1], rect.w - 32)}`, rect.x + 11, rect.y + 77, {
            font: `bold 12.5px ${UI_FONT}`,
            color: descColor,
          });
        } else {
          const wrapped = wrapLinesByWidth(ctx, node.shortText, rect.w - 22, 2);
          wrapped.forEach((line, idx) => {
            drawShadowText(ctx, line, rect.x + 11, rect.y + 57 + idx * 20, {
              font: `bold 12.5px ${UI_FONT}`,
              color: descColor,
            });
          });
        }
      }
      ctx.restore();
    }

    // 底部选中节点详情面板（吸血鬼幸存者 PowerUp 底部描述卡）
    const selectedItem =
      statusMap.get(ui.selectedUpgradeId) ?? statusMap.get(branchNodes[0].id) ?? statuses[0];
    const selNode = selectedItem.node;
    const selBranchDef = UPGRADE_BRANCH_MAP[selNode.branch];
    const card = UI_RECTS.nodeDetailCard;
    drawGothicPanel(ctx, card, {
      bgTop: theme.cardBg,
      bgBottom: theme.cardBgMuted,
      frameHi: theme.panelBorderHi,
      frameMid: theme.panelBorder,
      frameLo: theme.panelBorderLo,
      borderWidth: 2,
      cornerStuds: true,
    });

    // 左侧详情标题 + 类别标签
    drawPixelIcon(ctx, getBranchIconId(selNode.branch), card.x + 22, card.y + 25, 16);
    drawShadowText(ctx, selNode.name, card.x + 36, card.y + 31, {
      font: `bold 18px ${UI_FONT}`,
      color: '#fff8e6',
    });

    ctx.font = `bold 18px ${UI_FONT}`;
    const nameW = ctx.measureText(selNode.name).width;
    const tagText = selectedItem.owned
      ? selNode.isSynergy
        ? '核心已激活'
        : '已激活'
      : selNode.isSynergy
        ? `${selBranchDef.shortName}核心`
        : `${selBranchDef.shortName}·${selNode.tier === 1 ? '基础' : '进阶'}`;
    ctx.font = `bold 11px ${UI_FONT}`;
    const tagW = Math.max(60, ctx.measureText(tagText).width + 16);
    const tagRect: Rect = { x: Math.min(card.x + 236, card.x + 44 + nameW), y: card.y + 13, w: tagW, h: 22 };
    drawInsetSlot(ctx, tagRect, {
      bg: selNode.isSynergy ? '#453112' : selectedItem.owned ? '#193d2b' : '#182138',
      border: selNode.isSynergy ? '#ffd452' : selectedItem.owned ? '#57eb87' : selBranchDef.color,
    });
    drawShadowText(ctx, tagText, tagRect.x + tagRect.w / 2, tagRect.y + 15, {
      font: `bold 11px ${UI_FONT}`,
      color: selNode.isSynergy ? '#ffe066' : selectedItem.owned ? '#75f7a3' : '#d8e4ff',
      align: 'center',
    });

    // 完整效果说明
    ctx.font = `bold 13.5px ${UI_FONT}`;
    const effectLines = wrapLinesByWidth(ctx, selNode.effectText, 304, 2);
    const effectColor = selectedItem.lockReason ? '#c4d0f0' : '#78f5a3';
    if (effectLines.length === 1) {
      drawShadowText(ctx, effectLines[0], card.x + 16, card.y + 68, {
        font: `bold 13.5px ${UI_FONT}`,
        color: effectColor,
      });
    } else {
      drawShadowText(ctx, effectLines[0], card.x + 16, card.y + 59, {
        font: `bold 13.5px ${UI_FONT}`,
        color: effectColor,
      });
      drawShadowText(ctx, effectLines[1], card.x + 16, card.y + 79, {
        font: `bold 13.5px ${UI_FONT}`,
        color: effectColor,
      });
    }

    // 联动/前置凹槽条
    const children = UPGRADE_NODES.filter(
      (n) => n.requiresAll?.includes(selNode.id) || n.requiresAny?.includes(selNode.id)
    );
    const footPill: Rect = { x: card.x + 14, y: card.y + 102, w: 306, h: 34 };
    drawInsetSlot(ctx, footPill, {
      bg: '#0f1424',
      border: selectedItem.lockReason
        ? '#e85d66'
        : selNode.synergyHint
          ? theme.panelBorder
          : theme.cardBorder,
    });
    const rawFootText = selectedItem.lockReason
      ? `前置锁定：${selectedItem.lockReason}`
      : selNode.synergyHint
        ? `联动：${selNode.synergyHint}`
        : children.length > 0
          ? `解锁后续 » ${children.map((c) => (c.isSynergy ? `★${c.name}` : c.name)).join(' / ')}`
          : '已激活 · 永久生效';
    ctx.font = `bold 11px ${UI_FONT}`;
    drawShadowText(
      ctx,
      fitTextToWidth(ctx, rawFootText, footPill.w - 16),
      footPill.x + 9,
      footPill.y + 21,
      {
        font: `bold 11px ${UI_FONT}`,
        color: selectedItem.lockReason
          ? '#ff858d'
          : selNode.synergyHint
            ? '#ffe073'
            : theme.textSecondary,
      }
    );

    // 右侧标志性吸血鬼幸存者绿色大确认按钮（UI_RECTS.nodeUpgradeBtn）
    const btn = UI_RECTS.nodeUpgradeBtn;
    const btnColors = selectedItem.owned
      ? VS_BUTTON_PRESETS.gold
      : selectedItem.affordable
        ? VS_BUTTON_PRESETS.green
        : VS_BUTTON_PRESETS.disabled;
    drawBevelButton(ctx, btn, btnColors, {
      goldTrim: selectedItem.owned || selectedItem.affordable,
      sheenPhase: selectedItem.affordable ? this.animTime * 0.55 : undefined,
    });

    drawShadowText(
      ctx,
      selectedItem.owned ? '已激活' : !selectedItem.unlocked ? '未解锁' : '点  亮',
      btn.x + btn.w / 2,
      btn.y + (selectedItem.owned || !selectedItem.unlocked ? 48 : 34),
      {
        font: `bold 17px ${UI_FONT}`,
        color: btnColors.text,
        align: 'center',
        outline: true,
      }
    );
    if (!selectedItem.owned && selectedItem.unlocked) {
      const costStr = `${selectedItem.cost}`;
      ctx.font = `bold 16px ${MONO_FONT}`;
      const cw = ctx.measureText(costStr).width;
      const startX = btn.x + btn.w / 2 - (cw + 18) / 2;
      drawPixelIcon(ctx, 'coin', startX + 7, btn.y + 56, 14);
      drawShadowText(ctx, costStr, startX + 19, btn.y + 62, {
        font: `bold 16px ${MONO_FONT}`,
        color: selectedItem.affordable ? '#fff9d6' : '#8a92ad',
      });
    }
  }

  // ==================== Tab 2: 战前虎符购包（吸血鬼幸存者宝箱/道具格风） ====================

  private drawPrepShopTab(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    theme: ThemePalette
  ): void {
    // 军令虎符能量槽条
    const tokenBar: Rect = { x: 28, y: 182, w: 484, h: 46 };
    drawGothicPanel(ctx, tokenBar, {
      bgTop: theme.cardBg,
      bgBottom: theme.cardBgMuted,
      frameHi: theme.panelBorderHi,
      frameMid: theme.panelBorder,
      frameLo: theme.panelBorderLo,
      borderWidth: 2,
    });

    drawPixelIcon(ctx, 'tally', tokenBar.x + 22, tokenBar.y + 23, 18);
    drawShadowText(ctx, `军令 ${state.packPoints}/${state.maxPackPoints}`, tokenBar.x + 36, tokenBar.y + 29, {
      font: `bold 15.5px ${UI_FONT}`,
      color: '#fff8e6',
    });

    const maxVis = Math.min(state.maxPackPoints, 14);
    const pipStartX = tokenBar.x + 140;
    const pipStep = Math.min(24, Math.floor(330 / Math.max(1, maxVis)));
    for (let i = 0; i < maxVis; i += 1) {
      const active = i < state.packPoints;
      const px = pipStartX + i * pipStep;
      const py = tokenBar.y + 13;
      drawInsetSlot(ctx, { x: px, y: py, w: 18, h: 20 }, {
        bg: active ? '#4a330e' : '#101422',
        border: active ? '#ffd84d' : theme.cardBorder,
      });
      if (active) {
        drawPixelIcon(ctx, 'tally', px + 9, py + 10, 12);
      }
    }

    const counts: Record<string, number> = {};
    for (const id of state.queuedPacks) {
      counts[id] = (counts[id] ?? 0) + 1;
    }

    // 3 张吸血鬼幸存者风格宝匣/卡包选购卡（高级卡包按技能树渐进解锁）
    for (const pack of PACKS) {
      const rect =
        pack.id === 'pack_militia'
          ? UI_RECTS.shopPackCards.pack_militia
          : pack.id === 'pack_elite'
            ? UI_RECTS.shopPackCards.pack_elite
            : UI_RECTS.shopPackCards.pack_legend;
      const unlocked = isPackUnlocked(state.save, pack.id);
      const affordable = unlocked && state.packPoints >= pack.pointCost;
      const style = PACK_TIER_STYLE[pack.tier];
      const bought = counts[pack.id] ?? 0;

      drawGothicPanel(ctx, rect, {
        bgTop: !unlocked ? '#121524' : affordable ? theme.cardBg : theme.cardBgMuted,
        bgBottom: '#0d101c',
        frameHi: !unlocked ? '#394059' : affordable ? '#fff0b0' : '#4a5575',
        frameMid: !unlocked ? '#2a3047' : affordable ? style.border : theme.cardBorder,
        frameLo: !unlocked ? '#111524' : affordable ? '#593d18' : '#1c2236',
        borderWidth: 2,
        cornerStuds: unlocked && pack.tier === 'legend' && affordable,
      });

      // 左侧像素卡包展台凹槽
      const emblem: Rect = { x: rect.x + 12, y: rect.y + 10, w: 64, h: 70 };
      drawInsetSlot(ctx, emblem, {
        bg: unlocked ? style.chipBg : '#101320',
        border: unlocked ? style.border : '#353e59',
        highlight: unlocked ? 'rgba(255, 255, 255, 0.12)' : undefined,
      });
      ctx.save();
      if (!unlocked) ctx.globalAlpha = 0.35;
      drawPackSprite(ctx, pack.tier, emblem.x + emblem.w / 2, emblem.y + emblem.h / 2, 2.35);
      ctx.restore();
      if (!unlocked) {
        drawPixelIcon(ctx, 'lock', emblem.x + emblem.w / 2, emblem.y + emblem.h / 2, 22);
      }

      // 卡包名称 + 已购徽章/未解锁标签
      drawShadowText(ctx, pack.name, rect.x + 88, rect.y + 33, {
        font: `bold 17.5px ${UI_FONT}`,
        color: unlocked ? '#fff8e6' : '#8590b0',
      });

      if (unlocked && bought > 0) {
        const bRect: Rect = { x: rect.x + 206, y: rect.y + 14, w: 48, h: 22 };
        drawInsetSlot(ctx, bRect, { bg: '#1c7838', border: '#75f59c' });
        drawShadowText(ctx, `×${bought}`, bRect.x + bRect.w / 2, bRect.y + 15, {
          font: `bold 12.5px ${MONO_FONT}`,
          color: '#ffffff',
          align: 'center',
        });
      }

      if (!unlocked) {
        // 锁定状态提示条（点击卡片即可一键跳转至技能树对应解锁节点）
        const hintRect: Rect = { x: rect.x + 88, y: rect.y + 49, w: 274, h: 28 };
        drawInsetSlot(ctx, hintRect, { bg: '#171c2e', border: '#5c4b75' });
        ctx.font = `bold 11px ${UI_FONT}`;
        drawShadowText(
          ctx,
          fitTextToWidth(ctx, pack.unlockHint ?? '技能树【卡包】解锁', hintRect.w - 14),
          hintRect.x + 8,
          hintRect.y + 19,
          {
            font: `bold 11px ${UI_FONT}`,
            color: '#d9b8ff',
          }
        );

        const unlockBtn: Rect = { x: rect.x + rect.w - 104, y: rect.y + 16, w: 92, h: 58 };
        drawBevelButton(ctx, unlockBtn, VS_BUTTON_PRESETS.gold, { goldTrim: false });
        drawPixelIcon(ctx, 'lock', unlockBtn.x + unlockBtn.w / 2, unlockBtn.y + 20, 15);
        drawShadowText(ctx, '去解锁 »', unlockBtn.x + unlockBtn.w / 2, unlockBtn.y + 45, {
          font: `bold 12px ${UI_FONT}`,
          color: '#fff8db',
          align: 'center',
        });
      } else {
        const effCrit = Math.min(65, Math.round((pack.critChance + state.modifiers.packCritChanceBonus) * 100));
        const effFoil = Math.min(92, Math.round((pack.foilChance + state.modifiers.bonusFoilChance) * 100));
        const chips = ['1卡·暴2-3', `暴击${effCrit}%`, `闪${effFoil}%`];
        let chipX = rect.x + 88;
        for (const chip of chips) {
          ctx.font = `bold 11px ${UI_FONT}`;
          const cw = Math.max(56, Math.ceil(ctx.measureText(chip).width) + 14);
          drawInsetSlot(ctx, { x: chipX, y: rect.y + 51, w: cw, h: 26 }, {
            bg: style.chipBg,
            border: style.border,
          });
          drawShadowText(ctx, chip, chipX + cw / 2, rect.y + 68, {
            font: `bold 11px ${UI_FONT}`,
            color: '#fff5dc',
            align: 'center',
          });
          chipX += cw + 5;
        }

        // 右侧经典立体绿色购买按钮
        const buyBtn: Rect = { x: rect.x + rect.w - 104, y: rect.y + 16, w: 92, h: 58 };
        drawBevelButton(
          ctx,
          buyBtn,
          affordable ? VS_BUTTON_PRESETS.green : VS_BUTTON_PRESETS.disabled,
          { goldTrim: affordable }
        );
        drawShadowText(ctx, '购 买', buyBtn.x + buyBtn.w / 2, buyBtn.y + 24, {
          font: `bold 12.5px ${UI_FONT}`,
          color: affordable ? '#ffffff' : '#777f99',
          align: 'center',
        });
        drawPixelIcon(ctx, 'tally', buyBtn.x + 31, buyBtn.y + 42, 13);
        drawShadowText(ctx, `${pack.pointCost}`, buyBtn.x + 43, buyBtn.y + 47, {
          font: `bold 15.5px ${MONO_FONT}`,
          color: affordable ? '#ffe875' : '#777f99',
        });
      }
    }

    // 底部 6×2 吸血鬼幸存者风格已备卡包装备槽（点击任意格可撤回）
    const qBox = UI_RECTS.shopQueueBox;
    drawGothicPanel(ctx, qBox, {
      bgTop: theme.cardBg,
      bgBottom: theme.cardBgMuted,
      frameHi: theme.cardBorder,
      frameMid: '#43527a',
      frameLo: '#192036',
      borderWidth: 2,
    });

    drawShadowText(ctx, `已备卡包 · ${state.queuedPacks.length}（点击撤回）`, qBox.x + 16, qBox.y + 26, {
      font: `bold 13.5px ${UI_FONT}`,
      color: '#fff5dc',
    });

    const maxDisplay = Math.min(state.queuedPacks.length, 12);
    for (let i = 0; i < 12; i += 1) {
      const slot = getQueuedMiniPackRect(i);
      if (i < maxDisplay) {
        const def = getPackDef(state.queuedPacks[i]);
        const style = PACK_TIER_STYLE[def.tier];
        drawInsetSlot(ctx, slot, {
          bg: style.chipBg,
          border: style.border,
          highlight: 'rgba(255,255,255,0.12)',
        });
        drawPackSprite(ctx, def.tier, slot.x + slot.w / 2, slot.y + slot.h / 2, 1.55);
      } else {
        drawInsetSlot(ctx, slot, {
          bg: '#0c101d',
          border: '#2d3754',
        });
      }
    }

    // 右侧快捷配满 & 清空按钮
    drawBevelButton(ctx, UI_RECTS.shopAutoFillBtn, VS_BUTTON_PRESETS.green, { goldTrim: true });
    drawPixelIcon(
      ctx,
      'tally',
      UI_RECTS.shopAutoFillBtn.x + 20,
      UI_RECTS.shopAutoFillBtn.y + UI_RECTS.shopAutoFillBtn.h / 2,
      14
    );
    drawShadowText(
      ctx,
      '一键配满',
      UI_RECTS.shopAutoFillBtn.x + 32,
      UI_RECTS.shopAutoFillBtn.y + 25,
      {
        font: `bold 13.5px ${UI_FONT}`,
        color: '#ffffff',
      }
    );

    drawBevelButton(ctx, UI_RECTS.shopClearBtn, VS_BUTTON_PRESETS.slate);
    drawShadowText(
      ctx,
      '↺ 清空重置',
      UI_RECTS.shopClearBtn.x + UI_RECTS.shopClearBtn.w / 2,
      UI_RECTS.shopClearBtn.y + 25,
      {
        font: `bold 13px ${UI_FONT}`,
        color: '#c4d0f0',
        align: 'center',
      }
    );

    // V2-C 传世宝物佩戴栏（6 格：首通各章解锁，最多佩戴 2 件）
    const rBox = UI_RECTS.shopRelicBox;
    drawGothicPanel(ctx, rBox, {
      bgTop: theme.cardBg,
      bgBottom: theme.cardBgMuted,
      frameHi: theme.panelBorderHi,
      frameMid: theme.panelBorder,
      frameLo: theme.panelBorderLo,
      borderWidth: 2,
    });
    drawShadowText(
      ctx,
      `🏺 传世宝物 · 已佩戴 ${state.save.equippedRelicIds.length}/2（首通各章解锁，点击佩戴）`,
      rBox.x + 14,
      rBox.y + 23,
      {
        font: `bold 12px ${UI_FONT}`,
        color: '#ffe599',
      }
    );

    RELICS.forEach((relic, idx) => {
      const slot = getRelicSlotRect(idx);
      const unlocked = state.save.unlockedRelicIds.includes(relic.id);
      const equipped = state.save.equippedRelicIds.includes(relic.id);
      drawInsetSlot(ctx, slot, {
        bg: equipped ? '#3d2c0e' : unlocked ? '#182138' : '#0d111e',
        border: equipped ? '#ffe066' : unlocked ? relic.color : '#2c344d',
        activeGlow: equipped ? 'rgba(255, 224, 102, 0.25)' : undefined,
      });

      if (!unlocked) {
        drawShadowText(ctx, `🔒 第${relic.chapterUnlock}章首通`, slot.x + 8, slot.y + 18, {
          font: `bold 11px ${UI_FONT}`,
          color: '#737f9e',
        });
        drawShadowText(ctx, relic.name, slot.x + 8, slot.y + 35, {
          font: `bold 10.5px ${UI_FONT}`,
          color: '#57617d',
        });
      } else {
        const lv = getRelicLevel(state.save, relic.id);
        const refineCost = getRelicRefineCost(lv);
        const canRefine = refineCost !== null && state.save.gold >= refineCost;
        const refineRect = getRelicRefineBtnRect(idx);

        drawShadowText(ctx, `${equipped ? '★' : ''}${relic.name} +${lv}`, slot.x + 6, slot.y + 17, {
          font: `bold 11px ${UI_FONT}`,
          color: equipped ? '#ffe680' : '#fff8e6',
        });
        ctx.font = `bold 9px ${UI_FONT}`;
        drawShadowText(
          ctx,
          fitTextToWidth(ctx, equipped ? `已佩戴·${relic.shortText}` : relic.shortText, slot.w - 52),
          slot.x + 6,
          slot.y + 35,
          {
            font: `bold 9px ${UI_FONT}`,
            color: equipped ? '#78f5a3' : '#a8b8dc',
          }
        );

        // 右侧精炼按钮（显示金币花费或 MAX）
        drawBevelButton(
          ctx,
          refineRect,
          lv >= MAX_RELIC_LEVEL
            ? VS_BUTTON_PRESETS.gold
            : canRefine
              ? VS_BUTTON_PRESETS.green
              : VS_BUTTON_PRESETS.disabled
        );
        const costText =
          refineCost === null
            ? 'MAX'
            : refineCost >= 1000
              ? `${Math.round(refineCost / 1000)}k`
              : `${refineCost}`;
        drawShadowText(ctx, lv >= MAX_RELIC_LEVEL ? '满级' : '精炼', refineRect.x + refineRect.w / 2, refineRect.y + 14, {
          font: `bold 9.5px ${UI_FONT}`,
          color: lv >= MAX_RELIC_LEVEL ? '#fff5cc' : canRefine ? '#ffffff' : '#8590b0',
          align: 'center',
        });
        drawShadowText(ctx, costText, refineRect.x + refineRect.w / 2, refineRect.y + 29, {
          font: `bold 10px ${MONO_FONT}`,
          color: lv >= MAX_RELIC_LEVEL ? '#ffe066' : canRefine ? '#ffe875' : '#6c7794',
          align: 'center',
        });
      }
    });
  }

  // ==================== Tab 3: 收集图鉴（常规 + 闪卡 + 暴击隐藏角色 + 永久全局加成） ====================

  private drawCollectionTab(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    ui: UiViewState,
    theme: ThemePalette
  ): void {
    const col = getCollectionBonuses(state.save);
    const discoveredSet = new Set(state.save.discoveredCardIds);
    const foilSet = new Set(state.save.foilCardIds);

    // 1. 顶部收集总览 & 永久全局加成条
    const headBox: Rect = { x: 28, y: 182, w: 484, h: 66 };
    drawGothicPanel(ctx, headBox, {
      bgTop: theme.cardBg,
      bgBottom: theme.cardBgMuted,
      frameHi: theme.panelBorderHi,
      frameMid: theme.panelBorder,
      frameLo: theme.panelBorderLo,
      borderWidth: 2,
      cornerStuds: true,
    });

    drawPixelIcon(ctx, 'album', headBox.x + 20, headBox.y + 21, 16);
    drawShadowText(ctx, `图鉴 ${col.discoveredCount}/${col.totalCollectible}`, headBox.x + 34, headBox.y + 26, {
      font: `bold 14px ${UI_FONT}`,
      color: '#fff8e6',
    });

    drawPixelIcon(ctx, 'star', headBox.x + 178, headBox.y + 21, 14);
    drawShadowText(ctx, `闪卡 ${col.foilCount}/${col.totalCollectible}`, headBox.x + 190, headBox.y + 26, {
      font: `bold 14px ${UI_FONT}`,
      color: '#ffe066',
    });

    drawPixelIcon(ctx, 'question', headBox.x + 332, headBox.y + 21, 14);
    drawShadowText(ctx, `隐藏 ${col.secretCount}/${col.totalSecrets}`, headBox.x + 344, headBox.y + 26, {
      font: `bold 14px ${UI_FONT}`,
      color: '#ff96f2',
    });

    const buffStr = `永久加成：全军攻血+${Math.round(col.allUnitStatBonus * 100)}% · 暴击+${(col.packCritBonus * 100).toFixed(1)}% · 掉金+${Math.round(col.goldBonus * 100)}% · 主城血+${col.tentHpBonus}`;
    ctx.font = `bold 11.5px ${UI_FONT}`;
    drawShadowText(ctx, fitTextToWidth(ctx, buffStr, headBox.w - 24), headBox.x + 12, headBox.y + 52, {
      font: `bold 11.5px ${UI_FONT}`,
      color: '#78f5a3',
    });

    const RARITY_STYLE: Record<CardRarity, { label: string; border: string; bg: string; text: string }> = {
      common: { label: '普通', border: '#7b8aa8', bg: '#1b2236', text: '#d8e2f5' },
      rare: { label: '精良', border: '#46cf88', bg: '#142e24', text: '#88ffc2' },
      epic: { label: '珍稀', border: '#6ba8ff', bg: '#162845', text: '#99c9ff' },
      legendary: { label: '橙将', border: '#f5b83d', bg: '#3b2910', text: '#ffe073' },
      mythic: { label: '隐藏', border: '#e563ff', bg: '#33123d', text: '#ffa6ff' },
    };

    // 2. 3 列 × 4 行收藏卡槽（共 11 张可收集卡：8 常规 + 3 暴击限定隐藏角色）
    COLLECTIBLE_CARDS.forEach((card, idx) => {
      const rect = getCollectionCardRect(idx);
      const owned = discoveredSet.has(card.id);
      const cardUnlocked = isCardUnlocked(state.save, card.id);
      const hasFoil = foilSet.has(card.id);
      const selected = ui.selectedCardId === card.id;
      const rStyle = RARITY_STYLE[card.rarity];

      drawGothicPanel(ctx, rect, {
        bgTop: owned ? rStyle.bg : card.isSecret ? '#1d1026' : '#121624',
        bgBottom: '#0c0f1a',
        frameHi: selected ? '#ffd699' : hasFoil ? '#fff0a6' : owned ? rStyle.border : '#3b435e',
        frameMid: selected ? '#ff6b57' : hasFoil ? '#ffd447' : owned ? rStyle.border : '#272e45',
        frameLo: selected ? '#8c1d18' : '#111524',
        borderWidth: selected ? 3 : 2,
        cornerStuds: owned && (hasFoil || Boolean(card.isSecret)),
      });

      const iconBox: Rect = { x: rect.x + 8, y: rect.y + 12, w: 50, h: 64 };
      drawInsetSlot(ctx, iconBox, {
        bg: owned ? '#141a2b' : '#0e111c',
        border: owned ? rStyle.border : '#2d354f',
      });

      if (owned) {
        if (card.category === 'spell') {
          drawPixelIcon(ctx, 'branch_fire', iconBox.x + iconBox.w / 2, iconBox.y + iconBox.h / 2, 26);
        } else {
          drawPixelSprite(ctx, card.id, iconBox.x + iconBox.w / 2, iconBox.y + iconBox.h / 2 + 4, {
            scale: card.isSecret || card.stats?.isHero ? 1.85 : 2.0,
            anchorY: 0.55,
          });
        }
        drawShadowText(ctx, card.name, rect.x + 65, rect.y + 30, {
          font: `bold 14px ${UI_FONT}`,
          color: '#fff8e6',
        });
        drawShadowText(ctx, rStyle.label, rect.x + 65, rect.y + 51, {
          font: `bold 11px ${UI_FONT}`,
          color: rStyle.text,
        });
        drawShadowText(ctx, hasFoil ? '✦ 闪卡已收' : '未收闪卡', rect.x + 65, rect.y + 72, {
          font: `bold 10.5px ${UI_FONT}`,
          color: hasFoil ? '#ffe066' : '#6c7794',
        });
      } else {
        drawPixelIcon(
          ctx,
          !cardUnlocked ? 'lock' : card.isSecret ? 'question' : 'album',
          iconBox.x + iconBox.w / 2,
          iconBox.y + iconBox.h / 2,
          22
        );
        drawShadowText(
          ctx,
          !cardUnlocked ? '未解锁' : card.isSecret ? '???' : '可抽取',
          rect.x + 65,
          rect.y + 32,
          {
            font: `bold 14px ${UI_FONT}`,
            color: !cardUnlocked ? '#7b85a3' : card.isSecret ? '#e594ff' : '#96d9ff',
          }
        );
        drawShadowText(
          ctx,
          card.isSecret ? '武将·隐藏' : card.roleLabel ?? rStyle.label,
          rect.x + 65,
          rect.y + 53,
          {
            font: `bold 11px ${UI_FONT}`,
            color: card.isSecret ? '#c86be8' : '#7a87a8',
          }
        );
        ctx.font = `bold 10px ${UI_FONT}`;
        drawShadowText(
          ctx,
          fitTextToWidth(ctx, !cardUnlocked ? '技能树解锁' : (card.sourceHint ?? '开包获得'), 82),
          rect.x + 65,
          rect.y + 73,
          {
            font: `bold 10px ${UI_FONT}`,
            color: !cardUnlocked ? '#c9a0ff' : '#6e7999',
          }
        );
      }
    });

    // 3. 底部选中卡牌详情面板（显示初始基础强度、小技能描述与普通/闪卡收集状态）
    const selCard = COLLECTIBLE_CARDS.find((c) => c.id === ui.selectedCardId) ?? COLLECTIBLE_CARDS[0];
    const selOwned = discoveredSet.has(selCard.id);
    const selUnlocked = isCardUnlocked(state.save, selCard.id);
    const selFoil = foilSet.has(selCard.id);
    const selStyle = RARITY_STYLE[selCard.rarity];
    const dCard = UI_RECTS.nodeDetailCard;

    drawGothicPanel(ctx, dCard, {
      bgTop: theme.cardBg,
      bgBottom: theme.cardBgMuted,
      frameHi: selOwned ? selStyle.border : theme.panelBorderHi,
      frameMid: selOwned ? selStyle.border : theme.panelBorder,
      frameLo: theme.panelBorderLo,
      borderWidth: 2,
      cornerStuds: true,
    });

    const previewBox: Rect = { x: dCard.x + 14, y: dCard.y + 20, w: 74, h: 110 };
    drawInsetSlot(ctx, previewBox, {
      bg: selOwned ? selStyle.bg : '#101422',
      border: selOwned ? selStyle.border : '#39425e',
    });

    if (selOwned) {
      if (selCard.category === 'spell') {
        drawPixelIcon(ctx, 'branch_fire', previewBox.x + 37, previewBox.y + 48, 36);
      } else {
        drawPixelSprite(ctx, selCard.id, previewBox.x + 37, previewBox.y + 56, {
          scale: selCard.isSecret || selCard.stats?.isHero ? 2.4 : 2.6,
          anchorY: 0.55,
        });
      }
      drawShadowText(ctx, `强度 ${Math.round(getBaseCardPower(selCard))}`, previewBox.x + 37, previewBox.y + 98, {
        font: `bold 10.5px ${MONO_FONT}`,
        color: '#ffe073',
        align: 'center',
      });

      drawShadowText(
        ctx,
        `${selCard.name} · ${selCard.title ?? selStyle.label}`,
        dCard.x + 100,
        dCard.y + 32,
        {
          font: `bold 16.5px ${UI_FONT}`,
          color: '#fff8e6',
        }
      );

      const badgeStr = `普通✓  ${selFoil ? '✦闪卡✓' : '闪卡未收'}`;
      drawShadowText(ctx, badgeStr, dCard.x + dCard.w - 16, dCard.y + 31, {
        font: `bold 11.5px ${UI_FONT}`,
        color: selFoil ? '#ffe066' : '#8da0c4',
        align: 'right',
      });

      const roleTag = selCard.roleLabel ? `定位:${selCard.roleLabel} · ` : '';
      const statsLine = selCard.stats
        ? `${roleTag}初血${selCard.stats.maxHp} · 初攻${selCard.stats.attack} · ${selCard.sourceHint ?? '卡包'}`
        : `${roleTag}爆发${selCard.spell?.damage ?? 0} · ${selCard.sourceHint ?? '卡包'}`;
      drawShadowText(ctx, statsLine, dCard.x + 100, dCard.y + 56, {
        font: `bold 11.5px ${UI_FONT}`,
        color: selStyle.text,
      });

      ctx.font = `bold 12px ${UI_FONT}`;
      const descLines = wrapLinesByWidth(ctx, selCard.description, dCard.w - 116, 3);
      descLines.forEach((line, i) => {
        drawShadowText(ctx, line, dCard.x + 100, dCard.y + 80 + i * 20, {
          font: `bold 12px ${UI_FONT}`,
          color: '#d4e0fa',
        });
      });
    } else {
      drawPixelIcon(
        ctx,
        !selUnlocked ? 'lock' : selCard.isSecret ? 'question' : 'album',
        previewBox.x + 37,
        previewBox.y + 54,
        32
      );
      drawShadowText(
        ctx,
        !selUnlocked
          ? `未解锁 · ${selCard.isSecret ? '隐藏神将' : selCard.name}`
          : selCard.isSecret
            ? '??? · 已开启武将池（暴击降临）'
            : `${selCard.name} · 已入卡池（未开出）`,
        dCard.x + 100,
        dCard.y + 34,
        {
          font: `bold 15.5px ${UI_FONT}`,
          color: !selUnlocked ? '#d9b8ff' : selCard.isSecret ? '#ff99ff' : '#96d9ff',
        }
      );
      const hintBody = !selUnlocked
        ? `🔒 尚未加入卡池：${selCard.unlockHint ?? '需在技能树中解锁对应兵种或武将大类'}。未解锁前，开任何卡包都不会开出该角色！`
        : selCard.isSecret
          ? '已开启「武将」大类！拆开任意卡包触发「卡包暴击」时有概率降临（每 2 次暴击必保底 1 位隐藏神将），发现后永久主城血 +60、暴击率 +3%。'
          : `已解锁入池（来源：${selCard.sourceHint ?? '卡包'}）！单位初始强度越高抽取几率越低，解锁高级卡包可显著提升遇见几率。`;
      ctx.font = `bold 12px ${UI_FONT}`;
      const hintLines = wrapLinesByWidth(ctx, hintBody, dCard.w - 116, 3);
      hintLines.forEach((line, i) => {
        drawShadowText(ctx, line, dCard.x + 100, dCard.y + 62 + i * 22, {
          font: `bold 12px ${UI_FONT}`,
          color: '#c2cde8',
        });
      });
    }
  }

  // ==================== Tab 4: 军功解锁清单（吸血鬼幸存者 Unlocks 风格） ====================

  private drawMissionsTab(
    ctx: CanvasRenderingContext2D,
    _state: GameState,
    statuses: ReturnType<typeof getAllMissionStatus>,
    theme: ThemePalette
  ): void {
    statuses.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const rect: Rect = {
        x: 28 + col * 246,
        y: 184 + row * 102,
        w: 238,
        h: 94,
      };

      drawGothicPanel(ctx, rect, {
        bgTop: item.completed ? '#1c4230' : theme.cardBg,
        bgBottom: item.completed ? '#10291e' : theme.cardBgMuted,
        frameHi: item.completed ? '#a3ffca' : '#6375a6',
        frameMid: item.completed ? '#4ce082' : theme.cardBorder,
        frameLo: item.completed ? '#15542d' : '#1b2238',
        borderWidth: 2,
      });

      // 左侧成就像素徽章槽
      drawInsetSlot(ctx, { x: rect.x + 10, y: rect.y + 10, w: 26, h: 26 }, {
        bg: item.completed ? '#1c7838' : '#121829',
        border: item.completed ? '#75f7a3' : theme.panelBorder,
      });
      drawPixelIcon(ctx, item.completed ? 'check' : 'trophy', rect.x + 23, rect.y + 23, 14);

      drawShadowText(ctx, item.mission.name, rect.x + 42, rect.y + 28, {
        font: `bold 14px ${UI_FONT}`,
        color: item.completed ? '#88ffaf' : '#fff8e6',
      });

      // 右上角军令奖励铭牌
      const tag: Rect = { x: rect.x + rect.w - 58, y: rect.y + 11, w: 48, h: 22 };
      drawInsetSlot(ctx, tag, {
        bg: item.completed ? '#1b7035' : '#57390f',
        border: item.completed ? '#75f7a3' : '#ffd452',
      });
      drawPixelIcon(ctx, 'tally', tag.x + 12, tag.y + 11, 11);
      drawShadowText(ctx, `+${item.mission.rewardPackPoints}`, tag.x + tag.w - 6, tag.y + 15, {
        font: `bold 11.5px ${MONO_FONT}`,
        color: '#ffffff',
        align: 'right',
      });

      // 经典像素进度条
      drawPixelBar(ctx, { x: rect.x + 12, y: rect.y + 46, w: rect.w - 24, h: 12 }, item.progress, {
        track: '#0e1322',
        fill: item.completed ? '#4ce082' : '#e8ad30',
        fillHi: item.completed ? '#b0ffd0' : '#fff0a6',
        segments: 5,
      });

      const shortMetric =
        item.mission.metric === 'totalKills'
          ? '击敌'
          : item.mission.metric === 'totalSurvivalSec'
            ? '坚守'
            : item.mission.metric === 'totalPacksOpened'
              ? '拆包'
              : item.mission.metric === 'highestWave'
                ? '波次'
                : item.mission.metric === 'totalBossesKilled'
                  ? 'Boss'
                  : '闪卡';

      drawShadowText(
        ctx,
        item.completed ? '已达成 · 军令已生效' : `${shortMetric}  ${item.current} / ${item.target}`,
        rect.x + 12,
        rect.y + 78,
        {
          font: `bold 11.5px ${item.completed ? UI_FONT : MONO_FONT}`,
          color: item.completed ? '#78f5a3' : theme.textSecondary,
        }
      );
    });
  }

  // ==================== V2-C 局内清波「战地军策 3 选 1」弹窗 ====================

  private drawDecreeChoiceModal(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    theme: ThemePalette
  ): void {
    const choices = state.pendingDecreeChoices;
    if (!choices || choices.length === 0) return;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 8, 18, 0.8)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // 顶部军策横幅
    const headerRect: Rect = { x: 34, y: 156, w: 472, h: 92 };
    drawGothicPanel(ctx, headerRect, {
      bgTop: '#2a1d10',
      bgBottom: '#16100a',
      frameHi: '#ffe88c',
      frameMid: '#d49a35',
      frameLo: '#5c3c0e',
      borderWidth: 3,
      cornerStuds: true,
    });
    drawShadowText(ctx, '📜 战地军策 · 三选一', LOGICAL_WIDTH / 2, headerRect.y + 40, {
      font: `bold 24px ${UI_FONT}`,
      color: '#ffe680',
      align: 'center',
      outline: true,
    });
    drawShadowText(
      ctx,
      `清波嘉奖 · 仅本局生效（当前已领 ${state.activeDecreeIds.length} 条军策）`,
      LOGICAL_WIDTH / 2,
      headerRect.y + 70,
      {
        font: `bold 13px ${UI_FONT}`,
        color: '#d8c8a0',
        align: 'center',
      }
    );

    choices.forEach((decreeId, idx) => {
      const rect = UI_RECTS.decreeChoiceRects[idx];
      if (!rect) return;
      const def = getDecreeDef(decreeId);

      drawGothicPanel(ctx, rect, {
        bgTop: theme.cardBg,
        bgBottom: '#0f1424',
        frameHi: '#fff0b3',
        frameMid: def.color,
        frameLo: '#1c243d',
        borderWidth: 2.5,
        cornerStuds: true,
      });

      // 左侧流派标签槽
      const tagRect: Rect = { x: rect.x + 16, y: rect.y + 18, w: 54, h: 26 };
      drawInsetSlot(ctx, tagRect, {
        bg: '#161c30',
        border: def.color,
      });
      drawShadowText(ctx, def.tag, tagRect.x + tagRect.w / 2, tagRect.y + 18, {
        font: `bold 12px ${UI_FONT}`,
        color: def.color,
        align: 'center',
      });

      // 军策名称
      drawShadowText(ctx, def.name, rect.x + 82, rect.y + 38, {
        font: `bold 20px ${UI_FONT}`,
        color: '#fff8e6',
        outline: true,
      });

      // 军策效果说明（自动按宽折行）
      ctx.font = `bold 13.5px ${UI_FONT}`;
      const lines = wrapLinesByWidth(ctx, def.description, rect.w - 134, 2);
      lines.forEach((line, lIdx) => {
        drawShadowText(ctx, line, rect.x + 18, rect.y + 74 + lIdx * 22, {
          font: `bold 13.5px ${UI_FONT}`,
          color: '#dce6ff',
        });
      });

      // 右侧确认按钮
      const pickBtn: Rect = { x: rect.x + rect.w - 102, y: rect.y + 34, w: 86, h: 58 };
      drawBevelButton(ctx, pickBtn, VS_BUTTON_PRESETS.green, { goldTrim: true });
      drawShadowText(ctx, '选  定', pickBtn.x + pickBtn.w / 2, pickBtn.y + 35, {
        font: `bold 15px ${UI_FONT}`,
        color: '#ffffff',
        align: 'center',
        outline: true,
      });
    });

    // V2-D 军策金币重随按钮
    const rerollCost = Math.min(20000, 200 * 2 ** state.decreeRerollCount);
    const totalGold = state.save.gold + state.runGold;
    const canReroll = totalGold >= rerollCost;
    const rBtn = UI_RECTS.decreeRerollBtn;
    drawBevelButton(ctx, rBtn, canReroll ? VS_BUTTON_PRESETS.gold : VS_BUTTON_PRESETS.disabled, {
      goldTrim: canReroll,
    });
    drawShadowText(
      ctx,
      `🔄 消耗 ${rerollCost} 金币刷新军策（总金币 ${totalGold}）`,
      rBtn.x + rBtn.w / 2,
      rBtn.y + 34,
      {
        font: `bold 13.5px ${UI_FONT}`,
        color: canReroll ? '#fff9d6' : '#8590b0',
        align: 'center',
        outline: true,
      }
    );

    ctx.restore();
  }

  // ==================== V2-D 通关第 6 章「凯旋结算 / 踏入无尽轮回」抉择弹窗 ====================

  private drawEndlessPromptModal(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    theme: ThemePalette
  ): void {
    ctx.save();
    ctx.fillStyle = 'rgba(5, 8, 18, 0.84)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const card: Rect = { x: 30, y: 276, w: 480, h: 344 };
    drawGothicPanel(ctx, card, {
      bgTop: theme.panelBg,
      bgBottom: '#0d101c',
      frameHi: '#ffe88c',
      frameMid: '#d49a35',
      frameLo: '#5c3c0e',
      borderWidth: 3,
      cornerStuds: true,
    });

    const ascName = getAscensionProfile(state.ascensionTier).name;
    drawShadowText(ctx, '🏆 虎牢终战凯旋！', LOGICAL_WIDTH / 2, card.y + 52, {
      font: `bold 26px ${UI_FONT}`,
      color: '#ffe680',
      align: 'center',
      outline: true,
    });
    drawShadowText(
      ctx,
      `已攻克【${ascName}】全部 6 章 · 进度与天劫解锁已安全存档！`,
      LOGICAL_WIDTH / 2,
      card.y + 88,
      {
        font: `bold 13px ${UI_FONT}`,
        color: '#88ffaf',
        align: 'center',
      }
    );

    const infoBox: Rect = { x: card.x + 22, y: card.y + 114, w: card.w - 44, h: 98 };
    drawInsetSlot(ctx, infoBox, {
      bg: '#141828',
      border: '#594270',
    });
    ctx.font = `bold 13px ${UI_FONT}`;
    const desc =
      '是否携当前终极神装阵容踏入【无尽轮回】？敌军将按圈数指数暴涨（第2圈起触发双Boss），考验阵容极限并记录最高波次！';
    const lines = wrapLinesByWidth(ctx, desc, infoBox.w - 24, 3);
    lines.forEach((line, i) => {
      drawShadowText(ctx, line, infoBox.x + 12, infoBox.y + 30 + i * 24, {
        font: `bold 13px ${UI_FONT}`,
        color: '#dce6ff',
      });
    });

    // 左：见好就收凯旋结算
    const sBtn = UI_RECTS.endlessSettleBtn;
    drawBevelButton(ctx, sBtn, VS_BUTTON_PRESETS.gold, { goldTrim: true });
    drawShadowText(ctx, '🏆 凯旋结算', sBtn.x + sBtn.w / 2, sBtn.y + 34, {
      font: `bold 16px ${UI_FONT}`,
      color: '#fff9d6',
      align: 'center',
      outline: true,
    });
    drawShadowText(ctx, '回城升级 / 切更高天劫', sBtn.x + sBtn.w / 2, sBtn.y + 58, {
      font: `bold 11px ${UI_FONT}`,
      color: '#e8d8a0',
      align: 'center',
    });

    // 右：继续无尽轮回
    const cBtn = UI_RECTS.endlessContinueBtn;
    drawBevelButton(ctx, cBtn, VS_BUTTON_PRESETS.green, { goldTrim: true });
    drawShadowText(ctx, '🔥 踏入无尽', cBtn.x + cBtn.w / 2, cBtn.y + 34, {
      font: `bold 16px ${UI_FONT}`,
      color: '#ffffff',
      align: 'center',
      outline: true,
    });
    drawShadowText(ctx, '继续推波冲无尽纪录', cBtn.x + cBtn.w / 2, cBtn.y + 58, {
      font: `bold 11px ${UI_FONT}`,
      color: '#c8ffdc',
      align: 'center',
    });

    ctx.restore();
  }

  // ==================== 主题切换弹窗 ====================

  private drawThemePickerPopover(
    ctx: CanvasRenderingContext2D,
    ui: UiViewState,
    theme: ThemePalette
  ): void {
    const pop = UI_RECTS.themePopover;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(pop.x + 4, pop.y + 6, pop.w, pop.h);

    drawGothicPanel(ctx, pop, {
      bgTop: theme.panelBg,
      bgBottom: theme.panelBgBottom,
      frameHi: theme.panelBorderHi,
      frameMid: theme.panelBorder,
      frameLo: theme.panelBorderLo,
      borderWidth: 3,
      cornerStuds: true,
    });

    THEMES.forEach((t, idx) => {
      const rect = UI_RECTS.themeSwatchRects[idx];
      const active = ui.themeId === t.id;
      drawInsetSlot(ctx, rect, {
        bg: t.cardBg,
        border: active ? '#ffe055' : t.panelBorder,
        activeGlow: active ? 'rgba(255, 224, 85, 0.25)' : undefined,
      });

      t.swatch.forEach((color, sIdx) => {
        const sx = rect.x + 28 + sIdx * 28;
        const sy = rect.y + 14;
        ctx.fillStyle = '#090b12';
        ctx.fillRect(sx - 1, sy - 1, 18, 18);
        ctx.fillStyle = color;
        ctx.fillRect(sx, sy, 16, 16);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(sx, sy, 16, 3);
      });

      drawShadowText(ctx, active ? `★ ${t.name}` : t.name, rect.x + rect.w / 2, rect.y + 52, {
        font: `bold 13px ${UI_FONT}`,
        color: active ? '#ffe066' : t.textPrimary,
        align: 'center',
      });
    });
    ctx.restore();
  }
}
