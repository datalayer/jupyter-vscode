/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Prints the part of the `node_modules` cache key that says when an install
 * would no longer give the same tree.
 *
 * The repository has no lockfile: every install takes the newest versions the
 * ranges of `package.json` allow. A cached `node_modules` is the same tree as
 * a fresh install only while nothing newer was published, so the key holds:
 *
 * - the published versions of every `@datalayer/*` dependency (our own
 *   packages, released several times a day, which a build must take at their
 *   newest),
 * - the day (rolling at 03:00 UTC, when the scheduled run installs afresh),
 *   which bounds how long a third-party release can go unseen,
 * - Node's module ABI, for the native add-ons.
 *
 * `package.json` and `.npmrc` are hashed by the caller (`hashFiles`).
 *
 * Usage: node .github/scripts/deps-key.mjs [--names]
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const REGISTRY = "https://registry.npmjs.org";
const ATTEMPTS = 3;
const DAY_ROLLS_AT_UTC_HOUR = 3;

const manifest = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
);

const ownPackages = Object.keys({
  ...manifest.dependencies,
  ...manifest.devDependencies,
  ...manifest.optionalDependencies,
})
  .filter((name) => name.startsWith("@datalayer/"))
  .sort();

async function publishedVersions(name) {
  const url = `${REGISTRY}/${name.replace("/", "%2f")}`;
  let lastError;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const response = await fetch(url, {
        // The abbreviated document: versions and dist-tags only.
        headers: { accept: "application/vnd.npm.install-v1+json" },
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }
      const document = await response.json();
      return {
        name,
        tags: document["dist-tags"],
        versions: Object.keys(document.versions).sort(),
      };
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`The registry did not answer for ${name}: ${lastError}`);
}

// `--names` prints the packages the key follows, for `npm update`.
if (process.argv.includes("--names")) {
  process.stdout.write(`${ownPackages.join(" ")}\n`);
  process.exit(0);
}

const published = await Promise.all(ownPackages.map(publishedVersions));

const fingerprint = createHash("sha256")
  .update(JSON.stringify(published))
  .digest("hex")
  .slice(0, 16);

const day = new Date(Date.now() - DAY_ROLLS_AT_UTC_HOUR * 3600 * 1000)
  .toISOString()
  .slice(0, 10);

// The versions of our own packages last: what comes before them names the
// trees that differ by those versions alone.
process.stdout.write(`abi${process.versions.modules}-${day}-${fingerprint}\n`);
