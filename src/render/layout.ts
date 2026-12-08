import { LAYOUT } from '../core/constants';
import type { UpgradeBranch, UpgradeNodeDef } from '../core/types';
import type { ThemeId } from './themes';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PrepTab = 'tree' | 'shop' | 'collection' | 'missions';

export interface UiViewState {
  activeTab: PrepTab;
  activeBranch: UpgradeBranch;
  selectedUpgradeId: string;
  selectedCardId: string;
  themeId: ThemeId;
  themePickerOpen: boolean;
}

export function pointInRect(px: number, py: number, rect: Rect): boolean {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

/** 左侧「系统 / 兵种」行标签坐标 */
export const TREE_GROUP_LABELS = {
  system: { x: 28, y: 180, w: 32, h: 36 } as Rect,
  unit: { x: 28, y: 222, w: 32, h: 36 } as Rect,
} as const;

/** 顶部 2 行 × 4 列专页切换栏（上排：全局系统；下排：兵种专精；总右缘对齐 x=512） */
export const TREE_BRANCH_TABS: Readonly<Record<UpgradeBranch, Rect>> = {
  // 第一行：全局系统
  base: { x: 66, y: 180, w: 107, h: 36 },
  click: { x: 179, y: 180, w: 107, h: 36 },
  pack: { x: 292, y: 180, w: 107, h: 36 },
  fire: { x: 405, y: 180, w: 107, h: 36 },
  // 第二行：兵种专精
  militia: { x: 66, y: 222, w: 107, h: 36 },
  shield: { x: 179, y: 222, w: 107, h: 36 },
  ranged: { x: 292, y: 222, w: 107, h: 36 },
  hero: { x: 405, y: 222, w: 107, h: 36 },
};

/** 零拖拽大卡片树主容器 */
export const TREE_VIEW_RECT: Rect = { x: 28, y: 266, w: 484, h: 376 };

/**
 * 计算每个专页内 1 ➔ 2 ➔ 2 大卡片节点的固定锚点矩形（零拖拽、零重叠）
 */
export function getBranchNodeRect(node: UpgradeNodeDef): Rect {
  if (node.tier === 1) {
    return { x: 100, y: 306, w: 340, h: 78 };
  }
  const x = node.slot === 'left' ? 40 : 278;
  if (node.tier === 2) {
    return { x, y: 414, w: 222, h: 88 };
  }
  return { x, y: 530, w: 222, h: 94 };
}

export function getQueuedMiniPackRect(index: number): Rect {
  const cols = 6;
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: 42 + col * 52,
    y: 564 + row * 44,
    w: 42,
    h: 40,
  };
}

/** 战前购包页底部 3 列 × 2 行「传世宝物」佩戴卡槽矩形（y: 702..796） */
export function getRelicSlotRect(index: number): Rect {
  const cols = 3;
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: 38 + col * 157,
    y: 702 + row * 50,
    w: 150,
    h: 44,
  };
}

/** 每个已解锁宝物槽右侧的「精炼」金币快捷按钮 */
export function getRelicRefineBtnRect(index: number): Rect {
  const slot = getRelicSlotRect(index);
  return {
    x: slot.x + slot.w - 44,
    y: slot.y + 4,
    w: 40,
    h: slot.h - 8,
  };
}

/** 图鉴页 3 列 × 4 行收藏卡槽矩形（总宽 484，y: 256..632） */
export function getCollectionCardRect(index: number): Rect {
  const cols = 3;
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: 28 + col * 164,
    y: 256 + row * 96,
    w: 156,
    h: 88,
  };
}

