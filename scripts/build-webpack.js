/*
 * Copyright (c) 2021-2023 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Build every webpack config in its own child process.
 *
 * Why this exists: `webpack.config.js` exports an array of configs
 * (the extension and one per webview). Webpack's MultiCompiler keeps *every* config's
 * compilation — module graphs, emitted assets and (in production) their
 * `hidden-source-map` files — resident in memory until the whole array
 * finishes. Since the `agentChat` webview now bundles `@datalayer/agent-runtimes`
 * (a ~16 MiB tree pulling in excalidraw, jupyter-react, the AI SDKs, mcp-ui,
 * etc.), the combined peak blew past the Node heap and OOM'd even at
 * `--max-old-space-size=12288`.
 *
 * Running each config as a separate `webpack --config-name <name>` process
 * means the OS reclaims all memory between configs, so peak usage is bounded
 * by the single largest bundle instead of the sum of all of them.
 *
 * Any CLI flags passed to this script (e.g. `--mode production
 * --devtool hidden-source-map`) are forwarded to every webpack invocation,
 * but `--configs a,b`, which builds only the named configs (the extension
 * host's tests need `extension` alone).
 *
 * `WEBPACK_JOBS` (default 1) is how many configs are built at once. One at a
 * time is the choice for a developer's machine, where memory is the limit; a
 * CI runner builds several, the heaviest first, and prints each one's output
 * when it ends. The bundles are the same either way: each config is its own
 * process and writes its own files.
 */

"use strict";

const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

// Config names must match the `name` field of each config in webpack.config.js.
// Order matters only for readable logs; each build is independent.
const CONFIG_NAMES = [
  "extension",
  "webview",
  "lexical",
  "showcase",
  "home",
  "snapshot",
  "profile",
  "share",
  "deckEditor",
  "cellsEditor",
  "datasource",
  "datasource-edit",
  "agentChat",
];

// Per-process heap. Building one config at a time means peak memory is bounded
// by the single largest bundle (currently the extension + agentChat, which pull
// in `@datalayer/core` / `@datalayer/agent-runtimes`). 12 GiB gives comfortable
// headroom for those while staying well under typical dev-machine RAM. Override
// via WEBPACK_HEAP_MB if a future bundle needs more.
const HEAP_MB = process.env.WEBPACK_HEAP_MB || "12288";

// The configs that take the longest, longest first: started first when several
// are built at once, so the total is the longest one's time, not a late start's.
const HEAVIEST_FIRST = ["agentChat", "lexical", "deckEditor", "webview"];

// The two that hold 6 to 8 GiB each when all of their work is to do: never
// both at once then (a runner has 16 GiB, and built them 2.4 times slower
// together). With a cache to read back (WEBPACK_CACHE_DIR, see
// webpack.config.js) each holds half of it, and they are built together.
const ONE_AT_A_TIME = ["agentChat", "lexical"];

const JOBS = Number(process.env.WEBPACK_JOBS || "1");
if (!Number.isInteger(JOBS) || JOBS < 1) {
  console.error(
    `WEBPACK_JOBS takes a whole number from 1; got "${process.env.WEBPACK_JOBS}".`,
  );
  process.exit(1);
}

const passthroughArgs = [];
let onlyConfigs = null;
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === "--configs") {
    onlyConfigs = (process.argv[++i] || "").split(",").filter(Boolean);
  } else {
    passthroughArgs.push(process.argv[i]);
  }
}

if (onlyConfigs) {
  const unknown = onlyConfigs.filter((name) => !CONFIG_NAMES.includes(name));
  if (unknown.length > 0 || onlyConfigs.length === 0) {
    console.error(
      `--configs takes names among ${CONFIG_NAMES.join(
        ", ",
      )}; got "${unknown.join(", ")}".`,
    );
    process.exit(1);
  }
}

const selected = CONFIG_NAMES.filter(
  (name) => !onlyConfigs || onlyConfigs.includes(name),
);
const queue =
  JOBS > 1
    ? [
        ...HEAVIEST_FIRST.filter((name) => selected.includes(name)),
        ...selected.filter((name) => !HEAVIEST_FIRST.includes(name)),
      ]
    : [...selected];

// Resolve the webpack-cli entry via Node's resolver so this works regardless
// of where node_modules is hoisted (monorepo root vs. local). We run it with
// `node` directly so the `--max-old-space-size` flag in NODE_OPTIONS applies.
const webpackCli = require.resolve("webpack-cli/bin/cli.js");

