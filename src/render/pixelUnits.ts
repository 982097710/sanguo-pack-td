/**
 * 全 27 个战场单位纯正交整数像素精灵编译器（零外部图片依赖、启动按需懒烘焙）
 * - [I] 幸存者哥特像素（Vampire Survivors 2.5头身 + 紫黑厚墨线 + 顶部受光 Sel-out）：
 *       6 常规与晋升兵种 + 10 黄巾与特种破阵敌军 + 3 核心守卫建筑
 * - [II] 街机三国硬派像素（吞食天地/三国战纪 3.2头身宽肩大兵器 + 1px 高锐度阵营/威胁切边 + 曝气残影色板）：
 *       5 传说与隐藏神将（关羽/诸葛亮/吕布/赵云/貂蝉）+ 3 大轮回压轴 Boss（张角/董卓/魔吕布）
 */

export type UnitPixelStyle = 'vs_gothic' | 'arcade_kov';

export interface CompiledPixelSpec {
  style: UnitPixelStyle;
  rimColor: string;
  glowColor: string;
  palette: Record<string, string>;
  frames: readonly (readonly string[])[];
  attackFrame: readonly string[];
}

interface UnitPaletteRecipe {
  style: UnitPixelStyle;
  p: [string, string, string];
  a: [string, string, string];
  rim: string;
  glow: string;
  head?: keyof typeof HEADS;
  torso?: keyof typeof TORSOS_CHIBI;
  weapon?: keyof typeof WEAPONS;
  shield?: keyof typeof PROPS;
  cape?: boolean;
  plumes?: boolean;
  talismans?: boolean;
  moon?: boolean;
  robe?: boolean;
  keg?: boolean;
  horse?: boolean;
  catapult?: boolean;
  boss?: boolean;
  building?: 'center_tent' | 'supply_tower' | 'arrow_tower';
}

const HEADS = {
  bandana: ['..AAAPPP..', '.AAPPPPPA.', 'aaGGGGGGaa', '..SSsssS..', '..seSses..', '..ssddss..'],
  helm_plume: ['...RRRR...', '..RRRRrr..', '...GGGG...', '..IIiiiI..', '.IIkSSkII.', '.IkseseskI', '..ksddsk..'],
  helm_iron: ['...IIII...', '..IIiiiI..', '.IIkkkkII.', '..sSSsss..', '..seSses..', '..ssddss..'],
  hood_shu: ['....PP....', '...PPPp...', '..PPpppp..', '.PpsSSspP.', '.PpseSsep.', '..qsddsq..'],
  horn_mask: ['I........I', 'II.kkkk.II', '.IIkIIkII.', '..kkkkkk..', '..kCCCCk..', '..krrrrk..'],
  cav_helm: ['.I..GG..I.', '.IIIIIIII.', '..IIiiiI..', '..sSSsss..', '..seSses..', '..ssddss..'],
  guan_yu: [
    '...GGGG...', '..GPPPPG..', '.PPppppPP.', '.GGGGGGGG.',
    '..RRRRrr..', '..ReRReR..', '..rrkkrr..', '..kkkkkk..',
    '.kkkkkkkk.', '.kk.kk.kk.', '..k.kk.k..',
  ],
  zhuge: ['...kkkk...', '..kkGGkk..', '..kkkkkk..', '.kkkkkkkk.', '..SSsssS..', '..seSses..', '..ssddss..', '...kkkk...'],
  lu_bu: ['..G.GG.G..', '.GGGGGGGG.', '.RRRRRRRR.', '..SSsssS..', '..keSSek..', '..ssddss..'],
  zhao_yun: ['..I.GG.I..', '.IIIIIIII.', 'IIiGGGGiII', '.IisSSsiI.', '..seSses..', '..ssddss..'],
  diao_chan: ['.G..kk..G.', 'kkkGGGGkkk', 'kkkkkkkkkk', '.ksSSsssk.', '.ksewsewk.', '..ssddss..'],
  yt_turban: ['..AAAAAA..', '.AAAAaaaa.', 'aaAAaaAAaa', '..sSSsss..', '..seSses..', '..ssddss..'],
  yt_raider: ['aaaaAAAAAA', '..AAAAaaaa', '...sSSsss.', '...seSses.', '...ssddss.'],
  yt_mystic: ['...AAAA...', '..AArrAA..', '.kkkkkkkk.', '..sSSsss..', '..CeSSec..', '..ssddss..'],
  xiliang: ['.R.kkkk.R.', 'RRkkkkkkRR', '.kkkkkkkk.', '..kRRRRk..', '..kiiiik..'],
  bomber_head: ['ssRRRRRRss', 'ssRRRRrrss', '.ssSSssss.', '..seSses..', '..ssddss..'],
  tribal_rattan: ['.R..RR..R.', 'RR.WWWW.RR', '.WWWWWWWW.', '..ssSSss..', '..seSses..', '..dddddd..'],
  poison_hood: ['...WWWW...', '..WPPPPW..', '.PPPqqPPP.', '.PqkCCkqP.', '..qkddkq..'],
  zhang_jiao: [
    '....GG....', '..GGGGGG..', '.GGzGGzGG.', '..GGGGGG..', '.AAAAAAAA.',
    '..SSsssS..', '..CeSSec..', '..sskkss..', '..kkkkkk..', '..kk.kkk..', '...k..k...',
  ],
  dong_zhuo: ['G........G', 'GG.GGGG.GG', '.kkkkkkkk.', '.ksSSsssk.', '.kkeSSekk.', 'kkkkkkkkkk', '.kkkkkkkk.'],
  mo_lubu: ['G..GGGG..G', 'GGGGGGGGGG', '.pppppppp.', '.kkkkkkkk.', '.kRRkkRRk.', '..kkkkkk..'],
} as const;

