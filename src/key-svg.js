const xml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
const fontFace=(name,data)=>data&&/^data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+$/.test(data)?`@font-face{font-family:'${name}';src:url('${data}') format('woff2');}`:'';

export function buildRoomKeySVG({mode,code,inviteUrl,spaceFont='',monoFont='',licenses=''}) {
  const url=new URL(inviteUrl);
  if(!['http:','https:'].includes(url.protocol)) throw new Error('An HTTP invitation is required');
  const publicRoom=mode==='public';
  if(!publicRoom&&(mode!=='private'||!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/.test(code))) throw new Error('A valid room code is required');
  if(url.hash!==(publicRoom?'#public':`#room=${code}`)) throw new Error('The key and invitation must identify the same room');
  const letters=publicRoom?'CHAT':code, label=publicRoom?'PUBLIC CHAT':'PRIVATE INVITATION';
  const title=publicRoom?'One chat. Everyone welcome.':`A little room. Your key: ${code}.`;
  const scope=publicRoom?'One shared conversation, from every website.':'Works while the host keeps this room open.';
  const note=publicRoom?'Messages here are public. Other people can keep what you send.':'Anyone with these four characters can join. Share them with your people.';
  const faces=[...letters].map((letter,index)=> {
    const x=64+index*271;
    return `<rect x="${x}" y="202" width="259" height="240" rx="4" fill="#666"/><rect x="${x}" y="196" width="259" height="240" rx="4" fill="url(#key-face)" stroke="#f2f2f2"/><text x="${x+129.5}" y="316" text-anchor="middle" dominant-baseline="central" class="code">${letter}</text>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" style="max-width:100%;height:auto" viewBox="0 0 1200 675" aria-labelledby="key-title key-description">
<title id="key-title">${xml(title)}</title><desc id="key-description">${xml(scope)} Open the link, or import this room key into 4-char. ${xml(note)}</desc>
<metadata id="room-invitation">${xml(url.href)}</metadata><metadata id="font-licenses">${xml(licenses)}</metadata>
<defs><linearGradient id="key-face" x2="0" y2="1"><stop stop-color="#fafafa"/><stop offset="1" stop-color="#dedede"/></linearGradient><clipPath id="address-clip"><rect x="64" y="550" width="1072" height="24"/></clipPath></defs>
<style>${fontFace('Key Grotesk',spaceFont)}${fontFace('Key Mono',monoFont)}text{fill:#f2f2f2;font-family:'Key Grotesk',Arial,sans-serif}.code{fill:#0b0b0b;font:168px 'Key Mono',monospace}.utility{font:14px 'Key Mono',monospace;fill:#b6b6b6}.mobile-scope{display:none}a:focus-visible .frame,a:hover .frame{stroke:#f2f2f2;stroke-width:2}@media(max-width:600px){.utility{font-size:26px}.key-action{font-size:44px}.scope,.address,.key-note{display:none}.mobile-scope{display:block;font-size:38px}}</style>
<rect width="1200" height="675" fill="#0b0b0b"/>
<a href="${xml(url.href)}" target="_top" aria-label="${xml(publicRoom?'Open Public Chat':`Open room ${code}`)}">
<rect width="1200" height="675" fill="transparent" pointer-events="all"/>
<rect class="frame" x="32" y="32" width="1136" height="611" fill="none" stroke="#444"/>
<text x="64" y="103" font-size="36" letter-spacing="-2">4-char</text><text x="1136" y="97" text-anchor="end" class="utility">${label}</text>
<text x="64" y="157" class="utility">A ROOM YOU CAN PASS AROUND</text>
${faces}
<text class="key-action" x="64" y="514" font-size="32" letter-spacing="-1">${publicRoom?'Open Public Chat':'Open this room'} ↗</text>
<text class="scope" x="1136" y="510" text-anchor="end" font-size="18">${xml(scope)}</text>
<text x="64" y="568" class="utility address" clip-path="url(#address-clip)">${xml(url.href)}</text>
<text class="key-note" x="64" y="611" font-size="14" fill="#b6b6b6">${xml(note)}</text>
<text class="mobile-scope" x="64" y="590">${xml(scope)}</text>
</a></svg>`;
}
