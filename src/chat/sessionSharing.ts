/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Who a session of an agent on Datalayer is for, and who it is shared
 * with: what its chat's title bar draws (agent-runtimes'
 * `ChatSessionHeaderProvider`, the collaborators stack) and what its
 * *Share* dialog changes.
 *
 * AI Agents keeps the sharing of each session —
 * `GET|PUT {aiAgentsUrl}/api/ai-agents/v1/agents/sessions/{address}/sharing`,
 * the address being `<AGENT_ULID>:<SESSION_ULID>` — and answers
 * `{ sharing: { access }, owners, collaborators, everyone, may_share }`. A
 * session is shared with nobody until its person or the agent's owner
 * shares it, and only within the agent's collaborators (the people, teams
 * and organizations the agent's owner shares the agent with), each at no
 * more than the agent gives them. Somebody it is shared with reads who it
 * is shared with and changes nothing (`may_share` false).
 *
 * Read once for the session shown, by the extension host with the token
 * it holds ({@link readSessionSharing}): the sharing, then the names of the
 * people it names in one batch from IAM (`POST /api/iam/v1/users/bulk`).
 * The dialog shows that read and saves each change whole
 * ({@link saveSessionSharing}); nothing polls.
 *
 * Pure: no `vscode`, no React.
 *
 * @module chat/sessionSharing
 */

/** Read a session: list it, read it, follow it live, export it. */
export const SESSION_READ = "view";

/** Read a session and write in it. */
export const SESSION_WRITE = "execute";

/** A level a session is shared at. */
export type SessionLevel = typeof SESSION_READ | typeof SESSION_WRITE;

/** Who a session is shared with, or may be. */
export type SessionPrincipalKind = "user" | "team" | "organization";

/** The people, teams and organizations named at one level. */
export type SessionLevelLists = {
  userUids: string[];
  teamUids: string[];
  organizationUids: string[];
};

/** A session's sharing: who is named at each of its two levels. */
export type SessionSharing = {
  access: Record<SessionLevel, SessionLevelLists>;
};

/** A collaborator of the agent: who, and the most a session gives them. */
export type SessionCollaborator = {
  kind: SessionPrincipalKind;
  uid: string;
  level: SessionLevel;
};

/** Who a session is for, as the chat's title bar draws them (agent-runtimes' `SessionMember`). */
export type SessionMember = {
  kind: SessionPrincipalKind;
  uid: string;
  name: string;
  role: string;
};

/** A session's sharing as read for its chat: whom it names, who may be named, and the people's names. */
export type SessionSharingRead =
  | {
      ok: true;
      sharing: SessionSharing;
      /** The person who opened it; `""` when the service said none. */
      opener: string;
      collaborators: SessionCollaborator[];
      /** The agent is open to everyone: anybody with an account may be named. */
      everyone: boolean;
      /** The reader is its person or the agent's owner: they change it. */
      mayShare: boolean;
      /** The people's names, by uid, as IAM said them. */
      names: Record<string, string>;
      /** Who reads it: the person signed in, as the host knows them (no request). */
      me: string;
    }
  | { ok: false; message: string };

/** What sharing a session says, in its chat and its dialog. */
export const SESSION_SHARING_WORDS = {
  share: "Share",
  title: "Share this session",
  close: "Close",
  one: "The people, teams and organizations you name see this session in their sessions and read it; with Read and write they also write in it while it is open. Each message says who wrote it. They do not rename, delete or share it, pause or resume it, or change its settings and rules.",
  within:
    "A session is shared with the agent’s collaborators: the people, teams and organizations its owner shares the agent with. Removed from the agent, they lose its sessions at once.",
  noCollaborators:
    "This agent has no collaborators yet. Its owner first shares the agent, then its sessions can be shared with them.",
  everyone:
    "This agent is open to everyone: a session of it can be shared with anybody who has an account. Somebody new is named from the Sessions page of Datalayer on the web; here you change or remove who it is shared with.",
  noLonger: "No longer a collaborator of the agent: has no access",
  readsOnly: "Can only see the agent: reads its sessions",
  notShared: "Not shared",
  readOnlySharing:
    "Who this session is shared with. Only the person who opened it and the agent’s owner change it.",
  notSharedYet:
    "Shared with nobody: a session is shared only when its person or the agent’s owner shares it.",
  shareHint:
    "Who reads this session, and who writes in it, among the agent’s collaborators",
  opener: "Opened it",
  remove: "Remove",
  reading: "Reading who it is shared with…",
  read: "Read",
  readAndWrite: "Read and write",
  /**
   * Said on the level picker of somebody, for a screen reader.
   *
   * @param name - Whom the picker is for.
   *
   * @returns The picker's label.
   */
  levelOf: (name: string): string => `What ${name} does in it`,
  rules: "Whoever writes, the rules of the account the agent runs as apply.",
  signedOut: "Sign in to Datalayer to see who this session is shared with.",
} as const;

