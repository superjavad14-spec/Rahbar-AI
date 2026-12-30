/* Debate and multi-agent discussion UI. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const apiBase = (window.RAHBAR_API || 'https://rahbar-ai-api.superjavad14.workers.dev').replace(/\/+$/, '');
  const PRESETS = {
    satli:{name:'سطلی',bias:100,logic:0,source:0,argument:5,tone:'aggressive'},
    young:{name:'جوان',bias:50,logic:85,source:50,argument:55,tone:'young'},
    taxi:{name:'راننده تاکسی',bias:75,logic:75,source:50,argument:35,tone:'taxi60'},
    analyst:{name:'تحلیلگر',bias:80,logic:85,source:95,argument:75,tone:'critical'},
    expert:{name:'کارشناس',bias:80,logic:95,source:75,argument:85,tone:'calm'},
    robot:{name:'ربات',bias:99,logic:100,source:100,argument:100,tone:'formal'}
  };
  const presetLabels={satli:'سطلی',young:'جوان',taxi:'راننده تاکسی',analyst:'تحلیلگر',expert:'کارشناس',robot:'ربات',custom:'سفارشی'};
  const state={mode:'interactive',agents:[],transcript:[],busy:false,stopped:false,controller:null,topic:'',maxRounds:4,rounds:0,resumeRound:1,resumeAgentIndex:0,historyId:null,historyCreatedAt:0,displayQueue:Promise.resolve(),lastDisplayedText:'',typingNode:null,viewingHistory:false};
  const shell=$('app-shell'),nav=$('main-tabbar'),setup=$('debate-setup'),live=$('debate-live');
  const configs=$('debate-agent-configs'),transcript=$('debate-transcript'),status=$('debate-status');
  const replyBox=$('debate-user-reply'),replyInput=$('debate-user-input'),reportBox=$('debate-report');
  const countSelect=$('debate-agent-count'),modeButtons=[...document.querySelectorAll('[data-debate-mode]')];
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toneLabels={calm:'آرام',aggressive:'تند',critical:'نقاد',questioning:'پرسشگر',formal:'رسمی',informal:'غیررسمی',young:'جوان و امروزی',taxi60:'عامیانه فارسی دهه ۶۰'};
  function defaults(i){const keys=['analyst','expert','young'];const key=keys[i]||'robot';return {...PRESETS[key],preset:key,stance:i===0?'support':i===1?'oppose':'neutral'};}
  function toast(message){if(typeof window.toast==='function')window.toast('info',message);else console.info(message);}
  function updateStatus(text){if(status)status.textContent=text;}
  function setMode(mode){
    state.mode=mode==='auto'?'auto':'interactive';
    modeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.debateMode===state.mode)));
    $('debate-agent-count-wrap').hidden=state.mode!=='auto';
    $('debate-user-position-wrap').hidden=state.mode!=='interactive';
    $('debate-mode-description').textContent=state.mode==='auto'
      ?'دو یا سه ربات با مواضع و شخصیت‌های مستقل موضوع را از چند زاویه بررسی می‌کنند؛ شما ناظر هستید و می‌توانید بحث را متوقف یا ادامه دهید.'
      :'موضع ربات را انتخاب کنید و با او مناظره کنید؛ در پایان، عملکرد استدلالی شما ارزیابی می‌شود.';
    renderAgentConfigs();
  }
  modeButtons.forEach(b=>b.addEventListener('click',()=>{
    setMode(b.dataset.debateMode);
    if(!window.__dpRouteSync && window.DaneshPajouhNavigation){
      window.DaneshPajouhNavigation.navigate(b.dataset.debateMode==='auto'?'/Discussion':'/Debate',true);
    }
  }));
  function agentCard(a,i){
    const stanceOptions=state.mode==='interactive'
      ?[['support','موافق موضوع'],['oppose','مخالف موضوع']]
      :[['support','موافق موضوع'],['oppose','مخالف موضوع'],['neutral','مستقل']];
    const advanced=a.preset==='custom'?'<div class="debate-advanced-settings"><div class="debate-advanced-heading">تنظیمات پیشرفته</div><div class="debate-grid debate-metrics">'+
      '<div class="debate-field"><label>تعصب <b data-value="bias">'+a.bias+'</b>/۱۰۰</label><input type="range" min="0" max="100" data-key="bias" value="'+a.bias+'"></div>'+
      '<div class="debate-field"><label>منطق <b data-value="logic">'+a.logic+'</b>/۱۰۰</label><input type="range" min="0" max="100" data-key="logic" value="'+a.logic+'"></div>'+
      '<div class="debate-field"><label>منبع‌گرایی <b data-value="source">'+a.source+'</b>/۱۰۰</label><input type="range" min="0" max="100" data-key="source" value="'+a.source+'"></div>'+
      '<div class="debate-field"><label>قدرت استدلال <b data-value="argument">'+a.argument+'</b>/۱۰۰</label><input type="range" min="0" max="100" data-key="argument" value="'+a.argument+'"></div></div>'+
      '<div class="debate-field"><label>لحن سفارشی</label><select class="debate-select" data-key="tone">'+Object.entries(toneLabels).map(([v,t])=>'<option value="'+v+'" '+(a.tone===v?'selected':'')+'>'+t+'</option>').join('')+'</select></div></div>'
      :'<p class="debate-help">شاخص‌های رفتاری و لحن این شخصیت از پیش تنظیم شده‌اند. برای تغییر آن‌ها، «سفارشی» را انتخاب کنید.</p>';
    return `<section class="debate-agent" data-agent="${i}">
      <h3>${state.mode==='interactive'?'ربات مناظره':'ربات '+(i+1)}</h3>
      <div class="debate-field"><label>شخصیت آماده</label><select class="debate-select" data-key="preset">${Object.entries(presetLabels).map(([k,v])=>`<option value="${k}" ${a.preset===k?'selected':''}>${v}</option>`).join('')}</select></div>
      <div class="debate-field"><label>نام نمایشی</label><input class="debate-input" data-key="name" maxlength="32" value="${esc(a.name)}"></div>
      ${state.mode==='auto'?'<div class="debate-field"><label>موضع</label><select class="debate-select" data-key="stance">'+stanceOptions.map(([v,t])=>'<option value="'+v+'" '+(a.stance===v?'selected':'')+'>'+t+'</option>').join('')+'</select></div>':''}
      ${advanced}
      <p class="debate-help">شخصیت، موضع و شاخص‌های رفتاری مستقل‌اند. تغییر شخصیت، موضع انتخاب‌شده را تغییر نمی‌دهد.</p>
    </section>`;
  }
  function collectAgents(){
    state.agents=[...configs.querySelectorAll('.debate-agent')].map((card,i)=>{
      const a=state.agents[i]||defaults(i);
      card.querySelectorAll('[data-key]').forEach(el=>{
        const key=el.dataset.key;
        if(key==='bias'||key==='logic'||key==='source'||key==='argument')a[key]=Number(el.value);
        else a[key]=el.value;
      });
      return a;
    });
  }
  function renderAgentConfigs(){
    const n=state.mode==='interactive'?1:Number(countSelect.value||2);
    const old=state.agents.length?state.agents:[defaults(0),defaults(1),defaults(2)];
    state.agents=Array.from({length:n},(_,i)=>old[i]||defaults(i));
    configs.innerHTML=state.agents.map(agentCard).join('');
  }
  configs.addEventListener('input',e=>{
    const card=e.target.closest('.debate-agent');if(!card)return;
    const key=e.target.dataset.key;
    if(['bias','logic','source','argument'].includes(key)){
      const out=card.querySelector('[data-value="'+key+'"]');if(out)out.textContent=e.target.value;
      const preset=card.querySelector('[data-key="preset"]');if(preset)preset.value='custom';
      collectAgents();
    }
  });
  configs.addEventListener('change',e=>{
    const card=e.target.closest('.debate-agent');if(!card)return;
    const i=Number(card.dataset.agent),key=e.target.dataset.key;
    if(key==='preset'){
      collectAgents();
      const preset=PRESETS[e.target.value];
      if(preset)state.agents[i]={...state.agents[i],...preset,preset:e.target.value};
      else state.agents[i].preset='custom';
      renderAgentConfigs();
    } else {
      if(key==='tone'){const preset=card.querySelector('[data-key="preset"]');if(preset)preset.value='custom';}
      collectAgents();
    }
  });
  countSelect.addEventListener('change',()=>{collectAgents();renderAgentConfigs();});
  function renderTurn(turn){
    const item=document.createElement('article');item.className='debate-turn '+turn.kind;
    const head=document.createElement('div');head.className='debate-turn-head';
    const who=document.createElement('span');who.textContent=turn.name;
    const tag=document.createElement('span');tag.textContent=turn.kind==='user'?'شما':'شرکت‌کننده';
    head.append(who,tag);
    const body=document.createElement('p');body.textContent=turn.text;
    item.append(head,body);
    if(turn.kind==='agent'&&window.DaneshPajouhVoice){
      const actions=document.createElement('div');actions.className='debate-turn-actions';
      const read=document.createElement('button');read.type='button';read.className='debate-turn-read';
      read.textContent='خواندن صوتی';
      read.setAttribute('aria-label','خواندن صوتی پیام '+turn.name);
      read.addEventListener('click',()=>window.DaneshPajouhVoice.speak(turn.text,read));
      actions.appendChild(read);item.appendChild(actions);
    }
    const typing=state.typingNode;
    if(typing)typing.remove();
    transcript.append(item);
    state.lastDisplayedText=turn.text;
    if(typing&&state.busy)transcript.append(typing);
    item.scrollIntoView({block:'end',behavior:'smooth'});
  }
  function showTyping(){
    if(state.typingNode)return;
    const node=document.createElement('div');node.className='debate-typing';
    node.setAttribute('role','status');node.setAttribute('aria-label','در حال نوشتن پاسخ');
    const label=document.createElement('span');label.textContent='در حال تایپ';
    const dots=document.createElement('span');dots.className='debate-typing-dots';
    dots.innerHTML='<i></i><i></i><i></i>';
    node.append(label,dots);state.typingNode=node;transcript.append(node);
    node.scrollIntoView({block:'end',behavior:'smooth'});
  }
  function hideTyping(){
    if(state.typingNode)state.typingNode.remove();
    state.typingNode=null;
  }
  function estimatedReadMs(text){
    const words=(String(text||'').trim().match(/\S+/g)||[]).length;
    if(!words)return 0;
    return Math.min(12000,Math.max(1200,Math.round(words/3.2*1000)));
  }
  function queueDisplay(turn){
    state.displayQueue=state.displayQueue.then(()=>new Promise(resolve=>{
      let enabled=true;
      try{enabled=localStorage.getItem('dp-debate-read-delay')!=='false';}catch(e){}
      const wait=enabled?estimatedReadMs(state.lastDisplayedText):0;
      window.setTimeout(resolve,wait);
    })).then(()=>renderTurn(turn));
    return state.displayQueue;
  }
  function addTurn(kind,name,text,options){
    const turn={kind,name,text};
    state.transcript.push(turn);
    saveDebateHistory();
    if(options&&options.queueDisplay)queueDisplay(turn);
    else renderTurn(turn);
    return turn;
  }
  function historyText(){return state.transcript.map((t,i)=>'نوبت '+(i+1)+' — '+t.name+': '+t.text).join('\n\n').slice(-18000);}
  function saveDebateHistory(){
    if(!window.DaneshLocalHistory||!state.topic||!state.transcript.length)return;
    if(!state.historyId)state.historyId=window.DaneshLocalHistory.id();
    if(!state.historyCreatedAt)state.historyCreatedAt=Date.now();
    window.DaneshLocalHistory.save({
      id:state.historyId,type:'debate',mode:state.mode,title:state.topic.slice(0,100),
      topic:state.topic,createdAt:state.historyCreatedAt,agents:state.agents,
      maxRounds:state.maxRounds,rounds:state.rounds,stopped:state.stopped,
      transcript:state.transcript.slice()
    }).catch(error=>console.warn('local_debate_history_save_failed',String(error).slice(0,120)));
  }
  function openDebateHistory(){
    if(!window.DaneshLocalHistory){toast('ذخیره‌ساز سابقه بارگذاری نشده است.');return;}
    window.DaneshLocalHistory.open({type:'debate',onSelect:record=>{
      if(state.busy)return;
      state.historyId=record.id;state.historyCreatedAt=record.createdAt||Date.now();
      state.mode=record.mode==='auto'?'auto':'interactive';
      state.topic=String(record.topic||record.title||'');
      state.agents=Array.isArray(record.agents)?record.agents:[];
      state.maxRounds=Number(record.maxRounds)||4;state.rounds=Number(record.rounds)||0;
      state.stopped=!!record.stopped;state.transcript=Array.isArray(record.transcript)?record.transcript:[];
      state.displayQueue=Promise.resolve();state.lastDisplayedText='';state.viewingHistory=true;
      hideTyping();transcript.innerHTML='';
      $('debate-topic').value=state.topic;
      setMode(state.mode);
      if(state.agents.length){state.agents=state.agents.slice();renderAgentConfigs();}
      state.transcript.forEach(turn=>renderTurn(turn));
      setup.hidden=true;live.hidden=false;replyBox.hidden=true;reportBox.hidden=true;
      $('debate-finish').hidden=true;$('debate-stop').hidden=true;$('debate-continue').hidden=true;
      $('debate-live-title').textContent=state.mode==='auto'?'سابقه مباحثه':'سابقه مناظره';
      updateStatus('نمایش گفت‌وگوی ذخیره‌شده از حافظه این مرورگر');
    }});
  }
  function setBusy(v){
    state.busy=!!v;
    window.__debateIsActive=state.busy;
    $('debate-start').disabled=v;$('debate-stop').hidden=!v;
    $('debate-finish').disabled=v;$('debate-send-reply').disabled=v;
    $('debate-continue').hidden=v||state.mode!=='auto'||!state.stopped;
    updateStatus(v?'در حال تولید پاسخ…':state.stopped?'متوقف‌شده':'آماده');
  }
  async function callDebate(payload,signal){
    const res=await fetch(apiBase+'/api/debate/respond',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal});
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.error||'سرویس مناظره پاسخ معتبر نداد.');
    if(typeof data.text!=='string'||!data.text.trim())throw new Error('پاسخ خالی از سرویس دریافت شد.');
    return data;
  }
  function beginSession(){
    const topic=$('debate-topic').value.trim();
    if(!topic){$('debate-topic').focus();toast('ابتدا موضوع مناظره را بنویسید.');return false;}
    collectAgents();
    if(state.mode==='interactive' && state.agents[0]) state.agents[0].stance=$('debate-user-position').value;
    state.topic=topic;state.maxRounds=Number($('debate-max-rounds').value||4);
    state.rounds=0;state.transcript=[];state.stopped=false;state.resumeRound=1;state.resumeAgentIndex=0;
    state.historyId=window.DaneshLocalHistory?window.DaneshLocalHistory.id():null;
    state.historyCreatedAt=Date.now();state.displayQueue=Promise.resolve();state.lastDisplayedText='';state.viewingHistory=false;
    hideTyping();transcript.innerHTML='';reportBox.hidden=true;reportBox.innerHTML='';
    $('debate-finish').hidden=false;
    setup.hidden=true;live.hidden=false;replyBox.hidden=state.mode!=='interactive';
    if(nav)nav.hidden=true;
    $('debate-live-title').textContent=state.mode==='auto'?'مباحثه ربات‌ها':'مناظره با ربات';
    $('debate-continue').hidden=true;
    return true;
  }
  async function runDiscussion(resume){
    if(!resume&&!beginSession())return;
    if(resume){state.stopped=false;$('debate-continue').hidden=true;}
    const agents=state.agents.map(a=>({...a}));
    const ctrl=new AbortController();state.controller=ctrl;setBusy(true);
    let shouldStop=false;
    try{
      for(let round=resume?state.resumeRound:1;round<=state.maxRounds&&!shouldStop;round++){
        state.rounds=round;
        const firstAgent=resume&&round===state.resumeRound?state.resumeAgentIndex:0;
        for(let i=firstAgent;i<agents.length;i++){
          if(ctrl.signal.aborted){state.stopped=true;state.resumeRound=round;state.resumeAgentIndex=i;break;}
          updateStatus('دور '+round+' از '+state.maxRounds+' · '+agents[i].name);
          showTyping();
          state.resumeRound=round;state.resumeAgentIndex=i;
          const data=await callDebate({task:'respond',mode:'auto',topic:state.topic,participant:agents[i],round,transcript:historyText()},ctrl.signal);
          addTurn('agent',agents[i].name,data.text,{queueDisplay:true});
          state.resumeRound=round;state.resumeAgentIndex=i+1;
          if(data.continue===false){shouldStop=true;break;}
        }
        if(ctrl.signal.aborted)break;
        if(!shouldStop){state.resumeRound=round+1;state.resumeAgentIndex=0;}
      }
      await state.displayQueue;
      hideTyping();
    }catch(e){hideTyping();if(!ctrl.signal.aborted)addTurn('agent','خطای سرویس',e.message);}
    finally{
      hideTyping();state.controller=null;setBusy(false);
      if(state.stopped){updateStatus('بحث متوقف شد؛ می‌توانید آن را از همان نوبت ادامه دهید یا گزارش بگیرید.');$('debate-continue').hidden=false;}
      else {updateStatus(shouldStop?'بحث به نقطه جمع‌بندی رسید.':'اجرای مباحثه پایان یافت.');await makeReport();}
    }
  }
  async function runDebateTurn(userText){
    if(!userText.trim()||state.busy)return;
    collectAgents();
    if(state.agents[0]) state.agents[0].stance=$('debate-user-position').value;
    if(state.rounds>=state.maxRounds){toast('به سقف نوبت‌ها رسیدید؛ گزارش را دریافت کنید.');return;}
    const previous=historyText();state.stopped=false;addTurn('user','شما',userText.trim());replyInput.value='';state.rounds++;
    const ctrl=new AbortController();state.controller=ctrl;setBusy(true);
    try{
      const bot=state.agents[0];
      showTyping();
      const data=await callDebate({task:'respond',mode:'interactive',topic:state.topic,participant:bot,userPosition:bot.stance,userMessage:userText.trim(),round:state.rounds,transcript:previous},ctrl.signal);
      hideTyping();addTurn('agent',bot.name,data.text);
      if(data.continue===false)updateStatus('ربات پیشنهاد جمع‌بندی داده است؛ می‌توانید مناظره را پایان دهید.');
    }catch(e){hideTyping();if(!ctrl.signal.aborted)addTurn('agent','خطای سرویس',e.message);}
    finally{hideTyping();state.controller=null;setBusy(false);replyBox.hidden=false;if(state.rounds>=state.maxRounds)updateStatus('به سقف نوبت‌ها رسیدید؛ گزارش را دریافت کنید.');}
  }
  async function makeReport(){
    if(!state.transcript.length){toast('هنوز گفت‌وگویی برای تحلیل وجود ندارد.');return;}
    updateStatus('در حال تهیه گزارش تحلیلی…');
    try{
      const botPosition=state.mode==='interactive'?state.agents[0]?.stance:'';
      const data=await callDebate({task:'report',mode:state.mode,topic:state.topic,userPosition:botPosition,transcript:historyText(),stopped:state.stopped});
      reportBox.innerHTML='';
      const close=document.createElement('button');close.type='button';close.className='debate-report-close';close.textContent='×';close.setAttribute('aria-label','بستن گزارش');
      close.addEventListener('click',()=>{reportBox.hidden=true;});
      const title=document.createElement('h3');title.textContent=state.mode==='auto'?'گزارش مباحثه':'ارزیابی عملکرد شما';
      const body=document.createElement('div');body.className='debate-report-body';body.textContent=data.text;
      const share=document.createElement('button');share.type='button';share.className='debate-report-share';share.textContent='اشتراک‌گذاری گزارش';
      share.addEventListener('click',()=>window.DaneshShareCard?.open({text:data.text,title:state.mode==='auto'?'گزارش مباحثه':'ارزیابی عملکرد مناظره'}));
      reportBox.append(close,title,body,share);reportBox.hidden=false;
      reportBox.setAttribute('role','dialog');reportBox.setAttribute('aria-modal','true');
      updateStatus('گزارش آماده شد.');
    }catch(e){updateStatus('گزارش تولید نشد: '+e.message);}
  }
  window.__stopDaneshDebate=()=>{if(state.controller){state.stopped=true;state.controller.abort();}};
  $('debate-start').addEventListener('click',()=>state.mode==='auto'?runDiscussion(false):(beginSession()&&(replyBox.hidden=false,updateStatus('موضع ربات مشخص شد؛ استدلال خود را بنویسید.'))));
  $('debate-stop').addEventListener('click',()=>{if(state.controller){state.stopped=true;state.controller.abort();}});
  $('debate-continue').addEventListener('click',()=>{if(state.mode==='auto'&&!state.busy)runDiscussion(true);});
  $('debate-finish').addEventListener('click',async()=>{if(!state.busy)await makeReport();});
  $('debate-reset').addEventListener('click',()=>{if(state.busy){toast('ابتدا اجرا را متوقف کنید.');return;}live.hidden=true;setup.hidden=false;if(nav)nav.hidden=false;state.transcript=[];state.rounds=0;state.stopped=false;state.resumeRound=1;state.resumeAgentIndex=0;state.historyId=null;state.historyCreatedAt=0;state.viewingHistory=false;state.displayQueue=Promise.resolve();hideTyping();reportBox.hidden=true;});
  $('debate-history-btn')?.addEventListener('click',openDebateHistory);
  $('debate-history-live-btn')?.addEventListener('click',openDebateHistory);
  $('debate-user-reply').addEventListener('submit',e=>{e.preventDefault();runDebateTurn(replyInput.value);});
  const debateVoiceButton=$('debate-voice-input');
  let debateRecognition=null;
  debateVoiceButton?.addEventListener('click',()=>{
    if(debateRecognition){debateRecognition.stop();return;}
    const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SpeechRecognition){toast('تشخیص گفتار مستقیم در این مرورگر پشتیبانی نمی‌شود؛ از میکروفون صفحه‌کلید گوشی استفاده کنید.');replyInput.focus();return;}
    const recognition=new SpeechRecognition();debateRecognition=recognition;
    recognition.lang='fa-IR';recognition.continuous=false;recognition.interimResults=false;
    const original=replyInput.value.trim();
    recognition.onstart=()=>{debateVoiceButton.textContent='توقف تایپ صوتی';debateVoiceButton.setAttribute('aria-pressed','true');};
    recognition.onresult=event=>{
      const spoken=Array.from(event.results||[]).map(result=>result[0]?.transcript||'').join(' ').trim();
      if(spoken){replyInput.value=[original,spoken].filter(Boolean).join(original?' ':'');replyInput.focus();}
    };
    recognition.onerror=event=>toast(event.error==='not-allowed'?'دسترسی میکروفون مجاز نیست.':'تایپ صوتی با خطا مواجه شد.');
    recognition.onend=()=>{if(debateRecognition===recognition)debateRecognition=null;debateVoiceButton.textContent='تایپ صوتی';debateVoiceButton.setAttribute('aria-pressed','false');};
    try{recognition.start();}catch(error){debateRecognition=null;toast('شروع تایپ صوتی ممکن نشد.');}
  });
  $('debate-back-setup').addEventListener('click',()=>{if(state.busy)return;live.hidden=true;setup.hidden=false;if(nav)nav.hidden=false;state.viewingHistory=false;});
  setMode('interactive');
  shell.dataset.mainTab='question';
})();
