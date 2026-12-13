/* Watts AI Model Picker — shared across all BidGen tools.
   Usage: <script src="model-picker.js"></script> (adjust path as needed)
   Exposes window.getWattsModel() -> currently selected model id.
   Choice persists in localStorage; read at call time = per-prompt selection.
   Set window.WATTS_NO_MODEL_PICKER = true before this script to hide the UI
   while keeping getWattsModel() available. */
(function () {
  'use strict';

  var MODELS = [
    { id: 'gemini-4-argon',       label: 'Genius',   sub: 'Argon 4 — smartest, costs most' },
    { id: 'gemini-3.8-flash',     label: 'Balanced', sub: '3.8 Flash — fast + capable' },
    { id: 'gemini-3.5-flash-lite',label: 'Budget',   sub: '3.5 Lite — cheapest' }
  ];
  var DEFAULT_MODEL = 'gemini-3.8-flash';
  var STORAGE_KEY = 'watts_ai_model';

  window.WATTS_AI_MODELS = MODELS;

  window.getWattsModel = function () {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      for (var i = 0; i < MODELS.length; i++) {
        if (MODELS[i].id === saved) return saved;
      }
    } catch (e) { /* private mode etc. */ }
    return DEFAULT_MODEL;
  };

  function setWattsModel(id) {
    try { localStorage.setItem(STORAGE_KEY, id); } catch (e) {}
    document.dispatchEvent(new CustomEvent('watts:model-changed', { detail: id }));
  }

  function buildPicker() {
    if (document.getElementById('watts-model-picker')) return;

    var wrap = document.createElement('div');
    wrap.id = 'watts-model-picker';
    wrap.style.cssText =
      'position:fixed;bottom:16px;right:16px;z-index:99999;' +
      'background:#14181f;border:1px solid #2c3440;border-radius:10px;' +
      'padding:8px 10px;font-family:system-ui,Segoe UI,Arial,sans-serif;' +
      'box-shadow:0 4px 14px rgba(0,0,0,.35);color:#e8eaed;font-size:12px;';

    var title = document.createElement('div');
    title.textContent = 'AI Engine';
    title.style.cssText = 'font-weight:600;font-size:11px;letter-spacing:.04em;' +
      'text-transform:uppercase;color:#9aa0a6;margin-bottom:5px;';
    wrap.appendChild(title);

    var sel = document.createElement('select');
    sel.setAttribute('aria-label', 'AI model');
    sel.style.cssText =
      'width:100%;background:#1e242e;color:#e8eaed;border:1px solid #3a4352;' +
      'border-radius:6px;padding:6px 8px;font-size:12px;cursor:pointer;outline:none;';

    MODELS.forEach(function (m) {
      var opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.label + ' — ' + m.sub;
      sel.appendChild(opt);
    });
    sel.value = window.getWattsModel();
    sel.addEventListener('change', function () { setWattsModel(sel.value); });
    wrap.appendChild(sel);

    document.body.appendChild(wrap);
  }

  if (!window.WATTS_NO_MODEL_PICKER) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', buildPicker);
    } else {
      buildPicker();
    }
  }
})();
