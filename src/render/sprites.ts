/**
 * 吸血鬼幸存者复古暗黑哥特像素精灵与 UI 图标图集引擎
 * - 纯 Canvas 离线预烘焙（按需懒缓存，零外部图片依赖、零加载闪烁、超小包体）
 * - 自动生成正常帧、水平镜像帧（flipX）与纯白受击闪白剪影（flash）
 * - 绘制时统一关闭插值（imageSmoothingEnabled = false）保持像素锐利
 */

import type { PackTier, UpgradeBranch } from '../core/types';
import { getUpgradedUnitSpec, isArcadeHeroOrBossSprite } from './pixelUnits';

export interface PixelSpriteSpec {
  palette: Record<string, string>;
  frames: readonly (readonly string[])[];
  /** 近战单位专属攻击动作像素帧（出手瞬间切换） */
  attackFrame?: readonly string[];
}

interface CachedFrames {
  normal: HTMLCanvasElement[];
  flipped: HTMLCanvasElement[];
  flash: HTMLCanvasElement[];
  flashFlipped: HTMLCanvasElement[];
  attack?: HTMLCanvasElement;
  attackFlipped?: HTMLCanvasElement;
  attackFlash?: HTMLCanvasElement;
  attackFlashFlipped?: HTMLCanvasElement;
  ghostCyan?: HTMLCanvasElement;
  ghostCyanFlipped?: HTMLCanvasElement;
  ghostGold?: HTMLCanvasElement;
  ghostGoldFlipped?: HTMLCanvasElement;
  w: number;
  h: number;
  /** 像素尺寸归一化倍率（确保新 28~40px 精灵在战阵栏、图鉴框和战场比例均协调） */
  normScale: number;
}

const OUTLINE = '#0b0812';
const SKIN = '#f0c49b';
const SKIN_SH = '#c99068';
const GOLD = '#f2c14e';
const GOLD_HI = '#fff0a6';
const GOLD_SH = '#9e681c';
const STEEL = '#cfd8e3';
const STEEL_SH = '#6f7c91';
const IRON = '#485063';
const IRON_DK = '#272c3a';
const WOOD = '#8c5a32';
const WOOD_DK = '#543219';
const CRIMSON = '#c92e3a';
const CRIMSON_HI = '#f0545c';
const CRIMSON_DK = '#6e1620';

/**
 * 全部单位 / 建筑 / 敌军 / 场景物件像素模板
 * 每个字符对应 1 个逻辑像素，'.' 为透明
 */
