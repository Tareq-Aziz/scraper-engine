import { Queue, Worker, QueueEvents } from "bullmq";
import { sessionManager } from "../session/sessionManager.js";
import { aiProcessor } from "../ai/aiProcessor.js";
import { scrapedDataModel } from "../db/models/scrapedData.js";
import { jobHistoryModel } from "../db/models/jobHistory.js";
import logger from "../utils/logger.js";

// Redis connection config
const redisConnection = {
  host: process.env.REDIS_HOST || "127.0.0.1",
  port: parseInt(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
};

// ── Queue তৈরি করা ────────────────────────────────────────────
export const scraperQueue = new Queue("scraper-jobs", {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3, // fail হলে ৩ বার retry
    backoff: {
      type: "exponential", // প্রতি retry তে বেশি wait
      delay: 3000, // প্রথম retry 3 সেকেন্ড পর
    },
    removeOnComplete: { count: 100 }, // শেষ ১০০টা completed job রাখো
    removeOnFail: { count: 50 }, // শেষ ৫০টা failed job রাখো
  },
});

// ── Queue Events (monitoring) ─────────────────────────────────
const queueEvents = new QueueEvents("scraper-jobs", {
  connection: redisConnection,
});

queueEvents.on("completed", async ({ jobId, returnvalue }) => {
  logger.info(`✅ Job completed: ${jobId}`);
  // Database এ save করো
  await jobHistoryModel.markCompleted(jobId, returnvalue);
});

queueEvents.on("failed", async ({ jobId, failedReason }) => {
  logger.error(`❌ Job failed: ${jobId} → ${failedReason}`);
  // Database এ save করো
  await jobHistoryModel.markFailed(jobId, failedReason);
});

queueEvents.on("active", async ({ jobId }) => {
  logger.info(`⚙️ Job started: ${jobId}`);
  // Database এ track করো
  await jobHistoryModel.markStarted(jobId);
});

// ── Worker — job process করবে ─────────────────────────────────
export const scraperWorker = new Worker(
  "scraper-jobs",
  async (job) => {
    const { type, payload } = job.data;

    logger.info(`🔄 Processing job [${type}]: ${job.id}`);

    // Job type অনুযায়ী কাজ করো
    switch (type) {
      // Login job
      case "login": {
        const { siteKey, loginConfig } = payload;
        const result = await sessionManager.login(siteKey, loginConfig);
        if (!result.success) throw new Error(result.message);
        return result;
      }

      // Scrape job — aiConfig দিলে automatically AI process হবে
      case "scrape": {
        const { siteKey, scrapeConfig, aiConfig } = payload;
        const result = await sessionManager.scrape(siteKey, scrapeConfig);
        if (!result.success) throw new Error(result.message);

        // aiConfig দেওয়া থাকলে automatically AI process করো
        let aiResult = null;
        if (aiConfig && aiConfig.enabled) {
          aiResult = await aiProcessor.process(
            result.data,
            aiConfig.promptType || "clean_and_structure",
            aiConfig.customPrompt || null,
          );
        }

        // Database এ save করো
        await scrapedDataModel.create({
          jobId: job.id,
          siteKey,
          url: scrapeConfig.url,
          data: result.data,
          aiProcessed: aiResult?.data || null,
        });

        return aiResult ? { ...result, ai: aiResult } : result;
      }

      // AI Scrape job — scrape + AI একসাথে
      case "ai_scrape": {
        const { siteKey, scrapeConfig, aiConfig = {} } = payload;

        // Step 1: Scrape করো
        const scrapeResult = await sessionManager.scrape(siteKey, scrapeConfig);
        if (!scrapeResult.success) throw new Error(scrapeResult.message);

        // Step 2: AI দিয়ে process করো
        const aiResult = await aiProcessor.process(
          scrapeResult.data,
          aiConfig.promptType || "clean_and_structure",
          aiConfig.customPrompt || null,
        );

        // Step 3: Database এ save করো
        await scrapedDataModel.create({
          jobId: job.id,
          siteKey,
          url: scrapeConfig.url,
          data: scrapeResult.data,
          aiProcessed: aiResult.data,
        });

        return {
          success: true,
          raw: scrapeResult.data, // original scraped data
          ai: aiResult, // AI processed result
        };
      }

      // Multi-scrape — একসাথে একাধিক site থেকে scrape
      case "multi_scrape": {
        const { tasks } = payload; // tasks: [{ siteKey, scrapeConfig }, ...]
        const results = {};

        for (const task of tasks) {
          const result = await sessionManager.scrape(
            task.siteKey,
            task.scrapeConfig,
          );
          results[task.siteKey] = result;
        }

        return results;
      }

      default:
        throw new Error(`Unknown job type: ${type}`);
    }
  },
  {
    connection: redisConnection,
    concurrency: parseInt(process.env.WORKER_CONCURRENCY) || 3, // একসাথে ৩টা job
  },
);

// Worker error handling
scraperWorker.on("error", (err) => {
  logger.error(`Worker error: ${err.message}`);
});

// ── Queue helper functions ────────────────────────────────────

// Job add করো
export async function addJob(type, payload, options = {}) {
  const job = await scraperQueue.add(
    type,
    { type, payload },
    {
      priority: options.priority || 0,
      delay: options.delay || 0,
      jobId: options.jobId || undefined,
    },
  );

  logger.info(`📥 Job added [${type}]: ${job.id}`);

  // Database এ job history তৈরি করো
  await jobHistoryModel.create({
    jobId: job.id,
    jobType: type,
    siteKey: payload.siteKey || null,
    payload,
  });

  return job;
}

// Job status দেখো
export async function getJobStatus(jobId) {
  const job = await scraperQueue.getJob(jobId);
  if (!job) return null;

  const state = await job.getState();
  const result = job.returnvalue;
  const failReason = job.failedReason;

  return {
    id: job.id,
    type: job.data.type,
    state,
    result: result || null,
    error: failReason || null,
    progress: job.progress,
    createdAt: new Date(job.timestamp).toISOString(),
    processedAt: job.processedOn
      ? new Date(job.processedOn).toISOString()
      : null,
    finishedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
    attempts: job.attemptsMade,
  };
}

// Queue stats দেখো
export async function getQueueStats() {
  const [waiting, active, completed, failed, delayed] = await Promise.all([
    scraperQueue.getWaitingCount(),
    scraperQueue.getActiveCount(),
    scraperQueue.getCompletedCount(),
    scraperQueue.getFailedCount(),
    scraperQueue.getDelayedCount(),
  ]);

  return { waiting, active, completed, failed, delayed };
}

// Job cancel করো
export async function removeJob(jobId) {
  const job = await scraperQueue.getJob(jobId);
  if (!job) return false;
  await job.remove();
  return true;
}
