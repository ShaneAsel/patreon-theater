// Markers observed on Patreon on 2026-11-03. Hashes are intentionally excluded.
const PLAYER =
  '[class*="VideoPlayer-module"][class*="__aspectRatioContainer"], [class*="_aspectRatioContainer"][style*="--VideoPlayer-aspectRatioPadding"]';
const COMMENTS =
  '[data-tag="content-card-comment-thread-container"], #content-card-comment-thread-container';
const FIELD = 'textarea[data-tag="comment-field"], textarea[id^="comment-section-input-"]';
export function visible(element) {
  const r = element.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && !element.closest('[hidden], [aria-hidden="true"]');
}
function common(a, b) {
  for (let p = a?.parentElement; p; p = p.parentElement) if (p.contains(b)) return p;
  return null;
}
function branch(node, parent) {
  while (node?.parentElement && node.parentElement !== parent) node = node.parentElement;
  return node;
}
export function detect(doc = document) {
  const main = doc.querySelector('main, [role="main"]') || doc.body;
  const primaryCard =
    main.querySelector('[data-tag="post-card"]') ||
    [...main.querySelectorAll('article')].find((el) => el.querySelector('h1'));
  const media = [...(primaryCard || main).querySelectorAll('video, iframe[src]')]
    .filter((el) => {
      if (el.tagName === 'IFRAME') {
        try {
          const u = new URL(el.src);
          if (
            !['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'].includes(
              u.hostname,
            ) ||
            !/\/embed\/|\/video\//.test(u.pathname)
          )
            return false;
        } catch {
          return false;
        }
      }
      return visible(el) && !el.closest('[data-tag="related-posts"]');
    })
    .sort(
      (a, b) =>
        b.getBoundingClientRect().width * b.getBoundingClientRect().height -
        a.getBoundingClientRect().width * a.getBoundingClientRect().height,
    );
  // Do not guess between multiple unrelated players on a feed or collection.
  const video = media[0];
  if (!video) return null;
  const card = video.closest('[data-tag="post-card"], article') || main;
  const player = video.closest(PLAYER) || video.closest('[role="application"]') || video;
  let comments = card.querySelector(COMMENTS);
  if (!comments) comments = [...main.querySelectorAll(COMMENTS)].find(visible) || null;
  // Semantic fallback is deliberately narrow: a comments-labelled section with no media.
  if (!comments)
    comments =
      [...card.querySelectorAll('section[aria-label], [role="region"][aria-label]')].find(
        (el) =>
          /comments/i.test(el.getAttribute('aria-label')) && !el.querySelector('video,iframe'),
      ) || null;
  if (comments?.contains(player) || player.contains(comments)) comments = null;
  const field =
    comments?.querySelector(FIELD) ||
    comments?.querySelector('textarea, [contenteditable="true"][role="textbox"]');
  const list = comments?.querySelector(
    '[class*="CommentThread-module"][class*="__impressionsWrapper"], [data-tag="comment-list"]',
  );
  const layout = field && list ? common(field, list) : null;
  const composer = layout && comments.contains(layout) ? branch(field, layout) : null;
  const thread = layout && comments.contains(layout) ? branch(list, layout) : null;
  return {
    video,
    player,
    comments,
    layout: composer !== thread ? layout : null,
    composer,
    thread,
    title:
      card.querySelector('h1')?.textContent?.trim() ||
      main.querySelector('h1')?.textContent?.trim() ||
      'Patreon Theater',
    creator:
      card.querySelector('a[aria-label="Link to creator\'s page"]')?.textContent?.trim() || '',
  };
}
export function ancestors(node) {
  const result = [];
  for (let p = node?.parentElement; p && p.tagName !== 'BODY'; p = p.parentElement)
    result.push(p);
  return result;
}

// Preserve only a left-edge navigation rail, not the horizontal creator header.
export function navigationRails(doc = document) {
  const { innerWidth: w, innerHeight: h } = doc.defaultView;
  const rail = (el) => {
    const r = el.getBoundingClientRect();
    return (
      r.left >= -1 &&
      r.left <= 32 &&
      r.width > 0 &&
      r.width <= Math.min(400, w * 0.45) &&
      r.height >= h * 0.5
    );
  };
  const result = new Set();
  for (let el of doc.querySelectorAll(
    'nav, aside, [role="navigation"], [aria-label="Member navigation"]',
  )) {
    if (!rail(el) || el.querySelector('video,iframe')) continue;
    while (
      el.parentElement &&
      el.parentElement !== doc.body &&
      rail(el.parentElement) &&
      !el.parentElement.querySelector('video,iframe')
    )
      el = el.parentElement;
    result.add(el);
  }
  return [...result];
}