const ENTITY_SPECS: Record<string, PixelSpriteSpec> = {
  // ================= 友军单位 =================

  // 1. 乡勇（布巾长矛义兵，16×16）
  militia: {
    palette: {
      o: OUTLINE,
      s: SKIN,
      d: SKIN_SH,
      h: '#d9c598', // 粗布头巾
      t: '#6e7b8a', // 义兵布衣
      u: '#4a5563', // 布衣阴影
      b: '#8c6139', // 腰带与草鞋
      w: WOOD,
      p: STEEL,
      q: '#ffffff',
    },
    frames: [
      [
        '.............qo.',
        '............qpo.',
        '.....oooo...po..',
        '....ohhhho..wo..',
        '....osssso.wo...',
        '....osddso.wo...',
        '....ooooowo.....',
        '...otttttoo.....',
        '..oottttowo.....',
        '..osottuo.......',
        '....obbbbo......',
        '....otuuuo......',
        '....oouoo.......',
        '...oo..oo.......',
        '...ob..ob.......',
        '...oo..oo.......',
      ],
      [
        '..............qo',
        '.............qpo',
        '.....oooo....po.',
        '....ohhhho..wo..',
        '....osssso..wo..',
        '....osddso.wo...',
        '....ooooowo.....',
        '...otttttoo.....',
        '..oottttowo.....',
        '..osottuo.......',
        '....obbbbo......',
        '....otuuuo......',
        '...oo..oo.......',
        '..oo....oo......',
        '..ob....ob......',
        '..oo....oo......',
      ],
    ],
    // 乡勇突刺帧：身体前压、长矛水平猛刺出锋
    attackFrame: [
      '................',
      '................',
      '......oooo......',
      '.....ohhhho.....',
      '.....osssso.....',
      '.....osddso.....',
      '.....oooooo.....',
      '...ootttttoo.qq.',
      '..ootttttwwwppqo',
      '..osotttuooo.qq.',
      '....obbbbo......',
      '....otuuuo......',
      '...oo....oo.....',
      '..oo......oo....',
      '..ob......ob....',
      '..oo......oo....',
    ],
  },

  // 2. 刀盾兵·魏（藏蓝铠甲 + 铁钉重盾 + 环首刀，16×16）
  shield_guard: {
    palette: {
      o: OUTLINE,
      s: SKIN,
      m: '#3962a8', // 魏蓝战袍
      n: '#233f73', // 暗蓝阴影
      i: STEEL,
      k: STEEL_SH,
      r: IRON_DK,
      g: GOLD,
      w: WOOD,
    },
    frames: [
      [
        '......oooo......',
        '.....oiiiio...o.',
        '....oikkkio..oi.',
        '....osssso...oi.',
        '....osooio..oi..',
        '..ooooimmo..oi..',
        '.oikkkimmo.oi...',
        '.oigikimmmoo....',
        '.oikkkimnno.....',
        '.oikkkimnno.....',
        '.oigikinnno.....',
        '..oooomnno......',
        '....oooroo......',
        '....oo..oo......',
        '....or..or......',
        '....oo..oo......',
      ],
      [
        '......oooo......',
        '.....oiiiio..o..',
        '....oikkkio.oi..',
        '....osssso..oi..',
        '....osooio.oi...',
        '..ooooimmo.oi...',
        '.oikkkimmmoi....',
        '.oigikimmmo.....',
        '.oikkkimnno.....',
        '.oikkkimnno.....',
        '.oigikinnno.....',
        '..oooomnno......',
        '...oo..oo.......',
        '...or...or......',
        '...oo...oo......',
        '................',
      ],
    ],
    // 刀盾兵劈斩帧：铁盾护胸、环首刀向前水平横斩
    attackFrame: [
      '......oooo......',
      '.....oiiiio.....',
      '....oikkkio.....',
      '....osssso......',
      '....osooio......',
      '..ooooimmo...oo.',
      '.oikkkimmmo.oiio',
      '.oigikimmmmiiiio',
      '.oikkkimnnooiiio',
      '.oikkkimnno..oo.',
      '.oigikinnno.....',
      '..oooomnno......',
      '...oo....oo.....',
      '..or......or....',
      '..oo......oo....',
      '................',
    ],
  },

  // 3. 精锐刀盾（百战晋升金边重甲 + 红缨盔 + 金饰塔盾，18×18）
  elite_shield: {
    palette: {
      o: OUTLINE,
      s: SKIN,
      r: CRIMSON_HI,
      c: CRIMSON_DK,
      g: GOLD,
      h: GOLD_HI,
      i: STEEL,
      k: STEEL_SH,
      a: '#38465e',
      b: '#222b3d',
    },
    frames: [
      [
        '........oo........',
        '.......orro.......',
        '......orrcoo....o.',
        '......oggggo...oh.',
        '.....oikkkio...oi.',
        '.....osssso...oi..',
        '..ooooigggo..oi...',
        '.oghhhiaaao..oi...',
        '.ogikgiaaaaooi....',
        '.ogikgiaabboo.....',
        '.ogikgiaabbo......',
        '.oghhhiabbbo......',
        '..ooooabbbbo......',
        '.....ogggggo......',
        '.....oo...oo......',
        '.....ob...ob......',
        '.....oo...oo......',
        '..................',
      ],
      [
        '.......oo.........',
        '......orro........',
        '......orrcoo...o..',
        '......oggggo..oh..',
        '.....oikkkio..oi..',
        '.....osssso..oi...',
        '..ooooigggo..oi...',
        '.oghhhiaaao.oi....',
        '.ogikgiaaaaoi.....',
        '.ogikgiaabbo......',
        '.ogikgiaabbo......',
        '.oghhhiabbbo......',
        '..ooooabbbbo......',
        '.....ogggggo......',
        '....oo....oo......',
        '....ob....ob......',
        '....oo....oo......',
        '..................',
      ],
    ],
    // 精锐刀盾重斩帧：红缨前伏、金边大盾顶进、重刀横扫出鞘
    attackFrame: [
      '........oo........',
      '.......orro.......',
      '......orrcoo......',
      '......oggggo......',
      '.....oikkkio......',
      '.....osssso...ooo.',
      '..ooooigggo..ohhh.',
      '.oghhhiaaaaoohiiio',
      '.ogikgiaaaahiiiiio',
      '.ogikgiaabboohiiio',
      '.ogikgiaabbo..ooo.',
      '.oghhhiabbbo......',
      '..ooooabbbbo......',
      '.....ogggggo......',
      '...oo......oo.....',
      '...ob......ob.....',
      '...oo......oo.....',
      '..................',
    ],
  },

  // 4. 连弩兵·蜀（翠绿斗篷 + 诸葛连弩，16×16）
  crossbowman: {
    palette: {
      o: OUTLINE,
      s: SKIN,
      e: '#2e9e5b', // 蜀翠绿
      f: '#1c633a', // 暗绿
      g: GOLD,
      w: WOOD,
      d: WOOD_DK,
      i: STEEL,
    },
    frames: [
      [
        '.....oooo.......',
        '....oeeeeo......',
        '...oefeeefo.....',
        '....osssso......',
        '....ooeeoo..oo..',
        '...oeeeeeeoowi..',
        '..oefeeewwwwwio.',
        '..oefeegwddddoo.',
        '..oefeefo..oo...',
        '...offffo.......',
        '...oogggoo......',
        '....oeeffo......',
        '....oo..oo......',
        '...oo...oo......',
        '...od...od......',
        '...oo...oo......',
      ],
      [
        '.....oooo.......',
        '....oeeeeo......',
        '...oefeeefo.....',
        '....osssso......',
        '....ooeeoo...oo.',
        '...oeeeeeeo.owi.',
        '..oefeeewwwwwwio',
        '..oefeegwddddoo.',
        '..oefeefo...oo..',
        '...offffo.......',
        '...oogggoo......',
        '....oeeffo......',
        '...oo....oo.....',
        '...od....od.....',
        '...oo....oo.....',
        '................',
      ],
    ],
  },

  // 5. 陷阵营·群（黑铁狰狞牛角面甲 + 尖刺暗红甲 + 刺盾战斧，18×18）
  xianzhen: {
    palette: {
      o: OUTLINE,
      g: GOLD,
      r: CRIMSON,
      h: CRIMSON_HI,
      d: CRIMSON_DK,
      i: STEEL,
      k: IRON,
      m: IRON_DK,
      e: '#ff9638', // 反伤炽纹
    },
    frames: [
      [
        '....oo......oo....',
        '...oio.oooo.oio...',
        '....ooomkkmooo..o.',
        '.....omkkkkm...oi.',
        '.....omeeemo..oii.',
        '..oooommmmmmo.oik.',
        '.oikkkirrrrio.oo..',
        '.oiehkiirhrio.om..',
        '.oikkkirddriooom..',
        '.oiehkiirddrioo...',
        '.oikkkirddrio.....',
        '..oooomrrrrro.....',
        '.....omggggmo.....',
        '.....omkmmkmo.....',
        '.....oo....oo.....',
        '....om......om....',
        '....oo......oo....',
        '..................',
      ],
      [
        '....oo......oo....',
        '...oio.oooo.oio...',
        '....ooomkkmooo.o..',
        '.....omkkkkm..oi..',
        '.....omeeemo.oii..',
        '..oooommmmmmooik..',
        '.oikkkirrrriooo...',
        '.oiehkiirhrioom...',
        '.oikkkirddrioo....',
        '.oiehkiirddrio....',
        '.oikkkirddrio.....',
        '..oooomrrrrro.....',
        '.....omggggmo.....',
        '.....omkmmkmo.....',
        '....oo......oo....',
        '....om......om....',
        '....oo......oo....',
        '..................',
      ],
    ],
    // 陷阵营重劈帧：牛角面甲前冲、炽焰战斧大开大合劈下
    attackFrame: [
      '....oo......oo....',
      '...oio.oooo.oio...',
      '....ooomkkmooo....',
      '.....omkkkkm..ooo.',
      '.....omeeemo.oiiho',
      '..oooommmmmmooiieo',
      '.oikkkirrrrioiiieo',
      '.oiehkiirhriooiiho',
      '.oikkkirddrio.ooo.',
      '.oiehkiirddrio....',
      '.oikkkirddrio.....',
      '..oooomrrrrro.....',
      '.....omggggmo.....',
      '....omkmmkmmo.....',
      '...oo......oo.....',
      '..om........om....',
      '..oo........oo....',
      '..................',
    ],
  },

  // 6. 白马义从·群（银白战马 + 青银披风骑射，20×18）
  white_horse: {
    palette: {
      o: OUTLINE,
      w: '#f4f7fc', // 白马毛色
      v: '#bcc8db', // 白马阴影
      c: '#4ca6c9', // 骑射战袍
      b: '#296582', // 战袍阴影
      s: SKIN,
      g: GOLD,
      d: WOOD,
      i: STEEL,
    },
    frames: [
      [
        '.......oooo.........',
        '......occcco....oo..',
        '......osssso...od...',
        '.....oocccoo..od.o..',
        '....obcccccco.od.i..',
        '....obccgcccoodiii..',
        '...ooobbbbbbo.od....',
        '..ovwoogggooo..od...',
        '.ovvwwwwwwwwwwooo...',
        '.ovwwwwwwwwwwwwo....',
        '..ovwwwwwwwvwwwww...',
        '...ovvvvvvvvvvvwo...',
        '...owwvo....owwo....',
        '..owvo.......ovwo...',
        '..owo.........owo...',
        '..oo...........oo...',
        '....................',
        '....................',
      ],
      [
        '.......oooo.........',
        '......occcco....oo..',
        '......osssso...od...',
        '.....oocccoo..od.o..',
        '....obcccccco.od.i..',
        '....obccgcccoodiii..',
        '...ooobbbbbbo.od....',
        '..ovwoogggooo..od...',
        '.ovvwwwwwwwwwwooo...',
        '.ovwwwwwwwwwwwwo....',
        '..ovwwwwwwwvwwwww...',
        '...ovvvvvvvvvvvwo...',
        '....owwo...owwvo....',
        '....ovwo....owvo....',
        '.....owo....owo.....',
        '.....oo......oo.....',
        '....................',
        '....................',
      ],
    ],
  },

  // 6.5 关平（开局默认赠送初始先锋：青绿轻甲 + 红巾头带 + 铁大刀，22×22）
  guan_ping: {
    palette: {
      o: OUTLINE,
      r: '#d9483b', // 红巾头带
      g: '#3ca368', // 蜀绿轻甲
      d: '#236341',
      a: '#b8c4d9', // 铁甲片
      h: '#eef5ff', // 刀锋高光
      s: SKIN,
      w: WOOD_DK,
      b: '#4a3525',
    },
    frames: [
      [
        '.......oooooo.........',
        '......orrrrrro........',
        '......oosssooo....oo..',
        '......oossssoo...ohao.',
        '.......oooooo...ohao..',
        '.....oogggggoo..ohao..',
        '....oggaggagggo.oao...',
        '...oogdaaaadggo.owo...',
        '...oogggggggggoowo....',
        '....oodggggggdowo.....',
        '....oodbbbbbddo.......',
        '.....oodggggdo........',
        '.....ooddddddo........',
        '.....ooddo.oddo.......',
        '.....obbo...obbo......',
        '.....oooo...oooo......',
        '......................',
        '......................',
        '......................',
        '......................',
        '......................',
        '......................',
      ],
      [
        '.......oooooo.........',
        '......orrrrrro.....oo.',
        '......oosssooo....ohao',
        '......oossssoo...ohao.',
        '.......oooooo...ohao..',
        '.....oogggggoo..oao...',
        '....oggaggagggo.owo...',
        '...oogdaaaadggoowo....',
        '...oogggggggggowo.....',
        '....oodggggggdo.......',
        '....oodbbbbbddo.......',
        '.....oodggggdo........',
        '.....ooddddddo........',
        '....ooddo...oddo......',
        '....obbo.....obbo.....',
        '....oooo.....oooo.....',
        '......................',
        '......................',
        '......................',
        '......................',
        '......................',
        '......................',
      ],
    ],
  },

  // 7. 关羽·武圣（红脸长髯 + 绿袍金甲 + 青龙偃月刀，22×22）
  guan_yu: {
    palette: {
      o: OUTLINE,
      f: '#d95348', // 枣红脸
      k: '#17151f', // 美髯长须
      g: GOLD,
      h: GOLD_HI,
      e: '#239e56', // 翠绿战袍
      d: '#146134', // 战袍阴影
      r: CRIMSON_HI, // 红缨
      b: '#9ee8d5', // 青龙刀寒光
      i: STEEL,
      w: WOOD_DK,
    },
    frames: [
      [
        '...............ooo....',
        '........oooo..obbo....',
        '.......oeeeeoobbiio...',
        '......oghhhhgobbiio...',
        '......oeeeeeooobiio...',
        '......offfffo.oroo....',
        '......offkffo..ow.....',
        '.....oookkkoo..ow.....',
        '....oggekkeggo.ow.....',
        '...ogheekkeghgow......',
        '...odeeekkeeddow......',
        '...odeggggggedow......',
        '...odeekkkkeedo.......',
        '...oddeekkkeedo.......',
        '....odeeeeeedo........',
        '....oddddddddo........',
        '....odeo..oedo........',
        '....ooo....ooo........',
        '....ogo....ogo........',
        '....ooo....ooo........',
        '......................',
        '......................',
      ],
      [
        '................ooo...',
        '........oooo...obbo...',
        '.......oeeeeo.obbiio..',
        '......oghhhhgoobbiio..',
        '......oeeeeeo..obiio..',
        '......offfffo..oroo...',
        '......offkffo...ow....',
        '.....oookkkoo...ow....',
        '....oggekkeggo..ow....',
        '...ogheekkeghgoow.....',
        '...odeeekkeeddoow.....',
        '...odeggggggedo.......',
        '...odeekkkkeedo.......',
        '...oddeekkkeedo.......',
        '....odeeeeeedo........',
        '....oddddddddo........',
        '...odeo....oedo.......',
        '...ooo......ooo.......',
        '...ogo......ogo.......',
        '...ooo......ooo.......',
        '......................',
        '......................',
      ],
    ],
    // 关羽青龙横扫帧：弓步压身、青龙偃月刀水平大回旋劈出寒光
    attackFrame: [
      '......................',
      '.......oooo...........',
      '......oeeeeo..........',
      '.....oghhhhgo.........',
      '.....oeeeeeoo.........',
      '.....offfffo..........',
      '.....offkffo.....oooo.',
      '....oookkkoo...oobbbbo',
      '...oggekkeggo.obbiiibo',
      '..ogheekkeghgorbbiiibo',
      '..odeeekkeeddowwwbbbo.',
      '..odeggggggedoo..oooo.',
      '..odeekkkkeedo........',
      '..oddeekkkeedo........',
      '...odeeeeeedo.........',
      '...oddddddddo.........',
      '..odeo....oedo........',
      '..ooo......ooo........',
      '..ogo......ogo........',
      '..ooo......ooo........',
      '......................',
      '......................',
    ],
  },

  // 8. 诸葛亮·卧龙（黑丝纶巾 + 白青鹤氅 + 羽扇 + 符光，22×22）
  zhuge_liang: {
    palette: {
      o: OUTLINE,
      s: SKIN,
      k: '#1c2030', // 纶巾黑冠
      g: GOLD,
      w: '#f2f6ff', // 白鹤氅
      v: '#bcc9e0', // 鹤氅阴影
      c: '#4cd9f2', // 雷阵青光
      b: '#2a7da8', // 道袍青边
    },
    frames: [
      [
        '........oooo..........',
        '.......okkkko....co...',
        '.......okggko...c.....',
        '......okkkkkko........',
        '.......osssso....ooo..',
        '.......osssso...owwwo.',
        '......oowwwwoo.owvvwo.',
        '.....obwwwwwwbowwwwo..',
        '....obwwbggbwwbwooo...',
        '....obwwbwwbwwbwo.....',
        '...obwwwbwwbwwwbo.....',
        '...obvvvbggbvvvbo.....',
        '...obvvvbbbbvvvbo.....',
        '....obwwwwwwwwbo......',
        '....obwwvwwvwwbo......',
        '....obvvvwwvvvbo......',
        '....oobbwwwwbboo......',
        '.....oo......oo.......',
        '.....ok......ok.......',
        '.....oo......oo.......',
        '......................',
        '......................',
      ],
      [
        '........oooo..........',
        '.......okkkko.........',
        '.......okggko....c....',
        '......okkkkkko..co....',
        '.......osssso.....ooo.',
        '.......osssso....owwwo',
        '......oowwwwoo..owvvwo',
        '.....obwwwwwwbo.owwwo.',
        '....obwwbggbwwbwoooo..',
        '....obwwbwwbwwbwo.....',
        '...obwwwbwwbwwwbo.....',
        '...obvvvbggbvvvbo.....',
        '...obvvvbbbbvvvbo.....',
        '....obwwwwwwwwbo......',
        '....obwwvwwvwwbo......',
        '....obvvvwwvvvbo......',
        '....oobbwwwwbboo......',
        '......oo....oo........',
        '......ok....ok........',
        '......oo....oo........',
        '......................',
        '......................',
      ],
    ],
  },

  // 9. 隐藏角色·吕布（双雉鸡翎 + 玄黑紫金铠 + 方天画戟，22×22）
  lu_bu: {
    palette: {
      o: OUTLINE,
      r: '#ff3b4a', // 双雉鸡翎 / 猩红披风
      d: '#8c1422',
      g: GOLD,
      h: GOLD_HI,
      p: '#7b2cbf', // 紫金战甲
      k: '#21182e', // 玄黑甲底
      s: SKIN,
      b: '#e5f2ff', // 画戟月牙刃
      w: WOOD_DK,
    },
    frames: [
      [
        '..oo........oo...ooo..',
        '...or......ro...obbo..',
        '....or.oo.ro...obgho..',
        '.....orggro....obbo...',
        '......oggo.....orro...',
        '......osso......ow....',
        '.....oossso.....ow....',
        '....orpppppo....ow....',
        '...orppggpppo..ow.....',
        '...odpkggkpdo..ow.....',
        '...odppggppdo.ow......',
        '...odpkkkkpdo.ow......',
        '....odppppdo..ow......',
        '....odkggkdo..........',
        '....odpkkpdo..........',
        '....oddo.oddo.........',
        '....oko...oko.........',
        '....ogo...ogo.........',
        '....ooo...ooo.........',
        '......................',
        '......................',
        '......................',
      ],
      [
        '.oo..........oo...ooo.',
        '..or........ro...obbo.',
        '...or..oo..ro...obgho.',
        '....oroggrro....obbo..',
        '......oggo......orro..',
        '......osso.......ow...',
        '.....oossso......ow...',
        '....orpppppo.....ow...',
        '...orppggpppo...ow....',
        '...odpkggkpdo...ow....',
        '...odppggppdo..ow.....',
        '...odpkkkkpdo..ow.....',
        '....odppppdo..........',
        '....odkggkdo..........',
        '....odpkkpdo..........',
        '...oddo...oddo........',
        '...oko.....oko........',
        '...ogo.....ogo........',
        '...ooo.....ooo........',
        '......................',
        '......................',
        '......................',
      ],
    ],
    // 吕布方天画戟横扫帧：双翎怒扬、画戟月牙寒刃横劈
    attackFrame: [
      '..oo........oo........',
      '...or......ro.........',
      '....or.oo.ro..........',
      '.....orggro...........',
      '......oggo............',
      '......osso......oooo..',
      '.....oossso....obhbo..',
      '....orpppppo..obbbbo..',
      '...orppggpppoorbbbho..',
      '...odpkggkpdoowwwbo...',
      '...odppggppdoo..ooo...',
      '...odpkkkkpdo.........',
      '....odppppdo..........',
      '....odkggkdo..........',
      '....odpkkpdo..........',
      '...oddo...oddo........',
      '...oko.....oko........',
      '...ogo.....ogo........',
      '...ooo.....ooo........',
      '......................',
      '......................',
      '......................',
    ],
  },

  // 10. 隐藏角色·赵云（银白龙胆甲 + 蔚蓝战袍 + 亮银长枪，22×22）
  zhao_yun: {
    palette: {
      o: OUTLINE,
      w: '#eef6ff', // 亮银甲
      v: '#a5bddb', // 银甲阴影
      c: '#39a7ff', // 龙胆蓝披风
      b: '#1c5ea8',
      g: GOLD,
      s: SKIN,
      r: '#ff5263', // 枪缨
      k: '#1c2436',
    },
    frames: [
      [
        '........oo.......oo...',
        '.......owwo.....owwo..',
        '......owggwo....owwo..',
        '......oowwoo....orro..',
        '.......osso......ow...',
        '......oossso.....ow...',
        '.....ocwwwwco....ow...',
        '....ocwwggwwco..ow....',
        '...ocbvvggvvbco.ow....',
        '...obwwwwwwwwbow......',
        '...obvvwwwwvvbow......',
        '....obwggggwbo........',
        '....obwwwwwwbo........',
        '....obvvbbvvbo........',
        '.....owwoowwo.........',
        '.....ovvoovvo.........',
        '.....oko..oko.........',
        '.....ooo..ooo.........',
        '......................',
        '......................',
        '......................',
        '......................',
      ],
      [
        '........oo........oo..',
        '.......owwo......owwo.',
        '......owggwo.....owwo.',
        '......oowwoo.....orro.',
        '.......osso.......ow..',
        '......oossso......ow..',
        '.....ocwwwwco.....ow..',
        '....ocwwggwwco...ow...',
        '...ocbvvggvvbco..ow...',
        '...obwwwwwwwwbo.ow....',
        '...obvvwwwwvvbo.......',
        '....obwggggwbo........',
        '....obwwwwwwbo........',
        '....obvvbbvvbo........',
        '....owwo..owwo........',
        '....ovvo..ovvo........',
        '....oko....oko........',
        '....ooo....ooo........',
        '......................',
        '......................',
        '......................',
        '......................',
      ],
    ],
    // 赵云龙胆银枪极速突刺帧：枪缨飞舞、亮银长枪平刺贯穿
    attackFrame: [
      '........oo............',
      '.......owwo...........',
      '......owggwo..........',
      '......oowwoo..........',
      '.......osso...........',
      '......oossso..........',
      '.....ocwwwwco....ooo..',
      '....ocwwggwwcorwwwww..',
      '...ocbvvggvvbco..ooo..',
      '...obwwwwwwwwbo.......',
      '...obvvwwwwvvbo.......',
      '....obwggggwbo........',
      '....obwwwwwwbo........',
      '....obvvbbvvbo........',
      '....owwo..owwo........',
      '....ovvo..ovvo........',
      '....oko....oko........',
      '....ooo....ooo........',
      '......................',
      '......................',
      '......................',
      '......................',
    ],
  },

  // 11. 隐藏角色·貂蝉（绯红金绣流仙裙 + 霓裳月环，22×22）
  diao_chan: {
    palette: {
      o: OUTLINE,
      k: '#1c1528', // 乌发发髻
      g: GOLD,
      h: '#fff3b8', // 月光环
      p: '#ff6bc9', // 霓裳绯粉
      r: '#d93870', // 霓裳暗绯
      w: '#ffe8f6', // 飘带高光
      s: SKIN,
    },
    frames: [
      [
        '.......ooooo..........',
        '......okkgkko....oo...',
        '.....okkskkkko..ohho..',
        '......ossssso..oh..ho.',
        '.......osssso..oh..ho.',
        '......ooppppoo..ohho..',
        '.....owppggppwo..oo...',
        '....owppgppgppwo......',
        '....owrppppppprwo.....',
        '...owwrppggpprwwo.....',
        '...ow.orpppppro.o.....',
        '......orpppppro.......',
        '.....orppwwpppro......',
        '.....orrpwwpprro......',
        '....orrrppppprrro.....',
        '....orrrrrrrrrrro.....',
        '.....ooooooooooo......',
        '......oo.....oo.......',
        '......................',
        '......................',
        '......................',
        '......................',
      ],
      [
        '.......ooooo.....oo...',
        '......okkgkko...ohho..',
        '.....okkskkkko.oh..ho.',
        '......ossssso..oh..ho.',
        '.......osssso...ohho..',
        '......ooppppoo...oo...',
        '.....owppggppwo.......',
        '....owppgppgppwo......',
        '...owwrppppppprwwo....',
        '...ow.orppggppro.wo...',
        '......orpppppro.......',
        '.....orppwwpppro......',
        '.....orrpwwpprro......',
        '....orrrppppprrro.....',
        '....orrrrrrrrrrro.....',
        '.....ooooooooooo......',
        '.......oo...oo........',
        '......................',
        '......................',
        '......................',
        '......................',
        '......................',
      ],
    ],
  },

  // 9. 屯田所（飞檐军粮仓 + 金谷麦垛 + 灯火窗，22×22）
  farmland: {
    palette: {
      o: OUTLINE,
      r: '#3d5c48', // 青瓦屋顶
      e: '#263d30', // 瓦檐阴影
      g: GOLD,
      h: GOLD_HI,
      w: '#8a5a32', // 原木墙
      d: '#54341b', // 木柱阴影
      l: '#ffcf54', // 灯火
      y: '#d9a441', // 粮袋
      s: '#6b6d78', // 石基
    },
    frames: [
      [
        '..........oo..........',
        '.........oggo.........',
        '.......oorggroo.......',
        '.....oorrrrrrrroo.....',
        '...oorrererererrroo...',
        '..oeeeeeeeeeeeeeeeeo..',
        '.oooddddddddddddddooo.',
        '...odwwwwwwwwwwwwdo...',
        '...odwwollllowwwwdo...',
        '...odwwollllowwwwdo...',
        '...odwwoooooowwwwdo...',
        '...odwwwwwwwwwwwwdo...',
        '..oodwwdggggdwwwwdoo..',
        '.oyydwwdggggdwwwwdyyo.',
        '.ohyyddddddddddddyyho.',
        '.oyyyssssssssssssyyyo.',
        '..ooossssssssssssooo..',
        '....oooooooooooooo....',
        '......................',
        '......................',
      ],
      [
        '..........oo..........',
        '.........ohho.........',
        '.......oorggroo.......',
        '.....oorrrrrrrroo.....',
        '...oorrererererrroo...',
        '..oeeeeeeeeeeeeeeeeo..',
        '.oooddddddddddddddooo.',
        '...odwwwwwwwwwwwwdo...',
        '...odwwohllhowwwwdo...',
        '...odwwollllowwwwdo...',
        '...odwwoooooowwwwdo...',
        '...odwwwwwwwwwwwwdo...',
        '..oodwwdggggdwwwwdoo..',
        '.oyydwwdggggdwwwwdyyo.',
        '.ohyyddddddddddddyyho.',
        '.oyyyssssssssssssyyyo.',
        '..ooossssssssssssooo..',
        '....oooooooooooooo....',
        '......................',
        '......................',
      ],
    ],
  },

  // ================= 黄巾敌军 =================

  // 10. 黄巾农夫（鲜明黄巾 + 破褐衣 + 农叉木棍，16×16）
  yt_peasant: {
    palette: {
      o: OUTLINE,
      y: '#f7cf3e', // 标志黄巾
      z: '#c4901b', // 黄巾暗部
      s: '#d9b18c',
      c: '#6b5340', // 粗布褐衣
      d: '#453326',
      w: WOOD,
      i: STEEL_SH,
    },
    frames: [
      [
        '.....oooo....o..',
        '....oyyyyo..oio.',
        '...ozyyyyzo.oio.',
        '....osssso..ow..',
        '....osddso..ow..',
        '....ooccoo.ow...',
        '...occccccoow...',
        '..ooccdcccoo....',
        '..osocdddco.....',
        '....ocdddco.....',
        '....oddddo......',
        '....oo..oo......',
        '...oo...oo......',
        '...od...od......',
        '...oo...oo......',
        '................',
      ],
      [
        '.....oooo...o...',
        '....oyyyyo.oio..',
        '...ozyyyyzo.oio.',
        '....osssso..ow..',
        '....osddso.ow...',
        '....ooccoo.ow...',
        '...occccccoow...',
        '..ooccdcccoo....',
        '..osocdddco.....',
        '....ocdddco.....',
        '....oddddo......',
        '...oo....oo.....',
        '...od....od.....',
        '...oo....oo.....',
        '................',
        '................',
      ],
    ],
    // 黄巾农夫突刺帧：躬身前扑、农叉水平猛戳
    attackFrame: [
      '................',
      '.....oooo.......',
      '....oyyyyo......',
      '...ozyyyyzo.....',
      '....osssso......',
      '....osddso...oo.',
      '....ooccoo..oio.',
      '...occcccowwwio.',
      '..ooccdccooooio.',
      '..osocdddco..oo.',
      '....oddddo......',
      '...oo....oo.....',
      '..od......od....',
      '..oo......oo....',
      '................',
      '................',
    ],
  },

  // 11. 黄巾弓手（黄巾 + 暗绿猎衣 + 长弓，16×16）
  yt_archer: {
    palette: {
      o: OUTLINE,
      y: '#f7cf3e',
      z: '#c4901b',
      s: '#d9b18c',
      c: '#596138',
      d: '#383d22',
      w: WOOD,
      i: STEEL,
    },
    frames: [
      [
        '.....oooo.......',
        '....oyyyyo..oo..',
        '...ozyyyyzo.ow..',
        '....osssso...ow.',
        '....ooccoo...ow.',
        '...occcccoo..ow.',
        '..ooccdccooiiow.',
        '..osocdddco..ow.',
        '....ocdddco.ow..',
        '....oddddo..oo..',
        '....oo..oo......',
        '...oo...oo......',
        '...od...od......',
        '...oo...oo......',
        '................',
        '................',
      ],
      [
        '.....oooo.......',
        '....oyyyyo...oo.',
        '...ozyyyyzo..ow.',
        '....osssso....ow',
        '....ooccoo....ow',
        '...occcccoo...ow',
        '..ooccdccooiiiow',
        '..osocdddco...ow',
        '....ocdddco..ow.',
        '....oddddo...oo.',
        '...oo....oo.....',
        '...od....od.....',
        '...oo....oo.....',
        '................',
        '................',
        '................',
      ],
    ],
  },

  // 12. 黄巾力士·精英（魁梧赤膊铁甲肩 + 狼牙巨锤，20×20）
  yt_brute: {
    palette: {
      o: OUTLINE,
      y: '#ffd43b',
      z: '#bf8517',
      s: '#cc8a64', // 古铜壮躯
      d: '#965c3e',
      b: '#8c3b2b', // 赤铜肩甲
      r: '#c94a36',
      k: IRON,
      i: STEEL,
      w: WOOD_DK,
    },
    frames: [
      [
        '......oooooo........',
        '.....oyyyyyyo....oo.',
        '....ozyyyyyyzo..oiko',
        '.....osssssso..oikio',
        '.....osooosso..oikio',
        '...ooooddddooo..oiko',
        '..orbbossssobbro.ow.',
        '.orbbbossssobbbroow.',
        '.obbbsosddsosbbboow.',
        '..ooososddsosoooow..',
        '....oosddddsoooo....',
        '....oyyyyyyyyo......',
        '....okkkkkkkko......',
        '....okkkookkko......',
        '....okko..okko......',
        '...okko....okko.....',
        '...oooo....oooo.....',
        '....................',
        '....................',
        '....................',
      ],
      [
        '......oooooo........',
        '.....oyyyyyyo...oo..',
        '....ozyyyyyyzo.oiko.',
        '.....osssssso.oikio.',
        '.....osooosso.oikio.',
        '...ooooddddooo.oiko.',
        '..orbbossssobbroow..',
        '.orbbbossssobbbroow.',
        '.obbbsosddsosbbboow.',
        '..ooososddsosoooow..',
        '....oosddddsoooo....',
        '....oyyyyyyyyo......',
        '....okkkkkkkko......',
        '....okkkookkko......',
        '...okko....okko.....',
        '...oooo....oooo.....',
        '....................',
        '....................',
        '....................',
        '....................',
      ],
    ],
    // 黄巾力士重锤砸地帧：双臂前砸、巨型狼牙铁锤猛击地面
    attackFrame: [
      '....................',
      '......oooooo........',
      '.....oyyyyyyo.......',
      '....ozyyyyyyzo......',
      '.....osssssso.......',
      '.....osooosso.......',
      '...ooooddddooo......',
      '..orbbossssobbro....',
      '.orbbbossssobbbroo..',
      '.obbbsosddsosbbbww..',
      '..ooososddsosooowko.',
      '....oosddddsoo.oikio',
      '....oyyyyyyyyo.oikio',
      '....okkkkkkkko.oikio',
      '....okkkookkko..oko.',
      '...okko....okko.....',
      '...oooo....oooo.....',
      '....................',
      '....................',
      '....................',
    ],
  },

  // 13. 黄巾疾行兵（前倾飞奔 + 飘荡黄巾尾 + 双匕首，16×16）
  yt_raider: {
    palette: {
      o: OUTLINE,
      y: '#ffd43b',
      z: '#c48a18',
      s: '#d9b18c',
      c: '#8f5929',
      d: '#573314',
      i: STEEL,
    },
    frames: [
      [
        '......oooo......',
        '..oo.oyyyyo.....',
        '.oyyzyyyyyo.....',
        '..oo.osssso.....',
        '.....ooccoo..oo.',
        '....occcccooiio.',
        '...ooccdccoo....',
        '..oiocdddco.....',
        '..oo.odddo......',
        '....oo..oo......',
        '...oo....oo.....',
        '..od......od....',
        '..oo......oo....',
        '................',
        '................',
        '................',
      ],
      [
        '......oooo......',
        '.ooo.oyyyyo.....',
        'oyyzyyyyyyo.....',
        '..oo.osssso..oo.',
        '.....ooccoo.iio.',
        '....occcccoo....',
        '...ooccdccoo....',
        '...oocdddco.....',
        '...i.odddo......',
        '.....oo.oo......',
        '....oo...oo.....',
        '....od...od.....',
        '....oo...oo.....',
        '................',
        '................',
        '................',
      ],
    ],
    // 黄巾疾行兵双匕交叉疾斩帧：极低伏身、双匕交错寒光前突
    attackFrame: [
      '................',
      '......oooo......',
      '.ooo.oyyyyo.....',
      'oyyzyyyyyyo..oo.',
      '..oo.osssso.oio.',
      '.....ooccoooiio.',
      '....occcccooiio.',
      '...ooccdccooiio.',
      '...oocdddco..oo.',
      '.....odddo......',
      '...oo....oo.....',
      '..od......od....',
      '..oo......oo....',
      '................',
      '................',
      '................',
    ],
  },

  // 14. 黄巾术士（暗紫妖道袍 + 黄符绶带 + 诅咒法杖，18×18）
  yt_mystic: {
    palette: {
      o: OUTLINE,
      y: '#ffd43b',
      p: '#6e3794', // 妖道紫袍
      d: '#3e1c59',
      m: '#e37aff', // 咒珠光
      w: WOOD_DK,
      s: '#d9b18c',
    },
    frames: [
      [
        '.......oooo....oo.',
        '......oyyyyo..ommo',
        '.....oyyyyyyo.ommo',
        '......osssso...oo.',
        '......ooppoo...ow.',
        '.....oppppppo..ow.',
        '....oppdyydppo.ow.',
        '....opddyddppoow..',
        '....opdpypdppoow..',
        '....opdpypdpdoo...',
        '....oodpypddoo....',
        '.....odpypddo.....',
        '.....odpypddo.....',
        '.....odddddd......',
        '.....oo...oo......',
        '.....oo...oo......',
        '..................',
        '..................',
      ],
      [
        '.......oooo...oooo',
        '......oyyyyo.ommmm',
        '.....oyyyyyyo.ommo',
        '......osssso...oo.',
        '......ooppoo...ow.',
        '.....oppppppo..ow.',
        '....oppdyydppo.ow.',
        '....opddyddppoow..',
        '....opdpypdppoow..',
        '....opdpypdpdoo...',
        '....oodpypddoo....',
        '.....odpypddo.....',
        '.....odpypddo.....',
        '.....oddddddo.....',
        '......oo..oo......',
        '......oo..oo......',
        '..................',
        '..................',
      ],
    ],
  },

  // 15. Boss：天公将军·张角（高冠紫金道袍 + 漂浮黄符 + 雷电九节杖，28×28）
  boss_zhang_jiao: {
    palette: {
      o: OUTLINE,
      g: '#ffd84d', // 天公金冠
      y: '#f7cf3e', // 黄巾天公额带
      h: '#fff5b8', // 圣光高光
      z: '#b57b16',
      p: '#7a2575', // 皇紫道袍
      q: '#4a1348', // 暗紫阴影
      r: '#d93259', // 绯红领饰
      m: '#e47dff', // 紫雷电光
      c: '#ffffff',
      s: '#e8c09c',
      k: '#1c1824',
      w: WOOD_DK,
    },
    frames: [
      [
        '...........oooooo...........',
        '..........oghhhhgo.......oo.',
        '..........oggggggo......omco',
        '.........ogzggggzgo....omcco',
        '........oooggggggooo....ommo',
        '........oyggggggggyo.....oo.',
        '.........oossssssoo......ow.',
        '..ooo.....oskooskso......ow.',
        '.ogggo....osskkkss.......ow.',
        '.ogzgo...oorkkkkrro..ooo.ow.',
        '.ogggo..opprkkkkrrpoogggoow.',
        '..ooo..opppgkkkkggppogzgowo.',
        '.......oppqggggggqppogggoo..',
        '......oppqqgppppgqqppoooo...',
        '......oppqqgprrpgqqppo......',
        '.....oppqqqgprrpgqqqppo.....',
        '.....oppqqqgppppgqqqppo.....',
        '.....oppqqqggggggqqqppo.....',
        '.....oqqqqqggggggqqqqqo.....',
        '......oqqqqgppppgqqqqo......',
        '......oqqqqgppppgqqqqo......',
        '......oqqqqgqqqqgqqqqo......',
        '.......oooooggggooooo.......',
        '........oooo....oooo........',
        '........oggo....oggo........',
        '........oooo....oooo........',
        '............................',
        '............................',
      ],
      [
        '...........oooooo........oo.',
        '..........oghhhhgo......omco',
        '..........oggggggo.....omcco',
        '.........ogzggggzgo....omcco',
        '........oooggggggooo....ommo',
        '........oyggggggggyo.....oo.',
        '..ooo....oossssssoo......ow.',
        '.ogggo....oskooskso......ow.',
        '.ogzgo....osskkkss...ooo.ow.',
        '.ogggo...oorkkkkrro.ogggoow.',
        '..ooo...opprkkkkrrpoogzgowo.',
        '.......opppgkkkkggppogggoo..',
        '.......oppqggggggqppooooo...',
        '......oppqqgppppgqqppo......',
        '......oppqqgprrpgqqppo......',
        '.....oppqqqgprrpgqqqppo.....',
        '.....oppqqqgppppgqqqppo.....',
        '.....oppqqqggggggqqqppo.....',
        '.....oqqqqqggggggqqqqqo.....',
        '......oqqqqgppppgqqqqo......',
        '......oqqqqgppppgqqqqo......',
        '......oqqqqgqqqqgqqqqo......',
        '.......oooooggggooooo.......',
        '.......oooo......oooo.......',
        '.......oggo......oggo.......',
        '.......oooo......oooo.......',
        '............................',
        '............................',
      ],
    ],
  },

  // 15b. 第 2 轮大 Boss：西凉魔君·董卓（巨型玄黑铁甲 + 猩红重披风 + 狼牙巨锤，28×28）
  boss_dong_zhuo: {
    palette: {
      o: OUTLINE,
      g: GOLD,
      r: '#c92631', // 暴虐血红披风
      d: '#69121a',
      k: '#2a2a38', // 玄铁重甲
      m: '#4e5269', // 铠甲高光
      s: '#d9a482',
      i: '#b8c4d9', // 狼牙铁锤
      w: WOOD_DK,
    },
    frames: [
      [
        '..........oooooo............',
        '.........oggggggo......oooo.',
        '........okkkkkkkko....oiiiio',
        '........okssssssko...oikiiio',
        '........okskkkskko....oiiiio',
        '.......oorkkkkkkrro....oooo.',
        '......orrmmmmmmmmrro....ow..',
        '.....orrmmggggggmmrro...ow..',
        '....ordmmgkkkkkkgmmdro..ow..',
        '....ordmmgkkkkkkgmmdro.ow...',
        '...orddmmmggggggmmmddroow...',
        '...orddmmmmmmmmmmmmddrow....',
        '...orddkkkggggggkkkddro.....',
        '...orddkkkkkkkkkkkkddro.....',
        '....orddkkggggggkkddro......',
        '....orddmmmmmmmmmmddro......',
        '....orddkkkkkkkkkkddro......',
        '.....orddkkkddkkkddro.......',
        '.....ordddko..okdddro.......',
        '......ooooo....ooooo........',
        '......okkkko..okkkko........',
        '......oggggo..oggggo........',
        '......oooooo..oooooo........',
        '............................',
        '............................',
        '............................',
        '............................',
        '............................',
      ],
      [
        '..........oooooo.......oooo.',
        '.........oggggggo.....oiiiio',
        '........okkkkkkkko...oikiiio',
        '........okssssssko....oiiiio',
        '........okskkkskko.....oooo.',
        '.......oorkkkkkkrro.....ow..',
        '......orrmmmmmmmmrro....ow..',
        '.....orrmmggggggmmrro...ow..',
        '....ordmmgkkkkkkgmmdro..ow..',
        '....ordmmgkkkkkkgmmdro.ow...',
        '...orddmmmggggggmmmddro.....',
        '...orddmmmmmmmmmmmmddro.....',
        '...orddkkkggggggkkkddro.....',
        '...orddkkkkkkkkkkkkddro.....',
        '....orddkkggggggkkddro......',
        '....orddmmmmmmmmmmddro......',
        '....orddkkkkkkkkkkddro......',
        '.....orddkkkddkkkddro.......',
        '....ordddko....okdddro......',
        '.....ooooo......ooooo.......',
        '.....okkkko....okkkko.......',
        '.....oggggo....oggggo.......',
        '.....oooooo....oooooo.......',
        '............................',
        '............................',
        '............................',
        '............................',
        '............................',
      ],
    ],
    // 董卓巨锤重砸帧：铁甲前压、狼牙重锤猛砸地面
    attackFrame: [
      '..........oooooo............',
      '.........oggggggo...........',
      '........okkkkkkkko..........',
      '........okssssssko..........',
      '........okskkkskko..........',
      '.......oorkkkkkkrro.........',
      '......orrmmmmmmmmrro........',
      '.....orrmmggggggmmrro.......',
      '....ordmmgkkkkkkgmmdro......',
      '....ordmmgkkkkkkgmmdroww....',
      '...orddmmmggggggmmmddroow...',
      '...orddmmmmmmmmmmmmddro.ow..',
      '...orddkkkggggggkkkddrooooo.',
      '...orddkkkkkkkkkkkkddroiiiio',
      '....orddkkggggggkkddrooikiio',
      '....orddmmmmmmmmmmddrooiiiio',
      '....orddkkkkkkkkkkddro.oooo.',
      '.....orddkkkddkkkddro.......',
      '....ordddko....okdddro......',
      '.....ooooo......ooooo.......',
      '.....okkkko....okkkko.......',
      '.....oggggo....oggggo.......',
      '.....oooooo....oooooo.......',
      '............................',
      '............................',
      '............................',
      '............................',
      '............................',
    ],
  },

  // V2-B 1: 西凉铁骑（黑甲铁马 + 红缨长枪，16×16）
  xl_cavalry: {
    palette: {
      o: OUTLINE,
      r: '#e63946',
      k: '#2a2d3a',
      i: STEEL,
      h: '#5c3c24',
      d: '#382214',
      g: '#e6b84c',
    },
    frames: [
      [
        '......oo........',
        '.....orro...oo..',
        '.....okko..oiio.',
        '....okgkko.oio..',
        '....okkkkooo....',
        '..oohhhhhoo.....',
        '.ohhhhhhhhho....',
        '.ohhdhhhhhho....',
        '..oohhhhhho.....',
        '...ohhoohho.....',
        '..ohho..ohho....',
        '..odd....odd....',
        '..oo......oo....',
        '................',
        '................',
        '................',
      ],
      [
        '......oo........',
        '....orro....oo..',
        '.....okko..oiio.',
        '....okgkko.oio..',
        '....okkkkooo....',
        '..oohhhhhoo.....',
        '.ohhhhhhhhho....',
        '.ohhdhhhhhho....',
        '..oohhhhhho.....',
        '...ohhoohho.....',
        '...ohho.ohho....',
        '....odd..odd....',
        '....oo....oo....',
        '................',
        '................',
        '................',
      ],
    ],
  },

  // V2-B 2: 火药死士（红巾 + 头顶燃芯火药桶，16×16）
  hs_bomber: {
    palette: {
      o: OUTLINE,
      f: '#ff922b',
      y: '#ffe066',
      r: '#d93232',
      w: '#7a4722',
      d: '#472812',
      s: '#d9b18c',
      k: '#2b2b36',
    },
    frames: [
      [
        '......ofy.......',
        '....oowwwo......',
        '...owwdddwo.....',
        '...owwrrwwo.....',
        '....oowwwo......',
        '.....orrrro.....',
        '.....osssso.....',
        '....ookkkkoo....',
        '...okkkkkkko....',
        '....okkkko......',
        '....ok..ko......',
        '...ok....ko.....',
        '...oo....oo.....',
        '................',
        '................',
        '................',
      ],
      [
        '.....oyfo.......',
        '....oowwwo......',
        '...owwdddwo.....',
        '...owwrrwwo.....',
        '....oowwwo......',
        '.....orrrro.....',
        '.....osssso.....',
        '....ookkkkoo....',
        '...okkkkkkko....',
        '....okkkko......',
        '.....okko.......',
        '....ok..ko......',
        '....oo..oo......',
        '................',
        '................',
        '................',
      ],
    ],
  },

  // V2-B 3: 霹雳投石车（木架重车 + 抛石臂 + 巨石，16×16）
  yj_catapult: {
    palette: {
      o: OUTLINE,
      w: '#8a562a',
      d: '#4f2f15',
      s: '#9ea8b8',
      k: '#525b6b',
      i: STEEL,
    },
    frames: [
      [
        '..ooo...........',
        '.osssso.........',
        '.oskkso..oo.....',
        '..oooo..owwo....',
        '.......owdwo....',
        '......owdwo.....',
        '..oooowdwwooo...',
        '.owwwwwwwwwwwo..',
        '.owddddddddddo..',
        '.owwoooooowwwo..',
        '.owoo....ooowo..',
        '.oddo....odddo..',
        '..oo......ooo...',
        '................',
        '................',
        '................',
      ],
      [
        '....ooo.........',
        '...osssso.......',
        '...oskkso.oo....',
        '....oooo.owwo...',
        '........owdwo...',
        '......oowdwo....',
        '..oooowdwwooo...',
        '.owwwwwwwwwwwo..',
        '.owddddddddddo..',
        '.owwoooooowwwo..',
        '.owoo....ooowo..',
        '.oddo....odddo..',
        '..oo......ooo...',
        '................',
        '................',
        '................',
      ],
    ],
  },

  // V2-B 4: 毒雾妖师（幽绿法袍 + 毒焰法杖，16×16）
  tp_poisoner: {
    palette: {
      o: OUTLINE,
      g: '#52e060',
      l: '#a8ff9e',
      p: '#265c38',
      d: '#143320',
      s: '#c9b39c',
      w: WOOD_DK,
    },
    frames: [
      [
        '.....oooo...oo..',
        '....oppppo.oglo.',
        '....opddpo.oggo.',
        '....osssso..ow..',
        '....oppppo..ow..',
        '...oppppppoow...',
        '...opdggdpoow...',
        '...oppppppoow...',
        '...opddddpo.....',
        '....oppppo......',
        '....op..po......',
        '....oo..oo......',
        '................',
        '................',
        '................',
        '................',
      ],
      [
        '.....oooo..oo...',
        '....oppppooglo..',
        '....opddpooggo..',
        '....osssso.ow...',
        '....oppppo.ow...',
        '...oppppppoow...',
        '...opdggdpoow...',
        '...oppppppoow...',
        '...opddddpo.....',
        '....oppppo......',
        '.....oppo.......',
        '.....oooo.......',
        '................',
        '................',
        '................',
        '................',
      ],
    ],
  },

  // V2-B 5: 南蛮藤甲重卫（金褐藤甲 + 巨型藤盾，16×16）
  nm_rattan: {
    palette: {
      o: OUTLINE,
      t: '#c98a3b',
      d: '#7d4f1a',
      y: '#f2c15a',
      s: '#b57b52',
      r: '#b83227',
    },
    frames: [
      [
        '.....oooo.......',
        '....orrrro......',
        '....osssso......',
        '..ooottttooo....',
        '.oyttttttttto...',
        '.oytddtttttdto..',
        '.oyttddttddtto..',
        '.oyttttttttto...',
        '.oytddtttttdto..',
        '..oooottttooo...',
        '....oddddo......',
        '....od..do......',
        '...od....do.....',
        '...oo....oo.....',
        '................',
        '................',
      ],
      [
        '.....oooo.......',
        '....orrrro......',
        '....osssso......',
        '..ooottttooo....',
        '.oyttttttttto...',
        '.oytddtttttdto..',
        '.oyttddttddtto..',
        '.oyttttttttto...',
        '.oytddtttttdto..',
        '..oooottttooo...',
        '....oddddo......',
        '.....oddo.......',
        '....od..do......',
        '....oo..oo......',
        '................',
        '................',
      ],
    ],
  },

  // 15c. 第 3 轮大 Boss：鬼神战魔·魔吕布（双魔翎 + 暗黑紫焰魔甲 + 紫雷方天画戟，28×28）
  boss_mo_lubu: {
    palette: {
      o: OUTLINE,
      r: '#ff2442', // 魔焰双翎
      d: '#750c1e',
      m: '#c84bff', // 魔紫雷光
      p: '#531978', // 魔甲紫底
      k: '#171124', // 暗黑魔钢
      g: '#ffd84d',
      c: '#ffe6ff',
      w: '#3a224d',
    },
    frames: [
      [
        '..oo..............oo....ooo.',
        '...or............ro....omco.',
        '....or...oooo...ro....omcco.',
        '.....or.oggggo.ro.....ommo..',
        '......oropppporo......orro..',
        '.......ookkkkoo........ow...',
        '.......okrkkrko........ow...',
        '......oorppppproo......ow...',
        '.....orppggggpprro....ow....',
        '....ordppgmmgpprdro...ow....',
        '....ordppgmmgpprdro..ow.....',
        '...orddpppggpppddro.ow......',
        '...orddppkkkkppddroow.......',
        '....ordppggggppdro..........',
        '....ordppkmmkppdro..........',
        '....ordppkkkkppdro..........',
        '.....orddpkkpddro...........',
        '.....orddo..odro............',
        '.....okko....okko...........',
        '.....ommo....ommo...........',
        '.....oooo....oooo...........',
        '............................',
        '............................',
        '............................',
        '............................',
        '............................',
        '............................',
        '............................',
      ],
      [
        '.oo................oo...ooo.',
        '..or..............ro...omco.',
        '...or....oooo....ro...omcco.',
        '....or..oggggo..ro....ommo..',
        '.....or.oppppo.ro.....orro..',
        '.......ookkkkoo........ow...',
        '.......okrkkrko........ow...',
        '......oorppppproo......ow...',
        '.....orppggggpprro.....ow...',
        '....ordppgmmgpprdro...ow....',
        '....ordppgmmgpprdro..ow.....',
        '...orddpppggpppddro.ow......',
        '...orddppkkkkppddro.........',
        '....ordppggggppdro..........',
        '....ordppkmmkppdro..........',
        '....ordppkkkkppdro..........',
        '.....orddpkkpddro...........',
        '....orddo....odro...........',
        '....okko......okko..........',
        '....ommo......ommo..........',
        '....oooo......oooo..........',
        '............................',
        '............................',
        '............................',
        '............................',
        '............................',
        '............................',
        '............................',
      ],
    ],
    // 魔吕布紫雷画戟横扫帧
    attackFrame: [
      '..oo..............oo........',
      '...or............ro.........',
      '....or...oooo...ro..........',
      '.....or.oggggo.ro...........',
      '......oropppporo............',
      '.......ookkkkoo.......oooo..',
      '.......okrkkrko......omcco..',
      '......oorppppproo...ommcco..',
      '.....orppggggpprro.ormmcco..',
      '....ordppgmmgpprdroowwmmmo..',
      '....ordppgmmgpprdroo..oooo..',
      '...orddpppggpppddro.........',
      '...orddppkkkkppddro.........',
      '....ordppggggppdro..........',
      '....ordppkmmkppdro..........',
      '....ordppkkkkppdro..........',
      '.....orddpkkpddro...........',
      '....orddo....odro...........',
      '....okko......okko..........',
      '....ommo......ommo..........',
      '....oooo......oooo..........',
      '............................',
      '............................',
      '............................',
      '............................',
      '............................',
      '............................',
      '............................',
    ],
  },

  // ================= 战场核心建筑 =================

  // 16. 主公中军大帐（暗红金檐中军帅堡，32×32）
  center_tent: {
    palette: {
      o: OUTLINE,
      g: GOLD,
      h: GOLD_HI,
      z: GOLD_SH,
      r: '#b5282c', // 赤红帅帐
      e: '#e0423f', // 亮红高光
      d: '#6e1419', // 暗红阴影
      s: '#4f5568', // 青石台基
      k: '#2f3342', // 石基暗部
      w: '#7a4b2a', // 朱门梁柱
      l: '#ffcf4d', // 灯笼暖光
    },
    frames: [
      [
        '...............oo...............',
        '...............ogoooo...........',
        '...............ogeeego..........',
        '...............ogerrrgo.........',
        '...............ogggggo..........',
        '...............oo...............',
        '..............oggo..............',
        '.............ohggho.............',
        '...........oorggggroo...........',
        '.........ooreerrrrerroo.........',
        '.......ooreerrrggrrrerroo.......',
        '.....ooreerrrrrggrrrrrerroo.....',
        '...ooreerrrrrrrggrrrrrrrerroo...',
        '..ooggggggggggggggggggggggggoo..',
        '.ooddddddddddddddddddddddddddoo.',
        '..oooddddddddddddddddddddddooo..',
        '....odrrwrrrddggggddrrrwrrdo....',
        '....odrrwrrrdghhhhgdrrewrrdo....',
        '....odrrwrrrdghllhgdrrewrrdo....',
        '....odrrwrrrdgllllgdrrewrrdo....',
        '....odrrwrrrdgllllgdrrewrrdo....',
        '....odrrwrrrdgddddgdrrewrrdo....',
        '...oodddwddddggggggddddwdddoo...',
        '..ossssswsssssssssssssswssssso..',
        '.osssskssssssssssssssssssksssso.',
        '.oskkksssssssssssssssssssskkkso.',
        '..okkkksssssssssssssssssskkkko..',
        '...ooookkkkkkkkkkkkkkkkkkoooo...',
        '.......oooooooooooooooooo.......',
        '................................',
        '................................',
        '................................',
      ],
      [
        '...............oo...............',
        '...............ogooooo..........',
        '...............ogerrrgo.........',
        '...............ogeeeego.........',
        '...............ogggggo..........',
        '...............oo...............',
        '..............oggo..............',
        '.............ohggho.............',
        '...........oorggggroo...........',
        '.........ooreerrrrerroo.........',
        '.......ooreerrrggrrrerroo.......',
        '.....ooreerrrrrggrrrrrerroo.....',
        '...ooreerrrrrrrggrrrrrrrerroo...',
        '..ooggggggggggggggggggggggggoo..',
        '.ooddddddddddddddddddddddddddoo.',
        '..oooddddddddddddddddddddddooo..',
        '....odrrwrrrddggggddrrrwrrdo....',
        '....odrrwrrrdghllhgdrrewrrdo....',
        '....odrrwrrrdgllllgdrrewrrdo....',
        '....odrrwrrrdghllhgdrrewrrdo....',
        '....odrrwrrrdgllllgdrrewrrdo....',
        '....odrrwrrrdgddddgdrrewrrdo....',
        '...oodddwddddggggggddddwdddoo...',
        '..ossssswsssssssssssssswssssso..',
        '.osssskssssssssssssssssssksssso.',
        '.oskkksssssssssssssssssssskkkso.',
        '..okkkksssssssssssssssssskkkko..',
        '...ooookkkkkkkkkkkkkkkkkkoooo...',
        '.......oooooooooooooooooo.......',
        '................................',
        '................................',
        '................................',
      ],
    ],
  },

  // 17. 军需驿台（青铜烽火空投塔，22×22）
  supply_tower: {
    palette: {
      o: OUTLINE,
      c: '#64ebff', // 驿台青光
      h: '#d9fcff',
      b: '#236a7a', // 青铜屋瓦
      d: '#15424d',
      g: GOLD,
      s: '#5c6478', // 石塔身
      k: '#363b4a',
      w: WOOD_DK,
    },
    frames: [
      [
        '..........oo..........',
        '.........occho........',
        '........ochcco........',
        '.........occo.........',
        '........oggggo........',
        '......oobbbbbboo......',
        '....oobbbgbbgbbboo....',
        '..oobddddddddddddboo..',
        '.oooddddddddddddddooo.',
        '....oswsssssssswso....',
        '....oswsoccccoswso....',
        '....oswsocchcoswso....',
        '....oswsooooooswso....',
        '....oswsssssssswso....',
        '...ooskssssssssksoo...',
        '..ossskkkkkkkkkkssso..',
        '..okkkkkkkkkkkkkkkko..',
        '...oooooooooooooooo...',
        '......................',
        '......................',
      ],
      [
        '.........oooo.........',
        '........ochhco........',
        '........occhco........',
        '.........occo.........',
        '........oggggo........',
        '......oobbbbbboo......',
        '....oobbbgbbgbbboo....',
        '..oobddddddddddddboo..',
        '.oooddddddddddddddooo.',
        '....oswsssssssswso....',
        '....oswsocchcoswso....',
        '....oswsoccccoswso....',
        '....oswsooooooswso....',
        '....oswsssssssswso....',
        '...ooskssssssssksoo...',
        '..ossskkkkkkkkkkssso..',
        '..okkkkkkkkkkkkkkkko..',
        '...oooooooooooooooo...',
        '......................',
        '......................',
      ],
    ],
  },

  // 18. 独立防御箭塔（哥特木石箭楼 + 黄金箭垛 + 暖焰火把，22×20）
  arrow_tower: {
    palette: {
      o: OUTLINE,
      g: GOLD,
      y: '#ffe97d',
      f: '#ff9436', // 火把暖焰
      r: '#7d2a24', // 暗红瓦顶
      d: '#471512',
      w: WOOD_DK,
      m: '#8f5a30', // 木梁
      s: '#666e82', // 石砖塔身
      k: '#383e4d',
    },
    frames: [
      [
        '..........oo..........',
        '.........oggo.........',
        '.......oorrrroo.......',
        '.....oorrgrrgrroo.....',
        '...oorddddddddddroo...',
        '..oooddddddddddddooo..',
        '....omwmommmomwmmo....',
        '....omwmooyoomwmmo....',
        '....omwmoyfyomwmmo....',
        '....oswmooooomwsso....',
        '....osssssssssssso....',
        '....osskosskosssso....',
        '....osskosskosssso....',
        '....osssssssssssso....',
        '...ooskssssssssksoo...',
        '..ossskkkkkkkkkkssso..',
        '..okkkkkkkkkkkkkkkko..',
        '...oooooooooooooooo...',
        '......................',
        '......................',
      ],
      [
        '..........oo..........',
        '.........oggo.........',
        '.......oorrrroo.......',
        '.....oorrgrrgrroo.....',
        '...oorddddddddddroo...',
        '..oooddddddddddddooo..',
        '....omwmommmomwmmo....',
        '....omwmoofyomwmmo....',
        '....omwmoyyyomwmmo....',
        '....oswmooooomwsso....',
        '....osssssssssssso....',
        '....osskosskosssso....',
        '....osskosskosssso....',
        '....osssssssssssso....',
        '...ooskssssssssksoo...',
        '..ossskkkkkkkkkkssso..',
        '..okkkkkkkkkkkkkkkko..',
        '...oooooooooooooooo...',
        '......................',
        '......................',
      ],
    ],
  },

  // ================= 三档地图虎符卡包（18×22） =================

  pack_militia: {
    palette: {
      o: OUTLINE,
      a: '#a87442',
      b: '#7a4e26',
      c: '#543215',
      g: '#f0c46c',
      h: '#fff0b3',
      r: '#c95338',
    },
    frames: [
      [
        '..o.o.o.o.o.o.o.o.',
        '.ooooooooooooooooo',
        '.oghhhhhggghhhhhgo',
        '.oaaaaaaaaaaaaaaao',
        '.ogogogogogogogogo',
        '.obbbbbbbbbbbbbbbo',
        '.obaaabbbbbbaaabbo',
        '.obabggggggggbabbo',
        '.obabghrrrrhhbabbo',
        '.obabgrghhhgrbabbo',
        '.obabgrghhhgrbabbo',
        '.obabghrrrrhhbabbo',
        '.obabggggggggbabbo',
        '.obaaabbbbbbaaabbo',
        '.obbbbbbbbbbbbbbbo',
        '.occccccccccccccco',
        '.ogggggggggggggggo',
        '.ooooooooooooooooo',
      ],
    ],
  },

  pack_elite: {
    palette: {
      o: OUTLINE,
      a: '#4b8cd6',
      b: '#275791',
      c: '#18365e',
      g: '#9ce0ff',
      h: '#ffffff',
      r: '#f2c14e',
    },
    frames: [
      [
        '..o.o.o.o.o.o.o.o.',
        '.ooooooooooooooooo',
        '.oghhhhhggghhhhhgo',
        '.oaaaaaaaaaaaaaaao',
        '.ogogogogogogogogo',
        '.obbbbbbbbbbbbbbbo',
        '.obaaabbbbbbaaabbo',
        '.obabggggggggbabbo',
        '.obabghrrrrhhbabbo',
        '.obabgrrhhrrgbabbo',
        '.obabgrrhhrrgbabbo',
        '.obabghrrrrhhbabbo',
        '.obabggggggggbabbo',
        '.obaaabbbbbbaaabbo',
        '.obbbbbbbbbbbbbbbo',
        '.occccccccccccccco',
        '.ogggggggggggggggo',
        '.ooooooooooooooooo',
      ],
    ],
  },

  pack_legend: {
    palette: {
      o: OUTLINE,
      a: '#e04238',
      b: '#9c1c20',
      c: '#5e0e14',
      g: '#ffd84d',
      h: '#fff9c4',
      r: '#75f5e3',
    },
    frames: [
      [
        '..o.o.o.o.o.o.o.o.',
        '.ooooooooooooooooo',
        '.oghhhhhggghhhhhgo',
        '.ogaaaggggggaaaggo',
        '.ohohohohohohohoho',
        '.obbbbbbbbbbbbbbbo',
        '.obggbbbbbbbbggbbo',
        '.obgbghhhhhhbgbbbo',
        '.obgbhrrrrrrhgbbbo',
        '.obgbhrghhgrhgbbbo',
        '.obgbhrghhgrhgbbbo',
        '.obgbhrrrrrrhgbbbo',
        '.obgbghhhhhhbgbbbo',
        '.obggbbbbbbbbggbbo',
        '.obbbbbbbbbbbbbbbo',
        '.occccccccccccccco',
        '.oghhhhhhhhhhhhggo',
        '.ooooooooooooooooo',
      ],
    ],
  },
};

