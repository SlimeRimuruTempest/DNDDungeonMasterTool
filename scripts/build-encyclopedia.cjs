const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CHM_ROOT = path.join(ROOT, 'prototype', 'library', '5e-buwu');
const OUT_DIR = path.join(ROOT, 'prototype', 'data');
const RAW_TOOLS_DIR = path.join(ROOT, 'tmp', 'build-cache', '5etools');
const RAW_TOOLS_CN_DIR = path.join(ROOT, 'tmp', 'build-cache', '5etools-cn');
const TOOLS_BASE = 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/master/data/';
const TOOLS_CN_BASE = 'https://cdn.jsdelivr.net/gh/DraculaCradle/plutonium-cn@main/data/';

const TOOLS_FILES = [
  { file: 'conditionsdiseases.json', kind: 'conditions' },
  { file: 'spells/spells-phb.json', kind: 'spells' },
  { file: 'spells/spells-xphb.json', kind: 'spells' },
  { file: 'items.json', kind: 'items' },
  { file: 'races.json', kind: 'races' },
  { file: 'backgrounds.json', kind: 'backgrounds' },
  { file: 'feats.json', kind: 'feats' },
  { file: 'actions.json', kind: 'actions' },
  { file: 'bestiary/bestiary-mm.json', kind: 'bestiary' },
  { file: 'bestiary/bestiary-xmm.json', kind: 'bestiary' },
  { file: 'bestiary/bestiary-xphb.json', kind: 'bestiary' }
];

function decodeEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)));
}

function htmlToText(html) {
  let txt = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  txt = txt
    .replace(/<(br|\/p|\/div|\/h[1-6]|\/tr|\/li|\/table)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  txt = decodeEntities(txt);
  return txt
    .replace(/[ \t\r\f]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function buildBuwu() {
  const hhcPath = path.join(CHM_ROOT, '5E 不全书 v2024.2.15.hhc');
  const raw = new TextDecoder('gb18030').decode(fs.readFileSync(hhcPath));
  const re = /<OBJECT type="text\/sitemap">([\s\S]*?)<\/OBJECT>/gi;
  const seen = new Map();
  let m;
  while ((m = re.exec(raw))) {
    const block = m[1];
    const nameM = block.match(/name="Name"\s+value="([^"]*)"/i);
    const localM = block.match(/name="Local"\s+value="([^"]*)"/i);
    if (!nameM || !localM) continue;
    const local = localM[1].trim().replace(/\\/g, '/');
    let name = decodeEntities(nameM[1]).trim();
    if (!local || !name || /^—+$/.test(name)) continue;
    if (!seen.has(local)) seen.set(local, name);
  }

  const entries = [];
  let missing = 0;
  for (const [local, name] of seen) {
    const full = path.join(CHM_ROOT, local);
    if (!fs.existsSync(full)) { missing++; continue; }
    let html;
    try {
      html = new TextDecoder('gb18030').decode(fs.readFileSync(full));
    } catch (e) {
      continue;
    }
    const text = htmlToText(html);
    if (!text) continue;
    const parts = local.split('/');
    const top = parts.length > 1 ? parts[0] : '开始阅读';
    const sub = parts.length > 2 ? parts[1] : '';
    const category = sub ? (top + ' · ' + sub) : top;
    const titleFromDoc = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
    const title = name || decodeEntities(titleFromDoc || local).trim();
    const edition = /2024|5R|5r/i.test(local + ' ' + title) ? 'dnd5e-2024' : 'dnd5e-2014';
    entries.push({
      id: 'bw-' + entries.length,
      sourceKey: 'buwu',
      sourceLabel: '5E不全书',
      category,
      categoryGroup: top,
      title,
      path: local,
      edition,
      excerpt: text.slice(0, 240),
      textLength: text.length
    });
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const out = 'window.ENCYCLOPEDIA_BUWU = ' + JSON.stringify(entries) + ';\n';
  fs.writeFileSync(path.join(OUT_DIR, 'buwu-index.js'), out, 'utf8');
  console.log('buwu entries', entries.length, 'missing', missing, 'js bytes', Buffer.byteLength(out));
  return entries;
}

function buildBuwuTree() {
  const hhcPath = path.join(CHM_ROOT, '5E 不全书 v2024.2.15.hhc');
  const raw = new TextDecoder('gb18030').decode(fs.readFileSync(hhcPath));
  const root = { id: 'bw-root', title: '5E不全书', type: 'folder', children: [] };
  const stack = [root];
  let lastNode = root;
  let seq = 0;
  let missingPages = 0;
  const re = /<UL>|<\/UL>|<OBJECT type="text\/sitemap">([\s\S]*?)<\/OBJECT>/gi;
  let m;
  while ((m = re.exec(raw))) {
    const token = m[0];
    if (/^<UL>/i.test(token)) {
      stack.push(lastNode);
      continue;
    }
    if (/^<\/UL>/i.test(token)) {
      if (stack.length > 1) stack.pop();
      lastNode = stack[stack.length - 1];
      continue;
    }
    const block = m[1];
    if (!block) continue;
    const nameM = block.match(/name="Name"\s+value="([^"]*)"/i);
    const localM = block.match(/name="Local"\s+value="([^"]*)"/i);
    if (!nameM || !localM) continue;
    const name = decodeEntities(nameM[1]).trim();
    const local = localM[1].trim().replace(/\\/g, '/');
    if (!name || /^—+$/.test(name) || local === '分隔符.htm' || local === '分隔符.html') continue;
    const parent = stack[stack.length - 1];
    if (!local) {
      const folder = { id: 'bw-f-' + (seq++), title: name, type: 'folder', children: [] };
      parent.children.push(folder);
      lastNode = folder;
    } else {
      if (!fs.existsSync(path.join(CHM_ROOT, local))) {
        missingPages++;
        const missingFolder = { id: 'bw-f-' + (seq++), title: name, type: 'folder', children: [] };
        parent.children.push(missingFolder);
        lastNode = missingFolder;
        continue;
      }
      const page = { id: 'bw-p-' + (seq++), title: name, type: 'page', path: local, children: [] };
      parent.children.push(page);
      lastNode = page;
    }
  }
  const prune = (node) => {
    if (node.type !== 'folder') return true;
    node.children = (node.children || []).filter(prune);
    return node.children.length > 0;
  };
  root.children = root.children.filter(prune);
  const out = 'window.ENCYCLOPEDIA_BUWU_TREE = ' + JSON.stringify(root) + ';\n';
  fs.writeFileSync(path.join(OUT_DIR, 'buwu-tree.js'), out, 'utf8');
  let folders = 0;
  let pages = 0;
  const walk = (n) => {
    if (n.type === 'folder') folders++;
    else pages++;
    (n.children || []).forEach(walk);
  };
  walk(root);
  console.log('buwu tree folders', folders, 'pages', pages, 'missingPagesSkipped', missingPages, 'js bytes', Buffer.byteLength(out));
  return root;
}

