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

import {
  FILE_ICON_THEME,
  FILE_ICON_THEME_COMMAND,
  FILE_ICON_THEME_LABEL,
} from "../../ui/files/fileKinds";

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

describe("the file icon theme the extension ships", () => {
  const themes = (
    JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
      contributes: {
        iconThemes: { id: string; label: string; path: string }[];
        commands: { command: string; title: string }[];
      };
    }
  ).contributes;
  const directory = resolve(root, "resources/icon-theme");
  /** A file icon theme, as far as it is read here. */
  interface IconTheme {
    information_for_contributors?: string[];
    fonts: { src: { path: string }[] }[];
    iconDefinitions: Record<string, { iconPath?: string }>;
    fileExtensions: Record<string, string>;
    light: { fileExtensions: Record<string, string> };
  }
  const read = (name: string): IconTheme =>
    JSON.parse(readFileSync(resolve(directory, name), "utf8")) as IconTheme;
  const seti = read("vs-seti-icon-theme.json");
  const ours = read("datalayer-seti-icon-theme.json");
  /** The extension of each kind and the name of its pictures. */
  const KINDS: Record<string, string> = {
    ipynb: "notebook",
    docs: "docs",
    deck: "deck",
    cells: "cells",
    board: "board",
  };

  it("is contributed under a plain name, with the command that selects it", () => {
    expect(themes.iconThemes).toEqual([
      {
        id: FILE_ICON_THEME,
        label: FILE_ICON_THEME_LABEL,
        path: "./resources/icon-theme/datalayer-seti-icon-theme.json",
      },
    ]);
    expect(FILE_ICON_THEME_LABEL).toBe("Datalayer (Seti)");
    expect(
      themes.commands.find((one) => one.command === FILE_ICON_THEME_COMMAND)
        ?.title,
    ).toBe("Use the Datalayer File Icons");
  });

  it("draws the five kinds in the one green, the notebook too", () => {
    for (const [extension, name] of Object.entries(KINDS)) {
      for (const theme of ["dark", "light"] as const) {
        const id =
          (theme === "dark" ? ours : ours.light).fileExtensions[extension] ??
          "";
        const path = ours.iconDefinitions[id]?.iconPath ?? "";
        expect(path).toBe(`../files/${name}-${theme}.svg`);
        const svg = readFileSync(resolve(directory, path), "utf8");
        const colors = [...svg.matchAll(/#[0-9a-fA-F]{6}\b/g)].map(
          (match) => match[0],
        );
        expect(colors, `${extension} ${theme}`).toEqual([GREEN[theme]]);
      }
    }
    // Every kind the extension edits is one of the five.
    expect(extensions.map((one) => one.slice(1)).sort()).toEqual(
      Object.keys(KINDS).sort(),
    );
  });

  it("is Seti for every other file: only the five kinds differ", () => {
    const without = (theme: IconTheme): IconTheme => {
      const copy = JSON.parse(JSON.stringify(theme)) as IconTheme;
      delete copy.information_for_contributors;
      for (const extension of Object.keys(KINDS)) {
        delete copy.fileExtensions[extension];
        delete copy.light.fileExtensions[extension];
      }
      for (const id of Object.keys(copy.iconDefinitions)) {
        if (id.startsWith("_datalayer_")) {
          delete copy.iconDefinitions[id];
        }
      }
      return copy;
    };
    expect(without(ours)).toEqual(without(seti));
    // Seti's font is the one carried, and its notice with it.
    expect(ours.fonts[0]?.src[0]?.path).toBe("./seti.woff");
    expect(
      readFileSync(resolve(directory, "seti.woff")).length,
    ).toBeGreaterThan(10000);
    const notice = readFileSync(resolve(directory, "NOTICE.md"), "utf8");
    expect(notice).toContain("Copyright (c) 2014 Jesse Weed");
    expect(notice).toContain("Microsoft Corporation");
  });
});
