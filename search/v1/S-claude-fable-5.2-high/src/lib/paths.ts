import { homedir } from "node:os";
import { join } from "node:path";

// Same rules as engine/roozaneh/paths.py.
const home = process.env.ROOZANEH_HOME || join(/* turbopackIgnore: true */ homedir(), ".local/share/roozaneh");

export const DATA = process.env.ROOZANEH_DATA || join(/* turbopackIgnore: true */ home, "data");
export const RUNTIME = process.env.ROOZANEH_RUNTIME || join(/* turbopackIgnore: true */ home, "runtime");
export const ENGINE = process.env.ROOZANEH_ENGINE || join(/* turbopackIgnore: true */ process.cwd(), "engine");

export const DB_FILE = join(DATA, "roozaneh.db");
export const RUN = join(DATA, "run");
export const STATE_FILE = join(RUN, "state.json");
export const EGRESS_FILE = join(RUN, "egress.jsonl");
export const SETTINGS_FILE = join(DATA, "settings.json");
