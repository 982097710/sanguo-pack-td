import { CARD_MAP } from '../data/cards';
import { UPGRADE_MAP } from '../data/tech';
import type { SaveData } from './types';

/**
 * 跨平台存档接口（纯 TypeScript，零 DOM / 平台 API 依赖）
 */
export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export const SAVE_KEY = 'sanguo_pack_td_save_v2';
const LEGACY_NODE_REFUND_GOLD = 60;

export function createDefaultSave(): SaveData {
  return {
    version: 8,
    gold: 0,
    highestWave: 0,
    bestKills: 0,
    totalRuns: 0,
    totalKills: 0,
    totalSurvivalSec: 0,
    totalPacksOpened: 0,
    totalPackCrits: 0,
    totalBossesKilled: 0,
    totalFoilsPulled: 0,
    completedMissionIds: [],
    unlockedUpgradeIds: [],
    discoveredCardIds: [],
    foilCardIds: [],
    clearedChapters: [],
    selectedChapter: 1,
    unlockedRelicIds: [],
    equippedRelicIds: [],
    relicLevels: {},
    maxClearedAscension: -1,
    selectedAscension: 0,
    bestEndlessWave: 0,
  };
}

export class MemoryStorageAdapter implements StorageAdapter {
  private readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }
}

export function loadSave(adapter: StorageAdapter): SaveData {
  const raw = adapter.getItem(SAVE_KEY);
  if (!raw) return createDefaultSave();
  try {
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const defaults = createDefaultSave();
    const rawUpgrades = Array.isArray(parsed.unlockedUpgradeIds) ? parsed.unlockedUpgradeIds : [];
    const validUpgrades: string[] = [];
    let legacyRemovedCount = 0;
    for (const id of rawUpgrades) {
      if (typeof id === 'string' && UPGRADE_MAP[id]) {
        if (!validUpgrades.includes(id)) validUpgrades.push(id);
      } else if (typeof id === 'string') {
        legacyRemovedCount += 1;
      }
    }
    const baseGold = typeof parsed.gold === 'number' && Number.isFinite(parsed.gold) ? parsed.gold : defaults.gold;
    const totalPackCrits =
      typeof parsed.totalPackCrits === 'number' && Number.isFinite(parsed.totalPackCrits)
        ? parsed.totalPackCrits
        : defaults.totalPackCrits;
    const sanitizeCardIds = (rawList: unknown): string[] => {
      if (!Array.isArray(rawList)) return [];
      const out: string[] = [];
      for (const id of rawList) {
        if (typeof id === 'string' && CARD_MAP[id] && !CARD_MAP[id].uncollectible && !out.includes(id)) {
          out.push(id);
        }
      }
      return out;
    };
    return {
      ...defaults,
      ...parsed,
      version: defaults.version,
      gold: baseGold + legacyRemovedCount * LEGACY_NODE_REFUND_GOLD,
      totalPackCrits,
      completedMissionIds: Array.isArray(parsed.completedMissionIds)
        ? [...parsed.completedMissionIds]
        : defaults.completedMissionIds,
      unlockedUpgradeIds: validUpgrades,
      discoveredCardIds: sanitizeCardIds(parsed.discoveredCardIds),
      foilCardIds: sanitizeCardIds(parsed.foilCardIds),
      clearedChapters: Array.isArray(parsed.clearedChapters)
        ? parsed.clearedChapters.filter((c): c is number => typeof c === 'number' && c >= 1 && c <= 6)
        : defaults.clearedChapters,
      selectedChapter:
        typeof parsed.selectedChapter === 'number' && parsed.selectedChapter >= 1 && parsed.selectedChapter <= 6
          ? Math.floor(parsed.selectedChapter)
          : defaults.selectedChapter,
      unlockedRelicIds: Array.isArray(parsed.unlockedRelicIds)
        ? [...parsed.unlockedRelicIds]
        : defaults.unlockedRelicIds,
      equippedRelicIds: Array.isArray(parsed.equippedRelicIds)
        ? [...parsed.equippedRelicIds].slice(0, 2)
        : defaults.equippedRelicIds,
      relicLevels:
        parsed.relicLevels && typeof parsed.relicLevels === 'object'
          ? { ...parsed.relicLevels }
          : defaults.relicLevels,
      maxClearedAscension: (() => {
        const cleared = Array.isArray(parsed.clearedChapters) ? parsed.clearedChapters : [];
        const raw =
          typeof parsed.maxClearedAscension === 'number' && Number.isFinite(parsed.maxClearedAscension)
            ? Math.floor(parsed.maxClearedAscension)
            : -1;
        // 兼容老存档：已首通第 6 章的老玩家自动解锁天劫 1 阶
        if (cleared.includes(6) && raw < 0) return 0;
        return Math.max(-1, Math.min(10, raw));
      })(),
      selectedAscension:
        typeof parsed.selectedAscension === 'number' && Number.isFinite(parsed.selectedAscension)
          ? Math.max(0, Math.min(10, Math.floor(parsed.selectedAscension)))
          : defaults.selectedAscension,
      bestEndlessWave:
        typeof parsed.bestEndlessWave === 'number' && Number.isFinite(parsed.bestEndlessWave)
          ? Math.max(0, Math.floor(parsed.bestEndlessWave))
          : defaults.bestEndlessWave,
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(adapter: StorageAdapter, data: SaveData): void {
  adapter.setItem(SAVE_KEY, JSON.stringify(data));
}

export function clearSave(adapter: StorageAdapter): void {
  if (adapter.removeItem) {
    adapter.removeItem(SAVE_KEY);
  } else {
    adapter.setItem(SAVE_KEY, JSON.stringify(createDefaultSave()));
  }
}
