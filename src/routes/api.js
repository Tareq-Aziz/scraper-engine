import express from "express";
import { sessionManager } from "../session/sessionManager.js";
import { browserManager } from "../browser/browserManager.js";
import {
  addJob,
  getJobStatus,
  getQueueStats,
  removeJob,
} from "../queue/queueManager.js";
import { schedulerManager } from "../scheduler/schedulerManager.js";
import { aiProcessor } from "../ai/aiProcessor.js";
import { proxyManager } from "../proxy/proxyManager.js";
import { checkProxy } from "../proxy/proxyChecker.js";
import { scrapedDataModel } from "../db/models/scrapedData.js";
import { jobHistoryModel } from "../db/models/jobHistory.js";
import logger from "../utils/logger.js";

const router = express.Router();

// ── Auth Middleware ──────────────────────────────────────────
router.use((req, res, next) => {
  const secret = req.headers["x-api-secret"];
  if (secret !== process.env.API_SECRET) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  next();
});

// ── Health Check ─────────────────────────────────────────────
router.get("/health", async (req, res) => {
  const queueStats = await getQueueStats();
  res.json({
    success: true,
    browser: browserManager.isAlive() ? "running" : "stopped",
    sessions: sessionManager.listSessions().map((s) => s.siteKey),
    queue: queueStats,
    timestamp: new Date().toISOString(),
  });
});

// ── Login ────────────────────────────────────────────────────
// POST /api/login
// Body: { siteKey, loginConfig: { url, usernameSelector, passwordSelector, submitSelector, username, password, successSelector } }
router.post("/login", async (req, res) => {
  const { siteKey, loginConfig } = req.body;

  if (!siteKey || !loginConfig) {
    return res
      .status(400)
      .json({ success: false, message: "siteKey and loginConfig required" });
  }

  const result = await sessionManager.login(siteKey, loginConfig);
  res.json(result);
});

// ── Scrape ───────────────────────────────────────────────────
// POST /api/scrape
// Body: { siteKey, scrapeConfig: { url, actions: [...] } }
router.post("/scrape", async (req, res) => {
  const { siteKey, scrapeConfig } = req.body;

  if (!siteKey || !scrapeConfig) {
    return res
      .status(400)
      .json({ success: false, message: "siteKey and scrapeConfig required" });
  }

  const result = await sessionManager.scrape(siteKey, scrapeConfig);
  res.json(result);
});

// ── Queue: Job Add করো ───────────────────────────────────────
// POST /api/jobs
// Body: { type: 'scrape'|'login'|'multi_scrape', payload: {...}, priority?, delay? }
router.post("/jobs", async (req, res) => {
  const { type, payload, priority, delay, jobId } = req.body;

  if (!type || !payload) {
    return res
      .status(400)
      .json({ success: false, message: "type and payload required" });
  }

  const job = await addJob(type, payload, { priority, delay, jobId });

  res.json({
    success: true,
    jobId: job.id,
    message: `Job added to queue: ${job.id}`,
  });
});

// ── Queue: Job Status দেখো ───────────────────────────────────
// GET /api/jobs/:jobId
router.get("/jobs/:jobId", async (req, res) => {
  const status = await getJobStatus(req.params.jobId);

  if (!status) {
    return res.status(404).json({ success: false, message: "Job not found" });
  }

  res.json({ success: true, job: status });
});

// ── Queue: Job Cancel করো ────────────────────────────────────
// DELETE /api/jobs/:jobId
router.delete("/jobs/:jobId", async (req, res) => {
  const removed = await removeJob(req.params.jobId);

  if (!removed) {
    return res.status(404).json({ success: false, message: "Job not found" });
  }

  res.json({ success: true, message: `Job removed: ${req.params.jobId}` });
});

// ── Queue Stats ───────────────────────────────────────────────
// GET /api/queue/stats
router.get("/queue/stats", async (req, res) => {
  const stats = await getQueueStats();
  res.json({ success: true, stats });
});

// ── Sessions ─────────────────────────────────────────────────
// GET /api/sessions — সব sessions দেখো
router.get("/sessions", (req, res) => {
  res.json({ success: true, sessions: sessionManager.listSessions() });
});

// DELETE /api/sessions/:siteKey — session delete করো
router.delete("/sessions/:siteKey", (req, res) => {
  sessionManager.deleteSession(req.params.siteKey);
  res.json({
    success: true,
    message: `Session deleted: ${req.params.siteKey}`,
  });
});

// ── Browser Control ──────────────────────────────────────────
// POST /api/browser/start — browser manually start করো
router.post("/browser/start", async (req, res) => {
  await browserManager.launch();
  res.json({ success: true, message: "Browser started" });
});

// POST /api/browser/stop — browser বন্ধ করো
router.post("/browser/stop", async (req, res) => {
  await browserManager.close();
  res.json({ success: true, message: "Browser stopped" });
});

// ── Scheduler ─────────────────────────────────────────────────

// GET /api/schedules — সব schedules দেখো
router.get("/schedules", (req, res) => {
  res.json({ success: true, schedules: schedulerManager.listSchedules() });
});

// POST /api/schedules — নতুন schedule তৈরি করো
router.post("/schedules", async (req, res) => {
  const { id, name, cronExpression, jobType, payload, enabled } = req.body;

  if (!id || !name || !cronExpression || !jobType || !payload) {
    return res
      .status(400)
      .json({
        success: false,
        message: "id, name, cronExpression, jobType, payload required",
      });
  }

  const result = await schedulerManager.addSchedule({
    id,
    name,
    cronExpression,
    jobType,
    payload,
    enabled,
  });
  res.json(result);
});