export const UI_RECTS = {
  retreatBtn: { x: 354, y: 14, w: 38, h: 42 } as Rect,
  speedBtn: { x: 396, y: 14, w: 40, h: 42 } as Rect,
  muteBtn: { x: 440, y: 14, w: 40, h: 42 } as Rect,
  themeBtn: { x: 484, y: 14, w: 42, h: 42 } as Rect,

  prepThemeBtn: { x: 444, y: 24, w: 68, h: 34 } as Rect,

  themePopover: { x: 86, y: 66, w: 438, h: 92 } as Rect,
  themeSwatchRects: [
    { x: 100, y: 80, w: 130, h: 64 },
    { x: 240, y: 80, w: 130, h: 64 },
    { x: 380, y: 80, w: 130, h: 64 },
  ] as readonly Rect[],

  arenaArea: {
    x: LAYOUT.arenaLeft,
    y: LAYOUT.arenaTop,
    w: LAYOUT.arenaRight - LAYOUT.arenaLeft,
    h: LAYOUT.arenaBottom - LAYOUT.arenaTop,
  } as Rect,

  settlementPanel: { x: 16, y: 16, w: 508, h: 928 } as Rect,

  tabs: {
    tree: { x: 28, y: 126, w: 122, h: 46 } as Rect,
    shop: { x: 166, y: 126, w: 124, h: 46 } as Rect,
    collection: { x: 296, y: 126, w: 110, h: 46 } as Rect,
    missions: { x: 412, y: 126, w: 100, h: 46 } as Rect,
  },

  // Tab 1: 底部选中节点详情与点亮条
  nodeDetailCard: { x: 28, y: 650, w: 484, h: 152 } as Rect,
  nodeUpgradeBtn: { x: 356, y: 684, w: 140, h: 84 } as Rect,

  // Tab 2: 战前购包 + 传世宝物佩戴栏
  shopPackCards: {
    pack_militia: { x: 28, y: 236, w: 484, h: 90 } as Rect,
    pack_elite: { x: 28, y: 334, w: 484, h: 90 } as Rect,
    pack_legend: { x: 28, y: 432, w: 484, h: 90 } as Rect,
  },
  shopQueueBox: { x: 28, y: 530, w: 484, h: 130 } as Rect,
  shopAutoFillBtn: { x: 374, y: 562, w: 124, h: 40 } as Rect,
  shopClearBtn: { x: 374, y: 608, w: 124, h: 40 } as Rect,
  shopRelicBox: { x: 28, y: 668, w: 484, h: 136 } as Rect,

  // 局内清波「战地军策 3 选 1」弹窗选项卡片 + 金币刷新重随按钮
  decreeChoiceRects: [
    { x: 34, y: 266, w: 472, h: 126 },
    { x: 34, y: 408, w: 472, h: 126 },
    { x: 34, y: 550, w: 472, h: 126 },
  ] as readonly Rect[],
  decreeRerollBtn: { x: 100, y: 696, w: 340, h: 56 } as Rect,

  // 通关第 6 章后「凯旋结算 / 踏入无尽轮回」抉择弹窗按钮
  endlessSettleBtn: { x: 48, y: 516, w: 212, h: 76 } as Rect,
  endlessContinueBtn: { x: 280, y: 516, w: 212, h: 76 } as Rect,

  // 底部智能流转 CTA
  quickLaunchBtn: { x: 28, y: 816, w: 130, h: 66 } as Rect,
  nextToShopBtn: { x: 168, y: 816, w: 344, h: 66 } as Rect,
  fullLaunchBtn: { x: 28, y: 816, w: 484, h: 66 } as Rect,

  // 底部左半：战役章节选择器；右半：乱世天劫 1~10 阶难度选择器
  chapterPrevBtn: { x: 28, y: 890, w: 40, h: 40 } as Rect,
  chapterLabelBox: { x: 72, y: 890, w: 148, h: 40 } as Rect,
  chapterNextBtn: { x: 224, y: 890, w: 40, h: 40 } as Rect,
  ascPrevBtn: { x: 276, y: 890, w: 40, h: 40 } as Rect,
  ascLabelBox: { x: 320, y: 890, w: 148, h: 40 } as Rect,
  ascNextBtn: { x: 472, y: 890, w: 40, h: 40 } as Rect,
} as const;
