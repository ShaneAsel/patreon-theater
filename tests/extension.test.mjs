import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { normalize, panelWidth, isPost } from '../src/settings.js';
import { detect } from '../src/adapter.js';
const html = await readFile('tests/fixture.html', 'utf8');
const bundle = (
  await build({
    entryPoints: ['src/content.js'],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'chrome120',
  })
).outputFiles[0].text;
function fixture(mode = 'standard') {
  const dom = new JSDOM(html, {
    url: 'https://www.patreon.com/creator/posts/demo-1',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const w = dom.window;
  let values = { patreonTheater: { mode, width: 360 } },
    listeners = [];
  w.HTMLElement.prototype.getBoundingClientRect = function () {
    return { width: 640, height: 360, left: 0, right: 640, top: 0, bottom: 360 };
  };
  w.scrollTo = () => {};
  w.chrome = {
    storage: {
      local: {
        get: async () => values,
        set: async (v) => {
          values = { ...values, ...v };
          listeners.forEach((fn) =>
            fn({ patreonTheater: { newValue: v.patreonTheater } }, 'local'),
          );
        },
      },
      onChanged: { addListener: (f) => listeners.push(f) },
    },
  };
  const get = () => w.document.querySelector('#patreon-theater-ui')?.shadowRoot;
  return {
    dom,
    w,
    get,
    values: () => values,
    start: () => w.eval(bundle),
    mode: (m) =>
      [...get().querySelectorAll('button')]
        .find((b) => b.textContent.toLowerCase() === m)
        .click(),
  };
}
const settle = () => new Promise((r) => setTimeout(r, 160));
for (const [name, input, expected] of [
  ['defaults', null, { mode: 'standard', width: 360 }],
  ['invalid mode', { mode: 'evil', width: 0 }, { mode: 'standard', width: 280 }],
  ['maximum', { mode: 'cinema', width: 900 }, { mode: 'cinema', width: 600 }],
  ['NaN', { mode: 'theater', width: NaN }, { mode: 'theater', width: 360 }],
])
  test(name, () => assert.deepEqual(normalize(input), expected));
test('supported route shapes and feed exclusion', () => {
  assert.ok(isPost('/posts/episode-123'));
  assert.ok(isPost('/creator/posts/episode-123'));
  assert.ok(!isPost('/creator/posts'));
  assert.ok(!isPost('/feed'));
});
test('width keeps usable video space', () => assert.equal(panelWidth(600, 1000), 450));
test('current Patreon adapter keeps complete native player and composer branches', () => {
  const f = fixture();
  try {
    const d = detect(f.w.document);
    assert.match(d.player.className, /aspectRatio/);
    assert.equal(d.composer.className, 'composer');
    assert.equal(d.thread.dataset.tag, 'comment-list');
  } finally {
    f.dom.window.close();
  }
});
test('semantic fallback leaves unknown composer unmodified', () => {
  const f = fixture();
  try {
    const el = f.w.document.querySelector('#content-card-comment-thread-container');
    el.removeAttribute('id');
    el.removeAttribute('data-tag');
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', 'Comments');
    el.querySelector('[data-tag="comment-list"]').remove();
    const d = detect(f.w.document);
    assert.equal(d.comments, el);
    assert.equal(d.layout, null);
  } finally {
    f.dom.window.close();
  }
});
test('iframe providers are allowlisted', () => {
  const f = fixture();
  try {
    const v = f.w.document.querySelector('video');
    v.outerHTML = '<iframe src="https://evil.example/embed/1"></iframe>';
    assert.equal(detect(f.w.document), null);
    f.w.document.querySelector('iframe').src = 'https://www.youtube.com/embed/123';
    assert.ok(detect(f.w.document));
  } finally {
    f.dom.window.close();
  }
});
test('mode changes preserve native nodes, draft and listeners; restore classes', async () => {
  const f = fixture();
  try {
    const doc = f.w.document,
      v = doc.querySelector('video'),
      parent = v.parentNode,
      field = doc.querySelector('textarea');
    field.value = 'Unsent draft';
    let events = 0;
    field.addEventListener('input', () => events++);
    f.start();
    await settle();
    f.mode('theater');
    assert.ok(doc.querySelector('.pt-player'));
    assert.ok(doc.querySelector('.pt-composer'));
    assert.equal(v.parentNode, parent);
    assert.equal(doc.querySelector('textarea'), field);
    field.dispatchEvent(new f.w.Event('input'));
    assert.equal(events, 1);
    f.mode('cinema');
    assert.ok(doc.querySelector('.pt-hidden-comments'));
    f.mode('standard');
    assert.equal(doc.querySelector('.pt-player'), null);
    assert.equal(field.value, 'Unsent draft');
    assert.equal(doc.documentElement.hasAttribute('data-pt-mode'), false);
  } finally {
    f.dom.window.close();
  }
});
test('saved preference applies and keyboard resize persists', async () => {
  const f = fixture('theater');
  try {
    f.start();
    await settle();
    assert.equal(f.w.document.documentElement.dataset.ptMode, 'theater');
    f.get()
      .querySelector('[role=separator]')
      .dispatchEvent(new f.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await new Promise((r) => setTimeout(r, 250));
    assert.equal(f.values().patreonTheater.width, 380);
  } finally {
    f.dom.window.close();
  }
});
test('one arrow press shrinks a panel capped by the viewport', async () => {
  const f = fixture('theater');
  try {
    f.w.innerWidth = 1000;
    f.values().patreonTheater.width = 600;
    f.start();
    await settle();
    const divider = f.get().querySelector('[role=separator]');
    const press = (key) => divider.dispatchEvent(new f.w.KeyboardEvent('keydown', { key }));
    const width = () => f.w.document.documentElement.style.getPropertyValue('--pt-panel');
    assert.equal(width(), '450px');
    press('ArrowRight');
    assert.equal(width(), '430px');
    assert.equal(divider.getAttribute('aria-valuenow'), '430');
    press('End');
    assert.equal(width(), '450px');
    press('ArrowRight');
    assert.equal(width(), '430px');
    await new Promise((r) => setTimeout(r, 250));
    assert.equal(f.values().patreonTheater.width, 430);
  } finally {
    f.dom.window.close();
  }
});
test('divider reports the usable width after navigation and window resizing', async () => {
  const f = fixture('theater');
  try {
    f.w.innerWidth = 1072;
    const rail = f.w.document.querySelector('.site-rail');
    rail.getBoundingClientRect = () => ({
      left: 0, right: 72, top: 0, bottom: 768, width: 72, height: 768,
    });
    f.start();
    await settle();
    const divider = f.get().querySelector('[role=separator]');
    assert.equal(divider.getAttribute('aria-valuemax'), '450');
    f.w.innerWidth = 1600;
    f.w.dispatchEvent(new f.w.Event('resize'));
    assert.equal(divider.getAttribute('aria-valuemax'), '600');
    assert.equal(divider.getAttribute('aria-valuenow'), '360');
  } finally {
    f.dom.window.close();
  }
});
test('comments remount is detected and old nodes restored', async () => {
  const f = fixture('theater');
  try {
    f.start();
    await settle();
    const old = f.w.document.querySelector('.pt-comments');
    const replacement = old.cloneNode(true);
    replacement.className = '';
    old.replaceWith(replacement);
    await settle();
    assert.ok(replacement.classList.contains('pt-comments'));
    assert.ok(!old.classList.contains('pt-comments'));
  } finally {
    f.dom.window.close();
  }
});
test('missing comments uses explicit fallback; delayed native comments attach', async () => {
  const f = fixture('theater');
  try {
    const c = f.w.document.querySelector('#content-card-comment-thread-container');
    c.remove();
    f.start();
    await settle();
    assert.ok(f.w.document.querySelector('#patreon-theater-ui').hasAttribute('missing'));
    f.w.document.querySelector('article').append(c);
    await settle();
    assert.ok(c.classList.contains('pt-comments'));
  } finally {
    f.dom.window.close();
  }
});
test('SPA departure cleans layout and hides controls', async () => {
  const f = fixture('theater');
  try {
    f.start();
    await settle();
    f.w.history.pushState({}, '', '/feed');
    f.w.document.querySelector('h1').textContent = 'Feed';
    await settle();
    assert.equal(f.w.document.querySelector('.pt-player'), null);
    assert.ok(f.w.document.querySelector('#patreon-theater-ui').hidden);
  } finally {
    f.dom.window.close();
  }
});
test('Escape does not consume native editor input', async () => {
  const f = fixture('theater');
  try {
    f.start();
    await settle();
    f.w.document
      .querySelector('textarea')
      .dispatchEvent(new f.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(f.w.document.documentElement.dataset.ptMode, 'theater');
    f.w.document.body.dispatchEvent(
      new f.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    assert.equal(f.w.document.documentElement.dataset.ptMode, undefined);
  } finally {
    f.dom.window.close();
  }
});
test('unknown player disappearance restores page', async () => {
  const f = fixture('theater');
  try {
    f.start();
    await settle();
    f.w.document.querySelector('video').remove();
    await settle();
    assert.equal(f.w.document.documentElement.dataset.ptMode, undefined);
  } finally {
    f.dom.window.close();
  }
});
test('background controls become inert and restore on exit', async () => {
  const f = fixture('theater');
  try {
    f.start();
    await settle();
    const tools = f.w.document.querySelector('.test-tools');
    assert.equal(tools.inert, true);
    assert.notEqual(f.w.document.querySelector('.pt-player').inert, true);
    f.mode('standard');
    assert.equal(tools.inert, false);
  } finally {
    f.dom.window.close();
  }
});
test('BFCache restore reapplies saved mode', async () => {
  const f = fixture('theater');
  try {
    f.start();
    await settle();
    f.w.dispatchEvent(new f.w.Event('pagehide'));
    assert.equal(f.w.document.documentElement.dataset.ptMode, undefined);
    f.w.dispatchEvent(new f.w.Event('pageshow'));
    assert.equal(f.w.document.documentElement.dataset.ptMode, 'theater');
  } finally {
    f.dom.window.close();
  }
});
test('locked primary post never selects media from another post card', () => {
  const f = fixture();
  try {
    const doc = f.w.document;
    doc.querySelector('video').remove();
    const other = doc.createElement('div');
    other.dataset.tag = 'post-card';
    other.innerHTML = '<video></video>';
    doc.querySelector('main').append(other);
    assert.equal(detect(doc), null);
  } finally {
    f.dom.window.close();
  }
});
test('pointer divider resize clamps and saves', async () => {
  const f = fixture('theater');
  try {
    f.start();
    await settle();
    const d = f.get().querySelector('[role=separator]');
    d.setPointerCapture = () => {};
    d.dispatchEvent(new f.w.MouseEvent('pointerdown', { button: 0 }));
    d.dispatchEvent(new f.w.MouseEvent('pointermove', { clientX: 1 }));
    d.dispatchEvent(new f.w.MouseEvent('pointerup'));
    await new Promise((r) => setTimeout(r, 250));
    assert.equal(f.values().patreonTheater.width, 600);
  } finally {
    f.dom.window.close();
  }
});
test('storage failure still leaves usable reversible controls', async () => {
  const f = fixture();
  try {
    f.w.chrome.storage.local.get = async () => {
      throw Error('unavailable');
    };
    f.w.chrome.storage.local.set = async () => {
      throw Error('unavailable');
    };
    f.start();
    await settle();
    f.mode('theater');
    await new Promise((r) => setTimeout(r, 250));
    assert.match(f.get().querySelector('.sub').textContent, /could not be saved/);
    f.mode('standard');
    assert.equal(f.w.document.documentElement.dataset.ptMode, undefined);
  } finally {
    f.dom.window.close();
  }
});
test('explicit exit restores mode, background navigation and draft', async () => {
  const f = fixture('theater');
  try {
    f.start();
    await settle();
    const doc = f.w.document,
      nav = doc.querySelector('nav'),
      field = doc.querySelector('textarea');
    field.value = 'Keep my draft';
    assert.ok(nav.classList.contains('pt-background'));
    const exit = f.get().querySelector('.exit');
    assert.equal(exit.textContent, 'Exit theater ×');
    exit.click();
    assert.equal(doc.documentElement.dataset.ptMode, undefined);
    assert.equal(nav.classList.contains('pt-background'), false);
    assert.equal(field.value, 'Keep my draft');
  } finally {
    f.dom.window.close();
  }
});
test('cinema has a clearly labelled exit and retains the complete title', async () => {
  const f = fixture('cinema');
  try {
    f.start();
    await settle();
    assert.equal(f.get().querySelector('.exit').textContent, 'Exit cinema ×');
    assert.equal(
      f.get().querySelector('.title').textContent,
      f.w.document.querySelector('h1').textContent,
    );
    f.get().querySelector('.exit').click();
    assert.equal(f.w.document.documentElement.dataset.ptMode, undefined);
  } finally {
    f.dom.window.close();
  }
});
test('left navigation stays interactive and reserves its measured width', async () => {
  const f = fixture('theater');
  try {
    const rail = f.w.document.querySelector('.site-rail');
    rail.getBoundingClientRect = () => ({
      left: 0,
      right: 72,
      top: 0,
      bottom: 768,
      width: 72,
      height: 768,
    });
    f.start();
    await settle();
    assert.ok(!rail.closest('.pt-background'));
    assert.notEqual(rail.inert, true);
    assert.equal(f.w.document.documentElement.style.getPropertyValue('--pt-left'), '72px');
    f.mode('cinema');
    assert.ok(!rail.closest('.pt-background'));
  } finally {
    f.dom.window.close();
  }
});
test('pagination class rewrites repair the same scroll nodes and preserve position', async () => {
  const f = fixture('theater');
  try {
    f.start();
    await settle();
    const doc = f.w.document,
      thread = doc.querySelector('.pt-thread');
    thread.scrollTop = 250;
    thread.dispatchEvent(new f.w.Event('scroll'));
    for (const el of doc.querySelectorAll('.pt-comment-layout,.pt-thread,.pt-composer'))
      el.className = [...el.classList].filter((c) => !c.startsWith('pt-')).join(' ');
    thread.scrollTop = 0;
    await settle();
    assert.equal(doc.querySelector('.pt-thread'), thread);
    assert.equal(thread.scrollTop, 250);
    assert.ok(doc.querySelector('.pt-composer'));
    f.mode('standard');
    assert.equal(doc.querySelector('.pt-thread'), null);
  } finally {
    f.dom.window.close();
  }
});

test('hashed Patreon player classes select the complete aspect-ratio frame', async () => {
  const f = fixture('theater');
  try {
    const doc = f.w.document,
      frame = doc.querySelector('[class*="__aspectRatioContainer"]'),
      player = frame.querySelector('[role="application"]');
    frame.className = 'fixture_aspectRatioContainer fixture_maxHeight';
    frame.style.setProperty('--VideoPlayer-aspectRatioPadding', '56.25%');
    player.className = 'fixture_root fixture_player';
    assert.equal(detect(doc).player, frame);
    f.start();
    await settle();
    assert.ok(frame.classList.contains('pt-player'));
    assert.ok(!player.classList.contains('pt-player'));
    assert.equal(player.parentElement, frame);
    f.mode('standard');
    assert.equal(frame.className, 'fixture_aspectRatioContainer fixture_maxHeight');
  } finally {
    f.dom.window.close();
  }
});
