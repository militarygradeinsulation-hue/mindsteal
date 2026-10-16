# MINDPRINT by Aetheris

<!doctype html>

<html lang="en">

<head>

  <meta charset="utf-8">

  <meta name="viewport" content="width=device-width, initial-scale=1.0">

  <title>AETHERIS // The Absolute Ledger</title>

  <script src="https://d3js.org/d3.v7.min.js"></script>

  <style>

    /* SYSTEM-UI & DISPLAY SERIF CONFIGURATION */

    :root {

      --bg-base: #0a0a0a;

      --bg-surface: #121212;

      --bg-surface-elevated: #1a1a1a;

      --text-primary: #f5f5f0;

      --text-secondary: #a3a39e;

      --accent: #ff3b00;

      --accent-rgb: 255, 59, 0;

      --accent-muted: rgba(255, 59, 0, 0.15);

      --font-display: "Playfair Display", Georgia, "Times New Roman", serif;

      --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;

      --vignette-strength: 85%;

      --grain-opacity: 0.04;



      /* New Analytics Colors */

      --chart-line-color: var(--accent);

      --chart-bar-color: var(--accent);

      --chart-grid-color: rgba(163,163,158, 0.2); /* Using direct RGB for light/dark consistency */

      --chart-text-color: var(--text-secondary);

      --kpi-positive: #00ff66;

      --kpi-negative: #ff0000;

      --kpi-neutral: var(--text-secondary);

      --highlight-bg: var(--accent-muted);

    }



    body.theme-light {

      --bg-base: #f5f5f0;

      --bg-surface: #e9e9e2;

      --bg-surface-elevated: #dedede;

      --text-primary: #0a0a0a;

      --text-secondary: #5a5a54;

      --accent: #ff3b00;

      --accent-rgb: 255, 59, 0;

      --accent-muted: rgba(255, 59, 0, 0.1);

      --vignette-strength: 40%;

      --grain-opacity: 0.02;



      /* New Analytics Colors (Light Theme Adjustments) */

      --chart-line-color: var(--accent);

      --chart-bar-color: var(--accent);

      --chart-grid-color: rgba(90,90,84, 0.2);

      --chart-text-color: var(--text-secondary);

      --kpi-positive: #008033; /* Darker green for contrast */

      --kpi-negative: #cc0000; /* Darker red for contrast */

      --highlight-bg: rgba(var(--accent-rgb), 0.2);

    }



    /* GLOBAL RESET & CINEMATIC BASE */

    * {

      box-sizing: border-box;

      margin: 0;

      padding: 0;

      border-radius: 0 !important; /* Non-negotiable Cinematic DNA constraint: 0px radius everywhere */

    }



    html {

      scroll-behavior: smooth;

      font-size: 16px;

    }



    body {

      background-color: var(--bg-base);

      color: var(--text-primary);

      font-family: var(--font-sans);

      line-height: 1.5;

      overflow-x: hidden;

      position: relative;

      transition: background-color 400ms cubic-bezier(.16,1,.3,1), color 400ms cubic-bezier(.16,1,.3,1);

    }



    /* FOCUS STATES */

    *:focus-visible {

      outline: 2px solid var(--accent);

      outline-offset: 4px;

    }



    /* FILM GRAIN & GRADED VIGNETTE */

    .film-grain {

      position: fixed;

      top: 0;

      left: 0;

      width: 100vw;

      height: 100vh;

      background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E");

      opacity: var(--grain-opacity);

      pointer-events: none;

      z-index: 9999;

    }



    .vignette-overlay {

      position: fixed;

      top: 0;

      left: 0;

      width: 100%;

      height: 100%;

      background: radial-gradient(circle, transparent 20%, rgba(0,0,0,var(--vignette-strength)) 100%);

      pointer-events: none;

      z-index: 9998;

    }



    /* TYPOGRAPHY GUIDELINES */

    h1, h2, h3, .serif-heading {

      font-family: var(--font-display);

      font-weight: 300;

      letter-spacing: -0.04em;

      line-height: 1.1;

      text-transform: uppercase;

    }



    .display-giant {

      font-size: clamp(2.8rem, 8vw, 7rem);

    }



    .display-sub {

      font-size: clamp(1.2rem, 3vw, 1.8rem);

      font-family: var(--font-sans);

      font-weight: 300;

      letter-spacing: 0.1em;

      text-transform: uppercase;

      color: var(--text-secondary);

    }



    /* READING PROGRESS TRACKER */

    .scroll-progress-bar {

      position: fixed;

      top: 0;

      left: 0;

      height: 3px;

      background-color: var(--accent);

      width: 0%;

      z-index: 10001;

      transition: width 100ms linear;

    }



    /* HEADER / NAVIGATION */

    header {

      position: fixed;

      top: 0;

      left: 0;

      width: 100%;

      background-color: rgba(var(--accent-rgb), 0);

      backdrop-filter: blur(0px);

      transition: all 400ms cubic-bezier(.16,1,.3,1);

      z-index: 10000;

    }



    header.scrolled {

      background-color: rgba(var(--bg-base-rgb, 10,10,10), 0.85);

      backdrop-filter: blur(16px);

      border-bottom: 1px solid var(--accent-muted);

      padding-top: 12px;

      padding-bottom: 12px;

    }

    body.theme-light header.scrolled {

        background-color: rgba(245,245,240, 0.85); /* Ensure light theme uses light bg-base-rgb */

    }





    .nav-container {

      max-width: 1400px;

      margin: 0 auto;

      padding: 24px 32px;

      display: flex;

      justify-content: space-between;

      align-items: center;

      transition: padding 400ms cubic-bezier(.16,1,.3,1);

    }



    header.scrolled .nav-container {

      padding: 12px 32px;

    }



    .logo-container {

      display: flex;

      align-items: center;

      gap: 12px;

    }



    .logo-mark {

      width: 20px;

      height: 20px;

      background-color: var(--accent);

    }



    .logo-text {

      font-family: var(--font-display);

      font-size: 1.5rem;

      letter-spacing: 0.15em;

      color: var(--text-primary);

      text-decoration: none;

    }



    .nav-links {

      display: flex;

      align-items: center;

      gap: 32px;

    }



    .nav-link {

      font-size: 0.85rem;

      text-transform: uppercase;

      letter-spacing: 0.15em;

      color: var(--text-secondary);

      text-decoration: none;

      transition: color 200ms;

      position: relative;

    }



    .nav-link:hover {

      color: var(--text-primary);

    }



    .nav-link::after {

      content: '';

      position: absolute;

      bottom: -4px;

      left: 0;

      width: 0;

      height: 1px;

      background-color: var(--accent);

      transition: width 300ms cubic-bezier(.16,1,.3,1);

    }



    .nav-link:hover::after {

      width: 100%;

    }



    .nav-actions {

      display: flex;

      align-items: center;

      gap: 20px;

    }



    /* THEME TOGGLE SWITCH */

    .theme-toggle-btn {

      background: none;

      border: none;

      color: var(--text-secondary);

      cursor: pointer;

      display: flex;

      align-items: center;

      justify-content: center;

      padding: 8px;

      transition: color 200ms;

    }



    .theme-toggle-btn:hover {

      color: var(--text-primary);

    }



    .theme-toggle-btn svg {

      width: 20px;

      height: 20px;

      fill: currentColor;

    }



    /* DIRECTIVE BUTTONS */

    .btn {

      display: inline-flex;

      align-items: center;

      justify-content: center;

      padding: 16px 32px;

      font-size: 0.85rem;

      text-transform: uppercase;

      letter-spacing: 0.2em;

      font-weight: 600;

      text-decoration: none;

      cursor: pointer;

      transition: all 400ms cubic-bezier(.16,1,.3,1);

      flex-shrink: 0; /* Prevent buttons from shrinking in flex containers */

    }



    .btn-primary {

      background-color: var(--accent);

      color: #ffffff;

      border: none;

    }



    .btn-primary:hover {

      background-color: var(--text-primary);

      color: var(--bg-base);

      box-shadow: 0 10px 30px rgba(var(--accent-rgb), 0.3);

      transform: translateY(-2px);

    }



    .btn-secondary {

      background-color: transparent;

      color: var(--text-primary);

      border: 1px solid var(--text-primary);

    }



    .btn-secondary:hover {

      background-color: var(--text-primary);

      color: var(--bg-base);

    }



    /* HAMBURGER MENU */

    .hamburger-btn {

      display: none;

      background: none;

      border: none;

      color: var(--text-primary);

      cursor: pointer;

      flex-direction: column;

      gap: 6px;

      padding: 8px;

    }



    .hamburger-line {

      width: 24px;

      height: 1px;

      background-color: var(--text-primary);

      transition: transform 300ms, opacity 300ms;

    }



    /* DRAWERS & OVERLAYS */

    .mobile-drawer {

      position: fixed;

      top: 0;

      right: -100%;

      width: 100%;

      height: 100%;

      background-color: var(--bg-base);

      z-index: 9999;

      display: flex;

      flex-direction: column;

      justify-content: center;

      padding: 40px;

      transition: right 400ms cubic-bezier(.16,1,.3,1);

    }



    .mobile-drawer.active {

      right: 0;

    }



    .mobile-drawer-close {

      position: absolute;

      top: 30px;

      right: 32px;

      background: none;

      border: none;

      color: var(--text-primary);

      font-size: 1.5rem;

      cursor: pointer;

    }



    .mobile-links {

      display: flex;

      flex-direction: column;

      gap: 32px;

      margin-bottom: 48px;

    }



    .mobile-link {

      font-family: var(--font-display);

      font-size: 2rem;

      text-decoration: none;

      color: var(--text-primary);

      text-transform: uppercase;

    }



    /* STAGE LAYOUT: SCROLL-STAGE */

    .scroll-stage {

      padding-top: 100px;

    }



    /* TITLE CARD (HERO SECTION with 2.39:1 Frame) */

    .title-card {

      min-height: calc(100vh - 100px);

      display: flex;

      flex-direction: column;

      justify-content: center;

      padding: 64px 32px;

      max-width: 1400px;

      margin: 0 auto;

    }



    .hero-split-grid {

      display: grid;

      grid-template-columns: 1.1fr 0.9fr;

      gap: 64px;

      align-items: center;

    }



    .hero-text-content {

      display: flex;

      flex-direction: column;

      gap: 32px;

    }



    .hero-actions {

      display: flex;

      gap: 16px;

      flex-wrap: wrap;

    }



    /* CINEMATIC 2.39:1 HERO IMAGE CONTAINER */

    .frame-239 {

      position: relative;

      width: 100%;

      aspect-ratio: 2.39 / 1;

      overflow: hidden;

      background-color: var(--bg-surface-elevated);

      box-shadow: 0 40px 100px rgba(0,0,0,0.8);

      cursor: pointer;

    }



    .frame-239::before {

      content: 'PREVIEW SCENE';

      position: absolute;

      top: 16px;

      left: 16px;

      font-size: 0.65rem;

      letter-spacing: 0.25em;

      color: var(--accent);

      z-index: 2;

    }



    .parallax-layer {

      position: absolute;

      top: -10%;

      left: -10%;

      width: 120%;

      height: 120%;

      background-size: cover;

      background-position: center;

      transition: transform 400ms cubic-bezier(.16,1,.3,1);

    }



    .parallax-layer-bg {

      background-image: linear-gradient(rgba(0,0,0,0.5), rgba(0,0,0,0.8)), url('https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1200&auto=format&fit=crop');

    }



    .parallax-layer-mid {

      background-image: url('https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?q=80&w=1200&auto=format&fit=crop');

      mix-blend-mode: color-dodge;

      opacity: 0.7;

    }



    .parallax-layer-fg {

      background-image: url('https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=1200&auto=format&fit=crop');

      mix-blend-mode: overlay;

      opacity: 0.4;

    }



    /* CHAPTER ONE (FEATURES MASONRY) */

    .chapter-section {

      padding: 140px 32px;

      max-width: 1400px;

      margin: 0 auto;

    }



    .section-header {

      margin-bottom: 64px;

      display: flex;

      flex-direction: column;

      gap: 16px;

    }



    /* MASONRY WITH SKELETONS */

    .masonry-grid {

      display: grid;

      grid-template-columns: repeat(12, 1fr);

      gap: 32px;

    }



    .masonry-card {

      grid-column: span 4;

      background-color: var(--bg-surface);

      padding: 48px;

      display: flex;

      flex-direction: column;

      gap: 24px;

      position: relative;

      overflow: hidden;

      transition: background-color 300ms ease;

    }



    .masonry-card.wide {

      grid-column: span 8;

    }



    .masonry-card.tall {

      grid-row: span 2;

    }



    /* SIGNATURE INTERACTION: HOVER-REVEALED CAPTIONS */

    .caption-overlay {

      position: absolute;

      bottom: 0;

      left: 0;

      width: 100%;

      background: linear-gradient(to top, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0) 100%);

      padding: 48px;

      transform: translateY(100%);

      transition: transform 400ms cubic-bezier(.16,1,.3,1);

      display: flex;

      flex-direction: column;

      gap: 12px;

    }



    .masonry-card:hover .caption-overlay {

      transform: translateY(0);

    }



    .caption-header {

      font-size: 0.75rem;

      letter-spacing: 0.2em;

      color: var(--accent);

      text-transform: uppercase;

    }



    .caption-text {

      font-size: 0.9rem;

      color: #ffffff;

    }



    /* Skeleton States */

    .skeleton-grid .masonry-card {

      pointer-events: none;

    }



    .skeleton-item {

      background: linear-gradient(90deg, var(--bg-surface-elevated) 25%, var(--bg-base) 37%, var(--bg-surface-elevated) 63%);

      background-size: 400% 100%;

      animation: skeleton-loading 1.4s ease infinite;

    }



    @keyframes skeleton-loading {

      0% { background-position: 100% 50%; }

      100% { background-position: 0% 50%; }

    }



    .skeleton-text {

      height: 16px;

      margin-bottom: 12px;

      width: 100%;

    }



    .skeleton-title {

      height: 32px;

      margin-bottom: 24px;

      width: 60%;

    }



    /* SOCIAL PROOF MARQUEE */

    .social-proof-container {

      width: 100vw;

      margin-left: calc(-50vw + 50%);

      overflow: hidden;

      background-color: var(--bg-surface);

      padding: 32px 0;

      position: relative;

    }



    .marquee-track {

      display: flex;

      width: max-content;

      animation: marquee 30s linear infinite;

    }



    .marquee-track:hover {

      animation-play-state: paused;

    }



    .marquee-item {

      padding: 0 48px;

      font-family: var(--font-display);

      font-size: 1.5rem;

      letter-spacing: 0.2em;

      color: var(--text-secondary);

      opacity: 0.4;

      transition: opacity 300ms;

    }



    .marquee-item:hover {

      opacity: 1;

      color: var(--accent);

    }



    @keyframes marquee {

      0% { transform: translate3d(0, 0, 0); }

      100% { transform: translate3d(-50%, 0, 0); }

    }



    /* CHAPTER TWO (PRICING & INTERACTIVE TABLE) */

    .pricing-toggle-wrap {

      display: flex;

      justify-content: center;

      align-items: center;

      gap: 16px;

      margin-bottom: 64px;

    }



    .toggle-label {

      font-size: 0.85rem;

      text-transform: uppercase;

      letter-spacing: 0.15em;

    }



    .toggle-switch {

      position: relative;

      display: inline-block;

      width: 60px;

      height: 34px;

    }



    .toggle-switch input {

      opacity: 0;

      width: 0;

      height: 0;

    }



    .slider {

      position: absolute;

      cursor: pointer;

      top: 0;

      left: 0;

      right: 0;

      bottom: 0;

      background-color: var(--bg-surface-elevated);

      transition: .4s;

    }



    .slider:before {

      position: absolute;

      content: "";

      height: 26px;

      width: 26px;

      left: 4px;

      bottom: 4px;

      background-color: var(--text-primary);

      transition: .4s;

    }



    input:checked + .slider {

      background-color: var(--accent);

    }



    input:checked + .slider:before {

      transform: translateX(26px);

    }



    /* For specific toggles like chart type */

    .toggle-switch.small {

        width: 40px;

        height: 24px;

    }

    .toggle-switch.small .slider:before {

        height: 18px;

        width: 18px;

        left: 3px;

        bottom: 3px;

    }

    .toggle-switch.small input:checked + .slider:before {

        transform: translateX(16px);

    }





    .pricing-grid {

      display: grid;

      grid-template-columns: repeat(3, 1fr);

      gap: 32px;

      margin-bottom: 80px;

    }



    .pricing-card {

      background-color: var(--bg-surface);

      padding: 48px;

      display: flex;

      flex-direction: column;

      gap: 32px;

      position: relative;

    }



    .pricing-card.highlighted {

      background-color: var(--bg-surface-elevated);

      box-shadow: 0 0 0 2px var(--accent);

    }



    .pricing-card-badge {

      position: absolute;

      top: 24px;

      right: 24px;

      background-color: var(--accent);

      color: #ffffff;

      padding: 6px 12px;

      font-size: 0.65rem;

      letter-spacing: 0.2em;

      text-transform: uppercase;

    }



    .price-value {

      font-size: clamp(2rem, 5vw, 3.5rem);

      font-family: var(--font-display);

    }



    .price-period {

      font-size: 1rem;

      color: var(--text-secondary);

    }



    .feature-list {

      list-style: none;

      display: flex;

      flex-direction: column;

      gap: 16px;

    }



    .feature-item {

      display: flex;

      align-items: center;

      gap: 12px;

      font-size: 0.95rem;

    }



    .feature-icon-check {

      width: 16px;

      height: 16px;

      fill: var(--accent);

    }



    /* INTERACTIVE FEATURE COMPARISON TABLE WITH SEARCH */

    .comparison-wrap {

      margin-top: 80px;

    }



    .table-controls {

      display: flex;

      justify-content: space-between;

      align-items: center;

      gap: 32px;

      margin-bottom: 32px;

      flex-wrap: wrap;

    }



    .search-input-wrapper {

      position: relative;

      flex: 1;

      max-width: 400px;

    }



    .search-input, .date-input, .dashboard-input {

      width: 100%;

      background-color: var(--bg-surface);

      border: 1px solid var(--accent-muted);

      padding: 16px 20px;

      color: var(--text-primary);

      font-family: var(--font-sans);

      font-size: 0.9rem;

    }



    .search-input:focus, .date-input:focus, .dashboard-input:focus {

      outline: none;

      border-color: var(--accent);

    }



    .spec-table-container {

      width: 100%;

      overflow-x: auto;

    }



    .spec-table {

      width: 100%;

      border-collapse: collapse;

      text-align: left;

    }



    .spec-table th, .spec-table td {

      padding: 24px;

    }



    .spec-table th {

      font-family: var(--font-display);

      text-transform: uppercase;

      font-size: 1.1rem;

      letter-spacing: 0.05em;

      background-color: var(--bg-surface-elevated);

      cursor: pointer;

      user-select: none;

    }



    .spec-table th:hover {

      color: var(--accent);

    }



    .spec-table tr {

      background-color: var(--bg-surface);

      transition: background-color 200ms;

    }



    .spec-table tr:hover {

      background-color: var(--bg-surface-elevated);

    }



    .spec-feature-title {

      font-weight: 600;

    }



    /* New styles for analytics dashboard */

    .analytics-dashboard-header {

      display: flex;

      flex-wrap: wrap;

      gap: 24px;

      align-items: center;

      justify-content: space-between;

      margin-bottom: 64px;

      padding: 0 32px; /* Inherit section padding */

      max-width: 1400px; /* Inherit section max-width */

      margin:

 0 auto 64px auto; /* Center like section */

    }



    .analytics-dashboard-header .section-header {

        margin-bottom: 0;

        flex-grow: 1; /* Allow header to take available space */

    }



    .dashboard-controls {

      display: flex;

      flex-wrap: wrap;

      gap: 16px;

      align-items: center;

    }



    .date-range-picker {

        display: flex;

        gap: 8px;

        align-items: center;

    }

    .date-input {

        padding: 12px 16px;

        font-size: 0.8rem;

        width: 140px;

    }

    .date-range-picker .btn {

        padding: 12px 20px;

        font-size: 0.75rem;

        letter-spacing: 0.15em;

    }



    .chart-type-toggle-wrap {

        display: flex;

        align-items: center;

        gap: 8px;

        font-size: 0.85rem;

        color: var(--text-secondary);

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://mindsteal.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/079f0929-6b92-4a8a-b9c7-b3278d4a8006).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
