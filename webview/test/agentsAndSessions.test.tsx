/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Home page's Sessions block as the web's signed-in Home draws it: the
 * counts beside the heading, By agent by default, each agent a header row
 * named as Agent Studio names it with its sessions under it, the row's Chat,
 * Plays and Pause sent to the host, Chat waiting while an action is under
 * way, See all sessions, the switch to Separate kept, a session listed by
 * two runtimes shown once there, and the sign-in asked for while signed
 * out.
 */

import { homeAgentsOf } from "@datalayer/agent-runtimes/lib/portable/agentsHome";
import { ThemeProvider } from "@primer/react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";

import type {
  AgentsHomeState,
  HomePageMessage,
  HomeSessionListed,
} from "../../src/ui/home/homeSnapshot";
import { AgentsAndSessions } from "../home/AgentsAndSessions";

// cspell:ignore vscpp vscppf
// The tests compile JSX with the extension's `vscpp` and `vscppf`
// factories, which the webview's bundle never uses: React's own here.
vi.stubGlobal("vscpp", React.createElement);
vi.stubGlobal("vscppf", React.Fragment);

// jsdom has no media queries, which Primer's switch asks of the window.
vi.stubGlobal("matchMedia", (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  addListener: () => undefined,
  removeListener: () => undefined,
  dispatchEvent: () => false,
}));

// jsdom has no constructed style sheets, which Primer's RelativeTime asks of
// its shadow root.
for (const root of [Document.prototype, ShadowRoot.prototype]) {
  if (!("adoptedStyleSheets" in root)) {
    Object.defineProperty(root, "adoptedStyleSheets", {
      configurable: true,
      get: () => [],
      set: () => undefined,
    });
  }
}

const APP = "01MAVTJ536ESQ995ENYBKW7ENX";
const SHARED = "01MSHARED00000000000000000";
const RUNTIME = "01maz0trfmz7w8hb7nt395wqgq";

const session = (
  uid: string,
  application: string,
  over: Partial<HomeSessionListed> = {},
): HomeSessionListed => ({
  key: `datalayer:${uid}`,
  address: `A:${uid}`,
  uid,
  agentUid: "A",
  title: `Talk ${uid}`,
  agent: application,
  state: "open",
  turn: "",
  place: { kind: "datalayer" },
  where: "On Datalayer",
  runtimeUid: RUNTIME,
  moment: "2026-12-29T10:00:00Z",
  actions: ["open", "pause", "remove"],
  resumeAgent: "",
  why: "",
  application,
  agentSaid: "bills-reviewer",
  turns: 1,
  lineageSaid: "",
  startedAt: "2026-12-29T03:00:00Z",
  heldIn: "",
  ...over,
});

const STATE: AgentsHomeState = {
  signedIn: true,
  agents: homeAgentsOf([
    {
      uid: RUNTIME,
      given_name: "always-on-01MAVV09",
      kind: "agent",
      phase: "running",
      always_on: true,
      agent_uid: APP,
    },
  ]),
  // The shared agent runs on a runtime that is not the person's.
  sessions: [session("S1", APP), session("S2", SHARED, { runtimeUid: "" })],
  apps: [{ uid: APP, name: "pharmaciens-bayart-elouges" }],
  appsRead: true,
  runtimeApps: { [RUNTIME]: APP },
  problems: [],
  said: "",
};

function draw(
  state: AgentsHomeState | undefined,
  view: "grouped" | "separate" = "grouped",
) {
  const post = vi.fn<(message: HomePageMessage) => void>();
  const onView = vi.fn();
  render(
    <ThemeProvider>
      <AgentsAndSessions
        state={state}
        post={post}
        view={view}
        onView={onView}
      />
    </ThemeProvider>,
  );
  return { post, onView };
}

