(function () {
  "use strict";
  const data = JSON.parse(document.querySelector("#payload").textContent);
  const t = data.totals;
  const portrait = document.querySelector("#poster-preview");
  const studio = document.querySelector("#studio");
  const sleeveArtwork = document.querySelector("#sleeve-plate");
  const status = document.querySelector("#share-status");
  const feedback = document.querySelector(".share-feedback");

  let feedbackTimeout;

  function say(message, timeout = 0) {
    clearTimeout(feedbackTimeout);
    feedback.hidden = !message;
    status.textContent = message;
    if (timeout) feedbackTimeout = setTimeout(() => say(""), timeout);
  }

  const captionBox = document.querySelector("#poster-caption");
  const canvas = document.createElement("canvas");
  const heroArtwork = document.querySelector("#scene-hero");
  const cn = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
  const serif = 'Georgia, "Songti SC", SimSun, serif';
  const sans = '"Bahnschrift", "Arial Narrow", "Segoe UI", sans-serif';
  const mono = '"Consolas", "SF Mono", "Menlo", monospace';

  const themes = { archive:{paper:"#111326",ink:"#fff4f6",accent:"#ffcfad",faint:"#cac3e0",line:"#615d8c"} };
  const sizes = { poster:{w:1080,h:1440}, tall:{w:1080,h:1920}, square:{w:1080,h:1080} };

  let theme = "mixtape";
  let size = "poster";
  let imageReady = false;
  let posterRefresh = 0;
  // 每枚称号对应自己的插画和铭牌；原有九款保留专属版式，新称号用通用版式。
  const classicThemes = ["ivory","film","noir","aurora","cyber","matrix","ruby","symphony","cosmos"];
  const generic = {
    gramophone:{}, tincan:{cold:true}, nightowl:{cold:true}, dawn:{}, earlybird:{ink:"dark"}, weekend:{},
    hundred:{}, fullmoon:{cold:true}, band:{}, timbre:{}, partner:{}, label:{}, anthem:{}, saga:{}, echo:{cold:true},
    soulmate:{}, topspend:{}, cost1k:{}, cost10k:{}, cost100k:{}
  };
  const currentAlbum = () => collection.albums[theme];
  const currentTitle = () => currentAlbum()?.title || (theme==="mixtape"?"年度混音带":"角色夜景");

  const nf = (n) => Number(n || 0).toLocaleString("zh-CN");
  function type(ctx, text, x, y, opt) {
    const { size: sz, color, weight = 400, face = sans, align = "left", width } = opt;
    ctx.font = weight + " " + sz + "px " + face;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    if (width) ctx.fillText(text, x, y, width); else ctx.fillText(text, x, y);
  }

  function rules(ctx, color, coords) {
    ctx.strokeStyle = color; ctx.lineWidth = 1.6;
    for (const [x1, y1, x2, y2] of coords) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  }

  const generateCaption = () => collection.caption(theme);
  const lettering = Promise.all(["Sleevebrush","Sleevecut","Sleevenumber"].map(name =>
    document.fonts.load("96px "+name))).catch(()=>{});
  function makePortrait() {
    const paper=document.getElementById("open-proof");
    paper.classList.remove("gilded");
    document.querySelector(".proof-sheet").classList.remove("gilded");
    const {w:W,h:H}=sizes[size];
    const L={W,H,left:77,right:W-77,isSquare:size==="square",isTall:size==="tall"};
    canvas.width=W;canvas.height=H;
    const ctx=canvas.getContext("2d");
    if(!ctx)throw new Error("Canvas unavailable");
    if(theme==="mixtape")makeSleevePortrait(ctx,L);
    else if(theme==="archive")makeArchivePortrait(ctx,L);
    else drawAlbum(ctx,L);
  }
  function makeSleevePortrait(ctx,L) {
    const {W,H}=L, paper='#f1d8b9', ink='#28201c', orange='#cd5721';
    ctx.fillStyle=paper;ctx.fillRect(0,0,W,H);
    const width=Math.min(W,H*.75),height=width*4/3;
    const x=0,y=L.isTall?145:0;
    const regular=!L.isTall && !L.isSquare;
    const album=collection.albums.mixtape;
    ctx.save();
    if(regular){ctx.beginPath();ctx.rect(0,0,W,H*.78);ctx.clip();}
    ctx.drawImage(sleeveArtwork,x,y,width,height);
    ctx.save();ctx.translate(x,y);ctx.scale(width/1080,height/1440);
    ctx.fillStyle=ink;
    ctx.font='italic 900 98px '+sans;ctx.fillText(String(data.year),59,110,350);
    function imprint(value,label,baseline) {
      ctx.save();ctx.translate(108,baseline);ctx.transform(1,0,-.11,1,0,0);
      ctx.font='900 90px '+sans;
      const number=nf(value), numberWidth=ctx.measureText(number).width;
      ctx.font='800 55px '+cn;
      const fullWidth=numberWidth+14+ctx.measureText(label).width;
      ctx.scale(Math.min(1,463/fullWidth),1);
      ctx.font='900 90px '+sans;ctx.fillText(number,0,0);
      ctx.font='800 55px '+cn;ctx.fillText(label,numberWidth+14,-3);
      ctx.restore();
    }
    if(!regular){
      imprint(t.messages,'次提问',1262);
      imprint(t.active_days,'个活跃日',1370);
    }
    ctx.restore();ctx.restore();
    if(L.isSquare) {
      const left=width+16, room=W-left-14;
      ctx.fillStyle=ink;ctx.fillRect(width,0,W-width,H);
      type(ctx,album.label,left,156,{size:30,color:paper,face:cn,width:room});
      const parts=album.value.split(" ");
      type(ctx,parts[0],left,280,{size:86,weight:850,color:"#ffad62",face:sans,width:room});
      type(ctx,parts.slice(1).join(" "),left,350,{size:46,color:paper,face:cn,width:room});
      rules(ctx,orange,[[left,416,W-18,416]]);
      if(collection.hasBooks){
        type(ctx,"处理量相当于",left,516,{size:34,color:paper,face:cn,width:room});
        type(ctx,collection.albums.ivory.value,left,608,{size:44,weight:800,color:"#ffad62",face:cn,width:room});
        type(ctx,"《红楼梦》",left,685,{size:39,color:paper,face:cn,width:room});
      }else type(ctx,album.note,left,560,{size:35,color:paper,face:cn,width:room});
      return;
    }
    if(L.isTall) {
      ctx.fillStyle=ink;ctx.fillRect(0,0,W,y);
      type(ctx,"年度混音带",52,90,{size:44,weight:800,color:paper,face:cn});
      type(ctx,String(data.year),W-52,90,{size:49,weight:800,color:"#ff994d",align:"right"});
    }
    const top=regular?H*.78:y+height, band=H-top, mid=top+band*.56;
    ctx.fillStyle=ink;ctx.fillRect(0,top,W,band);
    ctx.fillStyle=orange;ctx.fillRect(0,top,W,7);
    type(ctx,album.label,56,top+band*.20,{size:39,weight:700,color:paper,face:cn});
    type(ctx,album.value,52,mid,{size:101,weight:850,color:"#ffab64",face:sans,width:976});
    type(ctx,album.note,56,top+band*.78,{size:47,weight:700,color:paper,face:cn,width:969});
    if(regular && collection.summary!==album.note)type(ctx,collection.summary,56,top+band*.936,{size:32,color:"#ddc7b3",face:cn,width:970});
  }

  function makeArchivePortrait(ctx, L) {
    const { W, H, left, right } = L;
    const c = themes.archive;
    const imageTop = Math.round(H * .235);
    const imageBottom = Math.round(H * .755);
    const band = imageBottom - imageTop;
    ctx.fillStyle = c.paper;
    ctx.fillRect(0, 0, W, H);
    const cropLeft = heroArtwork.naturalWidth * .28;
    const cropWidth = heroArtwork.naturalWidth - cropLeft;
    const fit = Math.max(W / cropWidth, band / heroArtwork.naturalHeight);
    const sourceWidth = W / fit;
    const sourceHeight = band / fit;
    ctx.drawImage(heroArtwork, cropLeft + (cropWidth - sourceWidth) * .62,
      (heroArtwork.naturalHeight - sourceHeight) * .37, sourceWidth, sourceHeight,
      0, imageTop, W, band);
    const veil = ctx.createLinearGradient(0, imageTop, 0, imageBottom);
    veil.addColorStop(0, c.paper);
    veil.addColorStop(.10, "rgba(17,19,38,0)");
    veil.addColorStop(.80, "rgba(17,19,38,0)");
    veil.addColorStop(1, c.paper);
    ctx.fillStyle = veil;
    ctx.fillRect(0, imageTop, W, band);
    rules(ctx, c.line, [[left, H * .104, right, H * .104], [left, H * .918, right, H * .918]]);
    type(ctx, "AI YEAR IN REVIEW", left, H * .081, { size: 26, color: c.faint, weight: 700 });
    type(ctx, String(data.year), right, H * .082, { size: 39, color: c.accent, face: serif, align: "right" });
    type(ctx, "我和 AI 的一年", left, H * .192, { size: L.isSquare ? 82 : 107, weight: 700, color: c.ink, face: cn, width: right-left });
    const album=collection.albums.archive;
    const statY=H*.832;
    type(ctx,album.label,left,H*.745,{size:39,weight:650,color:c.ink,face:cn,width:410});
    type(ctx,album.value,left,statY,{size:L.isSquare?76:98,weight:750,color:c.accent,face:serif,width:740});
    type(ctx,album.note,left,H*.898,{size:43,color:c.ink,face:cn,width:right-left});
    type(ctx,collection.team,left,H*.967,{size:37,color:c.faint,face:cn,width:right-left});
  }

  function drawAlbum(ctx, L) {
    const {W,H} = L;
    const album = currentAlbum();
    const image = document.getElementById("art-"+theme);
    const scale = Math.max(W/image.naturalWidth, H/image.naturalHeight);
    const cropWidth = W/scale, cropHeight = H/scale;
    ctx.drawImage(image,(image.naturalWidth-cropWidth)*.5,(image.naturalHeight-cropHeight)*.45,cropWidth,cropHeight,0,0,W,H);
    const margin=62, content=W-2*margin;
    const cream="#fff2ce", gold="#f4d492", red="#911e1c", navy="#173454";
    const display='Sleevecut,"STZhongsong","Songti SC",SimSun,Georgia,serif';
    const numeral='Sleevenumber,Sleevecut,"STZhongsong",SimSun,serif';
    function words(str,x,y,width,sz,ink,face=display,align="left",weight=750) {
      ctx.font=weight+" "+sz+"px "+face;
      const measured=ctx.measureText(str).width;
      const fit=Math.min(1,width/Math.max(1,measured));
      const actual=Math.floor(sz*fit);
      type(ctx,str,x,y,{size:actual,weight,color:ink,face,align});
    }
    function metal(top,h,cold=false) {
      const g=ctx.createLinearGradient(0,top,0,top+h);
      const palette=cold?["#80bcff","#ffffff","#c9fdff","#77adff","#eefeff","#9acdfa"]:
        ["#ed9c39","#fff6c0","#fffce8","#ffbd53","#fff2ae","#d68827"];
      [0,.24,.48,.57,.8,1].forEach((v,i)=>g.addColorStop(v,palette[i]));
      return g;
    }
    function glint(x,y,r,cold) {
      ctx.save();ctx.translate(x,y);ctx.globalCompositeOperation="screen";
      const glow=ctx.createRadialGradient(0,0,0,0,0,r*1.85);
      glow.addColorStop(0,"#fff");glow.addColorStop(.24,cold?"#81f7ff99":"#ffb633aa");glow.addColorStop(1,"#ffffff00");
      ctx.fillStyle=glow;ctx.fillRect(-2*r,-2*r,r*4,r*4);ctx.fillStyle="#fffde1";ctx.beginPath();
      for(let i=0;i<4;i++){ctx.lineTo(0,-r);ctx.lineTo(r*.1,-r*.1);ctx.rotate(Math.PI/2);}
      ctx.fill();ctx.restore();
    }
    function badge(pos) {
      const plate=document.getElementById("crest-"+theme);
      const cold=theme==="aurora" || theme==="symphony" || !!generic[theme]?.cold,flat=theme==="cyber"||theme==="ivory";
      const w=theme==="noir"?990:924,h=Math.min(H*.184,w*plate.naturalHeight/plate.naturalWidth);
      const x=(W-w)/2, y=H*pos-h/2;
      ctx.save();ctx.shadowColor="#150a0499";ctx.shadowBlur=18;ctx.shadowOffsetY=9;
      ctx.drawImage(plate,x,y,w,h);ctx.restore();
      const opt={ruby:[.57,.48],matrix:[.519,.47],cosmos:[.52,.48],cyber:[.49,.48]}[theme]||[.5,.55];
      const mid=x+w*opt[0], cy=y+h*(theme==="aurora"?.554:theme==="ruby"?.53:.51);
      const face=["noir","ruby","cyber","matrix"].includes(theme)?"Sleevebrush": "Sleevecut";
      const fs=Math.min(h*(theme==="noir"?.53:.49),w*opt[1]/album.title.length);
      ctx.save();ctx.font="400 "+fs+"px "+face+", "+display;
      ctx.textAlign="center";ctx.lineJoin="round";
      const measured=ctx.measureText(album.title);
      const by=cy+(measured.actualBoundingBoxAscent-measured.actualBoundingBoxDescent)*.5;
      const ink=theme==="ivory"?red:theme==="cyber"?"#231d38":metal(cy-fs*.47,fs,cold);
      ctx.strokeStyle=flat?"#fff2cd":cold?"#041536":"#431600";ctx.lineWidth=flat?6:8;
      ctx.shadowColor=flat?"#7f36084f":"#000b";ctx.shadowBlur=flat?3:9;ctx.shadowOffsetY=5;
      ctx.strokeText(album.title,mid,by,w*opt[1]);ctx.shadowColor="transparent";
      ctx.fillStyle=ink;ctx.fillText(album.title,mid,by,w*opt[1]);ctx.restore();
      if(!flat){glint(x+w*.21,y+h*.19,21,cold);glint(x+w*.79,y+h*.81,15,cold);}
      const paper=document.getElementById("open-proof");
      for(const node of [paper,document.querySelector(".proof-sheet")]){
        const f=node===paper?Math.min(1,H/1440):1;
        const fx=node===paper?Math.min(1,1440/H):1;
        node.style.setProperty("--plate-center",((pos-.5)*f+.5)*100+"%");
        node.style.setProperty("--plate-size",h/H*100*f+"%");
        node.style.setProperty("--plate-width",w/W*100*fx+"%");
        node.style.setProperty("--plate-mask","url("+plate.src+")");
        node.classList.add("gilded");
      }
    }
    function heroStat(value,baseline,ruby=false){
      const [number,...unit]=value.split(" ");
      const suffix=unit.join(" ");
      ctx.save();ctx.textAlign="left";ctx.lineJoin="round";
      const sz=Math.min(H*.175,232),small=sz*.44;
      ctx.font=sz+"px "+numeral;const a=ctx.measureText(number).width;
      ctx.font=small+"px "+numeral;const b=ctx.measureText(suffix).width;
      const span=a+(suffix?26+b:0),fit=Math.min(1,content/span);
      ctx.translate((W-span*fit)/2,H*baseline);ctx.scale(fit,fit);
      ctx.shadowColor=ruby?"#7d230447":"#0b0402";ctx.shadowBlur=14;ctx.shadowOffsetY=7;
      ctx.strokeStyle=ruby?"#fff0cc":"#301402";ctx.lineWidth=ruby?13:8;
      const main=ruby?red:metal(-sz*.7,sz*.72,theme==="symphony");
      for(const [s,x,font] of [[number,0,sz],[suffix,a+26,small]]){
        if(!s)continue;
        ctx.font=font+"px "+numeral;ctx.strokeText(s,x,0);
        ctx.fillStyle=main;ctx.fillText(s,x,0);
      }
      if(!ruby)glint(a*.13,-sz*.661,23,theme==="symphony");
      ctx.restore();
    }
    function shade(stops) {
      const g=ctx.createLinearGradient(0,0,0,H);
      for(const [point,color] of stops)g.addColorStop(point,color);
      ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    }
    function issue(ink,center=false) {
      const y=H*.058, x=center ? W/2 : margin;
      if(center) rules(ctx,ink,[[W*.14,y-8,W*.31,y-8],[W*.69,y-8,W*.86,y-8]]);
      words("年度混音带  /  "+data.year,x,y,content,28,ink,display,center?"center":"left",680);
    }
    function footer(ink,text) {
      rules(ctx,ink,[[margin,H*.895,W-margin,H*.895]]);
      words(text,margin,H*.956,content,48,ink,cn,"left",700);
    }
    const annual=collection.annual;
    if(album.threshold) {
      const ruby=theme==="ruby", fg=ruby?red:cream;
      if(ruby) {
        shade([[0,"#fff0d6ed"],[.13,"#fff0d6d0"],[.26,"#fff0d64a"],[.49,"#fff0d600"]]);
      } else {
        shade([[0,"#031019ae"],[.32,"#07182000"],[.52,"#07182000"],[.91,"#041017e5"],[1,"#040d15"]]);
      }
      issue(fg,true);
      if(album.sample){
        ctx.fillStyle=ruby?"#802219":"#e4c990";ctx.fillRect(W-194,H*.018,157,43);
        words("挑战版",W-116,H*.018+31,140,27,ruby?"#fff3dd":"#282016",cn,"center",800);
      }
      words(album.label,W/2,H*.127,content,42,fg,display,"center");
      heroStat(album.value+" Token",.275,ruby);
      badge(.835);
      ctx.save();ctx.font="700 45px "+cn;
      const line=Math.min(content,ctx.measureText(album.note).width+50);
      ctx.fillStyle=ruby?"#ffefd1ed":"#071421c9";ctx.fillRect((W-line)/2,H*.355-53,line,72);
      words(album.note,W/2,H*.355,line-24,45,ruby?red:cream,cn,"center",700);ctx.restore();
      return;
    }
    if(theme==="ivory"){
      shade([[0,"#f3dfbded"],[.17,"#f3dfbd00"],[.46,"#f3dfbd00"],[.65,"#f3dfbdf0"],[1,"#f3dfbd"]]);
      issue(navy,true);badge(.172);
      words(album.note,W/2,H*.69,content,54,navy,cn,"center",780);
      words(album.value,W/2,H*.824,content,148,red,numeral,"center");
      words(album.label,W/2,H*.912,content,51,navy,display,"center");
    } else if(theme==="film"){
      shade([[0,"#3118048c"],[.24,"#31180400"],[.42,"#26120000"],[.66,"#261409e8"],[1,"#211108"]]);
      issue(cream);badge(.522);
      if(album.stamped)words(album.label,W/2,H*.648,content,42,"#f1cb9b",cn,"center",700);
      words(album.value,W/2,H*.756,content,164,gold,numeral,"center",400);
      words(album.note,W/2,H*.846,content,50,cream,cn,"center");
      footer("#f1cb9b",annual);
    } else if(theme==="noir"){
      shade([[0,"#100c07ac"],[.16,"#120d0900"],[.31,"#120d0922"],[.49,"#191005b3"],[.74,"#191005dc"],[1,"#100c09"]]);
      issue(gold,true);
      words(album.label,W/2,H*.422,content,47,cream,display,"center",400);
      rules(ctx,"#e7af5e",[[W*.18,H*.408,W*.33,H*.408],[W*.67,H*.408,W*.82,H*.408]]);
      heroStat(album.value,.58);
      words(album.note,W/2,H*.66,content,48,gold,display,"center",400);
      badge(.822);
    } else if(theme==="aurora"){
      shade([[0,"#080f36bd"],[.28,"#080e2b00"],[.46,"#071e3f33"],[.60,"#08224f88"],[.78,"#08173177"],[1,"#09152cf4"]]);
      issue(cream,true);badge(.18);
      words(album.value,W/2,H*.55,content,206,"#fffff0",numeral,"center");
      words(album.label,W/2,H*.624,content,54,cream,display,"center");
      words(album.note,W/2,H*.81,content,51,"#ffffff",cn,"center");
      footer("#daeeff",annual);
    } else if(theme==="cyber"){
      badge(.135);
      ctx.save();ctx.transform(1,-.055,0,1,0,0);
      ctx.fillStyle="#ffe7b9";ctx.fillRect(-15,H*.708,W+40,H*.19);
      words(album.value,margin,H*.858,W*.41,159,"#232133",sans,"left",950);
      words(album.label,W*.43,H*.835,W*.51,54,"#25273c",cn,"left",850);ctx.restore();
      ctx.fillStyle="#23243b";ctx.fillRect(0,H*.866,W,H*.134);
      words(album.note,margin,H*.916,content,42,"#fff0d4",cn,"left",750);
      words(annual,margin,H*.974,content,41,"#ffbd61",cn,"left",700);
    } else if(generic[theme]){
      // 通用版式：铭牌在上，成绩压在下方暗部。浅色插画用深色字。
      const dark=generic[theme].ink==="dark", fg=dark?"#2a1a0e":cream, accent=dark?"#8f2f12":generic[theme].cold?"#e6f1ff":"#ffd98f";
      if(dark) shade([[0,"#fff4dcd0"],[.2,"#fff4dc00"],[.5,"#fff4dc00"],[.66,"#fff4dce6"],[1,"#fff1d6"]]);
      else shade([[0,"#0a0806b0"],[.22,"#0a080600"],[.48,"#0a080600"],[.64,"#0a0806c8"],[1,"#070504f2"]]);
      issue(fg,true);badge(.165);
      words(album.label,W/2,H*.655,content,46,fg,cn,"center",700);
      words(album.value,W/2,H*.79,content,190,accent,numeral,"center");
      words(album.note,W/2,H*.858,content,44,fg,cn,"center",650);
      footer(dark?"#5a3a22":"#f1d8b0",annual);
    } else {
      shade([[0,"#102e28dd"],[.26,"#08392b00"],[.49,"#143f2d00"],[.68,"#0c3027ca"],[1,"#09261c"]]);
      issue(cream,true);badge(.17);
      words(album.value,margin,H*.746,W*.39,184,"#f6e5ad",numeral);
      // 标签紧跟数字之后，长数字不会压住文字。
      ctx.font="750 184px "+numeral;
      const valueEnd=margin+Math.min(W*.39,ctx.measureText(album.value).width)+28;
      const labelX=Math.max(W*.32,valueEnd);
      words(album.label,labelX,H*.728,W-margin-labelX,49,cream,display);
      words(album.note,margin,H*.835,content,48,cream,cn,"left",700);
      footer(cream,annual);
    }
  }
  /* ============ REFRESH ============ */
  async function refreshPoster() {
    const revision = ++posterRefresh;
    const save = document.querySelector("#poster-save");
    say("");
    imageReady = false;
    save.disabled = true;
    document.querySelectorAll("[data-poster-theme]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.posterTheme === theme));
    });
    document.querySelectorAll("[data-poster-size]").forEach((btn) => {
      const active = btn.dataset.posterSize === size;
      btn.classList.toggle("on", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    try {
      const artwork = theme === "mixtape" ? sleeveArtwork : theme === "archive" ? heroArtwork : document.getElementById("art-"+theme);
      if (artwork && !artwork.naturalWidth) {
        await artwork.decode();
        if (revision !== posterRefresh) return;
      }
      const plate=document.getElementById("crest-"+theme);
      await Promise.all([lettering,plate && !plate.naturalWidth?plate.decode():null]);
      if (revision !== posterRefresh) return;
      makePortrait();
      portrait.src = canvas.toDataURL("image/png");
      const s = sizes[size];
      portrait.width = s.w;
      portrait.height = s.h;
      portrait.style.aspectRatio = s.w + "/" + s.h;
      document.querySelector("#proofLabel").textContent = s.w + " × " + s.h + "  /  PNG";
      portrait.classList.remove("press-in");
      void portrait.offsetWidth;
      portrait.classList.add("press-in");
      portrait.alt = currentTitle()+" · "+generateCaption();
      if (!proofDialog.open) proofImage.removeAttribute("src");
      imageReady = true;
    } catch (e) {
      say("海报生成失败，请用 Chrome、Edge 或 Safari 打开后重试。");
    }
    save.disabled = !imageReady;
    if (captionBox) captionBox.textContent = generateCaption();
  }

  /* ============ 封套网格：年度封套 + 已点亮称号 + 未点亮 ============ */
  const thumbOf = id => id === "mixtape" ? document.getElementById("thumb-mixtape").src
    : id === "archive" ? document.getElementById("thumb-archive").src : document.getElementById("art-" + id)?.src || "";
  function themeButton(id, name, note, opt = {}) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.posterTheme = id; b.setAttribute("aria-pressed", "false");
    if (opt.rarity) b.dataset.rarity = opt.rarity;
    b.innerHTML = '<img alt="" loading="lazy" src="' + thumbOf(id) + '">' + (opt.rarityName ? '<em class="theme-rarity">' + opt.rarityName + '</em>' : "") +
      '<span></span><small class="album-record"></small>' + (opt.meter != null ? '<i class="tier-meter" aria-hidden="true" style="--p:' + (opt.meter*100).toFixed(1) + '%"></i>' : "");
    b.querySelector("span").textContent = name; b.querySelector("small").textContent = note;
    if (opt.disabled) { b.disabled = true; b.setAttribute("aria-label", name + "，未点亮，" + note); }
    return b;
  }
  {
    const base = document.getElementById("baseThemes"), lit = document.getElementById("titleThemes"), off = document.getElementById("lockedThemes");
    base.append(themeButton("mixtape", "年度混音带", collection.albums.mixtape.teaser), themeButton("archive", "角色夜景", collection.albums.archive.teaser));
    const order = collection.titles.slice().sort((a,b) => b.rank - a.rank);
    for (const x of order) {
      if (x.unlocked) lit.append(themeButton(x.id, x.name, (x.value + " " + x.label).trim(), {rarity:x.rarity, rarityName:x.rarityName}));
      else if (x.milestone) off.append(themeButton(x.id, x.name, "挑战样张 · 已达 " + Math.floor(x.progress*100) + "%", {rarity:x.rarity, rarityName:x.rarityName, meter:x.progress}));
      else off.append(themeButton(x.id, x.name, x.cond, {rarity:x.rarity, rarityName:x.rarityName, disabled:true, meter: x.binary || x.persona || x.have == null ? null : x.progress}));
    }
    document.getElementById("titleThemeCount").textContent = collection.unlockedTitles.length + " / " + collection.titles.length;
    if (!off.children.length) off.previousElementSibling.hidden = off.hidden = true;
    const unlockedMilestone = collection.titles.filter(x => x.milestone && x.unlocked).pop();
    if (collection.crown && collection.albums[collection.crown.id]) theme = collection.crown.id;
    else if (unlockedMilestone) theme = unlockedMilestone.id;
  }

  /* ============ INIT ============ */
  document.addEventListener("pick-theme", event => {
    if (!collection.albums[event.detail]) return;
    theme = event.detail; ++posterRefresh; imageReady = false;
    document.getElementById('poster-save').disabled = true;
  });
  document.addEventListener("chapterchange", (event) => {
    if (event.detail === "studio" && !imageReady) refreshPoster();
    else if (event.detail !== "studio") say("");
  });
  const proofDialog=document.getElementById("proof-dialog");
  const proofImage=document.getElementById("proof-image");
  function openProof(){
    if(!imageReady)return;
    proofImage.src=portrait.src;proofImage.alt=portrait.alt;
    proofDialog.showModal();
  }
  document.getElementById("open-proof").addEventListener("click",openProof);
  document.getElementById("large-proof").addEventListener("click",openProof);
  document.getElementById("pass-collect").addEventListener("click",()=>{
    ++posterRefresh;theme=collection.albums.film?"film":"mixtape";imageReady=false;
  });
  if (!studio.hidden) refreshPoster();

  document.querySelectorAll("[data-poster-theme]").forEach((btn) => btn.addEventListener("click", () => {
    theme = btn.dataset.posterTheme;
    refreshPoster();
    if (matchMedia("(max-width: 740px)").matches) document.querySelector(".tray").scrollIntoView({behavior:"smooth", block:"start"});
  }));

  document.querySelectorAll("[data-poster-size]").forEach((btn) => btn.addEventListener("click", () => {
    size = btn.dataset.posterSize;
    refreshPoster();
  }));

  document.querySelector("#poster-save").addEventListener("click", () => {
    if (!imageReady) return;
    const link = document.createElement("a");
    link.href = portrait.src;
    const album=currentAlbum();
    link.download = "AI年度海报-" + data.year + "-" + currentTitle() + (album?.sample?"-里程碑样张":"") + "-" + size + ".png";
    document.body.appendChild(link);
    link.click();
    link.remove();
    say("已发起下载。手机上也可以长按预览图保存。", 3400);
  });

  document.querySelector("#copy-caption").addEventListener("click", async () => {
    const selectCaption = () => {
      const range = document.createRange();
      range.selectNodeContents(captionBox);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    };
    try {
      if (location.protocol === "file:") {
        selectCaption();
        if (!document.execCommand("copy")) throw new Error("manual copy");
        window.getSelection().removeAllRanges();
      } else {
        await navigator.clipboard.writeText(captionBox.textContent);
      }
      say("已复制朋友圈配文。",2500);
    } catch {
      selectCaption();
      say("配文已选中，可使用系统复制。",3200);
    }
  });
})();
