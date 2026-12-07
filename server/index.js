import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");
const { createApp } = await import("./app.js");
const service = await createApp();
const port = Number(process.env.PORT) || 4100;
const host = process.env.HOST || "127.0.0.1";
const server = service.app.listen(port, host, () =>
  console.log(`Credit workspace API: http://${host}:${port}`),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(async () => {
      await service.close();
      process.exit(0);
    }),
  );
