/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Home page's Sessions block as the web's signed-in Home draws it: the
 * counts beside the heading, By agent by default, each agent a header row
 * named as Agent Studio names it with its sessions under it, the row's Chat,
 * Audits and Pause sent to the host, Chat waiting while an action is under
 * way, two runtimes of one agent two rows each with its own sessions and
 * actions, See all sessions, the switch to Separate kept, a session listed by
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

const APP = "01ABC0DEF0GHJ0KMN0PQR0ST01";
const SHARED = "01M0SHARED0000000000000000";
const RUNTIME = "01abc0def0ghj0kmn0pqr0rt01";

const session = (
  uid: string,
  application: string,
  over: Partial<HomeSessionListed> = {},
): HomeSessionListed => ({
  key: `datalayer:${uid}`,
  address: `A:${uid}`,
  uid,
  agentUid: "A",
  name: `Talk ${uid}`,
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
  mode: "team",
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
      given_name: "always-on-01ABC009",
      kind: "agent",
      phase: "running",
      always_on: true,
      agent_uid: APP,
    },
  ]),
  // The shared agent runs on a runtime that is not the person's.
  sessions: [session("S1", APP), session("S2", SHARED, { runtimeUid: "" })],
  apps: [{ uid: APP, name: "reports-agent" }],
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
    expect(within(table).getByText("reports-agent")).toBeTruthy();
    expect(within(table).getByText("An agent shared with you")).toBeTruthy();
    // Never the runtime's technical name nor the agent's ULID.
    expect(screen.queryByText("always-on-01ABC009")).toBeNull();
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

  it("draws each session's mode after its state, from the row already read", () => {
    draw({
      ...STATE,
      sessions: [
        session("S1", APP),
        session("S2", SHARED, { runtimeUid: "", mode: "session" }),
      ],
    });
    const modeOfRow = (key: string) =>
      document
        .querySelector(`[data-home-session="${key}"] [data-session-mode]`)
        ?.getAttribute("data-session-mode");
    expect(modeOfRow("datalayer:S1")).toBe("team");
    expect(modeOfRow("datalayer:S2")).toBe("session");
    expect(
      screen.getByLabelText(
        "Session mode: One shared session: every agent in it reads the whole of it.",
      ),
    ).toBeTruthy();
  });

  it("sends a row's Chat, Audits and Pause, and See all sessions, to the host", () => {
    const { post } = draw(STATE);
    fireEvent.click(screen.getByRole("button", { name: "Chat Talk S1" }));
    expect(post).toHaveBeenLastCalledWith({
      type: "agents-act",
      target: "session",
      key: "datalayer:S1",
      action: "open",
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Audits reports-agent" }),
    );
    expect(post).toHaveBeenLastCalledWith({
      type: "studio-app",
      uid: APP,
      page: "audits",
    });
    // Audits only for the person's own agent.
    expect(
      screen.queryByRole("button", { name: "Audits An agent shared with you" }),
    ).toBeNull();
    fireEvent.click(screen.getByText("See all sessions"));
    expect(post).toHaveBeenLastCalledWith({ type: "sessions-all" });
  });

  it("leaves *New* to the page's header: no New button in the card", () => {
    draw(STATE);
    expect(screen.queryByRole("button", { name: "New document" })).toBeNull();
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
    const PAUSED = "01K0PAUSED0000000000000000";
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
      `[data-home-group="${APP}|${RUNTIME}"]`,
    ) as HTMLElement;
    const state = group.querySelector("[data-home-group-state]");
    expect(state?.getAttribute("data-home-group-state")).toBe("changing");
    expect(state?.textContent).toBe("Starting");
    expect(within(group).queryByText("Running")).toBeNull();
  });

  it("lists two runtimes of one agent as two rows, each with its own sessions and actions", () => {
    const PAUSED = "01m0paused0runtime00000000";
    const { post } = draw({
      ...STATE,
      agents: homeAgentsOf([
        { uid: RUNTIME, kind: "agent", phase: "running", agent_uid: APP },
        { uid: PAUSED, kind: "agent", phase: "paused", agent_uid: APP },
      ]),
      sessions: [
        session("S1", APP),
        session("S2", APP, {
          runtimeUid: PAUSED.toUpperCase(),
          state: "paused",
          actions: ["open", "resume"],
        }),
      ],
      runtimeApps: { [RUNTIME]: APP, [PAUSED]: APP },
    });
    const rows = [...document.querySelectorAll("[data-home-group]")];
    expect(rows.map((row) => row.getAttribute("data-home-group"))).toEqual([
      `${APP}|${RUNTIME}`,
      `${APP}|${PAUSED}`,
    ]);
    const sessionsOf = (row: Element) =>
      [...row.querySelectorAll("[data-home-session]")].map((one) =>
        one.getAttribute("data-home-session"),
      );
    expect(rows.map(sessionsOf)).toEqual([["datalayer:S1"], ["datalayer:S2"]]);
    // No empty header for either runtime.
    expect(document.querySelector('[data-home-group^="runtime:"]')).toBeNull();
    const [running, paused] = rows as HTMLElement[];
    // The paused runtime's row resumes it; it never takes the running one's Pause.
    expect(
      within(paused!).queryByRole("button", {
        name: "Pause reports-agent",
      }),
    ).toBeNull();
    fireEvent.click(
      within(paused!).getByRole("button", {
        name: "Resume reports-agent",
      }),
    );
    expect(post).toHaveBeenLastCalledWith({
      type: "agents-act",
      target: "agent",
      uid: PAUSED,
      action: "resume",
    });
    // The running runtime's row pauses it and offers no Resume (one action at
    // a time: the page waits on the Resume above, so it is not clicked).
    expect(
      within(running!).getByRole("button", {
        name: "Pause reports-agent",
      }),
    ).toBeTruthy();
    expect(
      within(running!).queryByRole("button", {
        name: "Resume reports-agent",
      }),
    ).toBeNull();
    expect(post).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText("1 agent on · 1 session open · 1 paused"),
    ).toBeTruthy();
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
    expect(screen.getByText("reports-agent")).toBeTruthy();
    expect(
      screen.getByText(/^reports-agent · Open session · Team mode · /),
    ).toBeTruthy();
  });

  it("shows once in Separate a session two local runtimes list", () => {
    const local = (folder: string) => ({
      kind: "local" as const,
      folder,
      folderName: folder.slice(1),
      url: "u",
    });
    const notHeld = (folder: string) =>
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
      {
        ...STATE,
        sessions: [notHeld("/p"), notHeld("/q"), session("S1", APP)],
      },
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
