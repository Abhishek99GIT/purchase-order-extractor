import "./config/load-env.js"; // must stay first: loads .env before any other module evaluates
import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { requestLog } from "./common/request-log.js";
import type { Env } from "./config/env.js";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(requestLog);
  app.setGlobalPrefix("api");
  app.enableShutdownHooks(); // lets the worker finish its current PO on Ctrl+C / docker stop
  const config = app.get(ConfigService<Env, true>);
  const port = config.get("API_PORT", { infer: true });
  const host = config.get("API_HOST", { infer: true });
  await app.listen(port, host);
  Logger.log(`API listening on http://${host}:${port}/api`, "Bootstrap");
}

void bootstrap();
