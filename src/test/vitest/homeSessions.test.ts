/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Home page's sessions worked out as the web's Home works them out:
 * each session's agent named as Agent Studio names it (never a runtime's
 * given name nor a ULID), another person's agent said shared, a catalogue
 * agent by its agentspec, a team run by its team, a record in no known form
 * said and not listed, an agent said unnamed when the person's agents could
 * not be read; a session of this machine listed once; the groups in the
 * order of their first session, each saying where its agent stands — the
 * runtime its sessions record, another runtime of the agent its own row, a
 * phase under way said as such, a local session running only where a
 * runtime holds it; the details line; the line beside the heading, a local
 * agent on only where a runtime holds its open session; the view kept, the default until one is chosen; and what the
 * host adds to agent-runtimes' rows.
 */

import {
  homeAgentsOf,
  homeSessionsOf,
} from "@datalayer/agent-runtimes/lib/portable/agentsHome";
import {
  listedSessionOf,
  type SessionEntry,
} from "@datalayer/agent-runtimes/lib/portable/sessionList";
import { describe, expect, it } from "vitest";

import {
  agentNameOf,
  DEFAULT_HOME_SESSIONS_VIEW,
  entryKeyOf,
  groupStateSaid,
  HOME_SESSIONS_WORDS,
  homeSessionGroupsOf,
  homeSessionLinesOf,
  homeSessionsViewAt,
  keptHomeSessionsView,
  listedHomeSessionsOf,
  nowSaid,
  runtimeAppsOf,
} from "../../ui/home/homeSessions";
import type { HomeSessionListed } from "../../ui/home/homeSnapshot";

const ELOUGES = "01MAVTJ536ESQ995ENYBKW7ENX";
const HENSIES = "01MAVTJHG85RAQ3A5MAYKK2T1C";
const SHARED = "01MSHARED00000000000000000";
const RUNTIME_E = "01maz0trfmz7w8hb7nt395wqgq";
const RUNTIME_H = "01max7n7rcwaycppq469mhpxk7";

const apps = [
  { uid: ELOUGES, name: "pharmaciens-bayart-elouges" },
  { uid: HENSIES, name: "pharmaciens-bayart-hensies" },
];

const agents = homeAgentsOf([
  {
    uid: RUNTIME_E,
    given_name: "always-on-01MAVV09",
    kind: "agent",
    phase: "running",
    always_on: true,
    agent_uid: ELOUGES,
  },
  {
    uid: RUNTIME_H,
    given_name: "always-on-01MAVV6A",
    kind: "agent",
    phase: "paused",
    always_on: true,
    agent_uid: HENSIES,
  },
]);

const runtimeApps = { [RUNTIME_E]: ELOUGES, [RUNTIME_H]: HENSIES };

/** The person's agents, read. */
const read = { apps, appsRead: true };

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
  // Where it runs: the person's runtime of its agent; none of theirs for another's.
  runtimeUid:
    application === HENSIES
      ? RUNTIME_H
      : application === ELOUGES
        ? RUNTIME_E
        : "",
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

