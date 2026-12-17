# Aetheris local stack (Windows)

Runs the free, self-hosted tools on your own PC and lets MindPrint use them.

| Part | What it does | Where |
|---|---|---|
| Firecrawl (self-hosted, latest release) | Reads public web pages to clean text. No credits. | port 3002 on this PC; keep Windows Firewall blocking it from other devices |
| Scrapling (`scrapling_server.py`, BSD-3-Clause) | Second reader when Firecrawl is blocked, down or returns too little: browser-like request first, then a stealth browser that passes Cloudflare checks. | Docker network only |
| Adapter (`adapter.mjs`) | Checks MindPrint's key and translates to Firecrawl. The only part the tunnel exposes. | `localhost:8080` |
| Cloudflare Tunnel | Gives the adapter a private public address. No router ports, no fixed IP. | your hostname |
| ChangeDetection.io | Watches pages and alerts on changes. | `localhost:5000` |

## Steps

1. Install **Docker Desktop** and **Git** for Windows. Start Docker Desktop.
2. In Cloudflare: **Zero Trust > Networks > Tunnels > Create a tunnel** (type Cloudflared). Copy the token.
   Add a **public hostname**, for example `crawl.yourdomain.com`, with service `http://adapter:8080`.
3. In PowerShell in this folder: `powershell -ExecutionPolicy Bypass -File .\setup.ps1`. Paste the token when asked.
4. In the MindPrint Lovable project, add the two secrets the script prints: `AC_CRAWL_BASE_URL` and `AC_API_KEY`.

## How MindPrint uses it

MindPrint's page reader tries, in order: free public reader, built-in HTML reader, **this stack**, Firecrawl cloud keys, Scrape.do.
When your PC is off, the tunnel is down and MindPrint moves on to the next reader. Nothing breaks.
LinkedIn, social and login pages are never sent here.

## Daily use

- Start: turn on "Start Docker Desktop when you sign in" in Docker Desktop settings; the containers then restart on their own.
- Stop: `docker compose down` here, and `docker compose down` in `firecrawl\`.
- Update Firecrawl: delete the `firecrawl` folder and run `setup.ps1` again.

## Safety

- `.env` holds your key and tunnel token. It is git-ignored. Do not share it.
- Self-hosted Firecrawl has no login, so only the adapter is published. ChangeDetection listens on this PC only; keep Windows Firewall blocking port 3002.
- Firecrawl is AGPL-3.0. Using it as your own internal tool is fine; check the licence before you ship it inside a product you sell.
