// Registration panel: popup UI (1.18.0)
//
// Owns the REGISTRATION collapsible section inside All checks: who the tab's
// domain is registered with, when it was registered, when it expires and was
// last updated, its name servers and its status codes.
//
// Nothing is sent until the person clicks Look up registration: the click is
// the yes (Your data lists it with the other sends a click makes), and only
// with an account connected, like every other call to seobandwagon.com. The
// answer is the site's own lookup (SBW.whois: RDAP, then WHOIS), read by the
// pure model in src/lib/registration.js, which copes with the site before
// and after its December 2026 change.
//
// Mounted after Structured Data (falling back to Technical) and before Link
// Check, which appends and stays last (see renderResults() in popup.js). A
// tab with no domain to look up (localhost, an IP address, a browser page)
// gets no section. Reads shared render helpers off `globalThis.SBWPopup`
// (classic <script> loads before this file, see popup.html), the model off
// `globalThis.SBWRegistration` and the call off `globalThis.SBW`.

(function () {

  let sectionEl = null;
  let host = null;
  // Every mount() bumps `gen`; an answer that arrives after a newer mount is
  // dropped (see link-check.js).
  let gen = 0;
  // 'checking' | 'idle' | 'loading' | the model's kinds (see registration.js)
  let state = 'checking';
  let model = null;

  function popup() {
    return globalThis.SBWPopup || {};
  }

  function escFallback(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function esc(s) {
    return (popup().esc || escFallback)(s);
  }

  function R() {
    return globalThis.SBWRegistration;
  }

  /* ---------- mount / (re)init ---------- */

  function mount(container, data) {
    if (!container || typeof globalThis.SBWRegistration === 'undefined') return;
    const { section, getCurrentTab } = popup();
    if (!section) return;

    const my = ++gen;
    const tab = getCurrentTab ? getCurrentTab() : null;
    host = R().hostFor((data && data.url) || (tab && tab.url) || '');
    sectionEl = null;
    if (!host) return;
    state = 'checking';
    model = null;

    const holder = document.createElement('div');
    holder.innerHTML = section('registration', 'REGISTRATION', '<span class="rg-badge-slot"></span>', '<div class="rg-body"></div>');
    sectionEl = holder.firstElementChild;

    const anchor = container.querySelector('[data-section="schema"]')
      || container.querySelector('[data-section="technical"]');
    if (anchor && anchor.parentElement === container) {
      anchor.insertAdjacentElement('afterend', sectionEl);
    } else {
      container.appendChild(sectionEl);
    }

    sectionEl.querySelector('.section-header').addEventListener('click', () => sectionEl.classList.toggle('open'));
    const content = sectionEl.querySelector('.section-content');
    content.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.target.closest && e.target.closest('[data-rg-act="lookup"]');
      if (btn) lookup();
    });

    render();
    init(my);
  }

  async function init(my) {
    let hasKey = false;
    try {
      hasKey = !!(globalThis.SBW && await globalThis.SBW.hasApiKey());
    } catch (e) {
      hasKey = false;
    }
    if (my !== gen) return;
    state = hasKey ? 'idle' : 'no_key';
    render();
  }

  async function lookup() {
    if (state === 'loading' || !host) return;
    const my = gen;
    state = 'loading';
    render();
    let res = null;
    try {
      res = await globalThis.SBW.whois(host);
    } catch (e) {
      res = null;
    }
    if (my !== gen) return;
    model = R().fromResponse(res, host);
    state = model.kind;
    render();
  }

  /* ---------- render ---------- */

  function muted(text) {
    return `<p class="ix-muted">${esc(text)}</p>`;
  }

  function button(label) {
    return `<button type="button" class="ix-trace-btn" data-rg-act="lookup">${esc(label)}</button>`;
  }

  function tags(label, items) {
    if (!items.length) return '';
    return `<div class="tags-label">${esc(label)}</div>
      <div class="tags">${items.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>`;
  }

  function foundHtml(m) {
    const rows = R().rows(m).map(([label, value]) => `<div class="data-row">
      <span class="data-label">${esc(label)}</span>
      <span class="data-value" title="${esc(value)}">${esc(value)}</span>
    </div>`).join('');
    return `${rows}
      ${tags('Name servers', m.nameServers)}
      ${tags('Status', m.status)}
      <div class="ix-empty">${muted(R().sourceLine(m))}</div>`;
  }

  function bodyHtml() {
    const C = R().COPY;
    switch (state) {
      case 'checking':
        return '';
      case 'idle':
        return `<div class="ix-empty">${muted(C.idle(host))}${button(C.button)}</div>`;
      case 'no_key':
        return `<div class="ix-empty">${muted(C.noKey)}</div>`;
      case 'refused':
        return `<div class="ix-empty">${muted(C.refused)}</div>`;
      case 'loading':
        return `<div class="ix-empty">${muted(C.loading(host))}</div>`;
      case 'found':
        return foundHtml(model);
      case 'unregistered':
        return `<div class="ix-empty">${muted(C.unregistered(model.domain || host))}</div>`;
      case 'no_record':
        return `<div class="ix-empty">${muted(C.noRecord(model.domain || host))}${button(C.retry)}</div>`;
      case 'rate_limited':
        return `<div class="ix-empty">${muted(C.rateLimited(model.retryAfter))}${button(C.retry)}</div>`;
      default:
        return `<div class="ix-empty">${muted(C.error)}${button(C.retry)}</div>`;
    }
  }

  function render() {
    if (!sectionEl) return;
    const { badge } = popup();
    const slot = sectionEl.querySelector('.rg-badge-slot');
    const body = sectionEl.querySelector('.rg-body');
    if (slot) {
      slot.innerHTML = state === 'found' && model.age && badge ? badge(model.age.toUpperCase(), '') : '';
    }
    if (body) body.innerHTML = bodyHtml();
  }

  globalThis.SBWRegistrationUI = { mount };
})();
