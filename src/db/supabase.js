// src/db/supabase.js

import { createClient } from "@supabase/supabase-js";
import logger from "../utils/logger.js";

// Supabase configuration
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY; // service_role for backend

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  logger.error("❌ SUPABASE_URL or SUPABASE_SERVICE_KEY not set in .env");
  throw new Error("Missing Supabase credentials");
}

// Create Supabase client (service_role = full access, no RLS)
export const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// Test connection
export async function testConnection() {
  try {
    const { data, error } = await supabase.from("scraped_data").select("count");

    if (error) {
      logger.error(`❌ Supabase connection failed: ${error.message}`);
      return false;
    }

    logger.info("✅ Supabase connected successfully");
    return true;
  } catch (err) {
    logger.error(`❌ Supabase connection error: ${err.message}`);
    return false;
  }
}
