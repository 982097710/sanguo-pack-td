/**
 * 吸血鬼幸存者（Vampire Survivors）哥特像素风格三套配色方案
 * - 默认主题：血月暗夜（dark_lacquer），复刻 VS 经典暗靛蓝面板 + 鎏金倒角框 + 绯红锦带 + 翡翠确认钮
 * - 主题二：幽城古塔（jade_scroll），复刻 Gallo Tower 深青石廊 + 秘银青玉微光
 * - 主题三：苍冥古卷（ink_paper），复刻 Inlaid Library 暗木鎏金典籍风
 * （保留既有 ThemeId 键名确保存档与外部引用 100% 兼容）
 */

export type ThemeId = 'ink_paper' | 'dark_lacquer' | 'jade_scroll';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  swatch: [string, string, string];
  pageBg: string;
  canvasBg: string;
  hudTop: string;
  hudBottom: string;
  hudBorder: string;
  hudPillBg: string;
  hudPillStroke: string;
  arenaCenter: string;
  arenaMid: string;
  arenaEdge: string;
  arenaRoad: string;
  arenaRing: string;
  arenaBorder: string;
  tentGradTop: string;
  tentGradBottom: string;
  tentStroke: string;
  towerFill: string;
  towerRoof: string;
  towerRingTrack: string;
  towerRingFill: string;
  overlayBackdrop: string;
  panelBg: string;
  panelBgBottom: string;
  panelBorder: string;
  panelBorderHi: string;
  panelBorderLo: string;
  ribbonTop: string;
  ribbonBottom: string;
  cardBg: string;
  cardBgMuted: string;
  cardBorder: string;
  treeBg: string;
  edgeLocked: string;
  edgeUnlocked: string;
  edgeActive: string;
  nodeLockedBg: string;
  nodeUnlockedBg: string;
  nodeOwnedBg: string;
  nodeMaxedBg: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textAccent: string;
  textPositive: string;
  textWarning: string;
  ctaPrimaryBg: string;
  ctaPrimaryBorder: string;
  ctaPrimaryText: string;
  ctaSuccessBg: string;
  ctaSuccessBorder: string;
  ctaSuccessText: string;
  ctaNextBg: string;
  ctaNextBorder: string;
  ctaNextText: string;
  ctaDisabledBg: string;
  ctaDisabledBorder: string;
  ctaDisabledText: string;
  tabActiveBg: string;
  tabActiveBorder: string;
  tabActiveText: string;
  tabInactiveBg: string;
  tabInactiveBorder: string;
  tabInactiveText: string;
  isLight: boolean;
}

