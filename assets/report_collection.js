/* 所有可分享的事实、称号和配文都从同一份采集数据计算一次，故事页、海报、长图共用。 */
const collection = (() => {
  const data = JSON.parse(document.getElementById("payload").textContent);
  const totals = data.totals || {};
  const number = value => Number(value || 0).toLocaleString("zh-CN");
  const tokens = Number.isFinite(totals.tokens) && totals.tokens > 0 ? totals.tokens : null;
  // Project Gutenberg 24264, plain-text body, NFC source with LF, cl100k_base.
  const bookTokens = 1295357;
  const bookCount = total => total < bookTokens / 2 ? "不足 1 部" : "约 " + number(Math.round(total / bookTokens)) + " 部";
  const tokenLabel = total => {
    const unit = total >= 1e12 ? 1e12 : total >= 1e8 ? 1e8 : total >= 1e4 ? 1e4 : 1;
    // The label may round, but it must never cross a title or unit boundary.
    let scaled = Math.round(total / (unit / 100)) / 100;
    if ([1e4,1e8,5e9,1e10,1e11,1e12].some(limit=>total<limit && scaled*unit>=limit))
      scaled=Math.floor(total/(unit/100))/100;
    const digits = scaled.toLocaleString("zh-CN",{minimumFractionDigits:scaled%1?2:0,maximumFractionDigits:2});
    return digits + (unit === 1e12 ? " 万亿" : unit === 1e8 ? " 亿" : unit === 1e4 ? " 万" : "");
  };
  const md = key => key ? Number(key.slice(5,7)) + " 月 " + Number(key.slice(8)) + " 日" : "";

  /* ---------- 基础事实 ---------- */
  const hh = data.hour_hist || [];
  const peakCount = Math.max(0, ...hh);
  const hour = peakCount ? hh.indexOf(peakCount) : null;
  const clock = hour === null ? "—" : String(hour).padStart(2,"0") + ":00";
  const hourTitle = hour === null ? "年度录音师" : hour < 6 ? "午夜场导演" : hour < 12 ? "晨光放映师" : hour < 18 ? "午后放映师" : "晚场导演";
  const tools = (data.tools || []).filter(tool => tool.sessions > 0);
  const partner = tools.filter(tool => tool.msgs > 0).sort((a,b) => b.msgs-a.msgs)[0];
  const dayList = (data.days || []).filter(d => d.msgs > 0 || d.sessions > 0);
  const day = dayList.filter(d => d.msgs > 0).sort((a,b) => b.msgs-a.msgs || a.d.localeCompare(b.d))[0];
  const firstDay = dayList.slice().sort((a,b) => a.d.localeCompare(b.d))[0];
  const dayTitle = day && day.msgs >= 100 ? "单日百问" : day && day.msgs >= 10 ? "十问连发" : "灵感首发";
  const messages = totals.messages || 0, days = totals.active_days || 0, projects = totals.projects || 0;
  const sessionCount = totals.sessions || 0, sessions = number(sessionCount);
  const usage = tokens ? tokenLabel(tokens) + " Token" : null;
  const annual = usage ? "全年累计处理 " + usage : "今年问了 " + number(messages) + " 次";
  const books = total => bookCount(total) + "《红楼梦》";
  const magnitude = total => books(total).replace(/^约 /, "约合 ");
  const hasBooks = tokens >= bookTokens;
  const toolLine = tools.length + " 款 AI 工具";
  const projectLine = number(projects) + " 个项目";
  const summary = [messages && number(messages) + " 次提问", days && days + " 个活跃日"].filter(Boolean).join(" · ");
  const team = [tools.length && toolLine, projects && projectLine].filter(Boolean).join(" · ");
  const sessionsLine = "和 AI 聊了 " + sessions + " 场";
  const scale = hasBooks ? magnitude(tokens) : summary || sessionsLine;
  const hourPeriod = clock + "–" + clock.slice(0,3) + "59";
  const nightLine = hour === null ? sessionsLine : (hour === 0 ? "零点这一小时" : hourPeriod) + "，我问了 " + number(peakCount) + " 次";
  const dayCount = number(day?.msgs || 0);
  const dayLine = day ? md(day.d) : "";
  const dayTokens = day && day.tokens > 0 ? "当天处理了 " + tokenLabel(day.tokens) + " Token" : "";
  const dayKeys = dayList.map(d => d.d).sort();
  let streak = 0, streakEnd = null;
  { let run = 0, prev = null;
    for (const key of dayKeys) {
      const time = Date.UTC(+key.slice(0,4), +key.slice(5,7)-1, +key.slice(8));
      run = prev !== null && time - prev === 864e5 ? run + 1 : 1; prev = time;
      if (run > streak) { streak = run; streakEnd = key; }
    } }
  const streakStart = streakEnd ? new Date(Date.UTC(+streakEnd.slice(0,4), +streakEnd.slice(5,7)-1, +streakEnd.slice(8)) - (streak-1)*864e5).toISOString().slice(0,10) : null;
  const hourSum = hh.reduce((a,b) => a+b, 0), nightAsks = hh.slice(0,6).reduce((a,b) => a+b, 0);
  const nightPct = hourSum ? Math.round(nightAsks / hourSum * 1000) / 10 : null;
  const earlyDays = (data.days || []).filter(d => d.first && d.first >= "05:00" && d.first < "08:00").length;
  const longSession = (data.sessions || []).reduce((best,s) => (s.msgs||0) > (best?.msgs||0) ? s : best, null);
  const projectList = (data.projects || []).filter(p => p.msgs > 0);
  const mainProject = projectList.slice().sort((a,b) => b.msgs - a.msgs)[0];
  const week = data.weekday_hist || [];
  const weekNames = ["周一","周二","周三","周四","周五","周六","周日"];
  const busyWeekday = week.length === 7 && week.some(Boolean) ? week.indexOf(Math.max(...week)) : null;
  const partnerPct = partner && messages ? Math.round(partner.msgs / messages * 1000) / 10 : null;
  const cachePct = tokens && totals.cached_input != null ? Math.round(totals.cached_input / tokens * 1000) / 10 : null;
  const late = data.latest_night;
  const lateMinutes = late?.end_hm ? Number(late.end_hm.slice(0,2))*60 + Number(late.end_hm.slice(3,5)) : null;
  const bookRaw = tokens ? tokens / bookTokens : null;
  const monthly = (data.monthly || []).slice().sort((a,b) => b.msgs - a.msgs);
  const busiestMonth = monthly[0] ? Number(monthly[0].m.slice(5)) : null;

  /* ---------- 模型与花费：把原始模型名归一到真实模型，再按 API 标价折算 ---------- */
  const priceBook = JSON.parse(document.getElementById("prices")?.textContent || '{"models":[],"usd_cny":7.1}');
  const rate = priceBook.usd_cny || 7.1;
  const priceRules = (priceBook.models || []).map(m => Object.assign({}, m, {re: m.match.map(r => new RegExp(r, "i"))}));
  function canon(raw) {
    const clean = String(raw || "").toLowerCase().split("/").pop().trim().replace(/:(low|medium|high|xhigh)$/, "");
    if (!clean) return {id:"(unlabeled)", label:"未标注模型", vendor:"", price:null};
    const hit = priceRules.find(m => m.re.some(r => r.test(clean)));
    if (hit && hit.id === "free") return {id:clean, label:clean, vendor:"", price:[0,0,0]};
    return hit || {id:clean, label:clean, vendor:"", price:null};
  }
  // 新数据按每条记录的模型归并；旧数据没有 model_usage 时，用会话主模型近似。
  const rawModels = data.model_usage || (data.sessions || []).map(s => ({
    ...s, name:s.model || "", replies:s.usage_records || s.msgs || 0,
    by_tool:[{...s, tool:s.tool_name || s.tool, replies:s.usage_records || 0}]
  }));
  const estimate = (m,p) => p && m.known && !m.incomplete ?
    (Math.max(0, m.tokens_in - m.cached_input)*p[0] + m.cached_input*p[1] + m.tokens_out*p[2])/1e6 : null;
  const modelMap = new Map();
  for (const r of rawModels) {
    const c = canon(r.name);
    let m = modelMap.get(c.id);
    if (!m) modelMap.set(c.id, m = {id:c.id, label:c.label, vendor:c.vendor, price:c.price, aliases:[], replies:0, tokens:0, tokens_in:0, cached_input:0, tokens_out:0, known:false, tools:new Map()});
    if (r.name && !m.aliases.includes(r.name)) m.aliases.push(r.name);
    m.replies += r.replies || 0;
    if (tokens && r.tokens != null) {
      m.known = true;
      if (r.tokens && r.tokens_in == null && r.tokens_out == null) m.incomplete = true;
      for (const k of ["tokens","tokens_in","cached_input","tokens_out"]) m[k] += r[k] || 0;
    }
    for (const t of r.by_tool || []) {
      let part = m.tools.get(t.tool);
      if (!part) m.tools.set(t.tool, part = {tool:t.tool, replies:0, tokens:0, tokens_in:0, cached_input:0, tokens_out:0, known:false});
      part.replies += t.replies || 0;
      if (!tokens || t.tokens == null) continue;
      part.known = true;
      if (t.tokens && t.tokens_in == null && t.tokens_out == null) part.incomplete = true;
      for (const k of ["tokens","tokens_in","cached_input","tokens_out"]) part[k] += t[k] || 0;
    }
  }
  const models = [...modelMap.values()].map(m => {
    const p = m.price, usd = estimate(m,p);
    const saved = p && m.known ? m.cached_input*(p[0] - p[1]) / 1e6 : 0;
    return Object.assign(m, {usd, cny: usd == null ? null : usd*rate, savedCny: saved*rate,
      tools:[...m.tools.values()].filter(t => t.known || t.replies).sort((a,b) => b.tokens - a.tokens).map(t => {
        const cost = estimate(t,p);
        return {...t, cny:cost == null ? null : cost*rate};
      }),
      share: tokens ? m.tokens / tokens : 0});
  }).filter(m => m.tokens > 0 || m.replies > 0).sort((a,b) => b.tokens - a.tokens || b.replies - a.replies);
  const routing = new Set(["(unlabeled)", "default", "smart", "快速", "gpt-reserve", "codex-auto-review", "cloud-claude"]);
  for (const m of models) m.isRoute = routing.has(m.id);
  const namedModels = models.filter(m => !m.isRoute);
  const modelCount = namedModels.length;
  const topModel = namedModels.find(m => m.tokens > 0) || null;
  const priced = models.filter(m => m.cny != null);
  const totalCny = priced.length ? priced.reduce((n,m) => n + m.cny, 0) : null;
  const savedCny = priced.reduce((n,m) => n + m.savedCny, 0);
  const topSpend = priced.slice().sort((a,b) => b.cny - a.cny)[0] || null;
  const pricedShare = tokens ? priced.reduce((n,m) => n + m.tokens, 0) / tokens : 0;
  const coverageLabel = !tokens ? "—" : pricedShare === 1 ? "100%" : pricedShare > .9999 ? ">99.99%" : (100*pricedShare).toFixed(2) + "%";
  const yuan = v => v == null ? "—" : v > 0 && v < .01 ? "<¥0.01" : "¥" + (v >= 100 ? Math.round(v).toLocaleString("zh-CN") : v.toFixed(2));
  const modelsApprox = !data.model_usage;

  /* ---------- 29 枚称号：每枚对应一张专属插画（album-<id>）和一块铭牌（crest-<id>） ---------- */
  const rarity = {common:{name:"普通",rank:1}, rare:{name:"稀有",rank:2}, epic:{name:"史诗",rank:3}, legend:{name:"传说",rank:4}};
  const titles = [];
  const say = (value, label, note, brag) => ({value, label, note, brag});
  function add(id, name, level, cond, have, need, stat, extra) {
    const known = have != null && Number.isFinite(have);
    const unlocked = known && have >= need;
    titles.push(Object.assign({id, name, rarity:level, rarityName:rarity[level].name, rank:rarity[level].rank, cond,
      have: known ? have : null, need, unlocked, progress: known ? Math.max(0, Math.min(1, have/need)) : 0}, stat, extra || {}));
  }
  const fmtPct = n => n + "%";
  // 年度用量
  add("noir", "五十亿调音师", "epic", "年度 Token ≥ 50 亿", tokens, 5e9,
    say(usage, "全年累计处理", scale, "全年和 AI 一起处理了 " + usage + "，" + scale + "。"), {fmt:tokenLabel});
  const tierNames = {ruby:["百亿刻录师",1e10,"epic"], symphony:["千亿指挥家",1e11,"legend"], cosmos:["万亿唱片典藏家",1e12,"legend"]};
  for (const [id,[name,need,level]] of Object.entries(tierNames))
    add(id, name, level, "年度 Token ≥ " + tokenLabel(need), tokens, need,
      say(usage, "全年累计处理", tokens ? magnitude(tokens) : "", "今年拿下「" + name + "」，和 AI 累计处理了 " + usage + "。"), {fmt:tokenLabel, milestone:true});
  // 提问火力
  add("gramophone", "千问留声机", "rare", "全年提问 ≥ 1,000", messages, 1000,
    say(number(messages), "个问题交给了 AI", summary, "这一年我问了 AI " + number(messages) + " 个问题。"));
  add("cyber", "单日百问", "epic", "单日提问 ≥ 100", day ? day.msgs : null, 100,
    say(dayCount, "次提问，一天之内", [dayLine, dayTokens].filter(Boolean).join(" · "), dayLine + "，我一天问了 " + dayCount + " 次" + (dayTokens ? "，" + dayTokens : "") + "。"));
  add("tincan", "万问传声筒", "legend", "全年提问 ≥ 10,000", messages, 10000,
    say(number(messages), "个问题交给了 AI", summary, "这一年我问了 AI " + number(messages) + " 个问题，破万了。"));
  // 作息电台
  if (hour !== null) add("film", hourTitle, "rare", "按最常提问的整点决定", 1, 1,
    say(clock, "最常提问的时段", nightLine, nightLine + "。"), {persona:true});
  add("nightowl", "夜猫电台", "rare", "0–6 点提问占比 ≥ 25%", nightPct, 25,
    say(nightPct + "%", "的提问发生在 0–6 点", number(nightAsks) + " 次深夜提问", "这一年 " + nightPct + "% 的提问发生在凌晨 0–6 点。"), {fmt:fmtPct});
  add("dawn", "破晓收音师", "epic", "最晚一次收工在 04:00 之后", lateMinutes, 240,
    say(late?.end_hm || "", "最晚的一次收工", late ? md(late.day) : "", late ? md(late.day) + "，我和 AI 一直聊到 " + late.end_hm + "。" : ""),
    {fmt:n => String(Math.floor(n/60)).padStart(2,"0") + ":" + String(n%60).padStart(2,"0")});
  add("earlybird", "早鸟开麦", "rare", "8 点前就开始提问的日子 ≥ 10 天", earlyDays, 10,
    say(number(earlyDays), "天在 8 点前开始", "早上五点到八点之间的第一问", "有 " + earlyDays + " 天，我早上 8 点前就开始问 AI 了。"));
  add("weekend", "周末加场", "common", "一周里最忙的是周六或周日", busyWeekday !== null && busyWeekday >= 5 ? 1 : 0, 1,
    busyWeekday !== null ? say(number(week[busyWeekday]), "次提问落在" + weekNames[busyWeekday], "一周里最忙的是" + weekNames[busyWeekday],
      "一周里我最忙的是" + weekNames[busyWeekday] + "，全年在这天问了 " + number(week[busyWeekday]) + " 次。") : say("","","",""), {binary:true});
  // 开工节奏
  add("aurora", "极光留声者", "common", "活跃日 ≥ 30 天", days, 30,
    say(number(days), "天在用 AI", "一共问了 " + number(messages) + " 个问题", "今年有 " + days + " 天在用 AI，一共问了 " + number(messages) + " 个问题。"));
  add("hundred", "百日留声", "epic", "活跃日 ≥ 100 天", days, 100,
    say(number(days), "天在用 AI", summary, "今年有 " + days + " 天在用 AI。"));
  add("fullmoon", "满月不停播", "epic", "连续使用 ≥ 30 天", streak, 30,
    say(number(streak), "天连续使用", streakStart ? md(streakStart) + " — " + md(streakEnd) : "", "最长一次，我连续 " + streak + " 天每天都在用 AI。"));
  // 乐队编制
  add("band", "五人乐团", "rare", "用过的 AI 工具 ≥ 5 款", tools.length, 5,
    say(number(tools.length), "款 AI 工具用过", sessionsLine, "今年我用过 " + tools.length + " 款 AI 工具，" + sessionsLine + "。"));
  // 模型与花费
  add("timbre", "模型收藏家", "epic", "用过的模型 ≥ 10 个", namedModels.length, 10,
    say(number(namedModels.length), "个模型轮番上阵", topModel ? "用得最多的是 " + topModel.label : toolLine,
      "今年有 " + namedModels.length + " 个模型轮番上阵" + (topModel ? "，用得最多的是 " + topModel.label : "") + "。"));
  add("soulmate", "本命模型", "rare", "一个模型承包 ≥ 30% 的 Token", topModel && tokens ? topModel.share*100 : null, 30,
    topModel ? say(topModel.label, "是我的本命模型", Math.round(topModel.share*1000)/10 + "% 的 Token · " + tokenLabel(topModel.tokens),
      "今年 " + Math.round(topModel.share*1000)/10 + "% 的 Token 都交给了 " + topModel.label + "，这是我的本命模型。") : say("","","",""), {fmt:fmtPct});
  add("topspend", "头号金主", "rare", "单个模型按标价折算 ≥ ¥2,000", topSpend ? topSpend.cny : null, 2000,
    topSpend ? say(yuan(topSpend.cny), "花在 " + topSpend.label + " 上", "按 API 标价折算 · " + tokenLabel(topSpend.tokens) + " Token",
      "按 API 标价折算，今年我在 " + topSpend.label + " 上花了 " + yuan(topSpend.cny) + "。") : say("","","",""), {fmt:yuan});
  [["cost1k","千金一曲","rare",1000],["cost10k","万金唱片","epic",10000],["cost100k","十万金曲","legend",100000]].forEach(([id,name,level,need]) =>
    add(id, name, level, "全年按标价折算 ≥ " + yuan(need), totalCny, need,
      say(yuan(totalCny), "全年 API 估算费用", "按已计价模型折算 · 覆盖 " + coverageLabel + " 的 Token", "按 API 标价估算，全年费用约 " + yuan(totalCny) + "，缓存预计节省 " + yuan(savedCny) + "。"), {fmt:yuan}));
  add("partner", "长约搭档", "common", "首席搭档承包 ≥ 50% 的提问", partnerPct, 50,
    say(partnerPct + "%", "的提问交给首席搭档", partner ? number(partner.msgs) + " 次提问" : "", "今年 " + partnerPct + "% 的提问，我都交给了同一位 AI 搭档。"), {fmt:fmtPct});
  // 作品档案
  add("matrix", "多轨制作人", "common", "有 AI 参与的项目 ≥ 3 个", projects, 3,
    say(number(projects), "个项目用上了 AI", team || sessionsLine, "今年有 " + projects + " 个项目用上了 AI。"));
  add("label", "厂牌主理人", "epic", "有 AI 参与的项目 ≥ 30 个", projects, 30,
    say(number(projects), "个项目用上了 AI", team || sessionsLine, "今年有 " + projects + " 个项目用上了 AI，开了一家自己的厂牌。"));
  add("anthem", "千问主打歌", "epic", "单个项目提问 ≥ 1,000 次", mainProject?.msgs, 1000,
    say(number(mainProject?.msgs || 0), "次提问投给同一个项目", mainProject ? mainProject.days + " 天持续打磨" : "", "有一个项目，我前后问了 AI " + number(mainProject?.msgs || 0) + " 次。"));
  add("saga", "长篇连载", "rare", "单场会话 ≥ 100 次提问", longSession?.msgs, 100,
    say(number(longSession?.msgs || 0), "次提问，同一场会话", longSession ? md(longSession.day) : "", "最长的一场对话，我连续问了 " + number(longSession?.msgs || 0) + " 次。"));
  // 云端书阁
  add("ivory", "云端藏书家", "common", "文本量 ≥ 1 部《红楼梦》", bookRaw, 1,
    say(hasBooks ? bookCount(tokens) : "", "《红楼梦》的文本量", annual, "今年和 AI 处理的文本，" + (tokens ? magnitude(tokens) : "") + "。"),
    {fmt:n => number(Math.floor(n)) + " 部"});
  add("echo", "回声大师", "rare", "缓存读取占总处理量 ≥ 90%", cachePct, 90,
    say(cachePct + "%", "的处理量是缓存读取", totals.cached_input ? "缓存读取 " + tokenLabel(totals.cached_input) + " Token" : "", "今年 " + cachePct + "% 的处理量是缓存读取，长对话里 AI 一遍遍重读前文。"), {fmt:fmtPct});

  const titleById = id => titles.find(x => x.id === id);
  const unlockedTitles = titles.filter(x => x.unlocked);
  const nearTitles = titles.filter(x => !x.unlocked && x.have != null && !x.binary && x.progress >= .4)
    .sort((a,b) => b.progress - a.progress || a.rank - b.rank).slice(0, 3);
  const crown = unlockedTitles.slice().sort((a,b) => b.rank - a.rank || a.progress - b.progress || b.need/(b.have||1) - a.need/(a.have||1))[0] || null;
  const titleFormat = (x, n) => x.fmt ? x.fmt(n) : number(Math.floor(n));

  /* ---------- 封套：年度混音带、角色夜景 + 每枚称号一款 ---------- */
  const albums = {
    mixtape:{title:"年度混音带", value:usage || number(messages) + " 次", label:usage ? "全年累计处理" : "今年问了", note:scale, teaser:usage || number(messages) + " 次提问"},
    archive:{title:"角色夜景", value:usage || number(messages) + " 次", label:usage ? "全年累计处理" : "今年问了", note:scale, teaser:tools.length ? toolLine : sessionsLine}
  };
  for (const x of titles) {
    if (x.milestone) {
      const sample = !tokens || tokens < x.need, shown = sample ? x.need : tokens;
      albums[x.id] = {title:x.name, value:tokenLabel(shown), label:sample ? "我的下个目标" : "全年累计处理", note:magnitude(shown),
        sample, threshold:x.need, teaser:sample ? "挑战 " + tokenLabel(x.need) : usage};
    } else if (x.unlocked) {
      albums[x.id] = {title:x.name, value:x.value, label:x.label, note:x.note, teaser:x.value + " " + x.label};
    }
  }
  function caption(id) {
    const a = albums[id], x = titleById(id);
    if (!a) return annual + "。";
    if (a.threshold) return a.sample ? "下一个目标，「" + a.title + "」。挑战 " + a.value + " Token，" + a.note + "。"
      : "今年拿下「" + a.title + "」。我和 AI 累计处理了 " + a.value + " Token，" + a.note + "。";
    if (x) return "今年解锁称号「" + x.name + "」。" + x.brag + (usage && x.id !== "noir" ? annual + "。" : "");
    if (id === "archive") return (team || sessionsLine) + "。" + annual + "。";
    return annual + "。" + (usage ? scale + "。" : "") + "「" + a.title + "」，今年这张归我。";
  }

  return {data, totals, number, tokens, tokenLabel, bookCount, magnitude, md, albums, caption, peakCount, hour, clock, hourTitle,
    day, dayTitle, dayLine, dayCount, partner, partnerPct, firstDay, annual, summary, team, usage, hasBooks, streak, streakStart, streakEnd,
    nightPct, nightAsks, late, modelCount, mainProject, longSession, busyWeekday, weekNames, busiestMonth, cachePct, tools,
    rarity, titles, unlockedTitles, nearTitles, crown, titleFormat, titleById,
    models, namedModels, topModel, totalCny, savedCny, topSpend, pricedShare, coverageLabel, yuan, rate, priceBook, modelsApprox};
})();
