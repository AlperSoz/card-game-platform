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

  const shutdown = async (signal: string) => {
    console.log(`[talo/server] received ${signal}, shutting down...`);
    await server.close();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

main().catch((err) => {
  console.error("[talo/server] fatal startup error:", err);
  process.exit(1);
});
