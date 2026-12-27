const AGENT = "OffersReader/1.0";
const TIMEOUT_MS = 8_000;
const ROBOTS_TTL_MS = 60 * 60_000;
const MAX_REDIRECTS = 5;

/**
 * Whether robots.txt lets us read a path. Uses our own group if the site has one,
 * otherwise "*", and the longest matching rule, as the standard says.
 */
export function robotsAllow(robots: string, path: string, agent = "offersreader"): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let open = false;
  for (const line of robots.split(/\r?\n/)) {
    const m = line.replace(/#.*/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [] });
      groups[groups.length - 1].agents.push(m[2].toLowerCase());
      open = true;
    } else if (key === "allow" || key === "disallow") {
      open = false;
      if (m[2]) groups[groups.length - 1]?.rules.push({ allow: key === "allow", path: m[2] });
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && agent.includes(a)));
  const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  const hits = rules.filter((r) => {
    const re = r.path.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\$(?!$)/g, "\\$");
    return new RegExp(`^${re}`).test(path);
  });
  hits.sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return hits[0]?.allow ?? true;
}

async function get(url: string, accept: string, init: RequestInit = {}): Promise<Response> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return fetch(url, {
    ...init,
    headers: { "user-agent": AGENT, accept, "accept-language": "en-IN,en;q=0.9" },
    signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
  });
}

interface Robots {
  text: Promise<string>;
  until: number;
  waiting: number;
  request: AbortController;
}

/** The site answered, and the answer was no. Asking again won't change it. */
export class Refused extends Error {}

/** Run a request, and once more if it was slow or broke, unless the reader has given up. */
async function twice<T>(request: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  try {
    return await request();
  } catch (err) {
    if (signal?.aborted || err instanceof Refused) throw err;
    return request();
  }
}

const robotsCache = new Map<string, Robots>();

function requestRobots(origin: string): Robots {
  const request = new AbortController();
  // A missing robots.txt means no restrictions; a server error means we can't tell, so we stay out.
  const text = twice(async () => {
    const r = await get(`${origin}/robots.txt`, "text/plain", { signal: request.signal });
    if (r.status >= 500) throw new Error(`robots.txt answered ${r.status}`);
    return r.ok ? r.text() : "";
  }, request.signal);
  const entry = { text, until: Date.now() + ROBOTS_TTL_MS, waiting: 0, request };
  robotsCache.set(origin, entry);
  text.catch(() => robotsCache.get(origin) === entry && robotsCache.delete(origin));
  return entry;
}

/** Readers share one request per site. It is cancelled once every reader waiting for it has given up. */
async function robotsFor(origin: string, signal?: AbortSignal): Promise<string> {
  signal?.throwIfAborted();
  const hit = robotsCache.get(origin);
  const entry = hit && hit.until > Date.now() ? hit : requestRobots(origin);
  const gaveUp = new Promise<never>((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason), { once: true }));
  entry.waiting++;
  try {
    return await Promise.race([entry.text, gaveUp]);
  } finally {
    entry.waiting--;
    if (signal?.aborted && !entry.waiting) {
      if (robotsCache.get(origin) === entry) robotsCache.delete(origin);
      entry.request.abort();
    }
  }
}

/** One page's text, or the address it redirects to. */
async function load(url: string, accept: string, signal?: AbortSignal): Promise<{ text: string } | { to: string }> {
  const res = await get(url, accept, { signal, redirect: "manual" });
  const to = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
  if (!to && res.ok) return { text: await res.text() };
  await res.body?.cancel();
  if (to) return { to };
  throw new (res.status < 500 ? Refused : Error)(`answered ${res.status}`);
}

/** Fetch a page as text, if robots.txt allows it and every page it redirects to. */
export async function readPage(url: string, signal?: AbortSignal, accept = "text/html,application/json"): Promise<string> {
  let next = new URL(url);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!robotsAllow(await robotsFor(next.origin, signal), next.pathname + next.search)) throw new Error("robots.txt does not allow this page");
    const { href } = next;
    const page = await twice(() => load(href, accept, signal), signal);
    if ("text" in page) return page.text;
    next = new URL(page.to, next);
  }
  throw new Error("redirected too many times");
}
