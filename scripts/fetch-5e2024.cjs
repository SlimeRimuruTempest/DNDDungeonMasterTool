const fs = require('fs');
const path = require('path');

const BASE = 'https://5echm.kagangtuya.top/';
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'prototype', 'library', '5e-2024');
const DATA = path.join(ROOT, 'prototype', 'data');
const LOG = path.join(ROOT, 'tmp', 'fetch-5e2024.log');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(path.dirname(LOG), { recursive: true });
fs.writeFileSync(LOG, '');
function log(...args) { const line = args.join(' '); console.log(line); fs.appendFileSync(LOG, line + '\n'); }
function decodeEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)));
}
function stripTags(html) {
  let txt = String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  txt = txt.replace(/<(br|\/p|\/div|\/h[1-6]|\/tr|\/li|\/table)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ');
  txt = decodeEntities(txt);
  return txt.replace(/[ \t\r\f]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim();
}
function safePathFromUrl(urlObj) {
  let p = decodeURIComponent(urlObj.pathname);
  p = p.replace(/^\/+/, '').replace(/\\/g, '/');
  if (!p || p.includes('..')) return null;
  return p;
}
function shouldFetchPath(p) {
  if (!p) return false;
  if (p.startsWith('topics/')) return true;
  if (/\.(png|jpe?g|gif|webp|svg|ico|css|js|woff2?|ttf|otf|json|txt|mp3|ogg|wav)$/i.test(p)) return true;
  return false;
}
function resolveLocal(baseUrl, ref) {
  if (!ref) return null;
  const raw = decodeEntities(ref).trim();
  if (!raw || raw.startsWith('#') || /^data:/i.test(raw) || /^javascript:/i.test(raw) || /^mailto:/i.test(raw)) return null;
  try {
    const u = new URL(raw, baseUrl);
    if (u.origin !== new URL(BASE).origin) return null;
    return u;
  } catch (e) { return null; }
}
function parseTree(html) {
  const start = html.indexOf('<div><div class="nav-node">');
  const end = html.indexOf('</nav>', start);
  const navHtml = html.slice(start, end > 0 ? end : html.length);
  const root = { id: 'bw24-root', title: '5E 2024 不全书', type: 'folder', children: [] };
  const divStack = [{ type: 'root', node: root }];
  let seq = 0;
  const tokenRe = /<div\b([^>]*)>|<\/div>|<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  const currentParent = () => {
    for (let i = divStack.length - 1; i >= 0; i--) {
      if (divStack[i].type === 'node') return divStack[i].node;
    }
    return root;
  };
  while ((m = tokenRe.exec(navHtml))) {
    if (m[0].toLowerCase().startsWith('</div')) {
      if (divStack.length > 1) divStack.pop();
      continue;
    }
    if (m[1] != null) {
      const attrs = m[1];
      if (/class\s*=\s*["'][^"']*nav-node/i.test(attrs)) {
        const node = { id: 'bw24-n' + (seq++), title: '', type: 'folder', children: [] };
        currentParent().children.push(node);
        divStack.push({ type: 'node', node });
      } else {
        divStack.push({ type: 'container' });
      }
      continue;
    }
    if (m[2] != null) {
      const attrs = m[2];
      const hrefM = attrs.match(/href\s*=\s*["']([^"']+)["']/i);
      if (!hrefM) continue;
      const href = decodeEntities(hrefM[1]).trim();
      if (!/^(topics\/|__generated__\/)/i.test(href)) continue;
      const node = currentParent();
      const title = stripTags(m[3]).replace(/\s+/g, ' ').trim();
      if (title) node.title = title;
      if (/^topics\//i.test(href)) {
        node.path = decodeURIComponent(href.split('#')[0]).replace(/^topics\//i, '');
        node.type = 'page';
      } else {
        node.generated = true;
      }
    }
  }
  function prune(node) {
    if (node.type === 'page') {
      if (!node.path || !fs.existsSync(path.join(OUT, 'topics', node.path))) return null;
      node.children = (node.children || []).filter(prune);
      return node;
    }
    node.children = (node.children || []).filter(prune);
    return node.children.length ? node : null;
  }
  return { root, prune };
}

(async () => {
  const contents = await (await fetch(BASE + 'webhelpcontents.htm')).text();
  log('contents bytes', contents.length);
  const { root, prune } = parseTree(contents);
  const pages = new Map();
  const walk = (node) => {
    if (node.type === 'page' && node.path) {
      if (!pages.has(node.path)) pages.set(node.path, node.title || node.path);
    }
    (node.children || []).forEach(walk);
  };
  walk(root);
  log('tree pages', pages.size);

  const queue = [];
  const queued = new Set();
  const enqueueUrl = (u) => {
    const p = safePathFromUrl(u);
    if (!shouldFetchPath(p) || queued.has(p)) return;
    queued.add(p);
    queue.push({ url: u.href, path: p });
  };
  for (const p of pages.keys()) enqueueUrl(new URL('topics/' + p.split('/').map(encodeURIComponent).join('/'), BASE));
  enqueueUrl(new URL('webhelpcontents.htm', BASE));

  let done = 0, failed = 0, bytes = 0;
  const rebuildOnly = process.argv.includes('--rebuild');
  if (rebuildOnly) {
    queue.length = 0;
  }
  const workers = new Array(20).fill(0).map(async () => {
    while (queue.length) {
      const item = queue.shift();
      if (!item) break;
      const local = path.join(OUT, item.path);
      try {
        fs.mkdirSync(path.dirname(local), { recursive: true });
        let res;
        for (let attempt = 0; attempt < 3; attempt++) {
          try { res = await fetch(item.url); if (res.ok) break; } catch (e) { res = null; }
          await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
        }
        if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : 'ERR'));
        const buf = Buffer.from(await res.arrayBuffer());
        fs.writeFileSync(local, buf);
        bytes += buf.length;
        const text = buf.toString('utf8');
        if (/\.(html?|css)$/i.test(item.path)) {
          const baseUrl = item.url;
          const refRe = /(?:href|src)\s*=\s*["']([^"']+)["']/gi;
          let mm;
          while ((mm = refRe.exec(text))) {
            const u = resolveLocal(baseUrl, mm[1]);
            if (u) enqueueUrl(u);
          }
          const urlRe = /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi;
          while ((mm = urlRe.exec(text))) {
            const u = resolveLocal(baseUrl, mm[1]);
            if (u) enqueueUrl(u);
          }
        }
      } catch (e) {
        failed++;
        log('FAIL', item.path, e.message);
      }
      done++;
      if (done % 200 === 0 || done === 8192) {
        log('progress', done, '/', queued.size, 'failed', failed, 'MB', (bytes / 1048576).toFixed(1));
      }
    }
  });
  await Promise.all(workers);
  log('download done', done, 'queued', queued.size, 'failed', failed, 'MB', (bytes / 1048576).toFixed(1));

  const pruned = prune(root) ? root : { id: 'bw24-root', title: '5E 2024 不全书', type: 'folder', children: [] };
  const treeOut = 'window.ENCYCLOPEDIA_BUWU_2024_TREE = ' + JSON.stringify(pruned) + ';\n';
  fs.writeFileSync(path.join(DATA, 'buwu2024-tree.js'), treeOut, 'utf8');

  const entries = [];
  const seen = new Set();
  const entryWalk = (node) => {
    if (node.type === 'page' && node.path && !seen.has(node.path)) {
      seen.add(node.path);
      const local = path.join(OUT, 'topics', node.path);
      let excerpt = '';
      let textLength = 0;
      try {
        const html = fs.readFileSync(local, 'utf8');
        const text = stripTags(html);
        textLength = text.length;
        excerpt = text.slice(0, 240);
      } catch (e) { /* ignore */ }
      const parts = node.path.split('/');
      const categoryGroup = parts[0] ? parts[0].replace(/\.(html?|htm)$/i, '') : '其他';
      const category = parts.length > 1 ? (parts[0] + ' · ' + parts.slice(1, -1).join(' · ')).replace(/ · $/, '') : categoryGroup;
      entries.push({
        id: 'bw24-' + entries.length,
        sourceKey: 'buwu',
        sourceLabel: '5E不全书',
        category,
        categoryGroup,
        title: node.title || parts[parts.length - 1],
        path: node.path,
        edition: 'dnd5e-2024',
        excerpt,
        textLength
      });
    }
    (node.children || []).forEach(entryWalk);
  };
  entryWalk(pruned);
  const indexOut = 'window.ENCYCLOPEDIA_BUWU_2024 = ' + JSON.stringify(entries) + ';\n';
  fs.writeFileSync(path.join(DATA, 'buwu2024-index.js'), indexOut, 'utf8');
  log('tree text pages', entries.length, 'index bytes', Buffer.byteLength(indexOut));
  log('ALL DONE');
})().catch((e) => { log('FATAL', e.stack || e); process.exitCode = 1; });
