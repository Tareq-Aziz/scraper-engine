// src/proxy/proxyManager.js
import fs from "fs";
import { buildProxyUrl } from "./proxyChecker.js";
import logger from "../utils/logger.js";

const PROXY_FILE = "./proxies.json";

class ProxyManager {
  constructor() {
    this.proxies = []; // সব proxy list
    this.currentIndex = 0; // Round-robin counter
    this.failCounts = new Map(); // proxy → fail count
    this.MAX_FAILS = 3; // ৩ বার fail হলে বাদ
  }

  // Proxy list load করো (file বা manual)
  load(proxies = null) {
    if (proxies) {
      this.proxies = proxies;
    } else if (fs.existsSync(PROXY_FILE)) {
      const data = JSON.parse(fs.readFileSync(PROXY_FILE, "utf-8"));
      this.proxies = data;
    } else {
      // Default — কিছু free public proxy (test এর জন্য)
      this.proxies = [];
    }

    logger.info(`🌐 Proxy Manager loaded: ${this.proxies.length} proxies`);
    return this;
  }

  // Proxy manually add করো
  addProxy(proxy) {
    // { host, port, username?, password?, protocol? }
    this.proxies.push(proxy);
    this._saveToFile();
    logger.info(`➕ Proxy added: ${proxy.host}:${proxy.port}`);
  }

  // Proxy remove করো
  removeProxy(host, port) {
    this.proxies = this.proxies.filter(
      (p) => !(p.host === host && p.port == port),
    );
    this._saveToFile();
    logger.info(`➖ Proxy removed: ${host}:${port}`);
  }

  // পরবর্তী healthy proxy নাও (Round-robin)
  getNext() {
    if (this.proxies.length === 0) return null;

    // Round-robin — একটার পর একটা
    const proxy = this.proxies[this.currentIndex % this.proxies.length];
    this.currentIndex++;
    return proxy;
  }

  // Random proxy নাও
  getRandom() {
    if (this.proxies.length === 0) return null;
    const idx = Math.floor(Math.random() * this.proxies.length);
    return this.proxies[idx];
  }

  // Proxy fail হলে report করো
  reportFail(proxy) {
    const key = `${proxy.host}:${proxy.port}`;
    const fails = (this.failCounts.get(key) || 0) + 1;
    this.failCounts.set(key, fails);

    logger.warn(`⚠️ Proxy fail reported: ${key} (${fails}/${this.MAX_FAILS})`);

    // MAX_FAILS পার হলে automatically remove করো
    if (fails >= this.MAX_FAILS) {
      logger.error(`🚫 Proxy banned, removing: ${key}`);
      this.removeProxy(proxy.host, proxy.port);
      this.failCounts.delete(key);
    }
  }

  // Proxy success হলে fail count reset করো
  reportSuccess(proxy) {
    const key = `${proxy.host}:${proxy.port}`;
    this.failCounts.delete(key);
  }

  // Playwright এর জন্য proxy config তৈরি করো
  getPlaywrightProxy(proxy) {
    if (!proxy) return null;

    const config = {
      server: `${proxy.protocol || "http"}://${proxy.host}:${proxy.port}`,
    };

    if (proxy.username && proxy.password) {
      config.username = proxy.username;
      config.password = proxy.password;
    }

    return config;
  }

  // সব proxy list দেখো
  list() {
    return this.proxies.map((p) => ({
      ...p,
      failCount: this.failCounts.get(`${p.host}:${p.port}`) || 0,
      url: buildProxyUrl(p),
    }));
  }

  // Proxy আছে কিনা check
  hasProxies() {
    return this.proxies.length > 0;
  }

  // File এ save করো
  _saveToFile() {
    fs.writeFileSync(PROXY_FILE, JSON.stringify(this.proxies, null, 2));
  }
}

export const proxyManager = new ProxyManager();
