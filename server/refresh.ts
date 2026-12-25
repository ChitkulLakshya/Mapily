/** Read every source now and save the result as the site's fallback copy. */
import { readFile, rename, writeFile } from "node:fs/promises";
import { collectOffers } from "./offers/collect.js";
import { SNAPSHOT } from "./offers/handler.js";
import { SOURCES } from "./offers/sources/index.js";

const saved = await readFile(SNAPSHOT, "utf8").then(JSON.parse, () => undefined);
const result = await collectOffers(SOURCES, saved);
// Swapped in whole, so an interrupted run can't damage the only saved copy.
await writeFile(`${SNAPSHOT}.tmp`, JSON.stringify(result, null, 1) + "\n");
await rename(`${SNAPSHOT}.tmp`, SNAPSHOT);
for (const s of result.sources) console.log(`${s.state.padEnd(6)} ${String(s.count).padStart(3)}  ${s.name}`);
