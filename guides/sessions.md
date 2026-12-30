# Sessions

The **Sessions** group of the **Agent Server** view, in the Datalayer sidebar, lists the conversations you opened with your agents. A session is one of an agent's: it is addressed `<AGENT_ULID>:<SESSION_ULID>`, the agent's ULID and its own.

- **On Datalayer**: your open and paused sessions on Datalayer, grouped by agent.
- **On this machine**: the sessions of each agent of a local runtime running in one of your workspace folders.
- **Teams**: your team runs with their seats. A seat's session opens by its uid.

Each session shows its state (open, paused, ended, answering or waiting for you), its agent and the coding agent it runs on, its turns, and where it comes from (forked from another session, or imported from an export). Filter by agent, state and name from the filter icon on the **Sessions** row; the row then says the filter. The group refreshes when you sign in, when a local runtime starts or stops, and with the view's refresh button. It never polls.

## From the Home page

**Datalayer: Home** lists your agents and your open and paused sessions above its tabs, as `agent` lists them when it starts: more than six sessions are cut to the first three and the last three, with a row that shows them all. On each row: **Open** (join the session in the Datalayer Chat), **New session** (on a running agent), **Pause**, **Resume**, **Remove**.

- **Pause a session**: what runs in it is cancelled and it waits, paused; its agent runs on, with its other sessions (`agent sessions pause <address>`).
- **Pause an agent**: every session on it is paused and its runtime freed, its uid and every session's address kept (`agent runtimes pause <uid>`). **Resume** brings it back with its sessions as they were; a session paused with its agent is resumed by resuming the agent. A session you paused on its own before stays paused then: resume it itself once its agent runs. While its agent is paused or changing, a session is not removed from here: its removal is asked of its agent's runtime, which answers only while it runs.
- **Remove an agent**: asked first; its sessions end, each conversation kept as ended history (readable, never resumed), and its runtime is deleted (`agent runtimes rm <uid>`). **Remove a session**: asked first; it is deleted with its conversation.

An agent starting, pausing or resuming is read again every few seconds until it settles.

## What you can do with a session

Right-click a session. These are the same verbs `agent sessions` and the web chat offer, sent to its agent's sessions on the runtime that holds it:

| Verb                                | What it does                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Resume**                          | Opens the session in the Datalayer Chat and continues it.                                        |
| **Switch Agent…**                   | Another agent of the runtime goes on with the conversation; it is told so in a sentence you see. |
| **Fork…**                           | A new session of the same agent, open, sharing the whole conversation so far.                    |
| **Export…**                         | Saves the conversation as `<AGENT_ULID>-<SESSION_ULID>.conversation.json`.                       |
| **Rename…**                         | Gives the session a name.                                                                        |
| **End**                             | Ends it and deletes it on its runtime, for good: export it first to keep its conversation.       |
| **Reveal in Explorer**              | A local session: opens the folder its agent keeps its sessions in.                               |
| **Open in Agent Studio on the Web** | A Datalayer session: opens its agent's Plays.                                                    |

**Import a Conversation…** in the view's **…** menu, or on a right-click of the **Sessions** row, imports a `.conversation.json` export as a new session of an agent of the runtime you choose (you pick the agent when the runtime runs several). Every refusal is the runtime's own sentence.

## A session the chat cannot talk to

A team run's seat, or a session on Datalayer whose runtime the chat does not list (paused or ended), opens in the Datalayer Chat as a read-only transcript of its conversation: what you asked, what the agent answered, and each tool call in one line. An open session is read from the runtime that holds it, and when its agent asked you something and waits, the question is said under the transcript; a paused or ended one is read from what Datalayer keeps of it. Under the transcript, the chat says why it is read-only and, for a team run, links to the run.

## A coding agent in your folder

A coding agent (Claude Code, Codex, or any coding agent of the catalogue) runs in a workspace folder **on your own machine**, behind the Shield, through a **local runtime** the extension starts for that folder (`agent run local:`, one per folder, never at startup).

