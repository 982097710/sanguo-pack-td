import { getAscensionProfile } from '../data/ascension';
import { getCardDef } from '../data/cards';
import { DECREES, getDecreeDef } from '../data/decrees';
import { getPackDef } from '../data/packs';
import { getRelicForChapter } from '../data/relics';
import { getUpgradeNodeDef } from '../data/tech';
import { getChapterDef, getChapterWaveDef, TOTAL_CHAPTERS } from '../data/waves';
import {
  activateSkillDrop,
  applySlashSegment,
  spawnDrawnCardAt,
  spawnEnemyFromEdge,
  spawnMapPack,
  spawnSkillDrop,
  stepCombat,
  triggerPackBurst,
} from './combat';
import { ARROW_TOWER_SLOTS, MAX_SIM_STEP, SUPPLY_TOWER_POS, TENT_POS, WAVE_PREP_DURATION } from './constants';
import {
  buildRunSummary,
  getMaxUnlockedAscension,
  getMaxUnlockedChapter,
  getRunModifiers,
  isPackUnlocked,
  purchaseUpgradeNode,
  refineRelicInSave,
  settleRunIntoSave,
} from './meta';
import { openPack } from './pack';
import { loadSave, MemoryStorageAdapter, persistSave, type StorageAdapter } from './storage';
import type {
  DecreeId,
  DrawnCard,
  GameEvent,
  GameState,
  MapPackEntity,
  RelicId,
  Rng,
  RunSummary,
  SkillDropEntity,
} from './types';
import { buildWaveRuntime, createInitialWaveState, stepWaveScheduler, type WaveProvider } from './wave';

export interface GameEngineOptions {
  storage?: StorageAdapter;
  getWave?: WaveProvider;
  rng?: Rng;
  /** 首次进游戏默认赠送的开局卡包数（默认 2 个乡勇包） */
  starterPacks?: number;
}

/**
 * 中心主帐 360° 守卫引擎（纯 TS，零 DOM 依赖）：
 * - 主帐旁固定 1 座不可摧毁的「军需驿台」，基础每 20s 随机空投 1 个卡包
 * - 战斗开始后不可买包；所有卡包必须在战后「升级备战阶段」用固定军令点数买好，开战瞬间统一随机空投
 */
export class GameEngine {
  private readonly storage: StorageAdapter;
  private readonly getWave: WaveProvider;
  private readonly rng: Rng;
  private readonly starterPacks: number;
  private events: GameEvent[] = [];
  private uidCounter = 1;
  private clearedChaptersInRun: number[] = [];
  private state: GameState;

  constructor(options: GameEngineOptions = {}) {
    this.storage = options.storage ?? new MemoryStorageAdapter();
    this.getWave = options.getWave ?? ((w, ch) => getChapterWaveDef(ch ?? 1, w));
    this.rng = options.rng ?? Math.random;
    this.starterPacks = options.starterPacks ?? 3;
    const save = loadSave(this.storage);
    this.state = this.createRunState(save);
    this.spawnOpeningPacks(this.buildInitialStarterList());
  }

  private buildInitialStarterList(): string[] {
    const list: string[] = [];
    for (let i = 0; i < this.starterPacks; i += 1) {
      list.push('pack_militia');
    }
    return list;
  }

  private createRunState(save: GameState['save']): GameState {
    const modifiers = getRunModifiers(save);
    const maxChapter = getMaxUnlockedChapter(save);
    const chapterId = Math.max(1, Math.min(maxChapter, save.selectedChapter || 1));
    const maxAsc = getMaxUnlockedAscension(save);
    const ascensionTier = Math.max(0, Math.min(maxAsc, save.selectedAscension || 0));
    return {
      phase: 'playing',
      chapterId,
      elapsed: 0,
      speedMultiplier: 1,
      packPoints: 0,
      maxPackPoints: modifiers.maxPackPoints,
      queuedPacks: [],
      runGold: 0,
      tentHp: modifiers.tentMaxHp,
      tentMaxHp: modifiers.tentMaxHp,
      tentHitFlash: 0,
      supplyTower: {
        x: SUPPLY_TOWER_POS.x,
        y: SUPPLY_TOWER_POS.y,
        unlocked: modifiers.supplyTowerUnlocked,
        timer: modifiers.airdropInterval,
        interval: modifiers.airdropInterval,
      },
      arrowTowers: ARROW_TOWER_SLOTS.slice(0, modifiers.arrowTowerCount).map((slot, idx) => ({
        id: idx + 1,
        x: slot.x,
        y: slot.y,
        cooldown: 0.35 + idx * 0.2,
        range: modifiers.arrowTowerRange,
        damage: modifiers.arrowTowerDamage,
        interval: modifiers.arrowTowerInterval,
        shots: modifiers.arrowTowerShots,
        recoilTimer: 0,
      })),
      slashCooldown: 0,
      kills: 0,
      bossesKilled: 0,
      packsOpened: 0,
      packCrits: 0,
      foilsPulled: 0,
      nextEntityId: 1,
      modifiers,
      pity: {
        legendPacksSinceLegendary: 0,
        cardsSinceFoil: 0,
        packsSinceCrit: 0,
        critsSinceSecret: 0,
      },
      wave: createInitialWaveState(this.getWave, chapterId),
      mapPacks: [],
      skillDrops: [],
      armyFrenzyTimer: 0,
      units: [],
      enemies: [],
      projectiles: [],
      zones: [],
      warnings: [],
      pickups: [],
      discoveredInRun: [],
      foilsInRun: [],
      pendingDecreeChoices: null,
      activeDecreeIds: [],
      martyrStacks: 0,
      ascensionTier,
      endlessMode: false,
      endlessLoop: 0,
      totalWaveNumber: (chapterId - 1) * 5 + 1,
      pendingEndlessPrompt: false,
      decreeRerollCount: 0,
      summary: null,
      save,
    };
  }

