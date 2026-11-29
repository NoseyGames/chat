import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
gsap.registerPlugin(CustomEase);
export const roomEase = CustomEase.create('room-slide', '.76,0,.24,1');
export { gsap };
