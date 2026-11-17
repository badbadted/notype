// 滑鼠觸發鍵設定 → 實際要掛的鍵（純函式），以及設定檔被外部改時自動重新套用
//
// 2026-11-17 事故：0.1.26 安裝後啟動那次 log 寫 xiaoshuai:off，但設定檔 xsMiddle 是 true（13:14 後沒再寫過），
// 中鍵一直沒反應到手動重開才好。原因沒抓到現場，所以補兩道：
//   1. 設定檔被別的程式（或安裝流程、desk-xs 設定腳本）改掉 → 監看資料夾，滑鼠相關設定一變就重新套用
//   2. 啟動後 3 秒、20 秒各再核對一次（重新讀檔），跟已套用的不一樣就重套並留 warn log 當證據
const fs = require('fs');
const path = require('path');

const KEYS = ['xsMiddle', 'mouseTrigger', 'reviseMouseTrigger', 'submitToggleMouse'];

// get(key) → 值；回傳要交給 setMouseTriggers 的四格
function mouseTriggersFrom(get) {
  const xsOn = get('xsMiddle') === true;
  // 小帥格開著：中鍵固定給小帥，其他格就算設定檔殘留中鍵也當不使用
  const pick = (key) => {
    const v = get(key) || 'off';
    return xsOn && v === 'middle' ? 'off' : v;
  };
  return {
    insert: pick('mouseTrigger'),
    revise: pick('reviseMouseTrigger'),
    submitToggle: pick('submitToggleMouse'),
    xiaoshuai: xsOn ? 'middle' : 'off',
  };
}

const signature = (t) => `${t.insert}|${t.revise}|${t.submitToggle}|${t.xiaoshuai}`;

// 監看設定檔：寫檔是「先寫暫存再改名」，直接 watch 檔案在 Windows 改名後會失效，所以 watch 資料夾、比對檔名
// onChange() 由呼叫端決定要不要重套（比對 signature）；回傳關閉函式
function watchConfigFile(filePath, onChange, { debounceMs = 300, fsImpl = fs } = {}) {
  const dir = path.dirname(filePath);
  const base = path.basename(filePath).toLowerCase();
  let timer = null;
  let watcher = null;
  try {
    watcher = fsImpl.watch(dir, { persistent: false }, (_event, name) => {
      if (name && String(name).toLowerCase() !== base) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; onChange(); }, debounceMs);
    });
    watcher.on?.('error', () => {});
  } catch {
    return () => {};
  }
  return () => {
    if (timer) clearTimeout(timer);
    try { watcher.close(); } catch { /* 已關 */ }
  };
}

module.exports = { KEYS, mouseTriggersFrom, signature, watchConfigFile };
