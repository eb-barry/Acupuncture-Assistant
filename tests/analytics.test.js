/**
 * 條款版本、同意後收集統計與 GA4 防護測試。
 * 執行：node tests/analytics.test.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
let failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error('FAIL:', msg);
  }
}

function createStorage(initial) {
  const data = { ...(initial || {}) };
  return {
    getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
    setItem(key, value) { data[key] = String(value); },
    removeItem(key) { delete data[key]; },
    _data: data,
  };
}

function loadSettings(storage) {
  const context = {
    localStorage: storage,
    document: { documentElement: { style: { setProperty() {} } } },
    console,
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/settings.js'), 'utf8') + '\nthis.Settings = Settings;', context);
  return context.Settings;
}

{
  const Settings = loadSettings(createStorage());
  assert(Settings.hasTermsConsent() === false, '新使用者尚未同意條款');
}

{
  const storage = createStorage({
    acupuncture_settings: JSON.stringify({
      termsAcceptedAt: '2026-01-01T00:00:00.000Z',
      termsVersion: 2,
    }),
  });
  const Settings = loadSettings(storage);
  assert(Settings.hasTermsConsent() === false, '舊條款同意在版本更新後必須重簽');
  Settings.setTermsConsent('2026-12-26T00:00:00.000Z');
  assert(Settings.hasTermsConsent() === true, '重簽後應視為已同意現行條款');
  assert(Settings.get('termsVersion') === Settings.CURRENT_TERMS_VERSION, '重簽後寫入現行條款版本');
}

{
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const analytics = fs.readFileSync(path.join(root, 'js/analytics.js'), 'utf8');
  const shell = fs.readFileSync(path.join(root, 'shell-rev.txt'), 'utf8').trim();
  assert(html.includes('js/analytics.js'), 'index.html 載入 analytics.js');
  assert(html.includes('data-terms="analytics"'), '條款含使用統計說明');
  assert(!html.includes('id="analytics-picker"'), '設定頁已移除統計開關');
  assert(html.includes('同意條款並繼續使用後，將收集使用統計'), '條款寫明同意後收集');
  assert(html.includes('acupuncture-shell" content="v126"'), 'index.html shell 升為 v126');
  assert(sw.includes("SHELL_REV     = 'v126'"), 'sw.js shell 升為 v126');
  assert(sw.includes('./js/analytics.js'), 'SW 預快取 analytics.js');
  assert(shell === 'v126', 'shell-rev.txt 升為 v126');
  assert(analytics.includes('G-9FKZY1BKS9'), '使用指定 Measurement ID');
  assert(analytics.includes("analytics_storage: 'denied'"), '預設拒絕 analytics_storage');
  assert(analytics.includes('allow_google_signals'), '關閉 Google Signals');
  assert(analytics.includes('allow_ad_personalization_signals'), '關閉廣告個人化訊號');
  assert(!/pointName|loadPointData|meridian-content/.test(analytics), 'analytics.js 不讀取查詢內容');
  const consent = fs.readFileSync(path.join(root, 'js/consent.js'), 'utf8');
  assert(consent.includes("typeof Analytics !== 'undefined'"), '同意條款後會立刻啟動統計');
  assert(!consent.includes('window.Analytics'), '不以 window.Analytics 判斷統計模組');
}

{
  const storage = createStorage();
  const Settings = loadSettings(storage);
  const context = {
    Settings,
    location: { hostname: 'eb-barry.github.io', search: '', href: 'https://eb-barry.github.io/Acupuncture-Assistant/' },
    navigator: {},
    document: {
      visibilityState: 'visible',
      cookie: '',
      head: { appendChild() {} },
      createElement() { return { async: false, src: '', onerror: null }; },
      addEventListener() {},
      removeEventListener() {},
    },
    window: {},
    Date,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    console,
  };
  context.window = context;
  context.window.matchMedia = () => ({ matches: false });
  context.window.dataLayer = [];
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/analytics.js'), 'utf8') + '\nthis.Analytics = Analytics;', context);

  context.Analytics.init();
  context.Analytics.featureOpen('meridian');
  assert(!context.window.gtag, '未同意條款時不初始化 gtag');

  Settings.setTermsConsent('2026-12-26T00:00:00.000Z');
  context.Analytics.init();
  assert(typeof context.window.gtag === 'function', '同意現行條款後初始化 gtag');
  const queued = context.window.dataLayer.map((item) => Array.from(item));
  const names = queued.map((item) => item[0] + ':' + (item[1] || ''));
  assert(names.some((name) => name.indexOf('consent:default') === 0), '啟動時先設定 consent default');
  assert(queued.some((item) => item[0] === 'event' && item[1] === 'app_open'), '同意後送出 app_open');
  context.Analytics.featureOpen('meridian');
  const afterFeature = context.window.dataLayer.map((item) => Array.from(item));
  assert(afterFeature.some((item) => item[0] === 'event' && item[1] === 'feature_open' && item[2] && item[2].feature_id === 'meridian'), '同意後可送 feature_open');
  context.Analytics.featureOpen('symptom-search');
  const afterBad = context.window.dataLayer.map((item) => Array.from(item));
  assert(!afterBad.some((item) => item[2] && item[2].feature_id === 'symptom-search'), '拒絕未知功能代碼');
}

if (failed) {
  console.error(failed + ' failed');
  process.exit(1);
}
console.log('analytics tests passed');