  private spawnOpeningPacks(packIds: string[]): void {
    const firstSlots = [
      { x: TENT_POS.x - 106, y: TENT_POS.y - 68 },
      { x: TENT_POS.x + 106, y: TENT_POS.y - 54 },
      { x: TENT_POS.x, y: TENT_POS.y + 102 },
    ];
    packIds.forEach((packId, idx) => {
      const override = idx < firstSlots.length && packIds.length <= 3 ? firstSlots[idx] : undefined;
      spawnMapPack(
        this.state,
        packId,
        override ? 'starter' : 'buy',
        this.rng,
        this.emit,
        override
      );
    });

    for (let i = 0; i < this.state.modifiers.bonusLegendStarterPacks; i += 1) {
      spawnMapPack(this.state, 'pack_legend', 'starter', this.rng, this.emit);
    }
  }

  private emit = (event: GameEvent): void => {
    this.events.push(event);
  };

  private createCardUid = (): string => {
    const uid = `card_${this.uidCounter}`;
    this.uidCounter += 1;
    return uid;
  };

  public getState(): GameState {
    return this.state;
  }

  public drainEvents(): GameEvent[] {
    if (this.events.length === 0) return [];
    const batch = this.events;
    this.events = [];
    return batch;
  }

  /**
   * 仅限升级备战阶段（phase === 'settled'）使用军令点数购买下局卡包
   */
  public canBuyPrepPack(packId: string): boolean {
    if (this.state.phase !== 'settled') return false;
    if (!isPackUnlocked(this.state.save, packId)) return false;
    const pack = getPackDef(packId);
    return this.state.packPoints >= pack.pointCost;
  }

  public buyPrepPack(packId: string): boolean {
    if (!this.canBuyPrepPack(packId)) return false;
    const pack = getPackDef(packId);
    this.state.packPoints -= pack.pointCost;
    this.state.queuedPacks.push(pack.id);
    this.emit({
      type: 'prep_pack_bought',
      packId: pack.id,
      queuedCount: this.state.queuedPacks.length,
    });
    return true;
  }

  public clearPrepPacks(): void {
    if (this.state.phase !== 'settled') return;
    this.state.queuedPacks = [];
    this.state.packPoints = this.state.maxPackPoints;
  }

  public autoFillPrepPacks(): void {
    if (this.state.phase !== 'settled') return;
    while (this.canBuyPrepPack('pack_legend')) {
      this.buyPrepPack('pack_legend');
    }
    while (this.canBuyPrepPack('pack_elite')) {
      this.buyPrepPack('pack_elite');
    }
    while (this.canBuyPrepPack('pack_militia')) {
      this.buyPrepPack('pack_militia');
    }
  }

  /**
   * 带着在升级阶段购入的卡包出征；若未手动选购则自动将剩余点数配成乡勇包
   */
  public startNewRun(): void {
    let openingPacks: string[];
    if (this.state.queuedPacks.length > 0) {
      openingPacks = [...this.state.queuedPacks];
    } else if (this.state.phase === 'settled') {
      openingPacks = [];
      let pts = this.state.packPoints;
      while (pts >= 1 && openingPacks.length < 12) {
        openingPacks.push('pack_militia');
        pts -= 1;
      }
      if (openingPacks.length === 0) {
        openingPacks = this.buildInitialStarterList();
      }
    } else {
      openingPacks = this.buildInitialStarterList();
    }

    this.events = [];
    this.clearedChaptersInRun = [];
    this.state = this.createRunState(this.state.save);
    this.spawnOpeningPacks(openingPacks);
  }

