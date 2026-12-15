export const useServerFn = <T,>(fn: T): T => fn;
export const submitQualifiedInterest = async () => ({ ok: true });
// gate-client's server-call middleware is not used by the static fixture pages.
export const createMiddleware = () => ({ client: (fn: unknown) => fn, server: (fn: unknown) => fn });
