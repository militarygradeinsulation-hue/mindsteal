export async function sendTemplateEmail(_templateName: string, _to: string, _options: Record<string, unknown> = {}) {
  console.log("[mindprint golden report] Aetheris transactional email delivery is disabled in this deployment.");
  return { sent: false as const, reason: "recipient_suppressed" as const };
}
