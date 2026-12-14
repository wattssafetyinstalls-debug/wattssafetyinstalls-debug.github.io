/* BidGen Live Voice — true two-way voice via Gemini Live API.
   WebSocket relays through watts-ai-proxy /live-ws → Google (API key fully
   server-side, and the browser never talks to Google's edge directly).
   Mic → PCM16@16k → WebSocket; WS → PCM16@24k → speakers, with barge-in.
   Function-calling tools mutate the live bid form (fill fields, load bids,
   switch brand, generate documents) as the conversation agrees on them.

   window.BidGenLive = { supported(), running(), start(onFallback), stop() } */
(function () {
  'use strict';

  var PROXY = 'https://watts-ai-proxy.wattssafetyinstalls.workers.dev';
  var WS_URL = 'wss://watts-ai-proxy.wattssafetyinstalls.workers.dev/live-ws';
  var LIVE_MODELS = [
    'models/gemini-3.8-live',
    'models/gemini-4-live',
    'models/gemini-live-2.5-flash-preview',
    'models/gemini-2.5-flash-preview-native-audio-dialog'
  ];
  var VOICE = 'Aoede';

  var FIELD_MAP = {
    client_name: 'clientName', client: 'clientName', customer: 'clientName',
    trade: 'tradeType', trade_type: 'tradeType',
    sqft: 'sqft', square_feet: 'sqft', square_footage: 'sqft', area: 'sqft',
    description: 'areaDesc', scope: 'areaDesc', job_description: 'areaDesc',
    materials_markup: 'materialsMarkup', markup: 'materialsMarkup', overhead: 'materialsMarkup',
    company_address: 'companyAddress', market_rate: 'marketRate', labor_rate: 'marketRate'
  };

  var SYSTEM_PROMPT =
    'You are the live voice agent inside Watts BidGen, talking to Justin Watts — owner of Watts Safety Installs ' +
    'and Watts ATP Contractor (Nebraska Licensed Contractor #54690-25, Norfolk NE).\n\n' +
    'VOICE STYLE: Short, sharp project-coordinator replies — under 40 words unless asked for detail. ' +
    'No markdown, no lists read aloud, no filler. Confirm what you did in one sentence, then ask ONE useful follow-up.\n\n' +
    'TOOLS: Use the tools to actually change the bid as Justin dictates it.\n' +
    '- set_field: client_name, trade_type, sqft, description, materials_markup, market_rate.\n' +
    '- add_labor_item / add_material_item for line items (materials: description, qty, unit price).\n' +
    '- get_bid_summary to read back what is on the bid right now.\n' +
    '- set_brand: "wsi" = Watts Safety Installs, "atp" = Watts ATP Contractor.\n' +
    '- generate_document: "labor", "materials" or "change_order" — confirm first ("Want me to generate it?").\n\n' +
    'If Justin brain-dumps a whole job (client, sqft, scope, markup), set every field you can, then say what you set ' +
    'in one breath: "North Park Apartments, 600 sqft vinyl plank, 15% markup — want adhesive and cove base from the catalog?"\n' +
    'Never invent prices — ask before adding priced items if he did not give one.';

  var TOOLS = [{
    functionDeclarations: [
      { name: 'get_bid_summary', description: 'Read the current bid fields and totals',
        parameters: { type: 'OBJECT', properties: {} } },
      { name: 'set_field', description: 'Set a single bid field',
        parameters: { type: 'OBJECT', properties: {
          field: { type: 'STRING', description: 'client_name | trade_type | sqft | description | materials_markup | market_rate' },
          value: { type: 'STRING' } }, required: ['field', 'value'] } },
      { name: 'add_labor_item', description: 'Add a labor line item',
        parameters: { type: 'OBJECT', properties: {
          description: { type: 'STRING' }, basis: { type: 'STRING', description: 'per hour | per sqft | flat | per day' },
          price: { type: 'NUMBER' }, qty: { type: 'NUMBER' } }, required: ['description', 'price', 'qty'] } },
      { name: 'add_material_item', description: 'Add a material line item',
        parameters: { type: 'OBJECT', properties: {
          description: { type: 'STRING' }, qty: { type: 'NUMBER' }, price: { type: 'NUMBER', description: 'unit price' } },
          required: ['description', 'qty', 'price'] } },
      { name: 'set_brand', description: 'Switch company brand',
        parameters: { type: 'OBJECT', properties: {
          brand: { type: 'STRING', description: 'wsi or atp' } }, required: ['brand'] } },
      { name: 'generate_document', description: 'Generate a bid document — confirm with Justin first',
        parameters: { type: 'OBJECT', properties: {
          doc: { type: 'STRING', description: 'labor | materials | change_order' } }, required: ['doc'] } }
    ]
  }];

  // ---- module state ----------------------------------------------------
  var ws = null, running = false, connecting = false;
  var micStream = null, audioCtx = null, playCtx = null;
  var workletNode = null, scriptProc = null;
  var playHead = 0, liveSources = [];
  var inTr = '', outTr = '';
  var onFallback = null, modelIdx = 0;

  // ---- profiles ----------------------------------------------------------
  // Each chat widget registers { systemPrompt, tools, runTool, getPin,
  // hooks: { status, userMsg, botMsg, setMic, openPanel } }. 'bidgen' below is
  // the default — pages without a profile get the original behavior.
  var PROFILES = { bidgen: { systemPrompt: null, tools: null, runTool: null, getPin: null, hooks: null } };
  var activeProfile = PROFILES.bidgen;

  function register(name, profile) { PROFILES[name] = profile || {}; }

  function supported() {
    return !!(window.WebSocket && navigator.mediaDevices && navigator.mediaDevices.getUserMedia &&
      (window.AudioContext || window.webkitAudioContext));
  }
  function isRunning() { return running || connecting; }

  // ---- UI hooks (profile overrides → bidgen-ai.js fallback) -------------
  function hk(name) { var h = activeProfile && activeProfile.hooks; return (h && h[name]) || null; }
  function status(msg) { var f = hk('status'); if (f) f(msg); else if (window.BidGenAI && window.BidGenAI.status) window.BidGenAI.status(msg); }
  function userMsg(t) { var f = hk('userMsg'); if (f) f(t); else if (window.BidGenAI && window.BidGenAI.addUserMsg) window.BidGenAI.addUserMsg(t); }
  function botMsg(t) { var f = hk('botMsg'); if (f) f(t); else if (window.BidGenAI && window.BidGenAI.addBotMsg) window.BidGenAI.addBotMsg(t); }
  function setMic(on) { var f = hk('setMic'); if (f) f(on); else if (window.BidGenAI && window.BidGenAI.setMic) window.BidGenAI.setMic(on); }
  function openPanel() { var f = hk('openPanel'); if (f) f(); else if (window.BidGenAI && window.BidGenAI.open) window.BidGenAI.open(); }

  // ---- audio helpers ----------------------------------------------------
  function b64encode(buf) {
    var bytes = new Uint8Array(buf), s = '', i;
    for (i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function b64decode(b64) {
    var s = atob(b64), buf = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) buf[i] = s.charCodeAt(i);
    return buf.buffer;
  }
  function downsampleTo16k(float32, inRate) {
    var ratio = inRate / 16000;
    var outLen = Math.floor(float32.length / ratio);
    var out = new Int16Array(outLen);
    for (var i = 0; i < outLen; i++) {
      var s = float32[Math.floor(i * ratio)];
      out[i] = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
    }
    return out;
  }
  function pcm16ToFloat32(abuf) {
    var i16 = new Int16Array(abuf), f32 = new Float32Array(i16.length);
    for (var i = 0; i < i16.length; i++) f32[i] = i16[i] / 32768;
    return f32;
  }

  function playChunk(b64) {
    try {
      var f32 = pcm16ToFloat32(b64decode(b64));
      var buf = playCtx.createBuffer(1, f32.length, 24000);
      buf.getChannelData(0).set(f32);
      var src = playCtx.createBufferSource();
      src.buffer = buf;
      src.connect(playCtx.destination);
      var t = Math.max(playCtx.currentTime + 0.02, playHead);
      src.start(t);
      playHead = t + buf.duration;
      liveSources.push(src);
      src.onended = function () {
        var i = liveSources.indexOf(src);
        if (i >= 0) liveSources.splice(i, 1);
      };
    } catch (e) {}
  }

  function flushAudio() {
    liveSources.forEach(function (s) { try { s.stop(); } catch (e) {} });
    liveSources = [];
    if (playCtx) playHead = playCtx.currentTime;
  }

  // ---- mic pipeline ------------------------------------------------------
  var WORKLET_SRC =
    'class PCMWorklet extends AudioWorkletProcessor {' +
    '  process(inputs) { const c = inputs[0] && inputs[0][0]; if (c) this.port.postMessage(c.slice(0)); return true; }' +
    '}; registerProcessor("pcm-worklet", PCMWorklet);';

  function startMic() {
    return navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    }).then(function (stream) {
      micStream = stream;
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      var srcNode = audioCtx.createMediaStreamSource(stream);
      var pushChunk = function (float32) {
        if (!ws || ws.readyState !== 1) return;
        var pcm = downsampleTo16k(float32, audioCtx.sampleRate);
        ws.send(JSON.stringify({
          realtimeInput: { mediaChunks: [{ data: b64encode(pcm.buffer), mimeType: 'audio/pcm;rate=16000' }] }
        }));
      };
      if (audioCtx.audioWorklet) {
        var blobUrl = URL.createObjectURL(new Blob([WORKLET_SRC], { type: 'application/javascript' }));
        return audioCtx.audioWorklet.addModule(blobUrl).then(function () {
          workletNode = new AudioWorkletNode(audioCtx, 'pcm-worklet');
          workletNode.port.onmessage = function (e) { pushChunk(e.data); };
          srcNode.connect(workletNode);
          workletNode.connect(audioCtx.destination); // keep alive; silent path
        });
      } else {
        scriptProc = audioCtx.createScriptProcessor(4096, 1, 1);
        scriptProc.onaudioprocess = function (e) { pushChunk(e.inputBuffer.getChannelData(0)); };
        srcNode.connect(scriptProc);
        scriptProc.connect(audioCtx.destination);
      }
    });
  }

  // ---- tool handlers -----------------------------------------------------
  function gv(id) { var e = document.getElementById(id); return e ? e.value : null; }

  function dispatchTool(name, args) {
    var fn = (activeProfile && activeProfile.runTool) || runBidgenTool;
    return fn(name, args);
  }

  function runBidgenTool(name, args) {
    args = args || {};
    try {
      if (name === 'get_bid_summary') {
        var lt = window.calcLaborTotal ? calcLaborTotal() : null;
        var mt = window.calcMatTotal ? calcMatTotal() : null;
        return {
          client_name: gv('clientName'), trade: gv('tradeType'), sqft: gv('sqft'),
          description: gv('areaDesc'), materials_markup_pct: gv('materialsMarkup'),
          market_rate: gv('marketRate'), brand: gv('brandSelect'),
          labor_total: lt, materials_total: mt,
          grand_total: (lt != null && mt != null) ? lt + mt : null
        };
      }
      if (name === 'set_field') {
        var id = FIELD_MAP[(args.field || '').toLowerCase()] || args.field;
        var el = document.getElementById(id);
        if (!el) return { error: 'No field ' + args.field };
        el.value = args.value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return { ok: true, field: id, value: el.value };
      }
      if (name === 'add_labor_item') {
        if (typeof window.addLaborRow !== 'function') return { error: 'labor rows unavailable' };
        addLaborRow(args.description || 'Labor', args.basis || 'per hour', args.price || 0, args.qty || 1);
        return { ok: true };
      }
      if (name === 'add_material_item') {
        if (typeof window.addMatRow !== 'function') return { error: 'material rows unavailable' };
        addMatRow(args.description || 'Material', args.qty || 1, args.price || 0);
        return { ok: true };
      }
      if (name === 'set_brand') {
        var bs = document.getElementById('brandSelect');
        if (!bs) return { error: 'no brand control' };
        bs.value = args.brand;
        bs.dispatchEvent(new Event('change', { bubbles: true }));
        return { ok: true, brand: bs.value };
      }
      if (name === 'generate_document') {
        var fn = { labor: 'generateLaborEstimate', materials: 'generateMaterialsEstimate', change_order: 'generateChangeOrder' }[args.doc];
        if (!fn || typeof window[fn] !== 'function') return { error: 'unknown doc ' + args.doc };
        window[fn]();
        return { ok: true, generated: args.doc };
      }
      return { error: 'unknown tool ' + name };
    } catch (e) {
      return { error: String(e && e.message || e) };
    }
  }

  // ---- websocket session --------------------------------------------------
  function sendSetup(model) {
    ws.send(JSON.stringify({
      setup: {
        model: model,
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } }
        },
        systemInstruction: { parts: [{ text: (activeProfile && activeProfile.systemPrompt) || SYSTEM_PROMPT }] },
        tools: (activeProfile && activeProfile.tools) || TOOLS,
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        realtimeInputConfig: { automaticActivityDetection: { disabled: false } }
      }
    }));
  }

  function connect(modelIdx, pin) {
    var url = WS_URL + '?pin=' + encodeURIComponent(pin);
    var setupDone = false, failed = false;

    ws = new WebSocket(url);
    ws.onopen = function () { sendSetup(LIVE_MODELS[modelIdx]); };

    ws.onmessage = function (e) {
      var msg;
      try { msg = JSON.parse(e.data); } catch (err) { return; }

      if (msg.setupComplete) {
        setupDone = true;
        running = true;
        setMic(true);
        status('🔴 LIVE — listening');
        botMsg('**Live voice connected** (' + LIVE_MODELS[modelIdx].replace('models/', '') + '). Talk to me.');
        startMic().catch(function () {
          botMsg('**Mic error.** Allow microphone access, then tap 🎤 again.');
          stop();
        });
        return;
      }

      var sc = msg.serverContent;
      if (sc) {
        if (sc.interrupted) { flushAudio(); outTr = ''; }
        if (sc.inputTranscription && sc.inputTranscription.text) inTr += sc.inputTranscription.text;
        if (sc.outputTranscription && sc.outputTranscription.text) outTr += sc.outputTranscription.text;
        if (sc.modelTurn && sc.modelTurn.parts) {
          sc.modelTurn.parts.forEach(function (p) {
            if (p.inlineData && p.inlineData.data) playChunk(p.inlineData.data);
          });
          status('🔴 LIVE — speaking');
        }
        if (sc.turnComplete) {
          if (inTr.trim()) userMsg(inTr.trim());
          if (outTr.trim()) botMsg(outTr.trim());
          inTr = ''; outTr = '';
          status('🔴 LIVE — listening');
        }
      }

      if (msg.toolCall && msg.toolCall.functionCalls) {
        var responses = msg.toolCall.functionCalls.map(function (fc) {
          return { id: fc.id, name: fc.name, response: { result: dispatchTool(fc.name, fc.args) } };
        });
        ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
      }
    };

    ws.onerror = function () { failed = true; };
    ws.onclose = function (e) {
      var wasSetup = setupDone;
      var why = (e && e.code ? e.code : '') + (e && e.reason ? ' ' + e.reason : '');
      if (!wasSetup) console.warn('[BidGenLive] closed before setup:', LIVE_MODELS[modelIdx], why || 'no reason');
      teardown();
      if (!wasSetup && modelIdx + 1 < LIVE_MODELS.length) {
        connect(modelIdx + 1, pin);
      } else if (!wasSetup) {
        liveFail(why || 'connection closed');
      } else {
        status(null);
        setMic(false);
        botMsg('*Live voice session ended.*');
      }
    };
  }

  function liveFail(why) {
    status(null);
    setMic(false);
    botMsg('**Live voice could not connect** (' + why + '). Falling back to basic voice mode.');
    if (onFallback) onFallback();
  }

  function teardown() {
    running = false; connecting = false;
    if (workletNode) { try { workletNode.disconnect(); } catch (e) {} workletNode = null; }
    if (scriptProc) { try { scriptProc.disconnect(); } catch (e) {} scriptProc = null; }
    if (audioCtx) { try { audioCtx.close(); } catch (e) {} audioCtx = null; }
    if (micStream) { micStream.getTracks().forEach(function (t) { t.stop(); }); micStream = null; }
    if (playCtx) { try { playCtx.close(); } catch (e) {} playCtx = null; }
    liveSources = []; playHead = 0; inTr = ''; outTr = '';
    ws = null;
  }

  function start(profileName, fallbackCb) {
    if (typeof profileName === 'function') { fallbackCb = profileName; profileName = 'bidgen'; }
    if (running || connecting) return;
    activeProfile = PROFILES[profileName || 'bidgen'] || PROFILES.bidgen;
    onFallback = fallbackCb || null;
    if (!supported()) { if (onFallback) onFallback(); return; }
    var pin = '';
    if (activeProfile.getPin) {
      try { pin = activeProfile.getPin() || ''; } catch (e) {}
    }
    if (!pin) {
      try { pin = sessionStorage.getItem('bid_pin') || sessionStorage.getItem('ctr_pin') || window.userPIN || ''; } catch (e) {}
    }
    if (pin.length < 4) { botMsg('**Sign in first** — voice mode needs your workspace PIN.'); return; }

    connecting = true;
    openPanel();
    setMic(true);
    status('⏳ Connecting to live voice…');
    playCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
    connect(0, pin);
  }

  function stop() {
    if (ws) { try { ws.close(); } catch (e) {} }
    teardown();
    status(null);
    setMic(false);
  }

  window.BidGenLive = { supported: supported, running: isRunning, start: start, stop: stop, register: register };
})();
