#!/usr/bin/env python3
"""Optional MIT ScrapeGraphAI extraction worker for already retrieved public pages.

The main Mindprint providers discover and retrieve pages BEFORE this worker.
This module reads only local document copies, and cannot search, crawl,
handle arbitrary user browser commands, or modify web pages.
"""
import html
import json
import os
from pathlib import Path
import sys
import tempfile

VALID_KINDS = {"identity", "role", "organization", "business", "communication",
               "priority", "process", "technology", "market", "other"}

PROMPT = (
    "Extract at most six factual professional/business observations from this "
    "document. Return JSON only in the shape "
    "{\"facts\":[{\"kind\":\"role\",\"quote\":\"EXACT TEXT\"}]}. "
    "Quotes must be verbatim complete spans of 30-600 characters from this "
    "source. Do not paraphrase, invent facts, speculate about psychological "
    "traits or reveal private data. Use these kinds: "
    "role, organization, business, communication, priority, process, "
    "technology, market, other. Only use text that appears in the supplied file."
)


def extract(document):
    from scrapegraphai.graphs import SmartScraperGraph

    text = str(document.get("text") or "")[:16000]
    if len(text) < 120:
        return []
    model = os.environ.get("SCRAPEGRAPHAI_MODEL", "ollama/llama3.2")
    # No paid cloud LLM is enabled by this bridge: a local Ollama model is
    # explicitly required. The caller verifies the configured local host.
    if not model.startswith("ollama/"):
        return []
    with tempfile.TemporaryDirectory(prefix="mp-graph-") as directory:
        source = Path(directory) / "verified-source.html"
        source.write_text(
            "<!doctype html><html><head><meta charset='utf-8'></head><body>"
            "<main><pre>" + html.escape(text) + "</pre></main></body></html>",
            encoding="utf-8",
        )
        graph = SmartScraperGraph(
            prompt=PROMPT,
            source=str(source),
            config={
                "llm": {"model": model, "model_tokens": 8192, "format": "json"},
                "verbose": False,
                "headless": True,
            },
        )
        result = graph.run()
    if not isinstance(result, dict):
        return []
    data = result.get("facts", [])
    if not isinstance(data, list):
        return []
    url = document.get("url", "")
    return [
        {"kind": str(item.get("kind") or "other") if str(item.get("kind")) in VALID_KINDS else "other",
         "quote": str(item.get("quote") or ""), "sourceUrl": url}
        for item in data[:8] if isinstance(item, dict)
    ]


def main():
    try:
        payload = json.load(sys.stdin)
        documents = payload.get("documents", []) if isinstance(payload, dict) else []
        if not isinstance(documents, list):
            documents = []
        facts = []
        for doc in documents[:2]:
            if isinstance(doc, dict):
                try:
                    facts.extend(extract(doc))
                except Exception:
                    # The caller already has the deterministic zero-cost
                    # extraction fallback. Do not leak library/provider errors.
                    pass
        print(json.dumps({"facts": facts[:12]}, ensure_ascii=False))
    except Exception:
        print('{"facts":[]}')


if __name__ == "__main__":
    main()