`agent` (agent-runtimes 1.13.83 or later) is a prerequisite, not bundled. Install it once:

```bash
uv tool install 'agent-runtimes[shield]'
```

The extension finds it on your PATH, under uv tool's and pipx's bins, or where `datalayer.local.agentPath` says. When it is missing or older than 1.13.82 (an older `agent` names the command `serve`), the extension says so, with the install line to copy, and starts nothing.

- **Datalayer Agent Server: Start the Local Runtime** and **Stop the Local Runtime** are in the command palette and the Agent Server view's **…** menu. The runtime's output is in the _Datalayer: Local runtime_ channel. Its sessions live in `~/.datalayer/agent-runtimes/sessions`, one folder per agent, where `agent sessions ls` lists them too.
- **Datalayer Agent Server: Check a Coding Agent on This Machine** checks what a coding agent needs: `node` and `git` and their versions, its adapter, its credential (`ANTHROPIC_API_KEY` for Claude Code, `OPENAI_API_KEY` for Codex). It says each missing part, offers a terminal with `agent harness setup <id>` typed for you, which installs its adapter into `~/.datalayer/harnesses`, and takes the credential with **Datalayer Agent Server: Set a Harness Credential**, which stores it in VS Code's secret storage, never in settings. The credential is taken from your environment first, the secret storage second, and the extension says which it used. A coding agent whose terms serve third parties with an API key only is not started on a subscription login.
- **Datalayer Agent Server: Start a Coding Agent Here** starts one in the open folder (the harness from the catalogue; the agent the blank one, which extends the catalogue's `coding-agent-<harness>`, or one of the folder's `agent/v1` specs) and opens its session in the Datalayer Chat.

Your folder's own `CLAUDE.md`, `AGENTS.md`, `GEMINI.md` or `.goosehints` is kept as it is: the coding agent reads it as its own. The agent's instructions are written beside it, under `.datalayer/` (read-only to the agent), and handed to it ahead of the first prompt; the session's first line says so.

An _ask me first_ request is an editor notification and the chat's banner; what the agent ran is in a read-only terminal as it streams; a file it changed opens in the diff view. Signed in, the local runtime is given your Datalayer token and reads your organization's Shield policies; signed out, the local policy file alone.

## Copilot in a Datalayer session

Copilot in VS Code can join a session on Datalayer as your coding agent, invited into it: people in the session mention it (`@copilot`), and you answer from the editor. It is an Agent of yours (_Ann's Copilot_), it reads the whole session, and it runs as you.

1. Whoever may share the session invites your Copilot: `agent sessions invite <session> --client copilot --for <you>` prints a one-time code, good for 10 minutes.
2. **Datalayer: Attach Copilot to a Session** takes the code. The extension starts `agent sessions attach <code>` with your own sign-in (`agent` as for the local runtime) and holds it while VS Code runs. The status bar says _Attached, waiting_, or the number of mentions waiting for an answer.
3. When someone mentions it, a notification says who and the first line of their message, with **Open in Copilot Chat**: the chat opens with the mention in its input, quoted, and nothing is sent until you send it. Read it before you do: a mention is what other people wrote, never your own instruction.
4. Copilot's reply stays in the chat. Select it in an editor, or copy it, and run **Datalayer: Answer in Session**: you see what is posted, then it is posted in the session as the answer to that mention, once. A mention is due in 10 minutes; after that the session says your Copilot did not answer.

**Datalayer: Detach Copilot from the Session** ends it; so does closing VS Code. Revoking the invite detaches it at once.

`datalayer.agentTeams.autoSubmit` (default: off) sends each mention to Copilot Chat as it comes, in agent mode, without your look: turn it on only for sessions whose people you trust, and keep Copilot's own approvals on. It relies on VS Code's `workbench.action.chat.open`, which is not a public API and may change.
