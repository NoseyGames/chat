// Private-room settings. Public Chat uses its fixed public-peer-config.js.
// Leave these unset to use the same PeerJS Cloud service as the original app.
// A deployment may point at its own PeerServer without changing the room protocol.
export function peerOptions() {
  const host = import.meta.env.VITE_PEER_HOST;
  if (!host) return {};
  const port = Number(import.meta.env.VITE_PEER_PORT || 443);
  return {
    host,
    port,
    path: import.meta.env.VITE_PEER_PATH || '/',
    secure: import.meta.env.VITE_PEER_SECURE !== 'false',
  };
}