/**
 * 统一像素 UI 图标模板（12×12 / 14×14，全面替代系统 Emoji）
 */
const ICON_SPECS: Record<string, PixelSpriteSpec> = {
  coin: {
    palette: { o: OUTLINE, g: '#f5c23b', h: '#fff3a8', s: '#b37214' },
    frames: [
      [
        '...oooooo...',
        '..oghhhhgo..',
        '.oghhgggsgo.',
        '.oghgoogggo.',
        '.oggogogggo.',
        '.oggogogggo.',
        '.ogggoogggo.',
        '.osgggggsso.',
        '..osssssso..',
        '...oooooo...',
      ],
    ],
  },
  tally: {
    // 军令虎符/雷令
    palette: { o: OUTLINE, g: '#ffd64d', h: '#fff7ba', s: '#b56e12' },
    frames: [
      [
        '.....oooo...',
        '....ohggo...',
        '...ohgggo...',
        '..ohggggoo..',
        '.ohhhhhgggo.',
        '..oooogggo..',
        '.....oggo...',
        '....oggo....',
        '...osgo.....',
        '...ooo......',
      ],
    ],
  },
  skull: {
    // 吸血鬼幸存者击杀骷髅
    palette: { o: OUTLINE, w: '#eef2ff', s: '#9da7c4' },
    frames: [
      [
        '...oooooo...',
        '..owwwwwwo..',
        '.owwwwwwwwo.',
        '.owooowoowo.',
        '.owooowoowo.',
        '.owwwswwwwo.',
        '..oswoswso..',
        '...owwwwo...',
        '...owowwo...',
        '...oooooo...',
      ],
    ],
  },
  clock: {
    palette: { o: OUTLINE, g: GOLD, h: GOLD_HI, w: '#e8eefc', b: '#2a3759' },
    frames: [
      [
        '...oooooo...',
        '..oghhhhgo..',
        '.ogbbbbbbgo.',
        '.ogbbwbbbgo.',
        '.ogbbwbbbgo.',
        '.ogbbwwwbgo.',
        '.ogbbbbbbgo.',
        '..oggggggo..',
        '...oooooo...',
      ],
    ],
  },
  shield_hud: {
    palette: { o: OUTLINE, r: '#e33b49', h: '#ff8a92', d: '#8c1722', g: GOLD },
    frames: [
      [
        '..oooooooo..',
        '.oggggggggo.',
        '.oghhrrrrgo.',
        '.oghrrrrdgo.',
        '.ogrrrrddgo.',
        '.ogrrrrddgo.',
        '..ogrrddgo..',
        '...ogddgo...',
        '....oggo....',
        '.....oo.....',
      ],
    ],
  },
  tower_hud: {
    palette: { o: OUTLINE, c: '#66ecff', h: '#ffffff', g: GOLD, s: '#506480' },
    frames: [
      [
        '....oooo....',
        '...ochcco...',
        '....occo....',
        '..ooggggoo..',
        '.osssssssso.',
        '..oosccsoo..',
        '..oossssoo..',
        '.osssssssso.',
        '.oooooooooo.',
      ],
    ],
  },
  sword: {
    palette: { o: OUTLINE, i: '#eef5ff', k: '#90a4c2', g: GOLD, w: WOOD },
    frames: [
      [
        '........ooo.',
        '.......oiko.',
        '......oiko..',
        '.....oiko...',
        '..oo.oiko...',
        '..ogooio....',
        '...oggko....',
        '..owoggo....',
        '.owoo.......',
        '.oo.........',
      ],
    ],
  },
  trophy: {
    palette: { o: OUTLINE, g: '#f5c23b', h: '#fff3a8', s: '#a36512' },
    frames: [
      [
        '..oooooooo..',
        '.ooghhhhgoo.',
        'ogoggggggogo',
        'ogogggggsogo',
        '.ooggggssoo.',
        '...oggsso...',
        '....ogso....',
        '...oggggo...',
        '..osssssso..',
        '..oooooooo..',
      ],
    ],
  },
  lock: {
    palette: { o: OUTLINE, i: '#b5c0d6', k: '#6b758f', g: '#c99b44' },
    frames: [
      [
        '...oooooo...',
        '..oii..iio..',
        '..oi....io..',
        '.oooooooooo.',
        '.okggggggko.',
        '.okggoogkko.',
        '.okggoogkko.',
        '.okkkkkkkko.',
        '.oooooooooo.',
      ],
    ],
  },
  check: {
    palette: { o: OUTLINE, g: '#54f085', h: '#c8ffd8' },
    frames: [
      [
        '.........oo.',
        '........oho.',
        '.......ohgo.',
        '.oo...ohgo..',
        'ohgo.ohgo...',
        '.ohgohgo....',
        '..ohggo.....',
        '...ogo......',
        '....o.......',
      ],
    ],
  },
  star: {
    palette: { o: OUTLINE, g: '#ffd84d', h: '#fff8bf', s: '#bf7c15' },
    frames: [
      [
        '....oo....',
        '...ohgo...',
        '.oohgggoo.',
        'ohggggggso',
        '.oogggsoo.',
        '..ogggso..',
        '.ogsoogso.',
        '.oo....oo.',
      ],
    ],
  },
  sound_on: {
    palette: { o: OUTLINE, w: '#f0e6cc', g: GOLD },
    frames: [
      [
        '.....oo.o...',
        '....owo..go.',
        '.ooowwo...go',
        'owwwwwo.g.go',
        'owwwwwo.g.go',
        '.ooowwo...go',
        '....owo..go.',
        '.....oo.o...',
      ],
    ],
  },
  sound_off: {
    palette: { o: OUTLINE, w: '#8e96ad', r: '#ff5c66' },
    frames: [
      [
        '.....oo.....',
        '....owo.r..r',
        '.ooowwo..rr.',
        'owwwwwo..rr.',
        'owwwwwo..rr.',
        '.ooowwo.r..r',
        '....owo.....',
        '.....oo.....',
      ],
    ],
  },
  // 8 技能脉像素图标
  branch_base: {
    palette: { o: OUTLINE, s: '#8fa3bf', k: '#4d5d75', g: GOLD, r: '#e04848' },
    frames: [
      [
        '.oo..oo..oo.',
        '.osooosooos.',
        '.osssssssso.',
        '..osgsssso..',
        '..osgrrsso..',
        '..osgrrsso..',
        '.oskkkkkkso.',
        '.oooooooooo.',
      ],
    ],
  },
  branch_click: {
    palette: { o: OUTLINE, g: '#ffe066', h: '#ffffff', p: '#a97dff' },
    frames: [
      [
        '........ooo.',
        '.......ohho.',
        '......ohggo.',
        '....oohggo..',
        '...opggoo...',
        '..opggo.....',
        '.opgo.......',
        '.ooo........',
      ],
    ],
  },
  branch_pack: {
    palette: { o: OUTLINE, g: '#f2b844', h: '#fff2b2', r: '#c93a32', b: '#784822' },
    frames: [
      [
        '.oooooooooo.',
        '.oghhhhhhgo.',
        '.obbbbbbbbo.',
        '.obggrrggbo.',
        '.obgrhhrgbo.',
        '.obggrrggbo.',
        '.oggggggggo.',
        '.oooooooooo.',
      ],
    ],
  },
  branch_fire: {
    palette: { o: OUTLINE, r: '#ff532b', a: '#ff9e2c', h: '#fff280' },
    frames: [
      [
        '.....oo.....',
        '....orro....',
        '...orarro...',
        '..orrahro...',
        '.orrahharo..',
        '.orrahharo..',
        '..orraaro...',
        '...ooooo....',
      ],
    ],
  },
  branch_militia: {
    palette: { o: OUTLINE, i: '#eef5ff', k: '#8898b0', w: WOOD, g: GOLD },
    frames: [
      [
        '........ooo.',
        '.......oiko.',
        '......oiko..',
        '.....ogwo...',
        '....owoo....',
        '...owoo.....',
        '..owoo......',
        '.oooo.......',
      ],
    ],
  },
  branch_shield: {
    palette: { o: OUTLINE, b: '#4c88e0', d: '#254a8a', g: GOLD, h: '#b8d8ff' },
    frames: [
      [
        '.oooooooooo.',
        '.oggggggggo.',
        '.oghhbbbbgo.',
        '.oghbbbbdgo.',
        '..ogbbbddo..',
        '...ogbbdo...',
        '....oggo....',
        '.....oo.....',
      ],
    ],
  },
  branch_ranged: {
    palette: { o: OUTLINE, w: '#b57b42', c: '#66f0d2', i: '#ffffff' },
    frames: [
      [
        '...oooo.....',
        '..owwwoo..o.',
        '.owo..owooi.',
        '.owooooiiio.',
        '.owo..owooi.',
        '..owwwoo..o.',
        '...oooo.....',
      ],
    ],
  },
  branch_hero: {
    palette: { o: OUTLINE, g: '#ffd447', h: '#fff7ba', r: '#e63946', s: '#b07014' },
    frames: [
      [
        '.oo..oo..oo.',
        '.oh..oh..ho.',
        '.ogooogooog.',
        '.oggrhhrggo.',
        '.oggggggggo.',
        '.osssssssso.',
        '.oooooooooo.',
      ],
    ],
  },
  album: {
    palette: { o: OUTLINE, b: '#3560b8', h: '#78a8ff', g: '#ffd447', w: '#f5eedc' },
    frames: [
      [
        '.oooooooooo.',
        'obbbgwwgbbbo',
        'obhhgwwgbbbo',
        'obhhgwwgbbbo',
        'obbbgwwgbbbo',
        'obbbggggbbbo',
        'obbbwwwwbbbo',
        'obbbbbbbbbbo',
        '.oooooooooo.',
      ],
    ],
  },
  question: {
    palette: { o: OUTLINE, m: '#d57bff', h: '#fff0ff', g: '#ffd84d' },
    frames: [
      [
        '..oooooooo..',
        '.omhhhhhhmo.',
        '.ommo..ommo.',
        '..oo..ommo..',
        '.....ommo...',
        '.....ommo...',
        '......oo....',
        '.....oggo...',
        '......oo....',
      ],
    ],
  },
};

