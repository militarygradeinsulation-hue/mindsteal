const HEADER = "X-Lovable-AIG-Run-ID";
export function getLovableAiGatewayRunId(request: Request) { return request.headers.get(HEADER) ?? undefined; }
export function createLovableAiGatewayRunIdFetch(initial?: string) {
  let id = initial;
  let resolve: (value?: string) => void = () => {};
  const ready = new Promise<string | undefined>((r) => { resolve = r; });
  if (id) resolve(id);
  return {
    getRunId: () => id,
    waitForRunId: () => id ? Promise.resolve(id) : ready,
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (id) headers.set(HEADER, id);
      try {
        const response = await fetch(input, { ...init, headers });
        id ??= response.headers.get(HEADER) ?? undefined;
        resolve(id);
        return response;
      } catch (error) { resolve(undefined); throw error; }
    },
  };
}
export async function withLovableAiGatewayRunIdHeader(response: Response, run: ReturnType<typeof createLovableAiGatewayRunIdFetch>) {
  const id = await run.waitForRunId();
  const headers = new Headers(response.headers);
  if (id) { headers.set(HEADER, id); headers.set("Access-Control-Expose-Headers", HEADER); }
  return new Response(response.body, { status: response.status, headers });
}