// GET /api/schedules/:id — একটা schedule এর details
router.get("/schedules/:id", (req, res) => {
  const schedule = schedulerManager.getSchedule(req.params.id);
  if (!schedule)
    return res
      .status(404)
      .json({ success: false, message: "Schedule not found" });
  res.json({ success: true, schedule });
});

// PATCH /api/schedules/:id — schedule update করো
router.patch("/schedules/:id", async (req, res) => {
  const result = await schedulerManager.updateSchedule(req.params.id, req.body);
  res.json(result);
});

// DELETE /api/schedules/:id — schedule delete করো
router.delete("/schedules/:id", (req, res) => {
  const result = schedulerManager.removeSchedule(req.params.id);
  res.json(result);
});

// POST /api/schedules/:id/pause — schedule pause করো
router.post("/schedules/:id/pause", (req, res) => {
  const result = schedulerManager.pauseSchedule(req.params.id);
  res.json(result);
});

// POST /api/schedules/:id/resume — schedule resume করো
router.post("/schedules/:id/resume", async (req, res) => {
  const result = await schedulerManager.resumeSchedule(req.params.id);
  res.json(result);
});

// POST /api/schedules/:id/trigger — manually trigger করো
router.post("/schedules/:id/trigger", async (req, res) => {
  const result = await schedulerManager.triggerNow(req.params.id);
  res.json(result);
});

// ── AI Process ───────────────────────────────────────────────
// POST /api/ai/process
// Body: { data: {...}, promptType: 'clean_and_structure'|'extract_products'|'extract_prices'|'summarize_content'|'custom', customPrompt?: '...' }
router.post("/ai/process", async (req, res) => {
  const { data, promptType, customPrompt } = req.body;

  if (!data) {
    return res
      .status(400)
      .json({ success: false, message: "data is required" });
  }

  const result = await aiProcessor.process(
    data,
    promptType || "clean_and_structure",
    customPrompt || null,
  );

  res.json(result);
});

// ── Proxy Management ──────────────────────────────────────────

// GET /api/proxies — সব proxy দেখো
router.get("/proxies", (req, res) => {
  res.json({ success: true, proxies: proxyManager.list() });
});

// POST /api/proxies — নতুন proxy add করো
// Body: { host, port, username?, password?, protocol? }
router.post("/proxies", (req, res) => {
  const { host, port, username, password, protocol } = req.body;
  if (!host || !port) {
    return res
      .status(400)
      .json({ success: false, message: "host and port required" });
  }
  proxyManager.addProxy({ host, port, username, password, protocol });
  res.json({ success: true, message: `Proxy added: ${host}:${port}` });
});

// DELETE /api/proxies — proxy remove করো
// Body: { host, port }
router.delete("/proxies", (req, res) => {
  const { host, port } = req.body;
  proxyManager.removeProxy(host, port);
  res.json({ success: true, message: `Proxy removed: ${host}:${port}` });
});

// POST /api/proxies/check — একটা proxy test করো
// Body: { host, port, username?, password?, protocol? }
router.post("/proxies/check", async (req, res) => {
  const { host, port, username, password, protocol } = req.body;
  if (!host || !port) {
    return res
      .status(400)
      .json({ success: false, message: "host and port required" });
  }
  const result = await checkProxy({ host, port, username, password, protocol });
  res.json({ success: true, ...result });
});

// ── Database Query Endpoints ─────────────────────────────────

// GET /api/data — Scraped data query করো
// Query params: siteKey, limit, offset
router.get("/data", async (req, res) => {
  const { siteKey, limit = 50, offset = 0 } = req.query;

  if (!siteKey) {
    return res
      .status(400)
      .json({ success: false, message: "siteKey required" });
  }

  const result = await scrapedDataModel.getBySiteKey(siteKey, {
    limit: parseInt(limit),
    offset: parseInt(offset),
  });

  res.json(result);
});

// GET /api/data/:jobId — Job ID দিয়ে data খুঁজো
router.get("/data/:jobId", async (req, res) => {
  const result = await scrapedDataModel.getByJobId(req.params.jobId);

  if (!result.success) {
    return res.status(404).json(result);
  }

  res.json(result);
});

// GET /api/data/stats/:siteKey — Site এর stats দেখো
router.get("/data/stats/:siteKey", async (req, res) => {
  const result = await scrapedDataModel.getStats(req.params.siteKey);
  res.json(result);
});

// GET /api/history — Job history list করো
// Query params: status, jobType, siteKey, limit, offset
router.get("/history", async (req, res) => {
  const { status, jobType, siteKey, limit = 50, offset = 0 } = req.query;

  const result = await jobHistoryModel.list({
    status,
    jobType,
    siteKey,
    limit: parseInt(limit),
    offset: parseInt(offset),
  });

  res.json(result);
});

// GET /api/history/stats — Job execution stats
router.get("/history/stats", async (req, res) => {
  const { startDate, endDate } = req.query;
  const result = await jobHistoryModel.getStats({ startDate, endDate });
  res.json(result);
});

// GET /api/history/duration/:jobType? — Average job duration
router.get("/history/duration", async (req, res) => {
  const { jobType } = req.query;

  const result = await jobHistoryModel.getAverageDuration(jobType || null);

  res.json(result);
});

export default router;
