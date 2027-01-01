/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The person's agents and sessions on the *Datalayer* Home page, and what
 * each row does: open (join) a session in the Datalayer Chat, a new session
 * on a running agent (the chat with that agent picked), pause, resume and
 * remove an agent or a session — a removal confirmed first — every refusal
 * the service's own sentence on the page.
 *
 * What is listed is agent-runtimes' `portable/agentsHome` (the start
 * screen's lists, in a page): the agents from the runtimes service through
 * the SDK the extension already holds (`listRuntimes()`, each runtime's raw
 * record), the sessions from the Sessions view's own sources (Datalayer
 * through ai-agents, each local runtime over loopback), and the person's
 * own agents (`GET /api/runtimes/v1/agents`, the Agent Studio view's read),
 * whose names the page shows as the web's Sessions table does: every list
 * read at once, each one request. *Audits* and *Edit* open one of the
 * person's agents on Datalayer, as the web's links do. An agent's verbs go
 * to the runtimes service (`agentsLifecycleClient`: `POST
 * /api/runtimes/v1/runtimes/{uid}/pause|resume`, `DELETE …/{uid}`); a
 * session's to its agent's session API on the runtime that holds it
 * (`agentSessionsClient`: `resume`, `remove`, and `pauseSession`, which
 * pauses as `agent sessions pause` does). A session paused with its agent
 * is resumed by resuming its agent; one paused on its own before stays
 * paused then, and is resumed itself once its agent runs.
 *
 * @module commands/agentsHome
 */

import type { RuntimeDTO } from "@datalayer/agent-runtimes/lib/models/RuntimeDTO";
import {
  agentsLifecycleClient,
  HOME_WORDS,
  type HomeAgent,
  homeAgentsOf,
  type HomeSession,
  homeSessionsOf,
  pauseSession,
} from "@datalayer/agent-runtimes/lib/portable/agentsHome";
import { UNNAMED_SESSION } from "@datalayer/agent-runtimes/lib/portable/sessionInfo";
import {
  heldElsewhere,
  type SessionEntry,
} from "@datalayer/agent-runtimes/lib/portable/sessionList";
import { agentSessionsClient } from "@datalayer/agent-runtimes/lib/portable/sessions";
import * as vscode from "vscode";

import { OPEN_AGENT_COMMAND, type OpenAgentRequest } from "../chat/openSession";
import {
  openSessionRequestOf,
  refusalShown,
  sessionTargetOf,
  STUDIO_ORIGIN,
  studioAuditsUrl,
} from "../chat/sessionVerbs";
import type { SessionSources } from "../providers/sessionsTreeProvider";
import {
  entryKeyOf,
  listedHomeSessionsOf,
  runtimeAppsOf,
} from "../ui/home/homeSessions";
import type {
  AgentsHomeState,
  HomeApp,
  HomePageMessage,
  StudioAppPage,
} from "../ui/home/homeSnapshot";
import { openSessionInChat } from "./sessions";

/** What the agents and sessions are read from and acted on with. */
export interface AgentsHomeServices {
  /** Who is signed in, and their token. */
  authProvider: {
    /** The person's token; empty when signed out. */
    getToken(): string;
    /** Whether someone is signed in. */
    isAuthenticated(): boolean;
  };
  /** The SDK's runtimes, as the Agents view lists them. */
  listRuntimes(): Promise<RuntimeDTO[]>;
  /** The Sessions view's sources. */
  sources: SessionSources;
  /**
   * The person's own agents as Agent Studio lists them (`GET
   * /api/runtimes/v1/agents`): what sessions and runtimes are named by.
   * Refused with a sentence that says which list could not be read.
   */
  apps(): Promise<HomeApp[]>;
  /** The runtimes service's base URL. */
  runtimesUrl(): string;
  /** What changed is drawn again elsewhere: the Sessions and Agents views. */
  changed(): void;
}

/** An action asked by the page. */
export type AgentsAct = Extract<HomePageMessage, { type: "agents-act" }>;

/** The Home page's agents and sessions: read, and acted on. */
export class AgentsHome {
  /** Counts the reads: only the last one started fills the rows acted on. */
  private reads = 0;
  private agents: HomeAgent[] = [];
  private sessions: HomeSession[] = [];
  /** Each session's entry, by its key: the row its verbs need. */
  private entries = new Map<string, SessionEntry>();
  /** The person's own agents, last listed: the only ones Audits and Edit open. */
  private apps: HomeApp[] = [];
  /** Each agent's raw record, by its uid: the runtime's name the chat's picker keys it by. */
  private records = new Map<string, Record<string, unknown>>();

  /**
   * @param services - The sign-in, the SDK, the sessions' sources.
   */
  constructor(private readonly services: AgentsHomeServices) {}

  /**
   * Reads the agents and the sessions, each list on its own: one that is
   * refused leaves the other listed, its sentence in `problems`.
   *
   * @param said - What the last action did, said on the page.
   *
   * @returns The page's block.
   */
  async read(said = ""): Promise<AgentsHomeState> {
    const turn = ++this.reads;
    const { authProvider, sources } = this.services;
    const signedIn = authProvider.isAuthenticated();
    const problems: string[] = [];
    const locals = sources.local();
    // Every list at once, each one request: the runtimes, the sessions on
    // Datalayer and on each local runtime, the person's agents' names.
    const [runtimesRead, datalayerRead, appsRead, ...localsRead] =
      await Promise.allSettled([
        signedIn ? this.services.listRuntimes() : Promise.resolve([]),
        signedIn ? sources.datalayer() : Promise.resolve([]),
        signedIn ? this.services.apps() : Promise.resolve([]),
        ...locals.map((local) => local.list()),
      ]);
    const records: Record<string, unknown>[] = [];
    if (runtimesRead.status === "fulfilled") {
      for (const runtime of runtimesRead.value) {
        records.push(runtime.rawData() as unknown as Record<string, unknown>);
      }
    } else {
      problems.push(
        `Your agents could not be read: ${refusalShown(runtimesRead.reason)}`,
      );
    }
    const agents = homeAgentsOf(records);
    const entries: SessionEntry[] = [];
    if (datalayerRead.status === "fulfilled") {
      for (const listed of datalayerRead.value) {
        entries.push({
          ...listed,
          place: { kind: "datalayer" },
          elsewhere: false,
        });
      }
    } else {
      problems.push(
        `Your sessions on Datalayer could not be read: ${refusalShown(datalayerRead.reason)}`,
      );
    }
    for (const [index, local] of locals.entries()) {
      const read = localsRead[index];
      if (read?.status === "fulfilled") {
        for (const listed of read.value) {
          entries.push({
            ...listed,
            place: local.place,
            elsewhere: heldElsewhere(listed.row, local.place),
          });
        }
      } else {
        problems.push(
          `The sessions of ${local.place.kind === "local" ? local.place.folderName : "this machine"} could not be read: ${refusalShown(read?.reason)}`,
        );
      }
    }
    // An unread list is not an empty one: whose an agent is stays unknown.
    const apps = appsRead.status === "fulfilled" ? appsRead.value : [];
    if (appsRead.status === "rejected") {
      // The sentence says which list it is.
      problems.push(refusalShown(appsRead.reason));
    }
    const sessions = homeSessionsOf(entries, agents);
    const byKey = new Map(entries.map((entry) => [entryKeyOf(entry), entry]));
    const state: AgentsHomeState = {
      signedIn,
      agents,
      sessions: listedHomeSessionsOf(sessions, byKey),
      apps,
      appsRead: appsRead.status === "fulfilled",
      runtimeApps: runtimeAppsOf(records),
      problems,
      said,
    };
    if (turn !== this.reads) {
      // Read again since: the rows acted on are the later read's, not these.
      return state;
    }
    this.agents = agents;
    this.sessions = sessions;
    this.apps = apps;
    this.records = new Map(
      records.map((record) => [String(record.uid), record]),
    );
    this.entries = new Map(
      sessions.flatMap((session) => {
        const entry = byKey.get(session.key);
        return entry ? [[session.key, entry] as const] : [];
      }),
    );
    return state;
  }

  /**
   * Opens one of the person's agents on Datalayer: its audits, or its page in
   * the Studio. Only an agent of the person's last listed is opened.
   *
   * @param uid - The agent's uid.
   * @param page - Which of its pages.
   *
   * @returns Why it was not opened, in a sentence; `""` once VS Code says
   * it opened.
   */
  async openStudioApp(uid: string, page: StudioAppPage): Promise<string> {
    const app = this.apps.find((candidate) => candidate.uid === uid);
    if (!app) {
      return `${uid} is no agent of yours listed here: refresh, then try again.`;
    }
    const url =
      page === "audits"
        ? studioAuditsUrl(app.uid)
        : `${STUDIO_ORIGIN}/studio/agents/${encodeURIComponent(app.uid)}`;
    // VS Code answers false when it did not open the browser.
    const opened = await vscode.env.openExternal(vscode.Uri.parse(url));
    return opened
      ? ""
      : `VS Code did not open ${url}: open it in your browser.`;
  }

  /**
   * Does what a row asked, confirmed first when it removes.
   *
   * @param act - The page's message.
   *
   * @returns What was done, or why not, in a sentence; `""` when the person cancelled.
   */
  async act(act: AgentsAct): Promise<string> {
    try {
      const said =
        act.target === "agent"
          ? await this.actOnAgent(act.uid, act.action)
          : await this.actOnSession(act.key, act.action);
      if (said) {
        this.services.changed();
      }
      return said;
    } catch (error) {
      return refusalShown(error);
    }
  }

  /**
   * The lifecycle client, on the runtimes service with the person's token.
   *
   * @returns The client, made for this call.
   */
  private lifecycle(): ReturnType<typeof agentsLifecycleClient> {
    return agentsLifecycleClient({
      runtimesUrl: this.services.runtimesUrl(),
      getAccessToken: () => this.services.authProvider.getToken() || undefined,
      fetch: (input, init) => fetch(input, init),
    });
  }

  /**
   * Carries one action out on an agent, and says what happened.
   *
   * @param uid - Which agent the row is.
   * @param action - What the row asked for.
   *
   * @returns The sentence shown once it is done.
   */
  private async actOnAgent(
    uid: string,
    action: AgentsAct["action"],
  ): Promise<string> {
    const agent = this.agents.find((candidate) => candidate.uid === uid);
    if (!agent || !agent.actions.includes(action)) {
      return `${agent?.name ?? uid} does not offer ${action} now: refresh, then try again.`;
    }
    switch (action) {
      case "new-session": {
        const record = this.records.get(uid) ?? {};
        // The chat's picker keys a runtime by this name: never shown.
        const runtimeName =
          typeof record.runtime_name === "string" ? record.runtime_name : "";
        if (!runtimeName) {
          return `${agent.name} cannot be opened in the chat yet: the runtimes service has not said where it runs. Refresh, then try again.`;
        }
        const request: OpenAgentRequest = {
          uid,
          runtimeName,
          givenName: agent.name,
        };
        await vscode.commands.executeCommand(OPEN_AGENT_COMMAND, request);
        return "";
      }
      case "pause":
        await this.lifecycle().pause(uid);
        return HOME_WORDS.paused(agent.name);
      case "resume":
        await this.lifecycle().resume(uid);
        return HOME_WORDS.resumed(agent.name);
      case "remove": {
        const confirmed = await vscode.window.showWarningMessage(
          HOME_WORDS.confirmRemoveAgent(agent),
          { modal: true },
          HOME_WORDS.actions.remove,
        );
        if (confirmed !== HOME_WORDS.actions.remove) {
          return "";
        }
        await this.lifecycle().remove(uid);
        return HOME_WORDS.removed(agent.name);
      }
      default:
        return `${agent.name} does not offer ${action}.`;
    }
  }

  /**
   * Carries one action out on a session, and says what happened.
   *
   * @param key - The session's key as the page lists it.
   * @param action - What the row asked for.
   *
   * @returns The sentence shown once it is done.
   */
  private async actOnSession(
    key: string,
    action: AgentsAct["action"],
  ): Promise<string> {
    const session = this.sessions.find((candidate) => candidate.key === key);
    const entry = this.entries.get(key);
    if (!session || !entry || !session.actions.includes(action)) {
      return `${session?.name || key} does not offer ${action} now: refresh, then try again.`;
    }
    const name = session.name || UNNAMED_SESSION;
    if (action === "open") {
      await openSessionInChat(openSessionRequestOf(entry.place, entry.row));
      return "";
    }
    if (action === "resume" && session.resumeAgent) {
      // Paused with its agent: it comes back with its agent.
      const agent = this.agents.find((one) => one.uid === session.resumeAgent);
      await this.lifecycle().resume(session.resumeAgent);
      return HOME_WORDS.sessionResumedWithAgent(
        name,
        agent?.name ?? session.resumeAgent,
      );
    }
    if (action === "remove") {
      const confirmed = await vscode.window.showWarningMessage(
        HOME_WORDS.confirmRemoveSession(session),
        { modal: true },
        HOME_WORDS.actions.remove,
      );
      if (confirmed !== HOME_WORDS.actions.remove) {
        return "";
      }
    }
    const target = sessionTargetOf(
      entry.place,
      entry.row,
      this.agents.map((agent) => ({
        uid: agent.uid,
        runtimeName: "",
        ingress: agent.ingress,
      })),
    );
    if (typeof target === "string") {
      return target;
    }
    const client = agentSessionsClient({
      baseUrl: target.baseUrl,
      agentUid: session.agentUid,
      getAccessToken: () =>
        target.signed
          ? this.services.authProvider.getToken() || undefined
          : undefined,
      fetch: (input, init) => fetch(input, init),
    });
    switch (action) {
      case "pause":
        await pauseSession(client, session.uid);
        return HOME_WORDS.sessionPaused(name);
      case "resume":
        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: `Resuming ${name}…`,
          },
          () => client.resume(session.uid, { onEvent: () => undefined }),
        );
        await openSessionInChat(openSessionRequestOf(entry.place, entry.row));
        return HOME_WORDS.sessionResumed(name);
      case "remove":
        await client.remove(session.uid);
        return HOME_WORDS.sessionRemoved(name);
      default:
        return `${name} does not offer ${action}.`;
    }
  }
}
