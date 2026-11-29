// Vite alias used only by isolated browser tests. Production never imports it.
export function publicPeerOptions() {
  const port = Number(import.meta.env.VITE_TEST_PUBLIC_PORT);
  if (!port) throw new Error('The isolated public broker port is required');
  return { host: '127.0.0.1', port, path: '/', secure: false };
}
