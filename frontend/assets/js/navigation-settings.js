/* Navigation, page routes, settings and Eitaa BackButton for Danesh-Pajouh. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const shell = $('app-shell'), main = $('app-body'), settingsView = $('settings-view');
  const settingsContent = $('settings-content'), nav = $('main-tabbar');
  if (!shell || !settingsView || !settingsContent) return;
  const routes = ['/','/Rahbar','/Rahbar-shahid','/Emam','/Nahj-al-Balagha','/Setting','/Setting/Account','/Setting/Theme','/Setting/Support','/Setting/Plan','/Setting/Playback','/Debate','/Discussion'];
  let lastRoute = null;
  const base = (() => {
    const p = location.pathname;
    const projectMarker = '/Rahbar-AI/';
    const projectIndex = p.indexOf(projectMarker);
    if (projectIndex >= 0) return p.slice(0, projectIndex + projectMarker.length);
    const marker = '/Setting';
    const i = p.indexOf(marker);
    if (i >= 0) return p.slice(0,i+1);
    return p.endsWith('/index.html') ? p.slice(0,-10) : (p.endsWith('/') ? p : p.slice(0,p.lastIndexOf('/')+1));
  })();
  const clean = value => {
    let p = String(value || '/');
    if (p.startsWith(base)) p = p.slice(base.length - 1);
    if (!p || p === '/index.html') return '/';
    p = p.split('?')[0];
    while (p.length > 1 && p.endsWith('/')) p = p.slice(0,-1);
    if (!p) p = '/';
    return routes.includes(p) ? p : '/';
  };
  function urlFor(route){ return base + (route === '/' ? '' : route.slice(1)); }
  function setPath(route, replace) {
    const target = urlFor(route);
    if (replace) history.replaceState({route},'',target);
    else history.pushState({route},'',target);
  }
  function hideMainViews() {
    ['home-view','start-view','chat-view','debate-view'].forEach(id=>{const el=$(id);if(el)el.hidden=true;});
    if ($('composer-dock')) $('composer-dock').hidden=true;
    settingsView.hidden=true;
  }
  function showHome() {
    if ($('assistant-history-btn')) $('assistant-history-btn').hidden = true;
    hideMainViews();
    if(main) main.hidden=false;
    settingsView.hidden=true;
    if ($('home-view')) $('home-view').hidden=false;
    if ($('composer-dock')) $('composer-dock').hidden=false;
    if (nav) nav.hidden=false;
    shell.dataset.view='home';
    shell.dataset.mainTab='question';
    document.querySelectorAll('.main-tab').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab==='question')));
    updateTabIndicator();
  }
  function showAssistant(id) {
    hideMainViews();
    if(main) main.hidden=false;
    if ($('composer-dock')) $('composer-dock').hidden=false;
    if (nav) nav.hidden=true;
    const button = id==='leader-martyr' ? $('enter-martyr-assistant') : id==='emam' ? $('enter-emam-assistant') : $('enter-leader-assistant');
    if (button) button.click();
    shell.dataset.view='assistant';
  }
  function renderSettings(route) {
    if ($('assistant-history-btn')) $('assistant-history-btn').hidden = true;
    hideMainViews();
    const accountPage=$('account-dialog');
    if(accountPage) accountPage.hidden=true;
    if(main) main.hidden=true;
    settingsView.hidden=false;
    if (nav) nav.hidden=true;
    if ($('composer-dock')) $('composer-dock').hidden=true;
    shell.dataset.view='settings';
    const title = route === '/Setting/Account' ? 'حساب کاربری' : route === '/Setting/Theme' ? 'ظاهر و تم' :
      route === '/Setting/Support' ? 'پشتیبانی' : route === '/Setting/Plan' ? 'طرح و توکن‌ها' : route === '/Setting/Playback' ? 'نمایش و صدا' : 'تنظیمات';
    $('settings-title').textContent=title;
    const quickControls=$('settings-quick-controls');
    if(quickControls) quickControls.hidden=route!=='/Setting/Theme';
    if($('account-trigger')) $('account-trigger').hidden=true;
    if($('theme-toggle')) $('theme-toggle').hidden=route!=='/Setting/Theme';
    const back = '<button type="button" class="settings-back-inline" data-settings-back>بازگشت</button>';
    const menuCard=(icon,label,desc,path)=>'<button type="button" class="settings-item settings-menu-card" data-route="'+path+'"><span class="settings-item-icon" aria-hidden="true">'+icon+'</span><span class="settings-item-copy"><strong>'+label+'</strong><small>'+desc+'</small></span><span class="settings-chevron" aria-hidden="true">‹</span></button>';
    const menuSection=(id,title,description,items)=>'<section class="settings-menu-section" aria-labelledby="'+id+'"><header class="settings-menu-heading"><h2 id="'+id+'">'+title+'</h2><p>'+description+'</p></header><div class="settings-menu-grid">'+items.join('')+'</div></section>';
    if(route==='/Setting') {
      const accountIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>';
      const themeIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 3a9 9 0 0 1 0 18"/></svg>';
      const playbackIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4h4l5 4V6l-5 4H4z"/><path d="M17 9a5 5 0 0 1 0 6M19.5 6.5a9 9 0 0 1 0 11"/></svg>';
      const planIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8 20 7v5c0 4.5-3.1 7.7-8 9.2C7.1 19.7 4 16.5 4 12V7z"/><path d="M8 12h8M12 8v8"/></svg>';
      const supportIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.8 1c-.8 1.4-2.4 1.5-2.4 3.5M12 17.2v.1"/></svg>';
      settingsContent.innerHTML =
        '<div class="settings-menu">'+
          '<div class="settings-menu-intro"><strong>مرکز تنظیمات دانش‌پژوه</strong><p>حساب، ظاهر برنامه و شیوه تعامل با دستیارها را از این بخش مدیریت کنید.</p></div>'+
          menuSection('settings-account-section','حساب و دسترسی','مدیریت هویت و اطلاعات ورود',[
            menuCard(accountIcon,'حساب کاربری','ورود و اطلاعات حساب ایتا','/Setting/Account')
          ])+
          menuSection('settings-personalize-section','شخصی‌سازی','تنظیم ظاهر و تجربه استفاده',[
            menuCard(themeIcon,'ظاهر و تم','چهار رنگ‌بندی و حالت روشن یا تاریک','/Setting/Theme'),
            menuCard(playbackIcon,'نمایش و صدا','مکث مطالعه پاسخ‌ها و خواندن صوتی','/Setting/Playback')
          ])+
          menuSection('settings-services-section','خدمات و پشتیبانی','اطلاعات طرح فعلی و راه‌های دریافت کمک',[
            menuCard(planIcon,'طرح و توکن‌ها','وضعیت طرح رایگان و طرح‌های آینده','/Setting/Plan'),
            menuCard(supportIcon,'پشتیبانی','اطلاعات ارتباط با پشتیبانی','/Setting/Support')
          ])+
          '<p class="settings-menu-footnote">تنظیمات این نسخه در همین دستگاه اعمال می‌شوند. امکانات وابسته به سرویس خارجی تا زمان پیکربندی فعال نخواهند شد.</p>'+
        '</div>';
    } else if(route==='/Setting/Account') {
      settingsContent.innerHTML = back;
      if(accountPage){accountPage.hidden=false;settingsContent.appendChild(accountPage);}
    } else if(route==='/Setting/Theme') {
      const selectedPalette = window.DaneshPajouhTheme?.currentPalette?.() || document.documentElement.getAttribute('data-palette') || 'green';
      const paletteOptions = [
        { id:'green', name:'سبز', description:'رنگ‌بندی فعلی دانش‌پژوه' },
        { id:'gray', name:'خاکستری', description:'سیاه، سفید و ذغالی' },
        { id:'cream', name:'کرمی', description:'طیف گرم و ملایم' },
        { id:'turquoise', name:'فیروزه‌ای', description:'آبی‌سبز و فیروزه‌ای' }
      ];
      const paletteMarkup = paletteOptions.map(option => {
        const selected = option.id === selectedPalette;
        return '<button type="button" class="theme-choice'+(selected?' is-selected':'')+'" data-palette="'+option.id+'" aria-pressed="'+String(selected)+'" aria-label="انتخاب تم '+option.name+'">'+
          '<span class="theme-choice-swatch" aria-hidden="true"><i></i><i></i><i></i></span>'+
          '<span class="theme-choice-copy"><strong>'+option.name+'</strong><small>'+option.description+'</small></span>'+
          '<span class="theme-choice-mark" aria-hidden="true">✓</span></button>';
      }).join('');
      const darkMode = document.documentElement.getAttribute('data-theme') === 'dark';
      settingsContent.innerHTML = back +
        '<div class="settings-panel"><h2>رنگ‌بندی برنامه</h2><p>یکی از چهار رنگ‌بندی را انتخاب کنید. تغییر رنگ‌بندی در همه بخش‌های برنامه اعمال و روی همین دستگاه ذخیره می‌شود.</p><div class="theme-palette-grid">'+paletteMarkup+'</div>'+
        '<div class="settings-theme-divider"></div><div class="settings-theme-mode"><h3>حالت روشن و تاریک</h3><p>حالت نمایش مستقل از رنگ‌بندی است و می‌توانید هر رنگ‌بندی را در حالت روشن یا تاریک استفاده کنید.</p><div class="settings-theme-row"><span>حالت فعلی: '+(darkMode?'تاریک':'روشن')+'</span><button type="button" class="settings-primary" id="settings-theme-toggle">'+(darkMode?'تغییر به حالت روشن':'تغییر به حالت تاریک')+'</button></div></div></div>';
    } else if(route==='/Setting/Plan') {
      settingsContent.innerHTML = back + '<div class="settings-panel"><div class="plan-current"><span>طرح فعلی</span><strong>رایگان (Free)</strong><small>همه کاربران در این نسخه در طرح رایگان هستند. مصرف توکن هنوز در سامانه ثبت و محاسبه نمی‌شود.</small></div><div class="plan-list"><article><strong>Plus</strong><span>به‌زودی</span><p>هنوز امکان خرید یا فعال‌سازی وجود ندارد.</p></article><article><strong>Pro</strong><span>به‌زودی</span><p>هنوز امکان خرید یا فعال‌سازی وجود ندارد.</p></article></div></div>';
    } else if(route==='/Setting/Support') {
      settingsContent.innerHTML = back + '<div class="settings-panel"><h2>پشتیبانی</h2><p>در حال حاضر کانال پشتیبانی و اتصال ایتایار هنوز پیکربندی نشده است.</p><p class="settings-warning">ارسال پیام و شناسه کاربری به کانال تا زمان ارائه شناسه کانال و اطلاعات اتصال ایتایار غیرفعال است. هیچ اطلاعاتی به مقصد نامشخص ارسال نمی‌شود.</p></div>';
    } else if(route==='/Setting/Playback') {
      const enabled = (()=>{try{return localStorage.getItem('dp-debate-read-delay')!=='false';}catch(e){return true;}})();
      settingsContent.innerHTML = back + '<div class="settings-panel"><h2>نمایش پاسخ‌های مباحثه</h2><p>در مباحثه ربات‌ها، پاسخ بعدی پس از پایان تولید بلافاصله درخواست می‌شود؛ نمایش آن منتظر مکثی متناسب با طول پیام قبلی می‌ماند.</p><label class="settings-toggle-row" for="debate-reading-delay-toggle"><span><strong>مکث متناسب با زمان مطالعه</strong><small>مدت تقریبی بر اساس تعداد واژه‌ها و سرعت متوسط خواندن برآورد می‌شود.</small></span><input id="debate-reading-delay-toggle" type="checkbox" '+(enabled?'checked':'')+'></label><p class="settings-footnote">این تنظیم فقط ترتیب نمایش پاسخ‌ها را تغییر می‌دهد و زمان تولید مدل را افزایش نمی‌دهد. برای حذف مکث، گزینه را خاموش کنید.</p><h2>خواندن صوتی</h2><p>خواندن صوتی از Gemini TTS استفاده می‌کند. دکمه همان پیام هنگام تولید یا پخش صدا برای توقف در دسترس است.</p></div>';
      $('debate-reading-delay-toggle')?.addEventListener('change',event=>{
        try{localStorage.setItem('dp-debate-read-delay',event.target.checked?'true':'false');}
        catch(e){if(typeof window.toast==='function')window.toast('error','ذخیره تنظیم نمایش در این مرورگر ممکن نشد.');}
      });
    }
    const openAccount = () => navigate('/Setting/Account');
    $('settings-account-open')?.addEventListener('click',openAccount);
    $('settings-theme-toggle')?.addEventListener('click',()=>{
      $('theme-toggle')?.click();
      const darkNow = document.documentElement.getAttribute('data-theme') === 'dark';
      const toggle = $('settings-theme-toggle');
      if(toggle) toggle.textContent = darkNow ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک';
      const modeLabel = settingsContent.querySelector('.settings-theme-row > span');
      if(modeLabel) modeLabel.textContent = 'حالت فعلی: '+(darkNow?'تاریک':'روشن');
    });
    settingsContent.querySelectorAll('.theme-choice[data-palette]').forEach(button=>button.addEventListener('click',()=>{
      const palette = button.dataset.palette;
      if(window.DaneshPajouhTheme?.applyPalette) window.DaneshPajouhTheme.applyPalette(palette);
      settingsContent.querySelectorAll('.theme-choice[data-palette]').forEach(choice=>{
        const selected = choice.dataset.palette === palette;
        choice.classList.toggle('is-selected',selected);
        choice.setAttribute('aria-pressed',String(selected));
      });
    }));
    settingsContent.querySelectorAll('[data-route]').forEach(el=>el.addEventListener('click',()=>navigate(el.dataset.route)));
    settingsContent.querySelectorAll('[data-settings-back]').forEach(el=>el.addEventListener('click',()=>navigate('/Setting')));
      }
  function navigate(route, replace=false) {
    route=clean(route);
    const previous=lastRoute || currentRoute();
    const wasDebate=previous==='/Debate'||previous==='/Discussion';
    const willBeDebate=route==='/Debate'||route==='/Discussion';
    if(wasDebate && !willBeDebate && window.__debateIsActive){
      if(!window.confirm('مناظره یا مباحثه در حال اجراست. توقف شود و نشست برای ادامه بعدی حفظ بماند؟')) return false;
      if(typeof window.__stopDaneshDebate==='function') window.__stopDaneshDebate();
    }
    lastRoute=route;
    setPath(route,replace);
    if(route==='/') showHome();
    else if(route==='/Rahbar') showAssistant('leader-current');
    else if(route==='/Rahbar-shahid') showAssistant('leader-martyr');
    else if(route==='/Emam') showAssistant('emam');
    else if(route==='/Nahj-al-Balagha') { showHome(); window.alert('دستیار نهج‌البلاغه تا زمان آماده‌شدن منابع و شرح‌های معتبر غیرفعال می‌ماند.'); }
    else if(route.startsWith('/Setting')) renderSettings(route);
    else if(route==='/Debate'||route==='/Discussion') {
      hideMainViews();
      if(main) main.hidden=false;
      if (nav) nav.hidden=false;
      if ($('composer-dock')) $('composer-dock').hidden=true;
      shell.dataset.mainTab='debate';
      const debateView=$('debate-view');
      if(debateView) debateView.hidden=false;
      document.querySelectorAll('.main-tab').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab==='debate')));
      updateTabIndicator();
      shell.dataset.view='debate';
      window.__dpRouteSync=true;
      if(route==='/Discussion') document.querySelector('[data-debate-mode="auto"]')?.click();
      else document.querySelector('[data-debate-mode="interactive"]')?.click();
      window.__dpRouteSync=false;
    }
    animateRoute();
    updateTabIndicator();
    updateBackButton();
  }
  function animateRoute(){
    const target=shell.dataset.view==='settings'?settingsView:main;
    if(!target || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
    target.classList.remove('route-enter');
    void target.offsetWidth;
    target.classList.add('route-enter');
    target.addEventListener('animationend',()=>target.classList.remove('route-enter'),{once:true});
  }
  function updateTabIndicator(){
    const indicator=nav?.querySelector('.main-tab-indicator');
    const selected=nav?.querySelector('.main-tab[aria-selected="true"]');
    if(!indicator||!selected)return;
    indicator.style.width=selected.offsetWidth+'px';
    indicator.style.height=selected.offsetHeight+'px';
    indicator.style.top=selected.offsetTop+'px';
    indicator.style.transform='translateX('+selected.offsetLeft+'px)';
  }
  function currentRoute(){return clean(location.pathname.startsWith(base)?location.pathname.slice(base.length-1):location.pathname);}
  function back() {
    const route=currentRoute();
    if(route==='/Setting/Account'||route==='/Setting/Theme'||route==='/Setting/Support'||route==='/Setting/Plan'||route==='/Setting/Playback') return navigate('/Setting',true);
    if(route!=='/') return navigate('/',true);
    if(window.Eitaa?.WebApp?.close) window.Eitaa.WebApp.close();
  }
  function updateBackButton() {
    const route=currentRoute(), web=window.Eitaa?.WebApp, button=web?.BackButton;
    if(!button || typeof button.show!=='function' || typeof button.hide!=='function')return;
    if(route!=='/') button.show();
    else button.hide();
  }
  const web=window.Eitaa?.WebApp;
  if(web?.onEvent) web.onEvent('backButtonClicked', back);
  $('settings-trigger')?.addEventListener('click',()=>navigate('/Setting'));
  $('settings-home-trigger')?.addEventListener('click',()=>navigate('/Setting'));
  $('brand-home')?.addEventListener('click',event=>{event.preventDefault();navigate('/',true);});
  [['enter-leader-assistant','/Rahbar'],['enter-martyr-assistant','/Rahbar-shahid'],['enter-emam-assistant','/Emam']].forEach(([id,route])=>{
    $(id)?.addEventListener('click',event=>{if(event.isTrusted)navigate(route);});
  });
  $('settings-back')?.addEventListener('click',back);
  const voiceButton=$('voice-keyboard-btn');
  let activeRecognition=null;
  voiceButton?.addEventListener('click',()=>{
    const input=$('question-input');
    if(!input)return;
    if(activeRecognition){activeRecognition.stop();return;}
    const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SpeechRecognition){
      input.setAttribute('inputmode','text');
      input.focus({preventScroll:true});
      if(typeof window.toast==='function')window.toast('info','تشخیص گفتار مستقیم در این مرورگر پشتیبانی نمی‌شود؛ برای تایپ صوتی، میکروفون صفحه‌کلید گوشی را لمس کنید.');
      return;
    }
    const recognition=new SpeechRecognition();
    activeRecognition=recognition;
    recognition.lang='fa-IR';
    recognition.continuous=false;
    recognition.interimResults=false;
    const original=input.value.trim();
    recognition.onstart=()=>{
      voiceButton.dataset.listening='true';
      voiceButton.setAttribute('aria-pressed','true');
      voiceButton.setAttribute('aria-label','توقف تایپ صوتی');
      voiceButton.title='برای پایان‌دادن به تایپ صوتی لمس کنید';
    };
    recognition.onresult=event=>{
      const spoken=Array.from(event.results||[]).map(result=>result[0]?.transcript||'').join(' ').trim();
      if(!spoken)return;
      input.value=[original,spoken].filter(Boolean).join(original?' ':'');
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.focus({preventScroll:true});
    };
    recognition.onerror=event=>{
      const messages={'not-allowed':'دسترسی میکروفون مجاز نیست.','service-not-allowed':'سرویس تشخیص گفتار در این محیط مجاز نیست.',network:'ارتباط سرویس تشخیص گفتار برقرار نشد.','no-speech':'صدایی تشخیص داده نشد.'};
      if(typeof window.toast==='function')window.toast('error',messages[event.error]||'تایپ صوتی با خطا مواجه شد.');
    };
    recognition.onend=()=>{
      if(activeRecognition===recognition)activeRecognition=null;
      delete voiceButton.dataset.listening;
      voiceButton.setAttribute('aria-pressed','false');
      voiceButton.setAttribute('aria-label','شروع تایپ صوتی');
      voiceButton.title='شروع تایپ صوتی فارسی';
    };
    try{recognition.start();}
    catch(error){
      activeRecognition=null;
      if(typeof window.toast==='function')window.toast('error','شروع تشخیص گفتار ممکن نشد؛ مجوز میکروفون و پشتیبانی مرورگر را بررسی کنید.');
    }
  });
  window.addEventListener('popstate',()=>{
    const route=currentRoute();
    if(!navigate(route,true) && lastRoute) setPath(lastRoute,true);
  });
  const params=new URLSearchParams(location.search);
  const recovered=params.get('route');
  if(recovered){const route=clean(recovered);history.replaceState({route},'',urlFor(route));navigate(route,true);}
  else {
    const route=currentRoute();
    if(route!=='/') navigate(route,true);
    else updateBackButton();
  }
  document.addEventListener('click',event=>{
    const tab=event.target.closest('[data-tab]');
    if(!tab || !event.isTrusted)return;
    if(tab.dataset.tab==='debate') navigate('/Debate');
    else if(tab.dataset.tab==='question') navigate('/');
  });
  window.addEventListener('resize',updateTabIndicator);
  updateTabIndicator();
  window.DaneshPajouhNavigation={navigate,back};
})();
