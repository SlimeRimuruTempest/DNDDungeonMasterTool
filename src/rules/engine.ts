/**
 * DM Console - Rules Engine Implementation
 * 规则引擎实现（基于 D&D 5E 2014版规则）
 * 数据来源: documents/5E.v2024.2.15.chm
 */

import type { Character } from '../contract/character';
import type { 
  CombatRecord, 
  DamageRecord, 
  DamageSegment,
  RollRecord,
  HealingRecord,
  ConditionRecord 
} from '../contract/records';

/**
 * 规则引擎接口
 */
export interface RulesEngine {
  /**
   * 计算属性调整值
   * 公式: (属性值 - 10) / 2 向下取整
   */
  calculateAbilityModifier(abilityScore: number): number;
  
  /**
   * 判定攻击是否命中
   * 自然20自动命中(重击), 自然1自动未命中
   */
  resolveAttackRoll(attackRoll: RollRecord, targetAC: number): RollRecord;
  
  /**
   * 标记重击伤害
   * 注意: 2014规则重击需要重新掷骰,不是复制原骰值
   * 此函数只标记需要重掷,实际骰值由掷骰模块提供
   */
  markCriticalDamage(normalSegments: DamageSegment[]): DamageSegment[];
  
  /**
   * 应用抗性、易伤和免疫
   * 免疫: 伤害变为0
   * 抗性: 伤害减半(向下取整)
   * 易伤: 伤害翻倍
   * 同时存在时: 免疫优先, 然后先减半再加倍(抵消), 同一种只生效一次
   */
  applyResistances(
    damageAmount: number,
    damageType: string,
    resistances: string[],
    immunities: string[],
    vulnerabilities: string[]
  ): {
    finalDamage: number;
    hasResistance: boolean;
    hasImmunity: boolean;
    hasVulnerability: boolean;
  };
  
  /**
   * 应用伤害到角色
   */
  applyDamage(
    character: Character,
    damage: DamageRecord,
    actorId: string,
    sequence: number
  ): {
    updatedCharacter: Character;
    record: CombatRecord;
  };
  
  /**
   * 应用治疗到角色
   */
  applyHealing(
    character: Character,
    healing: HealingRecord,
    actorId: string,
    sequence: number
  ): {
    updatedCharacter: Character;
    record: CombatRecord;
  };
  
  /**
   * 处理死亡豁免
   * 自然1记2次失败, 自然20恢复1点生命
   * 10及以上成功, 3次成功稳定, 3次失败死亡
   */
  resolveDeathSave(
    character: Character,
    rollResult: number,
    isNatural1: boolean,
    isNatural20: boolean
  ): {
    updatedCharacter: Character;
    outcome: 'success' | 'failure' | 'stabilized' | 'revived' | 'dead';
    failuresAdded: number;
    successesAdded: number;
  };
  
  /**
   * 处理专注豁免
   * DC = max(10, 伤害的一半)
   */
  resolveConcentrationSave(
    damageAmount: number,
    saveRoll: RollRecord
  ): {
    dc: number;
    success: boolean;
  };
}

/**
 * 5E 2014版规则引擎实现
 */
export class FiveE2014RulesEngine implements RulesEngine {
  calculateAbilityModifier(abilityScore: number): number {
    return Math.floor((abilityScore - 10) / 2);
  }
  
  resolveAttackRoll(attackRoll: RollRecord, targetAC: number): RollRecord {
    const natural = attackRoll.selectedResult;
    
    // 自然20自动命中且重击
    if (natural === 20) {
      return {
        ...attackRoll,
        targetNumber: targetAC,
        result: 'critical_hit',
        isNatural20: true
      };
    }
    
    // 自然1自动未命中
    if (natural === 1) {
      return {
        ...attackRoll,
        targetNumber: targetAC,
        result: 'critical_miss',
        isNatural1: true
      };
    }
    
    // 常规判定: 总值 >= AC 命中
    const isHit = attackRoll.total >= targetAC;
    return {
      ...attackRoll,
      targetNumber: targetAC,
      result: isHit ? 'hit' : 'miss'
    };
  }
  
  markCriticalDamage(normalSegments: DamageSegment[]): DamageSegment[] {
    // 只标记需要重击,不复制骰值
    // 实际重掷由掷骰模块完成: 重掷所有伤害骰,固定加值只加一次
    return normalSegments.map(segment => ({
      ...segment,
      isCritical: true,
      source: segment.source + ' (需重掷伤害骰)'
    }));
  }
  
