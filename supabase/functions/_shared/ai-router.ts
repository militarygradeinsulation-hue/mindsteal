import { prepareAiMessages } from "./intelligence-core.ts";
import { withThinkingCoreMessages } from "./thinking-core.ts";
// Shared AI router: Lovable AI Gateway only.
// The former Abacus RouteLLM and direct OpenAI stages were removed: their keys
// are not configured for this project, so those adapters were dead code.
//
// Env vars:
//   LOVABLE_API_KEY  (required)

export type AiTier = "bulk" | "heavy";

type ChatMessage = { role: string; content: any; tool_calls?: any; tool_call_id?: string; name?: string };

export interface RoutedChatOptions {
  tier?: AiTier;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  response_format?: unknown;
  tools?: unknown;
  tool_choice?: unknown;
  timeoutMs?: number;
  lovableModelOverride?: string;
}

const LOVABLE_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

// Cheapest capable Lovable text model for both tiers. Golden Report validates
// outputs and retains deterministic fallbacks.
const MODEL_MAP: Record<AiTier, { lovable: string }> = {
  bulk:  { lovable: "openai/gpt-6-luna" },
  heavy: { lovable: "openai/gpt-6-luna" },
};

export interface RoutedChatResult {
  content: string;
  message: any;
  provider: "lovable";
  model: string;
  raw: any;
}

function isOpenAiNewGen(model: string) {
  return /^openai\//i.test(model) || /^(gpt-5|o[134])/i.test(model);
}

function buildBody(model: string, opts: RoutedChatOptions) {
  const newGen = isOpenAiNewGen(model);
  return {
    model,
    messages: prepareAiMessages(withThinkingCoreMessages(opts.messages, "golden")),
    ...(model === "openai/gpt-6-luna" ? { reasoning_effort: "none" } : {}),
    ...(opts.temperature !== undefined && !newGen ? { temperature: opts.temperature } : {}),
    ...(opts.max_tokens !== undefined
      ? (newGen ? { max_completion_tokens: opts.max_tokens } : { max_tokens: opts.max_tokens })
      : {}),
    ...(opts.response_format ? { response_format: opts.response_format } : {}),
    ...(opts.tools ? { tools: opts.tools } : {}),
    ...(opts.tool_choice ? { tool_choice: opts.tool_choice } : {}),
  };
}

async function callProvider(key: string, opts: RoutedChatOptions, body: Record<string, unknown>): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 60_000);
  try {
    return await fetch(LOVABLE_URL, {
      method: "POST",
      signal: ctl.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } finally {
    clearTimeout(t);
  }
}

// Rewrites a body after a 400 that names an unsupported parameter.
function adaptBodyForError(body: Record<string, any>, errText: string): Record<string, any> | null {
  const next = { ...body };
  let changed = false;
  if (/max_tokens.*not supported|use ['"]?max_completion_tokens/i.test(errText) && "max_tokens" in next) {
    next.max_completion_tokens = next.max_tokens;
    delete next.max_tokens;
    changed = true;
  }
  if (/max_completion_tokens.*not supported|unsupported parameter: ['"]?max_completion_tokens/i.test(errText) && "max_completion_tokens" in next) {
    next.max_tokens = next.max_completion_tokens;
    delete next.max_completion_tokens;
    changed = true;
  }
  if (/temperature/i.test(errText) && "temperature" in next) { delete next.temperature; changed = true; }
  if (/response_format/i.test(errText) && "response_format" in next) { delete next.response_format; changed = true; }
  return changed ? next : null;
}

function extractMessage(j: any) {
  const message = j?.choices?.[0]?.message;
  const content = typeof message?.content === "string" ? message.content : "";
  const hasToolCalls = Array.isArray(message?.tool_calls) && message.tool_calls.length > 0;
  return { message, content, ok: !!message && (content.length > 0 || hasToolCalls) };
}

export async function routedChatCompletion(opts: RoutedChatOptions): Promise<RoutedChatResult> {
  const tier: AiTier = opts.tier ?? "bulk";
  const lovableModel = opts.lovableModelOverride || MODEL_MAP[tier].lovable;
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  if (!lovableKey) throw new Error("LOVABLE_API_KEY is not configured");

  const callLovable = async (body: Record<string, any>) => {
    let b = body;
    let r = await callProvider(lovableKey, opts, b);
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      const retryBody = r.status === 400 ? adaptBodyForError(b, t) : null;
      if (retryBody) {
        console.warn(`[ai-router] Lovable 400 on parameters, retrying with adapted body`);
        b = retryBody;
        r = await callProvider(lovableKey, opts, b);
      }
      if (!r.ok) {
        const t2 = retryBody ? await r.text().catch(() => "") : t;
        const err = new Error(`Lovable AI ${r.status}: ${t2.slice(0, 200)}`);
        (err as any).status = r.status;
        throw err;
      }
    }
    return { json: await r.json(), body: b };
  };

  let { json: j, body } = await callLovable(buildBody(lovableModel, opts));
  let { message, content } = extractMessage(j);

  // Retry an empty response only once, with a bounded budget. The previous
  // minimum of 4000 tokens could more than double the cost of short bulk jobs.
  const emptyish = !content && !(Array.isArray(message?.tool_calls) && message.tool_calls.length);
  if (emptyish) {
    const bumped: Record<string, any> = { ...body };
    const boundedRetryBudget = (original: unknown) => {
      const initial = Math.max(1, Number(original) || 1500);
      return Math.min(Math.max(initial + 512, Math.ceil(initial * 1.25)), Math.max(initial, 8192));
    };
    if ("max_tokens" in bumped) bumped.max_tokens = boundedRetryBudget(bumped.max_tokens);
    if ("max_completion_tokens" in bumped) bumped.max_completion_tokens = boundedRetryBudget(bumped.max_completion_tokens);
    console.warn("[ai-router] Lovable returned empty content; retrying once with bounded token budget");
    const retry = await callLovable(bumped);
    const ex = extractMessage(retry.json);
    if (ex.content || (Array.isArray(ex.message?.tool_calls) && ex.message.tool_calls.length)) {
      j = retry.json; message = ex.message; content = ex.content;
    } else {
      throw new Error(`Lovable AI returned empty content from ${lovableModel}`);
    }
  }

  return { content, message, provider: "lovable", model: lovableModel, raw: j };
}
