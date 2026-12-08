/**
 * 引擎无关的核心领域与运行时类型定义（纯 TypeScript，零 DOM 依赖）
 * 中心主帐 360° 守卫 + 地图随机掉包原地拆包 + 城破后金币永久升级
 */

export type Faction = 'wei' | 'shu' | 'wu' | 'qun' | 'neutral';

export type CardRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type CardCategory = 'unit' | 'building' | 'spell';

export type UnitRole = 'frontline' | 'ranged' | 'mage' | 'cavalry' | 'support';

export type HeroSkillKind =
  | 'bagua_aoe'
  | 'cleave_burst'
  | 'warlord_slam'
  | 'assassin_dash'
  | 'support_heal';

export type Rng = () => number;

export type PackTier = 'militia' | 'elite' | 'legend';

export interface CardStats {
  maxHp: number;
  attack: number;
  attackInterval: number;
  range: number;
  moveSpeed: number;
  radius?: number;
  /** 乡勇击杀晋升 */
  promoteKills?: number;
  promoteToCardId?: string;
  /** 格挡减伤比例 */
  blockRatio?: number;
  /** 受击范围反伤 */
  thornsRatio?: number;
  thornsRadius?: number;
  /** 每 N 击必暴击 */
  critEveryHits?: number;
  critMultiplier?: number;
  /** 关羽/吕布横扫 + 斩杀刷新冷却 */
  cleaveRadius?: number;
  resetCooldownOnKill?: boolean;
  /** 小兵专属小技能配置（每 N 击触发 / 定时触发 / 暴击溅射） */
  miniSkillName?: string;
  miniSkillEveryHits?: number;
  miniSkillInterval?: number;
  miniSkillDamageMult?: number;
  miniSkillRadius?: number;
  miniSkillKnockback?: number;
  miniSkillSlowRatio?: number;
  miniSkillExtraArrows?: number;
  miniSkillSplashRatio?: number;
  miniSkillSelfHealRatio?: number;
  /** 周期主动技（按武将定位区分：法师控场 / 奶妈辅助 / 战士破阵 / 狂战主C / 刺客突刺） */
  skillName?: string;
  skillKind?: HeroSkillKind;
  skillInterval?: number;
  skillRadius?: number;
  skillDamage?: number;
  /** 物理系武将技能攻击力倍率（关羽 / 吕布 / 赵云） */
  skillDamageMult?: number;
  /** 刺客连环突刺目标数（赵云七进七出） */
  skillTargets?: number;
  slowRatio?: number;
  slowDuration?: number;
  /** 主动技附带全军治疗比例（貂蝉，绝不给主城回血） */
  skillHealRatio?: number;
  /** 辅助主动技对血量最低的 2 名队友追加急救治疗比例 */
  skillFocusHealRatio?: number;
  /** 战士/刺客释放技能时的自身汲取回血比例 */
  skillSelfHealRatio?: number;
  /** 橙卡/隐藏名将标记（重复拆出自动合并升星） */
  isHero?: boolean;
}

export interface CardSpellConfig {
  radius: number;
  damage: number;
  burnDps?: number;
  burnDuration?: number;
  knockback?: number;
}

export interface CardDef {
  id: string;
  name: string;
  title?: string;
  faction: Faction;
  rarity: CardRarity;
  category: CardCategory;
  role?: UnitRole;
  /** 图鉴与界面展示的清晰定位标签（如：辅助奶妈 / 破阵战士 / 切后刺客） */
  roleLabel?: string;
  description: string;
  uncollectible?: boolean;
  /** 是否为卡包暴击限定的隐藏角色 */
  isSecret?: boolean;
  /** 图鉴展示的获取来源简述 */
  sourceHint?: string;
  /** 进入卡池所需解锁的技能树节点 ID（留空表示开局默认解锁，如乡勇） */
  unlockUpgradeId?: string;
  /** 未解锁卡池时在图鉴/界面展示的解锁路径提示 */
  unlockHint?: string;
  stats?: CardStats;
  spell?: CardSpellConfig;
}

