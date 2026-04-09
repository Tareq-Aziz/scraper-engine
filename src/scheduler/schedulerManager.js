import cron from "node-cron";
import fs from "fs";
import path from "path";
import { addJob } from "../queue/queueManager.js";
import logger from "../utils/logger.js";

const SCHEDULES_FILE = "./schedules.json";

class SchedulerManager {
  constructor() {
    this.tasks = new Map(); // scheduleId → cron task
    this.schedules = new Map(); // scheduleId → schedule config
  }

  // Server start হলে saved schedules load করো
  // Server start হলে saved schedules load করো
  async init() {
    logger.info("📅 Scheduler initializing...");
    const saved = this._loadFromFile();

    for (const schedule of saved) {
      // ✅ enabled: false হলে start করবে না
      if (schedule.enabled) {
        await this._startSchedule(schedule);
      } else {
        // শুধু memory তে রাখো, start করো না
        this.schedules.set(schedule.id, schedule);
        logger.info(`⏸️ Schedule loaded (paused): ${schedule.id}`);
      }
    }

    logger.info(`📅 Scheduler ready — ${saved.length} schedule(s) loaded`);
  }

  // নতুন schedule তৈরি করো
  async addSchedule(config) {
    const {
      id,
      name,
      cronExpression,
      jobType,
      payload,
      enabled = true,
    } = config;

    // Cron expression valid কিনা check করো
    if (!cron.validate(cronExpression)) {
      return {
        success: false,
        message: `Invalid cron expression: ${cronExpression}`,
      };
    }

    // ID already আছে কিনা check
    if (this.schedules.has(id)) {
      return { success: false, message: `Schedule already exists: ${id}` };
    }

    const schedule = {
      id,
      name,
      cronExpression,
      jobType,
      payload,
      enabled,
      createdAt: new Date().toISOString(),
    };

    this.schedules.set(id, schedule);

    // Enabled হলে শুরু করো
    if (enabled) {
      await this._startSchedule(schedule);
    }

    this._saveToFile();
    logger.info(`📅 Schedule added: ${id} (${cronExpression})`);

    return { success: true, message: `Schedule created: ${id}`, schedule };
  }

  // Schedule update করো
  async updateSchedule(id, updates) {
    if (!this.schedules.has(id)) {
      return { success: false, message: `Schedule not found: ${id}` };
    }

    // আগেরটা বন্ধ করো
    this._stopSchedule(id);

    const existing = this.schedules.get(id);
    const updated = { ...existing, ...updates, id }; // id change করা যাবে না

    // Cron expression validate করো
    if (updated.cronExpression && !cron.validate(updated.cronExpression)) {
      return {
        success: false,
        message: `Invalid cron expression: ${updated.cronExpression}`,
      };
    }

    this.schedules.set(id, updated);

    // Enabled হলে আবার শুরু করো
    if (updated.enabled) {
      await this._startSchedule(updated);
    }

    this._saveToFile();
    logger.info(`📅 Schedule updated: ${id}`);

    return {
      success: true,
      message: `Schedule updated: ${id}`,
      schedule: updated,
    };
  }

  // Schedule delete করো
  removeSchedule(id) {
    if (!this.schedules.has(id)) {
      return { success: false, message: `Schedule not found: ${id}` };
    }

    this._stopSchedule(id);
    this.schedules.delete(id);
    this._saveToFile();

    logger.info(`🗑️ Schedule removed: ${id}`);
    return { success: true, message: `Schedule removed: ${id}` };
  }

  // Schedule pause করো
  pauseSchedule(id) {
    if (!this.schedules.has(id)) {
      return { success: false, message: `Schedule not found: ${id}` };
    }

    this._stopSchedule(id);
    const schedule = this.schedules.get(id);
    schedule.enabled = false;
    this._saveToFile();

    logger.info(`⏸️ Schedule paused: ${id}`);
    return { success: true, message: `Schedule paused: ${id}` };
  }

  // Schedule resume করো
  async resumeSchedule(id) {
    if (!this.schedules.has(id)) {
      return { success: false, message: `Schedule not found: ${id}` };
    }

    const schedule = this.schedules.get(id);
    schedule.enabled = true;
    await this._startSchedule(schedule);
    this._saveToFile();

    logger.info(`▶️ Schedule resumed: ${id}`);
    return { success: true, message: `Schedule resumed: ${id}` };
  }

  // Schedule manually trigger করো (cron এর বাইরে)
  async triggerNow(id) {
    if (!this.schedules.has(id)) {
      return { success: false, message: `Schedule not found: ${id}` };
    }

    const schedule = this.schedules.get(id);
    const job = await addJob(schedule.jobType, schedule.payload);

    logger.info(`⚡ Schedule manually triggered: ${id} → jobId: ${job.id}`);
    return { success: true, message: `Triggered: ${id}`, jobId: job.id };
  }

  // সব schedules list করো
  listSchedules() {
    const list = [];
    for (const [id, schedule] of this.schedules) {
      list.push({
        ...schedule,
        running: this.tasks.has(id),
      });
    }
    return list;
  }

  // একটা schedule এর details
  getSchedule(id) {
    return this.schedules.get(id) || null;
  }

  // ── Private Methods ────────────────────────────────────────

  async _startSchedule(schedule) {
    const { id, cronExpression, jobType, payload, name } = schedule;

    const task = cron.schedule(cronExpression, async () => {
      logger.info(`⏰ Schedule triggered: ${name} (${id})`);
      try {
        const job = await addJob(jobType, payload);
        logger.info(`📥 Scheduled job added: ${job.id} for schedule: ${id}`);
      } catch (err) {
        logger.error(`❌ Schedule job failed: ${id} → ${err.message}`);
      }
    });

    this.tasks.set(id, task);
    logger.info(`▶️ Schedule started: ${id} → ${cronExpression}`);
  }

  _stopSchedule(id) {
    if (this.tasks.has(id)) {
      this.tasks.get(id).stop();
      this.tasks.delete(id);
      logger.info(`⏹️ Schedule stopped: ${id}`);
    }
  }

  // File এ save করো (server restart এও টিকে থাকবে)
  _saveToFile() {
    const data = Array.from(this.schedules.values());
    fs.writeFileSync(SCHEDULES_FILE, JSON.stringify(data, null, 2));
  }

  // File থেকে load করো
  _loadFromFile() {
    if (!fs.existsSync(SCHEDULES_FILE)) return [];
    try {
      const data = JSON.parse(fs.readFileSync(SCHEDULES_FILE, "utf-8"));
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }
}

export const schedulerManager = new SchedulerManager();
