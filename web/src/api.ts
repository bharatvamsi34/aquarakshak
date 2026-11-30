import type { AppConfig, Concern, DiaryItem, Pond, PondOverview } from "../../shared/types.ts";
import { withVisitor } from "./visitor.ts";

export interface TechStep {
  id: number;
  pondId: string;
  at: string;
  text: string;
  kind: "action" | "medicine";
  done: boolean;
  doneAt: string | null;
}

export interface TechnicianSummary {
  pondId: string;
  title: string;
  sections: { heading: string; lines: string[] }[];
  text: string;
  hasLowDo: boolean;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: withVisitor({ "content-type": "application/json", ...((init?.headers as Record<string, string>) ?? {}) }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

const post = <T>(path: string, body?: unknown) => call<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });

export const api = {
  config: () => call<AppConfig>("/api/config"),
  ponds: () => call<PondOverview[]>("/api/ponds"),
  /** each pond's latest records on or before the demo date: what a conversation reads back */
  pondsAsOf: () => call<PondOverview[]>("/api/ponds?asOf=demo-date"),
  pond: (id: string) => call<PondOverview>(`/api/ponds/${id}`),
  diary: (id: string) => call<{ pond: Pond; items: DiaryItem[] }>(`/api/ponds/${id}/diary`),
  followups: () => call<Concern[]>("/api/followups"),
  summary: (pondId: string, diaryId: number | null) =>
    call<TechnicianSummary>(`/api/ponds/${pondId}/technician-summary${diaryId ? `?session=${diaryId}` : ""}`),
  techSteps: (pondId: string) => call<TechStep[]>(`/api/ponds/${pondId}/tech-steps`),
  tick: (id: number, done: boolean) => post<TechStep>(`/api/tech-steps/${id}/done`, { done }),
  resetDemo: () => post<{ ok: boolean }>("/api/demo/reset"),
  nextDay: () => post<{ ok: boolean; today: string }>("/api/demo/next-day"),
  prevDay: () => post<{ ok: boolean; today: string }>("/api/demo/prev-day"),
  post,
};
