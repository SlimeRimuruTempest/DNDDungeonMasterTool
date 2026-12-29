import { describe, it, expect } from 'vitest';
import core from './app-core.js';

function fakeStorage(initial = {}) {
  const data = { ...initial };
  const calls = [];
  return {
    data,
    calls,
    getItem(key) { calls.push(['get', key]); return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
    setItem(key, value) { calls.push(['set', key, value]); data[key] = String(value); },
    removeItem(key) { delete data[key]; }
  };
}

describe('app-core 数值计算', () => {
  it('signed 给正数补 + 号', () => {
    expect(core.signed(3)).toBe('+3');
    expect(core.signed(0)).toBe('+0');
    expect(core.signed(-2)).toBe('-2');
  });

  it('clampInt 处理非法输入并夹在范围内', () => {
    expect(core.clampInt('abc', 10, 1, 30)).toBe(10);
    expect(core.clampInt('', 10, 1, 30)).toBe(10);
    expect(core.clampInt('0', 10, 1, 30)).toBe(1);
    expect(core.clampInt('99', 10, 1, 30)).toBe(30);
    expect(core.clampInt('17', 10, 1, 30)).toBe(17);
  });

  it('abilityMod 符合 5E 属性调整值表', () => {
    expect(core.abilityMod(1)).toBe(-5);
    expect(core.abilityMod(10)).toBe(0);
    expect(core.abilityMod(11)).toBe(0);
    expect(core.abilityMod(15)).toBe(2);
    expect(core.abilityMod(18)).toBe(4);
    expect(core.abilityMod(30)).toBe(10);
  });

  it('proficiencyBonus 按等级分段', () => {
    expect(core.proficiencyBonus(1)).toBe(2);
    expect(core.proficiencyBonus(4)).toBe(2);
    expect(core.proficiencyBonus(5)).toBe(3);
    expect(core.proficiencyBonus(9)).toBe(4);
    expect(core.proficiencyBonus(13)).toBe(5);
    expect(core.proficiencyBonus(17)).toBe(6);
    expect(core.proficiencyBonus(20)).toBe(6);
    expect(core.proficiencyBonus('25')).toBe(6);
  });

  it('skillTotal 只加对应属性调整值、熟练加值和额外加值', () => {
    const mods = { str: -2, dex: 4, int: 1, wis: 3 };
    const state = {
      stealth: { proficient: true, extra: 0 },
      athletics: { proficient: false, extra: 0 },
      perception: { proficient: true, extra: 3 }
    };
    expect(core.skillTotal(mods, state, { key: 'stealth', ability: 'dex' }, 3)).toBe(7);
    expect(core.skillTotal(mods, state, { key: 'athletics', ability: 'str' }, 3)).toBe(-2);
    expect(core.skillTotal(mods, state, { key: 'perception', ability: 'wis' }, 3)).toBe(9);
    expect(core.skillTotal(mods, state, { key: 'arcana', ability: 'int' }, 3)).toBe(1);
  });
});

describe('createSafeStore 本地存储', () => {
  it('正常读取数组与对象', () => {
    const storage = fakeStorage({ a: '[{"id":1}]', b: '{"global":{}}', c: '[]' });
    const store = core.createSafeStore(storage, () => {});
    expect(store.readArray('a', '战役')).toEqual([{ id: 1 }]);
    expect(store.readObject('b', '笔记', () => ({}))).toEqual({ global: {} });
    expect(store.readArray('c', '会话')).toEqual([]);
    expect(store.readArray('missing', '角色')).toEqual([]);
  });

  it('写入失败返回 false 并通知，不覆盖原数据', () => {
    const storage = fakeStorage({ k: '[1]' });
    storage.setItem = () => {
      const err = new Error('quota');
      err.name = 'QuotaExceededError';
      throw err;
    };
    const messages = [];
    const store = core.createSafeStore(storage, (m) => messages.push(m));
    expect(store.write('k', [2], '角色')).toBe(false);
    expect(messages[0]).toContain('保存失败');
    expect(messages[0]).toContain('空间不足');
    expect(storage.data.k).toBe('[1]');
  });

  it('读取到损坏数据时备份原始内容并提示', () => {
    const storage = fakeStorage({ broken: '{not json', good: '[1]' });
    const messages = [];
    const store = core.createSafeStore(storage, (m) => messages.push(m));
    expect(store.readArray('broken', '笔记')).toEqual([]);
    const backupKey = Object.keys(storage.data).find((k) => k.startsWith('broken__corrupt_'));
    expect(backupKey).toBeTruthy();
    expect(storage.data[backupKey]).toBe('{not json');
    expect(messages[0]).toContain('读取失败');
    // 同一份损坏数据不重复备份、不重复提示
    store.readArray('broken', '笔记');
    expect(messages.length).toBe(1);
    // 其他键不受影响
    expect(store.readArray('good', '战役')).toEqual([1]);
  });

  it('非数组内容按损坏处理而不是当空数据悄悄用', () => {
    const storage = fakeStorage({ x: '{"a":1}' });
    const messages = [];
    const store = core.createSafeStore(storage, (m) => messages.push(m));
    expect(store.readArray('x', '战役')).toEqual([]);
    expect(messages.length).toBe(1);
  });
});