  public toggleSpeed(): 1 | 2 | 3 {
    this.state.speedMultiplier =
      this.state.speedMultiplier === 1 ? 2 : this.state.speedMultiplier === 2 ? 3 : 1;
    return this.state.speedMultiplier;
  }

  /** V2：备战页切换已解锁的战役章节 */
  public selectChapter(chapterId: number): boolean {
    const maxCh = getMaxUnlockedChapter(this.state.save);
    if (chapterId < 1 || chapterId > maxCh) return false;
    this.state.save = {
      ...this.state.save,
      selectedChapter: chapterId,
    };
    this.state.chapterId = chapterId;
    persistSave(this.storage, this.state.save);
    return true;
  }

  /** V2：战斗中主动「鸣金收兵」，携带本局已打怪金币立即结算回城 */
  public retreatAndSettle(): void {
    if (this.state.phase !== 'playing') return;
    this.settleRun(false);
  }

  /** V2-C：波次清场弹出「战地军策 3 选 1」 */
  private offerDecreeChoices(): void {
    if (this.state.pendingDecreeChoices) return;
    const available = DECREES.filter((d) => !this.state.activeDecreeIds.includes(d.id));
    if (available.length < 3) return;
    const pool = [...available];
    const picked: DecreeId[] = [];
    for (let i = 0; i < 3; i += 1) {
      const idx = Math.floor(this.rng() * pool.length);
      picked.push(pool.splice(idx, 1)[0].id);
    }
    this.state.pendingDecreeChoices = picked;
  }

  /** V2-C：玩家点选 1 条战地军策并立即恢复战斗 */
  public pickDecree(decreeId: DecreeId): boolean {
    if (!this.state.pendingDecreeChoices?.includes(decreeId)) return false;
    this.state.pendingDecreeChoices = null;
    if (!this.state.activeDecreeIds.includes(decreeId)) {
      this.state.activeDecreeIds.push(decreeId);
    }
    const def = getDecreeDef(decreeId);

    if (decreeId === 'dec_desperate_stand') {
      this.state.tentHp = Math.max(1, Math.round(this.state.tentHp * 0.7));
    } else if (decreeId === 'dec_borrow_arrows') {
      this.state.supplyTower.interval = Math.max(5, Number((this.state.supplyTower.interval * 0.75).toFixed(2)));
      const bestPack = isPackUnlocked(this.state.save, 'pack_legend')
        ? 'pack_legend'
        : isPackUnlocked(this.state.save, 'pack_elite')
          ? 'pack_elite'
          : 'pack_militia';
      spawnMapPack(this.state, bestPack, 'airdrop', this.rng, this.emit);
    } else if (decreeId === 'dec_iron_phalanx') {
      this.state.tentHp = Math.min(
        this.state.tentMaxHp,
        this.state.tentHp + Math.round(this.state.tentMaxHp * 0.15)
      );
    } else if (decreeId === 'dec_scroll_master') {
      spawnSkillDrop(this.state, TENT_POS.x + 60, TENT_POS.y - 60, 'pack', this.rng, this.emit);
    } else if (decreeId === 'dec_elite_supply') {
      spawnMapPack(this.state, 'pack_militia', 'airdrop', this.rng, this.emit);
      spawnMapPack(this.state, 'pack_militia', 'airdrop', this.rng, this.emit);
    } else if (decreeId === 'dec_gold_plunder') {
      spawnMapPack(this.state, 'pack_militia', 'airdrop', this.rng, this.emit);
    }

    this.emit({
      type: 'mini_skill',
      x: TENT_POS.x,
      y: TENT_POS.y - 54,
      radius: 90,
      label: `📜 军策：${def.name}!`,
      color: def.color,
    });
    return true;
  }

  /** V2-C：备战页切换佩戴/卸下传世宝物（最多佩戴 2 件） */
  public toggleEquipRelic(relicId: RelicId): boolean {
    if (!this.state.save.unlockedRelicIds.includes(relicId)) return false;
    const prevMaxPts = this.state.maxPackPoints;
    const cur = [...this.state.save.equippedRelicIds];
    const idx = cur.indexOf(relicId);
    if (idx >= 0) {
      cur.splice(idx, 1);
    } else {
      if (cur.length >= 2) cur.shift();
      cur.push(relicId);
    }
    this.state.save = {
      ...this.state.save,
      equippedRelicIds: cur,
    };
    const nextMods = getRunModifiers(this.state.save);
    this.state.modifiers = nextMods;
    this.state.maxPackPoints = nextMods.maxPackPoints;
    if (this.state.phase === 'settled') {
      const diff = nextMods.maxPackPoints - prevMaxPts;
      this.state.packPoints = Math.max(0, Math.min(nextMods.maxPackPoints, this.state.packPoints + diff));
    }
    persistSave(this.storage, this.state.save);
    return true;
  }