/**
 * A level as a service said it; `undefined` for what is none.
 *
 * @param raw - What the service said.
 *
 * @returns The level, or `undefined`.
 */
export const sessionLevelOf = (raw: unknown): SessionLevel | undefined =>
  raw === SESSION_READ || raw === SESSION_WRITE ? raw : undefined;

/**
 * What a level is called; a level that is none reads.
 *
 * @param level - The level, or `undefined` for none.
 *
 * @returns Its label.
 */
export const sessionLevelLabel = (level: unknown): string =>
  level === SESSION_WRITE
    ? SESSION_SHARING_WORDS.readAndWrite
    : SESSION_SHARING_WORDS.read;

/** A session's address: the agent's ULID and the session's, by a colon. */
const ADDRESS = /^[0-9A-Za-z]{26}:[0-9A-Za-z]{26}$/;

/**
 * Whether a value is a session's address, `<AGENT_ULID>:<SESSION_ULID>`.
 *
 * @param value - What is checked.
 *
 * @returns Whether it is one.
 */
export const isSessionAddress = (value: unknown): value is string =>
  typeof value === "string" && ADDRESS.test(value);

/**
 * The session's ULID in its address.
 *
 * @param address - The session's address, `<AGENT_ULID>:<SESSION_ULID>`.
 *
 * @returns The session's ULID.
 */
export const sessionUidOf = (address: string): string =>
  address.slice(address.indexOf(":") + 1);

const trimmed = (url: string): string => {
  let said = url;
  // By hand: a `/\/+$/` replace backtracks on many slashes.
  while (said.endsWith("/")) {
    said = said.slice(0, -1);
  }
  return said;
};

/**
 * Where one session's sharing is read and saved.
 *
 * @param aiAgentsUrl - The base URL of ai-agents.
 * @param address - The session's address, `<AGENT_ULID>:<SESSION_ULID>`.
 *
 * @returns Where it is read and saved.
 */
export const sessionSharingUrl = (
  aiAgentsUrl: string,
  address: string,
): string =>
  `${trimmed(aiAgentsUrl)}/api/ai-agents/v1/agents/sessions/${encodeURIComponent(address.toUpperCase())}/sharing`;

/**
 * Where IAM names people, many in one request.
 *
 * @param iamUrl - IAM's base URL.
 *
 * @returns Where IAM names many people at once.
 */
export const usersBulkUrl = (iamUrl: string): string =>
  `${trimmed(iamUrl)}/api/iam/v1/users/bulk`;

const LIST_OF: Record<SessionPrincipalKind, keyof SessionLevelLists> = {
  user: "userUids",
  team: "teamUids",
  organization: "organizationUids",
};

const KINDS = Object.keys(LIST_OF) as SessionPrincipalKind[];

const uids = (raw: unknown): string[] =>
  Array.isArray(raw)
    ? raw.filter((each): each is string => typeof each === "string" && !!each)
    : [];

/**
 * A sharing at the two levels a session has, as a service said it: nothing else is kept.
 *
 * @param raw - What the service said.
 *
 * @returns The sharing, at its two levels.
 */
