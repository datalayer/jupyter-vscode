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
 * that is not theirs *An agent shared with you* (said unnamed when their
 * agents could not be read: whose it is is then unknown), a catalogue agent
 * (`agent:<spec>`) by its agentspec, a team run (`team:<team>`) by its team
 * — and a runtime by the agent it runs, when it names one. A session whose
 * record names its application in none of these forms is said, not listed,
 * as on the web.
 *
 * Every runtime of the person's is listed By agent: one that runs no
 * listed session has its own header row, with its actions and no session
 * under it. A session on Datalayer is listed under the runtime its record
 * names: two runtimes of one agent are two rows, each with its own sessions
 * and its own actions — never one runtime's actions over another's
 * sessions. Where an agent stands is the runtime its sessions record: a
 * phase under way (*Starting*, *Pausing*, *Resuming*) is said as such, never
 * *Running*; a session of this machine runs only where a local runtime
 * holds it.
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
  HomeAgentState,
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
export type HomeGroupState =
  "running" | "changing" | "paused" | "stopped" | "team";

/** What a session is of: an agent, or an agent team's run. */
export type HomeSessionKind = "agent" | "team";

/** The web's words, in one place. */
export const HOME_SESSIONS_WORDS = {
  /** The block's heading. */
  title: "Sessions",
  /** The link to every session. */
  allSessions: "See all sessions",
  /** What that link opens. */
  allSessionsHint:
    "Every session, open, paused and ended, in the Agent Server view",
  /** The switch between the two views. */
  view: {
    /** The switch's label. */
    label: "Sessions view",
    /** Each view's label and hint. */
    views: {
      /** By agent. */
      grouped: {
        /** Its label. */
        label: "By agent",
        /** Its hint. */
        hint: "Your sessions grouped under their agent",
      },
      /** The two lists. */
      separate: {
        /** Its label. */
        label: "Separate",
        /** Its hint. */
        hint: "Sessions and agents in two lists",
      },
    } satisfies Record<HomeSessionsView, { label: string; hint: string }>,
    /** The By agent table's label. */
    table: "Open and paused sessions, by agent",
  },
  /** The By agent table's columns. */
  columns: {
    /** The session's name. */
    session: "Session",
    /** Open or paused. */
    state: "State",
    /** Its agent, turns, lineage, where it runs. */
    details: "Details",
    /** When it started. */
    started: "Started",
    /** Its ways on. */
    actions: "Actions",
  },
  /** What a header row says its group is of. */
  groupKind: { agent: "Agent", team: "Agent team" } satisfies Record<
    HomeSessionKind,
    string
  >,
  /**
   * How many sessions a header row holds.
   *
   * @param count - The sessions in the row.
   *
   * @returns E.g. *2 sessions*.
   */
  groupCount: (count: number): string =>
    `${count} session${count === 1 ? "" : "s"}`,
  /** A session's state. */
  states: { open: "Open session", paused: "Paused session" } satisfies Record<
    "open" | "paused",
    string
  >,
  /** Where a header row's agent stands. */
  groupState: {
    running: "Running",
    changing: "Changing",
    paused: "Paused",
    stopped: "On no runtime",
    team: "Agent team",
  } satisfies Record<HomeGroupState, string>,
  /** What each of those means. */
  groupStateHint: {
    running: "Its runtime runs: its sessions are open on it",
    changing:
      "Its runtime is starting, pausing or resuming: Home reads it again until it settles",
    paused: "Its runtime is in its pause: Resume resumes it, with its sessions",
    stopped:
      "No runtime runs it now: its sessions are kept here; launch it again to talk to it",
    team: "The runs of an agent team",
  } satisfies Record<HomeGroupState, string>,
  /** A session's Open. */
  openSession: "Open session",
  /** What Open does. */
  openSessionHint: "Open this conversation in the Datalayer Chat",
  /** A session's Chat. */
  chat: "Chat",
  /** What Chat does. */
  chatHint: "Go on with this conversation, in the Datalayer Chat",
  /** An own agent's Audits. */
  audits: "Audits",
  /** What Audits opens. */
  auditsHint: "This agent’s audits, in the Studio on Datalayer",
  /**
   * An own agent's Edit, by its name.
   *
   * @param name - The agent's name.
   *
   * @returns E.g. *Edit reports-agent*.
   */
  edit: (name: string): string => `Edit ${name}`,
  /** What Edit opens. */
  editHint: "Its own page in the Studio on Datalayer, where it is built",
  /** Another person's agent. */
  sharedApp: "An agent shared with you",
  /** An agent not named because the person's agents could not be read. */
  unreadApp: "An agent whose name could not be read",
  /**
   * Where an open session runs on Datalayer.
   *
   * @param uid - The ULID of the runtime the session runs on.
   *
   * @returns The sentence naming the runtime.
   */
  runtime: (uid: string): string => `On Datalayer runtime ${uid}`,
  /**
   * How many turns a session has.
   *
   * @param count - The session's turns.
   *
   * @returns E.g. *3 turns*.
   */
  turns: (count: number): string => `${count} turn${count === 1 ? "" : "s"}`,
  /**
   * The sentence for sessions whose record names no known form.
   *
   * @param count - The sessions not listed.
   * @param forms - The forms their records name.
   *
   * @returns The sentence.
   */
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
 * @returns The rows, each with its application, agent, turns, lineage and
 * start, and on this machine the folder of the runtime that holds it.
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
      mode: entry.row.mode,
      turns: entry.row.turns,
      lineageSaid: sessionLineageSaid(entry.row),
      startedAt: entry.row.startedAt,
      heldIn:
        entry.place.kind === "local" && entry.row.held === true
          ? entry.place.folder
          : "",
    };
  });
}

