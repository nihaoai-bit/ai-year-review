/* 声音：背景音乐 + 交互音效，全部由浏览器 Web Audio 实时合成，不带音频文件，也不联网。
   背景音乐：76 BPM 的 lo-fi 循环（电钢琴和弦、贝斯、轻鼓、唱片底噪，后半段加旋律），
   页面加载后在后台用 OfflineAudioContext 预先渲染成一段 16 小节的无缝循环。
   浏览器规定用户先点一下才能出声，所以第一次点击或按键时才真正开始播放。
   首页音乐像隔着一面墙（低通），进入报告后完全打开，看明细时调小。 */
const sound = (() => {
  "use strict";
  const KEY = "ayr-sound";
  const pref = {music:true, sfx:true, vol:.7};
  try { Object.assign(pref, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch {} };
  const AC = window.AudioContext || window.webkitAudioContext;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ================= 背景音乐：离线渲染一段无缝循环 ================= */
  const BPM = 76, BEAT = 60 / BPM, BAR = BEAT * 4, BARS = 16;
  // 每两小节一个和弦：Gmaj9 → F#m9 → Em9 → A13（D 大调里常见的 lo-fi 走向），[贝斯, 和弦音]
  const CHORDS = [[43, [59, 62, 66, 69]], [42, [57, 61, 64, 68]], [40, [55, 59, 62, 66]], [45, [55, 61, 66, 71]]];
  // 后八小节的旋律（D 大调五声音阶为主）：小节 → [拍, 音, 时值(拍)]
  const MELODY = {
    8:[[.67,78,.8],[1.33,76,.6],[2,74,1.2],[3.33,71,.6]], 9:[[0,74,1.5],[2.67,76,.5],[3.33,78,.6]],
    10:[[0,81,1.2],[1.67,78,.8],[2.67,76,.6],[3.33,73,.6]], 11:[[0,76,2.5],[3.33,73,.5]],
    12:[[0,74,.8],[.67,76,.6],[1.33,78,1],[2.67,83,1.3]], 13:[[0,81,.8],[1,78,1.6],[3,76,.8]],
    14:[[0,73,.6],[.67,76,.6],[1.33,78,.6],[2,81,1.6],[3.33,79,.6]], 15:[[0,78,2],[2.67,76,.5],[3.33,71,.7]]
  };
  function noiseBuffer(c, sec) {
    const b = c.createBuffer(1, Math.round(c.sampleRate * sec), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function impulse(c, sec, decay) {
    const n = Math.round(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) { lp += (Math.random() * 2 - 1 - lp) * .35; d[i] = lp * Math.pow(1 - i / n, decay); }
    }
    return b;
  }
  async function renderLoop() {
    const sr = 32000, loopLen = BAR * BARS, tail = BAR * 2;      // 整体低通在 6.8 kHz，32 kHz 采样足够，渲染快一倍多
    const loopN = Math.round(loopLen * sr), N = Math.round((loopLen + tail) * sr);
    const oc = new OAC(2, N, sr);
    const out = oc.createGain(); out.gain.value = .9;
    const warm = oc.createBiquadFilter(); warm.type = "lowpass"; warm.frequency.value = 6800; warm.Q.value = .4;
    const comp = oc.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = .012; comp.release.value = .25;
    out.connect(warm); warm.connect(comp); comp.connect(oc.destination);
    const rev = oc.createConvolver(); rev.buffer = impulse(oc, 2, 2.4);
    const revOut = oc.createGain(); revOut.gain.value = .55; rev.connect(revOut); revOut.connect(out);
    const send = (node, amt) => { const g = oc.createGain(); g.gain.value = amt; node.connect(g); g.connect(rev); };
    // 磁带轻微走音：周期整除循环长度，接缝处不跳音
    const wow = oc.createOscillator(); wow.frequency.value = 19 / loopLen;
    const wowAmt = oc.createGain(); wowAmt.gain.value = 6; wow.connect(wowAmt); wow.start(0);
    const nb = noiseBuffer(oc, 2);
    const noise = (t, dur) => { const s = oc.createBufferSource(); s.buffer = nb; s.start(t, rnd(0, 1.5), dur); return s; };

    // 电钢琴：FM 合成，起音带一点金属感的“叮”，随后变成柔和的正弦；整组左右缓慢摆动
    const keys = oc.createGain(); keys.gain.value = .95;
    const pan = oc.createStereoPanner(), panLfo = oc.createOscillator(), panAmt = oc.createGain();
    panLfo.frequency.value = 1 / (BEAT * 2); panAmt.gain.value = .32; panLfo.connect(panAmt); panAmt.connect(pan.pan); panLfo.start(0);
    keys.connect(pan); pan.connect(out); send(pan, .4);
    function ep(t, m, dur, vel) {
      const f = mtof(m), end = t + dur;
      const car = oc.createOscillator(), mod = oc.createOscillator(), mg = oc.createGain();
      car.frequency.value = f; mod.frequency.value = f;
      mg.gain.setValueAtTime(f * (1 + vel), t); mg.gain.exponentialRampToValueAtTime(f * .06, t + .55);
      mod.connect(mg); mg.connect(car.frequency); wowAmt.connect(car.detune); wowAmt.connect(mod.detune);
      const tine = oc.createOscillator(), tg = oc.createGain(); tine.frequency.value = f * 4;
      tg.gain.setValueAtTime(0, t); tg.gain.linearRampToValueAtTime(.035 * vel, t + .004); tg.gain.exponentialRampToValueAtTime(.0004, t + .22);
      const g = oc.createGain(), peak = .1 * vel;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .007);
      g.gain.setTargetAtTime(peak * .22, t + .007, .8); g.gain.setTargetAtTime(0, end, .14);
      car.connect(g); g.connect(keys); tine.connect(tg); tg.connect(keys);
      for (const o of [car, mod, tine]) { o.start(t); o.stop(end + .9); }
    }
    // 贝斯：正弦 + 少量三角波，低通后圆润不闷
    const bassBus = oc.createBiquadFilter(); bassBus.type = "lowpass"; bassBus.frequency.value = 560; bassBus.connect(out);
    function bass(t, m, dur, vel) {
      const f = mtof(m), o = oc.createOscillator(), o2 = oc.createOscillator(), g2 = oc.createGain(), g = oc.createGain();
      o.frequency.value = f; o2.type = "triangle"; o2.frequency.value = f; g2.gain.value = .35;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.24 * vel, t + .014);
      g.gain.setTargetAtTime(.15 * vel, t + .014, .3); g.gain.setTargetAtTime(0, t + dur, .06);
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(bassBus);
      for (const x of [o, o2]) { x.start(t); x.stop(t + dur + .5); }
    }
    // 轻鼓：底鼓、军鼓（带点房间混响）、踩镲，都压得很低
    const drums = oc.createGain(); drums.gain.value = .85; drums.connect(out); send(drums, .1);
    function kick(t, v) {
      const o = oc.createOscillator(), g = oc.createGain();
      o.frequency.setValueAtTime(118, t); o.frequency.exponentialRampToValueAtTime(43, t + .11);
      g.gain.setValueAtTime(.85 * v, t); g.gain.exponentialRampToValueAtTime(.001, t + .42);
      o.connect(g); g.connect(drums); o.start(t); o.stop(t + .45);
    }
    function snare(t, v) {
      const s = noise(t, .25), f = oc.createBiquadFilter(), g = oc.createGain();
      f.type = "bandpass"; f.frequency.value = 1900; f.Q.value = .7;
      g.gain.setValueAtTime(.28 * v, t); g.gain.exponentialRampToValueAtTime(.001, t + .2);
      s.connect(f); f.connect(g); g.connect(drums); send(g, .22);
      const o = oc.createOscillator(), og = oc.createGain(); o.type = "triangle";
      o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(150, t + .08);
      og.gain.setValueAtTime(.1 * v, t); og.gain.exponentialRampToValueAtTime(.001, t + .09);
      o.connect(og); og.connect(drums); o.start(t); o.stop(t + .1);
    }
    function hat(t, v, open) {
      const s = noise(t, open ? .2 : .06), f = oc.createBiquadFilter(), g = oc.createGain();
      f.type = "highpass"; f.frequency.value = 7600;
      g.gain.setValueAtTime(.075 * v, t); g.gain.exponentialRampToValueAtTime(.001, t + (open ? .16 : .04));
      s.connect(f); f.connect(g); g.connect(drums);
    }
    // 旋律：柔和的正弦 + 一点八度泛音，混响多一些，像远处的电颤琴
    const leadBus = oc.createGain(); leadBus.gain.value = .8; leadBus.connect(out); send(leadBus, .5);
    function lead(t, m, dur) {
      const f = mtof(m), o = oc.createOscillator(), o2 = oc.createOscillator(), g2 = oc.createGain(), g = oc.createGain();
      o.frequency.value = f; o2.type = "triangle"; o2.frequency.value = f * 2; g2.gain.value = .12;
      wowAmt.connect(o.detune); wowAmt.connect(o2.detune);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.075, t + .02);
      g.gain.setTargetAtTime(.04, t + .02, .45); g.gain.setTargetAtTime(0, t + dur, .18);
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(leadBus);
      for (const x of [o, o2]) { x.start(t); x.stop(t + dur + 1.2); }
    }
    for (let b = 0; b < BARS; b++) {
      const t0 = b * BAR, [root, voicing] = CHORDS[Math.floor(b / 2) % 4], second = b % 2;
      const hits = second ? [[.67, 1.2, .55], [2, 1.9, .75]] : [[0, 2.4, .9], [2.67, 1.1, .6]];
      for (const [beat, len, vel] of hits) voicing.forEach((m, k) => ep(t0 + beat * BEAT + k * .013 + rnd(0, .006), m, len * BEAT, vel * rnd(.85, 1)));
      if (!second && b < 8) ep(t0 + 3.33 * BEAT, voicing[3] + 12, .5 * BEAT, .35);      // 前八小节偶尔一个高音点缀
      for (const [beat, len, v] of second ? [[0, 1.4, .9], [2, .6, .7], [2.67, 1.2, .8]] : [[0, 2.4, 1], [2.67, 1.2, .75]]) bass(t0 + beat * BEAT, root, len * BEAT, v);
      kick(t0, 1); if (b !== BARS - 1) kick(t0 + 2.67 * BEAT, .75); if (second) kick(t0 + 1.67 * BEAT, .5);
      snare(t0 + BEAT, .9); snare(t0 + 3 * BEAT, 1);
      for (let e = 0; e < 8; e++) hat(t0 + (Math.floor(e / 2) + (e % 2 ? .67 : 0)) * BEAT, e % 2 ? .55 : .9, e === 7 && second);
      for (const [beat, m, len] of MELODY[b] || []) lead(t0 + beat * BEAT, m, len * BEAT);
    }
    // 唱片底噪：很轻的嘶声 + 稀疏的噼啪声
    const vin = oc.createBuffer(2, N, sr);
    for (let c = 0; c < 2; c++) {
      const d = vin.getChannelData(c); let lp = 0;
      for (let i = 0; i < N; i++) { lp += (Math.random() * 2 - 1 - lp) * .2; d[i] = lp * .01; }
      for (let k = Math.round(N / sr * 6); k--;) {
        const i = Math.floor(Math.random() * (N - 4)), a = Math.pow(Math.random(), 3) * .28 * (Math.random() < .5 ? -1 : 1);
        d[i] += a; d[i + 1] -= a * .55; d[i + 2] += a * .25;
      }
    }
    const vs = oc.createBufferSource(), vf = oc.createBiquadFilter(), vg = oc.createGain();
    vs.buffer = vin; vf.type = "bandpass"; vf.frequency.value = 2400; vf.Q.value = .5; vg.gain.value = .55;
    vs.connect(vf); vf.connect(vg); vg.connect(out); vs.start(0);

    const rendered = await oc.startRendering();
    // 把尾巴（混响、余音）叠回开头，再截成整 16 小节，循环播放时没有接缝；最后统一到 -1.9 dBFS 峰值
    const loop = new AudioBuffer({numberOfChannels:2, length:loopN, sampleRate:sr});
    let peak = 0;
    for (let c = 0; c < 2; c++) {
      const src = rendered.getChannelData(c), dst = loop.getChannelData(c);
      dst.set(src.subarray(0, loopN));
      for (let i = 0; i < N - loopN; i++) dst[i] += src[loopN + i];
      for (let i = 0; i < loopN; i++) peak = Math.max(peak, Math.abs(dst[i]));
    }
    const k = peak ? .8 / peak : 1;
    for (let c = 0; c < 2; c++) { const d = loop.getChannelData(c); for (let i = 0; i < loopN; i++) d[i] *= k; }
    return loop;
  }

  /* ================= 实时声音图：主音量 ← 音乐（低通）+ 音效（带一点混响） ================= */
  let ctx = null, master, music, tone, fx, fxRev, nb, loop = null, loopPromise = null, src = null;
  let view = document.body.dataset.leaf === "story" ? "story" : document.body.dataset.leaf === "home" || !document.body.dataset.leaf ? "home" : "bside";
  const LEVEL = {home:[.42, 1500], story:[.55, 18000], bside:[.28, 2600]};
  const hold = (p, t) => { if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); } };
  const prerender = () => { if (!loopPromise && OAC) loopPromise = renderLoop().then(b => (loop = b)).catch(() => null); return loopPromise; };
  function ensure() {
    if (ctx || !AC) return ctx;
    try { ctx = new AC(); } catch { return null; }
    master = ctx.createGain(); master.gain.value = pref.vol * pref.vol * 1.2;
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -6; limit.ratio.value = 12; limit.attack.value = .003; limit.release.value = .15;
    master.connect(limit); limit.connect(ctx.destination);
    tone = ctx.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = LEVEL[view][1]; tone.Q.value = .5;
    music = ctx.createGain(); music.gain.value = 0; music.connect(tone); tone.connect(master);
    fx = ctx.createGain(); fx.gain.value = pref.sfx ? 1 : 0; fx.connect(master);
    fxRev = ctx.createConvolver(); fxRev.buffer = impulse(ctx, 1.6, 3); const wet = ctx.createGain(); wet.gain.value = .5; fxRev.connect(wet); wet.connect(fx);
    nb = noiseBuffer(ctx, 1.5);
    return ctx;
  }
  const live = () => ctx && ctx.state === "running" && pref.sfx;
  function applyView(tau = .6) {
    if (!ctx) return;
    const [g, f] = LEVEL[view], t = ctx.currentTime;
    hold(music.gain, t); music.gain.setTargetAtTime(src && pref.music ? g : 0, t, tau);
    hold(tone.frequency, t); tone.frequency.setTargetAtTime(f, t, .35);
  }
  async function startMusic() {
    if (!ensure() || !pref.music) return;
    if (ctx.state !== "running") try { await ctx.resume(); } catch {}
    if (!loop) await prerender();
    if (!loop || !pref.music || src) return;
    src = ctx.createBufferSource(); src.buffer = loop; src.loop = true; src.connect(music); src.start();
    applyView(1.2); sync();
  }
  function stopMusic() {
    if (!src) return;
    const s = src; src = null; applyView(.25);
    setTimeout(() => { try { s.stop(); s.disconnect(); } catch {} }, 1500);
    sync();
  }
  function duck(depth = .45, back = .9) {
    if (!src) return;
    const t = ctx.currentTime, g = LEVEL[view][0];
    hold(music.gain, t); music.gain.setTargetAtTime(g * depth, t, .05); music.gain.setTargetAtTime(g, t + back, .4);
  }

  /* ================= 音效：每个都只有几十到几百毫秒 ================= */
  function env(g, t, peak, attack, decay) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + attack + decay); }
  function burst(t, o) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), dur = (o.attack || .003) + o.decay;
    s.buffer = nb; f.type = o.type || "bandpass"; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f, t); if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    env(g, t, o.peak, o.attack || .003, o.decay);
    s.connect(f); f.connect(g); g.connect(fx); if (o.wet) { const w = ctx.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(fxRev); }
    s.start(t, rnd(0, .8), dur + .05);
  }
  function osc(t, o) {
    const s = ctx.createOscillator(), g = ctx.createGain(), dur = (o.attack || .004) + o.decay;
    s.type = o.type || "sine"; s.frequency.setValueAtTime(o.f, t); if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    env(g, t, o.peak, o.attack || .004, o.decay);
    s.connect(g); g.connect(fx); if (o.wet) { const w = ctx.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(fxRev); }
    s.start(t); s.stop(t + dur + .05);
  }
  // 钟片音：基频 + 高泛音，像电颤琴/音乐盒
  function bell(t, m, peak = .09, decay = 1.3, wet = .45) {
    const f = mtof(m);
    osc(t, {f, peak, decay, wet}); osc(t, {f: f * 4, peak: peak * .22, decay: decay * .25, wet}); osc(t, {f: f * 2.01, peak: peak * .3, decay: decay * .5, wet});
  }
  const now = () => ctx.currentTime + .01;
  const PENT = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95];     // 每进一章，提示音沿着五声音阶升高一格
  const S = {
    tick() { const t = now(); burst(t, {type:"highpass", f:3800, peak:.09, decay:.018}); osc(t, {f:1750, type:"triangle", peak:.035, decay:.03}); },
    flip(dir) {
      const t = now(), up = dir !== "prev";
      burst(t, {f: up ? 650 : 2600, f2: up ? 2600 : 650, q:1.3, peak:.13, attack:.05, decay:.18});
      osc(t + .1, {f:150, f2:95, peak:.09, decay:.09});
    },
    chapter(ci) { S.flip("next"); const t = now() + .14, m = PENT[ci % PENT.length]; bell(t, m, .08); bell(t + .1, m + 7, .065); },
    unlock(n) { duck(); const t = now() + .5; [86, 90, 93, 98].slice(0, Math.max(2, Math.min(4, n + 1))).forEach((m, k) => bell(t + k * .075, m, .055, 1.5, .6)); },
    crown() {
      duck(.35, 1.6); const t = now() + .25;
      burst(t, {f:300, f2:5200, q:.8, peak:.06, attack:.45, decay:.25, wet:.4});
      [62, 66, 69, 74, 78, 81, 86].forEach((m, k) => bell(t + .4 + k * .055, m, .06, 2.2, .6));
    },
    ladder() { const t = now() + .5; for (let k = 0; k < 7; k++) osc(t + k * .16, {f: 880 * Math.pow(2, k / 7), type:"triangle", peak:.03, decay:.05}); },
    menu(open) { const t = now(); burst(t, {type:"lowpass", f: open ? 300 : 2400, f2: open ? 2400 : 300, q:.8, peak:.11, attack:.03, decay:.13}); S.tick(); },
    insert() {        // 进入报告：像把磁带推进卡座再按下播放
      const t = now();
      burst(t, {f:1100, q:2, peak:.22, decay:.03}); osc(t, {f:85, f2:50, peak:.22, decay:.12});
      burst(t + .16, {f:2400, q:3, peak:.14, decay:.02}); osc(t + .16, {f:120, f2:70, peak:.12, decay:.07});
      bell(t + .3, 74, .06); bell(t + .38, 81, .05);
    },
    eject() { const t = now(); burst(t, {type:"highpass", f:1500, peak:.16, decay:.04}); osc(t, {f:70, peak:.16, decay:.1}); osc(t + .05, {f:900, f2:560, peak:.035, decay:.12}); },
    shutter() { const t = now(); burst(t, {type:"highpass", f:1800, peak:.2, decay:.03}); burst(t + .07, {type:"highpass", f:1400, peak:.15, decay:.06}); bell(t + .16, 93, .04, .6); },
    sparkle() { const t = now(); [88, 93, 98].forEach((m, k) => bell(t + k * .06, m, .045, .9, .6)); },
    whoosh() { burst(now(), {f:280, f2:4000, q:.9, peak:.1, attack:.16, decay:.28, wet:.3}); },
    toggle(on) { const t = now(); osc(t, {f: on ? 660 : 880, peak:.05, decay:.07}); osc(t + .07, {f: on ? 990 : 590, peak:.05, decay:.1}); }
  };
  const play = (name, ...a) => { if (live()) try { S[name](...a); } catch {} };

  /* ================= 接到页面事件上 ================= */
  let lastTurn = 0, entering = false;
  document.addEventListener("story-turn", e => {
    const d = e.detail, t = performance.now();
    if (!live() || t - lastTurn < 80) return; lastTurn = t;
    if (view !== "story") entering = true;            // 从首页或明细进来的那一下，由 chapterchange 放「推入磁带」
    else if (d.chapterChanged) play("chapter", d.ci); else play("flip", d.dir);
    if (d.kind === "crown") play("crown"); else if (d.lit) play("unlock", d.lit);
    if (d.ladder) play("ladder");
  });
  document.addEventListener("chapterchange", e => {
    const next = e.detail === "story" ? "story" : e.detail === "home" ? "home" : "bside";
    if (next !== view) { if (next === "story") play("insert"); else if (view === "story" && next === "home") play("eject"); else play("flip", "next"); }
    view = next; entering = false; applyView(); sync();
  });
  document.addEventListener("pick-theme", () => play("sparkle"));
  document.addEventListener("open-longshot", () => play("whoosh"));
  // 按钮、链接的“按键”声；保存类按钮换成快门声
  document.addEventListener("click", e => {
    const el = e.target.closest("button, a[href], summary, [role=switch]");
    if (!el || el.closest(".snd-panel")) return;
    if (el.matches("#poster-save, #longshot-save, #ticket-save")) play("shutter"); else play("tick");
  }, true);
  const menu = document.getElementById("storyMenu"), auto = document.getElementById("storyAuto");
  if (menu) new MutationObserver(() => play("menu", !menu.hidden)).observe(menu, {attributes:true, attributeFilter:["hidden"]});
  if (auto) new MutationObserver(() => play("toggle", auto.getAttribute("aria-pressed") === "true")).observe(auto, {attributes:true, attributeFilter:["aria-pressed"]});
  // 第一次点击或按键：创建声音并开始播放音乐
  const wake = () => { if (!ensure()) return; ctx.resume().catch(() => {}); if (pref.music) startMusic(); };
  document.addEventListener("pointerdown", wake, true);
  document.addEventListener("keydown", wake, true);
  document.addEventListener("visibilitychange", () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); });
  // 页面空闲时先把音乐渲染好，第一次点击就能马上响
  if (pref.music) (window.requestIdleCallback || (f => setTimeout(f, 1200)))(() => prerender(), {timeout:3000});

  /* ================= 声音按钮和设置面板 ================= */
  const panel = document.createElement("div");
  panel.className = "snd-panel"; panel.id = "soundPanel"; panel.hidden = true;
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "声音设置");
  panel.innerHTML =
    '<header><b>声音</b><button type="button" class="snd-x" aria-label="关闭声音设置">×</button></header>' +
    '<label class="snd-row"><span><b>背景音乐</b><small>轻松的 lo-fi 循环，浏览器实时合成</small></span><input type="checkbox" role="switch" data-k="music"></label>' +
    '<label class="snd-row"><span><b>交互音效</b><small>翻页、切章、点亮称号、保存</small></span><input type="checkbox" role="switch" data-k="sfx"></label>' +
    '<label class="snd-vol"><span>音量</span><input type="range" min="0" max="100" step="1" aria-label="音量"><output></output></label>' +
    '<p class="snd-hint">快捷键 S 开关背景音乐</p>';
  document.body.append(panel);
  const vol = panel.querySelector("input[type=range]");
  let anchor = null;
  function place() {
    if (!anchor || panel.hidden) return;
    const r = anchor.getBoundingClientRect(), w = panel.offsetWidth, h = panel.offsetHeight;
    const below = r.bottom + 8 + h < innerHeight;
    panel.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + "px";
    panel.style.top = (below ? r.bottom + 8 : Math.max(8, r.top - h - 8)) + "px";
  }
  function openPanel(btn) { anchor = btn; panel.hidden = false; sync(); place(); panel.querySelector("input").focus({preventScroll:true}); btn.setAttribute("aria-expanded", "true"); }
  function closePanel() { if (panel.hidden) return; panel.hidden = true; anchor?.setAttribute("aria-expanded", "false"); anchor?.focus({preventScroll:true}); }
  panel.querySelector(".snd-x").addEventListener("click", closePanel);
  panel.addEventListener("change", e => {
    const k = e.target.dataset.k; if (!k) return;
    pref[k] = e.target.checked; save(); ensure(); ctx?.resume().catch(() => {});
    if (k === "music") pref.music ? startMusic() : stopMusic();
    if (k === "sfx" && fx) { fx.gain.setTargetAtTime(pref.sfx ? 1 : 0, ctx.currentTime, .05); if (pref.sfx) setTimeout(() => play("toggle", true), 60); }
    sync();
  });
  vol.addEventListener("input", () => {
    pref.vol = vol.value / 100; save(); sync();
    if (master) master.gain.setTargetAtTime(pref.vol * pref.vol * 1.2, ctx.currentTime, .03);
  });
  vol.addEventListener("change", () => play("tick"));
  document.addEventListener("pointerdown", e => { if (!panel.hidden && !panel.contains(e.target) && !e.target.closest(".snd-btn")) closePanel(); });
  document.addEventListener("keydown", e => {
    if (!panel.hidden && e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); closePanel(); return; }
    if (e.key.toLowerCase() === "s" && !e.altKey && !e.ctrlKey && !e.metaKey && !e.target.closest("input,textarea,select") && !document.querySelector("dialog[open]")) {
      pref.music = !pref.music; save(); ensure(); pref.music ? startMusic() : stopMusic(); play("toggle", pref.music); sync();
    }
  }, true);
  addEventListener("resize", place);
  addEventListener("scroll", place, {passive:true});

  function mount() {
    for (const host of document.querySelectorAll(".home-bar, .story-tools, .appbar")) {
      if (host.querySelector(".snd-btn")) continue;
      const b = document.createElement("button");
      b.type = "button"; b.className = "snd-btn" + (host.matches(".story-tools") ? " hardware" : "");
      b.setAttribute("aria-haspopup", "dialog"); b.setAttribute("aria-controls", "soundPanel"); b.setAttribute("aria-expanded", "false");
      b.innerHTML = '<span class="snd-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="snd-label"></span>';
      b.addEventListener("click", e => { e.stopPropagation(); panel.hidden || anchor !== b ? openPanel(b) : closePanel(); });
      if (host.matches(".home-bar")) host.querySelector(".home-nav")?.before(b);
      else if (host.matches(".appbar")) host.querySelector(".appbar-take")?.before(b);
      else host.append(b);
    }
    sync();
  }
  function sync() {
    const playing = !!src && pref.music && ctx?.state === "running";
    for (const b of document.querySelectorAll(".snd-btn")) {
      b.classList.toggle("playing", playing);
      b.classList.toggle("muted", !pref.music && !pref.sfx);
      b.querySelector(".snd-label").textContent = pref.music ? "音乐" : pref.sfx ? "音效" : "静音";
      b.title = (pref.music ? "背景音乐：开" : "背景音乐：关") + " · " + (pref.sfx ? "音效：开" : "音效：关") + "（S 开关音乐）";
      b.setAttribute("aria-label", "声音设置，" + b.title);
    }
    for (const box of panel.querySelectorAll("[data-k]")) box.checked = !!pref[box.dataset.k];
    vol.value = Math.round(pref.vol * 100); panel.querySelector("output").textContent = vol.value;
  }
  mount();

  /* 调试与测试用：状态、渲染一段循环、导出 WAV */
  async function wav() {
    const b = loop || await prerender(); if (!b) return null;
    const n = b.length, data = new DataView(new ArrayBuffer(44 + n * 4)), w = (o, s) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF"); data.setUint32(4, 36 + n * 4, true); w(8, "WAVEfmt "); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 2, true);
    data.setUint32(24, b.sampleRate, true); data.setUint32(28, b.sampleRate * 4, true); data.setUint16(32, 4, true); data.setUint16(34, 16, true); w(36, "data"); data.setUint32(40, n * 4, true);
    const L = b.getChannelData(0), R = b.getChannelData(1);
    for (let i = 0; i < n; i++) { data.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); data.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
    return new Blob([data.buffer], {type:"audio/wav"});
  }
  return {
    state: () => ({ctx: ctx ? ctx.state : null, music: pref.music, sfx: pref.sfx, vol: pref.vol, playing: !!src, view,
      loopSeconds: loop ? loop.duration : null, musicGain: music ? music.gain.value : null, filter: tone ? tone.frequency.value : null}),
    loopReady: () => prerender(), wav, mount, play
  };
})();
