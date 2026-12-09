/* BoshPlus 3D bench: the link between the studio (real.js, extra.js) and the app.
   The app sends commands with injectJavaScript: window.lab3d.handle({ type, ... }).
   The page sends JSON messages back through window.ReactNativeWebView.postMessage:
     { type: 'ready' }                        the first instrument is on the bench
     { type: 'state', ... }                   what the studio's hidden panels show (sent when it changes)
     { type: 'error', message }               no 3D on this device, or a script failed */
(function () {
  const $ = (id) => document.getElementById(id);
  const send = (msg) => { try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(msg)); } catch (e) {} };
  const text = (id) => { const el = $(id); return el ? el.textContent.trim() : ''; };

  // The studio could not start (no WebGL, or the library failed): it leaves its message in #msg.
  if ($('msg')) { send({ type: 'error', message: text('msg') || 'The 3D bench could not start.' }); return; }

  function controls() {
    const box = $('ctl'); if (!box) return [];
    return Array.from(box.children).map((el, i) => {
      const range = el.querySelector('input[type=range]');
      if (range) {
        const label = el.querySelector('label span'), out = el.querySelector('output');
        return { t: 'range', index: Number(range.id.slice(1)), label: label ? label.textContent : '', min: Number(range.min), max: Number(range.max), step: Number(range.step), value: Number(range.value), text: out ? out.textContent : '' };
      }
      return { t: 'buttons', index: i, items: Array.from(el.querySelectorAll('button')).map((b) => ({ label: b.textContent.trim(), main: b.classList.contains('main') })) };
    });
  }

  function snapshot() {
    const selected = Array.from(document.querySelectorAll('#parts button')).findIndex((b) => b.getAttribute('aria-pressed') === 'true');
    return {
      type: 'state',
      key: window.lab3dStudio ? window.lab3dStudio.current() : location.hash.slice(1),
      lab: text('lab'), title: text('name'), desc: text('desc'),
      hud: text('hudLabel'), reading: text('hudValue'), status: text('status'),
      controls: controls(),
      parts: Array.from(document.querySelectorAll('#parts button')).map((b) => b.textContent.replace(/^\d+/, '').trim()),
      selected, partInfo: text('partInfo'),
      mistakes: Array.from(document.querySelectorAll('#mistakes li')).map((li) => li.textContent.trim()),
      labels: $('tLabels') ? $('tLabels').getAttribute('aria-pressed') === 'true' : true,
      spin: $('tSpin') ? $('tSpin').getAttribute('aria-pressed') === 'true' : false
    };
  }

  let last = '';
  function report(force) {
    const s = snapshot(); const json = JSON.stringify(s);
    if (force || json !== last) { last = json; send(s); }
  }

  function press(label) {
    const b = Array.from(document.querySelectorAll('#ctl button')).find((x) => x.textContent.trim() === label);
    if (b) b.click();
    return !!b;
  }

  function setRange(index, value) {
    const input = $('r' + index); if (!input) return false;
    input.value = String(value); input.dispatchEvent(new Event('input'));
    return true;
  }

  window.lab3d = {
    handle(cmd) {
      if (!cmd || typeof cmd !== 'object') return;
      switch (cmd.type) {
        case 'open': if (typeof cmd.key === 'string' && window.lab3dStudio) window.lab3dStudio.open(cmd.key); break;
        case 'press': press(String(cmd.label)); break;
        case 'range': setRange(Number(cmd.index), Number(cmd.value)); break;
        case 'part': { const b = document.querySelectorAll('#parts button')[Number(cmd.index)]; if (b) b.click(); break; }
        case 'reset': if ($('tReset')) $('tReset').click(); break;
        case 'labels': if ($('tLabels') && ($('tLabels').getAttribute('aria-pressed') === 'true') !== !!cmd.on) $('tLabels').click(); break;
        case 'spin': if ($('tSpin') && ($('tSpin').getAttribute('aria-pressed') === 'true') !== !!cmd.on) $('tSpin').click(); break;
        case 'inset': document.documentElement.style.setProperty('--eye-bottom', Math.max(12, Number(cmd.bottom) || 0) + 'px'); break;
        default: break;
      }
      setTimeout(() => report(false), 30);
    }
  };

  window.addEventListener('error', (e) => send({ type: 'error', message: String((e && e.message) || 'Script error') }));
  report(true);
  send({ type: 'ready' });
  // Readings change as the scene animates (a falling drop, a swinging needle): keep the app up to date.
  setInterval(() => report(false), 200);
})();
