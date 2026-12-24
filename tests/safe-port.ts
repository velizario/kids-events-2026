import { type AddressInfo, createServer } from "node:net";

/**
 * Ports that `fetch` and Chrome refuse, among those that Windows and Linux may
 * give to a program that asks for any free port.
 */
export const BLOCKED_PORTS = new Set([
  1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666,
  6667, 6668, 6669, 6679, 6697, 10080,
]);

async function freePort() {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/**
 * Vite takes the next port if another test was quicker, so the next few have to
 * be allowed too.
 */
const isSafe = (port: number) =>
  [0, 1, 2, 3, 4].every((step) => !BLOCKED_PORTS.has(port + step));

/** A free port for a server that a test opens with `fetch` or a browser. */
export async function safePort(offer: () => Promise<number> = freePort) {
  let port = await offer();
  while (!isSafe(port)) port = await offer();
  return port;
}
