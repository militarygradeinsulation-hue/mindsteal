# Read-only diagnostics: scanning settings (no changes)

## Settings present (yes/no only, no values shown)
| Name | Present |
|---|---|
| firecrawl3 | yes |
| FIRECRAWL_API_KEY | yes |
| FIRECRAWL_API_KEY_1 | yes |
| FIRECRAWL_API_KEY_2 | yes |
| SCRAPEDO_API_KEY | yes |
| PERPLEXITY_API_KEY | yes |
| LOVABLE_API_KEY | yes |
| SESSION_SECRET | yes |

## Connections linked to THIS project
- Perplexity (Managed by Lovable, through Lovable's gateway): linked
- Firecrawl (Managed by Lovable, direct mode): linked
- Firecrawl (1) (own key, direct mode): linked
- Firecrawl (2): available in the workspace but NOT linked to this project

## Limits on what was checked
- **Confirmed directly:** the settings were checked in the project's server environment, which uses the same project settings the live site gets. I could not read the published site's live memory without calling it, so for the live site this is very likely true but not directly observed.
- **Confirmed directly:** which connections are linked, read from the workspace connection list.
- **Not checked:** whether each key still has credits or still works. That needs a billed call, which you didn't allow.
- **Taken from the app's code, not tested:** the order the scanner uses them (Perplexity search, then the free page reader r.jina.ai, then Firecrawl starting with firecrawl3, then Scrape.do). No separate webview tool is set up, so "webview" means the free page reader.

No code, settings, or connections were changed. Approving this does nothing; it only records the findings.
