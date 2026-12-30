#!/usr/bin/env node
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const failures = [];
async function run(label, executable, args) {
  console.log(`[start] ${label}`);
  const code = await new Promise(resolve => {
    const child = spawn(executable, args, { cwd: root, windowsHide: true, stdio: "inherit" });
    child.on("error", error => { console.error(error.message); resolve(1); });
    child.on("close", status => resolve(status ?? 1));
  });
  console.log(`[${code ? "failed" : "passed"}] ${label}`);
  if (code) failures.push(label);
}
const frontend = (name, ...args) => run(name, "docker", ["compose", "exec", "-T", "frontend", ...args]);
async function checkCode() {
  await frontend("unit tests", "sh", "-c", "node --experimental-strip-types --conditions=react-server --test tests/*.test.mjs");
  await frontend("lint", "npm", "run", "lint");
  await frontend("typecheck", "npm", "run", "typecheck");
}
async function checkBrowser() {
  try {
    const response = await fetch("http://localhost:3000/", { signal: AbortSignal.timeout(20000), redirect: "manual" });
    await response.body?.cancel();
    if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    console.error("Local frontend unavailable:", error.message);
    failures.push("browser readiness");
    return;
  }
  await run("browser suite", process.execPath, ["scripts/check-browser-suite.mjs"]);
}

await Promise.all([checkCode(), checkBrowser()]);
if (failures.length) {
  console.error("Failed:", failures.join(", "));
  process.exitCode = 1;
} else {
  console.log("All frontend and synthetic browser checks passed.");
}