const TORSOS_CHIBI = {
  tunic: ['.PPppppPP.', 'PPpPPPPpPP', 'qqGGGGGGqq', '.qqppppqq.'],
  plate_shield: ['.IIPPPPII.', 'IIPPPPPPII', '.GGGGGGGG.', '.qqppppqq.'],
  spiked: ['I.PPPPPP.I', 'IIPGGGGPII', '.qPRRRRPq.', '.qqGGGGqq.'],
  robe: ['..PPPPPP..', '.PPAGGGPP.', 'PPpAAAApPP', 'PqpGGGGpqP', '.qPPPPPPq.'],
  brute: ['.AAssssAA.', 'AAssddssAA', 'AssssssssA', '.AAAAAAAA.', '.kkkkkkkk.'],
  hero_armor: ['GGPPPPPPGG', 'GPPGGGGPPG', '.qPGGGGPq.', '.GGGGGGGG.', '.qPPqqPPq.'],
  boss_robe: ['..GGGGGG..', '.GPPGGGGP.', 'GPPAGGAPPP', 'PPqGGGGqPP', 'PqPPPPPPqP', '.qPGGGGPq.', '.qqPPPPqq.'],
  boss_tyrant: ['AAkkkkkkAA', 'AkkkkkkkkA', 'kkGGGGGGkk', 'kkGkkkkGkk', 'kkkGGGGkkk', '.kkkkkkkk.', '.AAkkkkAA.'],
} as const;

const TORSOS_HEROIC: Record<keyof typeof TORSOS_CHIBI, readonly string[]> = {
  tunic: ['..PPppppPP..', '.PPpPPPPpPP.', '.PPppppppPP.', '..GGGGGGGG..', '..qqppppqq..', '..qpp..ppq..'],
  plate_shield: ['II.PPPPPP.II', 'IIIPPPPPPPII', '.IIPGGGGPII.', '..GGGGGGGG..', '..qqPPPPqq..', '..qqp..pqq..'],
  spiked: ['I..PPPPPP..I', 'IIkPGGGGPkII', '.kPPRRRRPPk.', '..qPGGGGPq..', '..GGGGGGGG..', '..kqPPPPqk..'],
  robe: ['...PPPPPP...', '..PPAGGGPP..', '.PPpAGGApPP.', 'PPqpAAAApqPP', 'PqqGGGGGGqqP', '.qqPPPPPPqq.', '.qqPPPPPPqq.'],
  brute: ['R..ssssss..R', 'AAssssssssAA', 'AAssddddssAA', '.ssssssssss.', '..ssddddss..', '..AAAAAAAA..', '..kkkkkkkk..'],
  hero_armor: ['GG.PPPPPP.GG', 'GGPPGGGGPPGG', '.GPPGrrGPPG.', '..qPPPPPPq..', '..GGGGGGGG..', '.GPPq..qPPG.', '.qqq....qqq.'],
  boss_robe: ['..GGGGGGGG..', '.GPPGGGGPPG.', 'GPPAGGGGAPPG', 'PPqAGGGGAppP', 'PPqGGGGGGqPP', 'PqqPPPPPPqqP', '.qqPGGGGPqq.', '.qqPPPPPPqq.'],
  boss_tyrant: ['GG.kkkkkk.GG', 'GAAkkkkkkAAG', 'AAkkGGGGkkAA', 'kkkkGrrGkkkk', 'kkkkGGGGkkkk', '.kkkkkkkkkk.', '.AAGGGGGGAA.', '.kkkkkkkkkk.'],
};

