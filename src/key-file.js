import spaceFont from '@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2?inline';
import monoFont from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2?inline';
import spaceLicense from '../LICENSES/SpaceGrotesk-OFL.txt?raw';
import monoLicense from '../LICENSES/IBMPlexMono-OFL.txt?raw';
import { buildRoomKeySVG } from './key-svg.js';

export function roomKeySVG(invitation) {
  return buildRoomKeySVG({...invitation,spaceFont,monoFont,licenses:`${spaceLicense}\n\n${monoLicense}`});
}
