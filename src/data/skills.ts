import type { SkillDropDef, SkillDropId } from '../core/types';

/**
 * 战场掉落的多样化主动计策技能（与卡包单位彻底解耦，通过拆包或打怪/打 Boss 概率掉落）：
 * - 点击或划过地图上的发光卷轴即可立即释放。
 */
export const SKILL_DROPS: readonly SkillDropDef[] = [
  {
    id: 'fire_storm',
    name: '烈焰火海',
    shortLabel: '火海',
    color: '#ff6b35',
    bg: '#38160c',
    unlockUpgradeId: 'fire_burst',
    description: '原地引爆大范围烈焰并留下持续灼烧火域，专克密集敌潮。',
  },
  {
    id: 'frost_nova',
    name: '寒冰风暴',
    shortLabel: '冰暴',
    color: '#6beeff',
    bg: '#0e2938',
    unlockUpgradeId: 'fire_power',
    description: '爆发极寒冲击波造成范围伤害并施加 65% 强力减速，拖住精英与 Boss。',
  },
  {
    id: 'thunder_chain',
    name: '九天落雷',
    shortLabel: '落雷',
    color: '#ffe055',
    bg: '#33290b',
    description: '召唤多道天雷精准劈向 Boss、精英与近城威胁，造成高额必暴雷伤。',
  },
  {
    id: 'war_drum',
    name: '战鼓振军',
    shortLabel: '战鼓',
    color: '#ff9f43',
    bg: '#361f0b',
    unlockUpgradeId: 'fire_ignite',
    description: '治疗全体友军 30% 生命并赋予全军 6 秒狂暴攻速与攻击加成。',
  },
  {
    id: 'tent_repair',
    name: '城防修缮',
    shortLabel: '修城',
    color: '#57eb87',
    bg: '#10361f',
    description: '主城受损时由打怪/拆包概率掉落，点击立即为主城修复 18% 最大生命。',
  },
];

export const SKILL_DROP_MAP: Readonly<Record<SkillDropId, SkillDropDef>> = Object.fromEntries(
  SKILL_DROPS.map((skill) => [skill.id, skill])
) as Readonly<Record<SkillDropId, SkillDropDef>>;

export function getSkillDropDef(skillId: SkillDropId): SkillDropDef {
  return SKILL_DROP_MAP[skillId];
}