// Strip any inherited `--max-old-space-size` (the dev shell commonly exports
// one, e.g. 8192) so our per-process heap wins — otherwise the inherited
// value, appearing later on the V8 command line, would take precedence.
const inheritedOptions = (process.env.NODE_OPTIONS || "")
  .replace(/--max-old-space-size=\d+/g, "")
  .trim();
const nodeOptions =
  `--max-old-space-size=${HEAP_MB} ${inheritedOptions}`.trim();

/**
 * The most memory a process held, in MiB (Linux only; undefined elsewhere or
 * once the process is gone).
 */
function peakMemoryMb(pid) {
  try {
    const status = fs.readFileSync(`/proc/${pid}/status`, "utf8");
    const match = /VmHWM:\s+(\d+) kB/.exec(status);
    return match ? Math.round(Number(match[1]) / 1024) : undefined;
  } catch {
    return undefined;
  }
}

const running = new Set();
const report = [];
let failed = false;

function build(name) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const title = `\n> webpack --config-name ${name} ${passthroughArgs.join(
      " ",
    )}\n`;
    // One at a time, a build writes straight to the terminal; several at once
    // would interleave, so each one's output is kept and printed when it ends.
    const inherit = JOBS === 1;
    if (inherit) {
      console.log(title);
    }

    const child = spawn(
      process.execPath,
      [webpackCli, "--config-name", name, ...passthroughArgs],
      {
        stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"],
        cwd: path.join(__dirname, ".."),
        env: {
          ...process.env,
          NODE_OPTIONS: nodeOptions,
          // Piped output keeps its colours.
          ...(inherit ? {} : { FORCE_COLOR: process.env.FORCE_COLOR ?? "1" }),
        },
      },
    );
    running.add(child);

    const output = [];
    if (!inherit) {
      child.stdout.on("data", (chunk) => output.push(chunk));
      child.stderr.on("data", (chunk) => output.push(chunk));
    }

    let peakMb;
    const memoryPoll = setInterval(() => {
      peakMb = peakMemoryMb(child.pid) ?? peakMb;
    }, 1000);

    const finish = (status, signal) => {
      clearInterval(memoryPoll);
      running.delete(child);
      if (!inherit) {
        console.log(title);
        process.stdout.write(Buffer.concat(output));
      }
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      report.push({ name, seconds, peakMb });
      if (status !== 0 && !failed) {
        failed = true;
        const reason = signal != null ? `signal ${signal}` : `exit ${status}`;
        console.error(`\nwebpack config "${name}" failed (${reason}).`);
        for (const other of running) {
          other.kill();
        }
        process.exitCode = status || 1;
      }
      resolve();
    };

    child.on("error", (error) => {
      output.push(Buffer.from(`${error.stack || error}\n`));
      finish(1, null);
    });
    child.on("close", finish);
  });
}

/** Whether a config has a cache to read back. */
function hasCache(name) {
  return (
    !!process.env.WEBPACK_CACHE_DIR &&
    fs.existsSync(path.resolve(process.env.WEBPACK_CACHE_DIR, name))
  );
}

/** Whether a config must wait for the other heavy one to end. */
function waitsItsTurn(name) {
  return ONE_AT_A_TIME.includes(name) && !ONE_AT_A_TIME.every(hasCache);
}

// The heavy build running, when the heavy ones take turns.
let turn = null;

async function worker() {
  while (queue.length > 0 && !failed) {
    const index = queue.findIndex((name) => !(turn && waitsItsTurn(name)));
    if (index === -1) {
      await turn;
      continue;
    }
    const [name] = queue.splice(index, 1);
    if (waitsItsTurn(name)) {
      turn = build(name);
      await turn;
      turn = null;
    } else {
      await build(name);
    }
  }
}

async function main() {
  const startedAt = Date.now();
  await Promise.all(
    Array.from({ length: Math.min(JOBS, queue.length) }, worker),
  );

  console.log("\nwebpack configs:");
  for (const { name, seconds, peakMb } of report) {
    const memory = peakMb === undefined ? "" : `, ${peakMb} MiB at most`;
    console.log(`  ${name}: ${seconds} s${memory}`);
  }
  const total = Math.round((Date.now() - startedAt) / 1000);
  console.log(`  total: ${total} s, ${JOBS} at a time`);

  if (report.length !== selected.length && !failed) {
    console.error(
      `\n${report.length} of ${selected.length} webpack configs were built.`,
    );
    process.exitCode = 1;
  } else if (!failed) {
    console.log("\nAll webpack configs built successfully.");
  }
}

main();
