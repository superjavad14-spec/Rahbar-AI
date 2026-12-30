/* Local response-card composer and high-resolution PNG export. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const dialog=$('share-card-dialog'), input=$('share-card-text'), canvas=$('share-card-canvas');
  if(!dialog||!input||!canvas)return;
  const ctx=canvas.getContext('2d');
  const palettes={cream:{bg:'#e9e3ce',ink:'#171714',muted:'#5d5a50',line:'#817d6e'},green:{bg:'#e8f1e8',ink:'#173c2c',muted:'#526b5b',line:'#91aa98'},rose:{bg:'#f4e3e3',ink:'#482629',muted:'#805b60',line:'#b99196'},blue:{bg:'#e2edf2',ink:'#183747',muted:'#536d7a',line:'#91aab6'},forest:{bg:'#172a27',ink:'#f1f5ef',muted:'#b8c9bf',line:'#668477'},charcoal:{bg:'#171717',ink:'#f5f2eb',muted:'#c6c0b5',line:'#77736b'}};
  let palette='cream',cardTitle='دستیار پژوهشی';
  function wrapLine(text,maxWidth,font){ctx.font=font;const words=text.split(/\s+/);const lines=[];let line='';for(const word of words){const test=line?line+' '+word:word;if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word;}else line=test;}if(line)lines.push(line);return lines;}
  function draw(){
    const p=palettes[palette],W=canvas.width,H=canvas.height;ctx.clearRect(0,0,W,H);ctx.fillStyle=p.bg;ctx.fillRect(0,0,W,H);
    ctx.strokeStyle=p.line;ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(42,42,W-84,H-84,42);ctx.stroke();
    ctx.fillStyle=p.ink;ctx.textAlign='center';ctx.direction='rtl';ctx.font='700 36px Vazirmatn, sans-serif';ctx.fillText('❞',W/2,125);
    ctx.font='600 28px Vazirmatn, sans-serif';ctx.fillStyle=p.muted;ctx.fillText(cardTitle.slice(0,48),W/2,190);
    const paragraphs=(input.value||'').replace(/```[\s\S]*?```/g,'[قطعه کد]').replace(/[`*_#>]/g,'').split(/\n+/).map(x=>x.trim()).filter(Boolean);
    let fontSize=43,lineHeight=fontSize*1.72,lines=[];const maxWidth=W-150;
    const collect=()=>{lines=[];for(const para of paragraphs){lines.push(...wrapLine(para,maxWidth,'500 '+fontSize+'px Vazirmatn, sans-serif'));lines.push('');}if(lines[lines.length-1]==='')lines.pop();};
    collect();while(lines.length*lineHeight>H-460&&fontSize>27){fontSize--;lineHeight=fontSize*1.68;collect();}
    ctx.fillStyle=p.ink;ctx.textAlign='right';ctx.direction='rtl';ctx.font='500 '+fontSize+'px Vazirmatn, sans-serif';
    const contentHeight=lines.length*lineHeight;let y=Math.max(300,(H-contentHeight)/2+15);const maxY=H-220;
    for(const line of lines){if(y>maxY){ctx.font='500 27px Vazirmatn, sans-serif';ctx.fillText('…',W-78,maxY);break;}if(line)ctx.fillText(line,W-88,y);y+=lineHeight;}
    ctx.strokeStyle=p.line;ctx.globalAlpha=.7;ctx.beginPath();ctx.moveTo(88,H-170);ctx.lineTo(W-88,H-170);ctx.stroke();ctx.globalAlpha=1;
    ctx.textAlign='center';ctx.direction='rtl';ctx.fillStyle=p.muted;ctx.font='500 23px Vazirmatn, sans-serif';ctx.fillText('دانش‌پژوه  |  اندیشه، پژوهش، گفت‌وگو',W/2,H-112);
  }
  function open(options){options=options||{};cardTitle=options.title||'دستیار پژوهشی';input.value=String(options.text||'').slice(0,12000);draw();if(!dialog.open)dialog.showModal();requestAnimationFrame(draw);}
  function imageFile(){
    // ساخت فایل به‌صورت همگام؛ تا فراخوانی Web Share هنوز در محدوده کلیک کاربر باشد.
    const dataUrl=canvas.toDataURL('image/png');
    const base64=dataUrl.slice(dataUrl.indexOf(',')+1);
    const binary=atob(base64),bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    return new File([bytes],'daneshpajouh-response.png',{type:'image/png'});
  }
  function fileBlob(file){return new Blob([file],{type:'image/png'});}
  $('share-card-close')?.addEventListener('click',()=>dialog.close());input.addEventListener('input',draw);
  dialog.querySelectorAll('[data-card-bg]').forEach(btn=>btn.addEventListener('click',()=>{palette=Object.keys(palettes).find(k=>palettes[k].bg===btn.dataset.cardBg)||'cream';dialog.querySelectorAll('[data-card-bg]').forEach(x=>x.classList.toggle('is-selected',x===btn));draw();}));
  $('share-card-download')?.addEventListener('click',()=>{try{draw();const image=imageFile(),url=URL.createObjectURL(fileBlob(image));const a=document.createElement('a');a.href=url;a.download='daneshpajouh-response.png';a.style.display='none';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}catch(error){if(window.toast)window.toast('ذخیره تصویر انجام نشد.');}});
  $('share-card-share')?.addEventListener('click',()=>{
    try{
      draw();
      const image=imageFile();
      if(!navigator.share){if(window.toast)window.toast('اشتراک‌گذاری تصویر در این مرورگر پشتیبانی نمی‌شود. از گزینه «ذخیره تصویر» استفاده کنید.');return;}
      if(navigator.canShare&&!navigator.canShare({files:[image]})){if(window.toast)window.toast('این مرورگر امکان اشتراک‌گذاری فایل تصویر را ندارد.');return;}
      // فراخوانی مستقیم و بدون await پیش از بازشدن پنل، مجوز ناشی از لمس کاربر را حفظ می‌کند.
      const sharing=navigator.share({title:'پاسخ از دانش‌پژوه',files:[image]});
      sharing?.catch(error=>{if(error?.name!=='AbortError'&&window.toast)window.toast('اشتراک‌گذاری انجام نشد.');});
    }catch(error){if(window.toast)window.toast('اشتراک‌گذاری تصویر انجام نشد.');}
  });
  document.fonts?.ready?.then(draw);window.DaneshShareCard={open};
})();