import { chromium } from "playwright-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import logger from "../utils/logger.js";
import { proxyManager } from "../proxy/proxyManager.js";

// Stealth plugin inject করা হচ্ছে
chromium.use(StealthPlugin());

class BrowserManager {
  constructor() {
    this.browser = null;
  }

  // Browser launch করা — stealth mode এ
  async launch() {
    if (this.browser) return this.browser;

    logger.info("🚀 Browser launching (stealth mode)...");

    this.browser = await chromium.launch({
      headless: process.env.HEADLESS !== "false",
      slowMo: parseInt(process.env.SLOW_MO) || 0,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-accelerated-2d-canvas",
        "--disable-gpu",
        "--window-size=1920,1080",
      ],
    });

    logger.info("✅ Browser launched successfully");

    // Browser crash হলে auto-restart
    this.browser.on("disconnected", async () => {
      logger.warn("⚠️ Browser disconnected, resetting...");
      this.browser = null;
    });

    return this.browser;
  }

  // নতুন context তৈরি করা (প্রতিটা site এর জন্য আলাদা)
  // এই import টা top এ add করুন


// createContext() method টা এভাবে update করুন
async createContext(sessionPath = null, useProxy = false) {
  const browser = await this.launch();

  // Proxy select করো
  let proxyConfig = null;
  if (useProxy && proxyManager.hasProxies()) {
    const proxy = proxyManager.getNext();
    proxyConfig = proxyManager.getPlaywrightProxy(proxy);
    logger.info(`🌐 Using proxy: ${proxy.host}:${proxy.port}`);
  }

  const contextOptions = {
    viewport: { width: 1920, height: 1080 },
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    locale: 'en-US',
    timezoneId: 'America/New_York',
    ...(sessionPath ? { storageState: sessionPath } : {}),
    ...(proxyConfig ? { proxy: proxyConfig } : {}),
  };

  const context = await browser.newContext(contextOptions);
  context.setDefaultTimeout(30000);
  context.setDefaultNavigationTimeout(30000);

  return context;
}

  // Browser বন্ধ করা
  async close() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      logger.info("🔴 Browser closed");
    }
  }

  // Browser alive আছে কিনা check
  isAlive() {
    return this.browser !== null && this.browser.isConnected();
  }
}

// Singleton instance
export const browserManager = new BrowserManager();