// The sessions, named and grouped.

/** What the record names a catalogue agent's session with, before its agentspec's id. */
export const AGENT_APP_PREFIX = "agent:";

/** What the record names a team run's application with, before its team's id. */
export const TEAM_APP_PREFIX = "team:";

// cspell:ignore Crockford HJKMNP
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
  /** One of the person's own agents: its uid, for its audits and its page; `""` otherwise. */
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
    return session.heldIn ? session.where : "";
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
 * agentspec its runtime names. When the person's agents could not be read,
 * an agent not named is said unnamed: whose it is is not known.
 *
 * @param session - A listed session whose agent is named.
 * @param kind - What it is of.
 * @param names - The person's agents' names, by uid.
 * @param appsRead - Whether the person's agents were read.
 *
 * @returns Its agent's Agent Studio name, or the shared or unnamed wording.
 */
export function appNameOf(
  session: HomeSessionListed,
  kind: HomeSessionKind,
  names: ReadonlyMap<string, string>,
  appsRead: boolean,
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
  return (
    names.get(session.application) ??
    (appsRead ? HOME_SESSIONS_WORDS.sharedApp : HOME_SESSIONS_WORDS.unreadApp)
  );
}

/** What a local session's group key starts with when no local runtime holds it. */
const NOT_HELD_LOCAL = "local";

/** What a runtime's own group key starts with, when it runs no listed session. */
const RUNTIME_GROUP = "runtime:";

/**
 * A uid as Home compares it: the runtimes service and the records differ in case.
 *
 * @param uid - A runtime's uid.
 *
 * @returns The uid in lower case.
 */
const lower = (uid: string): string => uid.toLowerCase();

/**
 * The agent a session is listed under: on Datalayer, its application on the
 * runtime its record names (open or paused), its application alone when it
 * names none or it is a team's run; on this machine, its application in the
 * runtime that holds it — or, held by none (paused, or open in another
 * host), apart from every runtime's, whichever runtime listed it.
 *
 * @param session - A listed session.
 * @param kind - What it is of.
 *
 * @returns The key of the group it is listed in.
 */
export function groupKeyOf(
  session: HomeSessionListed,
  kind: HomeSessionKind,
): string {
  if (session.place.kind !== "local") {
    return kind === "agent" && session.runtimeUid
      ? `${session.application}|${lower(session.runtimeUid)}`
      : session.application;
  }
  return session.heldIn
    ? `${placeKey({ ...session.place, folder: session.heldIn })}|${session.application}`
    : `${NOT_HELD_LOCAL}|${session.application}`;
}

/**
 * The sessions Home lists, each with its agent's name and its details, and
 * the sentence for those it cannot list. A session of this machine no local
 * runtime holds is listed once, whichever runtimes listed it: both views and
 * the counts read these lines.
 *
 * @param sessions - The host's rows, most recently active first.
 * @param read - The person's own agents, and whether they were read.
 *
 * @returns The lines in the rows' order, and the sentence (`""` when every
 * session is listed).
 */
