import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Compact, accessible, native disclosure used on public Mindprint pages.
 * Closed by default; summary stays visible and the body is rendered only when
 * a visitor chooses to explore it. Deep links are opened by the homepage.
 */
export function PublicCollapsibleSection({
  id, number, label, title, description, children,
}: {
  id: string;
  number: string;
  label: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <details
      id={id}
      className="group scroll-mt-24 border-b border-[color:var(--accent-border)]"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-6 outline-none transition-colors hover:bg-[#0d0d0d] focus-visible:bg-[#111] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#d39266] md:px-12 [&::-webkit-details-marker]:hidden">
        <span className="block min-w-0">
          <span className="ms-stencil-label">{number} / {label}</span>
          <span role="heading" aria-level={2} className="mt-2 block font-display text-xl uppercase tracking-tight text-white md:text-2xl">{title}</span>
          <span className="mt-1 block max-w-2xl text-xs leading-5 text-fg-muted md:text-sm">{description}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2 font-mono text-[10px] uppercase tracking-[.1em] text-[#d9a17b]">
          <span className="group-open:hidden">Explore</span>
          <span className="hidden group-open:inline">Minimize</span>
          <ChevronDown size={20} aria-hidden="true" className="transition-transform duration-200 group-open:rotate-180" />
        </span>
      </summary>
      <div className="border-t border-[color:var(--accent-border)] px-5 pb-10 pt-8 md:px-12">
        {children}
      </div>
    </details>
  );
}

export const COPYRIGHT_TEXT = "Copyright © 2026 Mindprint Software. Owned by Aetheris Technology. All rights reserved.";
