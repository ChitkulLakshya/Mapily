import { Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { pack, type Outing } from "@/lib/outing";

/** Sends the whole plan as a link. The part after # stays in the browser, so our server never sees it. */
export const ShareOuting = ({ outing }: { outing: Outing }) => {
  const [url, setUrl] = useState("");
  // Made ahead of time: phones only allow sharing straight after a tap.
  useEffect(() => {
    let current = true;
    pack(outing).then((packed) => current && setUrl(`${window.location.origin}/together#${packed}`), () => current && setUrl(""));
    return () => {
      current = false;
    };
  }, [outing]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied. Paste it in your group chat.");
    } catch {
      toast.error("Couldn't copy the link");
    }
  };
  const share = async () => {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: outing.name ?? "Eating out together", text: "Add how you can pay, then send the link back:", url });
    } catch (err) {
      if ((err as Error).name !== "AbortError") await copy();
    }
  };
  return (
    <button type="button" onClick={share} disabled={!url} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-60">
      <Share2 className="h-5 w-5" aria-hidden /> Send the link
    </button>
  );
};