export function sessionSharingOf(raw: unknown): SessionSharing {
  const access = ((raw as { access?: unknown } | null)?.access ?? {}) as Record<
    string,
    Record<string, unknown> | undefined
  >;
  const at = (level: SessionLevel): SessionLevelLists => ({
    userUids: uids(access[level]?.userUids),
    teamUids: uids(access[level]?.teamUids),
    organizationUids: uids(access[level]?.organizationUids),
  });
  const sharing: SessionSharing = {
    access: {
      [SESSION_READ]: at(SESSION_READ),
      [SESSION_WRITE]: at(SESSION_WRITE),
    },
  };
  return sharing;
}

/**
 * Everybody a sharing names, each once at the higher level they have.
 *
 * @param sharing - Whom it is shared with, at each level.
 *
 * @returns Who it is shared with.
 */
export function sessionSharedWith(
  sharing: SessionSharing,
): SessionCollaborator[] {
  const seen = new Set<string>();
  return ([SESSION_WRITE, SESSION_READ] as const).flatMap((level) =>
    KINDS.flatMap((kind) =>
      sharing.access[level][LIST_OF[kind]].flatMap((uid) => {
        const key = `${kind}:${uid}`;
        if (seen.has(key)) {
          return [];
        }
        seen.add(key);
        return [{ kind, uid, level }];
      }),
    ),
  );
}

/**
 * The level a sharing names somebody at; `undefined` when it does not.
 *
 * @param sharing - Whom it is shared with, at each level.
 * @param kind - Whether a person, a team or an organization.
 * @param uid - Their uid.
 *
 * @returns Their level, or `undefined`.
 */
export function sessionLevelIn(
  sharing: SessionSharing,
  kind: SessionPrincipalKind,
  uid: string,
): SessionLevel | undefined {
  const named = (level: SessionLevel): boolean =>
    sharing.access[level][LIST_OF[kind]].includes(uid);
  return named(SESSION_WRITE)
    ? SESSION_WRITE
    : named(SESSION_READ)
      ? SESSION_READ
      : undefined;
}

/**
 * A sharing with somebody at one level, or (`undefined`) at none: each is named once.
 *
 * @param sharing - Whom it is shared with, at each level.
 * @param kind - Whether a person, a team or an organization.
 * @param uid - Their uid.
 * @param level - The level, or `undefined` for none.
 *
 * @returns A new sharing.
 */
export function sessionSharingWith(
  sharing: SessionSharing,
  kind: SessionPrincipalKind,
  uid: string,
  level: SessionLevel | undefined,
): SessionSharing {
  const said = sessionSharingOf(sharing);
  for (const each of [SESSION_READ, SESSION_WRITE] as const) {
    const lists = said.access[each];
    lists[LIST_OF[kind]] = lists[LIST_OF[kind]].filter((one) => one !== uid);
    if (each === level) {
      lists[LIST_OF[kind]].push(uid);
    }
  }
  return said;
}

/**
 * The agent's collaborators a sharing answer names; what is not one is left out.
 *
 * @param raw - What the service said.
 *
 * @returns Each with the most a session gives them.
 */
export function collaboratorsOf(raw: unknown): SessionCollaborator[] {
  return (Array.isArray(raw) ? (raw as Record<string, unknown>[]) : []).flatMap(
    (each) => {
      const kind = String(each?.kind ?? "") as SessionPrincipalKind;
      const level = sessionLevelOf(each?.level);
      const uid = String(each?.uid ?? "");
      return KINDS.includes(kind) && level && uid ? [{ kind, uid, level }] : [];
    },
  );
}

/**
 * The levels a collaborator may be given: a read for somebody who only sees the agent.
 *
 * @param collaborator - The collaborator, with the most the agent gives them.
 *
 * @returns A read, or a read and a write.
 */
export const levelsOfferedTo = (
  collaborator: Pick<SessionCollaborator, "level">,
): SessionLevel[] =>
  collaborator.level === SESSION_WRITE
    ? [SESSION_READ, SESSION_WRITE]
    : [SESSION_READ];

/** One row of the sharing dialog. */
export type SessionSharingRow = {
  kind: SessionPrincipalKind;
  uid: string;
  level: SessionLevel | undefined;
  offered: SessionLevel[];
  collaborator: boolean;
};

