// Scans every tracked file and every commit in history for things that look like secrets.
// Run before each push:  npm run scan:secrets   (exit code 1 if anything is found)

import { execFileSync } from "node:child_process";

const PATTERNS: Array<[string, RegExp]> = [
  ["private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["OpenAI-style key", /\bsk-[A-Za-z0-9_-]{20,}/],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["GitHub token", /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{30,}/],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  // an env assignment of a key-like variable to a real-looking value
  ["key assignment", /\b[A-Z0-9_]*(API_KEY|SECRET|TOKEN|PASSWORD)\s*[=:]\s*["']?[A-Za-z0-9/+_-]{12,}/],
  ["Sarvam header with value", /api-subscription-key["']?\s*[:=]\s*["'][A-Za-z0-9_-]{12,}["']/],
];
// Known-safe test fixture strings.
const ALLOW = [/test-key-not-real/];

const git = (args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

const findings: string[] = [];
function check(where: string, text: string) {
  text.split("\n").forEach((lineText, i) => {
    if (ALLOW.some((a) => a.test(lineText))) return;
    for (const [name, re] of PATTERNS) if (re.test(lineText)) findings.push(`${where}:${i + 1}  ${name}`);
  });
}

// 1. Files that must never be tracked
for (const f of git(["ls-files"]).split("\n").filter(Boolean)) {
  if (/(^|\/)\.env($|\.(?!example$))|\.pem$|\.p12$|\.key$|id_rsa|\.sqlite$/.test(f)) findings.push(`${f}  tracked secret-like file`);
}
// 2. Every tracked file now
for (const f of git(["ls-files"]).split("\n").filter(Boolean)) {
  if (/\.(png|jpe?g|webm|mp3|ogg|wav|ico)$/i.test(f)) continue;
  try {
    check(f, git(["show", `HEAD:${f}`]));
  } catch {
    /* new file not yet committed: covered by the history pass after commit */
  }
}
// 3. Every added line in every commit, on every branch
check("history", git(["log", "--all", "-p", "--no-color", "--diff-filter=AM", "--format=commit %H"]).split("\n").filter((l) => l.startsWith("+") || l.startsWith("commit ")).join("\n"));

if (findings.length) {
  console.error("Possible secrets found:\n" + findings.join("\n"));
  process.exit(1);
}
console.log(`No secrets found in ${git(["ls-files"]).split("\n").filter(Boolean).length} tracked files or in history.`);
