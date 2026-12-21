// Deliberately synthetic data. The same extension bundle runs here with a local API stub.
let listeners = [];
let stored = JSON.parse(localStorage.getItem('pt-fixture') || '{}');
window.chrome = {
  storage: {
    local: {
      get: async () => stored,
      set: async (data) => {
        const old = stored.patreonTheater;
        stored = { ...stored, ...data };
        localStorage.setItem('pt-fixture', JSON.stringify(stored));
        listeners.forEach((fn) =>
          fn({ patreonTheater: { oldValue: old, newValue: data.patreonTheater } }, 'local'),
        );
      },
    },
    onChanged: { addListener: (fn) => listeners.push(fn) },
  },
};
const messages = [
  'That opening story was worth the wait.',
  'The detail about the lighting setup is so helpful.',
  'More of these longer conversations, please.',
  'Does anyone know which lens they used?',
  'The last ten minutes are my favorite part.',
  'Really appreciate getting to see the process.',
];
function fill() {
  const list = document.querySelector('[data-tag="comment-list"]');
  if (!list) return;
  for (let i = 0; i < 18; i++) {
    const c = document.createElement('div');
    c.className = 'comment';
    c.innerHTML = `<b><span class="avatar">${String.fromCharCode(65 + i)}</span>Member ${i + 1}</b> <small>· ${i + 1}h</small><p>${messages[i % messages.length]}</p><button aria-label="Reply to comment">Reply</button><div class="reply" hidden><textarea aria-label="Reply"></textarea><button>Send reply</button></div>`;
    c.querySelector('button').onclick = () => {
      c.querySelector('.reply').hidden = !c.querySelector('.reply').hidden;
    };
    list.append(c);
  }
  const more = document.createElement('button');
  more.textContent = 'Load more comments';
  more.onclick = () => {
    more.remove();
    fill();
    for (const el of document.querySelectorAll('.pt-comment-layout,.pt-thread,.pt-composer')) {
      el.className = [...el.classList].filter((name) => !name.startsWith('pt-')).join(' ');
    }
  };
  list.append(more);
}
fill();
document.querySelector('#submit').onclick = () => {
  document.querySelector('#posted').textContent = 'Fixture only — nothing sent';
};
document.querySelector('#spa').onclick = () => {
  history.pushState({}, '', '/posts/next-fixture-2');
  document.querySelector('h1').textContent = 'The next conversation — Episode 09';
};
document.querySelector('#feed').onclick = () => {
  history.pushState({}, '', '/feed');
  document.querySelector('h1').textContent = 'Fixture feed';
};
document.querySelector('#remove').onclick = () =>
  document.querySelector('#content-card-comment-thread-container')?.remove();
document.querySelector('#replace').onclick = () => {
  const old = document.querySelector('#content-card-comment-thread-container');
  const clone = old.cloneNode(true);
  old.replaceWith(clone);
};

document.querySelector('#nav-home').onclick = (e) => {
  e.preventDefault();
  history.pushState({}, '', '/feed');
  document.querySelector('h1').textContent = 'Fixture feed';
};
