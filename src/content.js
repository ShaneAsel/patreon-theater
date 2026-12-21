import { detect, ancestors, navigationRails } from './adapter.js';
import { normalize, panelWidth, isPost, MODES } from './settings.js';

const KEY = 'patreonTheater';
let settings = normalize(),
  found = null,
  active = 'standard',
  route = location.pathname;
let marks = new Map(),
  ui,
  timer,
  observer,
  stopped = false,
  saveTimer,
  storageError = false;
let savedScroll = null;
let inertNodes = new Set(),
  rails = [],
  railObserver,
  lastThreadScroll = 0;
function mark(el, name) {
  if (!el) return;
  if (!marks.has(el)) marks.set(el, new Set());
  el.classList.add(name);
  marks.get(el).add(name);
}
function restore() {
  for (const el of inertNodes) el.inert = false;
  inertNodes.clear();
  for (const [el, names] of marks) for (const name of names) el.classList.remove(name);
  marks.clear();
  document.documentElement.removeAttribute('data-pt-mode');
  active = 'standard';
}
function isolateBackground() {
  const protectedNodes = [found.player, found.comments, ui.host, ...rails].filter(Boolean);
  function visit(el) {
    if (
      protectedNodes.includes(el) ||
      el.matches('script,style,link,[role=dialog],[role=menu],[data-overlay-dismiss]')
    )
      return;
    if (protectedNodes.some((n) => el.contains(n))) {
      for (const child of el.children) visit(child);
    } else {
      mark(el, 'pt-background');
      if (!el.inert) {
        el.inert = true;
        inertNodes.add(el);
      }
    }
  }
  for (const child of document.body.children) visit(child);
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await chrome.storage.local.set({ [KEY]: settings });
      storageError = false;
    } catch {
      storageError = true;
      render();
    }
  }, 200);
}
function button(text, action, title = text) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.title = title;
  b.addEventListener('click', action);
  return b;
}
function createUI() {
  const host = document.createElement('div');
  host.id = 'patreon-theater-ui';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `:host{all:initial;font:13px/1.4 system-ui,sans-serif;color:var(--global-content-regular-default,#eee)}:host([hidden]){display:none!important}*{box-sizing:border-box}button{font:inherit;color:inherit;cursor:pointer;border:1px solid transparent;border-radius:8px;padding:8px 12px;background:transparent;white-space:nowrap}button:hover{background:var(--global-bg-base-hover,#323238)}button:focus-visible,[role=separator]:focus-visible{outline:3px solid #a2badf;outline-offset:2px}button[aria-pressed=true]{background:var(--global-content-regular-default,#eee);color:var(--global-bg-base-default,#18181b)}.bar{position:fixed;z-index:2147483647;right:20px;bottom:20px;display:flex;align-items:center;gap:4px;padding:6px;flex-wrap:wrap;max-width:calc(100vw - var(--pt-left,0px) - 24px);border:1px solid var(--global-border-muted-default,#45454a);border-radius:14px;background:var(--global-bg-base-default,#1c1c1c);box-shadow:0 8px 28px #0003}.exit{display:none;border-color:var(--global-border-strong-default,#777);font-weight:650}:host([active]) .exit{display:block}.brand{font-weight:650;padding:0 12px}.stage{display:none;position:fixed;inset:0 0 0 var(--pt-left,0px);background:var(--global-bg-pageAlt-default,#121212);z-index:80}.info{display:none;position:fixed;left:calc(var(--pt-left,0px) + 24px);right:calc(var(--pt-panel,360px) + 48px);bottom:calc(var(--pt-controls-space,82px) + 6px);z-index:2147483646;align-items:center;gap:16px}.copy{min-width:0;flex:1}.title{font-size:17px;font-weight:650;white-space:normal;overflow-wrap:anywhere;max-height:25vh;overflow:auto}.sub{opacity:.65;font-size:12px;margin-top:4px}.notice{display:none;position:fixed;right:24px;top:36px;width:var(--pt-panel,360px);padding:24px;z-index:101;color:inherit}.divider{display:none;position:fixed;right:calc(var(--pt-panel,360px) + 26px);top:24px;bottom:var(--pt-controls-space,82px);width:14px;z-index:101;cursor:col-resize;touch-action:none}.divider:after{content:'';position:absolute;left:6px;top:42%;height:44px;width:3px;border-radius:9px;background:var(--global-border-strong-default,#666)}:host([active]) .stage,:host([active]) .info{display:flex}:host([active]) .bar{bottom:20px;right:24px}:host([active]) .bar .brand{display:block}:host([active=theater]) .divider{display:block}:host([active=cinema]) .info{right:24px}:host([missing]) .notice{display:block}:host(:not([active])) .brand{display:none}.help{font-size:12px;opacity:.65;margin-left:8px}@media(max-width:760px){.bar{right:12px!important;left:calc(var(--pt-left,0px) + 12px);justify-content:center}.brand{display:none!important}.info{left:calc(var(--pt-left,0px) + 16px);right:16px;bottom:auto;top:calc(16px + var(--pt-video-h,220px));min-height:62px;padding:10px 0;gap:8px}.info .copy{flex-basis:100%}.info{flex-wrap:wrap}:host([active]) .mode-standard{display:none}.title{font-size:14px}.sub{font-size:11px}.divider{display:none!important}.notice{top:calc(28px + var(--pt-info-h,62px) + var(--pt-video-h,220px));left:calc(var(--pt-left,0px) + 16px);right:16px;width:auto}.help{display:none}}@media(prefers-reduced-motion:no-preference){button{transition:background .12s}}`;
  const stage = document.createElement('div');
  stage.className = 'stage';
  stage.setAttribute('aria-hidden', 'true');
  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Patreon viewing mode');
  const brand = document.createElement('span');
  brand.className = 'brand';
  brand.textContent = '▰ Theater';
  bar.append(brand);
  const buttons = MODES.map((mode) => {
    const b = button(
      mode[0].toUpperCase() + mode.slice(1),
      () => setMode(mode),
      `${mode} view`,
    );
    b.className = `mode-${mode}`;
    bar.append(b);
    return b;
  });
  const exitButton = button(
    'Exit theater ×',
    () => setMode('standard'),
    'Return to the original Patreon page',
  );
  exitButton.className = 'exit';
  bar.append(exitButton);
  const info = document.createElement('div');
  info.className = 'info';
  const copy = document.createElement('div');
  copy.className = 'copy';
  const title = document.createElement('div');
  title.className = 'title';
  title.setAttribute('role', 'heading');
  title.setAttribute('aria-level', '1');
  const sub = document.createElement('div');
  sub.className = 'sub';
  copy.append(title, sub);
  info.append(
    copy,
    button('Post details ↗', () => {
      setMode('standard');
      document.querySelector('h1')?.scrollIntoView({ block: 'start' });
    }),
  );
  const notice = document.createElement('div');
  notice.className = 'notice';
  notice.setAttribute('role', 'status');
  const divider = document.createElement('div');
  divider.className = 'divider';
  divider.tabIndex = 0;
  divider.setAttribute('role', 'separator');
  divider.setAttribute('aria-label', 'Comments panel width');
  divider.setAttribute('aria-orientation', 'vertical');
  divider.setAttribute('aria-valuemin', '280');
  let dragging = false;
  divider.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    divider.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  divider.addEventListener('pointermove', (e) => {
    if (dragging) {
      settings.width = normalize({ width: innerWidth - e.clientX - 32 }).width;
      size();
    }
  });
  const end = () => {
    if (dragging) {
      dragging = false;
      save();
    }
  };
  divider.addEventListener('pointerup', end);
  divider.addEventListener('pointercancel', end);
  divider.addEventListener('lostpointercapture', end);
  divider.addEventListener('dblclick', () => {
    settings.width = 360;
    size();
    save();
  });
  divider.addEventListener('keydown', (e) => {
    // A saved width can exceed the space left beside the video.
    const current = Number(divider.getAttribute('aria-valuenow'));
    const maximum = Number(divider.getAttribute('aria-valuemax'));
    let w = current;
    if (e.key === 'ArrowLeft') w += 20;
    else if (e.key === 'ArrowRight') w -= 20;
    else if (e.key === 'Home') w = 280;
    else if (e.key === 'End') w = maximum;
    else return;
    e.preventDefault();
    const next = Math.min(maximum, normalize({ width: w }).width);
    if (next === current) return;
    settings.width = next;
    size();
    save();
  });
  shadow.append(style, stage, bar, info, notice, divider);
  document.body.append(host);
  return { host, buttons, title, sub, notice, divider, info, exitButton, bar };
}
function size() {
  const root = document.documentElement;
  const left = Math.ceil(
    Math.max(
      0,
      ...rails
        .filter((el) => el.isConnected)
        .map((el) =>
          el.getBoundingClientRect().width > 0 ? el.getBoundingClientRect().right : 0,
        ),
    ),
  );
  root.style.setProperty('--pt-left', `${left}px`);
  const usable = innerWidth - left;
  const panel = Math.round(panelWidth(settings.width, usable));
  root.style.setProperty('--pt-panel', `${panel}px`);
  const controlsSpace = Math.ceil(ui?.bar.getBoundingClientRect().height || 50) + 32;
  root.style.setProperty('--pt-controls-space', `${controlsSpace}px`);
  const ratio =
    found?.video.videoWidth && found.video.videoHeight
      ? found.video.videoWidth / found.video.videoHeight
      : 16 / 9;
  const narrow = innerWidth <= 760;
  const availableW =
    usable - (narrow ? 32 : 48) - (active === 'theater' && !narrow ? panel + 24 : 0);
  const infoHeight = Math.ceil(ui?.info.getBoundingClientRect().height || 62);
  const footer = controlsSpace + infoHeight + 24;
  root.style.setProperty('--pt-info-h', `${infoHeight}px`);
  root.style.setProperty('--pt-footer', `${footer}px`);
  const availableH =
    narrow && active === 'theater'
      ? Math.min(innerHeight * 0.38, (usable - 32) / ratio)
      : Math.max(100, innerHeight - 24 - footer);
  const width = Math.max(100, Math.min(availableW, availableH * ratio));
  const height = width / ratio;
  root.style.setProperty('--pt-video-w', `${width}px`);
  root.style.setProperty('--pt-video-h', `${height}px`);
  root.style.setProperty(
    '--pt-video-left',
    `${left + (narrow ? (usable - width) / 2 : 24 + (availableW - width) / 2)}px`,
  );
  root.style.setProperty(
    '--pt-video-top',
    `${narrow ? 16 : 24 + (availableH - height) / 2}px`,
  );
  ui?.divider.setAttribute('aria-valuemax', String(Math.round(panelWidth(600, usable))));
  ui?.divider.setAttribute('aria-valuenow', String(panel));
}
function render() {
  if (!ui) return;
  ui.host.hidden = !found;
  if (active === 'standard') ui.host.removeAttribute('active');
  else ui.host.setAttribute('active', active);
  ui.host.toggleAttribute('missing', active === 'theater' && !found?.comments);
  ui.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i] === active)));
  ui.title.textContent = found?.title || 'Patreon Theater';
  ui.title.title = ui.title.textContent;
  ui.exitButton.textContent = active === 'cinema' ? 'Exit cinema ×' : 'Exit theater ×';
  ui.sub.textContent = storageError
    ? 'Preference could not be saved. Reload this tab after extension updates.'
    : found?.comments
      ? found.layout
        ? 'Native Patreon comments · Esc to exit'
        : 'Native comments · composer stays in its original position'
      : 'Cinema view available · Esc to exit';
  ui.notice.textContent =
    'Comments are not available in this layout yet. Use Post details to open the original page, or choose Cinema.';
  size();
}
function layoutDamaged() {
  return [...marks].some(
    ([el, names]) => el.isConnected && [...names].some((name) => !el.classList.contains(name)),
  );
}
function apply() {
  const scroll = layoutDamaged()
    ? lastThreadScroll
    : found?.thread?.scrollTop || lastThreadScroll;
  restore();
  rails = navigationRails();
  railObserver?.disconnect();
  for (const rail of rails) railObserver?.observe(rail);
  if (!found || settings.mode === 'standard') {
    render();
    return;
  }
  if (!savedScroll) savedScroll = { x: scrollX, y: scrollY };
  active = settings.mode;
  document.documentElement.setAttribute('data-pt-mode', active);
  mark(found.player, 'pt-player');
  for (const el of ancestors(found.player)) mark(el, 'pt-unclip');
  if (found.comments) {
    for (const el of ancestors(found.comments)) mark(el, 'pt-unclip');
    mark(found.comments, active === 'cinema' ? 'pt-hidden-comments' : 'pt-comments');
    if (active === 'theater' && found.layout) {
      for (let p = found.layout; p && found.comments.contains(p); p = p.parentElement) {
        mark(p, 'pt-comment-layout');
        if (p === found.comments) break;
      }
      mark(found.thread, 'pt-thread');
      mark(found.composer, 'pt-composer');
    }
  }
  isolateBackground();
  render();
  if (active === 'theater' && found.thread) {
    found.thread.scrollTop = scroll;
    lastThreadScroll = scroll;
  }
}
function setMode(mode) {
  if (!MODES.includes(mode)) return;
  if (active === 'standard' && mode !== 'standard') savedScroll = { x: scrollX, y: scrollY };
  settings.mode = mode;
  apply();
  save();
  if (mode === 'standard' && savedScroll) {
    scrollTo(savedScroll.x, savedScroll.y);
    savedScroll = null;
  }
}
function scan() {
  if (stopped) return;
  const changed = route !== location.pathname;
  route = location.pathname;
  if (changed) {
    restore();
    found = null;
    savedScroll = null;
    lastThreadScroll = 0;
  }
  if (!isPost(route)) {
    restore();
    found = null;
    render();
    return;
  }
  // Temporarily hidden comments in cinema are still part of this same post.
  const next = detect();
  if (!next) {
    if (found) {
      restore();
      found = null;
      render();
    }
    return;
  }
  const differs =
    !found ||
    ['player', 'video', 'comments', 'layout', 'composer', 'thread', 'title'].some(
      (k) => found[k] !== next[k],
    );
  found = next;
  const nextRails = navigationRails();
  if (
    differs ||
    layoutDamaged() ||
    nextRails.length !== rails.length ||
    nextRails.some((rail, i) => rail !== rails[i])
  )
    apply();
}
function schedule() {
  if (timer || stopped) return;
  timer = setTimeout(() => {
    timer = null;
    scan();
  }, 120);
}
async function start() {
  try {
    settings = normalize((await chrome.storage.local.get(KEY))[KEY]);
  } catch {
    storageError = true;
  }
  ui = createUI();
  if (typeof ResizeObserver !== 'undefined') railObserver = new ResizeObserver(size);
  scan();
  if (typeof ResizeObserver !== 'undefined') {
    const infoObserver = new ResizeObserver(size);
    infoObserver.observe(ui.info);
    infoObserver.observe(ui.bar);
  }
  observer = new MutationObserver((records) => {
    if (
      records.some((r) =>
        r.type === 'attributes'
          ? marks.has(r.target) &&
            [...marks.get(r.target)].some((name) => !r.target.classList.contains(name))
          : !ui.host.contains(r.target),
      )
    )
      schedule();
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
  });
  document.addEventListener(
    'scroll',
    (e) => {
      if (e.target === found?.thread && active === 'theater' && !layoutDamaged())
        lastThreadScroll = e.target.scrollTop;
    },
    true,
  );
  document.addEventListener('loadedmetadata', size, true);
  addEventListener('resize', size);
  addEventListener('popstate', schedule);
  addEventListener('hashchange', schedule);
  // A lightweight URL check also catches pushState/replaceState without patching Patreon.
  setInterval(() => {
    if (!document.hidden && (location.pathname !== route || !found)) schedule();
  }, 750);
  document.addEventListener('keydown', (e) => {
    const editing = e
      .composedPath()
      .some(
        (n) =>
          n instanceof HTMLElement &&
          (n.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName)),
      );
    if (editing || document.fullscreenElement || e.defaultPrevented) return;
    if (
      e.key === 'Escape' &&
      active !== 'standard' &&
      !document.querySelector('[role="dialog"][aria-modal="true"]')
    )
      setMode('standard');
    if (e.altKey && e.shiftKey && e.code === 'KeyT' && found) {
      e.preventDefault();
      setMode(MODES[(MODES.indexOf(active) + 1) % 3]);
    }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY]) {
      settings = normalize(changes[KEY].newValue);
      apply();
    }
  });
  addEventListener('pagehide', () => {
    restore();
  });
  addEventListener('pageshow', () => {
    scan();
    apply();
  });
}
start().catch(() => {
  stopped = true;
  restore();
  ui?.host.remove();
});
