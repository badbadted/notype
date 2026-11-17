// 整合：載入真正的 shortcut.js（electron／掛鉤等換成假的），重現 2026-11-17 事故——
// 啟動那一刻讀到小帥格關，設定檔之後是開 → 不用重開 NoType，中鍵也要自動交給小帥
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notype-guard-'));
const cfgPath = path.join(dir, 'notype-config.json');
const writeCfg = (cfg) => fs.writeFileSync(cfgPath, JSON.stringify(cfg));
const readCfg = () => JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
writeCfg({ keyboardHotkeys: false, mouseTrigger: 'x1', submitToggleMouse: 'x2', xsMiddle: false });

const applied = [];
const logs = [];
const src = path.join(__dirname, '..', 'src');
const fakes = {
  electron: { globalShortcut: { unregisterAll() {}, register: () => true, isRegistered: () => false }, clipboard: {} },
  koffi: { load: () => ({ func: () => () => 0 }) },
  [path.join(src, 'store.js')]: {
    // 跟 conf 一樣每次 get 都重新讀檔
    getStore: () => ({ path: cfgPath, get: (k) => readCfg()[k], set() {} }),
    triggerLabel: () => '',
  },
  [path.join(src, 'mousehook.js')]: { setMouseTriggers: (t) => applied.push({ ...t }), stopMouseHook() {} },
  [path.join(src, 'logger.js')]: { log: { info: (...a) => logs.push(a.join(' ')), warn: (...a) => logs.push(a.join(' ')), error() {} } },
};
const origLoad = Module._load;
Module._load = function (req, parent, isMain) {
  if (fakes[req]) return fakes[req];
  if (parent && req.startsWith('.')) {
    const full = Module._resolveFilename(req, parent);
    if (fakes[full]) return fakes[full];
    if (full.startsWith(src) && !/shortcut\.js$|mouse-config\.js$/.test(full)) return new Proxy({}, { get: () => () => {} });
  }
  return origLoad.apply(this, arguments);
};
const shortcut = require('../src/shortcut');
Module._load = origLoad;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('啟動讀到關 → 外部把設定檔改成開 → 自動改掛中鍵給小帥（不用重開）', async () => {
  shortcut.registerShortcut();
  assert.strictEqual(applied.at(-1).xiaoshuai, 'off');
  shortcut.startMouseConfigGuard();
  await wait(150);

  const tmp = cfgPath + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ ...readCfg(), xsMiddle: true }));
  fs.renameSync(tmp, cfgPath);
  await wait(700);
  assert.deepStrictEqual(applied.at(-1), { insert: 'x1', revise: 'off', submitToggle: 'x2', xiaoshuai: 'middle' });
  assert.ok(logs.some((l) => l.includes('設定檔被外部修改')), '要留 log 當證據');

  // 跟已套用的一樣（例如只改了別的設定）→ 不重套
  const n = applied.length;
  writeCfg({ ...readCfg(), autoSubmit: true });
  await wait(700);
  assert.strictEqual(applied.length, n);
});

test('啟動後核對：已套用的跟設定檔不同就重套', () => {
  writeCfg({ ...readCfg(), xsMiddle: false });
  assert.strictEqual(shortcut.recheckMouseTrigger('測試核對'), true);
  assert.strictEqual(applied.at(-1).xiaoshuai, 'off');
  assert.strictEqual(shortcut.recheckMouseTrigger('測試核對'), false);
});

test.after(() => {
  shortcut.unregisterShortcut();
  fs.rmSync(dir, { recursive: true, force: true });
});
