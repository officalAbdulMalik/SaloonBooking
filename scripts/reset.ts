import { rm } from "node:fs/promises";
import path from "node:path";

/** Clears the local sample database. It is rebuilt the next time the app starts. Never touches DATABASE_URL. */
rm(path.join(process.cwd(), ".data"), { recursive: true, force: true }).then(() => console.log("Local database cleared. Start the app to rebuild it."));