export interface PackPoolEntry {
  cardId: string;
  weight: number;
}

export interface PackDef {
  id: string;
  tier: PackTier;
  name: string;
  shortName: string;
  subtitle: string;
  /** 本局购买消耗的军令点数 */
  pointCost: number;
  /** 无双闪卡基础概率 */
  foilChance: number;
  /** 卡包基础暴击概率（非暴击严格 1 张；暴击出 2 张，超级暴击出 3 张） */
  critChance: number;
  /** 暴击时替换为隐藏角色的概率 */
  secretOnCritChance: number;
  /** 初始强度权重指数（越大越偏向低初始强度单位，越强几率越小） */
  powerWeightExponent: number;
  /** 拆开该档位卡包所需的基础滑动/点击次数（越高阶需滑越多下，可由技能树减少） */
  baseTapsRequired: number;
  /** V2：该档位卡包开出常规单位的初始星级（乡勇1★ / 精锐直出2★ / 无双直出3★紫锐或2★橙将） */
  startingStar?: number;
  /** 高级卡包拆开时小概率额外裂出的低级卡包 ID */
  bonusLowerPackId?: string;
  /** 高级卡包拆开时额外裂出低级卡包的概率（保持低概率惊喜） */
  bonusLowerPackChance?: number;
  /** 解锁该卡包所需的技能树节点 ID（不填则开局默认解锁） */
  unlockUpgradeId?: string;
  /** 商店锁定态简明解锁提示 */
  unlockHint?: string;
  /** 保底最低稀有度 */
  guaranteedMinRarity?: CardRarity;
  /** 是否计入橙将保底 */
  hasLegendPity?: boolean;
  pool: PackPoolEntry[];
}

export type UpgradeBranch =
  | 'base'
  | 'click'
  | 'pack'
  | 'fire'
  | 'militia'
  | 'shield'
  | 'ranged'
  | 'hero';

export type UpgradeBranchGroup = 'system' | 'unit';

export type UpgradeSlot = 'center' | 'left' | 'right';

export interface UpgradeBranchDef {
  id: UpgradeBranch;
  group: UpgradeBranchGroup;
  name: string;
  shortName: string;
  /** 明确标明该页签作用于哪些兵种/对象（白话直白） */
  appliesTo: string;
  icon: string;
  color: string;
}

export interface UpgradeNodeDef {
  id: string;
  name: string;
  branch: UpgradeBranch;
  tier: 1 | 2 | 3;
  slot: UpgradeSlot;
  /** 节点卡片内的白话属性短句（一眼看懂数值与效果） */
  shortText: string;
  /** 底部详情区完整说明 */
  effectText: string;
  /** 跨兵种/跨系统联动提示（可选） */
  synergyHint?: string;
  /** 是否为 T3 质变节点 */
  isSynergy?: boolean;
  /** 点亮所需金币（一次性解锁） */
  cost: number;
  /** V2 虎符锁阶：需要至少通关指定章节后才可解锁 */
  requiredChapterCleared?: number;
  requiresAll?: readonly string[];
  requiresAny?: readonly string[];
}

export interface BossSkillConfig {
  lightningInterval: number;
  lightningWarning: number;
  lightningRadius: number;
  lightningDamage: number;
  summonInterval: number;
  summonEnemyId: string;
  summonCount: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  maxHp: number;
  attack: number;
  attackInterval: number;
  range: number;
  moveSpeed: number;
  radius: number;
  goldDrop: number;
  isElite?: boolean;
  isBoss?: boolean;
  /** V2-B：近战扇形顺劈半径（如黄巾大锤力士） */
  cleaveRadius?: number;
  /** V2-B：西凉霸体铁骑冲锋（免控、绕过非重盾直扑后排/主帐，被盾兵撞停反震眩晕） */
  isCharger?: boolean;
  /** V2-B：黑山火药死士近身或阵亡自爆 */
  explodeRadius?: number;
  explodeDamage?: number;
  /** V2-B：袁军投石车（向友军最密集处抛投红圈巨石） */
  isCatapult?: boolean;
  /** V2-B：太平毒雾妖师（释放扣血 + 80% 禁疗毒雾区） */
  isPoisoner?: boolean;
  /** V2-B：物理减伤比例（如南蛮藤甲重卫 0.75、董卓重甲 0.35） */
  physResistRatio?: number;
  /** V2-B：火焰/雷电法术易伤倍率（如南蛮藤甲 2.2） */
  elemWeakMult?: number;
  bossSkills?: BossSkillConfig;
}

