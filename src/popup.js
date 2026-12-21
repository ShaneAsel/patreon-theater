import { normalize } from './settings.js';
const KEY = 'patreonTheater',
  status = document.querySelector('#status');
let value = normalize(),
  timer;
function render() {
  document.querySelector(`input[value="${value.mode}"]`).checked = true;
  document.querySelector('#width').value = value.width;
  document.querySelector('output').textContent = `${value.width} px`;
}
async function save() {
  try {
    await chrome.storage.local.set({ [KEY]: value });
    status.textContent = 'Saved. Applies to open and future Patreon video posts.';
  } catch {
    status.textContent = 'Could not save. Try reopening the extension.';
  }
}
async function start() {
  try {
    value = normalize((await chrome.storage.local.get(KEY))[KEY]);
  } catch {
    status.textContent = 'Could not read preferences.';
  }
  render();
  document.querySelectorAll('[name=mode]').forEach((input) =>
    input.addEventListener('change', () => {
      value.mode = input.value;
      save();
    }),
  );
  document.querySelector('#width').addEventListener('input', (e) => {
    value.width = Number(e.target.value);
    render();
    clearTimeout(timer);
    timer = setTimeout(save, 100);
  });
}
start();
