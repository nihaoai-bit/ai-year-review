(() => {
  "use strict";
  const C=collection;
  const find=id=>document.getElementById(id);
  find("pass-title").textContent=C.hourTitle;
  find("pass-hour").textContent=C.clock;
  find("pass-count").textContent=C.hour===null?"—":C.number(C.peakCount)+" 次";
  find("pass-partner").textContent=C.partner?.name || "暂无记录";
  find("pass-year").textContent=String(C.data.year);
  const project=(C.data.projects || []).slice().filter(p=>p.msgs>0).sort((a,b)=>b.msgs-a.msgs)[0];
  if(project) find("pass-project").textContent="主打项目 · "+project.name+"  /  "+C.number(project.msgs)+" 次提问";
  else find("pass-project").hidden=true;
  const open=find("q-egg-open"), dialog=find("q-comic"), day=C.day;
  if(!day){open.hidden=true;return;}
  const choices=find("bonus-choices"), help=find("bonus-hint"), ticket=find("bonus-ticket");
  const question=find("bonus-question"), prize=find("bonus-prize"), save=find("ticket-save");
  let renderId=0;
  const wrong=[C.totals.active_days,C.peakCount,Math.max(1,Math.round(day.msgs*.64)),day.msgs+Math.max(1,Math.round(day.msgs*.27)),day.msgs+2,day.msgs+3];
  const answers=[day.msgs,...new Set(wrong.filter(n=>Number.isInteger(n) && n>0 && n!==day.msgs))].slice(0,3).sort((a,b)=>a-b);
  function pick(n,button){
    if(n!==day.msgs){
      button.disabled=true;help.textContent=n>day.msgs?"猜高了，再选一次。":"还可以再大胆一点。";return;
    }
    question.hidden=true;prize.hidden=false;dialog.classList.add("printing");save.disabled=true;
    find("bonus-prize-title").focus();
    const revision=++renderId;
    makeTicket().then(url=>{
      if(revision!==renderId)return;
      ticket.src=url;ticket.alt=C.dayTitle+"，"+day.d+"，"+C.number(day.msgs)+" 次提问，"+C.number(day.sessions || 0)+" 场会话";
      save.disabled=false;
    }).catch(()=>{if(revision===renderId)find("ticket-status").textContent="票面生成失败，请重新打开隐藏音轨。";});
  }
  answers.forEach(n=>{
    const button=document.createElement("button");button.type="button";button.className="hardware";
    button.textContent=C.number(n);button.addEventListener("click",()=>pick(n,button));choices.append(button);
  });
  open.addEventListener("click",()=>{
    renderId++;dialog.classList.remove("printing");question.hidden=false;prize.hidden=true;save.disabled=true;ticket.removeAttribute("src");
    choices.querySelectorAll("button").forEach(b=>b.disabled=false);
    help.textContent="按下一个数字，选中就能印票。";find("ticket-status").textContent="";
    dialog.showModal();choices.querySelector("button").focus();
  });
  dialog.addEventListener("close",()=>{renderId++;open.focus();});
  async function makeTicket(){
    const canvas=document.createElement("canvas");canvas.width=1200;canvas.height=650;
    const ctx=canvas.getContext("2d");
    const art=find("stamp-art");
    await art.decode();
    const w=canvas.width,h=canvas.height;
    ctx.save();ctx.beginPath();ctx.roundRect(12,10,w-24,h-20,30);ctx.clip();
    ctx.fillStyle="#fae7c2";ctx.fillRect(0,0,w,h);
    ctx.save();ctx.beginPath();ctx.rect(786,0,414,h);ctx.clip();
    const factor=Math.max(414/art.naturalWidth,h/art.naturalHeight);
    ctx.drawImage(art,786+(414-art.naturalWidth*factor)*.5,(h-art.naturalHeight*factor)*.5,art.naturalWidth*factor,art.naturalHeight*factor);ctx.restore();
    ctx.strokeStyle="#bd6829";ctx.lineWidth=3;ctx.strokeRect(35,35,730,h-70);
    ctx.setLineDash([9,11]);ctx.beginPath();ctx.moveTo(777,10);ctx.lineTo(777,h-10);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle="#713412";ctx.font='bold 29px "Microsoft YaHei",sans-serif';ctx.fillText("年度混音带    /    隐藏音轨",74,112);
    ctx.fillStyle="#24201b";ctx.font='bold 76px "STZhongsong",SimSun,serif';ctx.fillText(C.dayTitle,72,230,660);
    ctx.fillStyle="#a63c17";ctx.font='bold italic 135px Georgia,SimSun,serif';
    const count=C.number(day.msgs);ctx.fillText(count,66,407,420);
    const occupied=Math.min(ctx.measureText(count).width,420);
    ctx.font='bold 48px "Microsoft YaHei",sans-serif';ctx.fillText("次提问",80+occupied,402,225);
    ctx.fillStyle="#473225";ctx.fillRect(76,463,635,2);
    ctx.font='bold 37px "Bahnschrift","Microsoft YaHei",sans-serif';
    ctx.fillText(day.d.replaceAll("-","."),76,540);ctx.fillText(C.number(day.sessions || 0)+" 场会话",421,540,278);
    ctx.restore();ctx.globalCompositeOperation="destination-out";
    for(let y=60;y<h;y+=54)for(const x of [12,w-12]){ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.fill();}
    return canvas.toDataURL("image/png");
  }
  save.addEventListener("click",()=>{
    if(save.disabled || !ticket.src)return;
    const a=document.createElement("a");a.href=ticket.src;a.download="年度混音带-"+day.d+"-"+C.dayTitle+"-纪念票.png";
    document.body.append(a);a.click();a.remove();find("ticket-status").textContent="已发起下载，手机也可长按票面保存。";
  });
})();