  /** V2-D：备战页消耗金币精炼传世宝物（Lv.1 -> Lv.5） */
  public refineRelic(relicId: RelicId): boolean {
    const res = refineRelicInSave(this.state.save, relicId);
    if (!res.refined) return false;
    const prevMaxPts = this.state.maxPackPoints;
    this.state.save = res.save;
    const nextMods = getRunModifiers(res.save);
    this.state.modifiers = nextMods;
    this.state.maxPackPoints = nextMods.maxPackPoints;
    if (this.state.phase === 'settled') {
      const diff = nextMods.maxPackPoints - prevMaxPts;
      this.state.packPoints = Math.max(0, Math.min(nextMods.maxPackPoints, this.state.packPoints + diff));
    }
    persistSave(this.storage, res.save);
    this.emit({
      type: 'upgrade_bought',
      upgradeId: relicId,
      branch: 'base',
      isSynergy: res.level >= 5,
    });
    return true;
  }

  /** V2-D：备战页切换「乱世天劫」难度阶级（0 = 普通，1..10 = 天劫阶） */
  public selectAscension(tier: number): boolean {
    const maxAsc = getMaxUnlockedAscension(this.state.save);
    const clamped = Math.max(0, Math.min(maxAsc, Math.floor(tier)));
    if (clamped === this.state.ascensionTier && clamped === this.state.save.selectedAscension) {
      return false;
    }
    this.state.ascensionTier = clamped;
    this.state.save = {
      ...this.state.save,
      selectedAscension: clamped,
    };
    this.state.modifiers = getRunModifiers(this.state.save);
    persistSave(this.storage, this.state.save);
    return true;
  }

  /** V2-D：计算本次军策 3 选 1 刷新重随金币花费（每局 200 起倍增，上限 20000） */
  public getDecreeRerollCost(): number {
    return Math.min(20000, 200 * 2 ** this.state.decreeRerollCount);
  }

  /** V2-D：消耗金币重随当前「战地军策 3 选 1」候选（优先扣总仓库金币，不足时补扣本局金币） */
  public rerollDecreeChoices(): boolean {
    const current = this.state.pendingDecreeChoices;
    if (!current || this.state.phase !== 'playing') return false;
    const cost = this.getDecreeRerollCost();
    const totalGold = this.state.save.gold + this.state.runGold;
    if (totalGold < cost) return false;

    const available = DECREES.filter((d) => !this.state.activeDecreeIds.includes(d.id));
    if (available.length < 3) return false;

    const fromSave = Math.min(this.state.save.gold, cost);
    const fromRun = cost - fromSave;
    this.state.save = {
      ...this.state.save,
      gold: this.state.save.gold - fromSave,
    };
    this.state.runGold = Math.max(0, this.state.runGold - fromRun);
    persistSave(this.storage, this.state.save);

    this.state.decreeRerollCount += 1;
    const freshPool = available.filter((d) => !current.includes(d.id));
    const pool = freshPool.length >= 3 ? [...freshPool] : [...available];
    const picked: DecreeId[] = [];
    for (let i = 0; i < 3; i += 1) {
      const idx = Math.floor(this.rng() * pool.length);
      picked.push(pool.splice(idx, 1)[0].id);
    }
    this.state.pendingDecreeChoices = picked;
    return true;
  }

  /** V2-D：通关第 6 章后选择「凯旋结算」或「踏入无尽轮回」 */
  public resolveEndlessPrompt(enterEndless: boolean): boolean {
    if (!this.state.pendingEndlessPrompt || this.state.phase !== 'playing') return false;
    this.state.pendingEndlessPrompt = false;
    if (!enterEndless) {
      this.settleRun(true);
      return true;
    }
    this.state.endlessMode = true;
    this.state.endlessLoop = 1;
    this.state.chapterId = 1;
    this.state.totalWaveNumber += 1;
    this.state.wave = buildWaveRuntime(1, this.getWave, WAVE_PREP_DURATION, 1);
    this.emit({
      type: 'mini_skill',
      x: TENT_POS.x,
      y: TENT_POS.y - 70,
      radius: 130,
      label: '🔥 踏入无尽轮回 · 第1圈!',
      color: '#ff6b7a',
    });
    this.offerDecreeChoices();
    return true;
  }

