import "../src/config/load-env.js";

/**
 * The test database: TEST_DATABASE_URL, or the app's DATABASE_URL with the database renamed
 * to "<name>_test". Refuses anything not ending in "_test", so tests can never empty real data.
 */
export function testDatabaseUrl(): string {
  const explicit = process.env.TEST_DATABASE_URL;
  let url: URL;
  if (explicit) {
    url = new URL(explicit);
  } else {
    const base = process.env.DATABASE_URL;
    if (!base) throw new Error("Set TEST_DATABASE_URL (or DATABASE_URL in .env) to run integration tests");
    url = new URL(base);
    url.pathname = `${url.pathname.replace(/^\//, "")}_test`;
  }
  const db = url.pathname.replace(/^\//, "");
  if (!db.endsWith("_test")) throw new Error(`Refusing to run integration tests on database "${db}" (name must end in _test)`);
  return url.toString();
}
