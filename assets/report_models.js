/* B 面 · 模型与花费：每个模型的 Token、按 API 标价折算的花费、每个工具用了哪些模型，以及计价口径。 */
(() => {
  "use strict";
  const C = collection, P = C.priceBook;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const tok = v => v == null ? "未知" : v >= 1e8 ? C.tokenLabel(v) : v >= 1e4 ? (v/1e4).toFixed(v >= 1e6 ? 0 : 1) + " 万" : C.number(v);
  const usd = v => v == null ? "—" : "$" + (v >= 100 ? Math.round(v).toLocaleString("en-US") : v.toFixed(2));

  $("costTitle").textContent = C.totalCny == null ? "未计价" : C.yuan(C.totalCny);
  const totalUsd = C.models.reduce((n, m) => n + (m.usd || 0), 0);
  $("costLead").textContent = C.totalCny == null ? "缺少可计价的模型用量。"
    : "约 " + usd(totalUsd) + "，按 1 美元 = " + C.rate + " 元换算。已计价的模型覆盖 " + C.coverageLabel + " 的 Token。仅为估算，实际付款请以账单为准。" +
      (C.modelsApprox ? "这份数据来自旧版采集，按会话主模型近似；重新采集后按每条记录的模型计算。" : "");
  const grid = $("costGrid");
  [[C.yuan(C.totalCny), "全年折算花费"], [C.yuan(C.savedCny), "缓存估算节省"],
   [C.topSpend ? C.yuan(C.topSpend.cny) : "—", C.topSpend ? "花得最多 · " + C.topSpend.label : "花得最多"],
   [C.topModel ? C.topModel.label : "—", C.topModel ? "Token 最多 · " + Math.round(C.topModel.share*1000)/10 + "%" : "Token 最多"]]
    .forEach(([v, l]) => grid.insertAdjacentHTML("beforeend", '<div class="num"><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>'));

  const bars = $("modelBars"), top = C.namedModels.filter(m => m.known).slice(0, 8), max = top[0]?.tokens || 1;
  bars.innerHTML = top.map(m => '<div class="tokbar model-bar"><b title="' + esc(m.aliases.join("、")) + '">' + esc(m.label) + '</b><div class="tb"><i style="width:' +
    Math.max(.6, m.tokens/max*100).toFixed(2) + '%"></i></div><div class="tv">' + esc(tok(m.tokens)) + ' · ' + esc(m.cny == null ? "未计价" : C.yuan(m.cny)) + '</div></div>').join("");

  $("modelCount").textContent = C.namedModels.length + " 个模型 · 另有 " + (C.models.length-C.namedModels.length) + " 项路由或未标注记录，不计入收藏";
  $("modelTable").innerHTML = '<table class="model-table"><thead><tr><th>#</th><th>模型</th><th>工具</th><th>Token</th><th>占比</th><th>非缓存输入 / 缓存 / 输出</th><th>折算花费</th></tr></thead><tbody>' +
    C.models.map((m, i) => '<tr' + (i >= 12 ? ' class="extra" hidden' : '') + '><td>' + (i+1) + '</td><td><b>' + esc(m.label) + '</b>' + (m.vendor ? '<small>' + esc(m.vendor) + '</small>' : "") +
      (m.isRoute ? '<small>路由或未标注</small>' : '') +
      (m.aliases.length && (m.aliases.length > 1 || m.aliases[0] !== m.label) ? '<small class="alias">' + esc(m.aliases.join("、")) + '</small>' : "") + '</td>' +
      '<td>' + esc(m.tools.map(t => t.tool).join("、")) + '</td><td>' + esc(m.known ? tok(m.tokens) : "未知") + '</td>' +
      '<td><span class="share-cell"><i style="width:' + (m.share*100).toFixed(1) + '%"></i></span>' + (m.known ? (m.share*100).toFixed(1) + "%" : "—") + '</td>' +
      '<td>' + esc(m.known ? tok(Math.max(0, m.tokens_in - m.cached_input)) + " / " + tok(m.cached_input) + " / " + tok(m.tokens_out) : "—") + '</td>' +
      '<td>' + (m.cny == null ? '<span class="unpriced">未计价</span>' : esc(C.yuan(m.cny)) + '<small>' + esc(usd(m.usd)) + '</small>') + '</td></tr>').join("") +
    '</tbody></table>' + (C.models.length > 12 ? '<button type="button" class="text-action" id="modelMore">展开其余 ' + (C.models.length - 12) + ' 个模型 ↓</button>' : '');
  $("modelMore")?.addEventListener("click", e => { document.querySelectorAll("#modelTable tr.extra").forEach(r => r.hidden = false); e.target.remove(); });

  // 各工具分别计算，缺少分项时不按总量分摊。
  const byTool = new Map(C.tools.map(t => [t.name, []]));
  for (const m of C.models) for (const t of m.tools) {
    if (!byTool.has(t.tool)) byTool.set(t.tool, []);
    byTool.get(t.tool).push({...t, label:m.label});
  }
  $("toolModels").innerHTML = [...byTool.entries()].map(([tool, list]) => {
    list.sort((a,b) => b.tokens - a.tokens);
    const sum = list.reduce((n,x) => n + x.tokens, 0);
    const cost = list.some(x => x.cny != null) ? list.reduce((n,x) => n + (x.cny || 0), 0) : null;
    const row = x => {
      const pct = x.known && sum ? (100*x.tokens/sum).toFixed(1) : null;
      return '<li><span>' + esc(x.label) + '<small>' + (x.known ? esc(tok(x.tokens)) + ' Token' : '用量未知') +
        ' · ' + (x.cny == null ? '未计价' : esc(C.yuan(x.cny))) + '</small></span><i style="--p:' + (pct || 0) +
        '%"></i><em>' + (pct == null ? '—' : pct + '%') + '</em></li>';
    };
    return '<article class="tool-card"><header><b>' + esc(tool) + '</b><span>' +
      (sum ? esc(tok(sum)) + ' Token' : '用量未知') + (cost == null ? '' : ' · 约 ' + esc(C.yuan(cost))) + '</span></header>' +
      (list.length ? '<ol>' + list.slice(0,5).map(row).join('') + '</ol>' : '<p class="hint">未记录可识别的模型用量</p>') +
      (list.length > 5 ? '<details><summary>其余 ' + (list.length-5) + ' 个模型</summary><ol>' + list.slice(5).map(row).join('') + '</ol></details>' : '') + '</article>';
  }).join("") || '<p class="hint">没有可识别的模型记录。</p>';

  $("priceNote").innerHTML = '<p>' + esc(P.note || "") + '</p><p>价目快照 ' + esc(P.as_of || "") + '，来源：' + esc(P.source || "") + '。汇率按 1 美元 = ' + C.rate + ' 元。</p>';
  $("priceTable").innerHTML = '<table><thead><tr><th>模型</th><th>输入</th><th>缓存读取</th><th>输出</th></tr></thead><tbody>' +
    (P.models || []).filter(m => m.price && m.id !== "free").map(m => '<tr><td>' + esc(m.label) + '</td><td>$' + m.price[0] + '</td><td>$' + m.price[1] + '</td><td>$' + m.price[2] + '</td></tr>').join("") +
    '</tbody></table><p class="hint">单位：美元 / 百万 Token。价目表里没有的模型标为「未计价」，不参与合计。</p>';
})();
