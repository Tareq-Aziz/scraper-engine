// src/db/models/jobHistory.js

import { supabase } from "../supabase.js";
import logger from "../../utils/logger.js";

class JobHistoryModel {
  // নতুন job track করো
  async create({ jobId, jobType, siteKey = null, payload, metadata = {} }) {
    try {
      const { data, error } = await supabase
        .from("jobs_history")
        .insert({
          job_id: jobId,
          job_type: jobType,
          site_key: siteKey,
          payload,
          status: "pending",
          metadata,
        })
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error(`❌ Failed to create job history: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // Job start হলে update করো
  async markStarted(jobId) {
    try {
      const { data, error } = await supabase
        .from("jobs_history")
        .update({
          status: "active",
          started_at: new Date().toISOString(),
        })
        .eq("job_id", jobId)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error(`❌ Failed to mark job started: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // Job complete হলে update করো
  async markCompleted(jobId, result) {
    try {
      const job = await this.getByJobId(jobId);
      const duration = job.data?.started_at
        ? Date.now() - new Date(job.data.started_at).getTime()
        : null;

      const { data, error } = await supabase
        .from("jobs_history")
        .update({
          status: "completed",
          result,
          completed_at: new Date().toISOString(),
          duration_ms: duration,
        })
        .eq("job_id", jobId)
        .select()
        .single();

      if (error) throw error;
      logger.info(`✅ Job completed: ${jobId} (${duration}ms)`);
      return { success: true, data };
    } catch (error) {
      logger.error(`❌ Failed to mark job completed: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // Job fail হলে update করো
  async markFailed(jobId, errorMessage, attempts = 0) {
    try {
      const { data, error } = await supabase
        .from("jobs_history")
        .update({
          status: "failed",
          error: errorMessage,
          attempts,
          completed_at: new Date().toISOString(),
        })
        .eq("job_id", jobId)
        .select()
        .single();

      if (error) throw error;
      logger.error(`❌ Job failed: ${jobId} → ${errorMessage}`);
      return { success: true, data };
    } catch (error) {
      logger.error(`❌ Failed to mark job failed: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // Job খুঁজো
  async getByJobId(jobId) {
    try {
      const { data, error } = await supabase
        .from("jobs_history")
        .select("*")
        .eq("job_id", jobId)
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  // সব jobs list করো (pagination + filter)
  async list({
    status = null,
    jobType = null,
    siteKey = null,
    limit = 50,
    offset = 0,
  } = {}) {
    try {
      let query = supabase
        .from("jobs_history")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false });

      if (status) query = query.eq("status", status);
      if (jobType) query = query.eq("job_type", jobType);
      if (siteKey) query = query.eq("site_key", siteKey);

      const { data, error, count } = await query.range(
        offset,
        offset + limit - 1,
      );

      if (error) throw error;

      return {
        success: true,
        data,
        total: count,
        hasMore: count > offset + limit,
      };
    } catch (error) {
      logger.error(`❌ Failed to list jobs: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // Stats করো
  async getStats({ startDate = null, endDate = null } = {}) {
    try {
      let query = supabase.from("jobs_history").select("status, job_type");

      if (startDate) query = query.gte("created_at", startDate);
      if (endDate) query = query.lte("created_at", endDate);

      const { data, error } = await query;

      if (error) throw error;

      const stats = {
        total: data.length,
        pending: data.filter((d) => d.status === "pending").length,
        active: data.filter((d) => d.status === "active").length,
        completed: data.filter((d) => d.status === "completed").length,
        failed: data.filter((d) => d.status === "failed").length,
        byType: {},
      };

      // Job type wise count
      data.forEach((job) => {
        stats.byType[job.job_type] = (stats.byType[job.job_type] || 0) + 1;
      });

      return { success: true, stats };
    } catch (error) {
      logger.error(`❌ Failed to get job stats: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // Average duration করো
  async getAverageDuration(jobType = null) {
    try {
      let query = supabase
        .from("jobs_history")
        .select("duration_ms")
        .eq("status", "completed")
        .not("duration_ms", "is", null);

      if (jobType) query = query.eq("job_type", jobType);

      const { data, error } = await query;

      if (error) throw error;

      if (data.length === 0) return { success: true, average: 0 };

      const total = data.reduce((sum, job) => sum + job.duration_ms, 0);
      const average = Math.round(total / data.length);

      return { success: true, average, count: data.length };
    } catch (error) {
      logger.error(`❌ Failed to calculate average duration: ${error.message}`);
      return { success: false, error: error.message };
    }
  }
}

export const jobHistoryModel = new JobHistoryModel();