const LEGS = {
  chibi_0: ['..kk..kk..', '.kkk..kkk.'],
  chibi_1: ['.kk....kk.', 'kkk....kkk'],
  hero_0: ['..kk..kk..', '..kk..kk..', '.GGG..GGG.'],
  hero_1: ['.kk....kk.', '.kk....kk.', 'GGG....GGG'],
  robe_0: ['.qPPPPPPq.', '..kk..kk..'],
  robe_1: ['.qPPPPPPq.', '.kk....kk.'],
  boss_0: ['..kkk..kkk..', '..kkk..kkk..', '.GGGG..GGGG.'],
  boss_1: ['.kkk....kkk.', '.kkk....kkk.', 'GGGG....GGGG'],
} as const;

const BACKS = {
  cape_0: ['AA....', 'AAA...', 'AAa...', 'aaa...', '.aa...'],
  cape_1: ['.AA...', 'AAAA..', 'AAaa..', 'aaaa..', 'aa....'],
  plumes_0: ['RR..........RR', '.RR........RR.', '..RR......RR..', '...RR....RR...'],
  plumes_1: ['.RR........RR.', '..RR......RR..', '...RR....RR...', '....RR..RR....'],
  talismans_0: ['.GG..........GG.', '.Gr..........rG.', '................', 'GG............GG', 'Gr............rG'],
  talismans_1: ['GG............GG', 'Gr............rG', '................', '.GG..........GG.', '.Gr..........rG.'],
  moon_halo: ['...GGGGGG...', '.GG......GG.', 'GG........GG', 'G..........G'],
} as const;

const PROPS = {
  tower_shield: ['GGGGGG', 'GIIIIg', 'GIGGIG', 'GIkkIG', 'GIGGIG', 'GIIIIg', 'GGGGGG'],
  round_shield: ['.IIII.', 'IIkkII', 'IkGGkI', 'IkGGkI', 'IIkkII', '.IIII.'],
  spiked_shield: ['.IIII.', 'CIrrIC', 'IIRRIk', 'CIrrIC', 'IIRRIk', '.IIII.'],
  rattan_shield: ['.GGGG.', 'GGzzGG', 'GzGGzG', 'GzGGzG', 'GzGGzG', 'GGzzGG', '.GGGG.'],
  powder_keg_0: ['....CG....', '....R.....', '.kWWWWWWk.', 'kkkkkkkkkk', 'WWWRRRRWWW', 'WWWRGGRWWW', 'kkkkkkkkkk'],
  powder_keg_1: ['...GCG....', '....R.....', '.kWWWWWWk.', 'kkkkkkkkkk', 'WWWRRRRWWW', 'WWWRGGRWWW', 'kkkkkkkkkk'],
} as const;

const WEAPONS = {
  spear: { idle: ['......II', '.....III', '.....RR.', '....W...', '...W....', '..W.....', '.W......', 'W.......'], atk: ['.......II.', 'WWWWWRIIII', '.......II.'] },
  saber: { idle: ['...II', '..III', '..Ii.', '.GG..', '.W...'], atk: ['...IIII.', 'WGIIIIII', '....III.'] },
  cleaver: { idle: ['..III', '..III', '.IIIi', '.GGG.', '.W...'], atk: ['...IIIII.', 'WGIIIIIII', '....IIII.'] },
  crossbow: { idle: ['....GG..', '..WWWGII', 'WWWWWWGC', '..m..GG.'], atk: ['....GG...', '..WWWGCCC', 'WWWWWWGCC', '..m..GG..'] },
  greataxe: { idle: ['..RII.', '.RRIII', '..RII.', '..W...', '.W....', 'W.....'], atk: ['...RRIII.', 'WWWWRIIII', '...RRIII.'] },
  glaive_guanyu: { idle: ['.....III.', '....IIIII', '....IIIi.', '....GGG..', '...RR....', '...W.....', '..W......', '.W.......', 'W........'], atk: ['......IIII.', '.....IIIIII', 'WWWWGRRIIII', '.......III.'] },
  fan_zhuge: { idle: ['..IIII.', '.IIIIII', '.IICCCI', '..GGGG.', '..W....'], atk: ['..IIIIII.', '.IIIIIIIC', 'WGIIIIIIC', '..IIIIII.'] },
  halberd_lubu: { idle: ['.....II..', '...I.II.I', '...IIIIII', '...I.GG.I', '....RR...', '...W.....', '..W......', '.W.......', 'W........'], atk: ['.....II..II.', '......IIII..', 'WWWWGRRIIIII', '......IIII..', '.....II..II.'] },
  lance_zhaoyun: { idle: ['.......CC', '......III', '.....III.', '....RR...', '...I.....', '..I......', '.I.......', 'I........'], atk: ['........II..', 'IIIIRRIIIICC', '........II..'] },
  chakram_diaochan: { idle: ['..GGGG.', '.G....G', '.G.CC.G', '..GGGG.'], atk: ['..GGGG..CC', 'AG....GCCC', '.G....G.CC', '..GGGG....'] },
  pitchfork: { idle: ['....I.I.I', '....IIIII', '.....III.', '....W....', '...W.....', '..W......', '.W.......'], atk: ['.....IIII', 'WWWWWII..', '.....IIII'] },
  bow_yt: { idle: ['..WW..', '...WW.', '..AAIC', '...WW.', '..WW..'], atk: ['..WW...', '...WW..', '..AAICC', '...WW..', '..WW...'] },
  daggers: { idle: ['...III', '..II..', '.GI...'], atk: ['..IIIII', 'GG..III', '..IIIII'] },
  staff_hex: { idle: ['..CCCC.', '.CCCCCC', '..GGGG.', '...W...', '..W....', '.W.....', 'W......'], atk: ['...CCCC.', 'WWWGCCCC', '...CCCC.'] },
  maul_heavy: { idle: ['..I.I.I.', '.IIIIIII', 'IIIkkkII', '.IIIIIII', '...GGG..', '...W....', '..W.....', '.W......'], atk: ['....I.I.I.', 'WWWGIIIIII', '...IIIkkkI', '....IIIIII'] },
} as const;

