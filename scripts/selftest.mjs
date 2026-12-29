/**
 * 解析器自测：用 xlsx 库造一份「结构最小但合法」的卡，
 * 跑一遍解析器，验证坐标读取、合并单元格取值、标签校验、技能熟练筛选这些逻辑。
 *
 * 注意：这份卡是合成的，只能证明代码逻辑通；坐标对不对，要用真实卡验证。
 *
 * 运行：node scripts/selftest.mjs
 */

import * as XLSX from 'xlsx';
import * as fs from 'node:fs';
import { mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseCharacterCard, CardFormatError } from '../src/import/xlsxParser.ts';
import { HomebrewRegistry, parsePack } from '../src/homebrew/loader.ts';

// SheetJS 0.20.x 的 ESM 版本需要显式注入 fs，否则 readFile/writeFile 会报 cannot save file
XLSX.set_fs(fs);

const OUT_DIR = resolve(process.cwd(), 'tmp');
const OUT = resolve(OUT_DIR, 'selftest-card.xlsx');
const OUT_BAD = resolve(OUT_DIR, 'selftest-card-bad.xlsx');

function cell(sheet, addr, value) {
  if (value === undefined || value === null || value === '') return;
  if (typeof value === 'number') sheet[addr] = { t: 'n', v: value };
  else if (typeof value === 'boolean') sheet[addr] = { t: 'b', v: value };
  else sheet[addr] = { t: 's', v: String(value) };
}

const bg = {};
cell(bg, 'B3', '角色名'); cell(bg, 'E3', '龙潜');
cell(bg, 'B5', '故乡'); cell(bg, 'E5', '宛州·南淮');
cell(bg, 'J5', '背景'); cell(bg, 'M5', '智者');
cell(bg, 'B7', '发型'); cell(bg, 'E7', '束髻');
cell(bg, 'J7', '发色'); cell(bg, 'M7', '墨黑');
cell(bg, 'B8', '瞳色'); cell(bg, 'E8', '深褐');
cell(bg, 'J8', '肤色'); cell(bg, 'M8', '苍白');
cell(bg, 'R3', '个性'); cell(bg, 'U3', '好奇心强');
cell(bg, 'R5', '理念'); cell(bg, 'U5', '学来的东西要传下去');
cell(bg, 'R6', '羁绊'); cell(bg, 'U6', '「先生」是师门遗物');
cell(bg, 'R7', '缺陷'); cell(bg, 'U7', '一头扎进研究就顾不上危险');
cell(bg, 'R9', '人物衣装\n外貌描述'); cell(bg, 'U9', '细布直裰，背樟木书箱');
cell(bg, 'R12', '背景特性'); cell(bg, 'U12', '研究员');
cell(bg, 'R18', '背景故事'); cell(bg, 'U18', '龙潜是宛州南淮一户书吏人家的儿子。'.repeat(6));
cell(bg, 'B32', '语\n言');
['C32', 'J32', 'C33', 'J33'].forEach((addr, i) => {
  cell(bg, addr, ['通用语', '羽族语', '蛮族语', '河络语'][i]);
});
cell(bg, 'B37', '熟\n练\n工\n具'); cell(bg, 'C37', '书法工具');

const main = {};
cell(main, 'O1', 'DND 5E 人物卡 <New Edition v4.4.0>');
cell(main, 'B3', '角色名'); cell(main, 'E3', '龙潜');
cell(main, 'B4', '玩家'); cell(main, 'E4', '巡星');
cell(main, 'P3', '职业'); cell(main, 'S3', '书士法师');
cell(main, 'Y2', 'Lv'); cell(main, 'Y3', 4);
cell(main, 'Q6', '兼职');
cell(main, 'B6', '种族'); cell(main, 'E6', '华族');
cell(main, 'B7', '亚种');
cell(main, 'J6', '性别'); cell(main, 'M6', '男');
cell(main, 'J7', '年龄'); cell(main, 'M7', 25);
cell(main, 'B9', '身高'); cell(main, 'E9', 180);
cell(main, 'B10', '体重'); cell(main, 'E10', '60kg');
cell(main, 'I9', '阵营'); cell(main, 'L9', '中立善良');
cell(main, 'I10', '信仰');

