/* مناظره‌گر دانش‌پژوه — حالت مستقل از پرسشگر */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const apiBase = (window.RAHBAR_API || 'https://rahbar-ai-api.superjavad14.workers.dev').replace(/\/+$/, '');
  const state = { mode:'auto', agents:[], transcript:[], busy:false, stopped:false, controller:null, topic:'', maxRounds:4, rounds:0, report:null };
  const nav = $('main-tabbar');
  const shell = $('app-shell');
  const setup = $('debate-setup');
  const live = $('debate-live');
  const configs = $('debate-agent-configs');
  const transcript = $('debate-transcript');
  const status = $('debate-status');
  const replyBox = $('debate-user-reply');
  const replyInput = $('debate-user-input');
  const reportBox = $('debate-report');
  const countSelect = $('debate-agent-count');
  const modeButtons = Array.from(document.querySelectorAll('[data-debate-mode]'));
  const defaults = (i) => ({name:['پژوهشگر اول','پژوهشگر دوم','پژوهشگر سوم'][i],stance:i===0?'support':i===1?'oppose':'neutral',bias:35,logic:80,level:'adaptive',length:'medium',tone:'formal'});
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function toast(message){ if(typeof window.toast==='function') window.toast('info',message); else console.info(message); }
  function setTab(tab){
    shell.dataset.mainTab = tab;
    $('debate-view').hidden = tab !== 'debate';
    nav.querySelectorAll('.main-tab').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===tab)));
    if(tab==='question') $('question-input')?.focus({preventScroll:true});
  }
  nav.addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)setTab(b.dataset.tab);});
  function setMode(mode){
    state.mode=mode;
    modeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.debateMode===mode)));
    $('debate-agent-count-wrap').hidden=mode!=='auto';
    $('debate-user-position-wrap').hidden=mode!=='interactive';
    $('debate-mode-description').textContent=mode==='auto'
      ?'دو یا سه ربات با مواضع و تنظیمات مستقل بحث می‌کنند؛ شما می‌توانید هر لحظه اجرا را متوقف کنید.'
      :'موضع خود را مشخص کنید و با یک ربات گفت‌وگو کنید. ربات می‌تواند موافق یا مخالف شما باشد.';
    renderAgentConfigs();
  }
  modeButtons.forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.debateMode)));
  function agentCard(a,i){
    return `<section class="debate-agent" data-agent="${i}">
      <h3>شرکت‌کننده ${i+1}</h3>
      <div class="debate-field"><label>نام نمایشی</label><input class="debate-input" data-key="name" maxlength="32" value="${esc(a.name)}"></div>
      <div class="debate-field"><label>موضع</label><select class="debate-select" data-key="stance">
        <option value="support" ${a.stance==='support'?'selected':''}>موافق موضوع</option>
        <option value="oppose" ${a.stance==='oppose'?'selected':''}>مخالف موضوع</option>
        <option value="neutral" ${a.stance==='neutral'?'selected':''}>نقاد مستقل</option>
        <option value="user-support" ${a.stance==='user-support'?'selected':''}>موافق کاربر</option>
        <option value="user-oppose" ${a.stance==='user-oppose'?'selected':''}>مخالف کاربر</option>
      </select></div>
      <div class="debate-field"><label>پافشاری بر موضع: <span data-value="bias">${a.bias}</span>/۱۰۰</label><div class="debate-range-row"><input type="range" min="0" max="100" step="5" data-key="bias" value="${a.bias}"></div><p class="debate-help">مقدار بالا یعنی عقب‌نشینی دشوارتر؛ نه مجوز ساختن واقعیت.</p></div>
      <div class="debate-field"><label>کیفیت استدلال: <span data-value="logic">${a.logic}</span>/۱۰۰</label><div class="debate-range-row"><input type="range" min="0" max="100" step="5" data-key="logic" value="${a.logic}"></div><p class="debate-help">مقدار پایین می‌تواند استدلال ضعیف یا مغالطه را به‌صورت شبیه‌سازی‌شده وارد کند.</p></div>
      <div class="debate-field"><label>سطح علمی</label><select class="debate-select" data-key="level"><option value="adaptive" ${a.level==='adaptive'?'selected':''}>متناسب با موضوع</option><option value="intro" ${a.level==='intro'?'selected':''}>مقدماتی</option><option value="intermediate" ${a.level==='intermediate'?'selected':''}>متوسط</option><option value="advanced" ${a.level==='advanced'?'selected':''}>پیشرفته</option></select></div>
      <div class="debate-field"><label>طول پاسخ</label><select class="debate-select" data-key="length"><option value="short" ${a.length==='short'?'selected':''}>کوتاه</option><option value="medium" ${a.length==='medium'?'selected':''}>متوسط</option><option value="long" ${a.length==='long'?'selected':''}>مفصل</option></select></div>
      <div class="debate-field"><label>لحن</label><select class="debate-select" data-key="tone"><option value="formal" ${a.tone==='formal'?'selected':''}>رسمی و علمی</option><option value="socratic" ${a.tone==='socratic'?'selected':''}>پرسشگر</option><option value="assertive" ${a.tone==='assertive'?'selected':''}>قاطع و جدلی</option><option value="critical" ${a.tone==='critical'?'selected':''}>نقادانه</option></select></div>
    </section>`;
  }
  function collectAgents(){
    const cards=Array.from(configs.querySelectorAll('.debate-agent'));
    state.agents=cards.map((card,i)=>{
      const a=defaults(i);
      card.querySelectorAll('[data-key]').forEach(el=>{const k=el.dataset.key;a[k]=el.type==='range'?Number(el.value):el.value;});
      return a;
    });
  }
  function renderAgentConfigs(){
    const n=state.mode==='interactive'?1:Number(countSelect.value||2);
    const old=state.agents.length?state.agents:[defaults(0),defaults(1),defaults(2)];
    state.agents=Array.from({length:n},(_,i)=>old[i]||defaults(i));
    configs.innerHTML=state.agents.map(agentCard).join('');
  }
  configs.addEventListener('input',e=>{const card=e.target.closest('.debate-agent');if(!card)return;const key=e.target.dataset.key;if(key==='bias'||key==='logic'){const out=card.querySelector('[data-value="'+key+'"]');if(out)out.textContent=e.target.value;}collectAgents();});
  configs.addEventListener('change',collectAgents);
  countSelect.addEventListener('change',renderAgentConfigs);
  function addTurn(kind,name,text){
    const item=document.createElement('article');item.className='debate-turn '+kind;
    const head=document.createElement('div');head.className='debate-turn-head';
    const who=document.createElement('span');who.textContent=name;
    const tag=document.createElement('span');tag.textContent=kind==='user'?'کاربر':'ربات';
    head.append(who,tag);
    const body=document.createElement('p');body.textContent=text;
    item.append(head,body);transcript.append(item);item.scrollIntoView({block:'end',behavior:'smooth'});
    state.transcript.push({kind,name,text});
  }
  function updateStatus(text){status.textContent=text;}
  function setBusy(v){
    state.busy=v;
    $('debate-start').disabled=v;
    $('debate-stop').hidden=!v;
    $('debate-finish').disabled=v;
    $('debate-send-reply').disabled=v;
    updateStatus(v?'در حال تولید پاسخ…':state.stopped?'متوقف‌شده':'آماده');
  }
  async function callDebate(payload,signal){
    const res=await fetch(apiBase+'/api/debate/respond',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal});
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.error||'سرویس مناظره پاسخ معتبر نداد.');
    if(typeof data.text!=='string'||!data.text.trim())throw new Error('پاسخ خالی از سرویس دریافت شد.');
    return data;
  }
  function currentConfig(){
    collectAgents();
    return state.agents.map(a=>({...a}));
  }
  function startSession(){
    const topic=$('debate-topic').value.trim();
    if(!topic){$('debate-topic').focus();toast('ابتدا موضوع مناظره را بنویسید.');return false;}
    state.topic=topic;state.maxRounds=Number($('debate-max-rounds').value||4);state.rounds=0;state.transcript=[];state.report=null;state.stopped=false;
    transcript.innerHTML='';reportBox.hidden=true;reportBox.innerHTML='';
    setup.hidden=true;live.hidden=false;replyBox.hidden=state.mode!=='interactive';
    $('debate-live-title').textContent=state.mode==='auto'?'مناظره خودکار':'مناظره تعاملی';
    $('debate-finish').hidden=false;
    setBusy(false);
    updateStatus('در حال آماده‌سازی');
    return true;
  }
  function historyText(){return state.transcript.map((t,i)=>`نوبت ${i+1} — ${t.name}: ${t.text}`).join('\n\n').slice(-18000);}
  async function runAuto(){
    if(!startSession())return;
    const agents=currentConfig();
    const ctrl=new AbortController();state.controller=ctrl;setBusy(true);
    let shouldStop=false;
    try{
      for(let round=1;round<=state.maxRounds&&!shouldStop;round++){
        state.rounds=round;
        for(let i=0;i<agents.length;i++){
          if(ctrl.signal.aborted){state.stopped=true;break;}
          updateStatus('دور '+round+' از '+state.maxRounds+' · '+agents[i].name);
          const data=await callDebate({task:'respond',mode:'auto',topic:state.topic,participant:agents[i],round,transcript:historyText()},ctrl.signal);
          addTurn('agent',agents[i].name,data.text);
          if(data.continue===false){shouldStop=true;break;}
        }
        if(ctrl.signal.aborted)break;
      }
    }catch(e){if(!ctrl.signal.aborted){addTurn('agent','خطای سرویس',e.message);}}
    finally{state.controller=null;setBusy(false);if(state.stopped)updateStatus('مناظره با درخواست شما متوقف شد.');else if(shouldStop)updateStatus('بحث به نقطه جمع‌بندی رسید.');else updateStatus('اجرای مناظره پایان یافت.');$('debate-finish').hidden=false;await makeReport();}
  }
  async function runInteractiveTurn(userText){
    if(!userText.trim()||state.busy)return;
    const agents=currentConfig();
    if(state.rounds>=state.maxRounds){toast('به سقف نوبت‌های تعیین‌شده رسیدید؛ گزارش را بگیرید.');return;}
    const previousTranscript=historyText();
    addTurn('user','شما',userText.trim());replyInput.value='';state.rounds++;
    const ctrl=new AbortController();state.controller=ctrl;setBusy(true);
    try{
      const data=await callDebate({task:'respond',mode:'interactive',topic:state.topic,participant:agents[0],userPosition:$('debate-user-position').value,userMessage:userText.trim(),round:state.rounds,transcript:previousTranscript},ctrl.signal);
      addTurn('agent',agents[0].name,data.text);
      if(data.continue===false)updateStatus('ربات پیشنهاد جمع‌بندی داده است؛ می‌توانید مناظره را پایان دهید.');
    }catch(e){if(!ctrl.signal.aborted)addTurn('agent','خطای سرویس',e.message);}
    finally{state.controller=null;setBusy(false);replyBox.hidden=false;if(state.rounds>=state.maxRounds)updateStatus('به سقف نوبت‌ها رسیدید؛ گزارش را بگیرید.');}
  }
  async function makeReport(){
    if(!state.transcript.length){toast('هنوز گفت‌وگویی برای تحلیل وجود ندارد.');return;}
    updateStatus('در حال تهیه گزارش تحلیلی…');
    try{
      const data=await callDebate({task:'report',mode:state.mode,topic:state.topic,userPosition:$('debate-user-position').value,transcript:historyText(),stopped:state.stopped});
      const title=document.createElement('h3');title.textContent=state.mode==='auto'?'گزارش تحلیلی مناظره':'ارزیابی عملکرد شما';
      const body=document.createElement('div');body.className='debate-report-body';body.textContent=data.text;
      reportBox.innerHTML='';reportBox.append(title,body);reportBox.hidden=false;
      updateStatus('گزارش آماده شد.');
    }catch(e){updateStatus('گزارش تولید نشد: '+e.message);}
  }
  $('debate-start').addEventListener('click',()=>{
    if(state.mode==='auto')runAuto();
    else{
      if(!startSession())return;
      replyBox.hidden=false;updateStatus('موضوع آماده است؛ دیدگاه خود را در کادر پایین بنویسید.');
    }
  });
  $('debate-stop').addEventListener('click',()=>{if(state.controller){state.stopped=true;state.controller.abort();}});
  $('debate-finish').addEventListener('click',async()=>{if(state.busy)return;await makeReport();});
  $('debate-reset').addEventListener('click',()=>{if(state.busy){toast('ابتدا اجرا را متوقف کنید.');return;}live.hidden=true;setup.hidden=false;state.transcript=[];});
  $('debate-reply-form').addEventListener('submit',e=>{e.preventDefault();runInteractiveTurn(replyInput.value);});
  $('debate-back-setup').addEventListener('click',()=>{if(state.busy)return;live.hidden=true;setup.hidden=false;});
  setMode('auto');
  shell.dataset.mainTab='question';
  setTab('question');
})();
