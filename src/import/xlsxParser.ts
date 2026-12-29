/**
 * xlsx 角色卡解析器
 *
 * 输入：一份《DND 5E 人物卡 <New Edition v4.4.0>》格式的 xlsx 文件
 * 输出：契约里的 Character 对象 + 一份解析警告
 *
 * 设计约束（都是拿龙潜那张卡实测出来的）：
 * 1. 卡片式布局，没有表头行，只能按坐标定位；
 * 2. 值普遍写在合并区里，必须取合并区左上角；
 * 3. 每个字段读之前先校验标签文字，对不上整份停下，不按位置硬猜；
 * 4. 技能区十八项全印在卡上，只取 A 列勾了熟练的；
 * 5. 空值要能区分「表中为空」和「有值」，不静默跳过。
 */

import * as XLSX from 'xlsx';
import * as nodeFs from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { Character, AbilityScores } from '../contract/character.ts';
import {
  TEMPLATE_HEADER,
  SINGLE_FIELDS,
  BACKGROUND_NAME,
  ABILITY_FIELDS,
  SKILL_RANGE,
  SKILL_GROUP_HEADERS,
  LANGUAGE_CELLS,
  TOOL_CELLS,
  CLASS_FEATURE_ROWS,
  CLASS_PROFICIENCY_NAMES,
  RACE_TRAIT_ROWS,
  FEAT_ROWS,
  SPECIAL_ABILITY_ROWS,
  SPELL_ROWS,
  ISSUE_VULNERABILITY,
  DAMAGE_TRAIT_KEYWORDS,
  type FieldSpec,
  type NamedBlock,
  type SingleFieldKey,
} from './fieldMap.ts';
import { HomebrewRegistry } from '../homebrew/loader.ts';
import type { DamageGrants } from '../homebrew/types.ts';

// SheetJS 0.20.x 的 ESM 版本需要显式注入 fs，否则 readFile 在 Node 下不可用
(XLSX as unknown as { set_fs?: (fs: unknown) => void }).set_fs?.(nodeFs);

/** 模板结构对不上时抛出，调用方应整份放弃导入 */
export class CardFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CardFormatError';
  }
}

export interface ParseWarning {
  /** 字段名 */
  field: string;
  /** 位置，如「主要!L35」 */
  cell: string;
  /** info 表示只是空着，warn 表示需要主持人确认 */
  level: 'info' | 'warn';
  message: string;
}

export interface ParseResult {
  character: Character;
  warnings: ParseWarning[];
}

/** 找到包含该地址的合并区左上角；不在合并区里就返回自身 */
function findAnchor(ws: XLSX.WorkSheet, addr: string): XLSX.CellAddress {
  const target = XLSX.utils.decode_cell(addr);
  const merges = ws['!merges'] ?? [];
  for (const m of merges) {
    if (
      target.r >= m.s.r &&
      target.r <= m.e.r &&
      target.c >= m.s.c &&
      target.c <= m.e.c
    ) {
      return { r: m.s.r, c: m.s.c };
    }
  }
  return target;
}

/** 读单元格原始值，合并区取左上角；公式格读 Excel 保存过的计算值 */
function readRaw(ws: XLSX.WorkSheet, addr: string): unknown {
  const anchor = findAnchor(ws, addr);
  const cell = ws[XLSX.utils.encode_cell(anchor)];
  return cell?.v;
}

function asText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value).trim();
}

function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const text = String(value).trim();
  // 允许「178cm」「30尺」这类带单位的写法
  const matched = text.match(/^-?\d+(\.\d+)?/);
  if (!matched) return null;
  const n = Number(matched[0]);
  return Number.isFinite(n) ? n : null;
}