describe("the names", () => {
  it("names a session’s agent as Agent Studio does, never by a ULID", () => {
    const { lines, notListed } = homeSessionLinesOf(
      [session("S1", ELOUGES)],
      read,
    );
    expect(notListed).toBe("");
    expect(lines[0]).toMatchObject({
      appName: "pharmaciens-bayart-elouges",
      ownApp: ELOUGES,
      kind: "agent",
      details: `bills-reviewer · 1 turn · On Datalayer runtime ${RUNTIME_E}`,
    });
  });

  it("says another person’s agent shared, a catalogue agent by its spec, a team run by its team", () => {
    const { lines } = homeSessionLinesOf(
      [
        session("S1", SHARED),
        session("S2", "agent:writer"),
        session("S3", "team:research"),
      ],
      read,
    );
    expect(lines.map((line) => [line.appName, line.kind, line.ownApp])).toEqual(
      [
        [HOME_SESSIONS_WORDS.sharedApp, "agent", ""],
        ["writer", "agent", ""],
        ["research", "team", ""],
      ],
    );
  });

  it("says a saved agent unnamed, never shared, when the person’s agents could not be read", () => {
    const { lines } = homeSessionLinesOf(
      [session("S1", ELOUGES), session("S2", "agent:writer")],
      { apps: [], appsRead: false },
    );
    expect(lines.map((line) => [line.appName, line.ownApp])).toEqual([
      [HOME_SESSIONS_WORDS.unreadApp, ""],
      ["writer", ""],
    ]);
    expect(lines.map((line) => line.appName)).not.toContain(
      HOME_SESSIONS_WORDS.sharedApp,
    );
  });

  it("names a local runtime’s session by its agentspec, where it runs said", () => {
    const { lines } = homeSessionLinesOf(
      [
        session("L1", "writer", {
          key: "local:/p:L1",
          agent: "Writer",
          place: {
            kind: "local",
            folder: "/p",
            folderName: "p",
            url: "http://127.0.0.1:4000",
          },
          where: "On this machine — p",
          turns: 4,
          heldIn: "/p",
        }),
      ],
      read,
    );
    expect(lines[0]?.appName).toBe("Writer");
    expect(lines[0]?.groupKey).toBe("local:/p|writer");
    expect(lines[0]?.details).toBe(
      "bills-reviewer · 4 turns · On this machine — p",
    );
  });

  it("says, and does not list, a record in no known form", () => {
    const { lines, notListed } = homeSessionLinesOf(
      [session("S1", "odd"), session("S2", ELOUGES)],
      read,
    );
    expect(lines).toHaveLength(1);
    expect(notListed).toContain("“odd”");
    expect(notListed).toContain("It is not listed.");
  });

  it("says nothing of where a paused session runs", () => {
    const { lines } = homeSessionLinesOf(
      [session("S1", ELOUGES, { state: "paused", turns: 0 })],
      read,
    );
    expect(lines[0]?.details).toBe("bills-reviewer · 0 turns");
  });

  it("names a runtime by the agent it runs, else as agent-runtimes does", () => {
    expect(agentNameOf(agents[0]!, runtimeApps, apps)).toBe(
      "pharmaciens-bayart-elouges",
    );
    expect(agentNameOf(agents[0]!, {}, apps)).toBe("always-on-01MAVV09");
  });
});

