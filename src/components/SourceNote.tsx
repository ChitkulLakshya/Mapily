import type { useOffers } from "@/lib/offers";
import { ago } from "@/lib/offers";
import { cn } from "@/lib/utils";

const STATE = { live: "Read live", saved: "Saved copy", down: "Couldn't be read" };

/** Says plainly how fresh the offers are, and which sources could not be read. */
export const SourceNote = ({ query, className }: { query: ReturnType<typeof useOffers>; className?: string }) => {
  if (query.isLoading) return <p className={cn("text-muted-foreground", className)}>Reading offer pages…</p>;
  if (query.isError)
    return (
      <p className={className}>
        Offers couldn't be loaded.{" "}
        <button type="button" onClick={() => query.refetch()} className="min-h-10 font-semibold underline underline-offset-4">
          Try again
        </button>
      </p>
    );
  const { sources, generatedAt } = query.data!;
  const live = sources.filter((s) => s.state === "live").length;
  return (
    <details className={cn("text-muted-foreground", className)}>
      <summary className="cursor-pointer">
        {live} of {sources.length} sources read live, checked {ago(generatedAt)}
      </summary>
      <ul className="mt-2 max-w-xl divide-y border-y">
        {sources.map((s) => (
          <li key={s.id} className="flex flex-wrap justify-between gap-x-4 py-2">
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-foreground underline underline-offset-4">
              {s.name}
            </a>
            <span>
              {STATE[s.state]}
              {s.state === "saved" && s.checkedAt && ` from ${ago(s.checkedAt)}`}
              {s.state !== "down" && `, ${s.count} ${s.count === 1 ? "offer" : "offers"}`}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
};