const SPECIAL_SPRITES = {
  horse_0: ['...............PPPP...', '..............PPPPPp..', '.............PPPePPCC.', '....GGGGGG..PPPPPP....', '..PPPPPPPPPPPPPPP.....', '.APPPPPPPPPPPPPPp.....', 'AA.pppppppppppppp.....', '....pp..pp...pp..pp...', '...pp....pp.pp....pp..', '...kk....kk.kk....kk..'],
  horse_1: ['...............PPPP...', '..............PPPPPp..', '.............PPPePPCC.', '....GGGGGG..PPPPPP....', '..PPPPPPPPPPPPPPP.....', 'AAPPPPPPPPPPPPPPp.....', 'A..pppppppppppppp.....', '.....pp.pp..pp.pp.....', '.....pp..pp.pp..pp....', '.....kk..kk.kk..kk....'],
  catapult_0: ['..CCCC................', '.CRRRRC...............', '.kkkkkk..WW...........', '..kkkk....WW..........', '...........WW...WW....', '..........WWWWWWWWW...', '..WWWWWWWWWWWWWWWWWW..', '.mmmmmmmmmmmmmmmmmmmm.', '..IIII..........IIII..', '.IIGGII........IIGGII.', '..IIII..........IIII..'],
  catapult_1: ['............CCCC......', '...........CRRRRC.....', '..........WWkkkk......', '.........WW...........', '........WW......WW....', '.......WWWWWWWWWWWW...', '..WWWWWWWWWWWWWWWWWW..', '.mmmmmmmmmmmmmmmmmmmm.', '..IIII..........IIII..', '.IIGGII........IIGGII.', '..IIII..........IIII..'],
  center_tent_0: ['...........GG...........', '...........GRRRRR.......', '...........GRGGGR.......', '...........GRRRR........', '...........GG...........', '..........GGGG..........', '........RRGGGGRR........', '......RRRRGGGGRRRR......', '....RRRRRRGGGGRRRRRR....', '..RRRRRRRRGGGGRRRRRRRR..', '.GGGGGGGGGGGGGGGGGGGGGG.', '..qqRRRRqqGGGGqqRRRRqq..', '..qqRWWWRqCCCCqRWWWRqq..', '..qqRRRRRqCCCCqRRRRRqq..', '..qqCqqqqqCCCCqqqqqCqq..', '.IIIIIIIIIIIIIIIIIIIIII.', 'IIIIkkkkkkkkkkkkkkkkIIII', '.kkkkkkkkkkkkkkkkkkkkkk.'],
  center_tent_1: ['...........GG...........', '...........GRRRR........', '...........GRRRRRR......', '...........GRGGGR.......', '...........GG...........', '..........GGGG..........', '........RRGGGGRR........', '......RRRRGGGGRRRR......', '....RRRRRRGGGGRRRRRR....', '..RRRRRRRRGGGGRRRRRRRR..', '.GGGGGGGGGGGGGGGGGGGGGG.', '..qqRRRRqqGGGGqqRRRRqq..', '..qqRWWWRqCCCCqRWWWRqq..', '..qqRRRRRqCCCCqRRRRRqq..', '..qqGqqqqqCCCCqqqqqGqq..', '.IIIIIIIIIIIIIIIIIIIIII.', 'IIIIkkkkkkkkkkkkkkkkIIII', '.kkkkkkkkkkkkkkkkkkkkkk.'],
  supply_tower_0: ['........CC........', '.......CCCC.......', '......CCCCCC......', '.......CCCC.......', '.......GGGG.......', '.....PPPPPPPP.....', '...PPPPGGGGPPPP...', '.PPPPqqqqqqqqPPPP.', '...IIWIIIIIIWII...', '...IIWICCCCIWII...', '...IIWICCCCIWII...', '...IIWIIIIIIWII...', '..IIIkkkkkkkkIII..', '.kkkkkkkkkkkkkkkk.'],
  supply_tower_1: ['.......CCCC.......', '......CCCCCC......', '.......CCCC.......', '........CC........', '.......GGGG.......', '.....PPPPPPPP.....', '...PPPPGGGGPPPP...', '.PPPPqqqqqqqqPPPP.', '...IIWIIIIIIWII...', '...IIWICCCCIWII...', '...IIWICCCCIWII...', '...IIWIIIIIIWII...', '..IIIkkkkkkkkIII..', '.kkkkkkkkkkkkkkkk.'],
  arrow_tower_0: ['.......GGGG.......', '.....WWWWWWGC.....', '.......GGGG.......', '.....PPPPPPPP.....', '...PPPPGGGGPPPP...', '.PPPPqqqqqqqqPPPP.', '...IIWICCCCIWII...', '...IIIIIIIIIIII...', '...IIkIIkkIIkII...', '...IIIIIIIIIIII...', '..IIIkkkkkkkkIII..', '.kkkkkkkkkkkkkkkk.'],
  arrow_tower_1: ['........GGGG......', '......WWWWWWGCC...', '........GGGG......', '.....PPPPPPPP.....', '...PPPPGGGGPPPP...', '.PPPPqqqqqqqqPPPP.', '...IIWIRRRRIWII...', '...IIIIIIIIIIII...', '...IIkIIkkIIkII...', '...IIIIIIIIIIII...', '..IIIkkkkkkkkIII..', '.kkkkkkkkkkkkkkkk.'],
} as const;

