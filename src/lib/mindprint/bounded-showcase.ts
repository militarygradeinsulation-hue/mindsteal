/** Optional examples must never prevent the main screen from opening. */
export async function boundedShowcase<T>(request: Promise<T[]>, timeoutMs = 6000): Promise<T[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([request.catch(() => []), new Promise<T[]>(resolve => {
      timer = setTimeout(() => resolve([]), timeoutMs);
    })]);
  } finally { if (timer !== undefined) clearTimeout(timer); }
}