const entityCache = new Map<string, CachedFrames>();
const iconCache = new Map<string, HTMLCanvasElement>();

function bakeFrame(
  grid: readonly string[],
  palette: Record<string, string>,
  opts: { flipX?: boolean; flashWhite?: boolean; tintColor?: string } = {}
): HTMLCanvasElement {
  const h = grid.length;
  const w = Math.max(...grid.map((row) => row.length));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  for (let y = 0; y < h; y += 1) {
    const row = grid[y];
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      const drawX = opts.flipX ? w - 1 - x : x;
      ctx.fillStyle = opts.tintColor
        ? opts.tintColor
        : opts.flashWhite
          ? ch === 'o'
            ? '#fff4d6'
            : '#ffffff'
          : color;
      ctx.fillRect(drawX, y, 1, 1);
    }
  }
  return canvas;
}

function getEntityCached(id: string): CachedFrames | null {
  let cached = entityCache.get(id);
  if (cached) return cached;

  const upgraded = getUpgradedUnitSpec(id);
  const spec: PixelSpriteSpec | undefined = upgraded ?? ENTITY_SPECS[id];
  if (!spec) return null;

  const h = spec.frames[0].length;
  const w = Math.max(...spec.frames[0].map((r) => r.length));
  const isArcade = isArcadeHeroOrBossSprite(id);
  const normScale = upgraded
    ? w >= 38
      ? 0.84
      : w >= 32
        ? 0.82
        : 0.78
    : 1;

  const atkSource = spec.attackFrame ?? spec.frames[0];
  cached = {
    normal: spec.frames.map((f) => bakeFrame(f, spec.palette)),
    flipped: spec.frames.map((f) => bakeFrame(f, spec.palette, { flipX: true })),
    flash: spec.frames.map((f) => bakeFrame(f, spec.palette, { flashWhite: true })),
    flashFlipped: spec.frames.map((f) =>
      bakeFrame(f, spec.palette, { flipX: true, flashWhite: true })
    ),
    attack: spec.attackFrame ? bakeFrame(spec.attackFrame, spec.palette) : undefined,
    attackFlipped: spec.attackFrame
      ? bakeFrame(spec.attackFrame, spec.palette, { flipX: true })
      : undefined,
    attackFlash: spec.attackFrame
      ? bakeFrame(spec.attackFrame, spec.palette, { flashWhite: true })
      : undefined,
    attackFlashFlipped: spec.attackFrame
      ? bakeFrame(spec.attackFrame, spec.palette, { flipX: true, flashWhite: true })
      : undefined,
    ghostCyan: isArcade ? bakeFrame(atkSource, spec.palette, { tintColor: '#4ce8ff' }) : undefined,
    ghostCyanFlipped: isArcade
      ? bakeFrame(atkSource, spec.palette, { flipX: true, tintColor: '#4ce8ff' })
      : undefined,
    ghostGold:
      isArcade && upgraded
        ? bakeFrame(atkSource, spec.palette, { tintColor: upgraded.rimColor })
        : undefined,
    ghostGoldFlipped:
      isArcade && upgraded
        ? bakeFrame(atkSource, spec.palette, { flipX: true, tintColor: upgraded.rimColor })
        : undefined,
    w,
    h,
    normScale,
  };
  entityCache.set(id, cached);
  return cached;
}