/**
 * What the dialog offers: each collaborator with the level they have
 * (`undefined` for none) and the levels they may be given, then whoever
 * the sharing still names who is no collaborator any more — only removed.
 * Read only (`mayShare` false), whom it is shared with, nothing offered.
 * For an agent open to everyone, whom it is shared with, at either level.
 *
 * @param read - The session's sharing as read.
 *
 * @returns The dialog's rows.
 */
export function sessionSharingRows(
  read: Extract<SessionSharingRead, { ok: true }>,
): SessionSharingRow[] {
  const shared = sessionSharedWith(read.sharing);
  if (!read.mayShare) {
    return shared.map((each) => ({ ...each, offered: [], collaborator: true }));
  }
  if (read.everyone) {
    return shared.map((each) => ({
      ...each,
      offered: [SESSION_READ, SESSION_WRITE],
      collaborator: true,
    }));
  }
  const known = new Set(
    read.collaborators.map((each) => `${each.kind}:${each.uid}`),
  );
  return [
    ...read.collaborators.map((each) => {
      const offered = levelsOfferedTo(each);
      const held = sessionLevelIn(read.sharing, each.kind, each.uid);
      // A write the agent gives them no more is worth a read.
      return {
        kind: each.kind,
        uid: each.uid,
        level: held && !offered.includes(held) ? SESSION_READ : held,
        offered,
        collaborator: true,
      };
    }),
    ...shared
      .filter((each) => !known.has(`${each.kind}:${each.uid}`))
      .map((each) => ({ ...each, offered: [], collaborator: false })),
  ];
}

const KIND_WORDS: Record<SessionPrincipalKind, string> = {
  user: "",
  team: "Team ",
  organization: "Organization ",
};

/**
 * A principal's name: a person's as IAM said it, else a short handle of the uid, never the whole uid.
 *
 * @param names - The people's names, by uid.
 * @param kind - Whether a person, a team or an organization.
 * @param uid - Their uid.
 *
 * @returns The name drawn.
 */
export const principalNameOf = (
  names: Readonly<Record<string, string>>,
  kind: SessionPrincipalKind,
  uid: string,
): string =>
  (kind === "user" ? names[uid] : "") ||
  `${KIND_WORDS[kind]}@${uid.slice(0, 8).toLowerCase()}`;

/**
 * Who a session is for: its person first, then whoever it is shared with, each once.
 *
 * @param read - The session's sharing as read.
 *
 * @returns The members, its person first.
 */
export function sessionMembersOf(
  read: Extract<SessionSharingRead, { ok: true }>,
): SessionMember[] {
  const shared = sessionSharedWith(read.sharing).filter(
    (each) => !(each.kind === "user" && each.uid === read.opener),
  );
  return [
    ...(read.opener
      ? [
          {
            kind: "user" as const,
            uid: read.opener,
            name: principalNameOf(read.names, "user", read.opener),
            role: SESSION_SHARING_WORDS.opener,
          },
        ]
      : []),
    ...shared.map((each) => ({
      kind: each.kind,
      uid: each.uid,
      name: principalNameOf(read.names, each.kind, each.uid),
      role: sessionLevelLabel(each.level),
    })),
  ];
}

/**
 * The people a read names (its person, whom it is shared with, the collaborators): to be named by IAM.
 *
 * @param read - The session's sharing as read.
 *
 * @returns Their uids, sorted, each once.
 */
export function peopleOf(
  read: Omit<Extract<SessionSharingRead, { ok: true }>, "names">,
): string[] {
  return [
    ...new Set(
      [
        read.opener,
        ...sessionSharedWith(read.sharing)
          .filter((each) => each.kind === "user")
          .map((each) => each.uid),
        ...read.collaborators
          .filter((each) => each.kind === "user")
          .map((each) => each.uid),
      ].filter(Boolean),
    ),
  ].sort();
}

/**
 * The names IAM's bulk answer says, by uid: a person's first and last name, else their handle.
 *
 * @param body - IAM's answer.
 *
 * @returns The names, by uid.
 */
