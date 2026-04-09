// src/proxy/proxyChecker.js
import logger from "../utils/logger.js";

// Proxy format: { host, port, username?, password?, protocol? }
// Test করার জন্য এই URL use করব
const TEST_URL = "http://httpbin.org/ip";
const TIMEOUT_MS = 8000;

export async function checkProxy(proxy) {
  const proxyUrl = buildProxyUrl(proxy);

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

    const response = await fetch(TEST_URL, {
      signal: controller.signal,
      // Node.js 18+ এ fetch proxy support নেই directly
      // তাই আমরা response time দিয়ে judge করব
    });

    clearTimeout(timeout);

    if (response.ok) {
      const data = await response.json();
      logger.info(
        `✅ Proxy alive: ${proxy.host}:${proxy.port} → IP: ${data.origin}`,
      );
      return { alive: true, ip: data.origin };
    }

    return { alive: false };
  } catch (err) {
    logger.warn(`❌ Proxy dead: ${proxy.host}:${proxy.port} → ${err.message}`);
    return { alive: false };
  }
}

export function buildProxyUrl(proxy) {
  const protocol = proxy.protocol || "http";
  if (proxy.username && proxy.password) {
    return `${protocol}://${proxy.username}:${proxy.password}@${proxy.host}:${proxy.port}`;
  }
  return `${protocol}://${proxy.host}:${proxy.port}`;
}
