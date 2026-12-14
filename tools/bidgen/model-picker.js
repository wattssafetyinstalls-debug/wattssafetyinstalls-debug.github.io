/* Watts AI Model Picker — shared across all BidGen tools.
   Usage: <script src="model-picker.js"></script> (adjust path as needed)
   Exposes window.getWattsModel() -> currently selected model id.
          window.getWattsModelLabel() -> friendly name e.g. "Gemini 3.8 Flash".
          window.mountWattsModelPicker() -> (re)build the UI, e.g. after a
          page's own layout creates an inline slot.
   Choice persists in localStorage; read at call time = per-prompt selection.
   Set window.WATTS_NO_MODEL_PICKER = true before this script to hide the UI
   while keeping getWattsModel() available.
   To pin the picker inline instead of floating, give an element the id
   "watts-model-picker-slot" before this script's build runs (or call
   window.mountWattsModelPicker() after creating the slot). */
(function () {
  'use strict';

  var MODELS = [
    { id: 'gemini-4-argon',       label: 'Genius',   sub: 'Argon 4 — smartest, costs most', name: 'Argon 4' },
    { id: 'gemini-3.8-flash',     label: 'Balanced', sub: '3.8 Flash — fast + capable',     name: 'Gemini 3.8 Flash' },
    { id: 'gemini-3.5-flash-lite',label: 'Budget',   sub: '3.5 Lite — cheapest',            name: 'Gemini 3.5 Lite' }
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

  window.getWattsModelLabel = function () {
    var id = window.getWattsModel();
    for (var i = 0; i < MODELS.length; i++) {
      if (MODELS[i].id === id) return MODELS[i].name;
    }
    return 'Gemini';
  };

  function setWattsModel(id) {
    try { localStorage.setItem(STORAGE_KEY, id); } catch (e) {}
    document.dispatchEvent(new CustomEvent('watts:model-changed', { detail: id }));
  }

  function buildPicker() {
    var old = document.getElementById('watts-model-picker');
    if (old) old.remove();

    var slot = document.getElementById('watts-model-picker-slot');
    var inline = !!slot;

    var wrap = document.createElement('div');
    wrap.id = 'watts-model-picker';
    wrap.style.cssText =
      (inline ? '' : 'position:fixed;bottom:16px;left:16px;z-index:99999;') +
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

    (slot || document.body).appendChild(wrap);
  }

  window.mountWattsModelPicker = buildPicker;

  // Compact <select> for embedding inside chat/mentor widget headers.
  // Keeps itself in sync if another picker changes the model.
  window.wattsModelSelectElement = function () {
    var sel = document.createElement('select');
    sel.setAttribute('aria-label', 'AI model');
    sel.title = 'AI Engine';
    sel.style.cssText =
      'background:#14181f;color:#e8eaed;border:1px solid #3a4352;' +
      'border-radius:6px;padding:3px 6px;font-size:10px;font-weight:600;' +
      'cursor:pointer;outline:none;max-width:150px;';
    MODELS.forEach(function (m) {
      var opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.label + ' · ' + m.name;
      sel.appendChild(opt);
    });
    sel.value = window.getWattsModel();
    sel.addEventListener('change', function () { setWattsModel(sel.value); });
    document.addEventListener('watts:model-changed', function () {
      var cur = window.getWattsModel();
      if (sel.value !== cur) sel.value = cur;
    });
    return sel;
  };

  if (!window.WATTS_NO_MODEL_PICKER) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', buildPicker);
    } else {
      buildPicker();
    }
  }
})();
