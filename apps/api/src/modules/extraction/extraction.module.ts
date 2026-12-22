import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../../config/env.js";
import { ExtractionWorkerService } from "./extraction-worker.service.js";
import { ExtractionService } from "./extraction.service.js";
import { EXTRACTION_PROVIDER } from "./extraction.tokens.js";
import { GeminiProvider } from "./providers/gemini.provider.js";

@Module({
  providers: [
    {
      // Swap the adapter here (or by config) to change AI provider; nothing else changes.
      provide: EXTRACTION_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new GeminiProvider({
          apiKey: config.get("GEMINI_API_KEY", { infer: true }),
          model: config.get("GEMINI_MODEL", { infer: true }),
        }),
    },
    ExtractionService,
    ExtractionWorkerService,
  ],
  exports: [ExtractionService, ExtractionWorkerService, EXTRACTION_PROVIDER],
})
export class ExtractionModule {}
