/// <reference types="vitest/globals" />

/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative, resolve } from "path";

/**
 * A webview's bundle may run after the page is parsed: one that imports a
 * WebAssembly module (the CRDT of the notebook model, of a room) is an async
 * module, evaluated once the WebAssembly is there. `DOMContentLoaded` has
 * been fired by then, and a page drawn from its listener stays blank, with
 * no error. Every webview draws when its module runs.
 */

const WEBVIEW = resolve(__dirname, "..");

/**
 * The source files of the webviews, tests and mocks left out.
 *
 * @param dir - The folder read, with its sub-folders.
 *
 * @returns The paths of its `.ts` and `.tsx` files.
 */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === "test" || name === "__mocks__" ? [] : sources(path);
    }
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("webview entries", () => {
  it("never wait for DOMContentLoaded to draw", () => {
    const waiting = sources(WEBVIEW)
      .filter((path) =>
        /addEventListener\(\s*["']DOMContentLoaded/.test(
          readFileSync(path, "utf8"),
        ),
      )
      .map((path) => relative(WEBVIEW, path));
    expect(waiting).toEqual([]);
  });

  it("the notebook draws in its container when its module runs", () => {
    const source = readFileSync(
      join(WEBVIEW, "notebook", "NotebookEditor.tsx"),
      "utf8",
    );
    expect(source).toMatch(
      /const container = document\.getElementById\("notebook-editor"\);/,
    );
    expect(source).toMatch(/\ncreateRoot\(container\)\.render\(/);
  });
});
