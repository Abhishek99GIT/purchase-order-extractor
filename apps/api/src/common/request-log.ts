import { Logger } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

const logger = new Logger("HTTP");
const SLOW_MS = 3000;
/** Polled constantly (Docker health check, status banner): only logged when they fail. */
const QUIET = new Set(["/api/health", "/api/status", "/api/client-log"]);

/**
 * One log line per request worth knowing about: every failure (4xx/5xx), every change
 * (uploads, saves, deletes) and anything slow. Plain reads that succeed are skipped, so the
 * log stays short enough to read when something goes wrong (logs.bat).
 */
export function requestLog(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  res.on("finish", () => {
    const ms = Date.now() - start;
    const path = req.originalUrl.split("?")[0] ?? req.originalUrl;
    const failed = res.statusCode >= 400;
    const change = req.method !== "GET" && req.method !== "HEAD";
    if (!failed && (QUIET.has(path) || (!change && ms < SLOW_MS))) return;
    const line = `${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`;
    if (res.statusCode >= 500) logger.error(line);
    else if (failed || ms >= SLOW_MS) logger.warn(line);
    else logger.log(line);
  });
  next();
}
