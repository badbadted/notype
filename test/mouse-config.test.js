// node --test test/  — 滑鼠觸發鍵設定換算＋設定檔被外部改時會通知（0.1.27）
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { mouseTriggersFrom, signature, watchConfigFile } = require('../src/mouse-config');

const from = (cfg) => mouseTriggersFrom((k) => cfg[k]);

test('小帥格開著：中鍵給小帥，其他格殘留的中鍵當不使用', () => {
  assert.deepStrictEqual(from({ xsMiddle: true, mouseTrigger: 'x1', submitToggleMouse: 'x2' }),
    { insert: 'x1', revise: 'off', submitToggle: 'x2', xiaoshuai: 'middle' });
  assert.deepStrictEqual(from({ xsMiddle: true, mouseTrigger: 'middle' }).insert, 'off');
  assert.deepStrictEqual(from({ xsMiddle: false, mouseTrigger: 'middle' }),
    { insert: 'middle', revise: 'off', submitToggle: 'off', xiaoshuai: 'off' });
  // 只認真正的 true（字串 "true"、缺值都當關）
  assert.strictEqual(from({ xsMiddle: 'true' }).xiaoshuai, 'off');
  assert.strictEqual(from({}).xiaoshuai, 'off');
});

test('signature 只看四格結果', () => {
  assert.notStrictEqual(signature(from({ xsMiddle: true })), signature(from({ xsMiddle: false })));
  assert.strictEqual(signature(from({ mouseTrigger: 'x1' })), signature(from({ mouseTrigger: 'x1', other: 1 })));
});

test('外部改設定檔（含先寫暫存再改名）→ 通知一次；改別的檔不通知；關掉後不再通知', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notype-watch-'));
  const file = path.join(dir, 'notype-config.json');
  fs.writeFileSync(file, JSON.stringify({ xsMiddle: false }));
  let hits = 0;
  const stop = watchConfigFile(file, () => { hits += 1; }, { debounceMs: 100 });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(150);

  fs.writeFileSync(path.join(dir, 'other.json'), '{}');
  await wait(300);
  assert.strictEqual(hits, 0, '別的檔不該通知');

  // electron-store（conf）是寫暫存檔再改名蓋過去
  const tmp = path.join(dir, 'notype-config.json.tmp');
  fs.writeFileSync(tmp, JSON.stringify({ xsMiddle: true }));
  fs.renameSync(tmp, file);
  await wait(400);
  assert.strictEqual(hits, 1, '改名蓋過去要通知一次（連續事件合併）');

  // 改名後還要繼續監看得到
  fs.writeFileSync(file, JSON.stringify({ xsMiddle: false }));
  await wait(400);
  assert.strictEqual(hits, 2, '第二次改也要通知');

  stop();
  fs.writeFileSync(file, JSON.stringify({ xsMiddle: true }));
  await wait(400);
  assert.strictEqual(hits, 2, '關掉後不再通知');
  fs.rmSync(dir, { recursive: true, force: true });
});
