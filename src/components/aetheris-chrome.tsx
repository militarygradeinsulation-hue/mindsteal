import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

/* ============================================================
   AETHERIS — shared cinematic chrome (header, drawer, footer,
   overlays, scroll hooks). Used by every route.
   ============================================================ */

export type NavLink = { label: string; href: string; to?: string };

export const DIGITAL_YOU_NAV: NavLink[] = [
  { label: "Core", href: "/digital-core", to: "/digital-core" },
  { label: "Digital Team", href: "/digital-team", to: "/digital-team" },
  { label: "Engines", href: "/engines", to: "/engines" },
  { label: "Autonomy", href: "/autonomy", to: "/autonomy" },
  { label: "Platform", href: "/platform", to: "/platform" },
  { label: "Command", href: "/command", to: "/command" },
  { label: "Examples", href: "/examples", to: "/examples" },
];

export const HOME_NAV: NavLink[] = DIGITAL_YOU_NAV;


/* ---------- THEME HOOK ---------- */
export function useTheme() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    const stored = localStorage.getItem("aetheris-theme");
    if (stored === "light" || stored === "dark") setTheme(stored);
  }, []);
  useEffect(() => {
    document.body.classList.toggle("theme-light", theme === "light");
    localStorage.setItem("aetheris-theme", theme);
  }, [theme]);
  return { theme, toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")) };
}

/* ---------- SCROLL HOOKS ---------- */
export function useScrolled(threshold = 40) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);
  return scrolled;
}

export function useScrollProgress() {
  const [p, setP] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      setP(max > 0 ? (h.scrollTop / max) * 100 : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return p;
}

export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in-view");
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

/* ---------- OVERLAYS ---------- */
export function Overlays() {
  return (
    <>
      <div className="film-grain" aria-hidden="true" />
      <div className="vignette-overlay" aria-hidden="true" />
    </>
  );
}

export function ScrollProgress() {
  const p = useScrollProgress();
  return <div className="scroll-progress-bar" style={{ width: `${p}%` }} aria-hidden="true" />;
}

function NavItem({ link, className, onClick }: { link: NavLink; className: string; onClick?: () => void }) {
  if (link.to) {
    return (
      <Link to={link.to} className={className} onClick={onClick}>
        {link.label}
      </Link>
    );
  }
  return (
    <a href={link.href} className={className} onClick={onClick}>
      {link.label}
    </a>
  );
}

/* ---------- HEADER ---------- */
export function Header({
  navLinks = HOME_NAV,
  ctaHref = "/#pricing",
  ctaLabel = "Request Access",
}: {
  navLinks?: NavLink[];
  ctaHref?: string;
  ctaLabel?: string;
}) {
  const scrolled = useScrolled();
  const { theme, toggle } = useTheme();
  return (
    <header className={`site-header${scrolled ? " scrolled" : ""}`}>
      <div className="nav-container">
        <Link to="/" className="logo-container" aria-label="Aetheris home">
          <span className="logo-mark" />
          <span className="logo-text">AETHERIS</span>
        </Link>
        <nav className="nav-links" aria-label="Primary">
          {navLinks.map((l) => (
            <NavItem key={l.href} link={l} className="nav-link" />
          ))}
        </nav>
        <div className="nav-actions">
          <button
            className="theme-toggle-btn"
            onClick={toggle}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={theme === "dark" ? "Light" : "Dark"}
          >
            {theme === "dark" ? <SunIcon /> : <MoonIcon />}
          </button>
          <a href={ctaHref} className="btn btn-primary">
            {ctaLabel}
          </a>
          <button
            className="hamburger-btn"
            aria-label="Open menu"
            onClick={() =>
              document.querySelector<HTMLElement>(".mobile-drawer")?.classList.add("active")
            }
          >
            <span className="hamburger-line" />
            <span className="hamburger-line" />
            <span className="hamburger-line" />
          </button>
        </div>
      </div>
    </header>
  );
}

export function MobileDrawer({
  navLinks = HOME_NAV,
  ctaHref = "/#pricing",
  ctaLabel = "Request Access",
}: {
  navLinks?: NavLink[];
  ctaHref?: string;
  ctaLabel?: string;
}) {
  const close = () =>
    document.querySelector<HTMLElement>(".mobile-drawer")?.classList.remove("active");
  return (
    <div className="mobile-drawer" role="dialog" aria-modal="true" aria-label="Menu">
      <button className="mobile-drawer-close" onClick={close} aria-label="Close menu">
        ✕
      </button>
      <nav className="mobile-links" aria-label="Mobile">
        {navLinks.map((l) => (
          <NavItem key={l.href} link={l} className="mobile-link" onClick={close} />
        ))}
      </nav>
      <a href={ctaHref} className="btn btn-primary" onClick={close}>
        {ctaLabel}
      </a>
    </div>
  );
}

export function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 7a5 5 0 100 10 5 5 0 000-10zm0-5v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M19.1 4.9l-1.4 1.4M6.1 17.9l-1.4 1.4"
        stroke="currentColor"
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg className="feature-icon-check" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M13.5 4.5L6 12l-3.5-3.5"
        stroke="currentColor"
        strokeWidth="2.4"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ---------- FOOTER ---------- */
const FOOTER_COLS: { heading: string; links: { label: string; to: string }[] }[] = [
  {
    heading: "Digital Core",
    links: [
      { label: "The Digital Core", to: "/digital-core" },
      { label: "The Digital Team", to: "/digital-team" },
      { label: "Prediction & Engines", to: "/engines" },
    ],
  },
  {
    heading: "Operations",
    links: [
      { label: "Autonomy & Proof", to: "/autonomy" },
      { label: "Platform & Impact", to: "/platform" },
      { label: "Live Examples", to: "/examples" },
      { label: "Request Access", to: "/request-access" },
    ],
  },
  {
    heading: "Start Here",
    links: [
      { label: "Overview", to: "/" },
      { label: "Chapters", to: "/" },
    ],
  },
];


export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <Link to="/" className="logo-container">
            <span className="logo-mark" />
            <span className="logo-text">AETHERIS</span>
          </Link>
          <p className="footer-tagline">
            Digital You. A personal intelligence operating system that captures how you think,
            decide, and communicate — then scales it across every role you carry.
          </p>
        </div>
        {FOOTER_COLS.map((c) => (
          <div key={c.heading}>
            <h3 className="footer-col-heading">{c.heading}</h3>
            <ul className="footer-link-list">
              {c.links.map((l) => (
                <li key={l.label}>
                  <Link to={l.to} className="footer-link">
                    {l.label}
                  </Link>

                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} AETHERIS TECHNOLOGY. You are the operating system.</span>
        <span>Digital You · v1.0</span>
      </div>
    </footer>
  );
}
