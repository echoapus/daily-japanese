(() => {
  'use strict';
  const story = document.querySelector('.story');
  if (!story) return;
  const synth = window.speechSynthesis;
  const Speech = window.SpeechSynthesisUtterance;
  const isKana = /[\u3041-\u3096\u30a1-\u30fa]/u;
  const hasHan = /[\p{Script=Han}]/u;
  const marked = '\u0001';
  // Keep ruby base text, not the parenthesized reading. Mask annotated characters
  // separately so that Traditional Chinese prose can't be sent as Japanese.
  function flatten(root) {
    let plain = '', mask = '';
    function walk(node) {
      if (node.nodeType === 3) { plain += node.nodeValue; mask += node.nodeValue; return; }
      if (node.nodeType !== 1 || ['RT','RP','BUTTON','SCRIPT','STYLE'].includes(node.tagName)) return;
      if (node.tagName === 'RUBY') {
        const clone = node.cloneNode(true);
        clone.querySelectorAll('rt,rp').forEach(x => x.remove());
        const base = clone.textContent;
        plain += base; mask += marked.repeat(base.length); return;
      }
      if (node.tagName === 'BR') { plain += ' '; mask += ' '; return; }
      node.childNodes.forEach(walk);
    }
    walk(root);
    return {plain, mask};
  }
  function selectJapanese(plain, mask) {
    // Dialogue speaker labels and multiple-choice labels are not spoken.
    const label = plain.match(/^\s*(?:[A-DＡ-Ｄ][：:．.、]\s*|Q\d+\s*[｜|]\s*[A-D]\s*[　 ]+|\d+[.．、]\s*)/i);
    if (label) { plain = plain.slice(label[0].length); mask = mask.slice(label[0].length); }
    const valid = (p,m) => (isKana.test(p) || m.includes(marked)) && !hasHan.test(m);
    if (valid(plain,mask)) return plain.replace(/\s+/g,' ').trim();
    // Older vocabulary and dialogue lines sometimes put the Chinese gloss
    // after a colon or dash. Read only the unambiguously Japanese first part.
    const split = plain.search(/：|:|——| — |｜|\s\/\s/);
    if (split > 0 && valid(plain.slice(0,split),mask.slice(0,split)))
      return plain.slice(0,split).replace(/\s+/g,' ').trim();
    return '';
  }
  function textFor(el) {
    const explicit = el.getAttribute('data-speech-ja');
    if (explicit !== null) return explicit.trim();
    const {plain, mask} = flatten(el);
    return selectJapanese(plain,mask);
  }
  const matches = [...story.querySelectorAll('p,li,td,h3,h4,[data-speech-ja]')]
    .filter(el => !el.querySelector('p,li,td,h3,h4,[data-speech-ja]'))
    .map(el => ({el,text:textFor(el)}))
    .filter(x => x.text);
  if (!matches.length) return;
  const tools = document.createElement('div');
  tools.className = 'speech-tools';
  const label = document.createElement('span');
  label.className = 'speech-label';
  label.textContent = '日文朗讀';
  tools.append(label);
  const status = document.createElement('span');
  status.className = 'speech-status';
  status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');
  if (!synth || !Speech) {
    status.textContent = '此瀏覽器不支援語音朗讀。';
    tools.append(status); story.prepend(tools); return;
  }
  const speed = document.createElement('select');
  speed.setAttribute('aria-label','朗讀速度');
  for (const [value,text] of [['1','一般 1×'],['0.75','慢速 0.75×']]) {
    const o = document.createElement('option'); o.value = value; o.textContent = text; speed.append(o);
  }
  try { const v = localStorage.getItem('daily-japanese-rate'); if (v === '0.75' || v === '1') speed.value = v; } catch (_) {}
  const stop = document.createElement('button');
  stop.type = 'button'; stop.className = 'speech-stop'; stop.textContent = '停止'; stop.disabled = true;
  tools.append(speed,stop,status); story.prepend(tools);
  let active = null, utterance = null, turn = 0;
  function setPlaying(b,on) {
    if (!b) return;
    b.classList.toggle('is-speaking',on);
    b.setAttribute('aria-pressed',String(on));
    b.setAttribute('aria-label',on ? '停止日文朗讀' : '朗讀日文');
    b.title = on ? '停止日文朗讀' : '朗讀日文';
  }
  function clear() {
    setPlaying(active,false); active = null; utterance = null; stop.disabled = true;
  }
  function cancel() { ++turn; clear(); synth.cancel(); status.textContent = ''; }
  stop.addEventListener('click',cancel);
  speed.addEventListener('change',() => {
    try { localStorage.setItem('daily-japanese-rate',speed.value); } catch (_) {}
    if(active) cancel();
  });
  function voiceFor(voices) {
    const ja = voices.filter(v => /^ja(?:[-_]|$)/i.test(v.lang));
    return ja.find(v => v.localService && /enhanced|premium|高品質/i.test(v.name))
      || ja.find(v => v.localService && v.default)
      || ja.find(v => v.localService)
      || ja.find(v => v.default) || ja[0];
  }
  // Prime voice discovery; Safari may populate voices asynchronously.
  synth.getVoices();
  function play(button,text) {
    if (active === button) { cancel(); return; }
    cancel();
    const voices = synth.getVoices();
    const voice = voiceFor(voices);
    if (voices.length && !voice) {
      status.textContent = '裝置沒有日文語音，請在系統語音設定加入日文。'; return;
    }
    const u = new Speech(text);
    u.lang = 'ja-JP';
    if (voice) u.voice = voice;
    u.rate = Number(speed.value) || 1;
    const thisTurn = turn;
    active = button; utterance = u; setPlaying(button,true); stop.disabled = false;
    u.onend = () => { if (turn === thisTurn) { clear(); status.textContent = ''; } };
    u.onerror = e => {
      if (turn !== thisTurn) return;
      clear();
      if (!['canceled','interrupted'].includes(e.error)) status.textContent = '無法播放，請確認裝置音量與日文語音設定。';
    };
    try { synth.speak(u); }
    catch (_) { clear(); status.textContent = '無法播放，請確認裝置的日文語音設定。'; }
  }
  for (const {el,text} of matches) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'speech-play';
    b.setAttribute('aria-pressed','false'); b.setAttribute('aria-label','朗讀日文'); b.title = '朗讀日文';
    const ns = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(ns,'svg');
    icon.setAttribute('viewBox','0 0 24 24'); icon.setAttribute('aria-hidden','true');
    icon.setAttribute('width','19'); icon.setAttribute('height','19'); icon.setAttribute('fill','none');
    icon.setAttribute('stroke','currentColor'); icon.setAttribute('stroke-width','1.8');
    icon.setAttribute('stroke-linecap','round'); icon.setAttribute('stroke-linejoin','round');
    for (const d of ['M11 5 6 9H3v6h3l5 4V5Z','M15 9a4 4 0 0 1 0 6','M18 6a8 8 0 0 1 0 12']) {
      const path = document.createElementNS(ns,'path'); path.setAttribute('d',d); icon.append(path);
    }
    b.append(icon);
    b.addEventListener('click',() => play(b,text));
    el.append(b);
  }
  window.addEventListener('pagehide',cancel);
  document.addEventListener('visibilitychange',() => { if(document.hidden) cancel(); });
})();