function clean5eTags(str) {
  return String(str || '')
    .replace(/\{@\w+\s+([^}|]+)(?:\|[^}]*)?\}/g, '$1')
    .replace(/\{@\w+\}/g, '')
    .replace(/\s+([，。；：])/g, '$1');
}

function entryText(entries) {
  if (entries == null) return '';
  if (Array.isArray(entries)) return entries.map(entryText).filter(Boolean).join('\n');
  if (typeof entries === 'string') return clean5eTags(decodeEntities(entries));
  if (typeof entries !== 'object') return '';
  if (entries.entries) {
    const name = entries.name ? entries.name + '\n' : '';
    return (name + entryText(entries.entries)).trim();
  }
  if (entries.items) {
    const name = entries.name ? entries.name + '\n' : '';
    return (name + entryText(entries.items)).trim();
  }
  if (entries.entry != null) {
    const name = entries.name ? entries.name + '\n' : '';
    return (name + entryText(entries.entry)).trim();
  }
  if (entries.type === 'table') {
    const head = [entries.caption, Array.isArray(entries.colLabels) ? entries.colLabels.join(' | ') : ''].filter(Boolean).join('\n');
    const rows = Array.isArray(entries.rows) ? entries.rows.map((r) => Array.isArray(r) ? r.map(entryText).join(' | ') : entryText(r)).join('\n') : '';
    return (head + '\n' + rows).trim();
  }
  if (entries.type === 'list' && Array.isArray(entries.items)) {
    return entries.items.map((it) => '• ' + entryText(it).replace(/\n/g, ' ')).join('\n');
  }
  return '';
}

function editionFromSource(source) {
  const s = String(source || '').toUpperCase();
  if (/^X(PHB|MM|DMG)/.test(s)) return 'dnd5e-2024';
  if (['PHB', 'MM', 'DMG'].includes(s)) return 'dnd5e-2014';
  return 'both';
}

function joinMeta(parts) {
  return parts.filter((p) => p != null && p !== '').join(' · ');
}

