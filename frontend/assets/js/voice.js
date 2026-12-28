/* Gemini TTS playback. API keys stay inside the Cloudflare Worker. */
(() => {
  'use strict';
  const API_BASE = (window.RAHBAR_API || 'https://rahbar-ai-api.superjavad14.workers.dev').replace(/\/+$/, '');
  const MAX_CHUNK = 6400;
  let controller = null;
  let audio = null;
  let activeButton = null;
  let activeUrl = null;
  let chunks = [];

  function label(button, state) {
    if (!button) return;
    button.dataset.voiceState = state || 'idle';
    button.textContent = state === 'loading' ? 'در حال آماده‌سازی صدا…' :
      state === 'playing' ? 'توقف خواندن' : 'خواندن صوتی';
    button.setAttribute('aria-label', state === 'playing' ? 'توقف خواندن صوتی' :
      state === 'loading' ? 'لغو تولید صدای پاسخ' : 'خواندن صوتی پاسخ');
  }

  function splitText(value) {
    let remaining = String(value || '').trim();
    const result = [];
    while (remaining.length > MAX_CHUNK) {
      let cut = -1;
      const boundaries = ['\n\n', '\n', '۔', '؟', '!', '?', '.', '؛', ' '];
      for (const boundary of boundaries) {
        const position = remaining.lastIndexOf(boundary, MAX_CHUNK);
        if (position > MAX_CHUNK * 0.45 && position > cut) {
          cut = position + boundary.length;
        }
      }
      if (cut < 1) cut = MAX_CHUNK;
      if (cut > 0 && cut < remaining.length) {
        const code = remaining.charCodeAt(cut - 1);
        if (code >= 0xD800 && code <= 0xDBFF) cut--;
      }
      const part = remaining.slice(0, cut).trim();
      if (part) result.push(part);
      remaining = remaining.slice(cut).trim();
    }
    if (remaining) result.push(remaining);
    return result;
  }

  function releaseCurrentAudio() {
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audio = null;
    }
    if (activeUrl) {
      URL.revokeObjectURL(activeUrl);
      activeUrl = null;
    }
  }

  function cleanup() {
    releaseCurrentAudio();
    if (controller) {
      controller.abort();
      controller = null;
    }
    chunks = [];
    if (activeButton) label(activeButton, 'idle');
    activeButton = null;
  }

  function stop() { cleanup(); }

  async function playChunk(index, activeController) {
    if (controller !== activeController || activeController.signal.aborted) return;
    if (index >= chunks.length) {
      cleanup();
      return;
    }

    label(activeButton, 'loading');
    const response = await fetch(API_BASE + '/api/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + activeController.authToken
      },
      body: JSON.stringify({ text: chunks[index], voice: 'Kore' }),
      credentials: 'omit',
      cache: 'no-store',
      signal: activeController.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.audio !== 'string' || !data.audio) {
      throw new Error(data.error || 'تولید صدای پاسخ ناموفق بود.');
    }
    if (controller !== activeController || activeController.signal.aborted) return;

    const binary = atob(data.audio);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    releaseCurrentAudio();
    activeUrl = URL.createObjectURL(new Blob([bytes], { type: data.mime_type || 'audio/wav' }));
    audio = new Audio(activeUrl);
    audio.preload = 'auto';
    audio.onended = () => {
      releaseCurrentAudio();
      void playChunk(index + 1, activeController).catch(handlePlaybackError);
    };
    audio.onerror = () => handlePlaybackError(new Error('پخش صدای تولیدشده ناموفق بود.'));
    label(activeButton, 'playing');
    await audio.play();
  }

  function handlePlaybackError(error) {
    if (controller && controller.signal.aborted) return;
    cleanup();
    if (typeof window.toast === 'function') {
      window.toast('error', error && error.message ? error.message : 'خواندن صوتی پاسخ ممکن نشد.');
    }
  }

  async function speak(text, button) {
    const content = String(text || '').trim();
    if (!content) return;
    if (activeButton === button && (controller || audio)) {
      stop();
      return;
    }
    stop();
    activeButton = button || null;
    chunks = splitText(content);
    if (!chunks.length) return;
    const activeController = new AbortController();
    controller = activeController;
    try {
      let authToken = '';
      try {
        const session = JSON.parse(localStorage.getItem('rahbar-eitaa-session-v1') || 'null');
        authToken = session && typeof session.token === 'string' ? session.token : '';
      } catch (e) {}
      if (!authToken) throw new Error('برای خواندن صوتی ابتدا با حساب ایتا وارد شوید.');
      activeController.authToken = authToken;
      await playChunk(0, activeController);
    } catch (error) {
      if (activeController.signal.aborted) return;
      handlePlaybackError(error);
    }
  }

  window.DaneshPajouhVoice = { speak, stop };
})();
