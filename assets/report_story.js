/* 首页 + A 面年度故事。
   首页（#home）是一张可滚动的年度总览：称号主视觉、关键数字、亮点卡片、十个章节入口、称号收藏和数据明细入口。
   点「查看年度报告」进入整屏翻页的故事（#page-N）。故事页随时可以回首页、开目录跳章、自动播放。 */
const story = (() => {
  "use strict";
  const C = collection, D = C.data, T = C.totals;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const n = C.number;
  const em = (v, count) => '<em' + (count ? ' data-count' : '') + '>' + esc(v) + '</em>';
  const art = id => document.getElementById("art-" + id)?.src || "";
  const crest = id => document.getElementById("crest-" + id)?.src || "";
  const monthNames = ["一月","二月","三月","四月","五月","六月","七月","八月","九月","十月","十一月","十二月"];
  const nightSessions = (D.sessions || []).filter(s => s.msgs && s.end_hm && parseInt(s.end_hm, 10) < 6);
  const after3 = nightSessions.filter(s => parseInt(s.end_hm, 10) >= 3).length;
  const firstTool = C.firstDay?.tools?.[0];
  const peakMonth = (D.monthly || []).slice().sort((a,b) => b.msgs - a.msgs)[0];
  const pct = v => Math.round(v * 1000) / 10 + "%";

  /* ---------- 称号卡：专属插画 + 配套铭牌 ---------- */
  function card(x, size) {
    const node = document.createElement(x.unlocked ? "button" : "div");
    node.className = "tcard" + (size ? " " + size : "");
    node.dataset.rarity = x.rarity; node.dataset.state = x.unlocked ? "on" : "off";
    if (x.unlocked) { node.type = "button"; node.dataset.theme = x.id; node.setAttribute("aria-label", x.name + "，" + x.rarityName + "，做成海报"); }
    else node.setAttribute("aria-label", x.name + "，未点亮，" + x.cond);
    const stat = x.unlocked ? (x.value + " " + x.label).trim()
      : x.have == null || x.binary || x.persona ? "尚未达成" : C.titleFormat(x, x.have) + " / " + C.titleFormat(x, x.need);
    node.innerHTML =
      '<span class="tcard-art"><img alt="" loading="lazy" src="' + art(x.id) + '">' + (x.unlocked ? "" : '<i class="tcard-lock" aria-hidden="true"></i>') + '</span>' +
      '<span class="tcard-plate" style="--plate:url(' + crest(x.id) + ')"><b>' + esc(x.name) + '</b></span>' +
      '<span class="tcard-meta"><span class="tcard-rarity">' + x.rarityName + '</span><span class="tcard-cond">' + esc(x.cond) + '</span></span>' +
      (x.unlocked || x.have == null || x.binary || x.persona ? '<span class="tcard-stat">' + esc(stat) + '</span>'
        : '<span class="tcard-progress"><i style="--p:' + (x.progress*100).toFixed(1) + '%"></i><small>' + esc(stat) + '</small></span>');
    return node;
  }

  /* ---------- 称号和数据同页：阶梯（同一指标的几档门槛）+ 徽章（单项成就） ---------- */
  const fmt = (x, v) => C.titleFormat(x, v);
  const tag = (x, cls, inner, style) => x.unlocked
    ? '<button type="button" class="' + cls + '" data-theme="' + x.id + '" data-state="on" data-rarity="' + x.rarity + '"' + (style ? ' style="' + style + '"' : "") + ' aria-label="' + esc(x.name) + '，已点亮，做成海报">' + inner + '</button>'
    : '<div class="' + cls + '" data-state="off" data-rarity="' + x.rarity + '"' + (style ? ' style="' + style + '"' : "") + ' aria-label="' + esc(x.name) + '，未点亮，' + esc(x.cond) + '">' + inner + '</div>';
  function ladder(spec) {
    const list = spec.ids.map(C.titleById).filter(Boolean); if (!list.length) return "";
    const have = list[0].have, n = list.length;
    // 节点等距排开；两档之间按对数插值，量级跨度很大时位置也读得懂
    let pos = 0;
    if (have != null) for (let k = 0; k < n; k++) {
      const lo = k ? list[k-1].need : 0, hi = list[k].need;
      if (have >= hi) { pos = k + 1; continue; }
      pos = k + Math.max(0, Math.min(1, k ? Math.log(have/lo)/Math.log(hi/lo) : have/hi)); break;
    }
    const at = k => (k / n * 100).toFixed(2) + "%";
    const next = list.find(x => !x.unlocked);
    const goal = have == null ? "暂无可核对的数据" : next ? "距「" + esc(next.name) + "」还差 <b>" + esc(fmt(next, next.need - have)) + "</b>" : "这一档已全部点亮";
    return '<div class="tladder" style="--n:' + n + '"><div class="tladder-head"><span>称号阶梯 · ' + esc(spec.label) + '</span><em>' + goal + '</em></div>' +
      '<div class="tladder-track"><i class="tladder-fill" style="--p:' + at(pos) + '"></i>' +
      (have != null ? '<span class="tladder-you" style="left:' + at(pos) + '"><span class="tladder-pill"><small>你在这里</small><b>' + esc(fmt(list[0], have)) + '</b></span></span>' : "") +
      list.map((x, k) => tag(x, "tnode" + (x === next ? " is-next" : ""),
        '<span class="tnode-art"><img alt="" loading="lazy" src="' + art(x.id) + '"></span>' +
        '<span class="tnode-plate" style="--plate:url(' + crest(x.id) + ')"><b>' + esc(x.name) + '</b></span>' +
        '<small class="tnode-need">' + esc(fmt(x, x.need)) + '</small>', "left:" + at(k + 1))).join("") + '</div></div>';
  }
  function badge(id) {
    const x = C.titleById(id); if (!x) return "";
    const stat = x.unlocked ? (x.value + " " + x.label).trim() : x.cond;
    const bar = !x.unlocked && x.have != null && !x.binary && !x.persona
      ? '<span class="tbadge-bar"><i style="--p:' + (x.progress*100).toFixed(1) + '%"></i></span><small class="tbadge-num">' + esc(fmt(x, x.have)) + ' / ' + esc(fmt(x, x.need)) + '</small>' : "";
    return tag(x, "tbadge",
      '<span class="tbadge-art"><img alt="" loading="lazy" src="' + art(x.id) + '">' + (x.unlocked ? "" : '<i class="tcard-lock" aria-hidden="true"></i>') + '</span>' +
      '<span class="tbadge-body"><span class="tbadge-plate" style="--plate:url(' + crest(x.id) + ')"><b>' + esc(x.name) + '</b></span>' +
      '<span class="tbadge-meta"><span class="tbadge-rar">' + x.rarityName + '</span><span class="tbadge-stat">' + esc(stat) + '</span></span>' + bar + '</span>' +
      (x.unlocked ? '<span class="tbadge-tag" aria-hidden="true">已点亮 · 做海报 ↗</span>' : '<span class="tbadge-tag off" aria-hidden="true">未点亮</span>'));
  }
  const zone = o => o.ladder || o.badges?.length
    ? '<div class="tzone">' + (o.ladder ? ladder(o.ladder) : "") + (o.badges?.length ? '<div class="tbadges">' + o.badges.map(badge).join("") + '</div>' : "") + '</div>' : "";
  const pageTitles = o => [...(o.ladder?.ids || []), ...(o.badges || [])];

  /* ---------- 页面构造：单栏居中，每章一张专属场景背景 ---------- */
  const facts = list => list && list.length ? '<dl class="page-facts">' + list.map(([v,l]) => '<div><dd>' + esc(v) + '</dd><dt>' + esc(l) + '</dt></div>').join("") + '</dl>' : "";
  const detail = d => d ? '<a class="page-detail" href="' + d[0] + '">查看' + esc(d[1]) + ' ↗</a>' : "";
  const kick = (ch, sub) => '<p class="page-kicker">' + String(ch.no).padStart(2,"0") + ' · ' + esc(ch.name) + (sub ? ' · ' + esc(sub) : "") + '</p>';
  const backdrop = name => '<div class="page-bg" data-bg="' + name + '" style="--bg:var(--bg-' + name + ')" aria-hidden="true"></div>';
  function hero(o) {
    return {kind:"hero", titles:pageTitles(o), bg:o.bg, html: ch => backdrop(o.bg || ch.bg) +
      '<div class="page-copy">' + kick(ch, o.kicker) + (o.lead ? '<p class="page-lead">' + o.lead + '</p>' : "") +
      '<p class="page-big">' + o.big + '</p>' + (o.sub ? '<p class="page-sub">' + o.sub + '</p>' : "") + facts(o.facts) + '</div>' + zone(o) + detail(o.detail)};
  }
  function chart(o) {
    return {kind:"chart", chart:o.chart, titles:pageTitles(o), bg:o.bg, html: ch => backdrop(o.bg || ch.bg) +
      '<header class="page-copy">' + kick(ch, o.kicker) + '<h3 class="page-head">' + o.head + '</h3>' + (o.sub ? '<p class="page-sub">' + o.sub + '</p>' : "") + '</header>' +
      '<div class="chart-box" data-chart="' + o.chart + '"><canvas aria-hidden="true"></canvas>' +
      (o.chart === "ring" ? '<ul class="chart-legend">' + charts.ringLegend.map(([l,c]) => '<li style="--c:' + c + '">' + l + '</li>').join("") + '</ul>' : "") + '</div>' +
      (o.facts?.length || o.detail || o.badges?.length ? '<footer class="page-foot">' + facts(o.facts) + (o.badges?.length ? '<div class="tbadges">' + o.badges.map(badge).join("") + '</div>' : "") + detail(o.detail) + '</footer>' : "")};
  }

  /* ---------- 十个章节 ---------- */
  const lit = C.unlockedTitles.length, all = C.titles.length;
  const crown = C.crown;
  const wall = C.titles.slice().sort((a,b) => (b.unlocked - a.unlocked) || (b.rank - a.rank));
  const hourEnd = C.hour === null ? "" : C.clock.slice(0,3) + "59";
  const daypart = h => h < 5 ? "深夜" : h < 9 ? "清早" : h < 12 ? "上午" : h < 14 ? "中午" : h < 18 ? "下午" : "晚上";
  const toolsOf = m => m.tools.slice(0,2).map(t => t.tool);
  const chapters = [
    {id:"intro", name:"开场", bg:"intro", teaser:[n(T.sessions), "场对话"], pages:[hero({
      lead: D.year + " 年，你和 AI 一共聊了", big: em(n(T.sessions), 1) + "<small>场</small>",
      sub: (C.firstDay ? "第一场是 " + C.md(C.firstDay.d) + (firstTool ? "，那天你打开的是 " + esc(firstTool) : "") + "。" : "") + "接下来，看看这一年你们一起做了些什么。",
      facts: [[n(T.messages), "次提问"], [n(T.active_days), "天在用 AI"], [n(T.projects), "个项目"]], detail:["#calendar","全年日历"]})]},
    {id:"volume", name:"年度用量", bg:"volume", teaser:[C.tokens ? C.tokenLabel(C.tokens) : "—", "Token"], pages:[
      hero({lead: C.tokens ? "这一年，你和 AI 一起处理了" : "这一年的 Token 用量", big: C.tokens ? em(C.tokenLabel(C.tokens), 1) + "<small>Token</small>" : em("未记录"),
        sub: C.tokens ? C.magnitude(C.tokens) + "的文字量。" : "部分工具只留下了对话记录，没有可核对的用量数据。",
        ladder:{ids:["noir","ruby","symphony","cosmos"], label:"年度 Token"}, badges:["ivory"], detail:["#numbers","用量明细"]}),
      ...(C.tokens ? [chart({chart:"ring", head:"其中 " + em((C.cachePct ?? 0) + "%") + " 是缓存读取",
        sub:"对话越长，AI 每回一句都要把前文重新读一遍。这部分走缓存，单价很低，所以总量看着惊人，花的钱并没有那么多。",
        facts:[[C.tokenLabel(T.tokens_in), "输入"], [C.tokenLabel(T.tokens_out), "输出"], [C.tokenLabel(Math.round(T.tokens / (T.usage_days || 1))), "每天平均"]], badges:["echo"]})] : [])]},
    {id:"models", name:"模型与花费", bg:"models", teaser:[C.totalCny != null ? C.yuan(C.totalCny) : "—", "按 API 标价估算"], pages:[
      hero({lead:"这一年你用得最多的模型是", big: C.topModel ? '<span class="page-model">' + esc(C.topModel.label) + '</span>' : em("—"),
        sub: C.topModel ? "它处理了你 " + pct(C.topModel.share) + " 的 Token，共 " + C.tokenLabel(C.topModel.tokens) + "，主要用在 " + esc(toolsOf(C.topModel).join(" 和 ")) + " 里。" : "",
        facts: [[C.topModel ? n(C.topModel.replies) : "—", "次回复来自它"], [n(C.namedModels.length), "个模型用过"]], badges:["soulmate"], detail:["#models","全部模型"]}),
      chart({chart:"models", head:"你的模型排行榜", sub:"按 Token 用量排序，右边是按 API 标价折算的费用。" + (C.modelsApprox ? "旧数据按每场对话的主模型近似统计。" : ""), badges:["timbre"], detail:["#models","每个工具用了哪些模型"]}),
      hero({bg:"cost", lead:"如果全部按 API 标价付费，这一年大约要花", big: C.totalCny != null ? em(C.yuan(C.totalCny), 1) : em("—"),
        sub: (C.topSpend ? "花得最多的是 " + esc(C.topSpend.label) + "，约 " + C.yuan(C.topSpend.cny) + "；缓存帮你省下了约 " + C.yuan(C.savedCny) + "。" : "") +
          "这是按公开价目表的估算，用订阅或套餐的话，实际付的钱会少很多。",
        ladder:{ids:["cost1k","cost10k","cost100k"], label:"全年估算费用"}, badges:["topspend"], detail:["#models","计价方法"]})]},
    {id:"asks", name:"提问火力", bg:"asks", teaser:[n(T.messages), "次提问"], pages:[
      hero({lead:"这一年，你一共问了 AI", big: em(n(T.messages), 1) + "<small>个问题</small>",
        sub: (peakMonth ? monthNames[Number(peakMonth.m.slice(5)) - 1] + "最忙，问了 " + n(peakMonth.msgs) + " 次。" : "") +
          (C.longSession ? "最长的一场对话，你连着问了 " + n(C.longSession.msgs) + " 次。" : ""),
        ladder:{ids:["gramophone","tincan"], label:"全年提问"}, badges:["saga"], detail:["#calendar","每日明细"]}),
      chart({chart:"wave", head:"最忙的一天，你问了 " + em(n(C.dayCount || 0)) + " 次",
        sub: C.day ? "那天是 " + C.dayLine + (C.day.first && C.day.last ? "，从 " + C.day.first + " 一直问到 " + C.day.last : "") + "。图里每根线是一天，最高的那根就是它。" : "图里每根线是一天。",
        badges:["cyber"]})]},
    {id:"clock", name:"作息时间", bg:"clock", teaser:[C.clock, "最常提问的时间"], pages:[
      hero({lead: C.hour === null ? "提问时间" : "你最常找 AI 的时间，是" + daypart(C.hour), big: C.hour === null ? em("—") : em(C.clock),
        sub: (C.hour !== null ? C.clock + "–" + hourEnd + " 这一个小时里，你一共问了 " + n(C.peakCount) + " 次。" : "") + (C.busyWeekday !== null ? "一周七天，" + C.weekNames[C.busyWeekday] + "问得最多。" : ""),
        badges:["film","earlybird","weekend"], detail:["#rhythm","24 小时分布"]}),
      chart({chart:"clock", head:"你的 24 小时", sub:"每根线代表一个小时，越长问得越多。蓝色是凌晨 0–6 点" + (C.nightPct != null ? "，占了全年提问的 " + C.nightPct + "%" : "") + "。",
        badges:["nightowl"]}),
      chart({chart:"night", head: C.late ? "最晚的一次，你和 AI 聊到了 " + em(C.late.end_hm) : "这一年，你几乎没熬过夜",
        sub: C.late ? "那是 " + C.md(C.late.day) + "，用的是 " + esc(C.late.tool_name) + "。图里每个点是一场凌晨才结束的对话。" : "",
        facts: C.late ? [[n(nightSessions.length), "场凌晨才结束"], [n(after3), "场过了 3 点"]] : [], badges:["dawn"], detail:["#night","凌晨的对话"]})]},
    {id:"pulse", name:"活跃天数", bg:"pulse", teaser:[n(C.streak > 1 ? C.streak : T.active_days) + " 天", C.streak > 1 ? "最长连续使用" : "用过 AI 的日子"], pages:[
      hero({lead:"这一年，你用 AI 的日子一共有", big: em(n(T.active_days), 1) + "<small>天</small>",
        sub: (C.busiestMonth ? monthNames[C.busiestMonth - 1] + "用得最勤。" : "") + (T.usage_days ? "其中 " + T.usage_days + " 天留有完整的用量记录。" : ""),
        ladder:{ids:["aurora","hundred"], label:"活跃天数"}, detail:["#daily","活跃日历"]}),
      chart({chart:"heat", head: C.streak > 1 ? "最长连续 " + em(n(C.streak)) + " 天，一天没停" : "一年 " + (new Date(D.year,1,29).getMonth() === 1 ? 366 : 365) + " 天，你用了 " + em(n(T.active_days)) + " 天",
        sub:(C.streakStart && C.streak > 1 ? "从 " + C.md(C.streakStart) + " 到 " + C.md(C.streakEnd) + "。" : "") + "格子越亮，那天问得越多" + (C.streak > 1 ? "，金边圈出的就是这 " + C.streak + " 天" : "") + "。",
        badges:["fullmoon"]})]},
    {id:"band", name:"AI 搭档", bg:"band", teaser:[C.partner ? C.partner.name : C.tools.length + " 款", C.partner ? "用得最多" : "AI 工具"], pages:[
      hero({lead:"这一年，你用过的 AI 工具有", big: em(C.tools.length) + "<small>款</small>",
        sub: C.partner ? "用得最多的是 " + esc(C.partner.name) + "，" + n(C.partner.msgs) + " 个问题交给了它。" : "",
        badges:["band"], detail:["#tools","工具时间线"]}),
      chart({chart:"share", head: C.partner ? esc(C.partner.name) + " 接下了 " + em(C.partnerPct + "%") + " 的提问" : "每款工具分到的提问", sub:"按提问次数排序。", badges:["partner"]})]},
    {id:"works", name:"项目", bg:"works", teaser:[n(T.projects) + " 个", "AI 参与的项目"], pages:[
      hero({lead:"这一年，AI 参与了你的", big: em(n(T.projects), 1) + "<small>个项目</small>",
        sub: C.mainProject ? "投入最多的是 " + esc(C.mainProject.name) + "，前后做了 " + C.mainProject.days + " 天。" : "",
        ladder:{ids:["matrix","label"], label:"项目数"}, detail:["#projects","项目明细"]}),
      chart({chart:"projects", head: C.mainProject ? "光是 " + esc(C.mainProject.name) + "，你就问了 " + em(n(C.mainProject.msgs)) + " 次" : "提问最多的五个项目", sub:"提问最多的五个项目。", badges:["anthem"]})]},
    {id:"reveal", name:"年度称号", bg:"reveal", teaser:[lit + " / " + all, "枚称号已点亮"],
      pages:[{kind:"crown"}, {kind:"wall"}]},
    {id:"outro", name:"保存分享", bg:"outro", teaser:["长图 · 海报", "发给朋友看看"], pages:[{kind:"outro"}]}
  ];
  chapters.forEach((ch, i) => { ch.no = i + 1; ch.titles = ch.pages.flatMap(p => p.titles || []); });

  /* ---------- 特殊页 ---------- */
  function crownHtml(ch) {
    return backdrop("reveal") + '<div class="crown-stage"><div class="crown-card"></div><div class="crown-copy">' + kick(ch) +
      '<h3 class="page-head">这一年，你点亮了 ' + em(lit) + ' / ' + all + ' 枚称号</h3>' +
      '<p class="page-sub">' + (crown ? "最稀有、也最难拿的一枚，是「" + esc(crown.name) + "」。" : "继续和 AI 一起开工，第一枚称号就在前面。") + '</p>' +
      '<div class="rarity-bank"></div><div class="reveal-near"></div></div></div>';
  }
  function crownAfter(page) {
    if (crown) page.querySelector(".crown-card").append(card(crown, "is-crown"));
    const bank = page.querySelector(".rarity-bank");
    for (const r of ["legend","epic","rare","common"]) {
      const list = C.titles.filter(x => x.rarity === r);
      bank.insertAdjacentHTML("beforeend", '<span class="rarity-chip" data-rarity="' + r + '"><i></i><b>' + C.rarity[r].name + '</b><span>' + list.filter(x => x.unlocked).length + '/' + list.length + '</span></span>');
    }
    if (C.nearTitles.length) page.querySelector(".reveal-near").innerHTML = '<h4>差一点就点亮</h4>' + C.nearTitles.map(x =>
      '<div class="near-row"><b>' + esc(x.name) + '</b><span>' + esc(x.cond) + '</span><i style="--p:' + (x.progress*100).toFixed(1) + '%"></i><em>' + esc(C.titleFormat(x, x.have)) + ' / ' + esc(C.titleFormat(x, x.need)) + '</em></div>').join("");
  }
  /* 称号墙：29 枚放在一页。网格只放插画和铭牌；悬停、聚焦或点一下，下方详情栏显示条件、成绩或进度，
     已点亮的可以在详情栏里直接做海报。上方按「全部 / 已点亮 / 未点亮」筛选。 */
  function wallHtml(ch) {
    return backdrop("reveal") + '<header class="wall-head">' + kick(ch, "称号墙") +
      '<h3 class="page-head">' + all + ' 枚称号，你点亮了 ' + em(lit) + ' 枚</h3>' +
      '<div class="wall-filter" role="group" aria-label="筛选称号"><button type="button" data-f="all" aria-pressed="true">全部 ' + all + '</button>' +
      '<button type="button" data-f="on" aria-pressed="false">已点亮 ' + lit + '</button><button type="button" data-f="off" aria-pressed="false">未点亮 ' + (all - lit) + '</button></div></header>' +
      '<div class="wall-grid" data-f="all"></div><div class="wall-detail" aria-live="polite"></div>';
  }
  function wallAfter(page) {
    const grid = page.querySelector(".wall-grid"), info = page.querySelector(".wall-detail");
    grid.innerHTML = wall.map((x, k) =>
      '<button type="button" class="wcell" style="--i:' + k + '" data-id="' + x.id + '" data-state="' + (x.unlocked ? "on" : "off") + '" data-rarity="' + x.rarity + '" aria-label="' + esc(x.name) + '，' + x.rarityName + '，' + (x.unlocked ? "已点亮" : "未点亮") + '">' +
      '<span class="wcell-art"><img alt="" loading="lazy" src="' + art(x.id) + '">' + (x.unlocked ? "" : '<i class="tcard-lock" aria-hidden="true"></i>') + '</span>' +
      '<span class="wcell-plate" style="--plate:url(' + crest(x.id) + ')"><b>' + esc(x.name) + '</b></span></button>').join("");
    function show(x) {
      for (const c of grid.children) c.classList.toggle("sel", c.dataset.id === x.id);
      const stat = x.unlocked ? (x.value + " " + x.label).trim() : x.cond;
      const extra = x.unlocked ? '<span class="wd-cond">点亮条件：' + esc(x.cond) + '</span>'
        : x.have != null && !x.binary && !x.persona ? '<span class="wd-prog"><span class="tbadge-bar"><i style="--p:' + (x.progress*100).toFixed(1) + '%"></i></span><small>' + esc(fmt(x, x.have)) + ' / ' + esc(fmt(x, x.need)) + '</small></span>'
        : '<span class="wd-cond">今年还没达成</span>';
      info.dataset.rarity = x.rarity; info.dataset.state = x.unlocked ? "on" : "off";
      info.innerHTML = '<span class="wd-art"><img alt="" src="' + art(x.id) + '"></span><span class="wd-body"><span class="wd-top"><b>' + esc(x.name) + '</b>' +
        '<span class="wd-rar">' + x.rarityName + '</span><span class="wd-state">' + (x.unlocked ? "已点亮" : "未点亮") + '</span></span>' +
        '<span class="wd-stat">' + esc(stat) + '</span>' + extra + '</span>' +
        (x.unlocked ? '<button type="button" class="wd-go" data-theme="' + x.id + '">做成海报 ↗</button>' : "");
    }
    const pick = e => { const c = e.target.closest(".wcell"); if (c && !c.classList.contains("sel")) show(C.titleById(c.dataset.id)); };
    grid.addEventListener("pointerover", pick); grid.addEventListener("focusin", pick); grid.addEventListener("click", pick);
    page.querySelector(".wall-filter").addEventListener("click", e => {
      const b = e.target.closest("button[data-f]"); if (!b) return;
      for (const x of b.parentNode.children) x.setAttribute("aria-pressed", String(x === b));
      grid.dataset.f = b.dataset.f;
      const first = grid.querySelector(b.dataset.f === "all" ? ".wcell" : '.wcell[data-state="' + b.dataset.f + '"]');
      if (first && !grid.querySelector(".wcell.sel:not([hidden])")?.matches(b.dataset.f === "all" ? "*" : '[data-state="' + b.dataset.f + '"]')) show(C.titleById(first.dataset.id));
    });
    show(crown || wall[0]);
  }
  function outroHtml(ch) {
    return backdrop("outro") + '<div class="outro">' + kick(ch) + '<h3 class="page-head">这就是你和 AI 的 ' + esc(D.year) + ' 年</h3><p class="page-sub">' + (C.tokens ? C.tokenLabel(C.tokens) + " Token、" : "") + n(T.messages) + " 个问题、" + lit + " 枚称号。存一张长图或海报，发给朋友看看。</p>" +
      '<div class="outro-actions"><button type="button" class="outro-card hot" data-action="longshot"><i aria-hidden="true">▤</i><b>生成年度长图</b><span>年度数字、各章亮点和全部称号，拼成一张竖图</span></button>' +
      '<a class="outro-card" href="#studio" data-action="poster"><i aria-hidden="true">◫</i><b>做一张朋友圈海报</b><span>' + (crown ? "默认用「" + esc(crown.name) + "」，也能换成其他已点亮的称号" : "可选年度海报或已点亮的称号") + '</span></a>' +
      '<a class="outro-card" href="#calendar"><i aria-hidden="true">≡</i><b>查看数据明细</b><span>日历、用量对账、模型花费、项目明细</span></a>' +
      '<a class="outro-card" href="#home"><i aria-hidden="true">⌂</i><b>回到首页</b><span>看总览，或者挑一章重看</span></a></div></div>';
  }

  /* ---------- 渲染全部页面 ---------- */
  const stage = $("storyStage"), dots = $("storyDots"), menu = $("storyMenu");
  const pages = [];
  const trackCard = (ch, el) => '<' + el + ' class="track-card" href="#page-' + ch.id + '" data-chapter="' + ch.id + '">' +
    '<span class="track-art" data-bg="' + ch.bg + '" style="--bg:var(--bg-' + ch.bg + ')"></span>' +
    (ch.titles.length ? '<span class="track-lit" title="本章称号">★ ' + ch.titles.filter(id => C.titleById(id)?.unlocked).length + ' / ' + ch.titles.length + '</span>' : "") +
    '<span class="track-no">' + String(ch.no).padStart(2,"0") + '</span><b class="track-name">' + esc(ch.name) + '</b>' +
    '<span class="track-teaser"><em>' + esc(ch.teaser[0]) + '</em><small>' + esc(ch.teaser[1]) + '</small></span>' +
    '<span class="track-pages">' + ch.pages.length + ' 页</span></' + el + '>';
  chapters.forEach((ch, ci) => {
    ch.first = pages.length;
    ch.pages.forEach((p, pi) => {
      const node = document.createElement("article");
      node.className = "page page-" + p.kind; node.hidden = true;
      node.setAttribute("aria-label", ch.name + (ch.pages.length > 1 ? " · 第 " + (pi+1) + " 页" : ""));
      node.innerHTML = p.kind === "crown" ? crownHtml(ch) : p.kind === "wall" ? wallHtml(ch) : p.kind === "outro" ? outroHtml(ch) : p.html(ch);
      if (p.after) p.after(node, ch);
      if (p.kind === "crown") crownAfter(node);
      if (p.kind === "wall") wallAfter(node);
      stage.append(node);
      pages.push({node, ch, ci, pi, kind:p.kind});
    });
    const dot = document.createElement("a");
    dot.href = "#page-" + ch.first; dot.title = String(ch.no).padStart(2,"0") + " " + ch.name; dot.setAttribute("aria-label", "第 " + ch.no + " 首 · " + ch.name);
    dot.innerHTML = '<span>' + esc(ch.name) + '</span>';
    dots.append(dot);
  });
  menu.querySelector(".menu-tracks").innerHTML = chapters.map(ch => trackCard(ch, "a")).join("");
  const named = {wall: chapters.find(c => c.id === "reveal").first + 1, cost: chapters.find(c => c.id === "models").first + 2};
  for (const ch of chapters) named[ch.id] = ch.first;

  /* ---------- 图表 ---------- */
  function drawChart(box) {
    const canvas = box.querySelector("canvas"); if (!canvas) return;
    charts.mount(canvas, (ctx, w, h) => {
      switch (box.dataset.chart) {
        case "wave": charts.wave(ctx, 4, 30, w - 8, h - 34); break;
        case "clock": charts.clock(ctx, w/2, h/2, Math.min(w, h)/2 - 30); break;
        case "heat": charts.heat(ctx, 0, Math.max(6, (h - w/53*7)/2), w, Math.min(h - 12, w/53*7)); break;
        case "ring": charts.ring(ctx, w/2, h/2, Math.min(w, h)/2 - 34); break;
        case "night": charts.night(ctx, 10, 20, w - 20, h - 30); break;
        case "share": charts.share(ctx, 0, 8, w, h - 16); break;
        case "projects": charts.projects(ctx, 0, 8, w, h - 16, false); break;
        case "models": charts.models(ctx, 0, 6, w, h - 12); break;
      }
    });
  }

  /* ---------- 翻页 ---------- */
  let index = -1;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function countUp(node) {
    if (reduced) return;
    for (const el of node.querySelectorAll("em[data-count]")) {
      const target = el.dataset.finalValue ||= el.textContent, digits = target.match(/[\d,.]+/); if (!digits) continue;
      const end = parseFloat(digits[0].replace(/,/g, "")), decimals = (digits[0].split(".")[1] || "").length, t0 = performance.now();
      cancelAnimationFrame(el.animationFrame);
      const step = now => {
        const k = Math.min(1, (now - t0)/900), e = 1 - Math.pow(1 - k, 3);
        el.textContent = target.replace(digits[0], (end*e).toLocaleString("zh-CN", {minimumFractionDigits:decimals, maximumFractionDigits:decimals}));
        if (k < 1 && !node.hidden) el.animationFrame = requestAnimationFrame(step); else el.textContent = target;
      };
      el.animationFrame = requestAnimationFrame(step);
    }
  }
  const last = () => pages.length - 1;
  function go(i, opt = {}) {
    i = Math.max(0, Math.min(last(), i));
    if (i === index && !opt.force) { closeMenu(); return; }
    const dir = i >= index ? "next" : "prev", old = pages[index];
    index = i;
    stage.dataset.index = String(i);
    const cur = pages[i];
    if (old && old !== cur) { old.node.hidden = true; old.node.classList.remove("on","from-next","from-prev"); }
    cur.node.hidden = false; cur.node.scrollTop = 0;
    cur.node.classList.remove("from-next","from-prev"); void cur.node.offsetWidth;
    cur.node.classList.add("on", "from-" + dir);
    cur.node.querySelectorAll(".chart-box").forEach(drawChart);
    countUp(cur.node);
    // 进度：章节条显示第几章，当前那章里显示翻到第几页
    [...dots.children].forEach((d, k) => {
      const ch = chapters[k];
      d.classList.toggle("done", k < cur.ci); d.classList.toggle("on", k === cur.ci);
      d.style.setProperty("--p", k === cur.ci ? ((cur.pi + 1) / ch.pages.length * 100) + "%" : "0%");
      d.toggleAttribute("aria-current", k === cur.ci);
    });
    for (const a of menu.querySelectorAll(".track-card")) a.toggleAttribute("aria-current", a.dataset.chapter === cur.ch.id);
    $("storyCounter").textContent = "第 " + cur.ch.no + " 章" + (cur.ch.pages.length > 1 ? " · " + (cur.pi+1) + "/" + cur.ch.pages.length : "");
    $("storyName").textContent = cur.ch.name;
    $("storyTape").style.setProperty("--p", ((i + 1) / pages.length * 100) + "%");
    $("storyPageNo").textContent = (i + 1) + " / " + pages.length;
    $("storyPrev").innerHTML = i === 0 ? "⌂ 首页" : "◀ 上一页";
    $("storyNext").innerHTML = i === last() ? "完成 ⌂" : "下一页 ▶";
    $("storyPrevCh").disabled = cur.ci === 0;
    $("storyNextCh").disabled = cur.ci === chapters.length - 1;
    document.querySelector(".story-machine").dataset.page = cur.kind;
    try { sessionStorage.setItem("ayr-page", String(i)); } catch {}
    if (!$("story").hidden && opt.hash !== false) history.replaceState(null, "", "#page-" + i);
    document.title = cur.ch.name + " · " + D.year + " AI 年度报告";
    closeMenu();
    document.dispatchEvent(new CustomEvent("story-turn", {detail:{dir, ci:cur.ci, kind:cur.kind, chapterChanged: !old || old.ci !== cur.ci,
      lit: cur.node.querySelectorAll(".tnode[data-state=on],.tbadge[data-state=on]").length, ladder: !!cur.node.querySelector(".tladder")}}));
    if (autoOn) schedule();
  }
  const goHome = () => { setAuto(false); location.hash = "#home"; };
  const next = () => index === last() ? goHome() : go(index + 1);
  const prev = () => index === 0 ? goHome() : go(index - 1);
  const nextChapter = () => { const c = pages[index].ci; if (c < chapters.length - 1) go(chapters[c + 1].first); };
  const prevChapter = () => { const c = pages[index].ci; go(pages[index].pi > 0 ? chapters[c].first : chapters[Math.max(0, c - 1)].first); };
  $("storyNext").addEventListener("click", next);
  $("storyPrev").addEventListener("click", prev);
  $("storyNextCh").addEventListener("click", nextChapter);
  $("storyPrevCh").addEventListener("click", prevChapter);

  /* 自动播放：每页停留 6.5 秒，翻到最后一页自动停下 */
  const DWELL = 6500;
  let autoOn = false, autoTimer = 0;
  const autoBtn = $("storyAuto");
  function schedule() {
    clearTimeout(autoTimer);
    stage.classList.remove("auto-run"); void stage.offsetWidth; stage.classList.add("auto-run");
    autoTimer = setTimeout(() => { if (index >= last()) setAuto(false); else go(index + 1); }, DWELL);
  }
  function setAuto(on) {
    autoOn = on; clearTimeout(autoTimer);
    stage.classList.toggle("auto-run", false);
    stage.style.setProperty("--dwell", DWELL + "ms");
    autoBtn.setAttribute("aria-pressed", String(on));
    autoBtn.innerHTML = on ? "❚❚ 暂停" : "▶ 自动播放";
    if (on) { if (index >= last()) go(0); else schedule(); }
  }
  autoBtn.addEventListener("click", () => setAuto(!autoOn));

  // 点击空白处翻页；卡片、按钮、链接照常响应
  stage.addEventListener("click", event => {
    const pick = event.target.closest("[data-theme]");
    if (pick) { setAuto(false); document.dispatchEvent(new CustomEvent("pick-theme", {detail:pick.dataset.theme})); location.hash = "#studio"; return; }
    const action = event.target.closest("[data-action]");
    if (action?.dataset.action === "longshot") { event.preventDefault(); setAuto(false); document.dispatchEvent(new CustomEvent("open-longshot")); return; }
    if (action?.dataset.action === "poster" && crown) { setAuto(false); document.dispatchEvent(new CustomEvent("pick-theme", {detail:crown.id})); return; }
    if (event.target.closest("a,button,.tcard,.tbadge,.tnode,input,select,summary")) return;
    if (getSelection().toString()) return;
    next();
  });
  document.addEventListener("keydown", event => {
    if ($("story").hidden || event.target.closest("input,textarea,select") || document.querySelector("dialog[open]") || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") { if (!menu.hidden) closeMenu(); else goHome(); return; }
    if (!menu.hidden || (event.key === " " && event.target.closest("button,a"))) return;
    if (["ArrowRight","ArrowDown","PageDown"," "].includes(event.key)) { event.preventDefault(); next(); }
    else if (["ArrowLeft","ArrowUp","PageUp"].includes(event.key)) { event.preventDefault(); prev(); }
    else if (event.key === "Home") { event.preventDefault(); go(0); }
    else if (event.key === "End") { event.preventDefault(); go(last()); }
    else if (event.key === "]") nextChapter();
    else if (event.key === "[") prevChapter();
    else if (event.key.toLowerCase() === "m") openMenu();
    else if (event.key.toLowerCase() === "p") setAuto(!autoOn);
  });
  // 滚轮翻页：页面自身可滚动时先滚到底/顶再翻
  let wheelLock = 0;
  stage.addEventListener("wheel", event => {
    if (!menu.hidden || event.ctrlKey || event.metaKey) return;
    const node = pages[index].node, scrollable = node.scrollHeight > node.clientHeight + 4;
    if (scrollable && ((event.deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 2) || (event.deltaY < 0 && node.scrollTop > 2))) return;
    event.preventDefault();
    if (Date.now() < wheelLock || Math.abs(event.deltaY) < 24) return;
    wheelLock = Date.now() + 750;
    if (event.deltaY > 0) { if (index < last()) next(); } else if (index > 0) prev();
  }, {passive:false});
  let sx = null, sy = null;
  stage.addEventListener("touchstart", e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, {passive:true});
  stage.addEventListener("touchend", e => {
    if (sx === null) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy, node = pages[index].node; sx = null;
    const scrollable = node.scrollHeight > node.clientHeight + 4;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)*1.3) (dx < 0 ? next : prev)();
    else if (!scrollable && Math.abs(dy) > 70 && Math.abs(dy) > Math.abs(dx)*1.3) (dy < 0 ? next : prev)();
  }, {passive:true});

  /* 目录：整块舞台上的章节卡片网格 */
  const menuBtn = $("storyMenuBtn");
  function closeMenu() { if (menu.hidden) return; menu.hidden = true; menuBtn.setAttribute("aria-expanded", "false"); }
  function openMenu() { setAuto(false); menu.hidden = false; menuBtn.setAttribute("aria-expanded", "true"); (menu.querySelector(".track-card[aria-current]") || menu.querySelector("a"))?.focus(); }
  menu.addEventListener("click", e => { if (e.target.closest("a") || e.target.closest("[data-close]")) closeMenu(); });
  menuBtn.addEventListener("click", () => menu.hidden ? openMenu() : closeMenu());

  /* 路由：#page-N、#page-<章节 id>、#page-reveal 等；兼容旧链接 #story-N */
  function fromHash() {
    const h = location.hash.slice(1);
    let m;
    if ((m = h.match(/^page-(\d+)$/))) return go(Number(m[1]), {hash:false});
    if ((m = h.match(/^page-(\w+)$/)) && m[1] in named) return go(named[m[1]]);
    if ((m = h.match(/^story-(\d+)$/))) return go(chapters[Math.max(0, Math.min(chapters.length, Number(m[1])) - 1)]?.first ?? 0);
    go(Math.max(0, index), {force:index < 0});
  }
  window.addEventListener("hashchange", () => { if (!$("story").hidden) fromHash(); });
  window.addEventListener("resize", () => { if (!$("story").hidden && pages[index]) pages[index].node.querySelectorAll(".chart-box").forEach(drawChart); });
  document.addEventListener("chapterchange", e => { if (e.detail === "story") fromHash(); else { setAuto(false); closeMenu(); } if (e.detail === "home") syncHome(); });

  const passHonors = $("pass-honors");
  if (passHonors) passHonors.textContent = lit + " / " + all + " 枚";
  const lastPage = () => { try { return Number(sessionStorage.getItem("ayr-page")) || 0; } catch { return 0; } };

  /* ================= 首页：年度总览 ================= */
  const home = $("homeRoot");
  function tile(v, l, href, hot) {
    return '<a class="kpi' + (hot ? " hot" : "") + '" href="' + href + '"><b>' + esc(v) + '</b><span>' + esc(l) + '</span></a>';
  }
  function bento(o) {
    return '<a class="bento' + (o.wide ? " wide" : "") + '" href="' + o.href + '"><span class="bento-label">' + esc(o.label) + '</span>' +
      '<b class="bento-value">' + o.value + '</b><span class="bento-note">' + o.note + '</span>' + (o.viz || "") + '<i class="bento-go" aria-hidden="true">↗</i></a>';
  }
  function renderHome() {
    const x = crown;
    const toolList = C.tools.filter(t => t.msgs > 0).sort((a,b) => b.msgs - a.msgs);
    const toolSum = toolList.reduce((s,t) => s + t.msgs, 0) || 1;
    const toolColors = ["#ff9b2b","#ffd18c","#c8632a","#9fb6ff","#8a7a6c","#6f5a48"];
    const hh = D.hour_hist || [], hmax = Math.max(1, ...hh);
    const models = C.namedModels.filter(m => m.tokens > 0).slice(0, 4), mmax = models[0]?.tokens || 1;
    const cards = [
      C.partner && {wide:true, href:"#page-band", label:"最常用的工具", value:esc(C.partner.name), note:"接下了 " + C.partnerPct + "% 的提问 · 你一共用过 " + C.tools.length + " 款 AI 工具",
        viz:'<span class="viz-stack">' + toolList.map((t,i) => '<i style="--w:' + (t.msgs/toolSum*100).toFixed(2) + '%;--c:' + toolColors[i % 6] + '" title="' + esc(t.name) + ' ' + n(t.msgs) + ' 问"></i>').join("") + '</span>' +
          '<span class="viz-keys">' + toolList.slice(0, 4).map((t,i) => '<span style="--c:' + toolColors[i] + '">' + esc(t.name) + '</span>').join("") + '</span>'},
      C.topModel && {wide:true, href:"#page-models", label:"本命模型", value:esc(C.topModel.label), note:pct(C.topModel.share) + " 的 Token · " + C.tokenLabel(C.topModel.tokens),
        viz:'<span class="viz-rows">' + models.map(m => '<span><small>' + esc(m.label) + '</small><i style="--w:' + (m.tokens/mmax*100).toFixed(1) + '%"></i></span>').join("") + '</span>'},
      C.hour !== null && {wide:true, href:"#page-clock", label:"最常提问的时间", value:esc(C.clock), note:"这个小时里问了 " + n(C.peakCount) + " 次" + (C.nightPct != null ? " · 深夜占 " + C.nightPct + "%" : ""),
        viz:'<span class="viz-hours">' + hh.map((v,h) => '<i style="--h:' + Math.max(4, v/hmax*100).toFixed(1) + '%"' + (h === C.hour ? ' class="peak"' : h < 6 ? ' class="night"' : "") + '></i>').join("") + '</span>'},
      C.day && {href:"#page-asks", label:"最忙的一天", value:esc(C.dayLine), note:"问了 " + n(C.dayCount) + " 次"},
      C.streak > 1 && {href:"#page-pulse", label:"最长连续使用", value:n(C.streak) + "<small> 天</small>", note:C.md(C.streakStart) + " – " + C.md(C.streakEnd)},
      C.totalCny != null && {href:"#page-cost", label:"API 估算费用", value:esc(C.yuan(C.totalCny)), note:C.topSpend ? "花得最多：" + esc(C.topSpend.label) : "按标价折算"},
      C.late && {href:"#page-clock", label:"聊得最晚的一次", value:esc(C.late.end_hm), note:C.md(C.late.day) + " · " + esc(C.late.tool_name)},
      C.mainProject && {href:"#page-works", label:"投入最多的项目", value:esc(C.mainProject.name), note:"问了 " + n(C.mainProject.msgs) + " 次 · 前后 " + C.mainProject.days + " 天"}
    ].filter(Boolean);
    // 四列网格补齐：从后往前把窄卡加宽，直到最后一行填满
    let units = cards.reduce((s,c) => s + (c.wide ? 2 : 1), 0);
    for (let k = cards.length - 1; k >= 0 && units % 4; k--) if (!cards[k].wide) { cards[k].wide = true; units++; }
    const litList = C.unlockedTitles.slice().sort((a,b) => b.rank - a.rank);
    home.innerHTML =
      '<header class="home-bar"><a class="home-brand" href="#home"><i aria-hidden="true"></i><span>AI 年度报告</span><b>' + esc(D.year) + '</b></a>' +
      '<nav class="home-nav" aria-label="首页导航"><a href="#page-0">年度报告</a><a href="#page-reveal">称号</a><a href="#calendar">数据明细</a><a href="#studio" class="take">保存分享</a></nav></header>' +

      '<section class="home-hero" aria-labelledby="home-title"><div class="home-hero-bg" aria-hidden="true"><img alt="" src="' + (x ? art(x.id) : $("sleeve-plate").src) + '"></div>' +
      '<div class="home-hero-copy"><p class="home-kicker">' + esc(D.year) + ' · ' + C.tools.length + ' 款工具 · ' + n(T.sessions) + ' 场对话</p>' +
      '<h2 id="home-title">这一年，你和 AI<br>一起做了这些事</h2>' +
      (x ? '<div class="home-crown"><span class="home-crown-tag" data-rarity="' + x.rarity + '">年度称号 · ' + esc(x.rarityName) + '</span>' +
        '<div class="cover-plate" style="--plate:url(' + crest(x.id) + ')"><b>' + esc(x.name) + '</b></div>' +
        '<p class="home-verdict">' + esc((x.value + " " + x.label).trim()) + '</p></div>' : '<p class="home-verdict">' + esc(C.annual) + '</p>') +
      '<div class="home-cta"><a class="cta-play" href="#page-0"><span class="cta-icon" aria-hidden="true">▶</span><span><b>查看 ' + esc(D.year) + ' 年度报告</b><small>' + chapters.length + ' 章 · ' + pages.length + ' 页 · 约 3 分钟</small></span></a>' +
      '<a class="cta-ghost" id="homeResume" href="#page-0" hidden></a><a class="cta-ghost" href="#page-reveal">直接看称号</a></div></div></section>' +

      '<section class="home-kpis" aria-label="年度关键数字">' +
      tile(C.tokens ? C.tokenLabel(C.tokens) : "—", "Token 处理量", "#page-volume", true) + tile(n(T.messages), "次提问", "#page-asks") +
      tile(n(T.active_days), "天在用 AI", "#page-pulse") + tile(C.totalCny != null ? C.yuan(C.totalCny) : "—", "API 估算费用", "#page-cost") +
      tile(n(C.namedModels.length), "个模型用过", "#page-models") + tile(lit + " / " + all, "枚称号已点亮", "#page-reveal") + '</section>' +

      '<section class="home-sec" aria-labelledby="home-hl"><div class="home-sec-head"><h3 id="home-hl">年度亮点</h3><span>点任意卡片，直接翻到报告里对应那一页</span></div>' +
      '<div class="bento-grid">' + cards.map(bento).join("") + '</div></section>' +

      '<section class="home-sec" aria-labelledby="home-tracks"><div class="home-sec-head"><h3 id="home-tracks">' + chapters.length + ' 个章节</h3><span>从头看，或者挑一章开始</span></div>' +
      '<div class="track-grid">' + chapters.map(ch => trackCard(ch, "a")).join("") + '</div></section>' +

      '<section class="home-sec" aria-labelledby="home-titles"><div class="home-sec-head"><h3 id="home-titles">已点亮 ' + lit + ' / ' + all + ' 枚称号</h3><a href="#page-wall">看完整称号墙 ↗</a></div>' +
      '<div class="home-strip" tabindex="0" aria-label="已点亮的称号，点一张做成海报"></div></section>' +

      '<section class="home-sec" aria-labelledby="home-b"><div class="home-sec-head"><h3 id="home-b">数据明细与分享</h3><span>每个数字都能在这里逐项核对</span></div><div class="bside-grid">' +
      [["#calendar","节律与日历","每天的提问、24 小时分布、凌晨的对话"],["#numbers","工具用量","Token 对账、工具时间线、数据来源"],["#models","模型与花费","全部模型、每个工具的模型、计价口径"],
       ["#projects","项目明细","每个项目的对话、工具和归属"],["#studio","海报工坊","把称号做成 3:4 / 9:16 / 1:1 海报"]].map(([h,t,s]) =>
        '<a class="bside-tile" href="' + h + '"><b>' + t + '</b><span>' + s + '</span></a>').join("") +
      '<button type="button" class="bside-tile hot" data-action="longshot"><b>生成年度长图</b><span>1080 宽竖图，适合朋友圈和小红书</span></button></div></section>' +
      '<p class="home-foot">数据只在本机读取和生成，不上传。费用为按 API 标价的估算，实际付款以账单为准。<a href="#sources">统计口径 ↗</a></p>';
    const strip = home.querySelector(".home-strip");
    litList.forEach(t => strip.append(card(t, "is-mini")));
    home.addEventListener("click", event => {
      const pick = event.target.closest("[data-theme]");
      if (pick) { document.dispatchEvent(new CustomEvent("pick-theme", {detail:pick.dataset.theme})); location.hash = "#studio"; return; }
      if (event.target.closest("[data-action=longshot]")) document.dispatchEvent(new CustomEvent("open-longshot"));
    });
    syncHome();
  }
  function syncHome() {
    const resume = $("homeResume"); if (!resume) return;
    const i = lastPage(), seen = i > 0 && pages[i];
    resume.hidden = !seen;
    if (seen) { resume.href = "#page-" + i; resume.textContent = "继续上次 · " + pages[i].ch.name + " " + (i + 1) + "/" + pages.length; }
    if (!$("home").hidden) document.title = D.year + " AI 年度报告";
  }
  renderHome();
  if (!$("story").hidden) fromHash();

  return {chapters, pages, go, card, lastPage, named, pageName: i => pages[i]?.ch.name || "首页"};
})();
