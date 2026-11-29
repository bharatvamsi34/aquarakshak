// Test helper: API requests as one anonymous demo visitor (the browser sends this header on every call).
export const TEST_VISITOR = "0123456789abcdef0123456789abcdef";

export function vfetch(url: string, init: RequestInit = {}, visitor = TEST_VISITOR): Promise<Response> {
  return fetch(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), "x-visitor-id": visitor } });
}
