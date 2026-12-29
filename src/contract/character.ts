/**
 * DM Console - Character Contract
 * 角色数据契约，定义导入、存储和显示所需的完整角色结构
 * 基于 D&D 5E v2024.2.15
 */

/**
 * 完整角色数据
 * 包含从xlsx导入的34项字段和原始卡片文本
 */
export interface Character {
  /** 唯一标识符 */
  id: string;
  
  /** 玩家名 */
  playerName: string;
  
  /** 角色名 */
  characterName: string;
  
  /** 种族 */
  race: string;
  
  /** 亚种（可能为空） */
  subrace: string;
  
  /** 阵营 */
  alignment: string;
  
  /** 信仰（可能为空） */
  deity: string;
  
  /** 六维属性（只存总值，不存调整值） */
  abilities: AbilityScores;
  
  /** 技能熟练列表 */
  skillProficiencies: string[];
  
  /** 专长列表（原文） */
  feats: string[];
  
  /** 特殊能力（原文） */
  specialAbilities: string;
  
  /** 法术书（原文） */
  spellbook: string;
  
  /** 职业 */
  class: string;
  
  /** 子职业 */
  subclass: string;
  
  /** 职业能力（原文） */
  classFeatures: string;
  
  /** 生命上限 */
  maxHp: number;
  
  /** 当前生命 */
  currentHp: number;
  
  /** 护甲等级 */
  armorClass: number;
  
  /** 速度（单位：尺）；卡上空着为 null，由主持人确认，不按种族猜 */
  speed: number | null;

  /** 等级 */
  level: number;
  
  /** 临时生命 */
  temporaryHp: number;
  
  /** 死亡豁免状态 */
  deathSaves: {
    successes: number; // 0-3
    failures: number;  // 0-3
    isStabilized: boolean; // 是否已稳定
  };
  
  /** 背景 */
  background: string;
  
  /** 语言列表 */
  languages: string[];
  
  /** 熟练工具列表 */
  toolProficiencies: string[];
  
  /** 抗性（伤害类型列表，逗号分隔） */
  resistances: string[];
  
  /** 免疫（伤害类型列表） */
  immunities: string[];
  
  /** 易伤（伤害类型列表）- 注意：可能在某些角色卡模板中不存在 */
  vulnerabilities: string[];
  
  /** 人物形象描述 */
  appearance: string;
  
  /** 个性特征 */
  personality: string;
  
  /** 理念 */
  ideals: string;
  
  /** 羁绊 */
  bonds: string;
  
  /** 缺陷 */
  flaws: string;
  
  /** 背景故事 */
  backstory: string;
  
  /**
   * 原始卡片数据
   * 保留未映射成字段的完整原文，供界面点击查看详情时使用
   */
  rawCardData: {
    /** 职业能力完整描述 */
    classFeaturesDetail?: string;
    /** 法术书完整文本 */
    spellbookDetail?: string;
    /** 专长完整描述 */
    featsDetail?: string;
    /** 其他未映射的原始数据 */
    [key: string]: string | undefined;
  };
}

/**
 * 六维属性
 * 只存总值，调整值在需要时根据规则版本计算
 */
export interface AbilityScores {
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
}

/**
 * 战斗行显示所需的角色数据
 */
export interface CombatCharacterView {
  id: string;
  characterName: string;
  playerName: string;
  class: string;
  level: number;
  currentHp: number;
  maxHp: number;
  temporaryHp: number;
  armorClass: number;
  speed: number | null;
  abilities: AbilityScores;
  resistances: string[];
  vulnerabilities: string[];
  immunities: string[];
  /** 当前状态列表（战斗中动态添加） */
  conditions: Condition[];
}

/**
 * 非战斗页（RP）显示所需的角色数据
 */
export interface RoleplayCharacterView {
  playerName: string;
  characterName: string;
  race: string;
  subrace: string;
  alignment: string;
  deity: string;
  class: string;
  subclass: string;
  level: number;
  background: string;
  languages: string[];
  toolProficiencies: string[];
  skillProficiencies: string[];
  feats: string[];
  specialAbilities: string;
  appearance: string;
  personality: string;
  ideals: string;
  bonds: string;
  flaws: string;
  backstory: string;
}

/**
 * 状态条目
 * 包含名称、原文描述和剩余回合数
 */
export interface Condition {
  /** 状态名称 */
  name: string;
  /** 状态描述原文 */
  description: string;
  /** 剩余回合数（0表示即将到期） */
  remainingRounds: number;
  /** 状态来源（可选，用于复盘） */
  source?: string;
}
