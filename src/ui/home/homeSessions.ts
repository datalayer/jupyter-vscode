/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Home page's sessions as the web's signed-in Home draws them (the
 * landing's `views/products/HomeNow`, `views/sessions/SessionsByAgent`): a
 * *Sessions* heading with what is on (*2 agents on · 6 sessions open*), a
 * switch between **By agent** — one table, each agent a header row (its
 * name, *Agent*, how many, where it stands) with its open and paused
 * sessions under it, each with its state, its details, when it started and
 * its ways on — and **Separate**, the agents and the sessions in two lists;
 * *See all sessions* beside it. The same as Datalayer Desktop's Home.
 *
 * An agent is named as the web names it: a session's by the application its
 * record names — one of the person's agents by its name in Agent Studio, one
 * that is not theirs *An agent shared with you*, a catalogue agent
 * (`agent:<spec>`) by its agentspec, a team run (`team:<team>`) by its team
 * — and a runtime by the agent it runs, when it names one. A session whose
 * record names its application in none of these forms is said, not listed,
 * as on the web.
 *
 * Pure: no `vscode` import. The host lists (`commands/agentsHome`), the
 * page draws (`webview/home/AgentsAndSessions`).
 *
 * @module ui/home/homeSessions
 */

import {
  sessionAgentSaid,
  sessionLineageSaid,
} from "@datalayer/agent-runtimes/lib/portable/activity";
import type {
  HomeAgent,
  HomeSession,
} from "@datalayer/agent-runtimes/lib/portable/agentsHome";
import {
  placeKey,
  type SessionEntry,
} from "@datalayer/agent-runtimes/lib/portable/sessionList";

import type {
  AgentsHomeState,
  HomeApp,
  HomeSessionListed,
} from "./homeSnapshot";

// The view.

/** The two views, in the order the switch offers them. */
export const HOME_SESSIONS_VIEWS = ["grouped", "separate"] as const;

/** One of the two views. */
export type HomeSessionsView = (typeof HOME_SESSIONS_VIEWS)[number];

/** The view Home opens on until the person chooses. */
export const DEFAULT_HOME_SESSIONS_VIEW: HomeSessionsView = "grouped";

/**
 * The view kept in the page's state, the default until the person chooses.
 *
 * @param kept - What the page's state holds.
 *
 * @returns The kept choice when it is one, else By agent.
 */
export function keptHomeSessionsView(kept: unknown): HomeSessionsView {
  return (HOME_SESSIONS_VIEWS as readonly unknown[]).includes(kept)
    ? (kept as HomeSessionsView)
    : DEFAULT_HOME_SESSIONS_VIEW;
}

/**
 * The view at a place of the switch.
 *
 * @param index - The place the switch answered.
 *
 * @returns The choice shown at that position of the switch.
 *
 * @throws Error when the switch has no such place.
 */
export function homeSessionsViewAt(index: number): HomeSessionsView {
  const view = HOME_SESSIONS_VIEWS[index];
  if (!view) {
    throw new Error(`The sessions view switch has no place ${index}.`);
  }
  return view;
}

// The words.

/** What an agent's header row says of where it stands. */
export type HomeGroupState = "running" | "paused" | "stopped" | "team";

/** What a session is of: an agent, or an agent team's run. */
export type HomeSessionKind = "agent" | "team";

/** The web's words, in one place. */
export const HOME_SESSIONS_WORDS = {
  title: "Sessions",
  allSessions: "See all sessions",
  allSessionsHint:
    "Every session, open, paused and ended, in the Agent Studio view",
  view: {
    label: "Sessions view",
    views: {
      grouped: {
        label: "By agent",
        hint: "Your sessions grouped under their agent",
      },
      separate: {
        label: "Separate",
        hint: "Sessions and agents in two lists",
      },
    } satisfies Record<HomeSessionsView, { label: string; hint: string }>,
    table: "Open and paused sessions, by agent",
  },
  columns: {
    session: "Session",
    state: "State",
    details: "Details",
    started: "Started",
    actions: "Actions",
  },
  groupKind: { agent: "Agent", team: "Agent team" } satisfies Record<
    HomeSessionKind,
    string
  >,
  groupCount: (count: number): string =>
    `${count} session${count === 1 ? "" : "s"}`,
  states: { open: "Open session", paused: "Paused session" } satisfies Record<
    "open" | "paused",
    string
  >,
  groupState: {
    running: "Running",
    paused: "Paused",
    stopped: "On no runtime",
    team: "Agent team",
  } satisfies Record<HomeGroupState, string>,
  groupStateHint: {
    running: "Its runtime runs: its sessions are open on it",
    paused: "Its runtime is in its pause: Resume resumes it, with its sessions",
    stopped:
      "No runtime runs it now: its sessions are kept here; launch it again to talk to it",
    team: "The runs of an agent team",
  } satisfies Record<HomeGroupState, string>,
  openSession: "Open session",
  openSessionHint: "Open this conversation in the Datalayer Chat",
  chat: "Chat",
  chatHint: "Go on with this conversation, in the Datalayer Chat",
  plays: "Plays",
  playsHint: "This agent’s plays, in the Studio on Datalayer",
  edit: (name: string): string => `Edit ${name}`,
  editHint: "Its own page in the Studio on Datalayer, where it is built",
  sharedApp: "An agent shared with you",
  runtime: (uid: string): string => `On Datalayer runtime ${uid}`,
  turns: (count: number): string => `${count} turn${count === 1 ? "" : "s"}`,
  notListed: (count: number, forms: readonly string[]): string =>
    `${count === 1 ? "A session names its application" : `${count} sessions name their application`} ${forms
      .map((form) => `“${form}”`)
      .join(
        ", ",
      )}: neither an agent’s uid, nor agent:<agent>, nor team:<team>. ${count === 1 ? "It is" : "They are"} not listed.`,
} as const;

// What the host lists.

/**
 * The agent each runtime runs, by the runtime's uid: the Operator's Agent
 * uid its record names (`agent_uid`), as the web's Sessions table finds an
 * agent's runtime. A runtime that names none is left out.
 *
 * @param records - The runtimes' raw records.
 *
 * @returns Runtime uid to Agent uid.
 */
export function runtimeAppsOf(
  records: readonly Record<string, unknown>[],
): Record<string, string> {
  const apps: Record<string, string> = {};
  for (const record of records) {
    const uid = typeof record.uid === "string" ? record.uid : "";
    const app = typeof record.agent_uid === "string" ? record.agent_uid : "";
    if (uid && app) {
      apps[uid] = app;
    }
  }
  return apps;
}

/**
 * The key `homeSessionsOf` gives the session an entry was listed from.
 *
 * @param entry - A listed entry.
 *
 * @returns `<place>:<SESSION_ULID>`.
 */
export function entryKeyOf(entry: SessionEntry): string {
  return `${placeKey(entry.place)}:${entry.row.uid.toUpperCase()}`;
}

/**
 * Home's sessions with what the web's Sessions table says of each: the
 * entry each was listed from is found by the key `homeSessionsOf` gives.
 *
 * @param sessions - `homeSessionsOf`'s rows.
 * @param byKey - The entries they were listed from, by {@link entryKeyOf}.
 *
 * @returns The rows, each with its application, agent, turns, lineage and start.
 *
 * @throws Error when a row was listed from no entry.
 */
export function listedHomeSessionsOf(
  sessions: readonly HomeSession[],
  byKey: ReadonlyMap<string, SessionEntry>,
): HomeSessionListed[] {
  return sessions.map((session) => {
    const entry = byKey.get(session.key);
    if (!entry) {
      throw new Error(`Home listed session ${session.key} from no entry.`);
    }
    return {
      ...session,
      application: entry.application.key,
      agentSaid: sessionAgentSaid(entry.row),
      turns: entry.row.turns,
      lineageSaid: sessionLineageSaid(entry.row),
      startedAt: entry.row.startedAt,
    };
  });
}

// The sessions, named and grouped.

/** What the record names a catalogue agent's session with, before its agentspec's id. */
export const AGENT_APP_PREFIX = "agent:";

/** What the record names a team run's application with, before its team's id. */
export const TEAM_APP_PREFIX = "team:";

/** An agent's uid: a ULID, 26 characters of Crockford's base32. */
const AGENT_UID = /^[0-9A-HJKMNP-TV-Z]{26}$/i;

/**
 * What a session is of, from the application its record names. A session
 * of a runtime on this machine is its agentspec's.
 *
 * @param session - The session's application and place.
 *
 * @returns The kind; `null` for a Datalayer record in none of the three forms.
 */
export function sessionKindOf(
  session: Pick<HomeSessionListed, "application" | "place">,
): HomeSessionKind | null {
  if (session.place.kind === "local") {
    return "agent";
  }
  if (session.application.startsWith(AGENT_APP_PREFIX)) {
    return "agent";
  }
  if (session.application.startsWith(TEAM_APP_PREFIX)) {
    return "team";
  }
  return AGENT_UID.test(session.application) ? "agent" : null;
}

/** One session as Home lists it: the row, the agent it is listed under, its details. */
export interface HomeSessionLine {
  session: HomeSessionListed;
  kind: HomeSessionKind;
  /** The agent it is listed under: its application, in its place. */
  groupKey: string;
  /** The agent's name, as the web names it. */
  appName: string;
  /** One of the person's own agents: its uid, for its plays and its page; `""` otherwise. */
  ownApp: string;
  /** Its agent, its turns, where it comes from, where it runs. */
  details: string;
}

/**
 * Where an open session runs, in words: a Datalayer runtime by its uid, a
 * runtime of this machine by its folder.
 *
 * @param session - A listed session, local or on Datalayer.
 *
 * @returns The words; `""` for a paused one.
 */
export function runsOnSaid(session: HomeSessionListed): string {
  if (session.state !== "open") {
    return "";
  }
  if (session.place.kind === "local") {
    return session.where;
  }
  return session.runtimeUid
    ? HOME_SESSIONS_WORDS.runtime(session.runtimeUid)
    : "";
}

/**
 * The name of the agent a session is listed under, as the web's Sessions
 * table names it (`sessionEntryOf`): one of the person's agents by its name;
 * another agent's *An agent shared with you*; a catalogue agent by its
 * agentspec; a team run by its team; a local runtime's session by the
 * agentspec its runtime names.
 *
 * @param session - A listed session whose agent is named.
 * @param kind - What it is of.
 * @param names - The person's agents' names, by uid.
 *
 * @returns Its agent's Agent Studio name, or the shared-agent wording.
 */
export function appNameOf(
  session: HomeSessionListed,
  kind: HomeSessionKind,
  names: ReadonlyMap<string, string>,
): string {
  if (session.place.kind === "local") {
    return session.agent;
  }
  if (kind === "team") {
    return session.application.slice(TEAM_APP_PREFIX.length);
  }
  if (session.application.startsWith(AGENT_APP_PREFIX)) {
    return session.application.slice(AGENT_APP_PREFIX.length);
  }
  return names.get(session.application) ?? HOME_SESSIONS_WORDS.sharedApp;
}

/**
 * The sessions Home lists, each with its agent's name and its details, and
 * the sentence for those it cannot list.
 *
 * @param sessions - The host's rows.
 * @param apps - The person's own agents.
 *
 * @returns The lines, and the sentence (`""` when every session is listed).
 */
export function homeSessionLinesOf(
  sessions: readonly HomeSessionListed[],
  apps: readonly HomeApp[],
): { lines: HomeSessionLine[]; notListed: string } {
  const names = new Map(apps.map((app) => [app.uid, app.name]));
  const lines: HomeSessionLine[] = [];
  const unknown: string[] = [];
  for (const session of sessions) {
    const kind = sessionKindOf(session);
    if (!kind) {
      unknown.push(session.application);
      continue;
    }
    lines.push({
      session,
      kind,
      groupKey:
        session.place.kind === "local"
          ? `${placeKey(session.place)}|${session.application}`
          : session.application,
      appName: appNameOf(session, kind, names),
      ownApp:
        session.place.kind === "datalayer" && names.has(session.application)
          ? session.application
          : "",
      details: [
        session.agentSaid,
        HOME_SESSIONS_WORDS.turns(session.turns),
        session.lineageSaid,
        runsOnSaid(session),
      ]
        .filter(Boolean)
        .join(" · "),
    });
  }
  return {
    lines,
    notListed: unknown.length
      ? HOME_SESSIONS_WORDS.notListed(unknown.length, [...new Set(unknown)])
      : "",
  };
}

/** An agent's group: its header row and its sessions under it. */
export interface HomeSessionGroup {
  key: string;
  name: string;
  kind: HomeSessionKind;
  /** One of the person's own agents: its uid; `""` otherwise. */
  ownApp: string;
  state: HomeGroupState;
  /** The runtime that runs it, when one of the person's is listed: its actions are the header's. */
  runtime?: HomeAgent;
  lines: HomeSessionLine[];
}

const lower = (uid: string): string => uid.toLowerCase();

/**
 * The runtime of the person's that runs an agent: a saved agent's by the
 * Agent its record names (`agent_uid`), a catalogue agent's by the runtime
 * its sessions run on; a running one before another.
 *
 * @param key - The group's key: the agent's uid, or a local runtime and agent.
 * @param lines - Its sessions.
 * @param agents - The person's runtimes.
 * @param runtimeApps - Runtime uid to Agent uid.
 *
 * @returns The runtime, when one is listed.
 */
function runtimeOfGroup(
  key: string,
  lines: readonly HomeSessionLine[],
  agents: readonly HomeAgent[],
  runtimeApps: Readonly<Record<string, string>>,
): HomeAgent | undefined {
  const held = new Set(
    lines.map((line) => lower(line.session.runtimeUid)).filter(Boolean),
  );
  const candidates = agents.filter((agent) =>
    AGENT_UID.test(key)
      ? runtimeApps[agent.uid] === key
      : held.has(lower(agent.uid)),
  );
  return candidates.find((agent) => agent.state === "running") ?? candidates[0];
}

/**
 * The sessions grouped by the agent they are listed under, as the web's
 * `sessionsByAgentOf` groups them: each group in the order its first session
 * comes (most recently active first), each saying where its agent stands —
 * running or paused on a runtime of the person's, on no runtime, a team's
 * runs. A local runtime's agent runs: its runtime answered for its sessions.
 *
 * @param lines - The lines, most recently active first.
 * @param agents - The person's runtimes.
 * @param runtimeApps - Runtime uid to Agent uid.
 *
 * @returns One group per agent, in the order of their first session.
 */
export function homeSessionGroupsOf(
  lines: readonly HomeSessionLine[],
  agents: readonly HomeAgent[],
  runtimeApps: Readonly<Record<string, string>>,
): HomeSessionGroup[] {
  const groups = new Map<string, HomeSessionGroup>();
  for (const line of lines) {
    const group = groups.get(line.groupKey);
    if (group) {
      group.lines.push(line);
    } else {
      groups.set(line.groupKey, {
        key: line.groupKey,
        name: line.appName,
        kind: line.kind,
        ownApp: line.ownApp,
        state: "stopped",
        lines: [line],
      });
    }
  }
  return [...groups.values()].map((group): HomeSessionGroup => {
    if (group.kind === "team") {
      return { ...group, state: "team" };
    }
    if (group.lines[0]?.session.place.kind === "local") {
      return { ...group, state: "running" };
    }
    const runtime = runtimeOfGroup(group.key, group.lines, agents, runtimeApps);
    if (!runtime) {
      return group;
    }
    return {
      ...group,
      runtime,
      state: runtime.state === "paused" ? "paused" : "running",
    };
  });
}

/**
 * A runtime's name as Home shows it: the agent it runs, by its name in
 * Agent Studio, when its record names one the person has; else
 * agent-runtimes' (`homeAgentOf`: given name, agentspec, uid), as the web.
 *
 * @param agent - The runtime.
 * @param runtimeApps - Runtime uid to Agent uid.
 * @param apps - The person's own agents.
 *
 * @returns The Agent Studio name of the agent it runs, else agent-runtimes' name.
 */
export function agentNameOf(
  agent: HomeAgent,
  runtimeApps: Readonly<Record<string, string>>,
  apps: readonly HomeApp[],
): string {
  const app = runtimeApps[agent.uid];
  return (app && apps.find((each) => each.uid === app)?.name) || agent.name;
}

/**
 * The line beside the heading: the agents on — a runtime running or
 * changing, or an agent holding an open session, each agent once — and the
 * sessions open and paused.
 *
 * @param read - The host's agents and what each runtime runs.
 * @param groups - The sessions, grouped.
 *
 * @returns The counts line, e.g. *2 agents on · 6 sessions open · 1 paused*.
 */
export function nowSaid(
  read: Pick<AgentsHomeState, "agents" | "runtimeApps">,
  groups: readonly HomeSessionGroup[],
): string {
  const on = new Set<string>();
  for (const agent of read.agents) {
    if (agent.state === "running" || agent.state === "changing") {
      on.add(read.runtimeApps[agent.uid] || agent.uid);
    }
  }
  for (const group of groups) {
    if (group.lines.some((line) => line.session.state === "open")) {
      on.add(
        group.runtime
          ? read.runtimeApps[group.runtime.uid] || group.runtime.uid
          : group.key,
      );
    }
  }
  const lines = groups.flatMap((group) => group.lines);
  const open = lines.filter((line) => line.session.state === "open").length;
  const paused = lines.filter((line) => line.session.state === "paused").length;
  return [
    `${on.size} ${on.size === 1 ? "agent" : "agents"} on`,
    `${open} ${open === 1 ? "session" : "sessions"} open`,
    ...(paused ? [`${paused} paused`] : []),
  ].join(" · ");
}