export interface WaveEnemyGroup {
  enemyId: string;
  count: number;
  spawnInterval: number;
  delay: number;
}

export interface WaveDef {
  waveNumber: number;
  title: string;
  isBossWave?: boolean;
  hpScale?: number;
  atkScale?: number;
  /** 本波允许刷怪的边缘方向（不填则四面 360° 刷新；第 1 波可限制上下长边防侧翼秒杀） */
  spawnEdges?: readonly ('top' | 'bottom' | 'left' | 'right')[];
  /** 本波总金币池（平摊到非召唤怪上，严格锁定单局经济上限） */
  goldBudget?: number;
  rewardGold: number;
  groups: WaveEnemyGroup[];
}

export interface ChapterDef {
  id: number;
  name: string;
  bossName: string;
  subtitle: string;
  targetClearGold: number;
  hpScale: number;
  atkScale: number;
  waves: readonly WaveDef[];
}

export type MissionMetric =
  | 'totalKills'
  | 'totalSurvivalSec'
  | 'totalPacksOpened'
  | 'highestWave'
  | 'totalBossesKilled'
  | 'totalFoilsPulled';

export interface MissionDef {
  id: string;
  name: string;
  description: string;
  metric: MissionMetric;
  target: number;
  rewardPackPoints: number;
  unitLabel: string;
}

export type DecreeId =
  | 'dec_desperate_stand'
  | 'dec_borrow_arrows'
  | 'dec_fire_arrows'
  | 'dec_martyr_wrath'
  | 'dec_blade_master'
  | 'dec_star_thunder'
  | 'dec_iron_phalanx'
  | 'dec_crit_frenzy'
  | 'dec_scroll_master'
  | 'dec_elite_supply'
  | 'dec_vanguard_rush'
  | 'dec_gold_plunder';

export interface DecreeDef {
  id: DecreeId;
  name: string;
  tag: string;
  color: string;
  description: string;
}

export type RelicId =
  | 'relic_taiping'
  | 'relic_fangtian'
  | 'relic_baima'
  | 'relic_qinggang'
  | 'relic_jiaowei'
  | 'relic_yuxi';

export interface RelicDef {
  id: RelicId;
  name: string;
  chapterUnlock: number;
  color: string;
  shortText: string;
  description: string;
}

export interface FactionSynergyState {
  shuCount: number;
  qunCount: number;
  weiCount: number;
  shuTier: 0 | 1 | 2;
  qunTier: 0 | 1 | 2;
  weiTier: 0 | 1 | 2;
  /** 蜀·昭烈协战：攻速与技能冷却加速倍率（1.0 / 1.18 / 1.32） */
  shuHasteMult: number;
  /** 群·乱世狂飙：全军暴击率与暴伤加成 */
  qunCritChance: number;
  qunCritMultBonus: number;
  /** 魏·铁壁军屯：全军受击格挡减伤加成 */
  weiBlockBonus: number;
}

