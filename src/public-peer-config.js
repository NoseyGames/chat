// Every hosted copy meets on this broker, regardless of its website origin,
// SITE_URL, or private-room VITE_PEER_* settings. Keep the namespace shared.
export const PUBLIC_BROKER = Object.freeze({
  host: '0.peerjs.com', port: 443, path: '/', secure: true, key: 'peerjs',
});

export function publicPeerOptions() {
  return { ...PUBLIC_BROKER };
}