function splitList(text: string): string[] {
  return text
    .split(/[,，、;；/]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function requireSheet(wb: XLSX.WorkBook, name: string): XLSX.WorkSheet {
  const ws = wb.Sheets[name];
  if (!ws) {
    throw new CardFormatError(
      `缺少工作表「${name}」。这不是预期的角色卡模板（应为 DND 5E 人物卡 <New Edition v4.4.0>）。`
    );
  }
  return ws;
}

/** 校验标签格的文字，对不上整份停下 */
function checkLabel(
  wb: XLSX.WorkBook,
  sheet: string,
  labelCell: string,
  label: string,
  field: string
): void {
  const actual = asText(readRaw(requireSheet(wb, sheet), labelCell));
  if (!actual.includes(label)) {
    throw new CardFormatError(
      `字段「${field}」校验失败：${sheet}!${labelCell} 应包含「${label}」，实际读到「${actual || '空'}」。` +
        `模板可能已改版，请确认后再导入。`
    );
  }
}

/** 读一个带标签校验的单值字段 */
function readField(
  wb: XLSX.WorkBook,
  spec: FieldSpec,
  field: string,
  warnings: ParseWarning[]
): string {
  const ws = requireSheet(wb, spec.sheet);
  if (spec.labelCell && spec.label) {
    checkLabel(wb, spec.sheet, spec.labelCell, spec.label, field);
  }
  const value = asText(readRaw(ws, spec.cell));
  if (!value) {
    warnings.push({
      field,
      cell: `${spec.sheet}!${spec.cell}`,
      level: 'info',
      message: '表中为空',
    });
  }
  return value;
}

function checkTemplate(wb: XLSX.WorkBook): void {
  const header = asText(readRaw(requireSheet(wb, TEMPLATE_HEADER.sheet), TEMPLATE_HEADER.cell));
  if (!header.includes(TEMPLATE_HEADER.label)) {
    throw new CardFormatError(
      `卡头不对：${TEMPLATE_HEADER.sheet}!${TEMPLATE_HEADER.cell} 应包含「${TEMPLATE_HEADER.label}」，` +
        `实际读到「${header || '空'}」。只支持 DND 5E 人物卡 <New Edition v4.4.0>。`
    );
  }
}

function readAbilities(wb: XLSX.WorkBook): AbilityScores {
  const ws = requireSheet(wb, '主要');
  const keys = Object.keys(ABILITY_FIELDS) as Array<keyof typeof ABILITY_FIELDS>;
  const scores = {} as AbilityScores;
  for (const key of keys) {
    const spec = ABILITY_FIELDS[key];
    checkLabel(wb, '主要', `C${spec.row}`, spec.label, key);
    const value = asNumber(readRaw(ws, `F${spec.row}`));
    if (value === null) {
      throw new CardFormatError(`属性「${spec.label}」的总值读不到数字：主要!F${spec.row}。`);
    }
    scores[key] = value;
  }
  return scores;
}

function readSkills(wb: XLSX.WorkBook): string[] {
  checkLabel(wb, SKILL_RANGE.sheet, SKILL_RANGE.labelCell, SKILL_RANGE.label, 'skills');
  const ws = requireSheet(wb, SKILL_RANGE.sheet);
  const skills: string[] = [];
  for (let row = SKILL_RANGE.fromRow; row <= SKILL_RANGE.toRow; row += 1) {
    const name = asText(readRaw(ws, `${SKILL_RANGE.nameCol}${row}`));
    if (!name) continue;
    // 过滤属性分组标题，否则会把「敏捷」「智力」当成技能
    if (SKILL_GROUP_HEADERS.includes(name)) continue;
    if (readRaw(ws, `${SKILL_RANGE.proficientCol}${row}`) !== true) continue;
    skills.push(name);
  }
  return skills;
}

/** 读一块「名称 + 描述」的列表区 */
function readNamedBlock(
  wb: XLSX.WorkBook,
  block: NamedBlock,
  field: string
): Array<{ name: string; desc: string }> {
  checkLabel(wb, block.sheet, block.labelCell, block.label, field);
  const ws = requireSheet(wb, block.sheet);
  const items: Array<{ name: string; desc: string }> = [];
  for (let row = block.fromRow; row <= block.toRow; row += 1) {
    const name = asText(readRaw(ws, `${block.nameCol}${row}`));
    if (!name) continue;
    items.push({ name, desc: asText(readRaw(ws, `${block.descCol}${row}`)) });
  }
  return items;
}

function joinDetail(items: Array<{ name: string; desc: string }>): string {
  return items
    .filter((item) => item.desc)
    .map((item) => `${item.name}：${item.desc}`)
    .join('\n\n');
}

function readSpells(wb: XLSX.WorkBook): Array<{ lv: number | null; name: string }> {
  checkLabel(wb, SPELL_ROWS.sheet, SPELL_ROWS.labelCell, SPELL_ROWS.label, 'spellbook');
  const ws = requireSheet(wb, SPELL_ROWS.sheet);
  const spells: Array<{ lv: number | null; name: string }> = [];
  for (const { lvCol, nameCol } of SPELL_ROWS.columns) {
    for (let row = SPELL_ROWS.fromRow; row <= SPELL_ROWS.toRow; row += 1) {
      const name = asText(readRaw(ws, `${nameCol}${row}`));
      if (!name) continue;
      // Lv 格是公式，计算值有「2.」和「2」两种写法
      spells.push({ lv: asNumber(readRaw(ws, `${lvCol}${row}`)), name });
    }
  }
  return spells;
}

function spellLabel(lv: number | null, name: string): string {
  if (lv === null) return name;
  return lv === 0 ? `戏法 ${name}` : `${lv} 环 ${name}`;
}

type DamageLists = Record<keyof DamageGrants, string[]>;

/** 把原创内容声明的伤害减免并进角色，返回实际新增的部分 */
function mergeGrants(target: DamageLists, grants: DamageGrants): string[] {
  const added: string[] = [];
  const labels = { resistances: '抗性', immunities: '免疫', vulnerabilities: '易伤' } as const;
  for (const key of ['resistances', 'immunities', 'vulnerabilities'] as const) {
    for (const type of grants[key]) {
      if (target[key].includes(type)) continue;
      target[key].push(type);
      added.push(`${labels[key]}${type}`);
    }
  }
  return added;
}

function readCellList(
  wb: XLSX.WorkBook,
  spec: { sheet: string; labelCell: string; label: string; cells: string[] },
  field: string
): string[] {
  checkLabel(wb, spec.sheet, spec.labelCell, spec.label, field);
  const ws = requireSheet(wb, spec.sheet);
  return spec.cells.map((cell) => asText(readRaw(ws, cell))).filter(Boolean);
}

export interface ParseOptions {
  /** 原创内容注册表；不传就只按卡上写的导入 */
  homebrew?: HomebrewRegistry;
}

/**
 * 解析一份角色卡。
 *
 * @throws CardFormatError 模板结构对不上（卡头不对、标签校验失败、缺工作表、关键数值读不到数字）
 */
export function parseCharacterCard(filePath: string, options: ParseOptions = {}): ParseResult {
  const homebrew = options.homebrew ?? new HomebrewRegistry();
  const wb = XLSX.readFile(filePath, { cellDates: false });
  const warnings: ParseWarning[] = [];
  checkTemplate(wb);

  const read = (key: SingleFieldKey): string => readField(wb, SINGLE_FIELDS[key], key, warnings);

  const characterName = read('characterName');
  if (!characterName) {
    throw new CardFormatError(
      '角色名为空。这张卡的角色名应在「主要」E3，若该格为空，说明卡本身没填，请补上再导入。'
    );
  }
  const backgroundName = readField(wb, BACKGROUND_NAME, 'backgroundName', []);
  if (backgroundName && backgroundName !== characterName) {
    warnings.push({
      field: 'characterName',
      cell: `${BACKGROUND_NAME.sheet}!${BACKGROUND_NAME.cell}`,
      level: 'warn',
      message: `背景页角色名「${backgroundName}」和主要页「${characterName}」不一致，已按主要页导入。`,
    });
  }

  const levelText = read('level');
  const maxHpText = read('maxHp');
  const currentHpText = read('currentHp');
  const temporaryHpText = read('temporaryHp');
  const armorText = read('armorClass');
  const speedText = read('speed');

  const race = read('race');
  const level = asNumber(levelText);
  const maxHp = asNumber(maxHpText);
  const currentHp = asNumber(currentHpText);
  const temporaryHp = asNumber(temporaryHpText);
  const armorClass = asNumber(armorText);
  let speed = asNumber(speedText);

  if (level === null) throw new CardFormatError(`等级读不到数字：主要!Y3 = 「${levelText}」`);
  if (maxHp === null) throw new CardFormatError(`生命上限读不到数字：主要!Q29 = 「${maxHpText}」`);
  if (currentHp === null) {
    throw new CardFormatError(`当前生命读不到数字：主要!M29 = 「${currentHpText}」`);
  }
  if (armorClass === null) throw new CardFormatError(`护甲读不到数字：主要!D32 = 「${armorText}」`);

  // 速度空着：原创种族按内容包里写的补；其他种族不猜，留空让主持人填
  const homebrewRace = homebrew.race(race);
  if (speed === null && !speedText && homebrewRace) {
    speed = homebrewRace.entry.speed;
    warnings.push({
      field: 'speed',
      cell: '主要!R38',
      level: 'info',
      message: `速度表中为空，按原创内容包「${homebrewRace.pack}」里${race}的基础步行速度 ${speed} 尺。`,
    });
  } else if (speed === null) {
    warnings.push({
      field: 'speed',
      cell: '主要!R38',
      level: 'warn',
      message: speedText
        ? `速度读不到数字（「${speedText}」），请主持人确认。`
        : '速度表中为空，请主持人确认。',
    });
  }

  // 当前生命为 0 不自动补满，只提示主持人确认
  if (currentHp === 0 && maxHp > 0) {
    warnings.push({
      field: 'currentHp',
      cell: '主要!M29',
      level: 'warn',
      message: `当前生命为 0、上限为 ${maxHp}。可能是卡主没填，也可能本来就是濒死，请确认后再进战斗。`,
    });
  }

  // 兼职暂不导入，有值就提示，等级只按主职业算
  const multiclasses = [read('multiclass1'), read('multiclass2')].filter(Boolean);
  if (multiclasses.length > 0) {
    warnings.push({
      field: 'multiclass',
      cell: '主要!S6',
      level: 'warn',
      message: `卡上填了兼职「${multiclasses.join('、')}」，目前只导入主职业和主职业等级。`,
    });
  }

  // 抗性 / 免疫 / 易伤只来自专长或种族特性，格子空着就是没有，不记「表中为空」
  // 模板第三格标签是「优势」，不是「易伤」
  const resistances = splitList(readField(wb, SINGLE_FIELDS.resistances, 'resistances', []));
  const immunities = splitList(readField(wb, SINGLE_FIELDS.immunities, 'immunities', []));
  const vulnerabilityLabelText = asText(
    readRaw(requireSheet(wb, '主要'), SINGLE_FIELDS.vulnerabilities.labelCell)
  );
  checkLabel(
    wb,
    '主要',
    SINGLE_FIELDS.vulnerabilities.labelCell,
    SINGLE_FIELDS.vulnerabilities.label,
    'vulnerabilities'
  );
  warnings.push({
    field: 'vulnerabilities',
    cell: `主要!${SINGLE_FIELDS.vulnerabilities.labelCell}`,
    level: 'info',
    message: `${ISSUE_VULNERABILITY}（实际标签「${vulnerabilityLabelText}」）`,
  });

  const abilities = readAbilities(wb);
  const skills = readSkills(wb);
  const classBlock = readNamedBlock(wb, CLASS_FEATURE_ROWS, 'classFeatures');
  const classFeatures = classBlock.filter((item) => !CLASS_PROFICIENCY_NAMES.includes(item.name));
  const classProficiencies = classBlock.filter((item) => CLASS_PROFICIENCY_NAMES.includes(item.name));
  const raceTraits = readNamedBlock(wb, RACE_TRAIT_ROWS, 'raceTraits');
  const feats = readNamedBlock(wb, FEAT_ROWS, 'feats');
  const specialAbilities = readNamedBlock(wb, SPECIAL_ABILITY_ROWS, 'specialAbilities');
  const spells = readSpells(wb);
  const spellbook = spells.map((s) => spellLabel(s.lv, s.name)).join('、');

  // 原创种族和专长在内容包里声明的伤害减免，并进战斗行
  const damage: DamageLists = { resistances, immunities, vulnerabilities: [] };
  const usedPacks = new Set<string>();
  const grantSources = [
    ...(homebrewRace ? [{ kind: '种族', name: race, sourced: homebrewRace }] : []),
    ...feats.flatMap((f) => {
      const sourced = homebrew.feat(f.name);
      return sourced ? [{ kind: '专长', name: f.name, sourced }] : [];
    }),
  ];
  for (const { kind, name, sourced } of grantSources) {
    usedPacks.add(sourced.pack);
    const added = mergeGrants(damage, sourced.entry);
    if (added.length === 0) continue;
    warnings.push({
      field: 'damageTraits',
      cell: '主要!L35',
      level: 'info',
      message: `按原创内容包「${sourced.pack}」，${kind}「${name}」带来${added.join('、')}。`,
    });
  }

  // 没进内容包的专长、种族特性、特殊能力，描述提到抗性/免疫/易伤而对应格子空着时，提示确认
  const filled: Record<(typeof DAMAGE_TRAIT_KEYWORDS)[number], boolean> = {
    抗性: damage.resistances.length > 0,
    免疫: damage.immunities.length > 0,
    易伤: damage.vulnerabilities.length > 0,
  };
  const unregistered = [
    ...feats.filter((f) => !homebrew.feat(f.name)),
    ...(homebrewRace ? [] : raceTraits),
    ...specialAbilities,
  ];
  for (const item of unregistered) {
    const hits = DAMAGE_TRAIT_KEYWORDS.filter((k) => !filled[k] && item.desc.includes(k));
    if (hits.length === 0) continue;
    warnings.push({
      field: 'damageTraits',
      cell: '主要!L35',
      level: 'warn',
      message: `「${item.name}」的描述提到${hits.join('、')}，但卡上对应格子是空的，请主持人确认是否要补上。`,
    });
  }

  // 卡上专长没写描述时，用内容包里的原文
  const featsWithText = feats.map((f) => ({
    name: f.name,
    desc: f.desc || (homebrew.feat(f.name)?.entry.description ?? ''),
  }));

  // 卡上的法术对上原创法术时，带出完整说明，专注标记以后给引擎用
  const homebrewSpells = spells.flatMap(({ name }) => {
    const sourced = homebrew.spell(name);
    if (!sourced) return [];
    usedPacks.add(sourced.pack);
    const s = sourced.entry;
    const meta = [
      s.school,
      s.castingTime && `施法时间 ${s.castingTime}`,
      s.range && `距离 ${s.range}`,
      s.components && `成分 ${s.components}`,
      s.duration && `持续 ${s.duration}`,
      s.concentration && '专注',
      s.ritual && '仪式',
    ].filter(Boolean);
    return [`${spellLabel(s.level, s.name)}（${meta.join('，')}）：${s.description}`];
  });

  const languages = readCellList(wb, LANGUAGE_CELLS, 'languages');
  const toolProficiencies = readCellList(wb, TOOL_CELLS, 'toolProficiencies');

  const character: Character = {
    id: randomUUID(),
    playerName: read('playerName'),
    characterName,
    race,
    subrace: read('subrace'),
    alignment: read('alignment'),
    deity: read('deity'),
    abilities,
    skillProficiencies: skills,
    feats: feats.map((item) => item.name),
    specialAbilities: specialAbilities.map((item) => item.name).join('、'),
    spellbook,
    class: read('className'),
    subclass: read('subclass'),
    classFeatures: classFeatures.map((item) => item.name).join('、'),
    maxHp,
    currentHp,
    armorClass,
    speed,
    level,
    temporaryHp: temporaryHp ?? 0,
    background: read('background'),
    languages,
    toolProficiencies,
    resistances: damage.resistances,
    immunities: damage.immunities,
    vulnerabilities: damage.vulnerabilities,
    appearance: read('appearance'),
    personality: read('personality'),
    ideals: read('ideals'),
    bonds: read('bonds'),
    flaws: read('flaws'),
    backstory: read('backstory'),
    deathSaves: { successes: 0, failures: 0, isStabilized: false },
    rawCardData: {
      classFeaturesDetail: joinDetail(classFeatures),
      featsDetail: joinDetail(featsWithText),
      spellbookDetail: spellbook,
      homebrewSpellsDetail: homebrewSpells.join('\n\n'),
      homebrewPacks: [...usedPacks].join('、'),
      specialAbilitiesDetail: joinDetail(specialAbilities),
      raceTraitsDetail: joinDetail(raceTraits),
      classProficienciesDetail: joinDetail(classProficiencies),
      // 以下几项接口里没有独立字段，先存在原文区
      classLine: read('classLine'),
      backgroundFeature: read('backgroundFeature'),
      hometown: read('hometown'),
      age: read('age'),
      gender: read('gender'),
      height: read('height'),
      weight: read('weight'),
      hairStyle: read('hairStyle'),
      hairColor: read('hairColor'),
      eyeColor: read('eyeColor'),
      skinColor: read('skinColor'),
    },
  };

  return { character, warnings };
}