/**
 * 全 27 个单位的最终实装配置：
 * - 兵种 / 敌军 / 建筑：style = 'vs_gothic' ([I] 幸存者哥特像素)
 * - 5 位神将 & 3 大压轴 Boss：style = 'arcade_kov' ([II] 街机三国硬派像素 + 1px 切边 + 曝气残影)
 */
const UNIT_CONFIGS: Readonly<Record<string, UnitPaletteRecipe>> = {
  // ===== 6 我方常规与晋升兵种 [I] =====
  militia: { style: 'vs_gothic', p: ['#7c8fa6', '#56667a', '#354052'], a: ['#e6d2a8', '#bda373', '#7d6742'], rim: '#c4e0ff', glow: '#7ce8ff', head: 'bandana', torso: 'tunic', weapon: 'spear' },
  elite_shield: { style: 'vs_gothic', p: ['#4e658a', '#334461', '#1e283b'], a: ['#ff525c', '#c42733', '#75121b'], rim: '#ffd95e', glow: '#64ebff', head: 'helm_plume', torso: 'plate_shield', shield: 'tower_shield', weapon: 'cleaver', cape: true },
  shield_guard: { style: 'vs_gothic', p: ['#4a7fd4', '#2e579e', '#1b3566'], a: ['#dce6f2', '#94a3b8', '#526075'], rim: '#5eb8ff', glow: '#70c8ff', head: 'helm_iron', torso: 'plate_shield', shield: 'round_shield', weapon: 'saber' },
  crossbowman: { style: 'vs_gothic', p: ['#36ba6e', '#21874c', '#13522d'], a: ['#ba7c45', '#875429', '#523015'], rim: '#52f59e', glow: '#85ffbd', head: 'hood_shu', torso: 'tunic', weapon: 'crossbow', cape: true },
  xianzhen: { style: 'vs_gothic', p: ['#d43542', '#941b25', '#570d14'], a: ['#5e6880', '#3a4152', '#202430'], rim: '#ff6e42', glow: '#ff9638', head: 'horn_mask', torso: 'spiked', shield: 'spiked_shield', weapon: 'greataxe' },
  white_horse: { style: 'vs_gothic', p: ['#f5f9ff', '#c5d4e8', '#8396b0'], a: ['#4cb8e0', '#2b7ea1', '#184b63'], rim: '#7ceeff', glow: '#ffe066', head: 'cav_helm', torso: 'plate_shield', weapon: 'bow_yt', horse: true },

  // ===== 5 传说与隐藏神将 [II] 街机三国 =====
  guan_yu: { style: 'arcade_kov', p: ['#2ebd68', '#1c8747', '#0f4f28'], a: ['#2ebd68', '#1a753e', '#0d4523'], rim: '#4cf59c', glow: '#5effb8', head: 'guan_yu', torso: 'hero_armor', weapon: 'glaive_guanyu', cape: true },
  zhuge_liang: { style: 'arcade_kov', p: ['#f2f7ff', '#c5d4eb', '#8a9dba'], a: ['#3ca4d4', '#236e96', '#14425c'], rim: '#64ebff', glow: '#6beeff', head: 'zhuge', torso: 'robe', weapon: 'fan_zhuge', robe: true, cape: true },
  lu_bu: { style: 'arcade_kov', p: ['#8f38d9', '#5c1d96', '#350e5c'], a: ['#ff3b4e', '#ba1a2a', '#6e0b16'], rim: '#ff4258', glow: '#ff5268', head: 'lu_bu', torso: 'hero_armor', weapon: 'halberd_lubu', plumes: true, cape: true },
  zhao_yun: { style: 'arcade_kov', p: ['#f0f7ff', '#b8cce6', '#7890b0'], a: ['#3daeff', '#1f6fba', '#114173'], rim: '#7ceeff', glow: '#9ef5ff', head: 'zhao_yun', torso: 'hero_armor', weapon: 'lance_zhaoyun', cape: true },
  diao_chan: { style: 'arcade_kov', p: ['#ff70c8', '#cf3892', '#821c58'], a: ['#ffe8f7', '#f5b3dc', '#b86ca0'], rim: '#ff88d4', glow: '#fff0a6', head: 'diao_chan', torso: 'robe', weapon: 'chakram_diaochan', robe: true, moon: true },

  // ===== 10 黄巾与反制特种敌军 [I] =====
  yt_peasant: { style: 'vs_gothic', p: ['#85664d', '#5e4532', '#3b2a1d'], a: ['#ffe047', '#cca31d', '#85650c'], rim: '#ffcf38', glow: '#ffd859', head: 'yt_turban', torso: 'tunic', weapon: 'pitchfork' },
  yt_archer: { style: 'vs_gothic', p: ['#6c7842', '#49522b', '#2c3318'], a: ['#ffe047', '#cca31d', '#85650c'], rim: '#ffcf38', glow: '#ffe066', head: 'yt_turban', torso: 'tunic', weapon: 'bow_yt' },
  yt_raider: { style: 'vs_gothic', p: ['#a3632c', '#734219', '#47270d'], a: ['#ffe047', '#cca31d', '#85650c'], rim: '#ffae2b', glow: '#ffbe42', head: 'yt_raider', torso: 'tunic', weapon: 'daggers' },
  yt_mystic: { style: 'vs_gothic', p: ['#8442b3', '#57267a', '#34144d'], a: ['#ffe047', '#cca31d', '#85650c'], rim: '#df78ff', glow: '#e882ff', head: 'yt_mystic', torso: 'robe', weapon: 'staff_hex', robe: true },
  yt_brute: { style: 'vs_gothic', p: ['#d48e63', '#a1623e', '#693b22'], a: ['#ffe047', '#b83828', '#731d14'], rim: '#ff7b36', glow: '#ff9233', head: 'yt_turban', torso: 'brute', weapon: 'maul_heavy' },
  xl_cavalry: { style: 'vs_gothic', p: ['#593828', '#3b2318', '#24140d'], a: ['#ff3b4e', '#b81d2d', '#6e0d17'], rim: '#ff384c', glow: '#ff4d5e', head: 'xiliang', torso: 'spiked', weapon: 'spear', horse: true },
  hs_bomber: { style: 'vs_gothic', p: ['#454354', '#2b2a36', '#181721'], a: ['#ff3b3b', '#b81d1d', '#6e0e0e'], rim: '#ff8c26', glow: '#ffae33', head: 'bomber_head', torso: 'tunic', keg: true },
  yj_catapult: { style: 'vs_gothic', p: ['#9e6332', '#6e421d', '#42260e'], a: ['#707c91', '#485161', '#292f3b'], rim: '#ff9642', glow: '#ff6b2b', catapult: true },
  tp_poisoner: { style: 'vs_gothic', p: ['#2e7849', '#1b4f2e', '#0e2e1a'], a: ['#65ff75', '#32ba42', '#196e24'], rim: '#4df56b', glow: '#9eff8c', head: 'poison_hood', torso: 'robe', weapon: 'staff_hex', robe: true },
  nm_rattan: { style: 'vs_gothic', p: ['#d4943b', '#9c6821', '#5e3c10'], a: ['#e63b2e', '#a32017', '#61100a'], rim: '#f2b84b', glow: '#ffd466', head: 'tribal_rattan', torso: 'plate_shield', shield: 'rattan_shield', weapon: 'saber' },

  // ===== 3 大轮回压轴 Boss [II] 街机三国 =====
  boss_zhang_jiao: { style: 'arcade_kov', p: ['#942e8f', '#611a5e', '#380c36'], a: ['#ffe04d', '#c49b1b', '#7d5e0a'], rim: '#e475ff', glow: '#f09eff', head: 'zhang_jiao', torso: 'boss_robe', weapon: 'staff_hex', robe: true, talismans: true, boss: true },
  boss_dong_zhuo: { style: 'arcade_kov', p: ['#4a4e66', '#2c2f40', '#181a24'], a: ['#e02838', '#991420', '#590910'], rim: '#ff3b52', glow: '#ff5e36', head: 'dong_zhuo', torso: 'boss_tyrant', weapon: 'maul_heavy', cape: true, boss: true },
  boss_mo_lubu: { style: 'arcade_kov', p: ['#6d24a6', '#43126b', '#24073d'], a: ['#ff244a', '#b30f2d', '#660518'], rim: '#d44dff', glow: '#e580ff', head: 'mo_lubu', torso: 'boss_tyrant', weapon: 'halberd_lubu', plumes: true, cape: true, boss: true },

  // ===== 3 核心守卫建筑 [I] =====
  center_tent: { style: 'vs_gothic', p: ['#d43238', '#961c22', '#590e12'], a: ['#758099', '#4c5466', '#2b303d'], rim: '#ffd45c', glow: '#ffea96', building: 'center_tent' },
  supply_tower: { style: 'vs_gothic', p: ['#2e8599', '#1c5866', '#0f333d'], a: ['#758099', '#4c5466', '#2b303d'], rim: '#64ebff', glow: '#9ef7ff', building: 'supply_tower' },
  arrow_tower: { style: 'vs_gothic', p: ['#9c352d', '#69201a', '#3d100d'], a: ['#7a8499', '#505869', '#2e3340'], rim: '#ffb84d', glow: '#ffd966', building: 'arrow_tower' },
};