export interface SaveData {
  version: number;
  /** 永久金币钱包（单局击杀与波次积累，城破后用于升级） */
  gold: number;
  highestWave: number;
  bestKills: number;
  totalRuns: number;
  /** 累计实战统计（用于驱动军功任务永久提升卡包点数上限） */
  totalKills: number;
  totalSurvivalSec: number;
  totalPacksOpened: number;
  totalPackCrits: number;
  totalBossesKilled: number;
  totalFoilsPulled: number;
  completedMissionIds: string[];
  /** 已永久点亮的技能树支点 ID 集合（无等级概念，一次性点亮） */
  unlockedUpgradeIds: string[];
  discoveredCardIds: string[];
  foilCardIds: string[];
  /** V2：已首通的战役章节 ID 列表（每通关一章获 1 枚虎符并解锁下一章与高阶科技） */
  clearedChapters: number[];
  /** V2：当前选定出征的战役章节（1..6） */
  selectedChapter: number;
  /** V2-C：已首通解锁的传世宝物 ID 列表 */
  unlockedRelicIds: RelicId[];
  /** V2-C：当前战前佩戴出征的传世宝物（最多 2 件） */
  equippedRelicIds: RelicId[];
  /** V2-D：传世宝物精炼等级（Lv.1 ~ Lv.5，消耗金币精炼） */
  relicLevels: Partial<Record<RelicId, number>>;
  /** V2-D：已通关的最高天劫阶级（-1 未通 6 章；0 已通普通 6 章解锁天劫 1 阶；1..10） */
  maxClearedAscension: number;
  /** V2-D：当前选中的天劫难度（0 = 普通，1..10 = 天劫阶） */
  selectedAscension: number;
  /** V2-D：无尽轮回历史最高抵达总波次 */
  bestEndlessWave: number;
}

export interface PityState {
  legendPacksSinceLegendary: number;
  cardsSinceFoil: number;
  packsSinceCrit: number;
  critsSinceSecret: number;
}

export interface DrawnCard {
  uid: string;
  cardId: string;
  isFoil: boolean;
  isSecret?: boolean;
  /** 落地初始星级（精锐包直出 2★，无双包直出 3★紫锐 / 2★名将） */
  star?: number;
}

export interface MapPackEntity {
  id: number;
  packId: string;
  tier: PackTier;
  x: number;
  y: number;
  radius: number;
  /** 空投落地动画进度 0 -> 1 */
  dropProgress: number;
  /** 已点击次数（达 tapsRequired 即拆开） */
  taps: number;
  tapsRequired: number;
  /** 撕口进度 0 -> 1（支持连点或单次横划撕开） */
  tearProgress: number;
  /** 点击抖动反馈计时 */
  shakeTimer: number;
  age: number;
  source: 'buy' | 'airdrop' | 'building' | 'boss' | 'starter';
}

export interface UnitEntity {
  id: number;
  cardId: string;
  name: string;
  faction: Faction;
  rarity: CardRarity;
  category: 'unit' | 'building';
  role?: UnitRole;
  isHero: boolean;
  isFoil: boolean;
  star: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  radius: number;
  hp: number;
  maxHp: number;
  attack: number;
  attackInterval: number;
  attackCooldown: number;
  range: number;
  moveSpeed: number;
  kills: number;
  hitCount: number;
  skillTimer: number;
  miniSkillTimer: number;
  goldTimer: number;
  airdropTimer: number;
  hitFlashTimer: number;
  promoted: boolean;
  /** 智能 AI 当前锁定的敌军 ID（用于防抖滞回，减少频繁切目标抽搐） */
  targetEnemyId?: number;
}

export interface EnemyEntity {
  id: number;
  enemyId: string;
  name: string;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  attack: number;
  attackInterval: number;
  attackCooldown: number;
  range: number;
  moveSpeed: number;
  goldDrop: number;
  isElite: boolean;
  isBoss: boolean;
  slowRatio: number;
  slowTimer: number;
  burnDps: number;
  burnTimer: number;
  hitFlashTimer: number;
  /** V2：击退内置免疫冷却（秒），防止无限击退把怪钉死在屏幕边缘 */
  knockbackImmuneTimer: number;
  /** V2：Boss 召唤衍生物标记（严格 0 掉金，杜绝留 Boss 刷小兵印钞） */
  isSummon: boolean;
  /** V2：记录该敌军所属波次攻击倍率，修复 Boss 技能伤害未随波次成长的 Bug */
  atkScale: number;
  /** V2-B：眩晕时间（铁盾拒马撞停铁骑 / 拼刀破招吕布） */
  stunTimer: number;
  /** V2-B：霸体冲锋状态（西凉铁骑） */
  charging: boolean;
  chargeBreakHits: number;
  /** V2-B：Boss 专属机制状态（吕布冲锋读条/破招刀数、张角护法金钟罩、技能周期） */
  bossChargeTimer: number;
  bossParryHits: number;
  bossShielded: boolean;
  bossSkillCycleTimer: number;
  bossLightningTimer: number;
  bossSummonTimer: number;
}