  applyResistances(
    damageAmount: number,
    damageType: string,
    resistances: string[],
    immunities: string[],
    vulnerabilities: string[]
  ): {
    finalDamage: number;
    hasResistance: boolean;
    hasImmunity: boolean;
    hasVulnerability: boolean;
  } {
    const normalizedType = damageType.toLowerCase().trim();
    
    const hasImmunity = immunities.some(i => 
      i.toLowerCase().trim() === normalizedType
    );
    
    // 免疫优先,直接变为0
    if (hasImmunity) {
      return { 
        finalDamage: 0, 
        hasResistance: false, 
        hasImmunity: true, 
        hasVulnerability: false 
      };
    }
    
    const hasResistance = resistances.some(r => 
      r.toLowerCase().trim() === normalizedType
    );
    const hasVulnerability = vulnerabilities.some(v => 
      v.toLowerCase().trim() === normalizedType
    );
    
    let finalDamage = damageAmount;
    
    // 抗性和易伤同时存在时抵消
    if (hasResistance && hasVulnerability) {
      // 不修改伤害
    } else if (hasResistance) {
      // 抗性: 减半向下取整
      finalDamage = Math.floor(damageAmount / 2);
    } else if (hasVulnerability) {
      // 易伤: 翻倍
      finalDamage = damageAmount * 2;
    }
    
    return { finalDamage, hasResistance, hasImmunity, hasVulnerability };
  }
  
  applyDamage(
    character: Character,
    damage: DamageRecord,
    actorId: string,
    sequence: number
  ): {
    updatedCharacter: Character;
    record: CombatRecord;
  } {
    const targetId = character.id;
    
    // 计算每段伤害的减免
    const appliedSegments = damage.segments.map(segment => {
      const { finalDamage, hasResistance, hasImmunity, hasVulnerability } = 
        this.applyResistances(
          segment.totalBeforeResistance,
          segment.damageType,
          character.resistances,
          character.immunities,
          character.vulnerabilities
        );
      
      return {
        damageType: segment.damageType,
        totalBeforeResistance: segment.totalBeforeResistance,
        totalAfterResistance: finalDamage,
        hasResistance,
        hasVulnerability
      };
    });
    
    // 总伤害(减免后)
    const totalAfterResistance = appliedSegments.reduce(
      (sum, seg) => sum + seg.totalAfterResistance,
      0
    );
    
    // 临时生命先吸收伤害
    const tempHpBefore = character.temporaryHp;
    const absorbedByTemp = Math.min(tempHpBefore, totalAfterResistance);
    const remainingDamage = totalAfterResistance - absorbedByTemp;
    const tempHpAfter = tempHpBefore - absorbedByTemp;
    
    // 真实生命扣除
    const hpBefore = character.currentHp;
    const actualHpLoss = Math.min(hpBefore, remainingDamage);
    const hpAfter = hpBefore - actualHpLoss;
    
    // 检查0血状态
    const overkillDamage = remainingDamage - actualHpLoss;
    const isCriticalHit = damage.segments.some(s => s.isCritical);
    
    let instantDeath = false;
    let deathSaves = { ...character.deathSaves };
    let triggeredDeathSave: { failuresAdded: number; isNowDying: boolean } | undefined;
    
    // 首次降至0血
    if (hpAfter === 0 && hpBefore > 0) {
      // 溢出伤害>=生命上限: 直接死亡
      if (overkillDamage >= character.maxHp) {
        instantDeath = true;
      }
    }
    
    // 0血时再受伤: 记录死亡豁免失败
    if (hpBefore === 0 && remainingDamage > 0) {
      const failuresAdded = isCriticalHit ? 2 : 1;
      deathSaves.failures = Math.min(3, deathSaves.failures + failuresAdded);
      triggeredDeathSave = {
        failuresAdded,
        isNowDying: deathSaves.failures >= 3
      };
    }
    
    // 更新角色
    const updatedCharacter: Character = {
      ...character,
      currentHp: hpAfter,
      temporaryHp: tempHpAfter,
      deathSaves
    };
    
    // 构造完整记录
    const fullDamageRecord: DamageRecord = {
      segments: damage.segments,
      totalRaw: damage.totalRaw,
      targetDetails: [{
        targetId,
        appliedSegments,
        totalAfterResistance,
        absorbedByTemp,
        actualHpLoss,
        hpBefore,
        hpAfter,
        tempHpBefore,
        tempHpAfter,
        instantDeath,
        triggeredDeathSave
      }]
    };
    
    const record: CombatRecord = {
      sequence,
      timestamp: new Date(),
      type: 'damage',
      actorId,
      targetIds: [targetId],
      content: fullDamageRecord,
      isResolved: true
    };
    
    return { updatedCharacter, record };
  }
  
