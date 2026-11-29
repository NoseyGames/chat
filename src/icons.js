import icons from './generated/icons.js';

export function renderIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(element => {
    const body = icons[element.dataset.icon];
    if (body) element.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">${body}</svg>`;
  });
}
