import type { Source } from "../source.js";
import { axis } from "./axis.js";
import { hsbc } from "./hsbc.js";
import { icici } from "./icici.js";
import { indusind } from "./indusind.js";
import { rbl } from "./rbl.js";
import { sbi } from "./sbi.js";

/**
 * Official offer pages that let automated readers in. Checked and left out:
 * Zomato (robots.txt), GrabOn and EazyDiner (terms forbid it), Swiggy and EatSure (refuse bots).
 */
export const SOURCES: Source[] = [axis, sbi, hsbc, icici, rbl, indusind];
