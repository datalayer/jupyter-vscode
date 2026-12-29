/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The person's sessions and agents, the Home page's first block, as the
 * web's signed-in Home draws them: a *Sessions* heading with what is on
 * (*2 agents on · 6 sessions open*), a switch between **By agent** — one
 * table, each agent a header row (its name as Agent Studio names it,
 * *Agent*, how many, where it stands, its actions) with its open and paused
 * sessions under it — and **Separate**, the agents and the sessions in two
 * lists (the sessions cut to the first three and the last three past six,
 * with *show all*); *See all sessions* shows the Agent Server view. The
 * choice is kept in the page's state.
 *
 * A session's row says its state, its details (its agent, its turns, where
 * it runs), when it started, and its ways on: *Pause* or *Resume*, *Chat*
 * (the Datalayer Chat on it), *Plays* (its agent's plays on Datalayer, for
 * one of the person's agents) and *Remove*, confirmed by the host. An
 * agent's header row: *New session* on a running agent, pause, resume,
 * remove, and its page in the Studio. Beside them, *New*: a document, a
 * notebook, a spreadsheet or a deck (a pick in its menu creates one too).
 *
 * The rows' verbs and their words are agent-runtimes' `portable/agentsHome`;
 * the naming, the grouping and the web's words are `ui/home/homeSessions`,
 * the same as Datalayer Desktop's Home. The host reads and acts.
 *
 * @module webview/home/AgentsAndSessions
 */

import React, { useMemo, useState } from "react";
import {
  Button,
  CounterLabel,
  Flash,
  Heading,
  IconButton,
  Label,
  Link,
  RelativeTime,
  SegmentedControl,
  Text,
} from "@primer/react";
import { Box, BusyDots, Card, SplitButton } from "@datalayer/primer-addons";
import {
  ArrowRightIcon,
  CommentDiscussionIcon,
  FileIcon,
  FileMediaIcon,
  FoldIcon,
  type Icon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  NotebookIcon,
  PlusIcon,
  RowsIcon,
  SignInIcon,
  StackIcon,
  SyncIcon,
  TableIcon,
  TrashIcon,
  UnfoldIcon,
} from "@primer/octicons-react";
import {
  cutSessions,
  HOME_SESSIONS_SHOWN,
  HOME_WORDS,
  type HomeAction,
  type HomeAgent,
  STATE_MARKS,
} from "@datalayer/agent-runtimes/lib/portable/agentsHome";
import {
  type AgentsHomeState,
  HOME_ARTIFACTS,
  type HomeArtifact,
  type HomePageMessage,
} from "../../src/ui/home/homeSnapshot";
import {
  agentNameOf,
  HOME_SESSIONS_VIEWS,
  HOME_SESSIONS_WORDS as WORDS,
  type HomeGroupState,
  type HomeSessionGroup,
  type HomeSessionLine,
  type HomeSessionsView,
  groupStateSaid,
  homeSessionGroupsOf,
  homeSessionLinesOf,
  homeSessionsViewAt,
  nowSaid,
} from "../../src/ui/home/homeSessions";

/** The octicon of each action, the web's own. */
const ACTION_ICONS: Record<HomeAction, Icon> = {
  open: CommentDiscussionIcon,
  "new-session": PlusIcon,
  pause: PauseIcon,
  resume: PlayIcon,
  remove: TrashIcon,
};

/** Each view's mark on the switch, the web's own. */
const VIEW_ICONS: Record<HomeSessionsView, Icon> = {
  grouped: StackIcon,
  separate: RowsIcon,
};

/** Each artifact's mark in the *New* button. */
const ARTIFACT_ICONS: Record<HomeArtifact, Icon> = {
  document: FileIcon,
  notebook: NotebookIcon,
  spreadsheet: TableIcon,
  deck: FileMediaIcon,
};

/** The *New* button's menu: document, notebook, spreadsheet, deck. */
const NEW_OPTIONS = HOME_ARTIFACTS.map(({ artifact, label }) => ({
  value: artifact,
  label,
  icon: ARTIFACT_ICONS[artifact],
}));

/** The tone of the dot that says where an agent stands, in the theme's tokens. */
const GROUP_STATE_TONE: Record<HomeGroupState, string> = {
  running: "success.fg",
  changing: "accent.fg",
  paused: "attention.fg",
  stopped: "fg.subtle",
  team: "fg.subtle",
};

/** A cell of the sessions table: the padding and the rule above it. */
const CELL = {
  px: 3,
  py: 2,
  verticalAlign: "middle",
  borderTop: "1px solid",
  borderColor: "border.muted",
} as const;

/** A cell whose text stays on one line and is cut where the column ends. */
const ONE_LINE_CELL = {
  maxWidth: 0,
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
} as const;

/** One line, cut with an ellipsis. */
const ONE_LINE = {
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  minWidth: 0,
} as const;

const HEAD_CELL = {
  px: 3,
  py: 2,
  fontSize: 0,
  fontWeight: "semibold",
  color: "fg.muted",
} as const;

/** Props for {@link AgentsAndSessions}. */
export interface AgentsAndSessionsProps {
  /** What the host read last; undefined before it answered. */
  state: AgentsHomeState | undefined;
  /** Sends a message to the host. */
  post: (message: HomePageMessage) => void;
  /** The view the page opens on: the one kept, else By agent. */
  view: HomeSessionsView;
  /** Keeps the person's choice of view. */
  onView: (view: HomeSessionsView) => void;
}

/**
 * Where an agent stands, at its name: a dot in its tone and its word — a
 * runtime changing by its phase — said whole on hover.
 *
 * @param props - The component's props.
 * @param props.group - The agent's group.
 *
 * @returns The dot and its word; nothing for a team's runs.
 */
function GroupStateView({ group }: { group: HomeSessionGroup }) {
  const { state } = group;
  if (state === "team") {
    return null;
  }
  return (
    <Box
      as="span"
      title={WORDS.groupStateHint[state]}
      data-home-group-state={state}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 1,
        fontSize: 0,
        color: "fg.muted",
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}
    >
      <Box
        as="span"
        aria-hidden
        sx={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          bg: GROUP_STATE_TONE[state],
          flexShrink: 0,
        }}
      />
      {groupStateSaid(group)}
    </Box>
  );
}

