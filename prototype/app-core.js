(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DNDCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function signed(n) {
    return (n >= 0 ? '+' : '') + n;
  }

  function clampInt(value, fallback, min, max) {
    const n = Number.parseInt(value, 10);
    if (Number.isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function abilityMod(score) {
    return Math.floor((score - 10) / 2);
  }

  function proficiencyBonus(level) {
    const safe = clampInt(level, 1, 1, 20);
    return Math.floor((safe - 1) / 4) + 2;
  }

  function skillTotal(mods, skillState, def, profBonus) {
    const mod = (mods && mods[def.ability]) || 0;
    const state = (skillState && skillState[def.key]) || { proficient: false, extra: 0 };
    const prof = state.proficient ? (Number.isFinite(Number(profBonus)) ? Number(profBonus) : 0) : 0;
    const extra = Number(state.extra) || 0;
    return mod + prof + extra;
  }

  // 本地存储包装：读取损坏时备份原始内容并报错，写入失败时返回 false 并报错。
  function createSafeStore(storage, notify) {
    const corruptKeys = {};

    function safeNotify(message) {
      if (typeof notify === 'function') {
        try { notify(message); } catch (e) { /* 提示失败不影响主流程 */ }
      }
    }

    function backupCorrupt(key, label, err) {
      if (corruptKeys[key]) return;
      corruptKeys[key] = true;
      let backedUp = false;
      try {
        const raw = storage.getItem(key);
        if (raw) {
          storage.setItem(key + '__corrupt_' + Date.now(), raw);
          backedUp = true;
        }
      } catch (e) { /* 备份失败也要继续提示 */ }
      const detail = err && err.message ? '（' + err.message + '）' : '';
      safeNotify(label + '数据读取失败' + detail + (backedUp ? '，损坏的原始内容已另存备份' : '，且备份失败'));
    }

    function readArray(key, label) {
      try {
        const raw = storage.getItem(key);
        if (!raw) return [];
        const data = JSON.parse(raw);
        if (!Array.isArray(data)) throw new Error('内容不是数组');
        corruptKeys[key] = false;
        return data;
      } catch (e) {
        backupCorrupt(key, label, e);
        return [];
      }
    }

    function readObject(key, label, fallbackFactory) {
      try {
        const raw = storage.getItem(key);
        if (!raw) return fallbackFactory();
        const data = JSON.parse(raw);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('内容不是对象');
        corruptKeys[key] = false;
        return data;
      } catch (e) {
        backupCorrupt(key, label, e);
        return fallbackFactory();
      }
    }

    function write(key, value, label) {
      try {
        storage.setItem(key, JSON.stringify(value));
        return true;
      } catch (e) {
        const isQuota = e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014);
        safeNotify(label + '保存失败：' + (isQuota ? '本地存储空间不足' : '本地存储不可用') + '，本次修改没有写入');
        return false;
      }
    }

    return { readArray, readObject, write };
  }

  return { signed, clampInt, abilityMod, proficiencyBonus, skillTotal, createSafeStore };
});
