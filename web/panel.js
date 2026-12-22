const $ = id => document.getElementById(id);
const clamp = (x, max) => Math.max(0, Math.min(x, max));

const hudKey = 'chronobot.hud.v1';
export function readHud(storage) {
  try {
    const saved = JSON.parse((storage ?? localStorage).getItem(hudKey));
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) return saved;
  } catch { /* Storage is optional. */ }
  return {};
}

export function saveHud(changes,storage) {
  try { (storage ?? localStorage).setItem(hudKey,JSON.stringify({...readHud(storage),...changes})); }
  catch { /* Keep the current session usable without storage. */ }
}

function mountCinema(enabled) {
  const button = $('cinema');
  let timer;
  function wake() {
    clearTimeout(timer);
    document.body.classList.remove('screening');
    if (!enabled) return;
    timer = setTimeout(() => {
      const editing = document.activeElement.matches('#message') ||
        (CSS.supports('selector(select:open)') && document.activeElement.matches('select:open'));
      if ($('crew').open || editing ||
          $('grip').matches(':active') || !$('loading').hidden) return;
      $('cinemaTip').hidden = true;
      document.body.classList.add('screening');
    },4000);
  }
  function toggle(value) {
    enabled = value;
    button.setAttribute('aria-pressed',String(enabled));
    button.title = enabled ? 'Exit cinema mode' : 'Cinema mode · Hide controls after 4 seconds';
    wake();
  }
  button.onclick = () => {
    toggle(!enabled);
    saveHud({cinema:enabled});
    $('cinemaTip').hidden = !enabled;
  };
  document.addEventListener('keydown',event => {
    if (!enabled || $('crew').open) return;
    if (event.key === 'Escape') {
      event.stopImmediatePropagation();
      button.click();
    } else wake();
  });
  document.addEventListener('focusout',event => {
    if (enabled && event.target.matches('#message,select')) wake();
  });
  for (const type of ['pointermove','pointerdown','pointerup','wheel','change']) {
    document.addEventListener(type,() => { if (enabled) wake(); },{passive:true});
  }
  $('loading').addEventListener('ready',wake,{once:true});
  $('crew').addEventListener('close',wake);
  toggle(enabled);
}

export function mountPanel() {
  const saved = readHud();
  mountCinema(saved.cinema === true);
  const panel = $('dock'), handle = $('grip');
  let drag, position;
  function place(x,y) {
    const bounds = $('bounds');
    position = { x:clamp(x,bounds.clientWidth-panel.offsetWidth), y:clamp(y,bounds.clientHeight-panel.offsetHeight) };
    panel.style.right = panel.style.bottom = 'auto';
    panel.style.left = position.x + 'px';
    panel.style.top = position.y + 'px';
  }
  function keepInside() {
    if (position) place(position.x,position.y);
  }
  new ResizeObserver(keepInside).observe(panel);
  new ResizeObserver(keepInside).observe($('bounds'));
  // Don't let a fast drag turn into a page fling that consumes the next tap.
  handle.addEventListener('touchstart', event => event.preventDefault(), {passive:false});
  handle.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    handle.setPointerCapture(e.pointerId);
    drag = {x:e.clientX-panel.offsetLeft,y:e.clientY-panel.offsetTop};
  };
  handle.onpointermove = e => {
    if (drag && handle.hasPointerCapture(e.pointerId)) place(e.clientX-drag.x,e.clientY-drag.y);
  };
  handle.onlostpointercapture = () => {
    if (drag && position) saveHud({position});
    drag = null;
  };
  handle.ondblclick = () => {
    position = null;
    saveHud({position:null});
    panel.style.right = panel.style.bottom = panel.style.left = panel.style.top = '';
  };
  handle.onkeydown = e => {
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    place(panel.offsetLeft + (e.key==='ArrowRight' ? 20 : e.key==='ArrowLeft' ? -20 : 0),
      panel.offsetTop + (e.key==='ArrowDown' ? 20 : e.key==='ArrowUp' ? -20 : 0));
    saveHud({position});
  };
  const fold = $('fold');
  fold.onclick = () => {
    const closed = panel.classList.toggle('collapsed');
    fold.setAttribute('aria-expanded',String(!closed));
    fold.setAttribute('aria-label',closed ? 'Open controls' : 'Collapse controls');
  };
  if (saved.collapsed ?? matchMedia('(max-width:640px)').matches) fold.click();
  fold.addEventListener('click',()=>saveHud({collapsed:panel.classList.contains('collapsed')}));
  document.addEventListener('keydown', e => {
    if (e.key==='Escape' && !$('crew').open && !document.fullscreenElement && !panel.classList.contains('collapsed')) fold.click();
  });
  const full = $('full');
  full.hidden = !document.fullscreenEnabled;
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { full.hidden = true; }
  };
  document.addEventListener('fullscreenchange',()=>full.setAttribute('aria-pressed',String(Boolean(document.fullscreenElement))));
  const tabs = panel.querySelectorAll('[data-tab]');
  for (const tab of tabs) tab.onclick = () => {
    for (const item of tabs) {
      item.setAttribute('aria-pressed',String(item===tab));
      $(item.dataset.tab).hidden = item!==tab;
    }
    $('pages').scrollTop = 0;
    saveHud({tab:tab.dataset.tab});
  };
  const groups = panel.querySelectorAll('details');
  for (const group of groups) {
    const key = group.querySelector('summary').textContent;
    if (typeof saved.groups?.[key] === 'boolean') group.open = saved.groups[key];
    group.addEventListener('toggle',() => {
      saveHud({groups:Object.fromEntries(Array.from(groups,g=>[g.querySelector('summary').textContent,g.open]))});
    });
  }
  if (saved.tab === 'ranking') $('ranking').open = true;
  Array.from(tabs).find(tab=>tab.dataset.tab === saved.tab)?.click();
  if (Number.isFinite(saved.position?.x) && Number.isFinite(saved.position?.y)) {
    place(saved.position.x,saved.position.y);
  }
}

export function viewport(width, height, quality = 1, density = globalThis.devicePixelRatio || 1) {
  // Three.js uses a pixel ratio of 1. Its render targets need physical pixels.
  const pixels = 3840 * 2160;
  const scale = Math.min(density * quality, Math.sqrt(pixels / Math.max(1,width*height)),
    8192 / Math.max(1,width,height));
  return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
