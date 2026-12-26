/* ============================================================
   语音（Mic）—— 按住说话，8kHz 8bit PCM 走 MQTT 房间频道
   帧长 160ms（1280 采样），一帧约 1.2KB base64，qos0 够用
   ============================================================ */
(function () {
  const SR = 8000;            /* 发送采样率 */
  const FRAME = 1280;         /* 160ms */
  const Mic = {
    state: 'off',             /* off / ready / denied / unsupported */
    sending: false,
    ctx: null, stream: null, src: null, node: null, gain: null,
    buf: [], bufLen: 0, acc: 0,
    playCtx: null, playAt: 0, hud: null, level: 0,

    initHud: function () {
      if (this.hud) return;
      const d = document.createElement('div');
      d.id = 'micHud';
      d.style.cssText = 'position:fixed;left:50%;bottom:120px;transform:translateX(-50%);' +
        'padding:6px 14px;border-radius:4px;background:rgba(10,14,18,.82);color:#76ff9f;' +
        'font-size:12px;letter-spacing:2px;z-index:60;display:none;border:1px solid rgba(118,255,159,.45)';
      d.textContent = '🎙 语音发送中';
      document.body.appendChild(d);
      this.hud = d;
    },

    init: async function () {
      if (this.state === 'ready') return true;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this.state = 'unsupported';
        if (window.toast) toast('这台机器不支持麦克风采集', '#e06a5c');
        return false;
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
        });
        this.stream = s;
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        if (this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch (e) { } }
        this.src = this.ctx.createMediaStreamSource(s);
        this.node = this.ctx.createScriptProcessor(2048, 1, 1);
        const self = this;
        this.node.onaudioprocess = function (ev) { self.onAudio(ev); };
        this.gain = this.ctx.createGain();
        this.gain.gain.value = 0;
        this.src.connect(this.node);
        this.node.connect(this.gain);
        this.gain.connect(this.ctx.destination);
        this.state = 'ready';
        this.initHud();
        if (window.toast) toast('麦克风已就绪 · 按住 ' + (window.KB ? KB.pretty(KB.map.mic) : 'T') + ' 说话', '#76ff9f');
        return true;
      } catch (e) {
        this.state = 'denied';
        if (window.toast) toast('麦克风未授权：' + (e && e.name ? e.name : '权限被拒'), '#e06a5c');
        return false;
      }
    },

    /* 采集 → 降采样到 8k → Int8 → base64 → 发网络 */
    onAudio: function (ev) {
      const inp = ev.inputBuffer.getChannelData(0);
      const inRate = this.ctx.sampleRate;
      const ratio = inRate / SR;
      for (let i = 0; i < inp.length; i++) {
        this.acc += 1;
        if (this.acc >= ratio) {
          this.acc -= ratio;
          this.buf.push(inp[i]);
          this.bufLen++;
          const a = Math.abs(inp[i]);
          if (a > this.level) this.level = a;
        }
      }
      this.level *= 0.94;
      if (!this.sending) { this.buf.length = 0; this.bufLen = 0; return; }
      while (this.bufLen >= FRAME) {
        const chunk = this.buf.splice(0, FRAME);
        this.bufLen -= FRAME;
        this.send(chunk);
      }
    },

    send: function (samples) {
      if (!window.Net || Net.status !== 'on') return;
      let peak = 0;
      const bytes = new Uint8Array(samples.length);
      for (let i = 0; i < samples.length; i++) {
        const v = Math.max(-1, Math.min(1, samples[i]));
        if (Math.abs(v) > peak) peak = Math.abs(v);
        bytes[i] = (v * 127) | 0;
      }
      if (peak < 0.012) return;    /* 静音不占带宽 */
      let s = '';
      for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i] & 0xff);
      Net.publish('voice', { d: btoa(s), sr: SR, n: samples.length });
    },

    start: async function () {
      if (this.state === 'off') { const ok = await this.init(); if (!ok) return; }
      if (this.state === 'denied') { await this.init(); return; }
      if (this.state !== 'ready') return;
      this.sending = true;
      this.buf.length = 0; this.bufLen = 0; this.acc = 0;
      this.initHud();
      this.hud.style.display = 'block';
    },

    stop: function () {
      this.sending = false;
      if (this.hud) this.hud.style.display = 'none';
    },

    onVoice: function (m) {
      if (!m.d) return;
      try {
        const bin = atob(m.d);
        const n = m.n || bin.length;
        const f32 = new Float32Array(n);
        for (let i = 0; i < n && i < bin.length; i++) {
          const b = bin.charCodeAt(i);
          f32[i] = (b > 127 ? b - 256 : b) / 127;
        }
        this.play(f32, m.sr || SR);
      } catch (e) { }
    },

    play: function (f32, sr) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!this.playCtx) this.playCtx = new AC();
      const ctx = this.playCtx;
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { } }
      const buf = ctx.createBuffer(1, f32.length, sr);
      buf.copyToChannel(f32, 0);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = (window.Engine3 && Engine3.settings ? Engine3.settings.volume || 0.6 : 0.6) * 0.9;
      src.connect(g); g.connect(ctx.destination);
      const now = ctx.currentTime;
      if (this.playAt < now + 0.02) this.playAt = now + 0.12;   /* 抖动缓冲 */
      src.start(this.playAt);
      this.playAt += buf.duration;
    }
  };
  window.Mic = Mic;

  window.addEventListener('DOMContentLoaded', function () {
    const btn = document.getElementById('micBtn');
    if (btn) {
      btn.onclick = async function () {
        if (Mic.state === 'ready') {
          Mic.reset();
          btn.textContent = '麦克风：关';
          return;
        }
        const ok = await Mic.init();
        btn.textContent = ok ? '麦克风：开（按住 ' + (window.KB ? KB.pretty(KB.map.mic) : 'T') + ' 说话）' : '麦克风：不可用';
      };
    }
  });

  /* 按住说话：直接比对物理键，跟着自定义键位走 */
  window.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    if (!document.body.classList.contains('locked')) return;
    const k = e.key.toLowerCase();
    const bound = (window.KB ? KB.map.mic : 't');
    if (k === bound) { Mic.start(); }
  });
  window.addEventListener('keyup', function (e) {
    const k = e.key.toLowerCase();
    const bound = (window.KB ? KB.map.mic : 't');
    if (k === bound) { Mic.stop(); }
  });

  Mic.reset = function () {
    this.sending = false;
    if (this.hud) this.hud.style.display = 'none';
    if (this.stream) { this.stream.getTracks().forEach(function (t) { t.stop(); }); this.stream = null; }
    if (this.node) { try { this.node.disconnect(); } catch (e) { } this.node = null; }
    if (this.ctx) { try { this.ctx.close(); } catch (e) { } this.ctx = null; }
    this.state = 'off';
  };
})();
