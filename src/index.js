import "dotenv/config";
import express from "express";
import apiRoutes from "./routes/api.js";
import { browserManager } from "./browser/browserManager.js";
import { schedulerManager } from "./scheduler/schedulerManager.js";
import { proxyManager } from "./proxy/proxyManager.js";
import { testConnection } from "./db/supabase.js";
import logger from "./utils/logger.js";

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path}`);
  next();
});

// Routes
app.use("/api", apiRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

// Error handler
app.use((err, req, res, next) => {
  logger.error(`Server error: ${err.message}`);
  res.status(500).json({ success: false, message: err.message });
});

// Server start
app.listen(PORT, async () => {
  logger.info(`🚀 Scraper Engine running on port ${PORT}`);
  logger.info(
    `📡 API Secret: ${process.env.API_SECRET ? "✅ Set" : "❌ Not set!"}`,
  );

  // Database connection test করো
  await testConnection();

  // Browser pre-launch করো
  await browserManager.launch();

  proxyManager.load(); // proxies.json থেকে load করবে
  logger.info(
    `🌐 Proxy Manager ready: ${proxyManager.list().length} proxies loaded`,
  );

  // Scheduler init করো
  await schedulerManager.init();
});

// Graceful shutdown
process.on("SIGINT", async () => {
  logger.info("🔴 Shutting down...");
  await browserManager.close();
  process.exit(0);
});