export interface Projectile {
  id: number;
  fromFriendly: boolean;
  sourceUnitId?: number;
  sourceIsFoil?: boolean;
  x: number;
  y: number;
  targetId: number | 'tent';
  targetX: number;
  targetY: number;
  speed: number;
  damage: number;
  isCrit: boolean;
  color: string;
  radius: number;
  /** 命中附带减速比例（远程冰箭暴击） */
  slowOnHit?: number;
  /** 命中范围溅射（白马义从暴击小技能：疾风散射） */
  splashRadius?: number;
  splashRatio?: number;
}

export type SkillDropId = 'fire_storm' | 'frost_nova' | 'thunder_chain' | 'war_drum' | 'tent_repair';

export interface SkillDropDef {
  id: SkillDropId;
  name: string;
  shortLabel: string;
  color: string;
  bg: string;
  description: string;
  /** 进入技能掉落池所需的技能树节点 ID（留空表示开局默认可掉落，如落雷） */
  unlockUpgradeId?: string;
}

export interface SkillDropEntity {
  id: number;
  skillId: SkillDropId;
  x: number;
  y: number;
  radius: number;
  remaining: number;
  duration: number;
  age: number;
  source: 'pack' | 'kill' | 'boss' | 'chain';
}

export interface GroundZone {
  id: number;
  kind: 'fire' | 'bagua' | 'poison';
  x: number;
  y: number;
  radius: number;
  remaining: number;
  duration: number;
  tickTimer: number;
  dps: number;
  isFoil: boolean;
}

export interface LightningWarning {
  id: number;
  x: number;
  y: number;
  radius: number;
  remaining: number;
  duration: number;
  damage: number;
  kind?: 'lightning' | 'boulder';
}

export interface GoldPickup {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  amount: number;
  age: number;
  isFoilBonus: boolean;
}

export interface WaveSpawnTask {
  enemyId: string;
  remaining: number;
  spawnInterval: number;
  timer: number;
  hpScale: number;
  atkScale: number;
  goldOverride?: number;
  spawnEdges?: readonly ('top' | 'bottom' | 'left' | 'right')[];
}

export interface WaveRuntimeState {
  chapterId: number;
  chapterName: string;
  totalWavesInChapter: number;
  waveNumber: number;
  /** 当前所属轮次 / 章节内进度 */
  roundNumber: number;
  waveInRound: number;
  wavesPerRound: number;
  waveTitle: string;
  isBossWave: boolean;
  inPrep: boolean;
  prepTimer: number;
  tasks: WaveSpawnTask[];
  totalToSpawn: number;
  spawnedCount: number;
  killedInWave: number;
  rewardGold: number;
}

export interface RunModifiers {
  // === 主城防御 & 额外解锁建筑（主城本身绝不主动回血、绝不主动攻击） ===
  tentMaxHp: number;
  tentArmorRatio: number;
  /** 主城「双塔连弩」提供的全军最大生命倍率 */
  armyHpMult: number;
  /** 主城「扩军赏金」提供的击杀 Boss 额外金币加成 */
  bossGoldBonus: number;
  /** 是否已在技能树解锁建造「军需驿台」 */
  supplyTowerUnlocked: boolean;
  /** 已解锁建造的独立「防御箭塔」数量（0 / 1 / 2） */
  arrowTowerCount: number;
  arrowTowerDamage: number;
  arrowTowerInterval: number;
  arrowTowerRange: number;
  arrowTowerShots: number;
  airdropInterval: number;
  airdropEliteChance: number;
  airdropLegendChance: number;
  airdropDoubleChance: number;