describe("the groups", () => {
  it("groups by agent in the order of their first session, each saying where it stands", () => {
    const { lines } = homeSessionLinesOf(
      [
        session("S1", ELOUGES),
        session("S2", HENSIES, {
          state: "paused",
          actions: ["open", "resume"],
        }),
        session("S3", ELOUGES),
        session("S4", SHARED),
        session("S5", "team:research"),
      ],
      read,
    );
    const groups = homeSessionGroupsOf(lines, { agents, runtimeApps, apps });
    expect(
      groups.map((group) => [
        group.name,
        group.state,
        group.lines.map((line) => line.session.uid),
        group.runtime?.uid ?? "",
      ]),
    ).toEqual([
      ["pharmaciens-bayart-elouges", "running", ["S1", "S3"], RUNTIME_E],
      ["pharmaciens-bayart-hensies", "paused", ["S2"], RUNTIME_H],
      [HOME_SESSIONS_WORDS.sharedApp, "stopped", ["S4"], ""],
      ["research", "team", ["S5"], ""],
    ]);
  });

  it("finds a catalogue agent’s runtime by the runtime its sessions run on", () => {
    const { lines } = homeSessionLinesOf(
      [session("S1", "agent:writer", { runtimeUid: RUNTIME_E.toUpperCase() })],
      read,
    );
    const [group] = homeSessionGroupsOf(lines, { agents, runtimeApps, apps });
    expect(group?.state).toBe("running");
    expect(group?.runtime?.uid).toBe(RUNTIME_E);
  });

  it("stands as the runtime its sessions record, another runtime of the agent its own row", () => {
    // Hensies relaunched: its sessions recorded on the paused runtime, a new one running.
    const RELAUNCHED = "01mbrelaunched000000000000";
    const both = homeAgentsOf([
      {
        uid: RELAUNCHED,
        given_name: "always-on-01MB",
        kind: "agent",
        phase: "running",
        agent_uid: HENSIES,
      },
      {
        uid: RUNTIME_H,
        given_name: "always-on-01MAVV6A",
        kind: "agent",
        phase: "paused",
        agent_uid: HENSIES,
      },
    ]);
    const twice = { [RELAUNCHED]: HENSIES, [RUNTIME_H]: HENSIES };
    const { lines } = homeSessionLinesOf(
      [session("S1", HENSIES, { state: "paused" })],
      read,
    );
    const groups = homeSessionGroupsOf(lines, {
      agents: both,
      runtimeApps: twice,
      apps,
    });
    expect(
      groups.map((group) => [
        group.key,
        group.state,
        group.runtime?.uid,
        group.lines.length,
      ]),
    ).toEqual([
      [HENSIES, "paused", RUNTIME_H, 1],
      [`runtime:${RELAUNCHED}`, "running", RELAUNCHED, 0],
    ]);
  });

  it("stands on no runtime when its sessions record none listed, never on another of the agent's", () => {
    const { lines } = homeSessionLinesOf(
      [session("S1", ELOUGES, { runtimeUid: "01mgone0000000000000000000" })],
      read,
    );
    const groups = homeSessionGroupsOf(lines, { agents, runtimeApps, apps });
    expect(
      groups.map((group) => [group.key, group.state, group.runtime?.uid]),
    ).toEqual([
      [ELOUGES, "stopped", undefined],
      [`runtime:${RUNTIME_E}`, "running", RUNTIME_E],
      [`runtime:${RUNTIME_H}`, "paused", RUNTIME_H],
    ]);
  });

  it("lists a runtime that runs no listed session, with its actions", () => {
    const groups = homeSessionGroupsOf([], { agents, runtimeApps, apps });
    expect(
      groups.map((group) => [
        group.key,
        group.name,
        group.ownApp,
        group.state,
        group.lines.length,
        group.runtime?.actions,
      ]),
    ).toEqual([
      [
        `runtime:${RUNTIME_E}`,
        "pharmaciens-bayart-elouges",
        ELOUGES,
        "running",
        0,
        agents[0]?.actions,
      ],
      [
        `runtime:${RUNTIME_H}`,
        "pharmaciens-bayart-hensies",
        HENSIES,
        "paused",
        0,
        agents[1]?.actions,
      ],
    ]);
    expect(agents[0]?.actions).toEqual(
      expect.arrayContaining(["new-session", "pause", "remove"]),
    );
    // Its own sessions' group holds it: it is not listed twice.
    const { lines } = homeSessionLinesOf([session("S1", ELOUGES)], read);
    expect(
      homeSessionGroupsOf(lines, { agents, runtimeApps, apps }).map(
        (group) => group.key,
      ),
    ).toEqual([ELOUGES, `runtime:${RUNTIME_H}`]);
  });

  it("says a runtime starting, pausing or resuming by its phase, never Running", () => {
    const changing = homeAgentsOf(
      ["starting", "pausing", "resuming"].map((phase, index) => ({
        uid: `01MCHANGING0000000000000${index}`,
        given_name: phase,
        kind: "agent",
        phase,
      })),
    );
    const starting = changing.find((agent) => agent.phase === "starting");
    const { lines } = homeSessionLinesOf(
      [session("S1", ELOUGES, { runtimeUid: starting?.uid ?? "" })],
      read,
    );
    const groups = homeSessionGroupsOf(lines, {
      agents: changing,
      runtimeApps: { [starting?.uid ?? ""]: ELOUGES },
      apps,
    });
    expect(groups[0]?.runtime).toBe(starting);
    expect(
      groups.map((group) => [group.state, groupStateSaid(group)]).sort(),
    ).toEqual([
      ["changing", "Pausing"],
      ["changing", "Resuming"],
      ["changing", "Starting"],
    ]);
    expect(() =>
      groupStateSaid({ key: "K", state: "changing", runtime: undefined }),
    ).toThrow("changes on no runtime");
  });

  it("runs a local session only where a local runtime holds it", () => {
    const local = {
      kind: "local" as const,
      folder: "/p",
      folderName: "p",
      url: "u",
    };
    const { lines } = homeSessionLinesOf(
      [
        session("L1", "writer", {
          key: "local:/p:L1",
          place: local,
          where: "On this machine — p",
          heldIn: "/p",
        }),
        // Paused, its own runtime gone: listed by a runtime that answered.
        session("L2", "writer", {
          key: "local:/p:L2",
          place: local,
          where: "On this machine — p",
          state: "paused",
        }),
        // The same, listed by another runtime too: listed once.
        session("L2", "writer", {
          key: "local:/q:L2",
          place: { ...local, folder: "/q", folderName: "q" },
          where: "On this machine — q",
          state: "paused",
        }),
        // Open in another host: no local runtime of these holds it.
        session("L3", "writer", {
          key: "local:/p:L3",
          place: local,
          where: "On this machine — p",
        }),
      ],
      read,
    );
    const groups = homeSessionGroupsOf(lines, {
      agents: [],
      runtimeApps: {},
      apps,
    });
    expect(
      groups.map((group) => [
        group.key,
        group.state,
        group.lines.map((line) => line.session.key),
      ]),
    ).toEqual([
      ["local:/p|writer", "running", ["local:/p:L1"]],
      ["local|writer", "stopped", ["local:/p:L2", "local:/p:L3"]],
    ]);
    // L2, listed by two runtimes, is one line: both views and the counts read it once.
    expect(lines.map((line) => line.session.key)).toEqual([
      "local:/p:L1",
      "local:/p:L2",
      "local:/p:L3",
    ]);
    expect(lines[2]?.details).toBe("bills-reviewer · 1 turn");
  });

  it("says the agents on and the sessions open and paused", () => {
    const { lines } = homeSessionLinesOf(
      [
        session("S1", ELOUGES),
        session("S2", ELOUGES),
        session("S3", HENSIES, { state: "paused" }),
      ],
      read,
    );
    const groups = homeSessionGroupsOf(lines, { agents, runtimeApps, apps });
    expect(nowSaid({ agents, runtimeApps }, groups)).toBe(
      "1 agent on · 2 sessions open · 1 paused",
    );
    expect(nowSaid({ agents: [], runtimeApps: {} }, [])).toBe(
      "0 agents on · 0 sessions open",
    );
  });

  it("counts a local agent on only where a local runtime holds its open session", () => {
    const local = {
      kind: "local" as const,
      folder: "/p",
      folderName: "p",
      url: "u",
    };
    const open = (held: boolean) =>
      homeSessionLinesOf(
        [
          session("L1", "writer", {
            key: "local:/p:L1",
            place: local,
            where: "On this machine — p",
            heldIn: held ? "/p" : "",
          }),
        ],
        read,
      ).lines;
    const none = { agents: [], runtimeApps: {}, apps };
    const unheld = homeSessionGroupsOf(open(false), none);
    expect(unheld[0]?.state).toBe("stopped");
    // Open in another host: the session counts, its agent is not on here.
    expect(nowSaid(none, unheld)).toBe("0 agents on · 1 session open");
    expect(nowSaid(none, homeSessionGroupsOf(open(true), none))).toBe(
      "1 agent on · 1 session open",
    );
  });
});

