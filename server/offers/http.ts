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

const robotsCache = new Map<string, { text: Promise<string>; until: number }>();

function robotsFor(origin: string): Promise<string> {
  const hit = robotsCache.get(origin);
  if (hit && hit.until > Date.now()) return hit.text;
  // A missing robots.txt means no restrictions; a server error means we can't tell, so we stay out.
  const text = get(`${origin}/robots.txt`, "text/plain").then((r) => {
    if (r.status >= 500) throw new Error(`robots.txt answered ${r.status}`);
    return r.ok ? r.text() : "";
  });
  const entry = { text, until: Date.now() + ROBOTS_TTL_MS };
  robotsCache.set(origin, entry);
  text.catch(() => robotsCache.get(origin) === entry && robotsCache.delete(origin));
  return text;
}

/** Fetch a page as text, if robots.txt allows it and every page it redirects to. */
export async function readPage(url: string, signal?: AbortSignal, accept = "text/html,application/json"): Promise<string> {
  let next = new URL(url);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!robotsAllow(await robotsFor(next.origin), next.pathname + next.search)) throw new Error("robots.txt does not allow this page");
    const res = await get(next.href, accept, { signal, redirect: "manual" });
    const to = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!to) {
      if (!res.ok) throw new Error(`answered ${res.status}`);
      return res.text();
    }
    await res.body?.cancel();
    next = new URL(to, next);
  }
  throw new Error("redirected too many times");
}
