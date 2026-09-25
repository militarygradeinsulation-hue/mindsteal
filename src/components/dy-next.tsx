import { Link } from "@tanstack/react-router";

export function NextChapter({ to, label }: { to: string; label: string }) {
  return (
    <section className="dy-next-chapter">
      <span className="section-eyebrow">Next</span>
      <Link to={to} className="dy-next-link">
        {label} →
      </Link>
    </section>
  );
}