  public findSkillDropAt(x: number, y: number, extraPadding = 14): SkillDropEntity | null {
    for (let i = this.state.skillDrops.length - 1; i >= 0; i -= 1) {
      const drop = this.state.skillDrops[i];
      const hitR = drop.radius + extraPadding;
      const dx = x - drop.x;
      const dy = y - drop.y;
      if (dx * dx + dy * dy <= hitR * hitR) {
        return drop;
      }
    }
    return null;
  }

  public triggerSkillDrop(entityId: number): SkillDropEntity | null {
    if (this.state.phase !== 'playing') return null;
    return activateSkillDrop(this.state, entityId, this.rng, this.emit);
  }

  public findMapPackAt(x: number, y: number, extraPadding = 12): MapPackEntity | null {
    for (let i = this.state.mapPacks.length - 1; i >= 0; i -= 1) {
      const pack = this.state.mapPacks[i];
      const hitR = pack.radius + extraPadding;
      const dx = x - pack.x;
      const dy = y - pack.y;
      if (dx * dx + dy * dy <= hitR * hitR) {
        return pack;
      }
    }
    return null;
  }

  public tapMapPack(entityId: number): DrawnCard[] | null {
    if (this.state.phase !== 'playing') return null;
    const pack = this.state.mapPacks.find((p) => p.id === entityId);
    if (!pack) return null;

    pack.taps = Math.min(pack.tapsRequired, pack.taps + 1);
    pack.tearProgress = Math.max(pack.tearProgress, pack.taps / pack.tapsRequired);
    pack.shakeTimer = 0.16;

    this.emit({
      type: 'pack_tap',
      packId: pack.packId,
      x: pack.x,
      y: pack.y,
      taps: pack.taps,
      tapsRequired: pack.tapsRequired,
    });

    if (pack.taps >= pack.tapsRequired || pack.tearProgress >= 1) {
      return this.openMapPack(pack.id);
    }
    return null;
  }

  public setMapPackTearProgress(entityId: number, progress: number): DrawnCard[] | null {
    if (this.state.phase !== 'playing') return null;
    const pack = this.state.mapPacks.find((p) => p.id === entityId);
    if (!pack) return null;

    pack.tearProgress = Math.max(pack.tearProgress, Math.min(1, progress));
    pack.shakeTimer = 0.1;

    if (pack.tearProgress >= 1) {
      return this.openMapPack(pack.id);
    }
    return null;
  }

