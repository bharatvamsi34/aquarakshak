// Judge view (English): English large with the Telugu small underneath, plus three things a judge cannot
// otherwise see (the step indicator, the safety rules, and which rule fired on a warning).
// Display only: the voice stays Telugu, demo mode is untouched, and nothing goes to the server.
// Remembered per anonymous visitor, in this browser's local storage.

import { createContext, useContext, useState } from "react";
import { visitorId } from "./visitor.ts";

export const judgeKey = (visitor: string) => `aquarakshak.judge.${visitor}`;

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
const storage = (): Store | null => {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
};

/** Off unless this visitor turned it on. Telugu stays the default page. */
export function loadJudge(store: Store | null = storage(), visitor = visitorId()): boolean {
  try {
    return store?.getItem(judgeKey(visitor)) === "1";
  } catch {
    return false;
  }
}

export function saveJudge(on: boolean, store: Store | null = storage(), visitor = visitorId()): void {
  try {
    store?.setItem(judgeKey(visitor), on ? "1" : "0");
  } catch {
    // storage blocked: the toggle still works for this page
  }
}

export function useJudgeToggle(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => loadJudge());
  return [
    on,
    (v: boolean) => {
      saveJudge(v);
      setOn(v);
    },
  ];
}

export const JudgeContext = createContext(false);
export const useJudge = () => useContext(JudgeContext);
