/**
 * 條款版本、統計預設關閉與 GA4 防護測試。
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
  assert(Settings.isAnalyticsEnabled() === false, '統計預設關閉');
}

{
  const storage = createStorage({
    acupuncture_settings: JSON.stringify({
      termsAcceptedAt: '2026-01-01T00:00:00.000Z',
    }),
  });
  const Settings = loadSettings(storage);
  assert(Settings.hasTermsConsent() === false, '舊條款同意在版本更新後必須重簽');
  Settings.setTermsConsent('2026-12-26T00:00:00.000Z');
  assert(Settings.hasTermsConsent() === true, '重簽後應視為已同意現行條款');
  assert(Settings.get('termsVersion') === Settings.CURRENT_TERMS_VERSION, '重簽後寫入現行條款版本');
  assert(Settings.isAnalyticsEnabled() === false, '重簽條款不會自動開啟統計');
}

{
  const Settings = loadSettings(createStorage());
  Settings.setTermsConsent('2026-12-26T00:00:00.000Z');
  Settings.setAnalyticsEnabled(true);
  assert(Settings.isAnalyticsEnabled() === true, '可單獨開啟統計');
  Settings.setAnalyticsEnabled(false);
  assert(Settings.isAnalyticsEnabled() === false, '可單獨關閉統計');
  assert(Settings.hasTermsConsent() === true, '關閉統計不影響條款同意');
}

{
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const analytics = fs.readFileSync(path.join(root, 'js/analytics.js'), 'utf8');
  const shell = fs.readFileSync(path.join(root, 'shell-rev.txt'), 'utf8').trim();
  assert(html.includes('js/analytics.js'), 'index.html 載入 analytics.js');
  assert(html.includes('data-terms="analytics"'), '條款含使用統計說明');
  assert(html.includes('id="analytics-picker"'), '設定頁有統計開關');
  assert(html.includes('acupuncture-shell" content="v125"'), 'index.html shell 升為 v125');
  assert(sw.includes("SHELL_REV     = 'v125'"), 'sw.js shell 升為 v125');
  assert(sw.includes('./js/analytics.js'), 'SW 預快取 analytics.js');
  assert(shell === 'v125', 'shell-rev.txt 升為 v125');
  assert(analytics.includes('G-9FKZY1BKS9'), '使用指定 Measurement ID');
  assert(analytics.includes("analytics_storage: 'denied'"), '預設拒絕 analytics_storage');
  assert(analytics.includes('allow_google_signals'), '關閉 Google Signals');
  assert(analytics.includes('allow_ad_personalization_signals'), '關閉廣告個人化訊號');
  assert(!/pointName|loadPointData|meridian-content/.test(analytics), 'analytics.js 不讀取查詢內容');
}

{
  const storage = createStorage();
  const Settings = loadSettings(storage);
  const events = [];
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
  assert(events.length === 0, '未同意條款且未開啟統計時不送事件');
  assert(!context.window.gtag, '未開啟統計時不初始化 gtag');

  Settings.setTermsConsent('2026-12-26T00:00:00.000Z');
  context.Analytics.init();
  context.Analytics.featureOpen('lingui');
  assert(!context.window.gtag, '只同意條款、未開啟統計時仍不初始化 gtag');

  Settings.setAnalyticsEnabled(true);
  context.Analytics.start();
  assert(typeof context.window.gtag === 'function', '開啟統計後才初始化 gtag');
  const queued = context.window.dataLayer.map((item) => Array.from(item));
  const names = queued.map((item) => item[0] + ':' + (item[1] || ''));
  assert(names.some((name) => name.indexOf('consent:default') === 0), '啟動時先設定 consent default');
  assert(queued.some((item) => item[0] === 'event' && item[1] === 'app_open'), '開啟後送出 app_open');
  context.Analytics.featureOpen('meridian');
  const afterFeature = context.window.dataLayer.map((item) => Array.from(item));
  assert(afterFeature.some((item) => item[0] === 'event' && item[1] === 'feature_open' && item[2] && item[2].feature_id === 'meridian'), '開啟後可送 feature_open');
  context.Analytics.featureOpen('symptom-search');
  const afterBad = context.window.dataLayer.map((item) => Array.from(item));
  assert(!afterBad.some((item) => item[2] && item[2].feature_id === 'symptom-search'), '拒絕未知功能代碼');

  context.Analytics.setEnabled(false);
  const before = context.window.dataLayer.length;
  context.Analytics.featureOpen('rhymes');
  assert(context.window.dataLayer.length === before, '關閉統計後不再送新事件');
  assert(context.window['ga-disable-G-9FKZY1BKS9'] === true, '關閉後設定 ga-disable');
}

if (failed) {
  console.error(failed + ' failed');
  process.exit(1);
}
console.log('analytics tests passed');
