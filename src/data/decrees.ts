import type { DecreeDef, DecreeId } from '../core/types';

/**
 * V2-C 局内肉鸽「战地军策 3 选 1」（仅本局生效，城破/通关重置）：
 * 每波清场弹出 3 条不重复军策，为单局带来截然不同的构筑体验与胡牌爽感。
 */
export const DECREES: readonly DecreeDef[] = [
  {
    id: 'dec_desperate_stand',
    name: '背水列阵',
    tag: '狂战',
    color: '#ff5964',
    description: '主帐当前血量立减 30%，但本局全军攻击 +45%、攻速 +20%！',
  },
  {
    id: 'dec_borrow_arrows',
    name: '草船借箭',
    tag: '军需',
    color: '#5ce1ff',
    description: '军需驿台空投提速 25%，立即空投 1 个当前最高已解锁档位卡包！',
  },
  {
    id: 'dec_fire_arrows',
    name: '火借风势',
    tag: '火攻',
    color: '#ff8a3d',
    description: '本局全体友军攻击附带持续灼烧（18伤/秒），专克南蛮藤甲重卫！',
  },
  {
    id: 'dec_martyr_wrath',
    name: '死士悲歌',
    tag: '献祭',
    color: '#e066ff',
    description: '本局每有 1 名友军战死，全军永久叠加 +6% 攻击力（最高 +90%）！',
  },
  {
    id: 'dec_blade_master',
    name: '剑圣独尊',
    tag: '手操',
    color: '#ffe066',
    description: '本局手指划砍伤害翻倍（2.0倍），划砍冷却缩短 30%！',
  },
  {
    id: 'dec_star_thunder',
    name: '先登夺旗',
    tag: '合星',
    color: '#7ef5ff',
    description: '每次触发 3合1 升星时，对全场最多 5 名敌人降下天雷轰击！',
  },
  {
    id: 'dec_iron_phalanx',
    name: '八门金锁',
    tag: '铁壁',
    color: '#57eb87',
    description: '本局全军额外获得 20% 格挡减伤，并立即为主城修复 15% 生命！',
  },
  {
    id: 'dec_crit_frenzy',
    name: '无双暴走',
    tag: '暴击',
    color: '#ff9f43',
    description: '本局全军暴击率 +18%、暴击伤害 +45%！',
  },
  {
    id: 'dec_scroll_master',
    name: '神机妙算',
    tag: '计策',
    color: '#a29bfe',
    description: '本局战场卷轴掉率 +15%，并立即空投 1 枚随机技能卷轴！',
  },
  {
    id: 'dec_elite_supply',
    name: '虎符急调',
    tag: '赌狗',
    color: '#ffd44d',
    description: '本局卡包暴击率额外 +12%，并立即空投 2 个乡勇补给包！',
  },
  {
    id: 'dec_vanguard_rush',
    name: '疾风突袭',
    tag: '速攻',
    color: '#55efc4',
    description: '本局全军移速 +25%、攻击速度 +25%！',
  },
  {
    id: 'dec_gold_plunder',
    name: '以战养战',
    tag: '赏金',
    color: '#f9ca24',
    description: '本局打怪金币收益额外 +20%，并立即空投 1 个乡勇补给包！',
  },
];

export const DECREE_MAP: Readonly<Record<DecreeId, DecreeDef>> = Object.fromEntries(
  DECREES.map((d) => [d.id, d])
) as Readonly<Record<DecreeId, DecreeDef>>;

export function getDecreeDef(id: DecreeId): DecreeDef {
  return DECREE_MAP[id];
}