  // === 兵种专精 ===
  militiaStatMult: number;
  militiaPromoteKills: number;
  militiaPromoteSummonSynergy: boolean;
  tankHpMult: number;
  tankBlockBonus: number;
  tankThornsBonus: number;
  tankThornsRadiusBonus: number;
  tankThornsHealSynergy: boolean;
  rangedHasteMult: number;
  rangedRangeBonus: number;
  rangedCritChance: number;
  rangedCritMultBonus: number;
  rangedSplitArrowSynergy: boolean;
  rangedCritSlowSynergy: boolean;

  // === 武将专精 ===
  guanYuStatMult: number;
  guanYuCleaveBonus: number;
  guanYuKillFrenzySynergy: boolean;
  zhugeStatMult: number;
  zhugeCooldownMult: number;
  zhugeFireBaguaSynergy: boolean;

  // === 用户点击/划砍清怪 ===
  slashDamage: number;
  slashRadiusBonus: number;
  slashCritGoldSynergy: boolean;
  slashChainCount: number;
  slashDetonateSynergy: boolean;

  // === 兵种死亡亡语 ===
  deathExplodeRatio: number;
  deathExplodeBurnSynergy: boolean;
  deathHealAllyRatio: number;
  deathDropPackSynergy: boolean;

  // === 战场掉落计策技能 & 拆包 ===
  spellDamageMult: number;
  spellRadiusBonus: number;
  spellAfterburnSynergy: boolean;
  /** 打怪与拆包掉落技能卷轴的额外概率加成 */
  skillDropBonusChance: number;
  /** 全部掉落技能（雷暴/战鼓等）的基础威力倍率 */
  skillPowerMult: number;
  /** 九天雷暴额外追加的天雷数量 */
  thunderExtraStrikes: number;
  /** 战鼓振军强化（攻速 +50% · 额外治疗 +15%） */
  warDrumBoostSynergy: boolean;
  /** 释放任意掉落技能后原地再爆 1 枚随机技能卷轴的概率 */
  skillChainDropChance: number;
  packTapsRequired: number;
  /** 通过技能树升级减少的拆包滑动次数（所有档位卡包通用，最低保留 1 次） */
  packTapsReduction: number;
  packMagnetSynergy: boolean;
  cardsPerPack: number;
  maxFriendlyUnits: number;
  packDoubleChance: number;
  bonusFoilChance: number;
  rarityLuckBonus: number;
  /** 闪卡单位击杀怪物掉落双倍打怪金币（V2 已停用以防通胀） */
  foilKillDoubleGoldSynergy: boolean;
  /** V2：是否已解锁普通小兵「场上 3 合 1 自动升星」 */
  starMergeUnlocked: boolean;
  /** V2：普通小兵最高合星上限（默认 3★） */
  maxUnitStar: number;

  // === 经济、军令、图鉴与解锁 ===
  maxPackPoints: number;
  goldMultiplier: number;
  foilStatMultiplier: number;
  bonusLegendStarterPacks: number;
  /** 已解锁可在战场掉落的技能卷轴 ID 列表（开局仅包含 thunder_chain 落雷） */
  unlockedSkillIds: SkillDropId[];
  /** 已解锁可在商店购买与空投的卡包 ID 列表 */
  unlockedPackIds: string[];
  /** 已解锁可从卡包开出的卡牌 ID 列表（开局仅包含 militia 乡勇） */
  unlockedCardIds: string[];
  /** 额外卡包暴击率加成（技能树 + 图鉴） */
  packCritChanceBonus: number;
  /** 收集图鉴提供的全军攻血永久倍率 */
  collectionStatMult: number;
}

