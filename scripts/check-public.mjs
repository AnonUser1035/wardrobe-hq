// Fails if anything that will be published (git-tracked files, web/dist) contains
// secrets or personal data. Generic patterns always run; if private/denylist.txt exists
// (local only, never committed) every term in it is also searched for.
import { execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const targets = [];
const tracked = execSync("git ls-files -co --exclude-standard", { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
for (const f of tracked) targets.push(join(root, f));
const dist = join(root, "web/dist");
if (existsSync(dist)) {
  const walk = (d) => readdirSync(d).forEach((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : targets.push(join(d, n))));
  walk(dist);
}

const generic = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key"],
  [/"type"\s*:\s*"service_account"/, "service account JSON"],
  [/AIza[0-9A-Za-z_-]{35}/, "Google API key"],
  [/ya29\.[0-9A-Za-z_-]{20,}/, "Google access token"],
  [/eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/, "JWT"],
];
const distOnly = [
  [/mock-owner-token|mock-client-id|localhost:8787/, "mock/test configuration in the production bundle"],
  [/\b[A-Za-z0-9._%+-]+@(?!example\.test\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/, "email address"],
];
const denyFile = join(root, "private/denylist.txt");
const deny = existsSync(denyFile) ? readFileSync(denyFile, "utf8").split("\n").map((s) => s.trim()).filter((s) => s.length >= 6) : [];
const skip = new Set(["scripts/check-public.mjs", "package-lock.json"]);

let problems = 0;
for (const file of targets) {
  const rel = file.slice(root.length);
  if (skip.has(rel) || /\.(png|ico|zip)$/.test(rel) || !existsSync(file)) continue;
  const text = readFileSync(file, "utf8");
  const lower = text.toLowerCase();
  const rules = rel.startsWith("web/dist/") ? [...generic, ...distOnly] : generic;
  for (const [re, what] of rules) {
    if (rel.startsWith("web/dist/") && what === "email address" && /accounts\.google\.com/.test(text) && !re.test(text.replace(/[\w.+-]+@(gmail|googlemail)\.com/g, ""))) continue;
    const m = re.exec(text);
    if (m) {
      problems++;
      console.error(`✗ ${rel}: ${what} (${m[0].slice(0, 24)}…)`);
    }
  }
  for (const term of deny) {
    if (lower.includes(term.toLowerCase())) {
      problems++;
      console.error(`✗ ${rel}: contains a private term from private/denylist.txt`);
      break;
    }
  }
}
console.log(`${problems ? "FAILED" : "OK"}: scanned ${targets.length} files${deny.length ? ` against ${deny.length} private terms` : " (no private/denylist.txt, generic checks only)"}.`);
process.exit(problems ? 1 : 0);