  private openMapPack(entityId: number): DrawnCard[] | null {
    const idx = this.state.mapPacks.findIndex((p) => p.id === entityId);
    if (idx < 0) return null;
    const [packEntity] = this.state.mapPacks.splice(idx, 1);
    const packDef = getPackDef(packEntity.packId);

    const decreeCritBonus = this.state.activeDecreeIds.includes('dec_elite_supply') ? 0.12 : 0;
    const result = openPack(
      packDef,
      this.state.modifiers.cardsPerPack,
      this.state.pity,
      this.state.modifiers.bonusFoilChance,
      this.state.modifiers.rarityLuckBonus,
      this.rng,
      this.createCardUid,
      this.state.modifiers.packCritChanceBonus + decreeCritBonus,
      this.state.modifiers.unlockedCardIds
    );

    this.state.pity = result.nextPity;
    this.state.packsOpened += 1;
    if (result.isCrit) {
      this.state.packCrits += 1;
    }

    let hasFoil = false;
    for (const card of result.cards) {
      const def = getCardDef(card.cardId);
      if (!def.uncollectible && !this.state.discoveredInRun.includes(card.cardId)) {
        this.state.discoveredInRun.push(card.cardId);
      }
      if (card.isFoil) {
        hasFoil = true;
        this.state.foilsPulled += 1;
        if (!def.uncollectible && !this.state.foilsInRun.includes(card.cardId)) {
          this.state.foilsInRun.push(card.cardId);
        }
      }
    }

    const secretNames = result.secretCardIds.map((id) => getCardDef(id).name);

    this.emit({
      type: 'pack_opened',
      packId: packDef.id,
      tier: packDef.tier,
      x: packEntity.x,
      y: packEntity.y,
      cards: result.cards,
      hasFoil,
      isCrit: result.isCrit,
      hasSecret: result.hasSecret,
      secretNames,
    });

    // 拆包磁吸掉金
    triggerPackBurst(this.state, packEntity.x, packEntity.y, this.rng, this.emit);

    // 拆卡包有几率额外掉落 1 枚战场技能卷轴（乡勇 5% / 精锐 10% / 无双 16% + 技能树加成）
    const decreeScrollBonus = this.state.activeDecreeIds.includes('dec_scroll_master') ? 0.15 : 0;
    const packSkillBase =
      packDef.tier === 'legend' ? 0.16 : packDef.tier === 'elite' ? 0.1 : 0.05;
    if (
      this.rng() <
      Math.min(0.65, packSkillBase + this.state.modifiers.skillDropBonusChance + decreeScrollBonus)
    ) {
      spawnSkillDrop(
        this.state,
        packEntity.x + (this.rng() - 0.5) * 48,
        packEntity.y + (this.rng() - 0.5) * 48,
        'pack',
        this.rng,
        this.emit
      );
    }

    // 左路高阶「天降双包」：有概率在拆包点附近再裂出 1 个免费卡包！
    if (
      this.state.modifiers.packDoubleChance > 0 &&
      this.rng() < this.state.modifiers.packDoubleChance
    ) {
      spawnMapPack(this.state, packDef.id, 'airdrop', this.rng, this.emit, undefined, {
        x: packEntity.x,
        y: packEntity.y,
        minDist: 44,
        maxDist: 96,
      });
    }

    // 高级卡包（精锐/无双）拆开时有小概率额外裂出 1 个低级卡包（惊喜感，概率克制）
    if (
      packDef.bonusLowerPackId &&
      packDef.bonusLowerPackChance &&
      this.rng() < packDef.bonusLowerPackChance
    ) {
      const bonusPackId = isPackUnlocked(this.state.save, packDef.bonusLowerPackId)
        ? packDef.bonusLowerPackId
        : 'pack_militia';
      const spawnedBonus = spawnMapPack(
        this.state,
        bonusPackId,
        'airdrop',
        this.rng,
        this.emit,
        undefined,
        {
          x: packEntity.x,
          y: packEntity.y,
          minDist: 42,
          maxDist: 88,
        }
      );
      if (spawnedBonus) {
        const bonusDef = getPackDef(bonusPackId);
        this.emit({
          type: 'mini_skill',
          x: packEntity.x,
          y: packEntity.y - 16,
          radius: 44,
          label: `附赠 ${bonusDef.shortName}!`,
          color: '#7ef5ff',
        });
      }
    }

    result.cards.forEach((card, cardIdx) => {
      spawnDrawnCardAt(
        this.state,
        card,
        packEntity.x,
        packEntity.y,
        cardIdx,
        result.cards.length,
        this.rng,
        this.emit
      );
    });

    return result.cards;
  }

  public slashSegment(x1: number, y1: number, x2: number, y2: number): number {
    if (this.state.phase !== 'playing') return 0;
    return applySlashSegment(this.state, x1, y1, x2, y2, this.rng, this.emit);
  }

  /**
   * 消耗永久金币升级霸业升级树节点（自动检查前置条件并即时刷新可购军令点数上限）
   */
  public purchaseUpgrade(upgradeId: string): boolean {
    const prevMaxPoints = this.state.maxPackPoints;
    const result = purchaseUpgradeNode(this.state.save, upgradeId);
    if (!result.upgraded) return false;

    const nextModifiers = getRunModifiers(result.save);
    this.state.save = result.save;
    this.state.modifiers = nextModifiers;
    this.state.maxPackPoints = nextModifiers.maxPackPoints;
    const wasSupplyUnlocked = this.state.supplyTower.unlocked;
    this.state.supplyTower.unlocked = nextModifiers.supplyTowerUnlocked;
    this.state.supplyTower.interval = nextModifiers.airdropInterval;
    if (!wasSupplyUnlocked && nextModifiers.supplyTowerUnlocked) {
      this.state.supplyTower.timer = nextModifiers.airdropInterval;
    }
    this.state.arrowTowers = ARROW_TOWER_SLOTS.slice(0, nextModifiers.arrowTowerCount).map((slot, idx) => ({
      id: idx + 1,
      x: slot.x,
      y: slot.y,
      cooldown: 0.35 + idx * 0.2,
      range: nextModifiers.arrowTowerRange,
      damage: nextModifiers.arrowTowerDamage,
      interval: nextModifiers.arrowTowerInterval,
      shots: nextModifiers.arrowTowerShots,
      recoilTimer: 0,
    }));

    if (this.state.phase === 'settled' && nextModifiers.maxPackPoints > prevMaxPoints) {
      this.state.packPoints += nextModifiers.maxPackPoints - prevMaxPoints;
    }

    persistSave(this.storage, result.save);
    const node = getUpgradeNodeDef(upgradeId);
    this.emit({
      type: 'upgrade_bought',
      upgradeId,
      branch: node.branch,
      isSynergy: Boolean(node.isSynergy),
    });
    return true;
  }