export const THEMES: readonly ThemePalette[] = [
  {
    id: 'dark_lacquer',
    name: '血月暗夜',
    swatch: ['#1f2947', '#e0b04f', '#c92e3a'],
    pageBg: '#090b12',
    canvasBg: '#0e111b',
    hudTop: '#242e4d',
    hudBottom: '#161d33',
    hudBorder: '#d9a84a',
    hudPillBg: '#12182b',
    hudPillStroke: '#b88c3b',
    arenaCenter: '#222b26',
    arenaMid: '#1a221f',
    arenaEdge: '#121718',
    arenaRoad: 'rgba(180, 175, 165, 0.08)',
    arenaRing: 'rgba(214, 176, 98, 0.16)',
    arenaBorder: '#c99a42',
    tentGradTop: '#cf383c',
    tentGradBottom: '#7a191f',
    tentStroke: '#f2c45a',
    towerFill: '#244b59',
    towerRoof: '#337582',
    towerRingTrack: 'rgba(24, 42, 56, 0.85)',
    towerRingFill: '#5ee8ff',
    overlayBackdrop: 'rgba(6, 7, 14, 0.84)',
    panelBg: '#232e4d',
    panelBgBottom: '#141a2e',
    panelBorder: '#d9a84a',
    panelBorderHi: '#ffea9e',
    panelBorderLo: '#7a5218',
    ribbonTop: '#cf303c',
    ribbonBottom: '#7d1520',
    cardBg: '#19223b',
    cardBgMuted: '#121829',
    cardBorder: '#50618f',
    treeBg: '#101526',
    edgeLocked: '#3c486b',
    edgeUnlocked: '#e6b852',
    edgeActive: '#57eb87',
    nodeLockedBg: '#151b2e',
    nodeUnlockedBg: '#222d4d',
    nodeOwnedBg: '#1b3b2d',
    nodeMaxedBg: '#423318',
    textPrimary: '#fff8e6',
    textSecondary: '#c4d0f0',
    textMuted: '#7885a8',
    textAccent: '#ffd859',
    textPositive: '#68f294',
    textWarning: '#ff7078',
    ctaPrimaryBg: '#c92e3a',
    ctaPrimaryBorder: '#ffd45c',
    ctaPrimaryText: '#fff9e6',
    ctaSuccessBg: '#279144',
    ctaSuccessBorder: '#6df092',
    ctaSuccessText: '#ffffff',
    ctaNextBg: '#cf8b23',
    ctaNextBorder: '#ffe480',
    ctaNextText: '#fffaf0',
    ctaDisabledBg: '#232838',
    ctaDisabledBorder: '#434b66',
    ctaDisabledText: '#7a839e',
    tabActiveBg: '#324e8a',
    tabActiveBorder: '#ffd45c',
    tabActiveText: '#fff9e6',
    tabInactiveBg: '#161d33',
    tabInactiveBorder: '#3c4a73',
    tabInactiveText: '#9aa8cc',
    isLight: false,
  },
  {
    id: 'jade_scroll',
    name: '幽城古塔',
    swatch: ['#152c36', '#5ad6c3', '#e8be64'],
    pageBg: '#081217',
    canvasBg: '#0d1a21',
    hudTop: '#1c3542',
    hudBottom: '#11222b',
    hudBorder: '#69bdb0',
    hudPillBg: '#0e1d24',
    hudPillStroke: '#57a89c',
    arenaCenter: '#1d3238',
    arenaMid: '#15262c',
    arenaEdge: '#0e1a1f',
    arenaRoad: 'rgba(130, 214, 206, 0.08)',
    arenaRing: 'rgba(116, 224, 210, 0.16)',
    arenaBorder: '#5eb5a8',
    tentGradTop: '#cf483c',
    tentGradBottom: '#78201c',
    tentStroke: '#f5d278',
    towerFill: '#215463',
    towerRoof: '#338496',
    towerRingTrack: 'rgba(20, 56, 68, 0.85)',
    towerRingFill: '#78f7e6',
    overlayBackdrop: 'rgba(5, 13, 18, 0.85)',
    panelBg: '#19313d',
    panelBgBottom: '#0f1f29',
    panelBorder: '#66bfb0',
    panelBorderHi: '#b5fff0',
    panelBorderLo: '#2f6e68',
    ribbonTop: '#b8323e',
    ribbonBottom: '#6b1620',
    cardBg: '#122630',
    cardBgMuted: '#0d1c24',
    cardBorder: '#3e7378',
    treeBg: '#0b1820',
    edgeLocked: '#2c535c',
    edgeUnlocked: '#ebd06e',
    edgeActive: '#68f2b8',
    nodeLockedBg: '#112129',
    nodeUnlockedBg: '#1b3542',
    nodeOwnedBg: '#174038',
    nodeMaxedBg: '#3d341a',
    textPrimary: '#f2fcf8',
    textSecondary: '#aed6d0',
    textMuted: '#68918f',
    textAccent: '#ffe073',
    textPositive: '#73f7bc',
    textWarning: '#ff827a',
    ctaPrimaryBg: '#bf343e',
    ctaPrimaryBorder: '#ffe073',
    ctaPrimaryText: '#fff9eb',
    ctaSuccessBg: '#228765',
    ctaSuccessBorder: '#73f7bc',
    ctaSuccessText: '#ffffff',
    ctaNextBg: '#c98824',
    ctaNextBorder: '#ffe073',
    ctaNextText: '#fff9e6',
    ctaDisabledBg: '#182b33',
    ctaDisabledBorder: '#35545e',
    ctaDisabledText: '#6c8b94',
    tabActiveBg: '#235663',
    tabActiveBorder: '#ffe073',
    tabActiveText: '#fff8e0',
    tabInactiveBg: '#11232c',
    tabInactiveBorder: '#305761',
    tabInactiveText: '#8cb8bc',
    isLight: false,
  },
  {
    id: 'ink_paper',
    name: '苍冥古卷',
    swatch: ['#3b2d22', '#e0b35a', '#a8342a'],
    pageBg: '#120d0a',
    canvasBg: '#1c1510',
    hudTop: '#3d3024',
    hudBottom: '#291f17',
    hudBorder: '#d9a952',
    hudPillBg: '#211912',
    hudPillStroke: '#b5883e',
    arenaCenter: '#382f25',
    arenaMid: '#2e261e',
    arenaEdge: '#211b15',
    arenaRoad: 'rgba(220, 190, 130, 0.09)',
    arenaRing: 'rgba(224, 184, 106, 0.18)',
    arenaBorder: '#bf9347',
    tentGradTop: '#cf4234',
    tentGradBottom: '#7d2018',
    tentStroke: '#f5cc6c',
    towerFill: '#335c4b',
    towerRoof: '#478269',
    towerRingTrack: 'rgba(38, 66, 54, 0.8)',
    towerRingFill: '#7ee6c4',
    overlayBackdrop: 'rgba(16, 11, 8, 0.84)',
    panelBg: '#382c21',
    panelBgBottom: '#241b14',
    panelBorder: '#d6a54b',
    panelBorderHi: '#fce5a2',
    panelBorderLo: '#785219',
    ribbonTop: '#b53028',
    ribbonBottom: '#6e1714',
    cardBg: '#2b2118',
    cardBgMuted: '#211912',
    cardBorder: '#6e573e',
    treeBg: '#1c1510',
    edgeLocked: '#544333',
    edgeUnlocked: '#ebb954',
    edgeActive: '#66e08c',
    nodeLockedBg: '#241c15',
    nodeUnlockedBg: '#382b20',
    nodeOwnedBg: '#243b2a',
    nodeMaxedBg: '#4d3919',
    textPrimary: '#fff5e0',
    textSecondary: '#dbcaa8',
    textMuted: '#99876c',
    textAccent: '#ffd666',
    textPositive: '#78f09c',
    textWarning: '#ff8073',
    ctaPrimaryBg: '#b8322a',
    ctaPrimaryBorder: '#ffd466',
    ctaPrimaryText: '#fff9eb',
    ctaSuccessBg: '#288248',
    ctaSuccessBorder: '#78f09c',
    ctaSuccessText: '#ffffff',
    ctaNextBg: '#c98120',
    ctaNextBorder: '#ffe07a',
    ctaNextText: '#fffaf0',
    ctaDisabledBg: '#2e241c',
    ctaDisabledBorder: '#574636',
    ctaDisabledText: '#8c7a66',
    tabActiveBg: '#5e3d22',
    tabActiveBorder: '#ffd466',
    tabActiveText: '#fff6db',
    tabInactiveBg: '#261d16',
    tabInactiveBorder: '#574534',
    tabInactiveText: '#bda98c',
    isLight: false,
  },
];

