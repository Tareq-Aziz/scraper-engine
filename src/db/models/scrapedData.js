// src/db/models/scrapedData.js

import { supabase } from "../supabase.js";
import logger from "../../utils/logger.js";

class ScrapedDataModel {
  // নতুন scraped data save করো
  async create({
    jobId,
    siteKey,
    url,
    data,
    aiProcessed = null,
    metadata = {},
  }) {
    try {
      const { data: result, error } = await supabase
        .from("scraped_data")
        .insert({
          job_id: jobId,
          site_key: siteKey,
          url,
          data,
          ai_processed: aiProcessed,
          status: aiProcessed ? "processed" : "raw",
          metadata,
        })
        .select()
        .single();

      if (error) throw error;

      logger.info(`💾 Scraped data saved: ${result.id}`);
      return { success: true, data: result };
    } catch (error) {
      logger.error(`❌ Failed to save scraped data: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // Job ID দিয়ে data খুঁজো
  async getByJobId(jobId) {
    try {
      const { data, error } = await supabase
        .from("scraped_data")
        .select("*")
        .eq("job_id", jobId)
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error(`❌ Failed to get scraped data: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // Site key দিয়ে সব data খুঁজো (pagination সহ)
  async getBySiteKey(siteKey, { limit = 50, offset = 0 } = {}) {
    try {
      const { data, error, count } = await supabase
        .from("scraped_data")
        .select("*", { count: "exact" })
        .eq("site_key", siteKey)
        .order("created_at", { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;

      return {
        success: true,
        data,
        total: count,
        hasMore: count > offset + limit,
      };
    } catch (error) {
      logger.error(`❌ Failed to get scraped data by site: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // Date range দিয়ে filter করো
  async getByDateRange(siteKey, startDate, endDate) {
    try {
      const { data, error } = await supabase
        .from("scraped_data")
        .select("*")
        .eq("site_key", siteKey)
        .gte("created_at", startDate)
        .lte("created_at", endDate)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error(`❌ Failed to get data by date range: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // AI processed data update করো
  async updateAIProcessed(id, aiProcessed) {
    try {
      const { data, error } = await supabase
        .from("scraped_data")
        .update({
          ai_processed: aiProcessed,
          status: "processed",
        })
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error(`❌ Failed to update AI data: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // Delete করো
  async delete(id) {
    try {
      const { error } = await supabase
        .from("scraped_data")
        .delete()
        .eq("id", id);

      if (error) throw error;
      logger.info(`🗑️ Scraped data deleted: ${id}`);
      return { success: true };
    } catch (error) {
      logger.error(`❌ Failed to delete scraped data: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // Stats — site wise summary
  async getStats(siteKey) {
    try {
      const { data, error } = await supabase
        .from("scraped_data")
        .select("status")
        .eq("site_key", siteKey);

      if (error) throw error;

      const stats = {
        total: data.length,
        raw: data.filter((d) => d.status === "raw").length,
        processed: data.filter((d) => d.status === "processed").length,
        failed: data.filter((d) => d.status === "failed").length,
      };

      return { success: true, stats };
    } catch (error) {
      logger.error(`❌ Failed to get stats: ${error.message}`);
      return { success: false, error: error.message };
    }
  }
}

export const scrapedDataModel = new ScrapedDataModel();
