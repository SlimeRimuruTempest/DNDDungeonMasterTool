/**
 * 检查原创内容包：读 homebrew/ 下所有 .json，校验格式和重名，列出收录了什么。
 *
 * 运行：npm run homebrew:check
 *       npm run homebrew:check -- 其他目录
 */

import { resolve } from 'node:path';
import { loadHomebrew, HomebrewFormatError } from '../src/homebrew/loader.ts';

const dir = resolve(process.cwd(), process.argv[2] ?? 'homebrew');

try {
  const registry = loadHomebrew(dir);
  if (registry.packs.length === 0) {
    console.log(`${dir} 下没有内容包（.json，「_」开头的文件会跳过）。`);
    process.exit(0);
  }
  for (const p of registry.packs) {
    const by = [p.author && `作者 ${p.author}`, p.version && `版本 ${p.version}`].filter(Boolean).join('，');
    console.log(`✓ ${p.pack}${by ? `（${by}）` : ''}  ${p.file}`);
    if (p.races.length) console.log(`    种族：${p.races.map((r) => `${r.name}（速度 ${r.speed}）`).join('、')}`);
    if (p.feats.length) console.log(`    专长：${p.feats.map((f) => f.name).join('、')}`);
    if (p.spells.length) console.log(`    法术：${p.spells.map((s) => s.name).join('、')}`);
  }
  const { races, feats, spells } = registry.counts;
  console.log(`\n全部通过：${registry.packs.length} 个内容包，种族 ${races}、专长 ${feats}、法术 ${spells}。`);
} catch (error) {
  if (error instanceof HomebrewFormatError) {
    console.error(`✗ ${error.message}`);
    process.exit(1);
  }
  throw error;
}
