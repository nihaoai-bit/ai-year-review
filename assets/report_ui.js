
(function(){
  "use strict";
  var D = JSON.parse(document.getElementById('payload').textContent);
  var T = D.totals || {};
  var $ = function(s, r){ return (r||document).querySelector(s); };
  var el = function(tag, cls, html){ var e=document.createElement(tag); if(cls) e.className=cls; if(html!=null) e.innerHTML=html; return e; };

  var MONTHS = Array.from({length:12}, (_, index) => String(index + 1).padStart(2, '0'));
  var WEEK = ['日','一','二','三','四','五','六'];

  function nf(n){ return (n||0).toLocaleString('zh-CN'); }
  function tok(n){
    if(n == null) return '未知';
    if(n >= 1e8) return collection.tokenLabel(n);
    if(n >= 1e4) return (n/1e4).toFixed(n>=1e6?0:1) + ' 万';
    return nf(n);
  }
  function pct(a,b){ return b? Math.round(a/b*100) : 0; }
  function dayLabel(s){ if(!s) return ''; var p=s.split('-'); return p[1]+'月'+p[2]+'日'; }
  function dateLabel(s){ if(!s) return ''; var p=s.split('-'); return p[0]+'.'+p[1]+'.'+p[2]; }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }

  var tip = $('#tip');
  function showTip(html, x, y){
    tip.innerHTML = html; tip.style.opacity = 1;
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var left = Math.min(window.innerWidth - w - 12, Math.max(12, x - w/2));
    var top = y - h - 14; if(top < 8) top = y + 18;
    tip.style.left = left + 'px'; tip.style.top = top + 'px';
  }
  function hideTip(){ tip.style.opacity = 0; }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function activate(node, action) {
    node.setAttribute('role', 'button');
    node.tabIndex = 0;
    node.addEventListener('click', action);
    node.addEventListener('keydown', function(event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        action();
      }
    });
  }

  if (!reducedMotion) {
    const desktopPointer = matchMedia('(hover: hover) and (pointer: fine)');
    for (const action of document.querySelectorAll('[data-mascot-action]')) {
      action.addEventListener('pointermove', (event) => {
        if (!desktopPointer.matches || event.pointerType !== 'mouse') return;
        const box = action.getBoundingClientRect();
        action.style.setProperty('--q-dx', ((event.clientX - box.left) / box.width - .5) * 9 + 'px');
        action.style.setProperty('--q-dy', ((event.clientY - box.top) / box.height - .5) * 6 + 'px');
      });
      action.addEventListener('pointerleave', () => {
        action.style.removeProperty('--q-dx');
        action.style.removeProperty('--q-dy');
      });
      action.addEventListener('click', (event) => {
        const box = action.getBoundingClientRect();
        const ripple = document.createElement('span');
        ripple.setAttribute('aria-hidden', 'true');
        ripple.className = 'q-ripple';
        ripple.style.left = (event.detail ? event.clientX - box.left : box.width / 2) + 'px';
        ripple.style.top = (event.detail ? event.clientY - box.top : box.height / 2) + 'px';
        action.append(ripple);
        ripple.addEventListener('animationend', () => ripple.remove(), {once:true});
        setTimeout(() => ripple.remove(), 620);
      });
    }
  }

  var toolsWithData = (D.tools||[]).filter(function(t){ return (t.sessions||0) > 0; });
  /* ---------------- numbers ---------------- */
  const stamp=(D.as_of||D.generated_at||'').replace('T',' ').slice(0,19);
  const tk=(D.tools||[]).filter(t=>t.sessions || t.usage_records);
  const exact=n=>n==null?'未知':nf(n);
  const rest=t=>t.tokens==null || (t===T && t.cached_input==null)?null:t.tokens-(t.cached_input??0);
  const cachedPct=T.tokens && T.cached_input!=null?(100*T.cached_input/T.tokens).toFixed(2)+'%':'';
  const detail=[
    [T.tokens_in,'总输入 · 含缓存读取'],
    [T.cached_input,'其中已知缓存读取'+(cachedPct?' · 占总量 '+cachedPct:'')],
    [T.tokens_out,'总输出 · 含已记录的推理'],
    [rest(T),'扣除已知缓存后的处理量']
  ];
  detail.forEach(([v,label])=>{
    const card=el('div','num'),n=el('b',null,tok(v));
    n.title=exact(v);card.append(n,el('span',null,label));$('#numGrid').append(card);
  });
  const modesUsage=[
    [t=>t.tokens,'输入 + 输出。'+(cachedPct?'缓存读取占总量的 '+cachedPct+'，已计入输入。':'命中缓存的内容已包含在输入里。')],
    [rest,'总处理量减去已知的缓存读取。仍含缓存写入、重复输入及缓存未拆分的部分。'],
    [t=>t.tokens_out,'模型返回的输出。工具调用和推理可能包含在内。']
  ];
  const usageSwitch=[...document.querySelectorAll('#usage-mode button')];
  function mix(i){
    const [read,note]=modesUsage[i],total=read(T);
    usageSwitch.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    $('#numTitle').textContent=tok(total);
    $('#numExact').textContent=total==null?'缺少对应记录':nf(total)+' Token';
    $('#numLead').textContent=note;
    const bars=$('#tokenBars');bars.replaceChildren();
    const sorted=tk.filter(t=>t.tokens!=null).sort((a,b)=>(read(b)??-1)-(read(a)??-1));
    const strip=$('#shareStrip');strip.replaceChildren();
    const sum=sorted.reduce((n,t)=>n+(read(t)||0),0);
    if(sum){
      const track=el('div','share-track'),legend=el('div','share-legend');
      sorted.forEach((t,k)=>{
        const part=(read(t)||0)/sum;
        if(part<=0)return;
        const seg=el('i');seg.style.flexGrow=String(part);seg.dataset.k=String(Math.min(k,4));
        seg.title=t.name+' · '+(part*100).toFixed(1)+'%';track.append(seg);
        if(part>=.005){
          const key=el('span');key.dataset.k=String(Math.min(k,4));
          key.append(el('b',null,esc(t.name)),el('em',null,(part*100).toFixed(1)+'%'));legend.append(key);
        }
      });
      strip.append(track,legend);
    }
    for(const t of sorted){
      const row=el('div','tokbar'),nm=el('b'),tb=el('div','tb'),fill=el('i');
      nm.textContent=t.name;
      const value=read(t);
      if(value)fill.style.width=Math.max(.4,value/(read(sorted[0])||1)*100).toFixed(3)+'%';
      else fill.style.width='0%';
      tb.append(fill); row.title=exact(value);
      row.append(nm,tb,el('div','tv',tok(value)));bars.append(row);
    }
    if(!sorted.length) bars.textContent='没有可核对的用量记录。';
  }
  usageSwitch.forEach((b,i)=>b.addEventListener('click',()=>mix(i)));
  mix(0);
  const unknownCache=T.cache_unknown_records||0;
  const missing=tk.filter(t=>t.tokens==null).map(t=>t.name);
  const partial=tk.filter(t=>t.token_coverage==='partial').map(t=>t.name);
  $('#numHint').textContent='截至 '+stamp+'，共 '+nf(T.usage_records)+' 条有效用量记录。'+
    (partial.length?'有 '+nf(T.unknown_replies)+' 条回复记录缺少有效用量。':'')+
    (missing.length?missing.join('、')+' 用量未知。':'')+'各项数值均不能直接换算为账单金额。';
  $('#cut-label').textContent='截至 '+stamp;
  const labels=['工具','总处理量','输入','其中缓存读取','输出','扣除已知缓存','有效记录','未记用量的回复','缓存未拆分的输入'];
  const values=t=>[t.name||'合计',t.tokens,t.tokens_in,t.cached_input,t.tokens_out,rest(t),t.usage_records,t.unknown_replies,t.cache_unknown_input];
  const entries=[...tk,T].map(values);
  const ledger=$('#usage-ledger');
  for(const [title,...numbers] of entries){
    const line=el('div','ledger-row'),name=el('strong');
    name.textContent=title;line.append(name);
    numbers.forEach((v,i)=>{
      const cell=el('div','ledger-value');
      cell.append(el('span',null,labels[i+1]),el('b',null,exact(v)));line.append(cell);
    });
    ledger.append(line);
  }
  const cx=tk.find(t=>t.id==='codex');
  $('#check-hint').textContent=(cx && cx.counter_matches!=null?'Codex 有 '+nf(cx.counter_matches)+' 条响应与线程累计增量一致。':'')+
    (unknownCache?nf(unknownCache)+' 条记录未单列缓存，对应 '+nf(T.cache_unknown_input)+' 个输入 Token，扣除已知缓存时保留这部分输入。':'')+
    '缺失的用量不作估算。';
  $('#save-ledger').onclick=()=>{
    const rows=[['截至时间',...labels],...entries.map(line=>[D.as_of||D.generated_at,...line])];
    const csv=rows.map(row=>row.map(v=>'"'+String(v??'未知').replace(/"/g,'""')+'"').join(',')).join('\r\n');
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
    link.download='AI用量对账-'+D.year+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
  };


  /* ---------------- tool timeline ---------------- */
  var year = parseInt(D.year, 10);
  var yStart = new Date(year, 0, 1).getTime();
  var yEnd = new Date(year, 11, 31).getTime();
  function xPos(dayStr){
    if(!dayStr) return null;
    var p = dayStr.split('-').map(Number);
    var t = new Date(p[0], p[1]-1, p[2]).getTime();
    return Math.max(0, Math.min(1, (t - yStart) / (yEnd - yStart)));
  }
  var tl = $('#timeline');
  var axis = el('div','tl-axis');
  MONTHS.forEach(function(m, i){
    var t = el('div','tl-tick');
    t.style.left = (xPos(year + '-' + m + '-01')*100).toFixed(2) + '%';
    t.textContent = parseInt(m, 10) + '月';
    axis.appendChild(t);
  });
  tl.appendChild(axis);

  var toolData = toolsWithData.slice().sort(function(a,b){ return (a.first_day||'').localeCompare(b.first_day||''); });
  toolData.forEach(function(t){
    var x1 = xPos(t.first_day), x2 = xPos(t.last_day);
    if(x1 == null) return;
    if(x2 == null || x2 < x1) x2 = x1;

    var item = el('div','tl-item');
    var nm = el('div','tl-name'); nm.textContent = t.name; nm.title = t.name;
    var track = el('div','tl-track');

    var bar = el('div','tl-bar');
    bar.style.left = (x1*100).toFixed(2) + '%';
    bar.style.width = Math.min((1-x1)*100, Math.max(0.6, (x2-x1)*100)).toFixed(2) + '%';

    var dot = el('div','tl-dot');
    dot.style.left = (x1*100).toFixed(2) + '%';

    var dt = el('div','tl-date' + (x1 > 0.71 ? ' left' : ''));
    dt.textContent = dateLabel(t.first_day);
    dt.style.left = (x1*100).toFixed(2) + '%';

    track.appendChild(bar); track.appendChild(dot); track.appendChild(dt);
    item.appendChild(nm); item.appendChild(track);
    activate(item, function(){
      [].slice.call(tl.querySelectorAll('.tl-item')).forEach(function(n){ n.classList.remove('on'); });
      item.classList.add('on');
      renderToolDetail(t);
    });
    tl.appendChild(item);
  });
  const lastTool = tl.querySelector('.tl-item:last-child');
  if (lastTool) lastTool.click();
  else $('#toolDetail').textContent = '暂无可展示的工具日期。';

  function renderToolDetail(t){
    var box = $('#toolDetail');
    const topModels = collection.namedModels
      .map(m => ({name:m.label, usage:m.tools.find(part => part.tool === t.name)}))
      .filter(m => m.usage?.known).sort((a,b) => b.usage.tokens - a.usage.tokens).slice(0,3);
    var span = '';
    if(t.first_day && t.last_day){
      var d1 = new Date(t.first_day), d2 = new Date(t.last_day);
      span = Math.max(1, Math.round((d2-d1)/86400000) + 1) + ' 天';
    }
    box.innerHTML =
      '<div class="td-head">' +
        '<b>' + esc(t.name) + '</b>' +
        '<span>' + dateLabel(t.first_day) + (t.last_day && t.last_day !== t.first_day ? ' → ' + dateLabel(t.last_day) : '') + '</span>' +
      '</div>' +
      '<div class="row">' +
        '<div class="kv"><b>' + nf(t.msgs||0) + '</b>次提问</div>' +
        '<div class="kv"><b>' + nf(t.sessions||0) + '</b>场会话</div>' +
        '<div class="kv"><b>' + (t.active_days||0) + '</b>个活跃日</div>' +
        '<div class="kv"><b>' + tok(t.tokens) + '</b>Token</div>' +
        (span ? '<div class="kv"><b>' + span + '</b>使用跨度</div>' : '') +
        (topModels.length ? '<div class="kv kv-wide"><b>' + esc(topModels.map(m => m.name).join(' / ')) + '</b><a href="#models">常用模型 · 查看用量和费用 ↗</a></div>' : '') +
      '</div>' +
      (t.note ? '<p class="td-note">' + esc(t.note) + '</p>' : '');
  }

  /* ---------------- projects ---------------- */
  var projs = (D.projects||[]).slice();

  var topShare = projs[0] && T.messages ? pct(projs[0].msgs, T.messages) : 0;
  $('#projLead').textContent = T.projects + ' 个项目有可验证的归属。';
  (function(){
    var byMsgs = projs.slice().sort(function(a,b){ return (b.msgs||0)-(a.msgs||0); })[0];
    var byDays = projs.slice().sort(function(a,b){ return (b.days||0)-(a.days||0); })[0];
    var assigned = projs.reduce(function(n,p){ return n+(p.msgs||0); },0);
    var facts = [
      [nf(T.projects) + ' 个', '已归属项目'],
      [byMsgs ? pct(byMsgs.msgs, assigned) + '%' : '—', '主打项目的提问占比'],
      [byDays ? byDays.days + ' 天' : '—', '最长线项目的活跃日']
    ];
    facts.forEach(function(f){
      var item = el('div');
      item.append(el('dt', null, esc(f[1])), el('dd', null, esc(f[0])));
      $('#projStats').appendChild(item);
    });
  })();
  if (D.unassigned) {
    $('#projectReview').hidden = false;
    $('#reviewSummary').textContent = D.unassigned.sessions + ' 场会话待确认 · ' + D.unassigned.msgs + ' 次提问';
    (D.project_review || []).forEach(function(session) {
      const entry = el('div');
      const title = el('b');
      title.textContent = session.title || '无标题';
      const info = el('small');
      info.textContent = session.day + ' · ' + session.tool_name + ' · ' + session.msgs + ' 次提问 · ' + session.id;
      entry.append(title, info);
      $('#reviewList').appendChild(entry);
    });
  }

  var mode = 'msgs';
  let showAll = false;
  const moreProjects = $('#all-projects');
  moreProjects.addEventListener('click', () => {showAll = !showAll; renderProjects();});
  var modes = [['msgs','按提问数'],['tokens','按 Token'],['days','按天数']];
  modes.forEach(function(m, i){
    var b = el('button','tab' + (i===0?' on':''), m[1]);
    b.setAttribute('aria-pressed', String(i === 0));
    b.addEventListener('click', function(){
      mode = m[0];
      [].slice.call($('#projTabs').children).forEach(function(n){ n.classList.remove('on'); n.setAttribute('aria-pressed','false'); });
      b.classList.add('on'); b.setAttribute('aria-pressed','true');
      renderProjects();
    });
    $('#projTabs').appendChild(b);
  });

  function renderProjects(){
    var list = projs.slice().sort(function(a,b){ return (b[mode]||0) - (a[mode]||0); }).slice(0, showAll ? projs.length : 8);
    moreProjects.hidden = projs.length <= 8;
    moreProjects.textContent = showAll ? '收起索引 ↑' : '查看全部 ' + projs.length + ' 个项目 ↓';
    moreProjects.setAttribute('aria-expanded', String(showAll));
    var max = list.length ? (list[0][mode]||1) : 1;
    var box = $('#projList');
    box.innerHTML = '';
    if (!list.length) box.textContent = '暂无可确认的项目。';
    list.forEach(function(p, i){
      var row = el('div','pr' + (i < 3 ? ' podium podium-' + (i+1) : ''));
      row.innerHTML =
        '<div class="pr-rank">' + String(i+1).padStart(2,'0') + '</div>' +
        '<div class="pr-name" title="' + esc(p.path||p.name) + '">' + esc(p.name) + '</div>' +
        '<div class="pr-track"><div class="pr-fill"></div></div>' +
        '<div class="pr-val">' + (mode==='tokens' ? tok(p.tokens) : nf(p[mode]||0)) + '</div>';
      var det = el('div','pr-detail');
      det.innerHTML =
        esc(p.evidence || '') + (p.path ? ' · ' + esc(p.path) : '') + '<br>' +
        '<span class="pr-meta">' +
          esc((p.tools||[]).join(' · ')) + ' · ' +
          p.sessions + ' 场会话 · ' + p.days + ' 天 · ' +
          dateLabel(p.first_day) + ' → ' + dateLabel(p.last_day) +
        '</span>';
      row.setAttribute('aria-expanded','false');
      activate(row, function(){ row.setAttribute('aria-expanded',String(det.classList.toggle('open'))); });
      box.appendChild(row); box.appendChild(det);
      $('.pr-fill', row).style.width = ((p[mode] || 0) / max * 100) + '%';
    });
  }
  renderProjects();

  /* ---------------- heatmap ---------------- */
  var dayMap = {};
  (D.days||[]).forEach(function(d){ dayMap[d.d] = d; });
  var cells = [];
  for(var d = new Date(year,0,1); d.getFullYear() === year; d.setDate(d.getDate()+1)){
    var key = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    cells.push({d:key, wd:d.getDay(), v:dayMap[key]||null});
  }
  var maxTok = 0;
  (D.days||[]).forEach(function(x){ if(x.tokens > maxTok) maxTok = x.tokens; });
  function level(v){
    if(!v || !v.tokens) return v && v.msgs ? '1' : '0';
    var r = v.tokens / (maxTok || 1);
    if(r > .62) return '5';
    if(r > .34) return '4';
    if(r > .14) return '3';
    if(r > .04) return '2';
    return '1';
  }
  var heat = $('#heat');
  var pad = cells[0].wd;
  var totalCols = Math.ceil((cells.length + pad) / 7);
  heat.style.gridTemplateColumns = 'repeat(' + totalCols + ',minmax(0,1fr))';
  MONTHS.forEach(function(m, mi){
    var firstOfMonth = cells.findIndex(function(c){ return c.d === year + '-' + m + '-01'; });
    if(firstOfMonth < 0) return;
    var col = Math.floor((firstOfMonth + pad) / 7);
    var t = el('span', null, m + '月');
    t.style.left = ((col + .5) / totalCols * 100).toFixed(2) + '%';
    $('#heatMonths').appendChild(t);
  });
  for(var i=0;i<pad;i++){ heat.appendChild(el('div','cell')).style.visibility='hidden'; }
  cells.forEach(function(c){
    var cell = el('div','cell');
    cell.setAttribute('data-l', level(c.v));
    cell.dataset.day = c.d;
    cell.addEventListener('mousemove', function(e){
      if(!c.v){ showTip('<b>' + dateLabel(c.d) + '</b> · 无本机记录', e.clientX, e.clientY); return; }
      showTip('<b>' + dateLabel(c.d) + '</b><br>' + c.v.msgs + ' 次提问 · ' + tok(c.v.tokens) + ' token<br>' +
              c.v.first + ' – ' + c.v.last + (c.v.tools.length ? ' · ' + esc(c.v.tools.join('/')) : ''), e.clientX, e.clientY);
    });
    cell.addEventListener('mouseleave', hideTip);
    if (c.v) {
      cell.tabIndex = 0;
      cell.setAttribute('role','button');
      cell.setAttribute('aria-label', dateLabel(c.d) + '，' + c.v.msgs + ' 次提问');
      cell.addEventListener('keydown', function(event) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); cell.click(); }
      });
    }
    cell.addEventListener('click', function(){
      [].slice.call(heat.children).forEach(function(n){ n.classList.remove('on'); });
      cell.classList.add('on');
      var card = $('#daycard');
      if(!c.v){ card.innerHTML = '<b>' + dateLabel(c.d) + '</b> 这天暂无本机记录。'; return; }
      card.innerHTML = '<b class="dc-date">' + dateLabel(c.v.d) + '<small>周' + WEEK[c.wd] + '</small></b>' +
        '<span><b>' + nf(c.v.msgs) + '</b>次提问</span><span><b>' + nf(c.v.sessions) + '</b>场会话</span>' +
        '<span><b>' + tok(c.v.tokens) + '</b>Token</span><span><b>' + c.v.first + ' → ' + c.v.last + '</b>首末记录</span>' +
        (c.v.tools.length ? '<span class="dc-tools">' + esc(c.v.tools.join(' · ')) + '</span>' : '');
    });
    heat.appendChild(cell);
  });
  var peakDay = (D.days||[]).slice().sort(function(a,b){ return (b.msgs||0)-(a.msgs||0) || a.d.localeCompare(b.d); })[0];
  if (peakDay) { var peakCell = heat.querySelector('[data-day="' + peakDay.d + '"]'); if (peakCell) peakCell.click(); }
  var busiest = (D.days||[]).filter(x => x.tokens != null).sort((a,b) => b.tokens - a.tokens)[0];
  $('#heatStat').textContent = busiest
    ? '用量最高日 · ' + dateLabel(busiest.d) + '，' + tok(busiest.tokens) + ' token'
    : '';

  /* ---------------- rhythm ---------------- */
  var hh = D.hour_hist || new Array(24).fill(0);
  var maxH = Math.max.apply(null, hh) || 1;
  var peakHour = hh.indexOf(Math.max.apply(null, hh));
  var nightMsgs = hh.slice(0,6).reduce(function(a,b){return a+b;},0);
  var nightShare = pct(nightMsgs, T.messages);
  var hoursBox = $('#hours');
  hh.forEach(function(v, h){
    var col = el('div','hcol' + (h<6?' night':'') + (h===peakHour?' peak':''));
    var bar = el('div','hbar');
    bar.style.height = Math.max(1.5, v/maxH*84) + '%';
    var lab = el('div','hlabel', (h%3===0 ? String(h) : ' '));
    col.appendChild(bar); col.appendChild(lab);
    col.addEventListener('mousemove', function(e){ showTip('<b>' + h + ':00</b> · ' + v + ' 次提问', e.clientX, e.clientY); });
    col.addEventListener('mouseleave', hideTip);
    hoursBox.appendChild(col);
  });
  var peakName = peakHour < 5 ? '凌晨' : peakHour < 9 ? '清早' : peakHour < 12 ? '上午' : peakHour < 14 ? '中午' : peakHour < 18 ? '下午' : peakHour < 23 ? '晚上' : '深夜';
  $('#rhythmTitle').textContent = peakHour <= 4
    ? '你的黄金时段，是' + peakName + ' ' + peakHour + ' 点'
    : '你最常在' + peakName + ' ' + peakHour + ':00 敲键盘';
  $('#rhythmLead').innerHTML = '把每一条提问按小时摊开，你的作息就露出来了。0–6 点占了全部的 <b>' + nightShare + '%</b>。';

  var avgStart = '', avgEnd = '';
  if((D.days||[]).length){
    var s = 0, e = 0, n = 0;
    D.days.forEach(function(x){
      if(!x.first || !x.last) return;
      var a = x.first.split(':'), b = x.last.split(':');
      var av = (+a[0])*60 + (+a[1]), bv = (+b[0])*60 + (+b[1]);
      if(bv < av) bv += 24*60;
      s += av; e += bv; n++;
    });
    if(n){
      var m1 = Math.round(s/n) % 1440, m2 = Math.round(e/n) % 1440;
      avgStart = String(Math.floor(m1/60)).padStart(2,'0') + ':' + String(m1%60).padStart(2,'0');
      avgEnd = String(Math.floor(m2/60)).padStart(2,'0') + ':' + String(m2%60).padStart(2,'0');
    }
  }
  var metricsData = [
    [String(peakHour).padStart(2,'0') + ':00', '最活跃的整点，' + hh[peakHour] + ' 次提问'],
    [avgStart ? avgStart + ' → ' + avgEnd : '未知', '日均首条至末条记录'],
    [nightShare + '%', '提问发生在 0–6 点'],
    [tok(T.usage_days ? Math.round(T.tokens / T.usage_days) : null), '有用量记录时的日均 Token']
  ];
  metricsData.forEach(function(m){
    var box = el('div','metric');
    box.innerHTML = '<b>' + esc(m[0]) + '</b><span>' + esc(m[1]) + '</span>';
    $('#metrics').appendChild(box);
  });

  /* ---------------- night ---------------- */
  var ln = D.latest_night;
  if(ln){
    var durMin = Math.max(0, Math.round((ln.end - ln.start)/60));
    var durTxt = '记录从 ' + ln.start_hm + ' 到 ' + ln.end_hm + '，跨度 ' + durMin + ' 分钟。';
    $('#nightCard').innerHTML =
      '<div class="t">' + esc(ln.end_hm) + '</div>' +
      '<div class="meta">' + esc(ln.tool_name) + ' · ' + esc(ln.project) + '。' + durTxt + '</div>';
  } else {
    $('#nightCard').textContent = '暂无凌晨会话记录。';
  }
  var nightSessions = (D.sessions||[]).filter(function(s){
    return s.msgs && parseInt(s.end_hm, 10) < 6;
  });
  var strip = $('#nightStrip');
  strip.innerHTML = '<div class="strip-line"></div>';
  [0,1,2,3,4,5,6].forEach(function(h){
    var lab = el('div','strip-lab'); lab.textContent = h + ':00';
    lab.style.left = (h/6*100) + '%';
    strip.appendChild(lab);
  });
  nightSessions.forEach(function(s){
    var p = s.end_hm.split(':');
    var mins = (+p[0])*60 + (+p[1]);
    var left = Math.min(100, mins/(6*60)*100);
    var dot = el('div','dot' + (ln && s.start === ln.start ? ' hot' : ''));
    dot.style.left = left + '%';
    dot.addEventListener('mousemove', function(e){
      showTip('<b>' + dateLabel(s.day) + ' ' + s.end_hm + '</b><br>' + esc(s.project) + ' · ' + esc(s.tool_name), e.clientX, e.clientY);
    });
    dot.addEventListener('mouseleave', hideTip);
    strip.appendChild(dot);
  });
  $('#nightHint').textContent = '每个点是一场在 0–6 点之间结束的会话，一共 ' + nightSessions.length + ' 场。横向位置就是收工时间。';
  (function(){
    var nightDays = {};
    nightSessions.forEach(function(s){ nightDays[s.day] = 1; });
    var after3 = nightSessions.filter(function(s){ return parseInt(s.end_hm, 10) >= 3; }).length;
    [[nf(nightSessions.length), '场凌晨收工'], [nf(Object.keys(nightDays).length), '个夜里加班'], [nf(after3), '场熬过 3 点']].forEach(function(m){
      var box = el('div');
      box.append(el('b', null, esc(m[0])), el('span', null, esc(m[1])));
      $('#nightStats').appendChild(box);
    });
  })();

  /* ---------------- persona ---------------- */
  if (!hh.some(Boolean)) {
    $('#rhythmTitle').textContent = '提问发生在几点';
    $('#rhythmLead').textContent = '本机缺少小时分布记录。';
    $('#metrics').hidden = true;
  }
  /* ---------------- sources ---------------- */
  var rows = (D.tools||[]).map(function(t){
    const status = {full:'日志可读', partial:'部分可读', summary:'仅索引', footprint:'仅文件痕迹',
                    locked:'无法读取', empty:'空目录', error:'解析失败', unreadable:'无法读取'};
    const coverage = {recorded:'有用量记录', partial:'部分用量可读', unknown:'用量未知'};
    const count = t.status === 'footprint' ? '约 ' + t.footprint_days + ' 天有文件痕迹' : t.sessions + ' 场会话';
    const usage = t.tokens == null ? '未知' : nf(t.tokens) + ' · ' + t.usage_days + ' 天';
    return '<tr><td>' + esc(t.name) + '</td><td>' + esc(status[t.status] || t.status) +
      ' · ' + count + '</td><td data-label="用量">' + usage + '<br>' + esc(coverage[t.token_coverage] || '') +
      '</td><td class="source-note">' + esc(t.note || '') + (t.errors ? ' · ' + t.errors + ' 项读取或校验问题' : '') + '</td></tr>';
  }).join('');
  $('#sourceTable').innerHTML =
    '<table><thead><tr><th>工具</th><th>本机记录</th><th>可核验 Token</th><th>说明</th></tr></thead><tbody>' + rows + '</tbody></table>';
  $('#noteBox').textContent = '统计使用本机时区，以记录发生时间归入年度。只登记文件痕迹的工具用量为未知。海报使用总处理量，包含缓存读取和重复输入。同一段上下文可以多次参与处理。书量仅作规模对照，不表示原创字数。书量对照取古登堡版《红楼梦》正文，每部按 cl100k_base 分词为 1,295,357 Token。';

  $('#genAt').textContent = '截至 '+stamp.slice(0,16);

  for (const meter of document.querySelectorAll('.meter')) {
    for (let i=0;i<40;i++) {
      const bar=document.createElement('i');
      const v = .08 + .75 * Math.abs(Math.sin(i*1.12) * Math.sin(i*.28) * Math.cos(i*.09));
      bar.style.setProperty('--level',(v*100)+'%');
      bar.style.setProperty('--phase',(-i*.13)+'s');
      meter.append(bar);
    }
  }

  const slider = $('#month-slider');
  const monthNames = ['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'];
  const monthlyData = new Map((D.monthly||[]).map(record => [Number(record.m.slice(-2)),record]));
  const dailyData = new Map((D.days||[]).map(day => [day.d,day]));
  const yearMonths = monthNames.map((_,i) => {
    const month = String(i+1).padStart(2,'0');
    const length = new Date(year,i+1,0).getDate();
    const days = Array.from({length},(_,j)=>dailyData.get(year+'-'+month+'-'+String(j+1).padStart(2,'0')));
    const record = monthlyData.get(i+1);
    return {days, messages:record?.msgs ?? days.reduce((n,day)=>n+(day?.msgs||0),0),
      active:record?.days ?? days.filter(Boolean).length};
  });
  const wave = $('#daily-wave');
  const pen = wave.getContext('2d');
  const peak = Math.max(1,...yearMonths.flatMap(month=>month.days.map(day=>day?.msgs||0)));
  function drawWave() {
    if (!pen) return;
    const W=wave.width,H=wave.height;
    pen.clearRect(0,0,W,H);
    const ink = pen.createLinearGradient(0,0,0,H);
    ink.addColorStop(0,'#ffe5ac'); ink.addColorStop(.65,'#ffa125'); ink.addColorStop(1,'#d05c0d');
    pen.fillStyle=ink;
    pen.shadowColor='#ff7d19'; pen.shadowBlur=3;
    yearMonths.forEach((month,i) => {
      const step=W/(12*month.days.length);
      month.days.forEach((day,j) => {
        if (!day?.msgs) return;
        const h=(H-10)*day.msgs/peak;
        pen.fillRect(W*i/12+j*step,H-Math.max(2,h)-2,Math.max(1,step*.8),Math.max(2,h));
      });
    });
    pen.shadowBlur=0;
  }
  const picks=$('.pick-months');
  yearMonths.forEach((month,i)=>{
    const pick=document.createElement('button');
    pick.type='button';pick.setAttribute('aria-label',monthNames[i]+'，'+nf(month.messages)+' 次提问');
    pick.title=monthNames[i]+' · '+nf(month.messages)+' 次提问';
    pick.addEventListener('click',()=>setMonth(i+1));picks.append(pick);
  });
  function setMonth(value) {
    const index=Math.min(11,Math.max(0,Number(value)-1)), current=yearMonths[index];
    slider.value=String(index+1);
    slider.setAttribute('aria-valuetext',monthNames[index]);
    slider.style.setProperty('--fill',(index/11*100)+'%');
    $('#wave-grid').style.setProperty('--progress',((index+.5)/12*100)+'%');
    $('#month-name').textContent=monthNames[index];
    $('#month-messages').textContent=nf(current.messages);
    $('#month-days').textContent=nf(current.active);
    $('#month-prev').disabled=index===0;$('#month-next').disabled=index===11;
    [...picks.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  }
  {
    const busiestMonth=yearMonths.reduce((best,m,i)=>m.messages>yearMonths[best].messages?i:best,0);
    const top=(D.days||[]).slice().sort((a,b)=>(b.msgs||0)-(a.msgs||0) || a.d.localeCompare(b.d))[0];
    const facts=[
      ['全年提问',nf(T.messages)],
      ['最忙一天',top?dayLabel(top.d).replace(/^0/,'')+' · '+nf(top.msgs)+' 问':'—'],
      ['最长连播',collection.streak?collection.streak+' 天':'—'],
      ['高峰月份',yearMonths[busiestMonth].messages?monthNames[busiestMonth]:'—']
    ];
    for(const [k,v] of facts){
      const item=el('div');item.append(el('dt',null,esc(k)),el('dd',null,esc(v)));$('#waveFacts').append(item);
    }
  }
  let latest=yearMonths.map(m=>m.active||m.messages).reduce((last,n,i)=>n?i+1:last,1);
  drawWave();setMonth(latest);
  slider.addEventListener('input',()=>setMonth(slider.value));
  $('#month-prev').addEventListener('click',()=>setMonth(Number(slider.value)-1));
  $('#month-next').addEventListener('click',()=>setMonth(Number(slider.value)+1));

  // Project a rectangular, independently downloadable cover onto the photographed tray.
  const tray=$('.tray'), paper=$('.paper-plane');
  function alignSleeve() {
    if (!tray.clientWidth || !tray.clientHeight) return;
    // Top left, top right and bottom corners in the 695 × 613 equipment plate.
    const sx=tray.clientWidth/695,sy=tray.clientHeight/613;
    const topWidth=360*sx, bottomWidth=511*sx;
    const w=topWidth,h=w*4/3, ratio=topWidth/bottomWidth;
    const x0=208*sx,y0=78*sy,x1=114*sx,y1=539*sy;
    paper.style.width=w+'px';paper.style.height=h+'px';
    paper.style.transform='matrix3d('+[1,0,0,0,(x1*ratio-x0)/h,(y1*ratio-y0)/h,0,(ratio-1)/h,0,0,1,0,x0,y0,0,1].join(',')+')';
  }
  if ('ResizeObserver' in window) new ResizeObserver(alignSleeve).observe(tray);
  window.addEventListener('resize',alignSleeve);
  document.addEventListener('chapterchange',event=>{
    if(event.detail==='studio') alignSleeve();
  });


  const pages = [...document.querySelectorAll('main > .leaf')];
  const names = {home:'总览',story:'年度故事',calendar:'节律与日历',numbers:'工具用量',models:'模型与花费',projects:'项目明细',studio:'保存分享'};
  // 一套导航：首页是总览；故事页自带播放器；B 面四页和封套工坊共用顶栏，可回首页，也可回到上次看到的故事页。
  const routes = {monthly:['calendar','wave-grid'],daily:['calendar','daily'],rhythm:['calendar','rhythm'],night:['calendar','night'],persona:['calendar','persona'],tools:['numbers','tools'],sources:['numbers','sources'],pricing:['models','pricing']};
  let shown = null;
  function lastStoryPage() { const v = document.getElementById('storyStage')?.dataset.index; return v == null ? -1 : Number(v); }
  function syncAppbar(id) {
    const last = lastStoryPage();
    for (const back of document.querySelectorAll('[data-back]')) {
      back.href = '#page-' + Math.max(0, last);
      back.textContent = last >= 0 ? '◀ 回到报告 · ' + (typeof story !== 'undefined' ? story.pageName(last) : '第 ' + (last + 1) + ' 页') : '▶ 看年度报告';
    }
    for (const a of document.querySelectorAll('.appbar a:not([data-back])')) a.toggleAttribute('aria-current', a.hash === '#' + id);
  }
  function selectChapter(moveFocus) {
    const hash = location.hash.slice(1);
    const isHome = !hash || hash === 'home' || hash === 'cover' || hash === 'main';
    const isStory = /^(page|story)(-\w+)?$/.test(hash);
    const route = isHome ? ['home'] : isStory ? ['story'] : routes[hash] || [pages.some(p => p.id === hash) ? hash : 'home'];
    const page = document.getElementById(route[0]);
    const same = shown === page.id;
    shown = page.id;
    for (const section of pages) {
      section.hidden = section !== page;
      if (!same) section.classList.toggle('leaf-enter', section === page);
    }
    document.body.dataset.leaf = page.id;
    syncAppbar(page.id);
    if (page.id !== 'story') document.title = names[page.id] + ' · ' + D.year + ' AI 年度报告';
    hideTip();
    const target = route[1] ? document.getElementById(route[1]) : null;
    if (target?.matches('details')) target.open = true;
    if (target) target.scrollIntoView({block:'start'});
    else if (!same) window.scrollTo({top:0,behavior:'instant'});
    if (moveFocus && !same) {
      const focusTarget = target || page.querySelector('h1,h2');
      focusTarget.tabIndex = -1;
      focusTarget.focus({preventScroll:true});
    }
    document.dispatchEvent(new CustomEvent('chapterchange',{detail:page.id}));
  }
  window.addEventListener('hashchange',() => selectChapter(true));
  $('.skip').addEventListener('click',event => {
    event.preventDefault();
    const heading = document.querySelector('.leaf:not([hidden]) :is(h1,h2)');
    heading.tabIndex = -1;
    heading.focus();
  });
  selectChapter(false);

})();
