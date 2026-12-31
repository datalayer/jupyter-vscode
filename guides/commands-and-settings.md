# Commands and settings

All commands are in the command palette (`Ctrl+Shift+P` / `Cmd+Shift+P`), each under its product: **Datalayer Agent Ready**, **Datalayer Agent Studio**, **Datalayer Agent Server**, and **Datalayer** for the account, the Home page, notebooks and documents. Type a product's name to list what it does.

## Commands

| Category               | Commands                                                                                                                                                                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Datalayer              | Spaces: Create a Space, Refresh Spaces, New Document in a Space…, New Notebook in a Space…, New Spreadsheet in a Space…, New Deck in a Space…, New Board in a Space…, Copy to a Datalayer Space; on a space's file: Open, Download, Rename…, Delete |
| Datalayer Agent Ready  | Audit a Website, Audit a Website on Datalayer, Refresh Agent Ready, Open the Report, Write the Fix Prompt, Draft the Files Agents Look For                                                                                                          |
| Datalayer Agent Studio | Refresh Agent Studio, Open on Datalayer; on a live stage: Talk to This Stage in the Datalayer Chat; Open the Datalayer Chat, Create an Agent                                                                                                        |
|                        | While you build: Try This Agent, Open This Agent's Validate Tab, Open This Agent's Deploy Tab                                                                                                                                                       |
| Datalayer Agent Server | Check agent-server.yaml, Start the Agent Server, Refresh Agent Server, Open the Console, Grant a Waiting Call, Refuse a Waiting Call                                                                                                                |
|                        | Running agents: Create an Agent Runtime, Refresh Agents, Terminate All Agent Runtimes, Refresh Snapshots                                                                                                                                            |
|                        | Sessions: Refresh Sessions, Filter Sessions, Import a Conversation…; on a session: Resume, Switch Agent…, Fork…, Export…, Rename…, End, Reveal in Explorer, Open in Agent Studio on the Web                                                         |
|                        | On this machine: Start a Native Agent Here, Check a Native Agent on This Machine, Set a Harness Credential, Start the Local Runtime, Stop the Local Runtime                                                                                         |
| Datalayer              | Home, Profile, Login to Datalayer, Logout from Datalayer, Help and Feedback, Open Home Folder                                                                                                                                                       |
|                        | Copilot in a team session: Join a Team Session with Copilot, Leave a Team Session with Copilot                                                                                                                                                      |
|                        | Decks: Open Decks, New Deck on the Decks Server…, Stop the Decks Server. A file's agent: Open the Deck / Document / Spreadsheet / Board / Notebook with its Agent                                                                                   |
|                        | New Document, New Notebook…, New Spreadsheet, New Deck, New Board, Select or Switch Runtime, Terminate Runtime, Terminate Runtimes, Show Runtime Controllers Status                                                                                 |

A command that acts on one row (a session, a runtime, a snapshot, a file of a space, an address of your site) is on that row, as an icon or in its right-click menu, and not in the palette.

## The status bar

Bottom right, beside your account:

- the last **Agent Ready** score, once a website was audited; a click opens the Agent Ready view;
- the number of calls waiting at the **Agent Server**, while one runs on this machine; it stands out when a call waits, and a click opens the Agent Server view;
- the sessions waiting for you, listed in **Agent Server**.
- the team sessions Copilot joined from this window (_Team session_, or their number); a click leaves one.

## Signing in

Signed out, three places offer **Sign In with Datalayer**, each running the same sign-in as **Datalayer: Login to Datalayer**:

- the **Accounts** menu (bottom left), where VS Code shows a badge and a _Sign in with Datalayer_ entry; signed in, the menu lists your Datalayer account, with _Sign Out_;
- the status bar (bottom right); signed in, it reads _Datalayer_ and opens your account's menu;
- the **Datalayer Chat** sidebar.

## Settings

Open the settings (`Ctrl+,` / `Cmd+,`) and search for **Datalayer**.

**Agents**

- `datalayer.agentChat.enabled`: list your agents in the Datalayer Chat (default: on).

**Agent Ready and Agent Server**

- `datalayer.agentReady.url`: the website this workspace is the source of; offered when you audit, and the one whose failed checks are said on your files. Empty takes the only website audited in the workspace.
- `datalayer.agentServer.port`: the port the Agent Server listens on when started from the editor (default: 8770).
- `datalayer.agentServer.consolePort`: the port of its console on this machine, which the Agent Server view reads (default: 8771).
- `datalayer.agentServer.notifyApprovals`: a notification, with Grant, Refuse and Open, when a call starts waiting at the Agent Server (default: on). Off, the view's badge and the status bar still count them.

**Copilot in a team session**

- `datalayer.services.mcpUrl`: Datalayer's MCP server, which serves the team tools (default: `https://mcp.datalayer.run/mcp`). **Join a Team Session with Copilot** gives this address to VS Code, which signs you in to it.

**Local runtime**

- `datalayer.local.enabled`: start a local runtime (`agent run local:`) in a workspace folder when a session asks for it (default: on).
- `datalayer.local.agentPath`: where `agent` (agent-runtimes 1.13.83 or later) is; empty looks on PATH, then under uv tool's and pipx's bins.

**Decks**

- `datalayer.decks.path`: where `decks` (datalayer_decks 1.0.53 or later) is; empty looks on PATH, then under uv tool's and pipx's bins. A folder's decks server starts when you open a deck with its agent or create one there.
- `datalayer.docs.path`, `datalayer.cells.path`, `datalayer.boards.path`: the same for `docs` (datalayer_docs 1.0.20 or later), `cells` (datalayer_cells 1.0.22 or later) and `boards` (datalayer_boards 1.0.6 or later). A folder's server of the kind starts when you open a document, a spreadsheet or a board with its agent. These versions are the first that keep a server's own files (its backups, the rooms of open files, its lock) out of your folder: the first two go to the extension's storage for the workspace, the lock to `~/.datalayer/locks`, where a `decks` or `boards` command you run in a terminal on the same folder meets it.

**Runtimes**

- `datalayer.runtime.defaultMinutes`: a new runtime's duration (default: 10, at most 1,440).
- `datalayer.autoConnect.strategies`: what a notebook or a document does when it opens (default: `["Pyodide"]`).
  - `["Pyodide"]`: connect to Pyodide, the Python that runs in the editor itself. It needs the network: see [Kernels](notebooks-and-documents.md#kernels).
  - `["Active Runtime"]`: connect to the runtime with the most time left.
  - `["Active Runtime", "Ask"]`: that, or ask when there is none.
  - `["Ask"]`: always ask.
  - `[]`: never connect by itself.

**Service URLs**

- `datalayer.services.iamUrl`, `datalayer.services.runtimesUrl`, `datalayer.services.spacerUrl`, `datalayer.services.spacerWsUrl`.

**Logging**

- `datalayer.logging.level`: trace, debug, info, warn or error (default: info).
- `datalayer.logging.includeTimestamps` (default: on), `datalayer.logging.enableDatalayerLogging` (API calls, default: on), `datalayer.logging.enablePerformanceMonitoring` (default: off).
