/**
 * consent.js
 * 首次啟動條款同意視窗：須捲動至文末才可勾選同意。
 */

const Consent = (() => {

  const SCROLL_THRESHOLD = 24;
  let _scrollHandler = null;

  const CONSENT_INTRO = '使用「針灸助理」前，請詳閱以下重要事項。捲動至文末後，方可勾選同意並繼續使用。';
  const CONSENT_INTRO_UPDATED = '條款已更新，請重新詳閱，內容包含隱私與使用統計說明。同意條款並繼續使用後，將開始收集使用統計。捲動至文末後，方可勾選同意並繼續使用。';

  function _mountTerms(container, opts) {
    const tpl = document.getElementById('legal-terms-template');
    if (!tpl || !container) return;
    container.innerHTML = '';
    if (opts && opts.intro) {
      const intro = document.createElement('p');
      intro.className = 'legal-terms-intro';
      intro.textContent = opts.updated ? CONSENT_INTRO_UPDATED : CONSENT_INTRO;
      container.appendChild(intro);
    }
    container.appendChild(tpl.content.cloneNode(true));
  }

  function _isScrolledToBottom(el) {
    return el.scrollHeight - el.scrollTop - el.clientHeight <= SCROLL_THRESHOLD;
  }

  function _updateFooterState(scrollEl, footerEl) {
    if (_isScrolledToBottom(scrollEl)) {
      footerEl.classList.add('visible');
    }
  }

  function _tryClosePage() {
    let closed = false;

    try {
      window.open('', '_self');
      window.close();
      closed = window.closed;
    } catch {}

    if (!closed) {
      try {
        window.location.replace('about:blank');
      } catch {
        try { window.location.href = 'about:blank'; } catch {}
      }
    }

    setTimeout(() => {
      const hint = document.getElementById('consent-exit-hint');
      if (hint && !window.closed) hint.hidden = false;
    }, 400);
  }

  function _exitApp() {
    const overlay = document.getElementById('consent-overlay');
    if (overlay) overlay.hidden = true;

    const app = document.getElementById('app');
    if (app) {
      app.innerHTML = `
        <div class="consent-exit-screen">
          <p class="consent-exit-title">已離開應用程式</p>
          <p class="consent-exit-text">您選擇不同意重要事項與條款，因此無法使用針灸助理。<br>若改變主意，請重新開啟本應用程式並閱讀條款後同意。</p>
          <button type="button" class="btn btn-primary consent-exit-close-btn" id="consent-exit-close-btn">關閉此頁面</button>
          <p class="consent-exit-hint" id="consent-exit-hint" hidden>若無法自動關閉，請使用瀏覽器關閉分頁，或從主畫面切換離開此 App。</p>
        </div>`;

      document.getElementById('consent-exit-close-btn')
        ?.addEventListener('click', _tryClosePage);
    }
    document.body.classList.remove('consent-locked');
  }

  function _bindModal() {
    const overlay  = document.getElementById('consent-overlay');
    const scrollEl = document.getElementById('consent-scroll');
    const footerEl = document.getElementById('consent-footer');
    const checkbox = document.getElementById('consent-checkbox');
    const btnAgree = document.getElementById('consent-agree-btn');
    const btnDismiss = document.getElementById('consent-dismiss-btn');

    if (!overlay || !scrollEl || !footerEl) return;

    _mountTerms(scrollEl, { intro: true, updated: !!Settings.getTermsAcceptedAt() });

    footerEl.classList.remove('visible');
    checkbox.checked = false;
    btnAgree.disabled = true;

    if (_scrollHandler) scrollEl.removeEventListener('scroll', _scrollHandler);
    _scrollHandler = () => _updateFooterState(scrollEl, footerEl);
    scrollEl.addEventListener('scroll', _scrollHandler);

    requestAnimationFrame(() => _updateFooterState(scrollEl, footerEl));

    checkbox.onchange = () => {
      btnAgree.disabled = !checkbox.checked;
    };

    btnAgree.onclick = () => {
      if (!checkbox.checked) return;
      Settings.setTermsConsent(new Date().toISOString());
      overlay.hidden = true;
      document.body.classList.remove('consent-locked');
      updateSettingsDisplay();
      if (typeof Analytics !== 'undefined' && typeof Analytics.init === 'function') Analytics.init();
    };

    btnDismiss.onclick = () => {
      _exitApp();
      _tryClosePage();
    };
  }

  function init() {
    if (Settings.hasTermsConsent()) return;

    const overlay = document.getElementById('consent-overlay');
    if (!overlay) return;

    _bindModal();
    overlay.hidden = false;
    document.body.classList.add('consent-locked');
  }

  function mountSettingsTerms() {
    const mount = document.getElementById('settings-terms-mount');
    if (!mount || mount.dataset.mounted === '1') return;
    _mountTerms(mount);
    mount.dataset.mounted = '1';
  }

  function updateSettingsDisplay() {
    const el = document.getElementById('terms-consent-datetime');
    if (el) el.textContent = Settings.formatTermsAcceptedAt(Settings.getTermsAcceptedAt());
  }

  return { init, mountSettingsTerms, updateSettingsDisplay };
})();