// 六维：每项占两行
const abilities = [['力量', 8], ['敏捷', 14], ['体质', 12], ['智力', 18], ['感知', 13], ['魅力', 13]];
abilities.forEach(([label, value], i) => {
  const row = 14 + i * 2;
  cell(main, `C${row}`, label);
  cell(main, `F${row}`, value);
});

// 战斗：当前生命故意写 0，速度故意空着
cell(main, 'N28', 'Now'); cell(main, 'Q28', 'Max');
cell(main, 'J29', 'HP'); cell(main, 'M29', 0); cell(main, 'Q29', 28);
cell(main, 'V29', '临时\nHP');
cell(main, 'B32', 'AC'); cell(main, 'D32', 12);
cell(main, 'P38', '速度');

// 抗性三格：值写在合并区 L35:Z36 的左上角
cell(main, 'J35', '抗性'); cell(main, 'L35', '光耀,火焰');
cell(main, 'AB35', '免疫'); cell(main, 'AD35', '毒素');
cell(main, 'AB38', '优势'); cell(main, 'AD38', '对抗魅惑的豁免');

// 技能区：A 列勾熟练；「敏捷」写进 C 列模拟改版，应被过滤
cell(main, 'B43', '技能');
cell(main, 'A45', false); cell(main, 'C45', '运动');
cell(main, 'A46', true); cell(main, 'C46', '敏捷');
cell(main, 'A51', true); cell(main, 'C51', '调查');
cell(main, 'A52', true); cell(main, 'C52', '奥秘');
cell(main, 'A54', false); cell(main, 'C54', '自然');

// 法术：三栏，Lv 有「2.」和数字两种写法
cell(main, 'B70', '已准备的法术');
cell(main, 'B72', '2.'); cell(main, 'C72', '造风术');
cell(main, 'B73', 0); cell(main, 'C73', '光亮术');
cell(main, 'I72', 1); cell(main, 'J72', '魔法飞弹');
cell(main, 'I73', 1); cell(main, 'J73', '星砂');

// 职业能力区：标题行是职业和子职
cell(main, 'B88', '法师'); cell(main, 'I88', '书士法师');
cell(main, 'O88', '职业能力'); cell(main, 'Y88', '种族特性');
cell(main, 'C90', '护甲熟练'); cell(main, 'H90', '无');
cell(main, 'C91', '奥术回想'); cell(main, 'H91', '奥术回想的描述');
cell(main, 'Z90', '种族特性'); cell(main, 'AE90', '获得额外2专长。');
cell(main, 'Y107', '专长');
cell(main, 'Z109', '警觉'); cell(main, 'AE109', '你对火焰伤害具有抗性。');
cell(main, 'Z110', '心电感应'); cell(main, 'AE110', '你对心灵伤害具有易伤。');
cell(main, 'B117', '特殊能力');
cell(main, 'C119', '研究员'); cell(main, 'H119', '研究员的描述');

function buildWorkbook(mainSheet) {
  const wb = XLSX.utils.book_new();
  const wsBg = { ...bg, '!merges': [], '!ref': 'A1:AU40' };
  const wsMain = {
    ...mainSheet,
    '!merges': [
      { s: { r: 34, c: 11 }, e: { r: 35, c: 25 } }, // L35:Z36 抗性值
      { s: { r: 34, c: 29 }, e: { r: 35, c: 44 } }, // AD35:AS36 免疫值
    ],
    // 没有 !ref，SheetJS 会当成空表写出去
    '!ref': 'A1:BR165',
  };
  XLSX.utils.book_append_sheet(wb, wsBg, '背景');
  XLSX.utils.book_append_sheet(wb, wsMain, '主要');
  return wb;
}

if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
XLSX.writeFile(buildWorkbook(main), OUT);
console.log('合成卡已生成：', OUT);

// 坏卡：把 AC 标签改掉，应整份停下
XLSX.writeFile(buildWorkbook({ ...main, B32: { t: 's', v: '护甲' } }), OUT_BAD);

