/**
 * analytics.js
 * 可選的 GA4 使用統計。預設關閉；須先同意現行條款，再由設定開啟。
 * 不記錄穴位、病症查詢或其他可識別個人的內容。
 */

const Analytics = (() => {
  const MEASUREMENT_ID = 'G-9FKZY1BKS9';
  const FEATURE_IDS = ['lingui', 'meridian', 'meridian3d', 'rhymes', 'settings'];
  const ENGAGEMENT_MS = 10000;

  let _started = false;
  let _scriptRequested = false;
  let _appOpenSent = false;
  let _engagementSent = false;
  let _engagementTimer = null;
  let _visibleSince = 0;
  let _visibleAccum = 0;

  function _isLocalHost() {
    const host = location.hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  }

  function _allowDebugSend() {
    try {
      return new URLSearchParams(location.search).get('analytics_debug') === '1';
    } catch {
      return false;
    }
  }

  function _canSend() {
    if (!Settings.hasTermsConsent()) return false;
    if (!Settings.isAnalyticsEnabled()) return false;
    if (_isLocalHost() && !_allowDebugSend()) return false;
    return true;
  }

  function _displayMode() {
    try {
      if (window.matchMedia('(display-mode: standalone)').matches) return 'standalone';
      if (window.matchMedia('(display-mode: fullscreen)').matches) return 'fullscreen';
      if (window.matchMedia('(display-mode: minimal-ui)').matches) return 'minimal-ui';
      if (navigator.standalone === true) return 'standalone';
    } catch {}
    return 'browser';
  }

  function _disableFlag(disabled) {
    window['ga-disable-' + MEASUREMENT_ID] = !!disabled;
  }

  function _ensureGtag() {
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function gtag() {
        window.dataLayer.push(arguments);
      };
    }
  }

  function _consentDefaultDenied() {
    _ensureGtag();
    window.gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
    });
  }

  function _loadScript() {
    if (_scriptRequested) return;
    _scriptRequested = true;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(MEASUREMENT_ID);
    script.onerror = () => {
      _started = false;
    };
    document.head.appendChild(script);
  }

  function _clearGaCookies() {
    const names = document.cookie.split(';').map((part) => part.split('=')[0].trim()).filter(Boolean);
    const expire = 'Thu, 01 Jan 1970 00:00:00 GMT';
    const host = location.hostname;
    names.forEach((name) => {
      if (name !== '_ga' && name !== '_gid' && name !== '_gat' && name.indexOf('_ga_') !== 0 && name.indexOf('_gat_') !== 0) {
        return;
      }
      document.cookie = name + '=; expires=' + expire + '; path=/';
      document.cookie = name + '=; expires=' + expire + '; path=/; domain=' + host;
    });
  }

  function _baseParams() {
    return {
      display_mode: _displayMode(),
    };
  }

  function _send(eventName, params) {
    if (!_canSend() || !_started) return;
    try {
      _ensureGtag();
      window.gtag('event', eventName, Object.assign({}, _baseParams(), params || {}));
    } catch {}
  }

  function _startEngagementWatch() {
    if (_engagementSent) return;
    _visibleAccum = 0;
    _visibleSince = document.visibilityState === 'visible' ? Date.now() : 0;
    const tick = () => {
      if (_engagementSent || !_canSend()) return;
      let total = _visibleAccum;
      if (_visibleSince) total += Date.now() - _visibleSince;
      if (total >= ENGAGEMENT_MS) {
        _engagementSent = true;
        _send('app_engagement', { engagement_time_msec: ENGAGEMENT_MS });
        return;
      }
      _engagementTimer = setTimeout(tick, 1000);
    };
    clearTimeout(_engagementTimer);
    _engagementTimer = setTimeout(tick, 1000);
  }

  function _onVisibility() {
    if (document.visibilityState === 'hidden') {
      if (_visibleSince) {
        _visibleAccum += Date.now() - _visibleSince;
        _visibleSince = 0;
      }
    } else if (!_visibleSince) {
      _visibleSince = Date.now();
    }
  }

  function start() {
    try {
      if (!_canSend()) return;
      _disableFlag(false);
      _consentDefaultDenied();
      _ensureGtag();
      window.gtag('consent', 'update', {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'granted',
      });
      window.gtag('set', 'allow_google_signals', false);
      window.gtag('set', 'allow_ad_personalization_signals', false);
      window.gtag('js', new Date());
      window.gtag('config', MEASUREMENT_ID, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        anonymize_ip: true,
      });
      _loadScript();
      _started = true;
      if (!_appOpenSent) {
        _appOpenSent = true;
        _send('app_open');
      }
      _startEngagementWatch();
    } catch {
      _started = false;
    }
  }

  function stop() {
    try {
      _started = false;
      _disableFlag(true);
      clearTimeout(_engagementTimer);
      _engagementTimer = null;
      if (typeof window.gtag === 'function') {
        window.gtag('consent', 'update', {
          ad_storage: 'denied',
          ad_user_data: 'denied',
          ad_personalization: 'denied',
          analytics_storage: 'denied',
        });
      }
      _clearGaCookies();
    } catch {}
  }

  function init() {
    try {
      document.removeEventListener('visibilitychange', _onVisibility);
      document.addEventListener('visibilitychange', _onVisibility);
      if (_canSend()) start();
      else stop();
    } catch {}
  }

  function setEnabled(enabled) {
    Settings.setAnalyticsEnabled(!!enabled);
    if (enabled) {
      _appOpenSent = false;
      _engagementSent = false;
      start();
    } else {
      stop();
    }
  }

  function featureOpen(featureId) {
    if (FEATURE_IDS.indexOf(featureId) === -1) return;
    _send('feature_open', { feature_id: featureId });
  }

  return {
    init,
    start,
    stop,
    setEnabled,
    featureOpen,
    MEASUREMENT_ID,
  };
})();