function renderSpell(s) {
  const level = s.level === 0 ? '戏法' : (s.level + ' 环');
  const meta = joinMeta([
    level,
    s.school,
    s.source,
    s.time ? s.time.map((t) => t.number + ' ' + t.unit).join(', ') : '',
    s.range ? joinMeta([s.range.distance ? (s.range.distance.amount + ' ' + (s.range.distance.type || '')) : '', s.range.type || '']) : '',
    s.duration ? s.duration.map((d) => (d.type === 'timed' ? d.duration.amount + ' ' + d.duration.type : d.type)).join(', ') : ''
  ]);
  const comps = s.components ? ['V', 'S', 'M'].filter((k) => s.components[k]).join('') : '';
  const body = [
    '『' + meta + '』',
    comps ? '成分：' + comps + (s.components.m ? '（' + entryText(s.components.m) + '）' : '') : '',
    entryText(s.entries),
    s.entriesHigherLevel ? '高环施法：\n' + entryText(s.entriesHigherLevel) : ''
  ].filter(Boolean).join('\n');
  return { title: s.name, meta, body };
}

function renderMonster(m) {
  const ac = Array.isArray(m.ac) ? m.ac.map((a) => (typeof a === 'number' ? a : a.ac)).filter((a) => a != null).join(', ') : (m.ac || '');
  const hp = m.hp ? (m.hp.average + (m.hp.formula ? '（' + m.hp.formula + '）' : '')) : '';
  const speed = m.speed ? Object.keys(m.speed).map((k) => (k === 'walk' ? '' : k + ' ') + entryText(m.speed[k])).join(', ') : '';
  const meta = joinMeta([m.size ? m.size.join('/') : '', m.type ? (typeof m.type === 'string' ? m.type : entryText(m.type)) : '', m.alignment ? m.alignment.join(' ') : '', m.source, m.cr ? 'CR ' + m.cr : '']);
  const stats = ['str', 'dex', 'con', 'int', 'wis', 'cha'].map((k) => k.toUpperCase() + ' ' + (m[k] ?? '—')).join(' · ');
  const lines = ['『' + meta + '』', 'AC ' + ac + ' · HP ' + hp + ' · 速度 ' + speed, stats];
  if (m.save) lines.push('豁免：' + Object.keys(m.save).map((k) => k.toUpperCase() + ' ' + m.save[k]).join(', '));
  if (m.skill) lines.push('技能：' + Object.keys(m.skill).map((k) => k + ' ' + m.skill[k]).join(', '));
  const blocks = [
    ['特性', m.trait], ['动作', m.action], ['附赠动作', m.bonus], ['反应', m.reaction], ['传奇动作', m.legendary]
  ];
  blocks.forEach(([label, arr]) => {
    if (Array.isArray(arr) && arr.length) lines.push(label + '：\n' + arr.map(entryText).filter(Boolean).join('\n'));
  });
  return { title: m.name, meta, body: lines.join('\n') };
}

function renderItem(i) {
  const meta = joinMeta([i.rarity, i.type, i.source, i.attunement ? '需同调' : '', i.weight ? i.weight + ' 磅' : '', i.value ? (i.value + ' cp') : '']);
  const body = ['『' + meta + '』', entryText(i.entries), i.entriesHigherLevel ? entryText(i.entriesHigherLevel) : '', i.loot ? '掉落：' + entryText(i.loot) : ''].filter(Boolean).join('\n');
  return { title: i.name, meta, body };
}

function renderRace(r) {
  const meta = joinMeta([r.source, r.size ? r.size.join('/') : '', r.speed ? entryText(r.speed) : '']);
  const body = ['『' + meta + '』', r.ability ? entryText(r.ability) : '', entryText(r.entries), ...(Array.isArray(r.traitTags) ? [] : [])].filter(Boolean).join('\n');
  return { title: r.name, meta, body };
}

function renderBackground(b) {
  const meta = joinMeta([b.source]);
  const body = ['『' + meta + '』', entryText(b.entries)].filter(Boolean).join('\n');
  return { title: b.name, meta, body };
}

function renderFeat(f) {
  const meta = joinMeta([f.source, f.category, f.prerequisite ? entryText(f.prerequisite) : '']);
  const body = ['『' + meta + '』', entryText(f.entries)].filter(Boolean).join('\n');
  return { title: f.name, meta, body };
}

function renderCondition(c) {
  const meta = joinMeta([c.source]);
  const body = ['『' + meta + '』', entryText(c.entries)].filter(Boolean).join('\n');
  return { title: c.name, meta, body };
}

function renderAction(a) {
  const meta = joinMeta([a.source, a.time ? entryText(a.time) : '']);
  const body = ['『' + meta + '』', entryText(a.entries)].filter(Boolean).join('\n');
  return { title: a.name, meta, body };
}