function createGrid(w: number, h: number): string[][] {
  return Array.from({ length: h }, () => Array<string>(w).fill('.'));
}

function stamp(grid: string[][], art: readonly string[], ox: number, oy: number): void {
  const h = grid.length;
  const w = grid[0].length;
  for (let y = 0; y < art.length; y += 1) {
    const gy = oy + y;
    if (gy < 0 || gy >= h) continue;
    const row = art[y];
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const gx = ox + x;
      if (gx >= 0 && gx < w) grid[gy][gx] = ch;
    }
  }
}

function applyOutlines(grid: string[][], opts: { selOut: boolean; outerRim: boolean }): string[] {
  const h = grid.length;
  const w = grid[0].length;
  const out = grid.map((r) => [...r]);
  const dirs = [
    [0, -1],
    [-1, 0],
    [1, 0],
    [0, 1],
  ] as const;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (grid[y][x] !== '.') continue;
      const hasBelow = y < h - 1 && grid[y + 1][x] !== '.' && grid[y + 1][x] !== 'o';
      let hasAny = false;
      for (const [dx, dy] of dirs) {
        const ny = y + dy;
        const nx = x + dx;
        if (ny >= 0 && ny < h && nx >= 0 && nx < w && grid[ny][nx] !== '.' && grid[ny][nx] !== 'o') {
          hasAny = true;
          break;
        }
      }
      if (hasAny) {
        out[y][x] = opts.selOut && hasBelow && (y === 0 || grid[y - 1][x] === '.') ? 'L' : 'o';
      }
    }
  }

  if (!opts.outerRim) {
    return out.map((r) => r.join(''));
  }

  const rimmed = out.map((r) => [...r]);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (out[y][x] !== '.') continue;
      for (const [dx, dy] of dirs) {
        const ny = y + dy;
        const nx = x + dx;
        if (ny >= 0 && ny < h && nx >= 0 && nx < w && out[ny][nx] !== '.') {
          rimmed[y][x] = 'E';
          break;
        }
      }
    }
  }
  return rimmed.map((r) => r.join(''));
}

