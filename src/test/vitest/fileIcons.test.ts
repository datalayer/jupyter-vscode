/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The icon of each kind of file the extension has an editor for, in the
 * Explorer and on its tab: one green for all (a lighter one on a light
 * theme), the notebook's too.
 */

import { readFileSync } from "fs";
import { resolve } from "path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../../..");
const manifest = JSON.parse(
  readFileSync(resolve(root, "package.json"), "utf8"),
) as {
  contributes: {
    customEditors: { selector: { filenamePattern: string }[] }[];
    languages: {
      id: string;
      extensions?: string[];
      icon?: { light: string; dark: string };
    }[];
  };
};

/** The one green of the file icons, by theme. */
const GREEN = { dark: "#2ECC71", light: "#1ABC9C" } as const;

/** The extensions the custom editors open: `.ipynb`, `.docs`, `.deck`, `.cells`, `.board`. */
const extensions = manifest.contributes.customEditors.flatMap((editor) =>
  editor.selector.map((one) => one.filenamePattern.replace(/^\*/, "")),
);

describe("the file icons of the kinds the extension edits", () => {
  it("are known for the five kinds", () => {
    expect([...extensions].sort()).toEqual(
      [".board", ".cells", ".deck", ".docs", ".ipynb"].sort(),
    );
  });

  it("are drawn in the one green, whatever the kind", () => {
    for (const extension of extensions) {
      const language = manifest.contributes.languages.find((one) =>
        one.extensions?.includes(extension),
      );
      expect(language?.icon, extension).toBeDefined();
      for (const theme of ["dark", "light"] as const) {
        const svg = readFileSync(
          resolve(root, language?.icon?.[theme] ?? ""),
          "utf8",
        );
        const colors = [...svg.matchAll(/#[0-9a-fA-F]{6}\b/g)].map(
          (match) => match[0],
        );
        expect(colors, `${extension} ${theme}`).toEqual([GREEN[theme]]);
      }
    }
  });

  it("give the notebook's to VS Code's own notebook language", () => {
    expect(
      manifest.contributes.languages.find((one) => one.id === "jupyter")?.icon,
    ).toEqual({
      light: "./resources/files/notebook-light.svg",
      dark: "./resources/files/notebook-dark.svg",
    });
  });
});
