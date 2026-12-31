/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * *Open … with its Agent*: every custom editor of the extension has the
 * action in its title bar, all with the one robot icon; and the servers
 * the four kinds of file are opened on (`serverKinds`).
 */

import { readFileSync } from "fs";
import { resolve } from "path";
import { describe, expect, it } from "vitest";

import {
  AGENT_ACTION_ICON,
  AGENT_ACTIONS,
  BOARDS_SERVER,
  CELLS_SERVER,
  DECKS_SERVER,
  DOCS_SERVER,
  folderEnvironmentOf,
  NOTEBOOK_AGENT_COMMAND,
  SERVER_KINDS,
  serverArgumentsOf,
  serverIdOfFile,
  stateDirectoryOf,
  stateVariableOf,
} from "../../services/artifactServers/serverKinds";

interface Menu {
  command: string;
  when?: string;
  group?: string;
}

const manifest = JSON.parse(
  readFileSync(resolve(__dirname, "../../../package.json"), "utf8"),
) as {
  contributes: {
    customEditors: { viewType: string }[];
    commands: { command: string; title: string; icon?: unknown }[];
    menus: Record<string, Menu[]>;
    configuration: {
      properties: Record<string, { type: string; default: unknown }>;
    };
  };
};
const { contributes } = manifest;

/**
 * The entries of one of the manifest's menus.
 *
 * @param name - The menu.
 *
 * @returns Its entries, none when the manifest has no such menu.
 */
const menuOf = (name: string): Menu[] => contributes.menus[name] ?? [];

describe("Open … with its Agent in the editors' title bars", () => {
  const viewTypes = contributes.customEditors.map((editor) => editor.viewType);

  it("is known for every custom editor the extension declares", () => {
    expect(viewTypes).toEqual([
      "datalayer.jupyter-notebook",
      "datalayer.lexical-editor",
      "datalayer.deck-editor",
      "datalayer.cells-editor",
      "datalayer.board-editor",
    ]);
    expect(AGENT_ACTIONS.map((action) => action.viewType).sort()).toEqual(
      [...viewTypes].sort(),
    );
  });

  it("is in each editor's title bar, once, with the robot", () => {
    for (const viewType of viewTypes) {
      const action = AGENT_ACTIONS.find((one) => one.viewType === viewType);
      const entries = menuOf("editor/title").filter(
        (entry) => entry.when === `activeCustomEditorId == ${viewType}`,
      );
      expect(
        entries.map((entry) => entry.command),
        viewType,
      ).toEqual([action?.command]);
      expect(entries[0]?.group, viewType).toBe("navigation@3");
      const command = contributes.commands.find(
        (one) => one.command === action?.command,
      );
      expect(command?.icon, viewType).toBe(AGENT_ACTION_ICON);
      expect(command?.title, viewType).toMatch(/^Open the \w+ with its Agent$/);
    }
  });

  it("is the only use of the robot, and no agent action has another icon", () => {
    const robots = contributes.commands
      .filter((command) => command.icon === AGENT_ACTION_ICON)
      .map((command) => command.command)
      .sort();
    expect(robots).toEqual(
      AGENT_ACTIONS.map((action) => action.command).sort(),
    );
    expect(AGENT_ACTION_ICON).toBe("$(robot)");
  });

  it("leaves the notebook one way to its agent, the Datalayer Chat", () => {
    const chat = menuOf("editor/title").find(
      (entry) => entry.command === "datalayer.agentChat.focus",
    );
    expect(chat?.when).toBe(
      "activeCustomEditorId != datalayer.jupyter-notebook",
    );
    expect(NOTEBOOK_AGENT_COMMAND).toBe("datalayer.notebook.openWithAgent");
  });

  it("is in the Explorer menu of each kind of file a server serves", () => {
    for (const kind of SERVER_KINDS) {
      expect(
        menuOf("explorer/context").find(
          (entry) => entry.command === kind.agentCommand,
        )?.when,
      ).toBe(`resourceExtname == ${kind.file.extension}`);
    }
  });
});

