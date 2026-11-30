// Test-only: just enough of React's hooks to run ONE hook (useConversation) in node:test without a DOM.
// useState / useRef / useCallback / useEffect, with re-renders queued after a state change and effects run
// after each render, as React does. Loaded instead of "react" by fake-react-loader.mjs.
let cur = null;

export function renderHook(fn) {
  const h = { fn, slots: [], i: 0, result: null, queued: false, effects: [], unmounted: false };
  const render = () => {
    if (h.unmounted) return;
    h.queued = false;
    h.i = 0;
    cur = h;
    h.result = h.fn();
    cur = null;
    const run = h.effects;
    h.effects = [];
    for (const e of run) {
      e.slot.cleanup?.();
      e.slot.cleanup = e.fn() ?? null;
    }
  };
  h.rerender = () => {
    if (h.queued || h.unmounted) return;
    h.queued = true;
    queueMicrotask(render);
  };
  h.unmount = () => {
    h.unmounted = true;
    for (const s of h.slots) if (s && s.cleanup) s.cleanup();
  };
  render();
  return h;
}

const same = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

export function useState(init) {
  const h = cur;
  const i = h.i++;
  if (!h.slots[i]) h.slots[i] = { value: typeof init === "function" ? init() : init };
  const slot = h.slots[i];
  slot.set ??= (v) => {
    const next = typeof v === "function" ? v(slot.value) : v;
    if (Object.is(next, slot.value)) return;
    slot.value = next;
    h.rerender();
  };
  return [slot.value, slot.set];
}

export function useRef(init) {
  const h = cur;
  const i = h.i++;
  h.slots[i] ??= { current: init };
  return h.slots[i];
}

export function useCallback(fn, deps) {
  const h = cur;
  const i = h.i++;
  const slot = h.slots[i];
  if (slot && same(slot.deps, deps)) return slot.fn;
  h.slots[i] = { fn, deps };
  return fn;
}

export function useMemo(fn, deps) {
  const h = cur;
  const i = h.i++;
  const slot = h.slots[i];
  if (slot && same(slot.deps, deps)) return slot.value;
  h.slots[i] = { value: fn(), deps };
  return h.slots[i].value;
}

export function useEffect(fn, deps) {
  const h = cur;
  const i = h.i++;
  const slot = (h.slots[i] ??= { deps: undefined, cleanup: null });
  if (deps && slot.ran && same(slot.deps, deps)) return;
  slot.ran = true;
  slot.deps = deps;
  h.effects.push({ slot, fn });
}

export const useLayoutEffect = useEffect;
export default { useState, useRef, useCallback, useMemo, useEffect, useLayoutEffect };