function normalizeTools(rawDir, writeOutput) {
  const entries = [];
  const push = (kindLabel, item, rendered) => {
    if (!item || !item.name || !rendered || !rendered.body) return;
    const content = rendered.body;
    entries.push({
      id: 'tl-' + entries.length,
      sourceKey: 'tools',
      sourceLabel: '5etools',
      category: kindLabel,
      categoryGroup: kindLabel,
      title: item.name,
      titleEn: item.ENG_name || item.name,
      meta: rendered.meta || '',
      source: item.source || '',
      edition: editionFromSource(item.source),
      excerpt: content.replace(/\n/g, ' ').slice(0, 240),
      content
    });
  };

  for (const def of TOOLS_FILES) {
    const filePath = path.join(rawDir, def.file.replace(/\//g, '__'));
    if (!fs.existsSync(filePath)) {
      console.warn('missing raw 5etools file', def.file);
      continue;
    }
    let data;
    try { data = JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch (e) { console.warn('bad json', def.file); continue; }
    if (def.kind === 'spells') {
      (data.spell || []).forEach((s) => push('法术', s, renderSpell(s)));
    } else if (def.kind === 'bestiary') {
      (data.monster || []).forEach((m) => push('怪物', m, renderMonster(m)));
    } else if (def.kind === 'items') {
      (data.item || []).forEach((i) => push('物品', i, renderItem(i)));
      (data.baseitem || []).forEach((i) => push('基础物品', i, renderItem(i)));
    } else if (def.kind === 'races') {
      (data.race || []).forEach((r) => push('种族', r, renderRace(r)));
      (data.subrace || []).forEach((r) => push('种族', r, renderRace(r)));
    } else if (def.kind === 'backgrounds') {
      (data.background || []).forEach((b) => push('背景', b, renderBackground(b)));
    } else if (def.kind === 'feats') {
      (data.feat || []).forEach((f) => push('专长', f, renderFeat(f)));
    } else if (def.kind === 'conditions') {
      (data.condition || []).forEach((c) => push('状态', c, renderCondition(c)));
      (data.disease || []).forEach((c) => push('疾病', c, renderCondition(c)));
    } else if (def.kind === 'actions') {
      (data.action || []).forEach((a) => push('动作', a, renderAction(a)));
    }
  }
  if (writeOutput) {
    const out = 'window.ENCYCLOPEDIA_TOOLS = ' + JSON.stringify(entries) + ';\n';
    fs.writeFileSync(path.join(OUT_DIR, 'tools-index.js'), out, 'utf8');
    console.log('tools entries', entries.length, 'js bytes', Buffer.byteLength(out));
  }
  return entries;
}

async function downloadTools(rawDir, baseUrl) {
  fs.mkdirSync(rawDir, { recursive: true });
  for (const def of TOOLS_FILES) {
    const target = path.join(rawDir, def.file.replace(/\//g, '__'));
    if (fs.existsSync(target) && fs.statSync(target).size > 100) continue;
    const url = baseUrl + def.file;
    let lastErr;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        fs.writeFileSync(target, text, 'utf8');
        console.log('downloaded', def.file, text.length);
        lastErr = null;
        break;
      } catch (e) {
        lastErr = e;
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
    if (lastErr) throw lastErr;
  }
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  buildBuwu();
  buildBuwuTree();
  await downloadTools(RAW_TOOLS_DIR, TOOLS_BASE);
  await downloadTools(RAW_TOOLS_CN_DIR, TOOLS_CN_BASE);
  const enEntries = normalizeTools(RAW_TOOLS_DIR, false);
  const cnEntries = normalizeTools(RAW_TOOLS_CN_DIR, false);
  const enMap = new Map(enEntries.map((e) => [e.category + '|' + e.source + '|' + String(e.title).toLowerCase(), e]));
  cnEntries.forEach((e) => {
    const key = e.category + '|' + e.source + '|' + String(e.titleEn || e.title).toLowerCase();
    const en = enMap.get(key);
    e.contentEn = en ? en.content : e.content;
    e.metaEn = en ? en.meta : e.meta;
    e.titleEn = e.titleEn || (en ? en.title : e.title);
    e.matchedEn = !!en;
  });
  const missingEn = cnEntries.filter((e) => !e.matchedEn).length;
  const out = 'window.ENCYCLOPEDIA_TOOLS = ' + JSON.stringify(cnEntries) + ';\n';
  fs.writeFileSync(path.join(OUT_DIR, 'tools-index.js'), out, 'utf8');
  console.log('tools entries CN', cnEntries.length, 'EN matched', cnEntries.length - missingEn, 'missingEn', missingEn, 'js bytes', Buffer.byteLength(out));
})();