describe("the servers a file is opened with its agent on", () => {
  it("are one per kind of file, each with its setting", () => {
    expect(SERVER_KINDS.map((kind) => [kind.key, kind.file.extension])).toEqual(
      [
        ["decks", ".deck"],
        ["docs", ".docs"],
        ["cells", ".cells"],
        ["boards", ".board"],
      ],
    );
    for (const kind of SERVER_KINDS) {
      expect(kind.command).toBe(kind.key);
      expect(
        contributes.configuration.properties[`datalayer.${kind.key}.path`],
      ).toMatchObject({ type: "string", default: "" });
    }
  });

  it("are started on the folder, the place their files are kept", () => {
    expect(serverArgumentsOf(BOARDS_SERVER, 4321, "/work")).toEqual([
      "server",
      "--host",
      "127.0.0.1",
      "--port",
      "4321",
      "--no-open",
      "--boards-dir",
      "/work",
    ]);
    expect(serverArgumentsOf(DECKS_SERVER, 4321, "/work").slice(-2)).toEqual([
      "--decks-dir",
      "/work",
    ]);
  });

  it("show a file at its page on the server", () => {
    const origin = "http://127.0.0.1:4321";
    expect(DECKS_SERVER.pageUrl(origin, "talks/q3")).toBe(
      `${origin}/decks/talks/q3`,
    );
    expect(DOCS_SERVER.pageUrl(origin, "notes")).toBe(
      `${origin}/documents/notes`,
    );
    expect(CELLS_SERVER.pageUrl(origin, "budget")).toBe(
      `${origin}/cells/budget`,
    );
    expect(BOARDS_SERVER.pageUrl(`${origin}/`, "plan")).toBe(
      `${origin}/boards/plan`,
    );
    expect(BOARDS_SERVER.pageUrl(origin)).toBe(`${origin}/`);
    expect(() => BOARDS_SERVER.pageUrl(origin, "../etc")).toThrow(
      /is not a board's id/,
    );
  });

  it("know a file by its name at the folder's root, collection/name one folder down", () => {
    expect(serverIdOfFile("/work", "/work/q3.deck", ".deck")).toBe("q3");
    expect(
      serverIdOfFile("/work/", "/work/talks/q3-review.deck", ".deck"),
    ).toBe("talks/q3-review");
    expect(
      serverIdOfFile("C:\\work", "C:\\work\\plans\\q3.board", ".board"),
    ).toBe("plans/q3");
  });

  it("know none for a file the server does not serve", () => {
    expect(
      serverIdOfFile("/work", "/elsewhere/q3.deck", ".deck"),
    ).toBeUndefined();
    expect(
      serverIdOfFile("/work", "/work/a/b/q3.deck", ".deck"),
    ).toBeUndefined();
    expect(
      serverIdOfFile("/work", "/work/Q3 Review.board", ".board"),
    ).toBeUndefined();
    expect(serverIdOfFile("/work", "/work/q3.yaml", ".deck")).toBeUndefined();
    expect(
      serverIdOfFile("/work", "/workshop/q3.deck", ".deck"),
    ).toBeUndefined();
  });

  it("refuse a command that is absent, unanswered or too old, in a sentence", () => {
    expect(BOARDS_SERVER.detection(null)).toMatchObject({
      ok: false,
      reason: "absent",
      sentence: expect.stringContaining("uv tool install datalayer_boards"),
    });
    expect(
      BOARDS_SERVER.detection({
        path: "/bin/boards",
        versionOutput: null,
        failure: "boom",
      }),
    ).toMatchObject({ ok: false, reason: "unanswered" });
    expect(
      BOARDS_SERVER.detection({
        path: "/bin/boards",
        versionOutput: "Datalayer Boards 1.0.5",
      }),
    ).toMatchObject({
      ok: false,
      reason: "too-old",
      sentence: expect.stringContaining("out of your folder"),
    });
    expect(
      BOARDS_SERVER.detection({
        path: "/bin/boards",
        versionOutput: "Datalayer Boards 1.0.6",
      }),
    ).toEqual({ ok: true, path: "/bin/boards", version: "1.0.6" });
    // The decks server too: older than the first that takes a state directory.
    expect(
      DECKS_SERVER.detection({
        path: "/bin/decks",
        versionOutput: "Datalayer Decks 1.0.52",
      }),
    ).toMatchObject({
      ok: false,
      reason: "too-old",
      sentence: expect.stringContaining("1.0.53 or later"),
    });
    expect(
      DECKS_SERVER.detection({
        path: "/bin/decks",
        versionOutput: "Datalayer Decks 1.0.53",
      }),
    ).toMatchObject({ ok: true, version: "1.0.53" });
  });

  it("keep their state under the extension's storage, never in the folder", () => {
    const host = { PATH: "/bin", HOME: "/home/ada" };
    for (const kind of SERVER_KINDS) {
      const variable = `DATALAYER_${kind.key.toUpperCase()}_STATE_DIR`;
      expect(stateVariableOf(kind)).toBe(variable);
      const state = stateDirectoryOf("/storage", kind, "/work");
      expect(state).toMatch(
        new RegExp(`^/storage/servers/${kind.key}/[0-9a-f]{16}$`),
      );
      // One per folder, and the same at each start.
      expect(stateDirectoryOf("/storage", kind, "/work")).toBe(state);
      expect(stateDirectoryOf("/storage", kind, "/other")).not.toBe(state);
      expect(state.startsWith("/work")).toBe(false);
      const environment = folderEnvironmentOf(kind, host, "/storage", "/work");
      expect(environment[variable]).toBe(state);
      expect(environment).toMatchObject(kind.environment(host));
    }
    // Two kinds on one folder keep their state apart.
    expect(stateDirectoryOf("/storage", DECKS_SERVER, "/work")).not.toBe(
      stateDirectoryOf("/storage", BOARDS_SERVER, "/work"),
    );
  });

  it("read /config, refused when it names no MCP server", () => {
    expect(
      CELLS_SERVER.configOf({
        mcp_server: { url: "/mcp", name: "cells", tools: ["read_file"] },
        sandbox: true,
      }),
    ).toEqual({
      mcpServer: {
        url: "/mcp",
        name: "cells",
        tools: ["read_file"],
        toolsets: [],
      },
      sandbox: true,
      aiInferenceUrl: null,
    });
    expect(() => DOCS_SERVER.configOf({})).toThrow(/names no MCP server/);
  });
});