export function namesOf(body: unknown): Record<string, string> {
  const users = (body as { users?: unknown } | null)?.users;
  const names: Record<string, string> = {};
  for (const user of Array.isArray(users)
    ? (users as Record<string, unknown>[])
    : []) {
    const uid = typeof user?.uid === "string" ? user.uid : "";
    const full = [user?.first_name_t, user?.last_name_t]
      .filter(
        (each): each is string => typeof each === "string" && !!each.trim(),
      )
      .join(" ")
      .trim();
    const handle = typeof user?.handle_s === "string" ? user.handle_s : "";
    if (uid && (full || handle)) {
      names[uid] = full || `@${handle}`;
    }
  }
  return names;
}

/** What a read of a session's sharing needs of the world. */
export interface SessionSharingDeps {
  /** The base URL of ai-agents. */
  aiAgentsUrl: string;
  /** The base URL of IAM. */
  iamUrl: string;
  /** The person's token; `null` signed out. */
  token: string | null;
  /** The uid of the person signed in; `""` signed out. */
  me: string;
  /** How the requests are sent. */
  fetch: typeof fetch;
}

/**
 * A service's sentence for a refusal: its `detail` or `message`, else the status.
 *
 * @param response - The service's answer.
 * @param what - What was asked, for the sentence.
 *
 * @returns What is said of the refusal.
 */
async function sentenceOf(response: Response, what: string): Promise<string> {
  try {
    const body = (await response.json()) as {
      detail?: unknown;
      message?: unknown;
    };
    const said = body.detail ?? body.message;
    if (typeof said === "string" && said) {
      return said;
    }
  } catch {
    // The status says it.
  }
  return `${what} (${response.status}).`;
}

/**
 * Reads a session's sharing with the person's token, then names the
 * people it names in one request to IAM: two requests at most, whatever
 * the number of people. A refusal of the sharing is its sentence; names
 * IAM does not give are short handles.
 *
 * @param deps - The addresses, the token, `fetch`.
 * @param address - Where it is, `<AGENT_ULID>:<SESSION_ULID>`.
 *
 * @returns The read, or how it was refused. Never throws.
 */
export async function readSessionSharing(
  deps: SessionSharingDeps,
  address: string,
): Promise<SessionSharingRead> {
  if (!deps.token) {
    return { ok: false, message: SESSION_SHARING_WORDS.signedOut };
  }
  const authorization = { Authorization: `Bearer ${deps.token}` };
  let body: Record<string, unknown>;
  try {
    const response = await deps.fetch(
      sessionSharingUrl(deps.aiAgentsUrl, address),
      { headers: { Accept: "application/json", ...authorization } },
    );
    if (!response.ok) {
      return {
        ok: false,
        message: await sentenceOf(response, "The sharing could not be read"),
      };
    }
    body = (await response.json()) as Record<string, unknown>;
  } catch (error) {
    return {
      ok: false,
      message: `The sharing could not be read: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  if (body.success === false) {
    return {
      ok: false,
      message: String(body.message ?? "The sharing could not be read."),
    };
  }
  const owners = Array.isArray(body.owners)
    ? (body.owners as Array<{ uid?: unknown }>)
    : [];
  const read = {
    ok: true as const,
    sharing: sessionSharingOf(body.sharing),
    opener: typeof owners[0]?.uid === "string" ? owners[0].uid : "",
    collaborators: collaboratorsOf(body.collaborators),
    everyone: body.everyone === true,
    mayShare: body.may_share === true,
  };
  const people = peopleOf(read);
  let names: Record<string, string> = {};
  if (people.length > 0) {
    try {
      const response = await deps.fetch(usersBulkUrl(deps.iamUrl), {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authorization },
        body: JSON.stringify({ userIds: people }),
      });
      // Names only dress the stack: without them, short handles.
      names = response.ok ? namesOf(await response.json()) : {};
    } catch {
      names = {};
    }
  }
  return { ...read, names, me: deps.me };
}

/**
 * Saves a session's sharing whole, with the person's token.
 *
 * @param deps - The addresses, the token, `fetch`.
 * @param address - Where it is, `<AGENT_ULID>:<SESSION_ULID>`.
 * @param sharing - Whom it is shared with, at each level.
 *
 * @throws With the service's sentence when it refuses.
 */
export async function saveSessionSharing(
  deps: SessionSharingDeps,
  address: string,
  sharing: SessionSharing,
): Promise<void> {
  if (!deps.token) {
    throw new Error(SESSION_SHARING_WORDS.signedOut);
  }
  const response = await deps.fetch(
    sessionSharingUrl(deps.aiAgentsUrl, address),
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${deps.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(sessionSharingOf(sharing)),
    },
  );
  if (!response.ok) {
    throw new Error(
      await sentenceOf(response, "The sharing could not be saved"),
    );
  }
}

/**
 * A session's title as it is sent: trimmed, at most 200 characters
 * (ai-agents' and the runtime's limit).
 *
 * @param title - The title typed.
 *
 * @returns The title sent.
 *
 * @throws When it is longer than 200 characters.
 */
export function checkedSessionTitle(title: string): string {
  const said = title.trim();
  if (said.length > 200) {
    throw new Error(
      `A session's title has at most 200 characters, not ${said.length}.`,
    );
  }
  return said;
}