// 对照表里没有的种族：速度空着不猜
const OUT_UNKNOWN_RACE = resolve(OUT_DIR, 'selftest-card-unknown-race.xlsx');
XLSX.writeFile(buildWorkbook({ ...main, E6: { t: 's', v: '羽族' } }), OUT_UNKNOWN_RACE);

// 原创内容：华族速度、警觉带雷鸣抗性、星砂是原创法术
const homebrew = new HomebrewRegistry([
  parsePack(
    {
      pack: '自测包',
      races: [{ name: '华族', baseRace: '人类', speed: 30 }],
      feats: [{ name: '警觉', description: '你对雷鸣伤害具有抗性。', resistances: ['雷鸣', '火焰'] }],
      spells: [{ name: '星砂', level: 1, concentration: true, description: '一团星砂。' }],
    },
    'selftest'
  ),
]);

const { character, warnings } = parseCharacterCard(OUT, { homebrew });
const unknownRace = parseCharacterCard(OUT_UNKNOWN_RACE, { homebrew });

let badCardStopped = false;
try {
  parseCharacterCard(OUT_BAD);
} catch (error) {
  badCardStopped = error instanceof CardFormatError;
}

const checks = [
  ['角色名', character.characterName === '龙潜'],
  ['玩家名', character.playerName === '巡星'],
  ['职业/子职/等级', character.class === '法师' && character.subclass === '书士法师' && character.level === 4],
  ['六维', character.abilities.strength === 8 && character.abilities.intelligence === 18],
  ['生命/护甲', character.maxHp === 28 && character.currentHp === 0 && character.armorClass === 12],
  ['华族速度空着按人类 30 尺', character.speed === 30],
  ['华族速度不算待确认', !warnings.some((w) => w.field === 'speed' && w.level === 'warn')],
  ['未知种族速度空着为 null', unknownRace.character.speed === null],
  ['未知种族速度有待确认警告', unknownRace.warnings.some((w) => w.field === 'speed' && w.level === 'warn')],
  ['专长提到易伤时提示确认', warnings.some((w) => w.field === 'damageTraits' && w.message.includes('心电感应'))],
  ['进了内容包的专长不按关键词提示', !warnings.some((w) => w.level === 'warn' && w.message.includes('警觉'))],
  ['合并区抗性 + 内容包抗性去重', character.resistances.join(',') === '光耀,火焰,雷鸣'],
  ['内容包抗性有来源说明', warnings.some((w) => w.level === 'info' && w.message.includes('自测包') && w.message.includes('抗性雷鸣'))],
  ['原创法术带出说明', (character.rawCardData.homebrewSpellsDetail ?? '').includes('1 环 星砂（专注）')],
  ['记录用到的内容包', character.rawCardData.homebrewPacks === '自测包'],
  ['合并区免疫', character.immunities.join(',') === '毒素'],
  ['技能只取熟练', character.skillProficiencies.join(',') === '调查,奥秘'],
  ['技能过滤属性标题', !character.skillProficiencies.includes('敏捷')],
  ['语言四个格子', character.languages.length === 4],
  ['熟练工具', character.toolProficiencies.join(',') === '书法工具'],
  ['专长', character.feats.join(',') === '警觉,心电感应'],
  ['职业能力不含熟练项', character.classFeatures === '奥术回想'],
  ['特殊能力', character.specialAbilities === '研究员'],
  ['法术环阶', character.spellbook === '2 环 造风术、戏法 光亮术、1 环 魔法飞弹、1 环 星砂'],
  ['易伤不读「优势」那一格', character.vulnerabilities.length === 0],
  ['当前生命 0 有待确认警告', warnings.some((w) => w.field === 'currentHp' && w.level === 'warn')],
  ['易伤有「表里没有」说明', warnings.some((w) => w.field === 'vulnerabilities')],
  ['标签对不上整份停下', badCardStopped],
];

let failed = 0;
for (const [name, ok] of checks) {
  console.log(ok ? `  ✓ ${name}` : `  ✗ ${name}`);
  if (!ok) failed += 1;
}
console.log(failed === 0 ? '\n自测通过：全部 ' + checks.length + ' 项' : `\n自测失败：${failed} 项`);
process.exit(failed === 0 ? 0 : 1);