export interface CollectionBonuses {
  discoveredCount: number;
  totalCollectible: number;
  foilCount: number;
  secretCount: number;
  totalSecrets: number;
  /** 全军攻血加成比例（每收集 1 张卡 +3%） */
  allUnitStatBonus: number;
  /** 卡包暴击率加成（每张闪卡 +1.5% + 每位隐藏角色 +3%） */
  packCritBonus: number;
  /** 全局金币加成（每张闪卡 +2%） */
  goldBonus: number;
  /** 主城血量加成（每位隐藏角色 +60） */
  tentHpBonus: number;
}

export interface RunSummary {
  chapterId: number;
  chapterName: string;
  victory: boolean;
  firstClearChapter: boolean;
  reachedWave: number;
  survivalSec: number;
  kills: number;
  bossesKilled: number;
  packsOpened: number;
  packCrits: number;
  foilsPulled: number;
  earnedGold: number;
  newlyCompletedMissionIds: string[];
  gainedPackPoints: number;
  discoveredCardIds: string[];
  foilCardIds: string[];
  newlyDiscoveredCardIds: string[];
}

export type BattlePhase = 'playing' | 'settled';

export interface SupplyTowerState {
  x: number;
  y: number;
  /** 是否已通过技能树解锁建造（未解锁不显示、不产包） */
  unlocked: boolean;
  /** 距离下一次空投卡包的剩余秒数 */
  timer: number;
  /** 当前生成周期（解锁后 16s，升级可缩短至 12s） */
  interval: number;
}

/** 额外可解锁防御建筑：独立防御箭塔（与不攻击的主城完全分离） */
export interface ArrowTowerState {
  id: number;
  x: number;
  y: number;
  cooldown: number;
  range: number;
  damage: number;
  interval: number;
  shots: number;
  recoilTimer: number;
}

export interface GameState {
  phase: BattlePhase;
  chapterId: number;
  elapsed: number;
  speedMultiplier: 1 | 2 | 3;
  /** 升级备战阶段可用的军令点数（战斗中不可买包） */
  packPoints: number;
  maxPackPoints: number;
  /** 在升级阶段已买好、将在下局开战时统一随机空投的卡包 ID 列表 */
  queuedPacks: string[];
  /** 本局累计击杀与波次金币（主帐破后并入 save.gold 用于升级） */
  runGold: number;
  tentHp: number;
  tentMaxHp: number;
  tentHitFlash: number;
  /** 需解锁建造的军需驿台（空投卡包） */
  supplyTower: SupplyTowerState;
  /** 需解锁建造的独立防御箭塔列表（0~2 座） */
  arrowTowers: ArrowTowerState[];
  slashCooldown: number;
  kills: number;
  bossesKilled: number;
  packsOpened: number;
  packCrits: number;
  foilsPulled: number;
  nextEntityId: number;
  modifiers: RunModifiers;
  pity: PityState;
  wave: WaveRuntimeState;
  mapPacks: MapPackEntity[];
  /** 拆包或打怪概率掉落的战场技能卷轴（点击或划过立即触发） */
  skillDrops: SkillDropEntity[];
  /** 「战鼓振军」全军狂暴增益剩余秒数 */
  armyFrenzyTimer: number;
  units: UnitEntity[];
  enemies: EnemyEntity[];
  projectiles: Projectile[];
  zones: GroundZone[];
  warnings: LightningWarning[];
  pickups: GoldPickup[];
  discoveredInRun: string[];
  foilsInRun: string[];
  /** V2-C：波次清场弹出的「战地军策 3 选 1」待选列表（非空时战斗自动暂停） */
  pendingDecreeChoices: DecreeId[] | null;
  /** V2-C：本局已选中的战地军策列表 */
  activeDecreeIds: DecreeId[];
  /** V2-C：「死士悲歌」本局友军阵亡叠层（上限 15 层 = +90% 攻击） */
  martyrStacks: number;
  /** V2-D：本局天劫难度（0 = 普通，1..10 = 天劫阶） */
  ascensionTier: number;
  /** V2-D：是否已进入第 6 章之后的「无尽轮回」模式 */
  endlessMode: boolean;
  /** V2-D：无尽轮回当前圈数（1 起，每圈敌军血攻指数暴涨） */
  endlessLoop: number;
  /** V2-D：本局累计推进总波次（第 1 章第 1 波 = 1 ... 第 6 章第 5 波 = 30，无尽 31+） */
  totalWaveNumber: number;
  /** V2-D：通关第 6 章后弹出「凯旋结算 / 踏入无尽轮回」抉择弹窗 */
  pendingEndlessPrompt: boolean;
  /** V2-D：本局军策 3 选 1 已消耗金币重随的次数（价格递增） */
  decreeRerollCount: number;
  summary: RunSummary | null;
  save: SaveData;
}

