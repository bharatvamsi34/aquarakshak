// Test-only module hook: "react" resolves to fake-react.mjs, so a hook can run in node:test without a DOM.
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "react") return { url: new URL("./fake-react.mjs", import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
}
