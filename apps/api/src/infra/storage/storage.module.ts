import { Global, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../../config/env.js";
import { FileStorage } from "./file-storage.js";
import { LocalDiskStorage } from "./local-disk.storage.js";

@Global()
@Module({
  providers: [
    {
      provide: FileStorage,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new LocalDiskStorage(config.get("UPLOADS_DIR", { infer: true })),
    },
  ],
  exports: [FileStorage],
})
export class StorageModule {}