export function homeSessionLinesOf(
  sessions: readonly HomeSessionListed[],
  read: Pick<AgentsHomeState, "apps" | "appsRead">,
): { lines: HomeSessionLine[]; notListed: string } {
  const names = new Map(read.apps.map((app) => [app.uid, app.name]));
  const lines: HomeSessionLine[] = [];
  const unknown: string[] = [];
  // The local sessions no runtime holds, already listed, by their group and uid.
  const notHeld = new Set<string>();
  for (const session of sessions) {
    const kind = sessionKindOf(session);
    if (!kind) {
      unknown.push(session.application);
      continue;
    }
    const groupKey = groupKeyOf(session, kind);
    if (session.place.kind === "local" && !session.heldIn) {
      const once = `${groupKey}\n${session.uid}`;
      if (notHeld.has(once)) {
        continue;
      }
      notHeld.add(once);
    }
    lines.push({
      session,
      kind,
      groupKey,
      appName: appNameOf(session, kind, names, read.appsRead),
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
  /** Its sessions; none for a runtime that runs no listed session. */
  lines: HomeSessionLine[];
}

/** Where an agent stands, from its runtime's state: a phase under way is `changing`. */
const GROUP_STATE_OF_RUNTIME: Readonly<Record<HomeAgentState, HomeGroupState>> =
  {
    running: "running",
    changing: "changing",
    paused: "paused",
    other: "stopped",
  };

/**
 * The sessions grouped by the agent they are listed under, as the web's
 * `sessionsByAgentOf` groups them, each group in the order its first
 * session comes (most recently active first); then each runtime of the
 * person's that runs none of them, in the order the runtimes are listed
 * (running, changing, paused), its header row alone.
 *
 * Each group says where its agent stands. A group on Datalayer is the
 * sessions of one agent on the one runtime their records name
 * (`runtimeUid`, its key): it stands as that runtime does — running,
 * changing (its phase said), paused — and its header's actions are that
 * runtime's; on no runtime when that runtime is not one of the person's
 * listed, or the records name none. Another runtime of the same agent is
 * never taken in its place: every runtime holding a listed session is its
 * group's, and only a runtime holding none gets a header row alone. On this
 * machine, an agent runs where a local runtime holds its sessions, and
 * stands on no runtime when none holds them. A team's runs are a team's.
 * One pass over the sessions and one over the runtimes, runtimes looked up
 * by uid.
 *
 * @param lines - The lines, most recently active first.
 * @param read - The person's runtimes, the agent each runs, their own agents.
 *
 * @returns The session groups in the order of their first session, then the runtimes with none.
 */
export function homeSessionGroupsOf(
  lines: readonly HomeSessionLine[],
  read: Pick<AgentsHomeState, "agents" | "runtimeApps" | "apps">,
): HomeSessionGroup[] {
  const { agents, runtimeApps, apps } = read;
  const byUid = new Map(agents.map((agent) => [lower(agent.uid), agent]));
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
  const claimed = new Set<string>();
  const sessionGroups = [...groups.values()].map((group): HomeSessionGroup => {
    if (group.kind === "team") {
      return { ...group, state: "team" };
    }
    const first = group.lines[0]?.session;
    if (first?.place.kind === "local") {
      // Its key holds the runtime that holds its sessions, when one does.
      return { ...group, state: first.heldIn ? "running" : "stopped" };
    }
    // Its key holds the one runtime its sessions' records name, when they name one.
    const runtime = first?.runtimeUid
      ? byUid.get(lower(first.runtimeUid))
      : undefined;
    if (!runtime) {
      return group;
    }
    claimed.add(runtime.uid);
    return {
      ...group,
      runtime,
      state: GROUP_STATE_OF_RUNTIME[runtime.state],
    };
  });
  const owned = new Set(apps.map((app) => app.uid));
  const runtimeGroups = agents
    .filter((agent) => !claimed.has(agent.uid))
    .map((agent): HomeSessionGroup => {
      const app = runtimeApps[agent.uid] ?? "";
      return {
        key: `${RUNTIME_GROUP}${agent.uid}`,
        name: agentNameOf(agent, runtimeApps, apps),
        kind: "agent",
        ownApp: owned.has(app) ? app : "",
        state: GROUP_STATE_OF_RUNTIME[agent.state],
        runtime: agent,
        lines: [],
      };
    });
  return [...sessionGroups, ...runtimeGroups];
}

/**
 * Where an agent stands, in words: a runtime changing by its phase
 * (*Starting*, *Pausing*, *Resuming*), never *Running*.
 *
 * @param group - The group's key, state and runtime.
 *
 * @returns The word its header row says.
 *
 * @throws Error when a changing group has no runtime to say the phase of.
 */
export function groupStateSaid(
  group: Pick<HomeSessionGroup, "key" | "state" | "runtime">,
): string {
  if (group.state !== "changing") {
    return HOME_SESSIONS_WORDS.groupState[group.state];
  }
  if (!group.runtime) {
    throw new Error(`The agent of group ${group.key} changes on no runtime.`);
  }
  const { phase } = group.runtime;
  return phase.charAt(0).toUpperCase() + phase.slice(1);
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
 * changing, or an agent holding an open session, each agent once — the
 * groups of one agent on several runtimes, or on one not listed, count it
 * once; on this machine only where a local runtime holds it — and the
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
    const held = group.lines.some(
      ({ session }) =>
        session.state === "open" &&
        (session.place.kind !== "local" || session.heldIn !== ""),
    );
    const first = group.lines[0]?.session;
    if (!held || !first) {
      continue;
    }
    if (group.runtime) {
      on.add(read.runtimeApps[group.runtime.uid] || group.runtime.uid);
    } else if (first.place.kind === "local") {
      // Its key holds the local runtime that holds it.
      on.add(group.key);
    } else {
      // Its key holds a runtime not listed: the agent once, by its application.
      on.add(first.application);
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
