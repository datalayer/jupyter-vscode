/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Home page's agents and sessions as the host reads them: every list at
 * once, each one request (the runtimes, the sessions on Datalayer and on
 * each local runtime, the person's agents); a list refused leaves the
 * others listed, its sentence said; signed out, Datalayer is not asked; each
 * session carries what the web's table says of it; the person's agents
 * refused said unread, never empty; Audits and Edit open only an agent of
 * the person's last listed, on Datalayer, and say when VS Code did not.
 */

import type { RuntimeDTO } from "@datalayer/agent-runtimes/lib/models/RuntimeDTO";
import {
  type ListedSession,
  listedSessionOf,
  type SessionPlace,
} from "@datalayer/agent-runtimes/lib/portable/sessionList";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { openExternal } = vi.hoisted(() => ({
  openExternal: vi.fn(async (_uri: unknown) => true),
}));

vi.mock("vscode", () => ({
  env: { openExternal },
  Uri: { parse: (url: string) => ({ toString: () => url }) },
  commands: { executeCommand: vi.fn() },
  window: { showWarningMessage: vi.fn(), withProgress: vi.fn() },
  ProgressLocation: { Notification: 15 },
}));

vi.mock("../../src/commands/sessions", () => ({
  openSessionInChat: vi.fn(),
}));

import {
  AgentsHome,
  type AgentsHomeServices,
} from "../../src/commands/agentsHome";

const APP = "01ABC0DEF0GHJ0KMN0PQR0ST01";
const RUNNING = "01KRUNNING0000000000000000";

const runtime = (raw: Record<string, unknown>): RuntimeDTO =>
  ({ rawData: () => raw }) as unknown as RuntimeDTO;

const listed = (over: Record<string, unknown> = {}): ListedSession =>
  listedSessionOf({
    uid: "01M0SESSION000000000000000",
    agent_uid: "01K0AGENT0000000000000000A",
    agentspec_uid: APP,
    agent: "bills-reviewer",
    title: "In one short sentence",
    state: "open",
    mode: "team",
    turn: "",
    turns: 2,
    runs_on: { kind: "runtime", uid: RUNNING },
    started_at: "2026-12-20T10:00:00Z",
    archived: false,
    ...over,
  });

const LOCAL: SessionPlace = {
  kind: "local",
  folder: "/home/ada/project",
  folderName: "project",
  url: "http://127.0.0.1:41231",
};

const services = (
  over: Partial<AgentsHomeServices> = {},
  signedIn = true,
): AgentsHomeServices => ({
  authProvider: {
    getToken: () => (signedIn ? "the-token" : ""),
    isAuthenticated: () => signedIn,
  },
  listRuntimes: async () => [
    runtime({
      uid: RUNNING,
      given_name: "always-on-01ABC009",
      kind: "agent",
      phase: "running",
      always_on: true,
      agent_uid: APP,
      sessions: 1,
    }),
  ],
  sources: {
    datalayer: async () => [listed()],
    local: () => [],
  } as unknown as AgentsHomeServices["sources"],
  apps: async () => [{ uid: APP, name: "reports-agent" }],
  runtimesUrl: () => "https://run1.datalayer.run",
  changed: () => undefined,
  ...over,
});

beforeEach(() => {
  openExternal.mockClear();
});

describe("AgentsHome.read", () => {
  it("gives the person's agents, the agent each runtime runs, and what the web's table says of each session", async () => {
    const read = await new AgentsHome(services()).read();
    expect(read.signedIn).toBe(true);
    expect(read.problems).toEqual([]);
    expect(read.apps).toEqual([{ uid: APP, name: "reports-agent" }]);
    expect(read.appsRead).toBe(true);
    expect(read.runtimeApps).toEqual({ [RUNNING]: APP });
    expect(read.sessions).toHaveLength(1);
    expect(read.sessions[0]).toMatchObject({
      application: APP,
      agentSaid: "bills-reviewer",
      mode: "team",
      turns: 2,
      lineageSaid: "",
      startedAt: "2026-12-20T10:00:00Z",
    });
  });

  it("says a session that says no mode as a list that could not be read, in the reader's sentence", async () => {
    const read = await new AgentsHome(
      services({
        sources: {
          datalayer: async () => [listed({ mode: undefined })],
          local: () => [],
        } as unknown as AgentsHomeServices["sources"],
      }),
    ).read();
    expect(read.sessions).toEqual([]);
    expect(read.problems).toHaveLength(1);
    expect(read.problems[0]).toContain(
      "A session says its mode (team or session); this one says none.",
    );
  });

  it("reads every list at once", async () => {
    let started = 0;
    const waiting: Array<() => void> = [];
    const held = <T>(value: T): Promise<T> =>
      new Promise<T>((resolve) => {
        started += 1;
        waiting.push(() => resolve(value));
      });
    const reading = new AgentsHome(
      services({
        listRuntimes: () => held([]),
        apps: () => held([]),
        sources: {
          datalayer: () => held([]),
          local: () => [{ place: LOCAL, list: () => held([]) }],
        } as unknown as AgentsHomeServices["sources"],
      }),
    ).read();
    await Promise.resolve();
    // All four asked before any answered.
    expect(started).toBe(4);
    waiting.forEach((resolve) => resolve());
    await reading;
  });

  it("asks Datalayer nothing while signed out, and still lists this machine", async () => {
    const listRuntimes = vi.fn(async () => []);
    const apps = vi.fn(async () => []);
    const datalayer = vi.fn(async () => []);
    const read = await new AgentsHome(
      services(
        {
          listRuntimes,
          apps,
          sources: {
            datalayer,
            local: () => [
              {
                place: LOCAL,
                list: async () => [
                  listed({ agentspec_uid: "", runs_on: null, held: true }),
                ],
              },
            ],
          } as unknown as AgentsHomeServices["sources"],
        },
        false,
      ),
    ).read();
    expect(read.signedIn).toBe(false);
    expect(listRuntimes).not.toHaveBeenCalled();
    expect(apps).not.toHaveBeenCalled();
    expect(datalayer).not.toHaveBeenCalled();
    expect(
      read.sessions.map((session) => [session.place.kind, session.heldIn]),
    ).toEqual([["local", "/home/ada/project"]]);
  });

  it("says a list it could not read and lists the others", async () => {
    const read = await new AgentsHome(
      services({
        apps: async () => {
          throw new Error(
            "Your agents could not be read: the service answered 503",
          );
        },
        sources: {
          datalayer: async () => {
            throw new Error("refused");
          },
          local: () => [],
        } as unknown as AgentsHomeServices["sources"],
      }),
    ).read();
    expect(read.agents).toHaveLength(1);
    expect(read.apps).toEqual([]);
    // Not read, not empty: the page says the names unread, never shared.
    expect(read.appsRead).toBe(false);
    expect(read.problems).toEqual([
      "Your sessions on Datalayer could not be read: refused",
      "Your agents could not be read: the service answered 503",
    ]);
  });
});

describe("AgentsHome.openStudioApp", () => {
  it("opens an agent of the person's audits or page on Datalayer", async () => {
    const home = new AgentsHome(services());
    await home.read();
    expect(await home.openStudioApp(APP, "audits")).toBe("");
    expect(await home.openStudioApp(APP, "edit")).toBe("");
    expect(openExternal.mock.calls.map(([uri]) => String(uri))).toEqual([
      `https://datalayer.ai/agents/audits?agent=${APP}`,
      `https://datalayer.ai/studio/agents/${APP}`,
    ]);
  });

  it("says so when VS Code did not open the browser", async () => {
    const home = new AgentsHome(services());
    await home.read();
    openExternal.mockResolvedValueOnce(false);
    expect(await home.openStudioApp(APP, "audits")).toBe(
      `VS Code did not open https://datalayer.ai/agents/audits?agent=${APP}: open it in your browser.`,
    );
  });

  it("opens nothing for an agent not listed as the person's", async () => {
    const home = new AgentsHome(services());
    await home.read();
    expect(
      await home.openStudioApp("01M0SHARED0000000000000000", "audits"),
    ).toContain("no agent of yours");
    expect(openExternal).not.toHaveBeenCalled();
  });
});
