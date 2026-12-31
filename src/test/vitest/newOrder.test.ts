/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The one order of everything *New* creates: Document, Notebook,
 * Spreadsheet, Deck, Board, as the Spaces sidebar of the web application
 * lists them. Every menu of the manifest that offers them, and the Home
 * page's *New* button, follow `NEW_ARTIFACTS`.
 */

import { readFileSync } from "fs";
import { resolve } from "path";
import { describe, expect, it } from "vitest";

import { NEW_ARTIFACTS } from "../../ui/files/fileKinds";
import { HOME_ARTIFACTS } from "../../ui/home/homeSnapshot";

interface Menu {
  command: string;
  when?: string;
  group?: string;
}

const manifest = JSON.parse(
  readFileSync(resolve(__dirname, "../../../package.json"), "utf8"),
) as {
  contributes: {
    commands: { command: string; title: string }[];
    menus: Record<string, Menu[]>;
  };
};

const LOCAL = NEW_ARTIFACTS.map((one) => one.local);
const REMOTE = NEW_ARTIFACTS.map((one) => one.remote);

/** The item kinds of a space, as the tree names them. */
const ITEMS = ["notebook", "document", "deck", "spreadsheet", "board"];

/**
 * The *New* entries of a menu, by where they are shown (`when`) and in
 * which group, each list in the order VS Code draws it: by the number
 * after `@`.
 */
function newEntriesOf(
  menu: string,
  commands: readonly string[],
): Map<string, string[]> {
  const places = new Map<string, { command: string; at: number }[]>();
  for (const entry of manifest.contributes.menus[menu] ?? []) {
    if (!commands.includes(entry.command)) {
      continue;
    }
    const [group = "", at] = (entry.group ?? "").split("@");
    // A group with no number is sorted by title: never the one order.
    expect(at, `${menu} ${entry.command} ${entry.group}`).toMatch(/^\d+$/);
    const place = `${entry.when ?? ""} | ${group}`;
    places.set(place, [
      ...(places.get(place) ?? []),
      { command: entry.command, at: Number(at) },
    ]);
  }
  const ordered = new Map<string, string[]>();
  for (const [place, entries] of places) {
    // No two entries of a place share a number.
    expect(new Set(entries.map((one) => one.at)).size, place).toBe(
      entries.length,
    );
    ordered.set(
      place,
      [...entries].sort((a, b) => a.at - b.at).map((one) => one.command),
    );
  }
  return ordered;
}

describe("what New creates", () => {
  it("is Document, Notebook, Spreadsheet, Deck, Board", () => {
    expect(NEW_ARTIFACTS.map((one) => one.artifact)).toEqual([
      "document",
      "notebook",
      "spreadsheet",
      "deck",
      "board",
    ]);
    const titles = new Map(
      manifest.contributes.commands.map((one) => [one.command, one.title]),
    );
    expect(LOCAL.map((command) => titles.get(command))).toEqual([
      "New Document",
      "New Notebook…",
      "New Spreadsheet",
      "New Deck",
      "New Board",
    ]);
    expect(REMOTE.map((command) => titles.get(command))).toEqual([
      "New Document in a Space…",
      "New Notebook in a Space…",
      "New Spreadsheet in a Space…",
      "New Deck in a Space…",
      "New Board in a Space…",
    ]);
  });

  it("is listed in that order on the Home page", () => {
    expect(HOME_ARTIFACTS.map((one) => one.command)).toEqual(LOCAL);
  });

  it("is listed in that order in the Explorer's menu, all five", () => {
    const places = newEntriesOf("explorer/context", LOCAL);
    expect([...places.values()]).toEqual([LOCAL]);
  });

  it("is listed in that order in every menu of the Spaces, all five", () => {
    const places = newEntriesOf("view/item/context", REMOTE);
    // On an item, on a space (its menu and its row), on the Spaces row.
    expect(places.size).toBe(4);
    for (const [place, commands] of places) {
      expect(commands, place).toEqual(REMOTE);
    }
    const whens = [...places.keys()].join("\n");
    // A right click on any item of a space, a board too, offers the five.
    for (const item of ITEMS) {
      expect(whens).toContain(`viewItem == ${item}`);
    }
    expect(whens).toContain("viewItem == space | 1_create");
    expect(whens).toContain("viewItem == space | inline");
    expect(whens).toContain("viewItem == home-spaces");
  });

  it("keeps that order wherever else a menu offers some of them", () => {
    for (const menu of Object.keys(manifest.contributes.menus)) {
      for (const all of [LOCAL, REMOTE]) {
        for (const [place, commands] of newEntriesOf(menu, all)) {
          expect(commands, `${menu} ${place}`).toEqual(
            all.filter((command) => commands.includes(command)),
          );
        }
      }
    }
  });
});
