import fs from 'fs';
import path from 'path';
import { browserManager } from '../browser/browserManager.js';
import logger from '../utils/logger.js';

const SESSIONS_DIR = process.env.SESSIONS_DIR || './sessions';

// Sessions directory তৈরি করো যদি না থাকে
if (!fs.existsSync(SESSIONS_DIR)) {
  fs.mkdirSync(SESSIONS_DIR, { recursive: true });
}

class SessionManager {
  constructor() {
    this.activeSessions = new Map(); // memory তে active contexts রাখা
  }

  // Session file এর path
  _sessionPath(siteKey) {
    return path.join(SESSIONS_DIR, `${siteKey}.json`);
  }

  // Session আছে কিনা check
  hasSession(siteKey) {
    return fs.existsSync(this._sessionPath(siteKey));
  }

  // Session delete করা (re-login দরকার হলে)
  deleteSession(siteKey) {
    const sessionPath = this._sessionPath(siteKey);
    if (fs.existsSync(sessionPath)) {
      fs.unlinkSync(sessionPath);
      logger.info(`🗑️ Session deleted: ${siteKey}`);
    }
    this.activeSessions.delete(siteKey);
  }

  // সব sessions এর list
  listSessions() {
    const files = fs.readdirSync(SESSIONS_DIR);
    return files
      .filter((f) => f.endsWith(".json"))
      .map((f) => ({
        siteKey: f.replace(".json", ""),
        path: path.join(SESSIONS_DIR, f),
        createdAt: fs.statSync(path.join(SESSIONS_DIR, f)).mtime,
      }));
  }

  // Login করো এবং session save করো
  async login(siteKey, loginConfig) {
    const {
      url,
      usernameSelector,
      passwordSelector,
      submitSelector,
      username,
      password,
      successSelector,
    } = loginConfig;

    logger.info(`🔐 Logging in to: ${siteKey}`);

    const context = await browserManager.createContext(); // fresh context, no session
    const page = await context.newPage();

    try {
      // Login page এ যাও
      await page.goto(url, { waitUntil: "networkidle" });
      logger.info(`📄 Login page loaded: ${url}`);

      // Human-like delay
      await page.waitForTimeout(1000 + Math.random() * 1000);

      // Username fill করো
      await page.fill(usernameSelector, username);
      await page.waitForTimeout(500 + Math.random() * 500);

      // Password fill করো
      await page.fill(passwordSelector, password);
      await page.waitForTimeout(500 + Math.random() * 500);

      // Submit করো
      await page.click(submitSelector);

      // Login success হওয়ার জন্য wait করো
      if (successSelector) {
        await page.waitForSelector(successSelector, { timeout: 15000 });
      } else {
        await page.waitForLoadState("networkidle");
      }

      // Session save করো
      const sessionPath = this._sessionPath(siteKey);
      await context.storageState({ path: sessionPath });

      logger.info(`✅ Login successful, session saved: ${siteKey}`);

      await context.close();
      return { success: true, message: `Logged in to ${siteKey}` };
    } catch (error) {
      logger.error(`❌ Login failed for ${siteKey}: ${error.message}`);
      await context.close();
      return { success: false, message: error.message };
    }
  }

  // Logged-in context দিয়ে scraping করো
  async scrape(siteKey, scrapeConfig) {
    const { url, actions, useProxy = false } = scrapeConfig; // useProxy add

    if (!this.hasSession(siteKey)) {
      return {
        success: false,
        message: `No session found for ${siteKey}. Please login first.`,
      };
    }

    const sessionPath = this._sessionPath(siteKey);
    logger.info(`🕷️ Scraping with session: ${siteKey} → ${url}`);

    // useProxy pass করো
    const context = await browserManager.createContext(sessionPath, useProxy);
    const page = await context.newPage();
    
    try {
      await page.goto(url, { waitUntil: "networkidle" });
      await page.waitForTimeout(1000 + Math.random() * 1000);

      // Actions execute করো
      const results = await this._executeActions(page, actions);

      // Session আবার save করো (cookies refresh হতে পারে)
      await context.storageState({ path: sessionPath });

      await context.close();
      return { success: true, data: results };
    } catch (error) {
      logger.error(`❌ Scrape failed for ${siteKey}: ${error.message}`);
      await context.close();
      return { success: false, message: error.message };
    }
  }

  // Actions execute করা — flexible action system
  async _executeActions(page, actions = []) {
    const results = {};

    for (const action of actions) {
      try {
        switch (action.type) {
          // Text extract করো
          case "extract_text": {
            const elements = await page.$$eval(action.selector, (els) =>
              els.map((el) => el.textContent.trim()),
            );
            results[action.name] = elements;
            break;
          }

          // Attribute extract করো (href, src, etc.)
          case "extract_attr": {
            const elements = await page.$$eval(
              action.selector,
              (els, attr) => els.map((el) => el.getAttribute(attr)),
              action.attribute,
            );
            results[action.name] = elements;
            break;
          }

          // Click করো
          case "click": {
            await page.click(action.selector);
            await page.waitForTimeout(action.wait || 1000);
            break;
          }

          // Input fill করো
          case "fill": {
            await page.fill(action.selector, action.value);
            await page.waitForTimeout(500);
            break;
          }

          // Wait করো
          case "wait": {
            await page.waitForTimeout(action.ms || 2000);
            break;
          }

          // Wait for selector
          case "wait_for": {
            await page.waitForSelector(action.selector, {
              timeout: action.timeout || 10000,
            });
            break;
          }

          // Screenshot নাও
          case "screenshot": {
            const buffer = await page.screenshot({
              fullPage: action.fullPage || false,
            });
            results[action.name] = buffer.toString("base64");
            break;
          }

          // Full page HTML নাও
          case "get_html": {
            results[action.name] = await page.content();
            break;
          }

          // Navigate করো
          case "navigate": {
            await page.goto(action.url, { waitUntil: "networkidle" });
            await page.waitForTimeout(1000);
            break;
          }

          // Custom JS execute করো
          case "evaluate": {
            results[action.name] = await page.evaluate(action.script);
            break;
          }

          default:
            logger.warn(`⚠️ Unknown action type: ${action.type}`);
        }
      } catch (err) {
        logger.error(`❌ Action failed [${action.type}]: ${err.message}`);
        results[action.name || action.type] = { error: err.message };
      }
    }

    return results;
  }
}

export const sessionManager = new SessionManager();