  public step(rawDt: number): void {
    if (
      rawDt <= 0 ||
      this.state.phase !== 'playing' ||
      this.state.pendingDecreeChoices !== null ||
      this.state.pendingEndlessPrompt
    ) {
      return;
    }
    const clampedRealDt = Math.min(rawDt, 0.25);
    let remaining = clampedRealDt * this.state.speedMultiplier;

    while (
      remaining > 0 &&
      this.state.phase === 'playing' &&
      this.state.pendingDecreeChoices === null &&
      !this.state.pendingEndlessPrompt
    ) {
      const dt = Math.min(remaining, MAX_SIM_STEP);
      remaining -= dt;
      this.stepSingle(dt);
    }
  }

  private stepSingle(dt: number): void {
    this.state.elapsed += dt;

    // 需在技能树解锁「建造驿台」后，军需驿台才会定时空投卡包（未解锁不产包）
    if (this.state.supplyTower.unlocked) {
      this.state.supplyTower.timer -= dt;
      if (this.state.supplyTower.timer <= 0) {
        this.state.supplyTower.timer += this.state.supplyTower.interval;
        const dropCount =
          this.state.modifiers.airdropDoubleChance > 0 &&
          this.rng() < this.state.modifiers.airdropDoubleChance
            ? 2
            : 1;
        for (let d = 0; d < dropCount; d += 1) {
          const roll = this.rng();
          let packId = 'pack_militia';
          const legendUnlocked = isPackUnlocked(this.state.save, 'pack_legend');
          const eliteUnlocked = isPackUnlocked(this.state.save, 'pack_elite');
          if (legendUnlocked && roll < this.state.modifiers.airdropLegendChance) {
            packId = 'pack_legend';
          } else if (
            eliteUnlocked &&
            roll <
              (legendUnlocked ? this.state.modifiers.airdropLegendChance : 0) +
                this.state.modifiers.airdropEliteChance
          ) {
            packId = 'pack_elite';
          }
          spawnMapPack(this.state, packId, 'building', this.rng, this.emit);
        }
      }
    }

    const asc = getAscensionProfile(this.state.ascensionTier);
    const endlessHpMult = this.state.endlessMode
      ? Number((1.75 ** this.state.endlessLoop).toFixed(2))
      : 1;
    const endlessAtkMult = this.state.endlessMode
      ? Number((1.35 ** this.state.endlessLoop).toFixed(2))
      : 1;

    const waveResult = stepWaveScheduler(
      this.state,
      dt,
      this.getWave,
      (enemyId, hpScale, atkScale, goldOverride, spawnEdges) => {
        spawnEnemyFromEdge(
          this.state,
          enemyId,
          hpScale * asc.enemyHpMult * endlessHpMult,
          atkScale * asc.enemyAtkMult * endlessAtkMult,
          this.rng,
          undefined,
          false,
          goldOverride,
          spawnEdges
        );
      },
      (ev) => {
        this.emit(ev);
        if (ev.type === 'wave_started') {
          const chScale = this.state.chapterId;
          const waveScale = 1 + (ev.waveNumber - 1) * 0.14;
          const baseHp = (1 + (chScale - 1) * 0.6) * waveScale * asc.enemyHpMult * endlessHpMult;
          const baseAtk = (1 + (chScale - 1) * 0.25) * waveScale * asc.enemyAtkMult * endlessAtkMult;
          // V2-D 天劫机制压迫：3 阶起每波追加随机精锐反制兵种
          if (asc.extraEliteCount > 0) {
            const elitePool = ['xl_cavalry', 'hs_bomber', 'nm_rattan', 'tp_poisoner'] as const;
            for (let k = 0; k < asc.extraEliteCount; k += 1) {
              const pickId = elitePool[Math.floor(this.rng() * elitePool.length)];
              spawnEnemyFromEdge(this.state, pickId, baseHp, baseAtk, this.rng);
            }
          }
          // V2-D 天劫 10 阶终章双 Boss（或无尽第 2 圈起每章 Boss 波追加副 Boss）
          if (
            ev.isBossWave &&
            ((asc.dualBossFinal && this.state.chapterId >= TOTAL_CHAPTERS) ||
              (this.state.endlessMode && this.state.endlessLoop >= 2))
          ) {
            spawnEnemyFromEdge(this.state, 'boss_dong_zhuo', baseHp * 0.8, baseAtk * 0.9, this.rng);
            this.emit({
              type: 'mini_skill',
              x: TENT_POS.x,
              y: TENT_POS.y - 84,
              radius: 120,
              label: '🔥 修罗双Boss降临!',
              color: '#ff4d6d',
            });
          }
        }
      }
    );

    if (waveResult === 'wave_cleared') {
      this.state.totalWaveNumber += 1;
      this.offerDecreeChoices();
    } else if (waveResult === 'chapter_cleared') {
      const clearedId = this.state.chapterId;
      if (!this.clearedChaptersInRun.includes(clearedId)) {
        this.clearedChaptersInRun.push(clearedId);
      }
      if (!this.state.endlessMode && clearedId >= TOTAL_CHAPTERS) {
        // 立即落盘第 6 章首通与天劫通关记录，确保即便进入无尽阵亡也绝不丢进度
        const clearedChapters = [...this.state.save.clearedChapters];
        const unlockedRelicIds = [...this.state.save.unlockedRelicIds];
        const equippedRelicIds = [...this.state.save.equippedRelicIds];
        if (!clearedChapters.includes(TOTAL_CHAPTERS)) {
          clearedChapters.push(TOTAL_CHAPTERS);
          clearedChapters.sort((a, b) => a - b);
        }
        const yuxi = getRelicForChapter(TOTAL_CHAPTERS);
        if (yuxi && !unlockedRelicIds.includes(yuxi.id)) {
          unlockedRelicIds.push(yuxi.id);
          if (equippedRelicIds.length < 2) equippedRelicIds.push(yuxi.id);
        }
        const nextMaxAsc = Math.max(this.state.save.maxClearedAscension ?? -1, this.state.ascensionTier);
        this.state.save = {
          ...this.state.save,
          clearedChapters,
          unlockedRelicIds,
          equippedRelicIds,
          maxClearedAscension: nextMaxAsc,
        };
        persistSave(this.storage, this.state.save);
        this.state.pendingEndlessPrompt = true;
        return;
      }

      let nextChapterId = clearedId + 1;
      if (nextChapterId > TOTAL_CHAPTERS) {
        nextChapterId = 1;
        this.state.endlessLoop += 1;
      }
      const nextCh = getChapterDef(nextChapterId);
      this.state.chapterId = nextChapterId;
      this.state.totalWaveNumber += 1;
      this.state.wave = buildWaveRuntime(1, this.getWave, WAVE_PREP_DURATION, nextChapterId);
      this.emit({
        type: 'mini_skill',
        x: TENT_POS.x,
        y: TENT_POS.y - 70,
        radius: 120,
        label: this.state.endlessMode
          ? `🔥 无尽第${this.state.endlessLoop}圈 · ${nextCh.name}!`
          : `🏆 攻克第${clearedId}章 · 挺进${nextCh.name}!`,
        color: this.state.endlessMode ? '#ff6b7a' : '#ffe066',
      });
      this.offerDecreeChoices();
    }

    stepCombat(this.state, dt, this.rng, this.emit);

    if (this.state.tentHp <= 0) {
      this.settleRun(false);
    }
  }

