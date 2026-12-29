/**
 * DM Console - Combat Records Contract
 * 战斗记录数据契约，定义可复盘的记录结构
 * 基于 D&D 5E v2024.2.15
 */

/**
 * 战斗记录条目
 * 每条记录包含序号、时间戳、类型和具体内容
 */
export interface CombatRecord {
  /** 自增序号，用于复盘时按发生顺序排列 */
  sequence: number;
  
  /** 时间戳 */
  timestamp: Date;
  
  /** 记录类型 */
  type: 'roll' | 'damage' | 'healing' | 'condition' | 'hp_change';
  
  /** 行动者ID（谁触发了这个记录） */
  actorId: string;
  
  /** 目标ID列表（受影响的角色） */
  targetIds: string[];
  
  /** 具体记录内容（根据type不同，对应不同的结构） */
  content: RollRecord | DamageRecord | HealingRecord | ConditionRecord | HpChangeRecord;
  
  /** 是否已由规则结算（false表示需要DM手动确认） */
  isResolved: boolean;
  
  /** DM备注（可选） */
  note?: string;
}

/**
 * 掷骰记录
 */
export interface RollRecord {
  /** 掷骰类型（攻击、豁免、检定等） */
  rollType: 'attack' | 'save' | 'check' | 'damage' | 'other';
  
  /** 每颗骰子的点数 */
  diceResults: number[];
  
  /** 采用的那颗骰子的点数（例如优势/劣势时） */
  selectedResult: number;
  
  /** 调整值（独立于骰子） */
  modifier: number;
  
  /** 最终总值 */
  total: number;
  
  /** 对标的AC或DC（用于判定成功/失败） */
  targetNumber?: number;
  
  /** 判定结果 */
  result?: 'hit' | 'miss' | 'success' | 'failure' | 'critical_hit' | 'critical_miss';
  
  /** 是否为自然20（大成功） */
  isNatural20?: boolean;
  
  /** 是否为自然1（大失败） */
  isNatural1?: boolean;
  
  /** 骰子表达式描述（例如"2d20kh1"表示优势） */
  expression?: string;
}

/**
 * 伤害记录
 * 按段记录，每段包含骰值、固定值、伤害类型和来源
 */
export interface DamageRecord {
  /** 伤害段列表 */
  segments: DamageSegment[];
  
  /** 总伤害（所有段的和，未减免） */
  totalRaw: number;
  
  /** 目标角色的伤害处理明细（每个目标一条） */
  targetDetails: Array<{
    targetId: string;
    /** 该目标受到的伤害段（可能因抗性/易伤不同而与原始segments不同） */
    appliedSegments: Array<{
      damageType: string;
      totalBeforeResistance: number;
      totalAfterResistance: number;
      hasResistance: boolean;
      hasVulnerability: boolean;
    }>;
    /** 总伤害（减免后） */
    totalAfterResistance: number;
    /** 临时生命吸收的伤害 */
    absorbedByTemp: number;
    /** 真实生命扣除的伤害 */
    actualHpLoss: number;
    /** 变化前的生命值 */
    hpBefore: number;
    /** 变化后的生命值 */
    hpAfter: number;
    /** 变化前的临时生命 */
    tempHpBefore: number;
    /** 变化后的临时生命 */
    tempHpAfter: number;
    /** 是否因0血溢出伤害导致直接死亡 */
    instantDeath?: boolean;
    /** 是否触发死亡豁免（0血时受伤） */
    triggeredDeathSave?: {
      failuresAdded: number; // 1或2（重击）
      isNowDying: boolean;
    };
  }>;
}

/**
 * 单段伤害
 */
export interface DamageSegment {
  /** 骰子结果（例如[3, 5]表示掷了2个骰子） */
  diceResults: number[];
  
  /** 固定加值 */
  fixedBonus: number;
  
  /** 伤害类型（例如"火焰"、"穿刺"） */
  damageType: string;
  
  /** 该段伤害总值（减免前） */
  totalBeforeResistance: number;
  
  /** 来源描述（例如"长剑攻击"、"火球术"） */
  source: string;
  
  /** 是否为重击伤害 */
  isCritical?: boolean;
  
  /** 生效条件（可选，例如"目标豁免失败时"） */
  condition?: string;
}

/**
 * 治疗记录
 */
export interface HealingRecord {
  /** 治疗量 */
  amount: number;
  
  /** 是否为临时生命 */
  isTemporaryHp: boolean;
  
  /** 目标角色的治疗明细 */
  targetDetails: Array<{
    targetId: string;
    /** 实际恢复的生命值 */
    actualHpGain: number;
    /** 变化前的生命值 */
    hpBefore: number;
    /** 变化后的生命值 */
    hpAfter: number;
    /** 如果是临时生命，记录变化前后的临时生命 */
    tempHpBefore?: number;
    tempHpAfter?: number;
  }>;
  
  /** 治疗来源 */
  source: string;
}

/**
 * 状态变化记录
 */
export interface ConditionRecord {
  /** 变化类型 */
  changeType: 'add' | 'remove' | 'update';
  
  /** 状态名称 */
  conditionName: string;
  
  /** 状态描述原文 */
  description: string;
  
  /** 剩余回合数（仅add/update时有效） */
  remainingRounds?: number;
  
  /** 来源描述 */
  source: string;
}

/**
 * 生命值变化记录
 * 用于DM手动修改生命值时（不通过伤害或治疗）
 */
export interface HpChangeRecord {
  /** 目标角色生命值变化明细 */
  targetDetails: Array<{
    targetId: string;
    /** 变化前的当前生命值 */
    hpBefore: number;
    /** 变化后的当前生命值 */
    hpAfter: number;
    /** 变化量（正数为增加，负数为减少） */
    delta: number;
    /** 变化前的临时生命 */
    tempHpBefore: number;
    /** 变化后的临时生命 */
    tempHpAfter: number;
  }>;
  
  /** 变化原因（DM填写） */
  reason: string;
}
