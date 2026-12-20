/* 年度长图：把 A 面的七首数据音轨、称号揭晓和年度数字拼成一张 1080 宽的竖向 PNG。
   只用汇总数字、工具名和插画，不写项目名、路径、会话标题和模型名。 */
(() => {
  "use strict";
  const C = collection, D = C.data, T = C.totals, n = C.number;
  const W = 1080, M = 64, CW = W - M*2;
  const cn = charts.cn, num = charts.num;
  const display = 'Sleevecut,"STZhongsong","Songti SC",SimSun,serif';
  const numeral = 'Sleevenumber,Sleevecut,"Bahnschrift",sans-serif';
  const $ = id => document.getElementById(id);
  const dialog = $("longshot-dialog"), img = $("longshot-image"), save = $("longshot-save"), status = $("longshot-status");
  let url = null, busy = false;

  function fit(ctx, s, x, y, maxW, size, color, face, weight = 700, align = "left") {
    ctx.font = weight + " " + size + "px " + face;
    const w = ctx.measureText(s).width, k = Math.min(1, maxW / Math.max(1, w));
    ctx.font = weight + " " + Math.floor(size*k) + "px " + face;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y);
    return Math.min(w, maxW);
  }
  function cover(ctx, image, x, y, w, h, fy = .4) {
    if (!image?.naturalWidth) return;
    const k = Math.max(w / image.naturalWidth, h / image.naturalHeight), sw = w / k, sh = h / k;
    ctx.drawImage(image, (image.naturalWidth - sw)/2, (image.naturalHeight - sh)*fy, sw, sh, x, y, w, h);
  }
  function gold(ctx, y, h) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    [[0,"#ed9c39"],[.3,"#fff6c0"],[.55,"#ffbd53"],[.8,"#fff2ae"],[1,"#d68827"]].forEach(([k,c]) => g.addColorStop(k, c));
    return g;
  }
  function plate(ctx, id, name, cx, cy, w) {
    const p = $("crest-" + id); if (!p?.naturalWidth) return;
    const h = w * p.naturalHeight / p.naturalWidth;
    ctx.drawImage(p, cx - w/2, cy - h/2, w, h);
    const fs = Math.min(h*.46, w*.55/name.length);
    ctx.save(); ctx.font = "400 " + fs + "px " + display; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineJoin = "round"; ctx.strokeStyle = "#2a1203"; ctx.lineWidth = Math.max(3, fs*.12); ctx.strokeText(name, cx, cy + h*.03, w*.56);
    ctx.fillStyle = gold(ctx, cy - fs/2, fs); ctx.fillText(name, cx, cy + h*.03, w*.56); ctx.restore();
  }
  function rule(ctx, y, color = "#4a3d33") { ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke(); }
  function panel(ctx, y, h) {
    ctx.fillStyle = "#1c1612"; ctx.strokeStyle = "#4a3d33"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(M, y, CW, h, 22); ctx.fill(); ctx.stroke();
  }

  /* 一首音轨：编号、一句话、大数字、补充、图表、本章称号 */
  function section(ctx, y, i, s) {
    fit(ctx, "TRACK " + String(i).padStart(2,"0") + "  ·  " + s.name, M, y + 34, CW, 26, "#ffad43", num, 800);
    fit(ctx, s.lead, M, y + 96, CW, 40, "#f1dcc0", cn, 700);
    const bigW = fit(ctx, s.big, M - 4, y + 228, CW, 132, gold(ctx, y + 120, 110), numeral, 400);
    if (s.unit) fit(ctx, s.unit, M + bigW + 18, y + 226, CW - bigW - 18, 50, "#ffd18c", cn, 800);
    let yy = y + 292;
    if (s.note) { fit(ctx, s.note, M, yy, CW, 32, "#cbb59b", cn, 600); yy += 36; }
    if (s.chart) {
      yy += 18; panel(ctx, yy, s.h || 330);
      ctx.save(); s.chart(ctx, M + 34, yy + 26, CW - 68, (s.h || 330) - 52); ctx.restore();
      yy += (s.h || 330);
    }
    if (s.stats) {
      yy += 18; panel(ctx, yy, 170);
      const cw = CW / s.stats.length;
      s.stats.forEach(([v, l], k) => {
        fit(ctx, v, M + cw*k + 30, yy + 88, cw - 50, 60, "#ffd18c", numeral, 400);
        fit(ctx, l, M + cw*k + 30, yy + 132, cw - 50, 26, "#cbb59b", cn, 600);
      });
      yy += 170;
    }
    const got = (s.titles || []).map(C.titleById).filter(x => x && x.unlocked);
    if (got.length) {
      yy += 30;
      fit(ctx, "本章点亮", M, yy + 26, 300, 26, "#a8937d", cn, 700);
      yy += 44;
      const tw = Math.min(200, (CW - 16*(got.length - 1)) / got.length), th = tw * 1.25;
      got.forEach((x, k) => {
        const tx = M + k*(tw + 16);
        ctx.save(); ctx.beginPath(); ctx.roundRect(tx, yy, tw, th, 14); ctx.clip(); cover(ctx, $("art-" + x.id), tx, yy, tw, th, .3); ctx.restore();
        ctx.strokeStyle = "#7a5a3a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(tx, yy, tw, th, 14); ctx.stroke();
        fit(ctx, x.name, tx + tw/2, yy + th + 34, tw, 24, "#fff1d7", cn, 800, "center");
        fit(ctx, x.rarityName, tx + tw/2, yy + th + 64, tw, 19, "#ffad43", cn, 700, "center");
      });
      yy += th + 80;
    }
    return yy + 46;
  }

  async function render() {
    const fonts = Promise.all(["Sleevebrush","Sleevecut","Sleevenumber"].map(f => document.fonts.load("96px " + f))).catch(() => {});
    const images = [...document.querySelectorAll('img[id^="art-"],img[id^="crest-"]'), $("sleeve-plate")];
    await Promise.all([fonts, ...images.map(im => im.naturalWidth ? null : im.decode().catch(() => {}))]);
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = 16000;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#14100d"; ctx.fillRect(0, 0, W, canvas.height);

    /* 封面：和报告第一屏一样，用年度最高称号的插画与铭牌 */
    const crown = C.crown, headH = 1320;
    if (crown) cover(ctx, $("art-" + crown.id), 0, 0, W, headH, .22); else cover(ctx, $("sleeve-plate"), 0, 0, W, headH, 0);
    const topFade = ctx.createLinearGradient(0, 0, 0, 260); topFade.addColorStop(0, "#0b0806c0"); topFade.addColorStop(1, "#0b080600");
    ctx.fillStyle = topFade; ctx.fillRect(0, 0, W, 260);
    const fade = ctx.createLinearGradient(0, headH*.5, 0, headH);
    fade.addColorStop(0, "#14100d00"); fade.addColorStop(.55, "#14100dd8"); fade.addColorStop(1, "#14100d"); ctx.fillStyle = fade; ctx.fillRect(0, headH*.5, W, headH*.5 + 2);
    fit(ctx, D.year + "  ·  AI 年度报告", M, 92, CW, 34, "#ffe1a6", num, 800);
    let y = headH - 330;
    if (crown) {
      fit(ctx, "我的年度称号 · " + crown.rarityName, W/2, y, CW, 30, "#ffd18c", cn, 800, "center");
      plate(ctx, crown.id, crown.name, W/2, y + 110, CW*.92);
      fit(ctx, (crown.value + " " + crown.label).trim(), W/2, y + 240, CW, 40, "#fff1d7", cn, 800, "center");
      y += 300;
    } else { fit(ctx, "我和 AI 的 " + D.year, M, y + 200, CW, 84, "#fff1d7", cn, 900); y += 300; }
    panel(ctx, y, 190);
    const head = [[C.tokens ? C.tokenLabel(C.tokens) : n(T.messages), C.tokens ? "Token 总处理量" : "次提问"], [n(T.messages), "次提问"], [n(T.active_days), "个活跃日"]];
    if (!C.tokens) head[1] = [n(T.sessions), "场对话"];
    head.forEach(([v, l], k) => {
      fit(ctx, v, M + CW/3*k + 30, y + 104, CW/3 - 46, 62, "#ffd18c", numeral, 400);
      fit(ctx, l, M + CW/3*k + 30, y + 148, CW/3 - 46, 26, "#cbb59b", cn, 600);
    });
    y += 190 + 80;

    /* 七首数据音轨 */
    const longSession = C.longSession?.msgs || 0;
    const sections = [
      {name:"年度用量", lead:"这一年，我和 AI 一起处理了", big: C.tokens ? C.tokenLabel(C.tokens) : "—", unit: C.tokens ? "Token" : "", note: C.tokens ? C.magnitude(C.tokens) + (C.cachePct != null ? "，" + C.cachePct + "% 是缓存读取" : "") : "这一年的用量没有可核验记录",
        chart: C.tokens ? (ctx, x, yy, w, h) => { charts.ring(ctx, x + h/2, yy + h/2, h/2 - 14);
          charts.ringLegend.forEach(([l, c], k) => { ctx.fillStyle = c; ctx.fillRect(x + h + 40, yy + 60 + k*56, 22, 22); charts.text(ctx, l, x + h + 76, yy + 80 + k*56, 26, "#f1dcc0", {weight:700}); }); } : null,
        titles:["noir","ruby","symphony","cosmos","ivory","echo"], no:2},
      {name:"模型与花费", lead:"今年我用得最多的模型", big: C.topModel ? C.topModel.label : "—", unit:"", no:"03A",
        note: C.topModel ? "处理了 " + Math.round(C.topModel.share*1000)/10 + "% 的 Token · 全年用过 " + C.namedModels.length + " 个模型" : "",
        chart:(ctx, x, yy, w, h) => charts.models(ctx, x, yy, w, h), h: 60 + 52*Math.min(8, C.namedModels.length), titles:[]},
      {name:"模型与花费", lead:"按 API 标价估算，这一年大约要花", big: C.totalCny != null ? C.yuan(C.totalCny) : "—", unit:"", no:"03B",
        note: C.topSpend ? "花得最多的是 " + C.topSpend.label + " " + C.yuan(C.topSpend.cny) + "，缓存省下约 " + C.yuan(C.savedCny) : "",
        titles:["timbre","soulmate","topspend","cost1k","cost10k","cost100k"]},
      {name:"提问火力", lead:"这一年，我问了 AI", big:n(T.messages), unit:"个问题", note: C.day ? "最忙的一天是 " + C.dayLine + "，问了 " + C.dayCount + " 次" : "",
        chart:(ctx, x, yy, w, h) => charts.wave(ctx, x, yy + 20, w, h - 20), titles:["gramophone","cyber","tincan"], no:4},
      {name:"作息时间", lead:"我最常找 AI 的时间", big: C.hour === null ? "—" : C.clock, unit: C.hour === null ? "" : n(C.peakCount) + " 问", note: C.nightPct != null ? "0–6 点的提问占全年 " + C.nightPct + "%" + (C.busyWeekday !== null ? "，最忙的是" + C.weekNames[C.busyWeekday] : "") : "",
        chart:(ctx, x, yy, w, h) => charts.clock(ctx, x + w/2, yy + h/2, h/2 - 26), h:420, titles:["film","nightowl","earlybird","weekend"], no:"05A"},
      {name:"聊得最晚的一次", lead:"最晚的一次，我和 AI 聊到了", big: C.late ? C.late.end_hm : "—", unit:"", note: C.late ? C.md(C.late.day) + " · 全年 " + n(T.night_sessions) + " 场对话到凌晨才结束" : "这一年几乎没有熬夜",
        chart:(ctx, x, yy, w, h) => charts.night(ctx, x, yy, w, h), h:200, titles:["dawn"], no:"05B"},
      {name:"活跃天数", lead:"最长一次，我连续用了", big:n(C.streak), unit:"天", note:"全年有 " + T.active_days + " 天在用 AI，金边圈出的是最长的连续使用",
        chart:(ctx, x, yy, w, h) => charts.heat(ctx, x, yy, w, h), h:220, titles:["aurora","hundred","fullmoon"], no:6},
      {name:"AI 搭档", lead:"这一年我用过的 AI 工具", big:String(C.tools.length), unit:"款", note: C.partner ? "用得最多的是 " + C.partner.name + "，接下了 " + C.partnerPct + "% 的提问" : "",
        chart:(ctx, x, yy, w, h) => charts.share(ctx, x, yy, w, h), h: 70 + 46*C.tools.filter(t => t.msgs > 0).length, titles:["band","partner"], no:7},
      {name:"项目", lead:"AI 参与过的项目", big:n(T.projects), unit:"个", note:"",
        stats:[[n(C.mainProject?.msgs || 0), "单个项目最多提问"], [(C.mainProject?.days || 0) + " 天", "投入最多的项目做了"], [n(longSession), "最长一场对话的提问"]],
        titles:["matrix","label","anthem","saga"], no:8}
    ];
    sections.forEach(s => { y = section(ctx, y, s.no, s); rule(ctx, y - 24); y += 40; });

    /* 称号揭晓 */
    fit(ctx, "09  ·  年度称号", M, y + 34, CW, 26, "#ffad43", num, 800);
    fit(ctx, "这一年，我点亮了 " + C.unlockedTitles.length + " / " + C.titles.length + " 枚称号", M, y + 100, CW, 44, "#fff1d7", cn, 800);
    y += 140;
    if (C.crown) {
      const x = C.crown, ch = 760;
      ctx.save(); ctx.beginPath(); ctx.roundRect(M, y, CW, ch, 26); ctx.clip();
      cover(ctx, $("art-" + x.id), M, y, CW, ch, .25);
      const g = ctx.createLinearGradient(0, y + ch*.45, 0, y + ch); g.addColorStop(0, "#0b080600"); g.addColorStop(1, "#0b0806f0"); ctx.fillStyle = g; ctx.fillRect(M, y, CW, ch);
      ctx.restore();
      ctx.strokeStyle = "#c9a15a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(M, y, CW, ch, 26); ctx.stroke();
      fit(ctx, "年度最高称号 · " + x.rarityName, W/2, y + 54, CW, 26, "#ffe1a6", cn, 800, "center");
      plate(ctx, x.id, x.name, W/2, y + ch - 210, CW*.86);
      fit(ctx, (x.value + " " + x.label).trim(), W/2, y + ch - 92, CW - 80, 40, "#ffd18c", cn, 800, "center");
      if (x.note) fit(ctx, x.note, W/2, y + ch - 44, CW - 80, 28, "#e9d6bf", cn, 600, "center");
      y += ch + 50;
    }
    const rest = C.unlockedTitles.filter(x => x !== C.crown).sort((a,b) => b.rank - a.rank);
    const cols = 4, gap = 18, tw = (CW - gap*(cols - 1)) / cols, th = tw * 1.33;
    rest.forEach((x, k) => {
      const tx = M + (k % cols)*(tw + gap), ty = y + Math.floor(k / cols)*(th + 96);
      ctx.save(); ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 14); ctx.clip(); cover(ctx, $("art-" + x.id), tx, ty, tw, th, .3); ctx.restore();
      ctx.strokeStyle = {legend:"#e3b5ff", epic:"#ffc94d", rare:"#8fc4ff", common:"#b07a4a"}[x.rarity]; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 14); ctx.stroke();
      fit(ctx, x.name, tx + tw/2, ty + th + 36, tw, 25, "#fff1d7", cn, 800, "center");
      fit(ctx, x.rarityName + " · " + (x.value + " " + x.label).trim(), tx + tw/2, ty + th + 66, tw, 18, "#bfa98f", cn, 600, "center");
    });
    y += Math.ceil(rest.length / cols) * (th + 96) + 30;
    const locked = C.titles.length - C.unlockedTitles.length;
    if (locked) { fit(ctx, "还有 " + locked + " 枚等着明年点亮" + (C.nearTitles[0] ? "，离「" + C.nearTitles[0].name + "」只差一点" : ""), W/2, y + 20, CW, 30, "#a8937d", cn, 700, "center"); y += 60; }

    /* 结尾 */
    y += 40; rule(ctx, y, "#6b4f33"); y += 70;
    fit(ctx, D.year + " AI 年度报告", M, y, CW*.6, 34, "#ffad43", cn, 800);
    fit(ctx, "截至 " + String(D.as_of || D.generated_at || "").slice(0, 10), W - M, y, CW*.4, 26, "#a8937d", num, 600, "right");
    y += 46;
    fit(ctx, "Token 为输入加输出的总处理量，含缓存读取，不等同于费用或原创字数。", M, y, CW, 22, "#7f6d5c", cn, 500);
    y += 60;

    const out = document.createElement("canvas"); out.width = W; out.height = Math.ceil(y);
    out.getContext("2d").drawImage(canvas, 0, 0);
    return out;
  }

  async function open() {
    if (!dialog.open) dialog.showModal();
    if (url || busy) return;
    busy = true; status.hidden = false; status.textContent = "正在拼版，大约需要几秒…"; save.disabled = true;
    try {
      const canvas = await render();
      const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
      url = URL.createObjectURL(blob);
      img.src = url; status.hidden = true; save.disabled = false;
      $("longshot-size").textContent = canvas.width + " × " + canvas.height + " · " + (blob.size/1048576).toFixed(1) + " MB";
    } catch (e) {
      status.textContent = "长图生成失败，请用 Chrome、Edge 或 Safari 打开后重试。";
    }
    busy = false;
  }
  $("longshot-open").addEventListener("click", open);
  document.addEventListener("open-longshot", open);
  save.addEventListener("click", () => {
    if (!url) return;
    const a = document.createElement("a"); a.href = url; a.download = "AI年度长图-" + D.year + ".png";
    document.body.append(a); a.click(); a.remove();
  });
})();