export type MeleeAttackKind = 'thrust' | 'slash' | 'heavy' | 'cleave' | 'twin' | 'smash';

export type GameEvent =
  | { type: 'pack_dropped'; packId: string; tier: PackTier; x: number; y: number; source: MapPackEntity['source'] }
  | { type: 'pack_tap'; packId: string; x: number; y: number; taps: number; tapsRequired: number }
  | {
      type: 'pack_opened';
      packId: string;
      tier: PackTier;
      x: number;
      y: number;
      cards: DrawnCard[];
      hasFoil: boolean;
      isCrit: boolean;
      hasSecret: boolean;
      secretNames: string[];
    }
  | {
      type: 'card_spawned';
      cardId: string;
      name: string;
      isFoil: boolean;
      isSecret?: boolean;
      x: number;
      y: number;
      kind: 'unit' | 'building' | 'spell' | 'star_up' | 'refund';
      star?: number;
    }
  | { type: 'unit_promoted'; unitId: number; x: number; y: number; toName: string }
  | { type: 'unit_star_up'; unitId: number; x: number; y: number; name: string; star: number }
  | {
      type: 'damage';
      x: number;
      y: number;
      amount: number;
      isCrit: boolean;
      isBurn?: boolean;
      isFriendlyTarget?: boolean;
    }
  | { type: 'cleave'; x: number; y: number; radius: number; isFoil: boolean }
  | {
      type: 'melee_attack';
      attackerId: number;
      fromFriendly: boolean;
      kind: MeleeAttackKind;
      x: number;
      y: number;
      targetX: number;
      targetY: number;
      radius?: number;
      isCrit?: boolean;
      isFoil?: boolean;
    }
  | { type: 'thorns'; x: number; y: number; radius: number }
  | { type: 'mini_skill'; x: number; y: number; radius: number; label: string; color: string }
  | { type: 'spell_fire'; x: number; y: number; radius: number; isFoil: boolean }
  | { type: 'skill_dropped'; skillId: SkillDropId; x: number; y: number; source: SkillDropEntity['source'] }
  | { type: 'skill_triggered'; skillId: SkillDropId; x: number; y: number; radius: number; label: string; color: string }
  | { type: 'bagua_strike'; x: number; y: number; radius: number }
  | { type: 'boss_lightning'; x: number; y: number; radius: number }
  | { type: 'boss_summon'; x: number; y: number; count: number }
  | { type: 'slash'; x1: number; y1: number; x2: number; y2: number; hits: number }
  | {
      type: 'gold_gain';
      x: number;
      y: number;
      amount: number;
      source: 'kill' | 'wave' | 'refund' | 'boss';
    }
  | { type: 'tent_hit'; damage: number; hp: number; maxHp: number }
  | { type: 'wave_started'; waveNumber: number; title: string; isBossWave: boolean }
  | { type: 'wave_cleared'; waveNumber: number; rewardGold: number }
  | { type: 'battle_settled'; summary: RunSummary }
  | { type: 'upgrade_bought'; upgradeId: string; branch: UpgradeBranch; isSynergy: boolean }
  | { type: 'prep_pack_bought'; packId: string; queuedCount: number };
