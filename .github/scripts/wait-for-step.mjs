/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Waits until a step of another job of this workflow run has succeeded.
 *
 * A job that `needs` another starts when that one has ended: its runner is
 * asked for then, and its own set-up comes after. A job that waits with this
 * script instead starts with the run, sets itself up meanwhile, and goes on
 * as soon as the step it waits for is done.
 *
 * It fails, at once, when the job it waits for has failed, was cancelled or
 * has skipped the step, and after 30 minutes.
 *
 * Usage: node .github/scripts/wait-for-step.mjs "<job name>" "<step name>"
 * Environment: GITHUB_TOKEN (actions: read), and the runner's GITHUB_API_URL,
 * GITHUB_REPOSITORY, GITHUB_RUN_ID and GITHUB_RUN_ATTEMPT.
 */

const [jobName, stepName] = process.argv.slice(2);
if (!jobName || !stepName) {
  console.error('Usage: wait-for-step.mjs "<job name>" "<step name>"');
  process.exit(1);
}

const required = [
  "GITHUB_TOKEN",
  "GITHUB_API_URL",
  "GITHUB_REPOSITORY",
  "GITHUB_RUN_ID",
  "GITHUB_RUN_ATTEMPT",
];
const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Not set: ${missing.join(", ")}.`);
  process.exit(1);
}

const {
  GITHUB_TOKEN,
  GITHUB_API_URL,
  GITHUB_REPOSITORY,
  GITHUB_RUN_ID,
  GITHUB_RUN_ATTEMPT,
} = process.env;

const JOBS_URL = `${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}/attempts/${GITHUB_RUN_ATTEMPT}/jobs?per_page=100`;
const EVERY_MS = 5000;
const AT_MOST_MS = 30 * 60 * 1000;
// A request that fails is asked again at the next turn, this many times in a row.
const FAILURES_IN_A_ROW = 6;

async function jobs() {
  const response = await fetch(JOBS_URL, {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${GITHUB_TOKEN}`,
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`);
  }
  return (await response.json()).jobs;
}

const startedAt = Date.now();
let failures = 0;

for (;;) {
  let job;
  try {
    job = (await jobs()).find((one) => one.name === jobName);
    failures = 0;
  } catch (error) {
    failures += 1;
    if (failures >= FAILURES_IN_A_ROW) {
      console.error(`The jobs of this run could not be read: ${error}`);
      process.exit(1);
    }
  }

  const step = job?.steps?.find((one) => one.name === stepName);
  if (step?.status === "completed") {
    if (step.conclusion === "success") {
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      console.log(`"${stepName}" of "${jobName}" is done (${seconds} s).`);
      process.exit(0);
    }
    console.error(`"${stepName}" of "${jobName}" ended ${step.conclusion}.`);
    process.exit(1);
  }
  if (job?.status === "completed") {
    console.error(
      `"${jobName}" ended ${job.conclusion} without "${stepName}" done.`,
    );
    process.exit(1);
  }
  if (Date.now() - startedAt > AT_MOST_MS) {
    console.error(
      `"${stepName}" of "${jobName}" is not done after 30 minutes.`,
    );
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, EVERY_MS));
}