describe("AgentsAndSessions", () => {
  it("says what is on and groups the sessions under their agent, named as Agent Studio names it", () => {
    draw(STATE);
    // The shared agent holds an open session: it is on too.
    expect(screen.getByText("2 agents on · 2 sessions open")).toBeTruthy();
    const table = screen.getByTestId("home-sessions-table");
    expect(within(table).getByText("pharmaciens-bayart-elouges")).toBeTruthy();
    expect(within(table).getByText("An agent shared with you")).toBeTruthy();
    // Never the runtime's technical name nor the agent's ULID.
    expect(screen.queryByText("always-on-01MAVV09")).toBeNull();
    expect(screen.queryByText(APP)).toBeNull();
    for (const column of [
      "Session",
      "State",
      "Details",
      "Started",
      "Actions",
    ]) {
      expect(within(table).getByText(column)).toBeTruthy();
    }
  });

  it("sends a row's Chat, Plays and Pause, and See all sessions, to the host", () => {
    const { post } = draw(STATE);
    fireEvent.click(screen.getByRole("button", { name: "Chat Talk S1" }));
    expect(post).toHaveBeenLastCalledWith({
      type: "agents-act",
      target: "session",
      key: "datalayer:S1",
      action: "open",
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Plays pharmaciens-bayart-elouges" }),
    );
    expect(post).toHaveBeenLastCalledWith({
      type: "studio-app",
      uid: APP,
      page: "plays",
    });
    // Plays only for the person's own agent.
    expect(
      screen.queryByRole("button", { name: "Plays An agent shared with you" }),
    ).toBeNull();
    fireEvent.click(screen.getByText("See all sessions"));
    expect(post).toHaveBeenLastCalledWith({ type: "sessions-all" });
  });

  it("waits with Chat while a row's action is under way", () => {
    const { post } = draw(STATE);
    fireEvent.click(screen.getByRole("button", { name: "Pause Talk S1" }));
    const chat = screen.getByRole("button", {
      name: "Chat Talk S1",
    }) as HTMLButtonElement;
    expect(chat.disabled).toBe(true);
    fireEvent.click(chat);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenLastCalledWith({
      type: "agents-act",
      target: "session",
      key: "datalayer:S1",
      action: "pause",
    });
  });

  it("lists an agent with no session, with its actions", () => {
    const PAUSED = "01KPAUSED00000000000000000";
    const { post } = draw({
      ...STATE,
      agents: [
        ...STATE.agents,
        ...homeAgentsOf([
          {
            uid: PAUSED,
            kind: "agent",
            phase: "paused",
            agent_spec_id: "analyst",
          },
        ]),
      ],
    });
    const group = document.querySelector(
      `[data-home-group="runtime:${PAUSED}"]`,
    ) as HTMLElement;
    expect(group).not.toBeNull();
    expect(within(group).getByText("analyst")).toBeTruthy();
    expect(within(group).getByText("Paused")).toBeTruthy();
    expect(group.querySelectorAll("[data-home-session]")).toHaveLength(0);
    fireEvent.click(
      within(group).getByRole("button", { name: "Resume analyst" }),
    );
    expect(post).toHaveBeenLastCalledWith({
      type: "agents-act",
      target: "agent",
      uid: PAUSED,
      action: "resume",
    });
  });

  it("says an agent starting by its phase, not Running", () => {
    draw({
      ...STATE,
      agents: homeAgentsOf([
        { uid: RUNTIME, kind: "agent", phase: "starting", agent_uid: APP },
      ]),
    });
    const group = document.querySelector(
      `[data-home-group="${APP}"]`,
    ) as HTMLElement;
    const state = group.querySelector("[data-home-group-state]");
    expect(state?.getAttribute("data-home-group-state")).toBe("changing");
    expect(state?.textContent).toBe("Starting");
    expect(within(group).queryByText("Running")).toBeNull();
  });

  it("switches to Separate, and lists the agents by their name there", () => {
    const { onView } = draw(STATE);
    fireEvent.click(screen.getByRole("button", { name: /Separate/ }));
    expect(onView).toHaveBeenCalledWith("separate");
  });

  it("lists the agents by their name in the Separate view", () => {
    draw(STATE, "separate");
    expect(screen.queryByTestId("home-sessions-table")).toBeNull();
    // The agent's row, and its session's line.
    expect(screen.getByText("pharmaciens-bayart-elouges")).toBeTruthy();
    expect(
      screen.getByText(/^pharmaciens-bayart-elouges · Open session · /),
    ).toBeTruthy();
  });

  it("shows once in Separate a session two local runtimes list", () => {
    const local = (folder: string) => ({
      kind: "local" as const,
      folder,
      folderName: folder.slice(1),
      url: "u",
    });
    const unheld = (folder: string) =>
      session("L1", "writer", {
        key: `local:${folder}:L1`,
        agent: "Writer",
        place: local(folder),
        where: `On this machine — ${folder.slice(1)}`,
        runtimeUid: "",
        state: "paused",
        actions: ["open", "resume", "remove"],
      });
    draw(
      { ...STATE, sessions: [unheld("/p"), unheld("/q"), session("S1", APP)] },
      "separate",
    );
    const listed = [...document.querySelectorAll("[data-home-session]")].map(
      (row) => row.getAttribute("data-home-session"),
    );
    // Once, in the order the host listed them.
    expect(listed).toEqual(["local:/p:L1", "datalayer:S1"]);
  });

  it("asks for the sign-in while signed out", () => {
    const { post } = draw({
      ...STATE,
      signedIn: false,
      agents: [],
      sessions: [],
      apps: [],
      appsRead: false,
      runtimeApps: {},
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(post).toHaveBeenLastCalledWith({ type: "login" });
  });
});