function buildPalette(cfg: UnitPaletteRecipe): Record<string, string> {
  return {
    o: '#120b1f',
    L: '#35284f',
    E: cfg.rim,
    S: '#ffdfc2',
    s: '#edb88e',
    d: '#b87c56',
    e: '#120c1c',
    w: '#ffffff',
    P: cfg.p[0],
    p: cfg.p[1],
    q: cfg.p[2],
    A: cfg.a[0],
    a: cfg.a[1],
    b: cfg.a[2],
    G: '#fff099',
    g: '#f2be42',
    z: '#7d5216',
    I: '#f2f7ff',
    i: '#a9b8cc',
    k: '#32384a',
    W: '#996236',
    m: '#573419',
    R: '#ff4d5a',
    r: '#c92432',
    c: '#6e1019',
    C: cfg.glow,
    x: cfg.rim,
  };
}

function compileFrame(cfg: UnitPaletteRecipe, frameIdx: 0 | 1, isAtk: boolean): string[] {
  const heroic = cfg.style === 'arcade_kov';
  const outerRim = heroic;
  const selOut = !heroic;

  if (cfg.building) {
    const key = `${cfg.building}_${frameIdx}` as keyof typeof SPECIAL_SPRITES;
    const raw = SPECIAL_SPRITES[key];
    const g = createGrid(raw[0].length + 4, raw.length + 4);
    stamp(g, raw, 2, 2);
    return applyOutlines(g, { selOut, outerRim });
  }

  if (cfg.catapult) {
    const key = (isAtk ? 'catapult_1' : `catapult_${frameIdx}`) as keyof typeof SPECIAL_SPRITES;
    const raw = SPECIAL_SPRITES[key];
    const g = createGrid(raw[0].length + 4, raw.length + 4);
    stamp(g, raw, 2, 2);
    return applyOutlines(g, { selOut, outerRim });
  }

  if (cfg.horse && cfg.torso && cfg.head && cfg.weapon) {
    const g = createGrid(32, 26);
    stamp(g, TORSOS_CHIBI[cfg.torso], 8, 10);
    stamp(g, HEADS[cfg.head], 8, 4);
    stamp(g, SPECIAL_SPRITES[`horse_${frameIdx}`], 3, 12);
    const wp = WEAPONS[cfg.weapon][isAtk ? 'atk' : 'idle'];
    stamp(g, wp, isAtk ? 18 : 16, isAtk ? 8 : 5);
    return applyOutlines(g, { selOut, outerRim });
  }

  const isBoss = Boolean(cfg.boss);
  const W = isBoss ? 40 : heroic ? 34 : 28;
  const H = isBoss ? 34 : heroic ? 28 : 24;
  const g = createGrid(W, H);
  const cx = Math.floor(W / 2) - 6;
  const bounce = !isAtk && frameIdx === 1 ? -1 : 0;
  const lunge = isAtk ? 2 : 0;

  const legKey: keyof typeof LEGS = isBoss
    ? (`boss_${frameIdx}` as const)
    : cfg.robe
      ? (`robe_${frameIdx}` as const)
      : heroic
        ? (`hero_${frameIdx}` as const)
        : (`chibi_${frameIdx}` as const);
  const legArt = LEGS[legKey];
  const legY = H - legArt.length - 1;

  const torsoArt = cfg.torso ? (heroic || isBoss ? TORSOS_HEROIC[cfg.torso] : TORSOS_CHIBI[cfg.torso]) : TORSOS_CHIBI.tunic;
  const torsoY = legY - torsoArt.length + 1 + bounce;

  const headArt = cfg.head ? HEADS[cfg.head] : HEADS.bandana;
  const headY = torsoY - Math.min(6, headArt.length) + bounce;

  if (cfg.plumes) stamp(g, BACKS[`plumes_${frameIdx}`], cx - 1 + lunge, Math.max(1, headY - 3));
  if (cfg.talismans) stamp(g, BACKS[`talismans_${frameIdx}`], cx - 2 + lunge, Math.max(1, headY));
  if (cfg.moon) stamp(g, BACKS.moon_halo, cx + lunge, Math.max(1, headY - 2));
  if (cfg.cape || heroic) stamp(g, BACKS[`cape_${frameIdx}`], cx - 3 + lunge, torsoY);

  stamp(g, legArt, cx + (heroic || isBoss ? 1 : 0) + lunge, legY);
  stamp(g, torsoArt, cx + lunge, torsoY);
  stamp(g, headArt, cx + (heroic || isBoss ? 1 : 0) + lunge, headY);

  if (cfg.keg) {
    stamp(g, PROPS[`powder_keg_${frameIdx}`], cx + lunge, Math.max(1, headY - 6));
  } else if (cfg.shield) {
    stamp(g, PROPS[cfg.shield], cx - 3 + lunge, torsoY - 1);
  }

  if (cfg.weapon) {
    const wp = WEAPONS[cfg.weapon][isAtk ? 'atk' : 'idle'];
    const wx = isAtk ? cx + 8 + lunge : cx + (heroic || isBoss ? 10 : 8);
    const wy = isAtk ? torsoY : Math.max(1, torsoY - wp.length + 5);
    stamp(g, wp, wx, wy);
  }

  return applyOutlines(g, { selOut, outerRim });
}

const compiledCache = new Map<string, CompiledPixelSpec>();

export function getUpgradedUnitSpec(id: string): CompiledPixelSpec | null {
  const cached = compiledCache.get(id);
  if (cached) return cached;
  const cfg = UNIT_CONFIGS[id];
  if (!cfg) return null;

  const spec: CompiledPixelSpec = {
    style: cfg.style,
    rimColor: cfg.rim,
    glowColor: cfg.glow,
    palette: buildPalette(cfg),
    frames: [compileFrame(cfg, 0, false), compileFrame(cfg, 1, false)],
    attackFrame: compileFrame(cfg, 0, true),
  };
  compiledCache.set(id, spec);
  return spec;
}

export function isArcadeHeroOrBossSprite(id: string): boolean {
  return UNIT_CONFIGS[id]?.style === 'arcade_kov';
}