/** The person's sessions and agents, with each row's actions. */
export function AgentsAndSessions({
  state,
  post,
  view,
  onView,
}: AgentsAndSessionsProps) {
  const [all, setAll] = useState(false);
  // The row whose action is under way: its buttons wait for the answer.
  const [busy, setBusy] = useState<string | null>(null);
  const [answered, setAnswered] = useState<AgentsHomeState | undefined>();
  if (state !== answered) {
    setAnswered(state);
    setBusy(null);
  }

  // The names, the groups and the line beside the heading: once per read.
  // Both views list the same lines: a session listed twice is listed once.
  const { lines, notListed } = useMemo(
    () =>
      homeSessionLinesOf(state?.sessions ?? [], {
        apps: state?.apps ?? [],
        appsRead: state?.appsRead ?? false,
      }),
    [state],
  );
  const groups = useMemo(
    () =>
      homeSessionGroupsOf(
        lines,
        state ?? { agents: [], runtimeApps: {}, apps: [] },
      ),
    [lines, state],
  );
  const nameOfAgent = (agent: HomeAgent): string =>
    agentNameOf(agent, state?.runtimeApps ?? {}, state?.apps ?? []);

  const onAgent = (agent: HomeAgent, action: HomeAction) => {
    setBusy(agent.uid);
    post({ type: "agents-act", target: "agent", uid: agent.uid, action });
  };
  const onSession = (key: string, action: HomeAction) => {
    setBusy(key);
    post({ type: "agents-act", target: "session", key, action });
  };
  const openStudio = (uid: string, page: "plays" | "edit") =>
    post({ type: "studio-app", uid, page });

  const signedIn = state?.signedIn ?? false;
  const cut = cutSessions(lines, all);

  const actionButtons = (
    id: string,
    name: string,
    actions: readonly HomeAction[],
    onAction: (action: HomeAction) => void,
  ) => (
    <Box sx={{ display: "flex", gap: 1, flexShrink: 0 }}>
      {actions.map((action) => (
        <IconButton
          key={action}
          icon={ACTION_ICONS[action]}
          size="small"
          variant="invisible"
          disabled={busy !== null}
          aria-label={`${HOME_WORDS.actions[action]} ${name}`}
          title={HOME_WORDS.actions[action]}
          data-home-action={action}
          data-home-row={id}
          onClick={() => onAction(action)}
        />
      ))}
    </Box>
  );

  const playsLink = (line: HomeSessionLine) =>
    line.ownApp ? (
      <Link
        as="button"
        title={WORDS.playsHint}
        aria-label={`${WORDS.plays} ${line.appName}`}
        data-home-session-link="plays"
        sx={{ fontSize: 1 }}
        onClick={() => openStudio(line.ownApp, "plays")}
      >
        {WORDS.plays}
      </Link>
    ) : null;

  // By agent: the web's Sessions table.

  /** One session's row of its agent's group. */
  const tableRow = (line: HomeSessionLine) => {
    const { session } = line;
    const title = session.title || session.uid;
    const has = (action: HomeAction) => session.actions.includes(action);
    const goOn = has("pause") ? "pause" : has("resume") ? "resume" : null;
    return (
      <Box
        as="tr"
        key={session.key}
        data-home-session={session.key}
        data-state={session.state}
        sx={{ "&:hover": { bg: "canvas.subtle" } }}
      >
        {/* A row stays on one line: a long title or detail is cut, and said whole on hover. */}
        <Box
          as="td"
          title={title}
          sx={{
            ...CELL,
            ...ONE_LINE_CELL,
            pl: 4,
            fontWeight: "semibold",
            width: "30%",
          }}
        >
          {title}
        </Box>
        <Box as="td" sx={{ ...CELL, whiteSpace: "nowrap" }}>
          <Label
            variant={session.state === "open" ? "accent" : "attention"}
            data-session-state={session.state}
          >
            {WORDS.states[session.state]}
          </Label>
        </Box>
        <Box
          as="td"
          title={[line.details, session.why].filter(Boolean).join("\n")}
          sx={{
            ...CELL,
            ...ONE_LINE_CELL,
            fontSize: 0,
            color: "fg.muted",
            width: "40%",
          }}
          data-home-session-details=""
        >
          {line.details}
        </Box>
        <Box
          as="td"
          sx={{ ...CELL, fontSize: 0, color: "fg.muted", whiteSpace: "nowrap" }}
        >
          {session.startedAt ? (
            <RelativeTime datetime={session.startedAt} />
          ) : null}
        </Box>
        <Box as="td" sx={{ ...CELL, whiteSpace: "nowrap" }}>
          <Box
            sx={{
              display: "flex",
              gap: 2,
              alignItems: "center",
              justifyContent: "flex-end",
            }}
          >
            {/* The row's one primary action first: Pause on an open session, Resume on a paused one. */}
            {goOn ? (
              <Button
                size="small"
                leadingVisual={ACTION_ICONS[goOn]}
                disabled={busy !== null}
                title={session.why || HOME_WORDS.actions[goOn]}
                aria-label={`${HOME_WORDS.actions[goOn]} ${title}`}
                data-home-action={goOn}
                data-home-row={session.key}
                onClick={() => onSession(session.key, goOn)}
              >
                {HOME_WORDS.actions[goOn]}
              </Button>
            ) : null}
            {has("open") ? (
              <Link
                as="button"
                title={WORDS.chatHint}
                aria-label={`${WORDS.chat} ${title}`}
                data-home-session-link="chat"
                disabled={busy !== null}
                sx={{ fontSize: 1, fontWeight: "semibold" }}
                onClick={() => onSession(session.key, "open")}
              >
                {WORDS.chat}
              </Link>
            ) : null}
            {playsLink(line)}
            {has("remove") ? (
              <IconButton
                icon={TrashIcon}
                size="small"
                variant="invisible"
                disabled={busy !== null}
                title={HOME_WORDS.actions.remove}
                aria-label={`${HOME_WORDS.actions.remove} ${title}`}
                data-home-action="remove"
                data-home-row={session.key}
                sx={{ color: "danger.fg" }}
                onClick={() => onSession(session.key, "remove")}
              />
            ) : null}
          </Box>
        </Box>
      </Box>
    );
  };

  /** An agent's header row: its name, what it is, how many, where it stands, its actions. */
  const groupHeader = (group: HomeSessionGroup) => (
    <tr>
      <Box
        as="th"
        colSpan={5}
        scope="rowgroup"
        sx={{
          px: 3,
          py: 2,
          bg: "canvas.inset",
          borderTop: "1px solid",
          borderColor: "border.default",
          fontWeight: "normal",
          textAlign: "left",
        }}
      >
        <Box
          sx={{ display: "flex", alignItems: "center", gap: 2, minWidth: 0 }}
        >
          <Text
            title={group.name}
            sx={{ ...ONE_LINE, fontSize: 1, fontWeight: "semibold" }}
          >
            {group.name}
          </Text>
          <Label size="small" variant="secondary">
            {WORDS.groupKind[group.kind]}
          </Label>
          <CounterLabel aria-label={WORDS.groupCount(group.lines.length)}>
            {group.lines.length}
          </CounterLabel>
          {group.runtime?.alwaysOn ? (
            <Label size="small" variant="accent">
              {HOME_WORDS.alwaysOn}
            </Label>
          ) : null}
          <GroupStateView group={group} />
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              ml: "auto",
              flexShrink: 0,
            }}
            data-home-group-actions={group.key}
          >
            {group.runtime
              ? actionButtons(
                  group.runtime.uid,
                  group.name,
                  group.runtime.actions,
                  (action) => onAgent(group.runtime as HomeAgent, action),
                )
              : null}
            {group.ownApp ? (
              <IconButton
                icon={PencilIcon}
                size="small"
                variant="invisible"
                aria-label={WORDS.edit(group.name)}
                title={WORDS.editHint}
                data-home-group-action="edit"
                onClick={() => openStudio(group.ownApp, "edit")}
              />
            ) : null}
          </Box>
        </Box>
      </Box>
    </tr>
  );

  const groupedTable = (
    <Box sx={{ overflowX: "auto" }}>
      <Box
        as="table"
        aria-label={WORDS.view.table}
        data-testid="home-sessions-table"
        sx={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 1,
          minWidth: 760,
          "& th": { textAlign: "left" },
        }}
      >
        <Box as="thead" sx={{ bg: "canvas.subtle" }}>
          <tr>
            {[
              WORDS.columns.session,
              WORDS.columns.state,
              WORDS.columns.details,
              WORDS.columns.started,
            ].map((column) => (
              <Box as="th" key={column} scope="col" sx={HEAD_CELL}>
                {column}
              </Box>
            ))}
            <Box
              as="th"
              scope="col"
              sx={{ ...HEAD_CELL, "&&": { textAlign: "right" } }}
            >
              {WORDS.columns.actions}
            </Box>
          </tr>
        </Box>
        {groups.map((group) => (
          <tbody key={group.key} data-home-group={group.key}>
            {groupHeader(group)}
            {group.lines.map(tableRow)}
          </tbody>
        ))}
      </Box>
    </Box>
  );

  // Separate: the agents, then the sessions.

  const sessionRow = (line: HomeSessionLine) => {
    const { session } = line;
    const title = session.title || session.uid;
    return (
      <Box
        as="li"
        key={session.key}
        data-home-session={session.key}
        data-state={session.state}
        title={session.address || session.uid}
        sx={{ display: "flex", alignItems: "center", gap: 2, py: 1 }}
      >
        <Text aria-hidden sx={{ color: "fg.muted", width: 16, flexShrink: 0 }}>
          {STATE_MARKS[session.state] ?? STATE_MARKS.other}
        </Text>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Text sx={{ ...ONE_LINE, display: "block", fontWeight: "semibold" }}>
            {title}
          </Text>
          <Text
            sx={{
              ...ONE_LINE,
              display: "block",
              fontSize: 0,
              color: "fg.muted",
            }}
          >
            {[line.appName, WORDS.states[session.state], line.details]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          {session.why ? (
            <Text sx={{ display: "block", fontSize: 0, color: "fg.subtle" }}>
              {session.why}
            </Text>
          ) : null}
        </Box>
        {playsLink(line)}
        {actionButtons(session.key, title, session.actions, (action) =>
          onSession(session.key, action),
        )}
      </Box>
    );
  };

  const groupTitle = {
    fontSize: 1,
    m: 0,
    mb: 2,
    color: "fg.muted",
    fontWeight: "semibold",
  } as const;

  /** A list of Separate: it scrolls sideways when its rows' actions do not fit. */
  const separateList = { minWidth: 0, overflowX: "auto" } as const;

  const separateLists = state ? (
    <Box
      sx={{
        display: "grid",
        gap: 4,
        // A column never wider than the card: a narrow editor group gets one.
        gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))",
        px: 3,
        pb: 3,
      }}
    >
      <Box as="section" aria-label={HOME_WORDS.agents} sx={separateList}>
        <Heading as="h3" sx={groupTitle}>
          {HOME_WORDS.agents}
        </Heading>
        {!signedIn ? (
          <Text sx={{ fontSize: 1, color: "fg.muted" }}>
            {HOME_WORDS.signedOut}
          </Text>
        ) : state.agents.length === 0 ? (
          <Text sx={{ fontSize: 1, color: "fg.muted" }}>
            {HOME_WORDS.noAgents}
          </Text>
        ) : (
          <Box as="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
            {state.agents.map((agent) => {
              const name = nameOfAgent(agent);
              return (
                <Box
                  as="li"
                  key={agent.uid}
                  data-home-agent={agent.uid}
                  data-state={agent.state}
                  title={agent.uid}
                  sx={{ display: "flex", alignItems: "center", gap: 2, py: 1 }}
                >
                  <Text
                    aria-hidden
                    sx={{ color: "fg.muted", width: 16, flexShrink: 0 }}
                  >
                    {STATE_MARKS[agent.state] ?? STATE_MARKS.other}
                  </Text>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: "flex", gap: 2, alignItems: "center" }}>
                      <Text sx={{ ...ONE_LINE, fontWeight: "semibold" }}>
                        {name}
                      </Text>
                      {agent.alwaysOn ? (
                        <Label size="small" variant="accent">
                          {HOME_WORDS.alwaysOn}
                        </Label>
                      ) : null}
                    </Box>
                    <Text
                      sx={{
                        ...ONE_LINE,
                        display: "block",
                        fontSize: 0,
                        color: "fg.muted",
                      }}
                    >
                      {[
                        agent.phase,
                        HOME_WORDS.sessionsOn(agent.sessions),
                        agent.failed,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </Box>
                  {actionButtons(agent.uid, name, agent.actions, (action) =>
                    onAgent(agent, action),
                  )}
                </Box>
              );
            })}
          </Box>
        )}
      </Box>

      <Box as="section" aria-label={HOME_WORDS.sessions} sx={separateList}>
        <Heading as="h3" sx={groupTitle}>
          {HOME_WORDS.sessions}
        </Heading>
        {lines.length === 0 ? (
          <Text sx={{ fontSize: 1, color: "fg.muted" }}>
            {HOME_WORDS.noSessions}
          </Text>
        ) : (
          <Box as="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
            {cut.first.map(sessionRow)}
            {cut.hidden > 0 ? (
              <Box as="li" sx={{ py: 1 }}>
                <Button
                  size="small"
                  variant="invisible"
                  leadingVisual={UnfoldIcon}
                  onClick={() => setAll(true)}
                >
                  {HOME_WORDS.hidden(cut.hidden)}
                </Button>
              </Box>
            ) : null}
            {cut.last.map(sessionRow)}
            {all && lines.length > HOME_SESSIONS_SHOWN ? (
              <Box as="li" sx={{ py: 1 }}>
                <Button
                  size="small"
                  variant="invisible"
                  leadingVisual={FoldIcon}
                  onClick={() => setAll(false)}
                >
                  {HOME_WORDS.showFewer}
                </Button>
              </Box>
            ) : null}
          </Box>
        )}
      </Box>
    </Box>
  ) : null;

  return (
    <Card
      as="section"
      border
      shadow="none"
      aria-labelledby="home-sessions"
      data-testid="home-agents"
      data-home-sessions-view={view}
      sx={{ p: 0, gap: 0, overflow: "hidden", mb: 3 }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 3,
          px: 3,
          pt: 3,
          pb: 2,
        }}
      >
        <Heading
          as="h2"
          id="home-sessions"
          sx={{ fontSize: 3, m: 0, display: "flex", alignItems: "center" }}
        >
          {WORDS.title}
          {(!state || busy) && <BusyDots ariaLabel={HOME_WORDS.reading} />}
        </Heading>
        {state && signedIn ? (
          <Text
            sx={{
              fontSize: 1,
              color: "fg.muted",
              fontVariantNumeric: "tabular-nums",
            }}
            data-home-now-said=""
          >
            {nowSaid(state, groups)}
          </Text>
        ) : null}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 2,
            ml: "auto",
            flexWrap: "wrap",
          }}
        >
          {/* The view's switch, before the way to every session. */}
          <SegmentedControl
            aria-label={WORDS.view.label}
            size="small"
            onChange={(index: number) => onView(homeSessionsViewAt(index))}
          >
            {HOME_SESSIONS_VIEWS.map((each) => (
              <SegmentedControl.Button
                key={each}
                selected={view === each}
                leadingIcon={VIEW_ICONS[each]}
                title={WORDS.view.views[each].hint}
              >
                {WORDS.view.views[each].label}
              </SegmentedControl.Button>
            ))}
          </SegmentedControl>
          <Link
            as="button"
            title={WORDS.allSessionsHint}
            data-home-all-sessions=""
            sx={{
              fontSize: 1,
              display: "inline-flex",
              alignItems: "center",
              gap: 1,
            }}
            onClick={() => post({ type: "sessions-all" })}
          >
            {WORDS.allSessions}
            <ArrowRightIcon size={14} aria-hidden />
          </Link>
        </Box>
      </Box>
      {/* New: a document, a notebook, a spreadsheet or a deck; the refresh at the row's end. */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 2,
          px: 3,
          pb: 2,
        }}
      >
        <SplitButton<HomeArtifact>
          size="small"
          aria-label="Create"
          menuLabel="Create another kind"
          options={NEW_OPTIONS}
          onRun={(artifact) => post({ type: "new", artifact })}
          onChange={(artifact) => post({ type: "new", artifact })}
        />
        <IconButton
          icon={SyncIcon}
          size="small"
          variant="invisible"
          aria-label={HOME_WORDS.refresh}
          title={HOME_WORDS.refresh}
          disabled={busy !== null}
          sx={{ ml: "auto" }}
          onClick={() => {
            setBusy("refresh");
            post({ type: "agents-refresh" });
          }}
        />
      </Box>

      {state?.said || state?.problems.length || notListed ? (
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 2,
            px: 3,
            pb: 2,
          }}
        >
          {state?.said ? (
            <Flash role="status" sx={{ py: 2 }}>
              {state.said}
            </Flash>
          ) : null}
          {state?.problems.map((problem) => (
            <Flash key={problem} variant="warning" sx={{ py: 2 }}>
              {problem}
            </Flash>
          ))}
          {notListed ? (
            <Flash variant="warning" sx={{ py: 2 }} data-home-not-listed="">
              {notListed}
            </Flash>
          ) : null}
        </Box>
      ) : null}

      {!state ? (
        <Text
          as="p"
          sx={{ fontSize: 1, color: "fg.muted", px: 3, pb: 3, m: 0 }}
        >
          {HOME_WORDS.reading}
        </Text>
      ) : !signedIn && lines.length === 0 ? (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 3,
            px: 3,
            pb: 3,
          }}
          data-home-sessions-none=""
        >
          <Text sx={{ flex: 1, fontSize: 1, color: "fg.muted" }}>
            {HOME_WORDS.signedOut}
          </Text>
          <Button
            size="small"
            leadingVisual={SignInIcon}
            onClick={() => post({ type: "login" })}
          >
            Sign in
          </Button>
        </Box>
      ) : view === "separate" ? (
        separateLists
      ) : groups.length ? (
        groupedTable
      ) : (
        <Text
          as="p"
          sx={{ fontSize: 1, color: "fg.muted", px: 3, pb: 3, m: 0 }}
          data-home-sessions-none=""
        >
          {HOME_WORDS.noSessions}
        </Text>
      )}
    </Card>
  );
}
