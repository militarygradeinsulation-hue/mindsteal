import { useState } from "react";
import { Initials } from "./kit";
import { cn } from "@/lib/utils";
import type { Subject } from "@/lib/mindprint/types";

/**
 * Shared portrait renderer. Shows the stored photo when present and loadable;
 * otherwise falls back to privacy-safe initials. No identity or behavioral
 * inference is ever made from a person's appearance.
 */
export function SubjectAvatar({ subject, className }: { subject: Pick<Subject, "name" | "photoUrl">; className?: string }) {
  const [failed, setFailed] = useState<string>();
  if (!subject.photoUrl || failed===subject.photoUrl) return <Initials name={subject.name} className={className} />;
  return (
    <img
      src={subject.photoUrl}
      alt={`Portrait of ${subject.name}`}
      loading="lazy"
      onError={() => setFailed(subject.photoUrl)}
      className={cn("h-9 w-9 shrink-0 rounded-sm border border-amber/40 object-cover", className)}
    />
  );
}

/** Small caption noting where the portrait came from. */
export function PhotoCredit({ source }: { source?: Subject["photoSource"] }) {
  if (!source) return null;
  return (
    <div className="mt-1.5 font-mono text-[10px] text-fg-dim">
      {source === "uploaded" ? "Photo: uploaded by analyst" : source==="public_bio" ? "Photo: public biography" : "Photo: public LinkedIn profile"}
    </div>
  );
}
