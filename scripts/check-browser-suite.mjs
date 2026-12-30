#!/usr/bin/env node
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const suites = [
  ["generation-consent"], ["pasted-posting"], ["application-list"], ["letter-workflow"],
  ["source-picker"], ["preparation"], ["planning"], ["progress"], ["gmail"], ["submission"], ["submission", "--ai"],
];

async function check([name, ...args]) {
  const label = [name, ...args].join(" ");
  const script = fileURLToPath(new URL(`./check-${name}-browser.mjs`, import.meta.url));
  try {
    const { stdout, stderr } = await run(process.execPath, [script, ...args], {
      windowsHide: true, maxBuffer: 4 * 1024 * 1024,
    });
    const count = Number(stdout.match(/^PASS (\d+)\s*$/m)?.[1]);
    if (!count || !/^FAIL 0\s*$/m.test(stdout) || /^FAIL /m.test(stderr)) {
      throw new Error("Missing or failed check summary");
    }
    console.log(`PASS ${label} (${count})`);
    return count;
  } catch (error) {
    const details = error.stderr || error.message;
    console.error(`FAIL ${label}\n${details.slice(-1500)}`);
    return 0;
  }
}

const queue = [...suites];
const results = new Map();
async function worker() {
  while (queue.length) {
    const suite = queue.shift();
    results.set(suite, await check(suite));
  }
}
await Promise.all([worker(), worker()]);
const failed = suites.filter(suite => !results.get(suite));
const total = [...results.values()].reduce((sum, n) => sum + n, 0);
console.log(`Synthetic browser checks: ${total} passed, ${failed.length}/${suites.length} suites failed`);
for (const [name, ...args] of failed) {
  console.error([`node scripts/check-${name}-browser.mjs`, ...args].join(" "));
}
if (failed.length) process.exitCode = 1;
