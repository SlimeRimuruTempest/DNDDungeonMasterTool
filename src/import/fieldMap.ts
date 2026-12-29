/**
 * 角色卡字段坐标表
 *
 * 这份表是拿《华族龙渊阁-龙潜.xlsx》实测出来的，不是猜的。
 * 每个字段都记录「值在哪一格」和「标签在哪一格、写的是什么」，
 * 解析时先校验标签文字，对不上就整份停下，不按位置硬猜。
 *
 * 模板卡头：主要!O1「DND 5E 人物卡 <New Edition v4.4.0>」
 */

/** 一张卡里字段的来源描述 */
export interface FieldSpec {
  /** 工作表名 */
  sheet: string;
  /** 值所在单元格（合并区取左上角） */
  cell: string;
  /** 标签所在单元格，可省略（省略表示该格本身就是标签或无需校验） */
  labelCell?: string;
  /** 标签应包含的文字，与 labelCell 成对出现 */
  label?: string;
}

/** 模板卡头：不是这个模板就整份停下 */
export const TEMPLATE_HEADER = { sheet: '主要', cell: 'O1', label: 'DND 5E 人物卡 <New Edition v4.4' };

/** 单值字段 */
export const SINGLE_FIELDS = {
  // —— 主要页：身份 ——
  characterName: { sheet: '主要', cell: 'E3', labelCell: 'B3', label: '角色名' },
  playerName: { sheet: '主要', cell: 'E4', labelCell: 'B4', label: '玩家' },
  race: { sheet: '主要', cell: 'E6', labelCell: 'B6', label: '种族' },
  subrace: { sheet: '主要', cell: 'E7', labelCell: 'B7', label: '亚种' },
  gender: { sheet: '主要', cell: 'M6', labelCell: 'J6', label: '性别' },
  age: { sheet: '主要', cell: 'M7', labelCell: 'J7', label: '年龄' },
  height: { sheet: '主要', cell: 'E9', labelCell: 'B9', label: '身高' },
  weight: { sheet: '主要', cell: 'E10', labelCell: 'B10', label: '体重' },
  alignment: { sheet: '主要', cell: 'L9', labelCell: 'I9', label: '阵营' },
  deity: { sheet: '主要', cell: 'L10', labelCell: 'I10', label: '信仰' },

  // 职业和子职取职业能力区的标题，「职业能力」页的公式也是引用这两格；
  // 卡头 S3 的「职业」是玩家自由填写的展示文字，只存原文
  className: { sheet: '主要', cell: 'B88', labelCell: 'O88', label: '职业能力' },
  subclass: { sheet: '主要', cell: 'I88', labelCell: 'O88', label: '职业能力' },
  classLine: { sheet: '主要', cell: 'S3', labelCell: 'P3', label: '职业' },
  level: { sheet: '主要', cell: 'Y3', labelCell: 'Y2', label: 'Lv' },
  /** 兼职两行：职业名在 S 列，等级在 Y 列，暂不导入，有值就提示 */
  multiclass1: { sheet: '主要', cell: 'S6', labelCell: 'Q6', label: '兼职' },
  multiclass2: { sheet: '主要', cell: 'S7', labelCell: 'Q6', label: '兼职' },

  // —— 主要页：战斗 ——
  currentHp: { sheet: '主要', cell: 'M29', labelCell: 'N28', label: 'Now' },
  maxHp: { sheet: '主要', cell: 'Q29', labelCell: 'Q28', label: 'Max' },
  temporaryHp: { sheet: '主要', cell: 'X29', labelCell: 'V29', label: '临时' },
  armorClass: { sheet: '主要', cell: 'D32', labelCell: 'B32', label: 'AC' },
  speed: { sheet: '主要', cell: 'R38', labelCell: 'P38', label: '速度' },
  resistances: { sheet: '主要', cell: 'L35', labelCell: 'J35', label: '抗性' },
  immunities: { sheet: '主要', cell: 'AD35', labelCell: 'AB35', label: '免疫' },
  /** 模板这一格写的是「优势」，不是「易伤」，见 ISSUE_VULNERABILITY */
  vulnerabilities: { sheet: '主要', cell: 'AD38', labelCell: 'AB38', label: '优势' },

  // —— 背景页 ——
  hometown: { sheet: '背景', cell: 'E5', labelCell: 'B5', label: '故乡' },
  background: { sheet: '背景', cell: 'M5', labelCell: 'J5', label: '背景' },
  hairStyle: { sheet: '背景', cell: 'E7', labelCell: 'B7', label: '发型' },
  hairColor: { sheet: '背景', cell: 'M7', labelCell: 'J7', label: '发色' },
  eyeColor: { sheet: '背景', cell: 'E8', labelCell: 'B8', label: '瞳色' },
  skinColor: { sheet: '背景', cell: 'M8', labelCell: 'J8', label: '肤色' },
  personality: { sheet: '背景', cell: 'U3', labelCell: 'R3', label: '个性' },
  ideals: { sheet: '背景', cell: 'U5', labelCell: 'R5', label: '理念' },
  bonds: { sheet: '背景', cell: 'U6', labelCell: 'R6', label: '羁绊' },
  flaws: { sheet: '背景', cell: 'U7', labelCell: 'R7', label: '缺陷' },
  /** 背景页 B30「人物形象」下面是放图的空区，文字外貌写在 U9 */
  appearance: { sheet: '背景', cell: 'U9', labelCell: 'R9', label: '外貌描述' },
  backgroundFeature: { sheet: '背景', cell: 'U12', labelCell: 'R12', label: '背景特性' },
  backstory: { sheet: '背景', cell: 'U18', labelCell: 'R18', label: '背景故事' },
} as const satisfies Record<string, FieldSpec>;

