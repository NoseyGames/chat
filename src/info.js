import './fonts.css';
import './style.css';
import { renderIcons } from './icons.js';
import { initMotion } from './motion.js';
renderIcons();
let motion = initMotion();
window.addEventListener('pagehide', () => motion.destroy());
window.addEventListener('pageshow', event => { if (event.persisted) motion = initMotion(); });