  private settleRun(victory = false): void {
    if (this.state.phase !== 'playing') return;

    for (const coin of this.state.pickups) {
      this.state.runGold += coin.amount;
    }
    this.state.pickups = [];

    const chapter = getChapterDef(this.state.chapterId);
    const earnedGold = this.state.runGold;
    const runData = {
      chapterId: chapter.id,
      chapterName: chapter.name,
      victory,
      clearedChaptersInRun: [...this.clearedChaptersInRun],
      reachedWave: this.state.wave.waveNumber,
      survivalSec: Math.floor(this.state.elapsed),
      kills: this.state.kills,
      bossesKilled: this.state.bossesKilled,
      packsOpened: this.state.packsOpened,
      packCrits: this.state.packCrits,
      foilsPulled: this.state.foilsPulled,
      earnedGold,
      discoveredCardIds: [...this.state.discoveredInRun],
      foilCardIds: [...this.state.foilsInRun],
      ascensionTier: this.state.ascensionTier,
      endlessMode: this.state.endlessMode,
      totalWaveNumber: this.state.totalWaveNumber,
    };

    const settle = settleRunIntoSave(this.state.save, runData);
    const summary: RunSummary = buildRunSummary(runData, settle);
    persistSave(this.storage, settle.save);

    const nextMods = getRunModifiers(settle.save);
    this.state.phase = 'settled';
    this.state.summary = summary;
    this.state.save = settle.save;
    this.state.chapterId = settle.save.selectedChapter;
    this.state.modifiers = nextMods;
    this.state.maxPackPoints = nextMods.maxPackPoints;
    this.state.packPoints = nextMods.maxPackPoints;
    this.state.queuedPacks = [];

    this.emit({ type: 'battle_settled', summary });
  }
}