export type SingleFieldKey = keyof typeof SINGLE_FIELDS;

/** 背景页也有一份角色名，和主要页对不上时提示 */
export const BACKGROUND_NAME = { sheet: '背景', cell: 'E3', labelCell: 'B3', label: '角色名' };

/** 六维属性：标签在 C 列，总值在 F 列，每项占两行 */
export const ABILITY_FIELDS = {
  strength: { row: 14, label: '力量' },
  dexterity: { row: 16, label: '敏捷' },
  constitution: { row: 18, label: '体质' },
  intelligence: { row: 20, label: '智力' },
  wisdom: { row: 22, label: '感知' },
  charisma: { row: 24, label: '魅力' },
} as const;

/**
 * 技能区：名称在 C 列，熟练勾选在 A 列（TRUE/FALSE），行范围 45–66。
 * 十八项技能全都印在卡上，只取勾了熟练的。
 */
export const SKILL_RANGE = {
  sheet: '主要',
  fromRow: 45,
  toRow: 66,
  nameCol: 'C',
  proficientCol: 'A',
  labelCell: 'B43',
  label: '技能',
};

/**
 * 技能区里混着的属性分组标题，必须过滤掉。
 * 这个模板的分组标题写在 B 列（「敏捷系」），C 列不会出现，仍保留过滤以防改版。
 */
export const SKILL_GROUP_HEADERS = ['力量', '敏捷', '体质', '智力', '感知', '魅力'];

/** 语言：背景页两列四行，标签「语言」竖排在 B32 */
export const LANGUAGE_CELLS = {
  sheet: '背景',
  labelCell: 'B32',
  label: '语',
  cells: ['C32', 'J32', 'C33', 'J33', 'C34', 'J34', 'C35', 'J35'],
};

/** 熟练工具：背景页两列四行，标签「熟练工具」竖排在 B37 */
export const TOOL_CELLS = {
  sheet: '背景',
  labelCell: 'B37',
  label: '熟',
  cells: ['C37', 'J37', 'C38', 'J38', 'C39', 'J39', 'C40', 'J40'],
};

/** 一块「名称 + 描述」的列表区 */
export interface NamedBlock {
  sheet: string;
  fromRow: number;
  toRow: number;
  nameCol: string;
  descCol: string;
  labelCell: string;
  label: string;
}

/** 职业能力：名称在 C 列，描述在 H 列，90–116 行 */
export const CLASS_FEATURE_ROWS: NamedBlock = {
  sheet: '主要', fromRow: 90, toRow: 116, nameCol: 'C', descCol: 'H', labelCell: 'O88', label: '职业能力',
};

/** 职业能力区开头这两行是熟练项，不是职业能力，单独存原文 */
export const CLASS_PROFICIENCY_NAMES = ['护甲熟练', '武器熟练'];

/** 种族特性：名称在 Z 列，描述在 AE 列，90–106 行 */
export const RACE_TRAIT_ROWS: NamedBlock = {
  sheet: '主要', fromRow: 90, toRow: 106, nameCol: 'Z', descCol: 'AE', labelCell: 'Y88', label: '种族特性',
};

/** 专长：名称在 Z 列，描述在 AE 列，109–129 行 */
export const FEAT_ROWS: NamedBlock = {
  sheet: '主要', fromRow: 109, toRow: 129, nameCol: 'Z', descCol: 'AE', labelCell: 'Y107', label: '专长',
};

/** 特殊能力：名称在 C 列，描述在 H 列，119–129 行 */
export const SPECIAL_ABILITY_ROWS: NamedBlock = {
  sheet: '主要', fromRow: 119, toRow: 129, nameCol: 'C', descCol: 'H', labelCell: 'B117', label: '特殊能力',
};

/** 已准备的法术：三栏，每栏 Lv 一列、名称一列，72–86 行 */
export const SPELL_ROWS = {
  sheet: '主要',
  fromRow: 72,
  toRow: 86,
  columns: [
    { lvCol: 'B', nameCol: 'C' },
    { lvCol: 'I', nameCol: 'J' },
    { lvCol: 'P', nameCol: 'Q' },
  ],
  labelCell: 'B70',
  label: '已准备的法术',
};

/** 已知问题：模板没有「易伤」标签，抗性区第三格写的是「优势」 */
export const ISSUE_VULNERABILITY =
  '模板「主要」AB38 的标签是「优势」，不是「易伤」；易伤只来自专长或种族特性，没写即无';

/**
 * 抗性、免疫、易伤只来自专长或种族特性。
 * 这些区块的描述里出现关键词、而对应格子空着时，提示主持人确认，不自动填。
 */
export const DAMAGE_TRAIT_KEYWORDS = ['抗性', '免疫', '易伤'] as const;
