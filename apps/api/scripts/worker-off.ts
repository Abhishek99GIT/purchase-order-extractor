// Side-effect import for scripts: disables the extraction worker before AppModule (and its
// ConfigModule validation) is evaluated. The API process owns the worker.
process.env.WORKER_ENABLED = "false";