/**
 * 绘制任意像素单位/敌军/建筑/卡包精灵
 * 坐标 (cx, cy) 默认以精灵底部中心略偏上为锚点，自动关闭抗锯齿保持 16-bit 锐利边缘
 */
export function drawPixelSprite(
  ctx: CanvasRenderingContext2D,
  spriteId: string,
  cx: number,
  cy: number,
  opts: {
    scale?: number;
    frame?: number;
    attack?: boolean;
    flipX?: boolean;
    flash?: boolean;
    anchorY?: number;
    rotation?: number;
    scaleX?: number;
    scaleY?: number;
  } = {}
): boolean {
  const cached = getEntityCached(spriteId);
  if (!cached) return false;

  const idx = Math.abs(Math.floor(opts.frame ?? 0)) % cached.normal.length;
  const useAttack = Boolean(opts.attack && cached.attack);
  const img = useAttack
    ? opts.flash
      ? opts.flipX
        ? cached.attackFlashFlipped!
        : cached.attackFlash!
      : opts.flipX
        ? cached.attackFlipped!
        : cached.attack!
    : opts.flash
      ? opts.flipX
        ? cached.flashFlipped[idx]
        : cached.flash[idx]
      : opts.flipX
        ? cached.flipped[idx]
        : cached.normal[idx];

  const baseScale = (opts.scale ?? 2) * cached.normScale;
  const dw = cached.w * baseScale;
  const dh = cached.h * baseScale;
  const anchorY = opts.anchorY ?? 0.56;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(cx, cy);
  if (opts.rotation) ctx.rotate(opts.rotation);
  if (opts.scaleX !== undefined || opts.scaleY !== undefined) {
    ctx.scale(opts.scaleX ?? 1, opts.scaleY ?? 1);
  }
  // [II] 街机三国神将 & Boss 出招瞬间自动拖出《三国战纪》双色曝气像素残影
  if (useAttack && !opts.flash && cached.ghostCyan && cached.ghostGold) {
    const dir = opts.flipX ? 1 : -1;
    const gCyan = opts.flipX ? cached.ghostCyanFlipped! : cached.ghostCyan;
    const gGold = opts.flipX ? cached.ghostGoldFlipped! : cached.ghostGold;
    ctx.save();
    ctx.globalAlpha = 0.34;
    ctx.drawImage(
      gCyan,
      Math.round(-dw / 2 + dir * 10),
      Math.round(-dh * anchorY),
      Math.round(dw),
      Math.round(dh)
    );
    ctx.globalAlpha = 0.5;
    ctx.drawImage(
      gGold,
      Math.round(-dw / 2 + dir * 5),
      Math.round(-dh * anchorY),
      Math.round(dw),
      Math.round(dh)
    );
    ctx.restore();
  }
  ctx.drawImage(img, Math.round(-dw / 2), Math.round(-dh * anchorY), Math.round(dw), Math.round(dh));
  ctx.restore();
  return true;
}

export function drawPackSprite(
  ctx: CanvasRenderingContext2D,
  tier: PackTier,
  cx: number,
  cy: number,
  scale = 2.4
): void {
  const id = tier === 'legend' ? 'pack_legend' : tier === 'elite' ? 'pack_elite' : 'pack_militia';
  drawPixelSprite(ctx, id, cx, cy, { scale, anchorY: 0.5 });
}

export function drawPixelIcon(
  ctx: CanvasRenderingContext2D,
  iconId: string,
  cx: number,
  cy: number,
  size = 16
): void {
  let canvas = iconCache.get(iconId);
  if (!canvas) {
    const spec = ICON_SPECS[iconId];
    if (!spec) return;
    canvas = bakeFrame(spec.frames[0], spec.palette);
    iconCache.set(iconId, canvas);
  }
  const scale = size / Math.max(1, canvas.width, canvas.height);
  const dw = canvas.width * scale;
  const dh = canvas.height * scale;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    canvas,
    Math.round(cx - dw / 2),
    Math.round(cy - dh / 2),
    Math.round(dw),
    Math.round(dh)
  );
  ctx.restore();
}

export function getBranchIconId(branch: UpgradeBranch): string {
  return `branch_${branch}`;
}