describe("the view", () => {
  it("opens by agent until one is chosen, and keeps the one chosen", () => {
    expect(DEFAULT_HOME_SESSIONS_VIEW).toBe("grouped");
    expect(keptHomeSessionsView(null)).toBe("grouped");
    expect(keptHomeSessionsView("nonsense")).toBe("grouped");
    expect(keptHomeSessionsView("separate")).toBe("separate");
  });

  it("refuses a place the switch does not have", () => {
    expect(homeSessionsViewAt(1)).toBe("separate");
    expect(() => homeSessionsViewAt(2)).toThrow("no place 2");
  });
});

describe("what the host adds", () => {
  it("names the agent each runtime runs, leaving out a runtime that names none", () => {
    expect(
      runtimeAppsOf([
        { uid: RUNTIME_E, agent_uid: ELOUGES },
        { uid: "01KSANDBOX0000000000000000" },
        { agent_uid: HENSIES },
      ]),
    ).toEqual({ [RUNTIME_E]: ELOUGES });
  });

  it("adds what the web's table says to each row, found by the row's own key", () => {
    const entry: SessionEntry = {
      ...listedSessionOf({
        uid: "01MSESSION0000000000000000",
        agent_uid: "01KAGENT00000000000000000A",
        agentspec_uid: ELOUGES,
        agentspec: { id: "writer", name: "Writer" },
        agent: "bills-reviewer",
        title: "A talk",
        state: "open",
        turn: "",
        turns: 3,
        runs_on: { kind: "runtime", uid: RUNTIME_E },
        started_at: "2026-12-20T10:00:00Z",
        archived: false,
      }),
      place: { kind: "datalayer" },
      elsewhere: false,
    };
    const rows = homeSessionsOf([entry], agents);
    const [listed] = listedHomeSessionsOf(
      rows,
      new Map([[entryKeyOf(entry), entry]]),
    );
    expect(listed).toMatchObject({
      application: ELOUGES,
      agentSaid: "bills-reviewer",
      turns: 3,
      lineageSaid: "",
      startedAt: "2026-12-20T10:00:00Z",
      heldIn: "",
    });
  });

  it("says the folder of the local runtime that holds a row, none for one it does not hold", () => {
    const place = {
      kind: "local" as const,
      folder: "/home/ada/project",
      folderName: "project",
      url: "http://127.0.0.1:41231",
    };
    const entries: SessionEntry[] = [true, false].map((held, index) => ({
      ...listedSessionOf({
        uid: `01MSESSION000000000000000${index}`,
        agent_uid: "01KAGENT00000000000000000A",
        agentspec: { id: "writer", name: "Writer" },
        title: "A talk",
        state: held ? "open" : "paused",
        held,
        started_at: "2026-12-20T10:00:00Z",
        archived: false,
      }),
      place,
      elsewhere: false,
    }));
    const listed = listedHomeSessionsOf(
      homeSessionsOf(entries, agents),
      new Map(entries.map((entry) => [entryKeyOf(entry), entry])),
    );
    expect(
      Object.fromEntries(listed.map((one) => [one.uid, one.heldIn])),
    ).toEqual({
      "01MSESSION0000000000000000": "/home/ada/project",
      "01MSESSION0000000000000001": "",
    });
  });

  it("refuses a row listed from no entry", () => {
    const entry: SessionEntry = {
      ...listedSessionOf({
        uid: "01MSESSION0000000000000000",
        agent_uid: "01KAGENT00000000000000000A",
        agentspec_uid: ELOUGES,
        title: "A talk",
        state: "open",
        archived: false,
      }),
      place: { kind: "datalayer" },
      elsewhere: false,
    };
    expect(() =>
      listedHomeSessionsOf(homeSessionsOf([entry], agents), new Map()),
    ).toThrow("from no entry");
  });
});
