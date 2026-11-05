/**
 * Lovable AI Gateway text model for Mindprint.
 * GPT-6 Luna is the lowest-cost supported text model verified for this project.
 * Keep this server-side; it does not change Perplexity search or image generation.
 * Verified via tiny live requests to /responses and /chat/completions (2026-11-05).
 */
export const MINDPRINT_TEXT_AI_MODEL = "openai/gpt-6-luna" as const;
