const AGENT = "OffersReader/1.0";
const TIMEOUT_MS = 12_000;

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

async function get(url: string, accept: string): Promise<Response> {
  return fetch(url, {
    headers: { "user-agent": AGENT, accept, "accept-language": "en-IN,en;q=0.9" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

const robotsCache = new Map<string, Promise<string>>();

function robotsFor(origin: string): Promise<string> {
  let text = robotsCache.get(origin);
  if (!text) {
    // A missing robots.txt means no restrictions; a server error means we can't tell, so we stay out.
    text = get(`${origin}/robots.txt`, "text/plain").then((r) => {
      if (r.status >= 500) throw new Error(`robots.txt answered ${r.status}`);
      return r.ok ? r.text() : "";
    });
    robotsCache.set(origin, text);
    text.catch(() => robotsCache.delete(origin));
  }
  return text;
}

/** Fetch a page as text, if the site's robots.txt allows it. */
export async function readPage(url: string, accept = "text/html,application/json"): Promise<string> {
  const { origin, pathname, search } = new URL(url);
  if (!robotsAllow(await robotsFor(origin), pathname + search)) throw new Error("robots.txt does not allow this page");
  const res = await get(url, accept);
  if (!res.ok) throw new Error(`answered ${res.status}`);
  return res.text();
}