export const THEME_MAP: Readonly<Record<ThemeId, ThemePalette>> = {
  dark_lacquer: THEMES[0],
  jade_scroll: THEMES[1],
  ink_paper: THEMES[2],
};

import type { StorageAdapter } from '../core/storage';

export const THEME_STORAGE_KEY = 'sanguo_pack_td_theme_v2';

let themeStorageAdapter: StorageAdapter | null = null;

export function setThemeStorageAdapter(adapter: StorageAdapter): void {
  themeStorageAdapter = adapter;
}

export function loadSavedThemeId(): ThemeId {
  try {
    const raw = themeStorageAdapter
      ? themeStorageAdapter.getItem(THEME_STORAGE_KEY)
      : window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'ink_paper' || raw === 'dark_lacquer' || raw === 'jade_scroll') {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'dark_lacquer';
}

export function saveThemeId(id: ThemeId): void {
  try {
    if (themeStorageAdapter) {
      themeStorageAdapter.setItem(THEME_STORAGE_KEY, id);
    } else {
      window.localStorage.setItem(THEME_STORAGE_KEY, id);
    }
  } catch {
    // ignore
  }
}

export function applyThemeToDocument(theme: ThemePalette): void {
  try {
    document.body.style.background = `radial-gradient(circle at 50% 40%, ${theme.panelBg} 0%, ${theme.pageBg} 70%)`;
    const wrap = document.getElementById('stage-wrap');
    if (wrap) {
      wrap.style.background = theme.canvasBg;
      wrap.style.borderColor = theme.panelBorder;
    }
  } catch {
    // ignore
  }
}
