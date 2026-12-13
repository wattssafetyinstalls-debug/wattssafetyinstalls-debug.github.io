/* BidGen Workspace shell.
   Re-houses the existing Bid Generator sections (same element ids, same functions)
   into a sidebar + stepper + pinned summary bar. No bid logic lives here. */
(function () {
  'use strict';

  var app = document.getElementById('mainApp');
  if (!app) return;

  var $ = function (id) { return document.getElementById(id); };
  var cardOf = function (id) { var el = $(id); return el ? el.closest('.card') : null; };
  var call = function (name) { if (typeof window[name] === 'function') window[name](); };

  var STEPS = ['Job & Scope', 'Labor & Materials', 'Review & Generate'];
  var VIEWS = { bid: 'Active Bid', catalog: 'Material Catalog', settings: 'Company & Settings' };
  var BRAND_NAMES = { wsi: 'Safety Installs', atp: 'ATP Contractor' };

  // ---------- Build shell ----------
  var legacyHeader = app.firstElementChild;
  var legacySpacer = app.lastElementChild;

  var shell = document.createElement('section');
  shell.className = 'ws-shell';
  shell.innerHTML =
    '<div class="ws-scrim" data-ws="close-menu"></div>' +
    '<aside class="ws-side" id="wsSide" aria-label="Workspace navigation">' +
      '<div class="ws-side-head"><div class="ws-logo">BidGen<small>Workspace</small></div>' +
        '<button class="ws-icon-btn ws-side-close" data-ws="close-menu" aria-label="Close menu">&times;</button></div>' +
      '<div class="ws-brand" role="group" aria-label="Brand">' +
        '<button type="button" data-brand="wsi">Watts Safety Installs</button>' +
        '<button type="button" data-brand="atp">Watts ATP Contractor</button></div>' +
      '<nav class="ws-nav">' +
        '<div class="ws-nav-label">Workspace</div>' +
        '<button type="button" data-view="bid">Active Bid</button>' +
        '<button type="button" data-act="openInvoiceModal">Quote Library<span class="ws-badge" id="wsPendingBadge"></span></button>' +
        '<button type="button" data-view="catalog">Material Catalog</button>' +
        '<button type="button" data-act="openScanner">Document Scanner</button>' +
        '<button type="button" data-act="openTemplateManager">My PDF Templates</button>' +
        '<button type="button" data-ws="fieldcalc">Field Calculator</button>' +
        '<div class="ws-nav-label">Connected Docs</div>' +
        '<button type="button" data-act="generateLabor">Labor Estimate</button>' +
        '<button type="button" data-act="generateMaterials">Materials Estimate</button>' +
        '<button type="button" data-act="generateChangeOrder">Change Order</button>' +
        '<a href="contract-builder.html">Contract Builder</a>' +
        '<a href="invoice-builder.html">Final Invoice Builder</a>' +
        '<a href="portal-dashboard.html">Portal Dashboard</a>' +
        '<div class="ws-nav-label">More</div>' +
        '<button type="button" data-view="settings">Company &amp; Settings</button>' +
        '<a href="dedup-tool.html">Dedup Tool</a>' +
        '<a href="/tools/bidgen/dual-brand-bid-system.html" target="_blank" rel="noopener">Enhanced ATP</a>' +
        '<a href="/tools/bidgen/google-integration.html" target="_blank" rel="noopener">Google Scan</a>' +
        '<a href="/tools/">Tools Hub</a>' +
      '</nav>' +
      '<div id="wsQuotesSlot"></div>' +
      '<div id="watts-model-picker-slot" style="padding:10px 14px 0"></div>' +
      '<div class="ws-side-foot" id="wsSideFoot"></div>' +
    '</aside>' +
    '<main class="ws-main">' +
      '<header class="ws-top">' +
        '<button class="ws-icon-btn ws-menu" data-ws="open-menu" aria-label="Open menu">&#9776;</button>' +
        '<div class="ws-title"><span id="wsViewTitle">Active Bid</span><span class="ws-chip" id="wsBrandChip"></span></div>' +
        '<button class="ws-icon-btn" data-ws="theme" aria-label="Switch light or dark mode">&#9680;</button>' +
      '</header>' +
      '<nav class="ws-steps" id="wsSteps" aria-label="Bid steps">' +
        STEPS.map(function (s, i) { return '<button type="button" data-step="' + (i + 1) + '"><b>' + (i + 1) + '</b><span>' + s + '</span></button>'; }).join('') +
      '</nav>' +
      '<div class="ws-canvas">' +
        '<div class="ws-view" data-view="bid">' +
          '<div class="ws-pane" data-step="1"></div><div class="ws-pane" data-step="2" hidden></div><div class="ws-pane" data-step="3" hidden></div>' +
        '</div>' +
        '<div class="ws-view" data-view="catalog" hidden></div>' +
        '<div class="ws-view" data-view="settings" hidden></div>' +
      '</div>' +
    '</main>';

  var bar = document.createElement('footer');
  bar.className = 'ws-bar';
  bar.innerHTML =
    '<div class="ws-total" id="wsTotal" role="button" tabindex="0" aria-label="Show price breakdown"></div>' +
    '<div class="ws-actions">' +
      '<button type="button" class="ws-btn" id="wsBack">Back</button>' +
      '<button type="button" class="ws-btn ws-ai" id="wsAI" aria-label="Open AI assistant">AI</button>' +
      '<button type="button" class="ws-btn is-primary" id="wsNext">Next</button>' +
    '</div>';

  var sheet = document.createElement('aside');
  sheet.className = 'ws-sheet';
  sheet.id = 'wsSheet';
  sheet.setAttribute('aria-hidden', 'true');

  // ---------- Re-house existing sections ----------
  var pane = function (n) { return shell.querySelector('.ws-pane[data-step="' + n + '"]'); };
  var view = function (n) { return shell.querySelector('.ws-view[data-view="' + n + '"]'); };
  var put = function (target, nodes) { nodes.forEach(function (n) { if (n) target.appendChild(n); }); };

  put(pane(1), [$('templateBar'), cardOf('tradeType'), cardOf('scopeTitle')]);
  put(pane(2), [cardOf('laborItemsContainer'), cardOf('matItemsContainer'), cardOf('distMatContainer')]);
  put(pane(3), [cardOf('disclaimer'), app.querySelector('.btn-row')]);
  put(view('catalog'), [$('priceLookup')]);
  put(view('settings'), [cardOf('companyName'), $('catalogBar'), app.querySelector('.instructions')]);
  put(shell.querySelector('#wsQuotesSlot'), [$('invoiceWidget')]);
  put(shell.querySelector('#wsSideFoot'), [app.querySelector('.sync-bar')]);
  put(bar.querySelector('#wsTotal'), [$('liveCalcPanel')]);

  if (legacyHeader) legacyHeader.hidden = true;
  if (legacySpacer && legacySpacer !== legacyHeader) legacySpacer.hidden = true;
  [legacyHeader, legacySpacer].forEach(function (n) { if (n) n.style.display = 'none'; });

  app.insertBefore(shell, app.firstChild);
  app.appendChild(sheet);
  app.appendChild(bar);
  if (window.mountWattsModelPicker) window.mountWattsModelPicker();

  // ---------- State ----------
  var body = document.body;
  var state = { view: 'bid', step: 1 };
  var nextBtn = bar.querySelector('#wsNext');
  var backBtn = bar.querySelector('#wsBack');

  function render() {
    shell.querySelectorAll('.ws-view').forEach(function (v) { v.hidden = v.dataset.view !== state.view; });
    shell.querySelectorAll('.ws-pane').forEach(function (p) { p.hidden = +p.dataset.step !== state.step; });
    shell.querySelectorAll('.ws-steps button').forEach(function (b) {
      var on = +b.dataset.step === state.step;
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    shell.querySelectorAll('.ws-nav [data-view]').forEach(function (b) { b.classList.toggle('is-active', b.dataset.view === state.view); });
    shell.querySelector('#wsSteps').hidden = state.view !== 'bid';
    shell.querySelector('#wsViewTitle').textContent = VIEWS[state.view];
    var inBid = state.view === 'bid';
    nextBtn.textContent = !inBid ? 'Back to Bid' : state.step < 3 ? 'Next' : 'Generate';
    backBtn.hidden = !inBid || state.step === 1;
  }
  function go(viewName, step) {
    state.view = viewName || state.view;
    if (step) state.step = step;
    closeSheet(); closeMenu(); render();
    window.scrollTo(0, 0);
  }

  // ---------- Sheets ----------
  function closeSheet() { sheet.classList.remove('is-open'); sheet.setAttribute('aria-hidden', 'true'); sheet.dataset.kind = ''; }
  function openSheet(kind, html) {
    if (sheet.dataset.kind === kind) return closeSheet();
    sheet.innerHTML = html; sheet.dataset.kind = kind;
    sheet.classList.add('is-open'); sheet.setAttribute('aria-hidden', 'false');
  }
  function showBreakdown() {
    var rows = Array.prototype.map.call(document.querySelectorAll('#liveCalcPanel .lc-row'), function (r) {
      var s = r.querySelectorAll('span');
      return '<div' + (r.classList.contains('lc-grand') ? ' class="is-grand"' : '') + '><span>' + s[0].textContent + '</span><span>' + s[1].textContent + '</span></div>';
    }).join('');
    openSheet('breakdown', '<h3>Price breakdown</h3><div class="ws-rows">' + rows + '</div>');
  }
  function showGenerate() {
    openSheet('generate', '<h3>Generate a document</h3><div class="ws-menu-list">' +
      '<button type="button" class="ws-btn is-primary" data-act="generateLabor">Labor Estimate (A)</button>' +
      '<button type="button" class="ws-btn is-primary" data-act="generateMaterials">Materials Estimate (B)</button>' +
      '<button type="button" class="ws-btn" data-act="generateChangeOrder">Change Order</button>' +
      '<button type="button" class="ws-btn" data-act="openTemplateManager">Fill My PDF Template</button></div>');
  }

  // ---------- Menu, theme, brand ----------
  function closeMenu() { body.classList.remove('ws-menu-open'); }
  function setTheme(t) {
    body.dataset.theme = t;
    try { localStorage.setItem('ws-theme', t); } catch (e) {}
  }
  var brandSel = $('brandSelect');
  function syncBrand() {
    var b = (brandSel && brandSel.value) || 'wsi';
    body.dataset.brand = b;
    shell.querySelectorAll('.ws-brand button').forEach(function (btn) { btn.setAttribute('aria-pressed', String(btn.dataset.brand === b)); });
    shell.querySelector('#wsBrandChip').textContent = BRAND_NAMES[b] || '';
  }
  if (brandSel) {
    // Saved jobs and cloud sync set the brand in code, so watch the value itself, not just user events.
    var desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    Object.defineProperty(brandSel, 'value', {
      configurable: true,
      get: function () { return desc.get.call(this); },
      set: function (v) { desc.set.call(this, v); syncBrand(); }
    });
    brandSel.addEventListener('change', syncBrand);
  }

  // ---------- Events ----------
  app.addEventListener('click', function (e) {
    var t = e.target.closest('[data-ws],[data-view],[data-step],[data-act],[data-brand]');
    if (!t || !(shell.contains(t) || sheet.contains(t))) return;
    var d = t.dataset;
    if (d.ws === 'open-menu') body.classList.add('ws-menu-open');
    else if (d.ws === 'close-menu') closeMenu();
    else if (d.ws === 'theme') setTheme(body.dataset.theme === 'light' ? 'dark' : 'light');
    else if (d.ws === 'fieldcalc') {
      var p = $('fieldCalcPanel');
      if (p) { var open = p.style.display !== 'none'; p.style.display = open ? 'none' : 'flex'; p.style.flexDirection = 'column'; }
      closeMenu();
    }
    else if (d.brand) { if (brandSel && brandSel.value !== d.brand) { brandSel.value = d.brand; call('onBrandChange'); } }
    else if (d.step) go('bid', +d.step);
    else if (d.view) go(d.view);
    else if (d.act) { closeSheet(); closeMenu(); call(d.act); }
  });
  nextBtn.addEventListener('click', function () {
    if (state.view !== 'bid') go('bid');
    else if (state.step < 3) go('bid', state.step + 1);
    else showGenerate();
  });
  backBtn.addEventListener('click', function () { go('bid', Math.max(1, state.step - 1)); });
  bar.querySelector('#wsAI').addEventListener('click', function () {
    var t = $('bgai-toggle');
    if (t) t.click(); else call('openScanner');
  });
  var total = bar.querySelector('#wsTotal');
  total.addEventListener('click', showBreakdown);
  total.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showBreakdown(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeSheet(); closeMenu(); } });
  document.addEventListener('click', function (e) {
    if (sheet.classList.contains('is-open') && !sheet.contains(e.target) && !bar.contains(e.target)) closeSheet();
  });

  // Pending-quote count on the sidebar item
  var pending = $('statPending'), badge = shell.querySelector('#wsPendingBadge');
  if (pending && badge) {
    var mirror = function () { var n = pending.textContent.trim(); badge.textContent = n && n !== '0' ? n : ''; };
    new MutationObserver(mirror).observe(pending, { childList: true, characterData: true, subtree: true });
    mirror();
  }

  // The model picker is injected later by model-picker.js; give it a home in the sidebar.
  window.addEventListener('load', function () {
    var picker = $('watts-model-picker');
    if (picker) shell.querySelector('#wsSideFoot').insertBefore(picker, shell.querySelector('#wsSideFoot').firstChild);
  });

  var savedTheme = 'dark';
  try { savedTheme = localStorage.getItem('ws-theme') || 'dark'; } catch (e) {}
  setTheme(savedTheme === 'light' ? 'light' : 'dark');
  syncBrand();
  render();
})();