  applyHealing(
    character: Character,
    healing: HealingRecord,
    actorId: string,
    sequence: number
  ): {
    updatedCharacter: Character;
    record: CombatRecord;
  } {
    const targetId = character.id;
    const hpBefore = character.currentHp;
    const tempHpBefore = character.temporaryHp;
    
    let updatedCharacter = { ...character };
    let actualHpGain = 0;
    let tempHpAfter = tempHpBefore;
    
    if (healing.isTemporaryHp) {
      // 临时生命不叠加,只保留较大值
      tempHpAfter = Math.max(tempHpBefore, healing.amount);
      updatedCharacter.temporaryHp = tempHpAfter;
    } else {
      // 普通治疗,不超过上限
      actualHpGain = Math.min(healing.amount, character.maxHp - hpBefore);
      updatedCharacter.currentHp = hpBefore + actualHpGain;
      
      // 治疗至少1点清醒并清空死亡豁免
      if (actualHpGain > 0 && hpBefore === 0) {
        updatedCharacter.deathSaves = {
          successes: 0,
          failures: 0,
          isStabilized: false
        };
      }
    }
    
    const hpAfter = updatedCharacter.currentHp;
    
    const fullHealingRecord: HealingRecord = {
      amount: healing.amount,
      isTemporaryHp: healing.isTemporaryHp,
      source: healing.source,
      targetDetails: [{
        targetId,
        actualHpGain,
        hpBefore,
        hpAfter,
        tempHpBefore,
        tempHpAfter
      }]
    };
    
    const record: CombatRecord = {
      sequence,
      timestamp: new Date(),
      type: 'healing',
      actorId,
      targetIds: [targetId],
      content: fullHealingRecord,
      isResolved: true
    };
    
    return { updatedCharacter, record };
  }
  
  resolveDeathSave(
    character: Character,
    rollResult: number,
    isNatural1: boolean,
    isNatural20: boolean
  ): {
    updatedCharacter: Character;
    outcome: 'success' | 'failure' | 'stabilized' | 'revived' | 'dead';
    failuresAdded: number;
    successesAdded: number;
  } {
    let deathSaves = { ...character.deathSaves };
    let failuresAdded = 0;
    let successesAdded = 0;
    let outcome: 'success' | 'failure' | 'stabilized' | 'revived' | 'dead' = 'success';
    
    // 自然20: 恢复1点生命
    if (isNatural20) {
      const updatedCharacter: Character = {
        ...character,
        currentHp: 1,
        deathSaves: {
          successes: 0,
          failures: 0,
          isStabilized: false
        }
      };
      return { 
        updatedCharacter, 
        outcome: 'revived', 
        failuresAdded: 0, 
        successesAdded: 0 
      };
    }
    
    // 自然1: 记2次失败
    if (isNatural1) {
      failuresAdded = 2;
      deathSaves.failures = Math.min(3, deathSaves.failures + 2);
    } else if (rollResult >= 10) {
      // 成功
      successesAdded = 1;
      deathSaves.successes += 1;
      outcome = 'success';
    } else {
      // 失败
      failuresAdded = 1;
      deathSaves.failures += 1;
      outcome = 'failure';
    }
    
    // 判定结果
    if (deathSaves.failures >= 3) {
      outcome = 'dead';
    } else if (deathSaves.successes >= 3) {
      deathSaves.isStabilized = true;
      outcome = 'stabilized';
    }
    
    const updatedCharacter: Character = {
      ...character,
      deathSaves
    };
    
    return { updatedCharacter, outcome, failuresAdded, successesAdded };
  }
  
  resolveConcentrationSave(
    damageAmount: number,
    saveRoll: RollRecord
  ): {
    dc: number;
    success: boolean;
  } {
    // DC = max(10, 伤害的一半)
    const dc = Math.max(10, Math.floor(damageAmount / 2));
    const success = saveRoll.total >= dc;
    
    return { dc, success };
  }
}

/**
 * 默认规则引擎实例
 */
export const rulesEngine = new FiveE2014RulesEngine();
