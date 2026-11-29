// Test-only module hook: lets node:test import the app's .tsx components, transpiled with the project's own
// TypeScript (JSX → react/jsx-runtime). Used by the *.render.test.ts files to render screens to HTML.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export async function load(url, context, nextLoad) {
  if (!url.startsWith("file:") || !url.endsWith(".tsx")) return nextLoad(url, context);
  const file = fileURLToPath(url);
  const out = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, rewriteRelativeImportExtensions: false },
  });
  return { format: "module", source: out.outputText, shortCircuit: true };
}
