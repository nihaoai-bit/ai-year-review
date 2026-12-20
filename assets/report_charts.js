/* 故事页和年度长图共用的画布图表。每个函数都在给定的矩形里绘制，不依赖页面布局。 */
const charts = (() => {
  "use strict";
  const C = collection, D = C.data;
  const year = Number(D.year);
  const num = '"Bahnschrift","Arial Narrow","Segoe UI",sans-serif';
  const cn = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
  const ink = {amber:"#ffad43", gold:"#ffd18c", hot:"#ff8124", dim:"#8b7663", line:"#4a3d33", ivory:"#fff1d7", night:"#9fb6ff"};
  const dayMap = new Map((D.days || []).map(d => [d.d, d]));
  const keyOf = date => date.getFullYear() + "-" + String(date.getMonth()+1).padStart(2,"0") + "-" + String(date.getDate()).padStart(2,"0");
  const yearDays = [];
  for (let d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate()+1)) yearDays.push({key:keyOf(d), wd:d.getDay(), m:d.getMonth()});

  function text(ctx, s, x, y, size, color, opt = {}) {
    ctx.font = (opt.weight || 600) + " " + size + "px " + (opt.face || cn);
    ctx.fillStyle = color; ctx.textAlign = opt.align || "left"; ctx.textBaseline = opt.base || "alphabetic";
    ctx.fillText(s, x, y, opt.width);
  }
  function round(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, Math.max(0.5, h), r); }

  /* 全年逐日提问波形，峰值日加标记 */
  function wave(ctx, x, y, w, h) {
    const peak = Math.max(1, ...yearDays.map(d => dayMap.get(d.key)?.msgs || 0));
    const step = w / yearDays.length, base = y + h - 22;
    ctx.strokeStyle = ink.line; ctx.lineWidth = 1;
    for (let m = 0; m <= 12; m++) { const gx = x + w*m/12; ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, base); ctx.stroke(); }
    const g = ctx.createLinearGradient(0, y, 0, base);
    g.addColorStop(0, "#ffe5ac"); g.addColorStop(.6, "#ffa125"); g.addColorStop(1, "#c4560c");
    let top = null;
    yearDays.forEach((d, i) => {
      const v = dayMap.get(d.key)?.msgs || 0; if (!v) return;
      const bh = (base - y - 18) * v / peak;
      ctx.fillStyle = g; ctx.fillRect(x + i*step, base - bh, Math.max(1.2, step*.82), bh);
      if (v === peak && !top) top = {x:x + i*step + step/2, y:base - bh, v, key:d.key};
    });
    ["1月","4月","7月","10月","12月"].forEach((s, i) => text(ctx, s, x + w*[0,3,6,9,11][i]/12 + 2, y + h - 4, 13, ink.dim, {face:num}));
    if (top) {
      ctx.fillStyle = ink.ivory; ctx.beginPath(); ctx.arc(top.x, top.y - 7, 5, 0, Math.PI*2); ctx.fill();
      text(ctx, C.md(top.key) + " · " + C.number(top.v) + " 问", Math.min(top.x, x + w - 4), top.y - 18, 15, ink.ivory, {align: top.x > x + w*.7 ? "right" : "left", weight:700});
    }
  }

  /* 24 小时放射钟面 */
  function clock(ctx, cx, cy, r) {
    const hh = D.hour_hist || [], max = Math.max(1, ...hh);
    ctx.strokeStyle = ink.line; ctx.lineWidth = 1;
    [0.42, 0.7, 1].forEach(k => { ctx.beginPath(); ctx.arc(cx, cy, r*k, 0, Math.PI*2); ctx.stroke(); });
    hh.forEach((v, h) => {
      const a = -Math.PI/2 + h/24*Math.PI*2, len = r*.42 + r*.58*v/max;
      ctx.strokeStyle = h === C.hour ? ink.ivory : h < 6 ? ink.night : ink.amber;
      ctx.lineWidth = Math.max(4, r*.075); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a)*r*.42, cy + Math.sin(a)*r*.42); ctx.lineTo(cx + Math.cos(a)*len, cy + Math.sin(a)*len); ctx.stroke();
    });
    [["0",0],["6",6],["12",12],["18",18]].forEach(([s,h]) => {
      const a = -Math.PI/2 + h/24*Math.PI*2;
      text(ctx, s, cx + Math.cos(a)*(r+18), cy + Math.sin(a)*(r+18) + 5, 14, ink.dim, {align:"center", face:num, weight:700});
    });
    text(ctx, C.clock, cx, cy + r*.08, r*.24, ink.ivory, {align:"center", face:num, weight:800});
    text(ctx, "最常提问", cx, cy + r*.3, Math.max(12, r*.1), ink.dim, {align:"center"});
  }

  /* 全年活跃格子，连续开工最长的一段描金 */
  function heat(ctx, x, y, w, h) {
    const pad = yearDays[0].wd, cols = Math.ceil((yearDays.length + pad)/7);
    const size = Math.min(w/cols, h/7), gap = Math.max(1, size*.16), cell = size - gap;
    const maxMsgs = Math.max(1, ...(D.days || []).map(d => d.msgs || 0));
    const inStreak = key => C.streakStart && key >= C.streakStart && key <= C.streakEnd;
    yearDays.forEach((d, i) => {
      const k = i + pad, cx = x + Math.floor(k/7)*size, cy = y + (k%7)*size;
      const v = dayMap.get(d.key)?.msgs || 0, r = v / maxMsgs;
      ctx.fillStyle = !v ? "#2f2721" : r > .6 ? "#ffd18c" : r > .3 ? "#ff9b36" : r > .1 ? "#ca762c" : "#8a5022";
      round(ctx, cx, cy, cell, cell, Math.min(3, cell*.2)); ctx.fill();
      if (inStreak(d.key)) { ctx.strokeStyle = "#fff3c4"; ctx.lineWidth = 1.2; ctx.stroke(); }
    });
  }

  /* 处理量构成圆环：缓存读取 / 其余输入 / 输出 */
  function ring(ctx, cx, cy, r) {
    const T = C.totals, total = T.tokens || 0;
    const parts = total ? [[T.cached_input || 0, "#ffd18c"], [Math.max(0, (T.tokens_in || 0) - (T.cached_input || 0)), "#ff8124"], [T.tokens_out || 0, "#9fb6ff"]] : [];
    let a = -Math.PI/2;
    ctx.lineWidth = r*.24; ctx.lineCap = "butt";
    ctx.strokeStyle = "#2f2721"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI*2); ctx.stroke();
    for (const [v, color] of parts) {
      const span = Math.max(v ? 0.012 : 0, v/total*Math.PI*2);
      ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(cx, cy, r, a, a + span); ctx.stroke(); a += span;
    }
    text(ctx, C.cachePct != null ? C.cachePct + "%" : "—", cx, cy + r*.08, r*.36, ink.ivory, {align:"center", face:num, weight:800});
    text(ctx, "来自缓存回放", cx, cy + r*.34, Math.max(12, r*.13), ink.dim, {align:"center"});
  }
  const ringLegend = [["缓存读取","#ffd18c"],["其余输入","#ff8124"],["输出","#9fb6ff"]];

  /* 0–6 点收工的会话散点 */
  function night(ctx, x, y, w, h) {
    const ss = (D.sessions || []).filter(s => s.msgs && s.end_hm && parseInt(s.end_hm, 10) < 6);
    const mid = y + h*.45;
    ctx.strokeStyle = "#6f5a48"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, mid); ctx.lineTo(x + w, mid); ctx.stroke();
    for (let hr = 0; hr <= 6; hr++) text(ctx, hr + ":00", x + w*hr/6, y + h - 4, 13, ink.dim, {align: hr === 0 ? "left" : hr === 6 ? "right" : "center", face:num});
    ss.forEach((s, i) => {
      const [hh2, mm] = s.end_hm.split(":").map(Number), px = x + w*(hh2*60 + mm)/360;
      const jitter = ((i*37) % 11 - 5) * h * .045;
      const hot = C.late && s.start === C.late.start;
      ctx.fillStyle = hot ? ink.ivory : "rgba(159,182,255,.75)";
      ctx.beginPath(); ctx.arc(px, mid + jitter, hot ? 7 : 3.6, 0, Math.PI*2); ctx.fill();
    });
    return ss.length;
  }

  /* 工具占比条 */
  function share(ctx, x, y, w, h) {
    const list = C.tools.filter(t => t.msgs > 0).sort((a,b) => b.msgs - a.msgs);
    const sum = list.reduce((n,t) => n + t.msgs, 0) || 1;
    const colors = ["#ff9b2b","#ffd18c","#c8632a","#9fb6ff","#8a7a6c","#6f5a48"];
    const rowH = Math.min(46, h / Math.max(1, list.length));
    list.forEach((t, i) => {
      const yy = y + i*rowH, part = t.msgs/sum;
      text(ctx, t.name, x, yy + rowH*.5 + 6, Math.min(18, rowH*.42), ink.ivory, {weight:700, width:w*.3});
      ctx.fillStyle = "#2f2721"; round(ctx, x + w*.32, yy + rowH*.32, w*.5, rowH*.36, 4); ctx.fill();
      ctx.fillStyle = colors[i % colors.length]; round(ctx, x + w*.32, yy + rowH*.32, Math.max(3, w*.5*part), rowH*.36, 4); ctx.fill();
      text(ctx, (part*100).toFixed(1) + "%", x + w, yy + rowH*.5 + 6, Math.min(18, rowH*.42), ink.gold, {align:"right", face:num, weight:800});
    });
  }

  /* 项目排行（只在页面里显示名字，长图传 masked=true） */
  function projects(ctx, x, y, w, h, masked) {
    const list = (D.projects || []).filter(p => p.msgs > 0).sort((a,b) => b.msgs - a.msgs).slice(0, 5);
    const max = list[0]?.msgs || 1, rowH = Math.min(50, h / Math.max(1, list.length));
    list.forEach((p, i) => {
      const yy = y + i*rowH;
      text(ctx, String(i+1).padStart(2,"0"), x, yy + rowH*.62, 17, i < 3 ? ink.amber : ink.dim, {face:num, weight:800});
      text(ctx, masked ? "项目 " + "ABCDE"[i] : p.name, x + 38, yy + rowH*.62, 17, ink.ivory, {weight:700, width:w*.36});
      ctx.fillStyle = "#2f2721"; round(ctx, x + w*.44, yy + rowH*.42, w*.4, 9, 4); ctx.fill();
      ctx.fillStyle = i ? "#c8632a" : "#ffad43"; round(ctx, x + w*.44, yy + rowH*.42, Math.max(3, w*.4*p.msgs/max), 9, 4); ctx.fill();
      text(ctx, C.number(p.msgs), x + w, yy + rowH*.62, 16, ink.gold, {align:"right", face:num, weight:800});
    });
  }

  /* 模型排行：Token 条 + 折算花费 */
  function models(ctx, x, y, w, h, limit = 8) {
    const list = C.namedModels.filter(m => m.known).slice(0, limit), max = list[0]?.tokens || 1;
    if (!list.length) text(ctx,"暂无可核验的模型用量",x+w/2,y+h/2,18,ink.ivory,{align:"center"});
    const rowH = Math.min(54, h / Math.max(1, list.length)), fs = Math.min(18, rowH*.38);
    const vendorColor = {OpenAI:"#9fe0c0", Anthropic:"#ffb37a", DeepSeek:"#8fb4ff", MiniMax:"#ff8fb0", "腾讯":"#7fd6ff", "智谱":"#b7a4ff", "月之暗面":"#e6e6e6", Google:"#ffd36b"};
    const narrow = w < 520;
    list.forEach((m, i) => {
      const yy = y + i*rowH, mid = yy + rowH*.5;
      if (narrow) {
        // 窄屏两行：上行 名次 · 模型名 · 花费；下行 用量条 · Token
        const f = Math.min(15, rowH*.3), top = yy + rowH*.4, bar = yy + rowH*.74;
        text(ctx, String(i+1).padStart(2,"0"), x, top, f*.9, i < 3 ? ink.amber : ink.dim, {face:num, weight:800});
        text(ctx, m.label, x + f*2, top, f, ink.ivory, {weight:700, width:w*.62 - f*2});
        text(ctx, m.cny == null ? "未计价" : C.yuan(m.cny), x + w, top, f*.95, m.cny == null ? ink.dim : "#ffe0a8", {align:"right", face:num, weight:800, width:w*.3});
        const bx = x + f*2, bw = w*.7 - f*2;
        ctx.fillStyle = "#2f2721"; round(ctx, bx, bar - 4, bw, 8, 4); ctx.fill();
        ctx.fillStyle = vendorColor[m.vendor] || "#c8a27a"; round(ctx, bx, bar - 4, Math.max(4, bw*m.tokens/max), 8, 4); ctx.fill();
        text(ctx, C.tokenLabel(m.tokens), x + w, bar + f*.32, f*.82, ink.gold, {align:"right", face:num, weight:700, width:w*.26});
        return;
      }
      text(ctx, String(i+1).padStart(2,"0"), x, mid + fs*.36, fs*.9, i < 3 ? ink.amber : ink.dim, {face:num, weight:800});
      text(ctx, m.label, x + fs*2, mid + fs*.36, fs, ink.ivory, {weight:700, width:w*.4 - fs*2 - 14});
      const bx = x + w*.4, bw = w*.32;
      ctx.fillStyle = "#2f2721"; round(ctx, bx, mid - 5, bw, 10, 5); ctx.fill();
      ctx.fillStyle = vendorColor[m.vendor] || "#c8a27a"; round(ctx, bx, mid - 5, Math.max(4, bw*m.tokens/max), 10, 5); ctx.fill();
      text(ctx, C.tokenLabel(m.tokens), bx + bw + 12, mid + fs*.36, fs*.86, ink.gold, {face:num, weight:700, width:w*.13});
      text(ctx, m.cny == null ? "未计价" : C.yuan(m.cny), x + w, mid + fs*.36, fs*.9, m.cny == null ? ink.dim : "#ffe0a8", {align:"right", face:num, weight:800, width:w*.12});
    });
    return list.length;
  }

  /* 把 canvas 调到 CSS 尺寸 × 设备像素比，再调用绘制函数 */
  function mount(canvas, draw) {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(box.width*dpr); canvas.height = Math.round(box.height*dpr);
    const ctx = canvas.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, box.width, box.height);
    draw(ctx, box.width, box.height);
  }
  return {wave, clock, heat, ring, ringLegend, night, share, projects, models, mount, text, ink, num, cn};
})();
