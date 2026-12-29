import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseCharacterCard, CardFormatError } from './xlsxParser';
import { loadHomebrew } from '../homebrew/loader';

/**
 * 固定用例：龙潜那张真实角色卡（DND 5E 人物卡 <New Edition v4.4.0>）。
 *
 * 卡放在 documents/华族龙渊阁-龙潜.xlsx（或用环境变量 CARD_PATH 指定绝对路径）。
 * 这份用例的期望值，是先用 SheetJS 打开同一份文件逐格核对出来的，
 * 不是照着解析器的输出反填的——解析器改了但值读错，这里会挂。
 */
const CARD_PATH =
  process.env.CARD_PATH ?? resolve(process.cwd(), 'documents', '华族龙渊阁-龙潜.xlsx');

const hasCard = existsSync(CARD_PATH);

describe.skipIf(!hasCard)('xlsx 角色卡解析 · 龙潜', () => {
  const homebrew = loadHomebrew(resolve(process.cwd(), 'homebrew'));
  const { character, warnings } = parseCharacterCard(CARD_PATH, { homebrew });

  it('身份字段', () => {
    expect(character.characterName).toBe('龙潜');
    expect(character.playerName).toBe('巡星');
    expect(character.background).toBe('智者');
    expect(character.rawCardData.hometown).toBe('宛州·南淮');
  });

  it('职业取职业能力区标题，不取卡头展示文字', () => {
    expect(character.race).toBe('华族');
    expect(character.subrace).toBe('');
    expect(character.alignment).toBe('中立善良');
    expect(character.class).toBe('法师');
    expect(character.subclass).toBe('书士法师');
    expect(character.level).toBe(4);
  });

  it('六维只读总值（公式计算值）', () => {
    expect(character.abilities).toEqual({
      strength: 8,
      dexterity: 14,
      constitution: 12,
      intelligence: 18,
      wisdom: 13,
      charisma: 13,
    });
  });

  it('战斗数值', () => {
    expect(character.maxHp).toBe(28);
    expect(character.currentHp).toBe(28);
    expect(character.armorClass).toBe(12);
  });

  it('速度空着，华族按原创内容包里的 30 尺', () => {
    expect(character.speed).toBe(30);
    expect(warnings.some((w) => w.field === 'speed' && w.message.includes('龙渊阁'))).toBe(true);
    expect(warnings.some((w) => w.field === 'speed' && w.level === 'warn')).toBe(false);
  });

  it('不加载原创内容时，速度空着不猜', () => {
    const plain = parseCharacterCard(CARD_PATH);
    expect(plain.character.speed).toBeNull();
    expect(plain.warnings.some((w) => w.field === 'speed' && w.level === 'warn')).toBe(true);
  });

  it('抗性免疫空着就是没有，专长里也没提到', () => {
    expect(character.resistances).toEqual([]);
    expect(character.immunities).toEqual([]);
    expect(warnings.some((w) => w.field === 'damageTraits')).toBe(false);
  });

  it('技能只取勾了熟练的', () => {
    expect(character.skillProficiencies).toEqual(['调查', '奥秘', '历史', '宗教', '察觉', '洞悉']);
  });

  it('语言分散在背景页多个格子，全部读到', () => {
    expect(character.languages).toEqual(['通用语', '羽族语', '蛮族语', '河络语']);
    expect(character.toolProficiencies).toEqual([]);
  });

  it('专长、职业能力、特殊能力按名称收齐', () => {
    expect(character.feats).toEqual(['骑乘战斗', '警觉', '宝石龙赋礼', '敏锐心灵', '心电感应']);
    expect(character.classFeatures).toContain('奥术回想');
    expect(character.classFeatures).toContain('觉醒魔典');
    expect(character.classFeatures).not.toContain('护甲熟练');
    expect(character.specialAbilities).toBe('研究员');
  });

  it('法术带环阶', () => {
    expect(character.spellbook).toContain('2 环 造风术');
    expect(character.spellbook).toContain('戏法 魔法伎俩');
    expect(character.spellbook).toContain('2 环 侦测思想');
  });

  it('长文本原样保留', () => {
    expect(character.backstory.length).toBeGreaterThan(100);
    expect(character.appearance).toContain('樟木书箱');
    expect(character.rawCardData.featsDetail).toContain('警觉');
  });

  it('易伤标为表里没有，不把「优势」当易伤', () => {
    expect(character.vulnerabilities).toEqual([]);
    expect(warnings.some((w) => w.field === 'vulnerabilities')).toBe(true);
  });
});

describe('模板对不上时整份停下', () => {
  it('缺少测试文件时给出明确提示', () => {
    if (hasCard) return;
    expect(() => parseCharacterCard(CARD_PATH)).toThrow(CardFormatError);
  });
});