/**
 * Whether the reader renames the session: its person alone. Said from the
 * read the chat already holds, so drawing the title asks nothing.
 *
 * @param read - The session's sharing as read, or `null` while it is read.
 *
 * @returns Whether its title is edited in place.
 */
export const mayRenameSession = (read: SessionSharingRead | null): boolean =>
  Boolean(read?.ok && read.opener && read.opener === read.me);

/**
 * Where a session is renamed when it ended, and where its information is read.
 *
 * @param aiAgentsUrl - The base URL of ai-agents.
 * @param address - Where it is, `<AGENT_ULID>:<SESSION_ULID>`.
 * @param part - `""` for the session, `"/info"` for its information.
 *
 * @returns The URL at ai-agents.
 */
export const platformSessionUrl = (
  aiAgentsUrl: string,
  address: string,
  part: "" | "/info",
): string =>
  `${trimmed(aiAgentsUrl)}/api/ai-agents/v1/agents/sessions/${encodeURIComponent(address.toUpperCase())}${part}`;

/**
 * A session's information in one read (`GET …/sessions/{address}/info`):
 * its agent and whom it runs as, timing, turns, tokens, credits, runtime
 * and people, as ai-agents answers it. Read only when it is opened.
 *
 * @param deps - The addresses, the token, `fetch`.
 * @param address - Where it is, `<AGENT_ULID>:<SESSION_ULID>`.
 *
 * @returns The answer, whole, for agent-runtimes' `sessionInfoOf`.
 *
 * @throws With the service's sentence when it refuses.
 */
export async function readSessionInfo(
  deps: SessionSharingDeps,
  address: string,
): Promise<unknown> {
  if (!deps.token) {
    throw new Error(SESSION_SHARING_WORDS.signedOut);
  }
  const response = await deps.fetch(
    platformSessionUrl(deps.aiAgentsUrl, address, "/info"),
    {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${deps.token}`,
      },
    },
  );
  if (!response.ok) {
    throw new Error(
      await sentenceOf(response, "The session could not be read"),
    );
  }
  return response.json();
}

/**
 * Renames an ended session at ai-agents (`PATCH …/sessions/{address}`),
 * its person's alone; one a runtime holds is renamed there.
 *
 * @param deps - The addresses, the token, `fetch`.
 * @param address - Where it is, `<AGENT_ULID>:<SESSION_ULID>`.
 * @param title - Its new title.
 *
 * @returns The title as ai-agents kept it.
 *
 * @throws With the service's sentence when it refuses.
 */
export async function renameEndedSession(
  deps: SessionSharingDeps,
  address: string,
  title: string,
): Promise<string> {
  if (!deps.token) {
    throw new Error(SESSION_SHARING_WORDS.signedOut);
  }
  const response = await deps.fetch(
    platformSessionUrl(deps.aiAgentsUrl, address, ""),
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${deps.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ title: checkedSessionTitle(title) }),
    },
  );
  if (!response.ok) {
    throw new Error(
      await sentenceOf(response, "The session could not be renamed"),
    );
  }
  const body = (await response.json()) as { title?: unknown };
  return typeof body.title === "string" ? body.title : title.trim();
}
