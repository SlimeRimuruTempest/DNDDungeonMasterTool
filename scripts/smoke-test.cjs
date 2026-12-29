const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8765;
const CDP_PORT = 9225;
const CHROME = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find((p) => fs.existsSync(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = (url) => new Promise((resolve, reject) => {
  http.get(url, (res) => {
    let data = '';
    res.on('data', (c) => data += c);
    res.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
  }).on('error', reject);
});
const isUp = async (url) => { try { const r = await fetch(url); return r.ok; } catch (e) { return false; } };

(async () => {
  if (!CHROME) throw new Error('未找到 Chrome/Edge，可设置 CHROME_PATH');
  let serverProc = null;
  if (!(await isUp('http://127.0.0.1:' + PORT + '/index.html'))) {
    serverProc = spawn(process.execPath, [path.join(ROOT, 'prototype', 'server.cjs')], { stdio: 'ignore' });
    for (let i = 0; i < 30; i++) {
      if (await isUp('http://127.0.0.1:' + PORT + '/index.html')) break;
      await sleep(150);
    }
  }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-smoke-'));
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--remote-debugging-port=' + CDP_PORT, '--user-data-dir=' + profile,
    '--window-size=1080,824', 'http://127.0.0.1:' + PORT + '/index.html'
  ], { stdio: 'ignore' });
  try {
    let page = null;
    for (let i = 0; i < 60; i++) {
      try {
        const targets = await getJson('http://127.0.0.1:' + CDP_PORT + '/json');
        page = targets.find((t) => t.type === 'page');
        if (page) break;
      } catch (e) { /* retry */ }
      await sleep(150);
    }
    if (!page) throw new Error('无法连接 Chrome DevTools');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve);
      ws.addEventListener('error', reject);
    });
    let seq = 0;
    const pending = new Map();
    const runtimeErrors = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        runtimeErrors.push(msg.params.exceptionDetails.text || 'exception');
      }
    });
    const send = (method, params = {}) => new Promise((resolve) => {
      const id = ++seq;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression) => {
      const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (res.result && res.result.exceptionDetails) throw new Error(res.result.exceptionDetails.text || 'evaluate failed');
      return res.result && res.result.result ? res.result.result.value : undefined;
    };
    const waitFor = async (expression, timeoutMs = 8000) => {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (await evaluate(expression)) return true;
        await sleep(120);
      }
      return false;
    };
    await send('Runtime.enable');
    const checks = [];
    const check = (name, ok) => { checks.push({ name, ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name); };

    check('首页加载', await waitFor("document.querySelector('#navRules') !== null"));
    await evaluate("document.querySelector('#navRules').click(); true");
    check('资料库默认载入 2014 目录', await waitFor("document.querySelectorAll('#encyclopediaCategoryList .encyclopedia-category-btn').length > 0", 15000));
    check('默认 5E 2014 页面加载', await waitFor("(document.querySelector('#encyclopediaFrame')?.getAttribute('src') || '').includes('library/5e-buwu/')", 10000));
    await evaluate("(() => { const s = document.querySelector('#encyclopediaBuwuVersionSelect'); s.value = 'dnd5e-2024'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()");
    check('5E 2024 按需载入并切换', await waitFor("(document.querySelector('#encyclopediaFrame')?.getAttribute('src') || '').includes('library/5e-2024/')", 15000));
    await evaluate("document.querySelector('#encyclopediaSourceTabs [data-source=\"tools\"]').click(); true");
    check('5etools 按需载入', await waitFor("document.querySelectorAll('.encyclopedia-result').length > 0", 15000));
    check('5etools 语言选择器显示', await evaluate("!document.querySelector('#encyclopediaLanguageSelect').hidden"));
    await evaluate("document.querySelector('#encyclopediaSourceTabs [data-source=\"mine\"]').click(); true");
    check('我的资料视图', await waitFor("document.querySelector('#libraryUserActions') && !document.querySelector('#libraryUserActions').hidden", 5000));
    check('无运行时异常', runtimeErrors.length === 0);
    if (runtimeErrors.length) console.log('runtimeErrors:', runtimeErrors.slice(0, 5));

    const failed = checks.filter((c) => !c.ok);
    console.log('SMOKE RESULT:', failed.length ? 'FAIL' : 'PASS', '(' + (checks.length - failed.length) + '/' + checks.length + ')');
    ws.close();
    process.exitCode = failed.length ? 1 : 0;
  } finally {
    try { chrome.kill(); } catch (e) {}
    if (serverProc) { try { serverProc.kill(); } catch (e) {} }
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
})().catch((e) => { console.error('SMOKE ERROR:', e.message); process.exitCode = 1; });
