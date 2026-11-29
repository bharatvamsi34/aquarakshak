// The anonymous demo visitor id: 128 random bits, made once per browser and kept in local storage.
// Sent with every API request so each visitor has their own demo farm, clock and Reset.
// It is a demo session marker, not a login: it names no one, and anyone holding it sees that demo farm.

const KEY = "aquarakshak.visitor";
export const VISITOR_HEADER = "X-Visitor-Id";
const VALID = /^[0-9a-f]{32}$/;

/** 16 random bytes as 32 lowercase hex characters. */
export function newVisitorId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

let current: string | null = null;

/** This browser's visitor id. If local storage is blocked (some private windows), it lasts for this tab only. */
export function visitorId(): string {
  if (current) return current;
  let id: string | null = null;
  try {
    id = localStorage.getItem(KEY);
  } catch {
    // storage blocked
  }
  if (!id || !VALID.test(id)) {
    id = newVisitorId();
    try {
      localStorage.setItem(KEY, id);
    } catch {
      // storage blocked: keep it in memory for this tab
    }
  }
  current = id;
  return id;
}

/** Headers for an API request, with the visitor id. */
export const withVisitor = (headers: Record<string, string> = {}): Record<string, string> => ({ ...headers, [VISITOR_HEADER]: visitorId() });
