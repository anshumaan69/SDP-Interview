import { app } from "./app";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { purgeDeletedAccounts } from "./jobs/purgeAccountsJob";

const server = app.listen(env.PORT, () => {
  logger.info(`Server running on port ${env.PORT} in ${env.NODE_ENV} mode`);
  logger.info(`Swagger API docs available at http://localhost:${env.PORT}/docs`);
  logger.info(`Health check at http://localhost:${env.PORT}/health`);
});

// Run GDPR 30-day account purge daily (and once 10s after boot)
const PURGE_INTERVAL_MS = 24 * 60 * 60 * 1000;
const initialPurgeTimer = setTimeout(() => {
  purgeDeletedAccounts().catch((err) => logger.error({ err }, "Initial purge failed"));
}, 10_000);
const purgeInterval = setInterval(() => {
  purgeDeletedAccounts().catch((err) => logger.error({ err }, "Scheduled purge failed"));
}, PURGE_INTERVAL_MS);

const gracefulShutdown = () => {
  logger.info("Received termination signal, shutting down gracefully...");
  clearTimeout(initialPurgeTimer);
  clearInterval(purgeInterval);
  server.close(() => {
    logger.info("HTTP server closed.");
    process.exit(0);
  });
};

process.on("SIGTERM", gracefulShutdown);
process.on("SIGINT", gracefulShutdown);
