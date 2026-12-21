import { createServer } from "./server.js";

async function main(): Promise<void> {
  if (!process.env.TALO_TOKEN_SECRET) {
    console.info(
      "[talo/server] TALO_TOKEN_SECRET is not set; using persisted secret from SQLite server_meta."
    );
  }

  const server = await createServer();
  const { url } = await server.listen();
  console.log(`[talo/server] listening at ${url}`);

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[talo/server] received ${signal}, shutting down...`);
    const forceTimer = setTimeout(() => {
      console.error("[talo/server] forced shutdown after timeout");
      process.exit(1);
    }, 10_000);
    forceTimer.unref?.();

    try {
      await server.close();
      clearTimeout(forceTimer);
      process.exit(0);
    } catch (err) {
      console.error("[talo/server] error during shutdown:", err);
      process.exit(1);
    }
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
  process.on("unhandledRejection", (reason) => {
    console.error("[talo/server] unhandled rejection:", reason);
  });
  process.on("uncaughtException", (err) => {
    console.error("[talo/server] uncaught exception:", err);
    void shutdown("uncaughtException");
  });
}

main().catch((err) => {
  console.error("[talo/server] fatal startup error:", err);
  process.exit(1);
});
