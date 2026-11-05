/**
 * AetherScrape currently exposes a widget, not a documented research API.
 * Never load its third-party JavaScript directly into Mindprint's app origin.
 * The iframe sandbox removes access to parent DOM, cookies and app storage.
 */
export const AETHERSCRAPE_WIDGET_BASE =
  "https://ais-dev-77fssiwkriyahv7dbcmkor-3035476552.us-west2.run.app";

export function aetherScrapeWidgetFrame(name: string): string {
  const safeName = JSON.stringify(name.trim().slice(0, 120))
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<style>html,body{margin:0;min-height:100%;background:#090b0e;color:#e5e7eb;font:14px system-ui,sans-serif}main{padding:20px;max-width:820px;margin:auto}button{background:#171923;color:#fff;border:1px solid #b78b53;padding:12px 16px;cursor:pointer;border-radius:3px}button:disabled{opacity:.5;cursor:not-allowed}p{color:#a1a1aa;line-height:1.6}#status{font-size:12px}</style></head><body><main>',
    '<p>Standalone research workspace. The provider is isolated from Mindprint’s private account.</p>',
    '<div id="aetherscrape-mount"></div>',
    '<p><button id="launch" type="button" disabled>Research this professional</button></p>',
    '<p id="status" role="status">Connecting to AetherScrape…</p></main>',
    '<script>(function(){',
    'var selectedPerson = ' + safeName + ';',
    'var status = document.getElementById("status");',
    'var button = document.getElementById("launch");',
    'window.aetherWidgetReady = function(){',
    'if(window.AetherScrape && typeof window.AetherScrape.openModal === "function"){',
    'button.disabled=false;status.textContent="Widget connected. Select Research this professional.";',
    '}else{status.textContent="Widget loaded, but its research interface is unavailable.";}};',
    'window.aetherWidgetFailed=function(){button.disabled=true;status.textContent="AetherScrape could not load. Its preview may still require Google AI Studio sign-in. A public published widget is needed.";};',
    'button.addEventListener("click",function(){',
    'if(window.AetherScrape && typeof window.AetherScrape.openModal === "function"){window.AetherScrape.openModal(selectedPerson);}',
    'else{window.aetherWidgetFailed();}});',
    '})();</script>',
    '<script src="' + AETHERSCRAPE_WIDGET_BASE + '/api/widget.js" data-api-url="' + AETHERSCRAPE_WIDGET_BASE + '" data-container="aetherscrape-mount" async onload="window.aetherWidgetReady()" onerror="window.aetherWidgetFailed()"></script>',
    '</body></html>',
  ].join("\n");
}
