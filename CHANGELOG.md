# Change Log

All notable changes to the Datalayer VS Code extension are documented here.

## [0.1.28] - 2027-01-01

### Changed

- **An agent's Plays are its Audits**, as on datalayer.ai: the Home view's button and **Open in Agent Studio on the Web** open `https://datalayer.ai/agents/audits?agent=<uid>`. Versions up to 0.1.27 open the address it had before, which no longer answers
- **A board's card is dropped anywhere on a column**: on its name, on _Add a card_, below it, or between two columns, where the nearest one takes it. `@datalayer/boards` 1.0.7

## [0.1.27] - 2026-12-31

### Added

- **Datalayer (Seti), a file icon theme**: the notebook's icon in the green of the document's, the spreadsheet's, the deck's and the board's. Select it with **Datalayer: Use the Datalayer File Icons**, or with **Preferences: File Icon Theme → Datalayer (Seti)**. A file icon theme applies to every file and cannot extend another one, so this one is Seti itself, carried whole: every other file keeps Seti's icon, and only `.ipynb`, `.docs`, `.cells`, `.deck` and `.board` differ. Seti's definitions and font are VS Code's `theme-seti` (Microsoft, MIT) and Seti UI (Jesse Weed, MIT): `resources/icon-theme/NOTICE.md`
- **New Board in a Space…**, with the four others, in the menu of every item of a space (a board's too), of a space and of the **Spaces** row

### Changed

- **One order for what New creates**, in every menu: Document, Notebook, Spreadsheet, Deck, Board, as the Spaces sidebar of the web application lists them. The menu and the buttons of a space's row, the menu of an item and of the **Spaces** row, the Explorer's menu (where three entries shared a place), the editor's title bar and the Home page's **New** button
- **A file's server writes nothing but your files in your folder**: the backups and the rooms of open files of the decks, documents, spreadsheets and boards servers are kept in the extension's storage for the workspace, and the lock of a folder in `~/.datalayer/locks`, where a `decks` or `boards` command run in a terminal on the same folder meets it. `.rooms/`, `.sync/`, `.backups/`, `.decks.lock` and `.boards.lock` are no longer written in the folder; those an earlier version left can be deleted. Needs datalayer_decks 1.0.53, datalayer_docs 1.0.20, datalayer_cells 1.0.22 and datalayer_boards 1.0.6 or later: an older one is refused with the line that updates it
- `@datalayer/decks` 1.0.53, `@datalayer/docs` 1.0.20, `@datalayer/cells` 1.0.22, `@datalayer/boards` 1.0.6

## [0.1.26] - 2026-12-31

### Added

- **Open … with its Agent, in every editor**: the notebook, the document, the deck, the spreadsheet and the board editors each have the action in their title bar, all with the same robot icon. A document, a spreadsheet and a board open on their folder's own server (`docs server`, `cells server`, `boards server`: datalayer_docs 1.0.5, datalayer_cells 1.0.10, datalayer_boards 1.0.2 or later, found as `decks` is, their path settable in `datalayer.docs.path`, `datalayer.cells.path` and `datalayer.boards.path`), in a tab with the agent that writes them, as a deck does; a notebook's robot opens the Datalayer Chat. The command is in the Explorer menu of a `.docs`, a `.cells` and a `.board` file too
- **Boards**: a `.board` file opens in a board editor of its own, columns of cards drawn by `@datalayer/boards`. Add a card, drag it to another column, open it to write its description, its tags, the people it is assigned to and its comments; add, rename, move and delete columns. The file is YAML: it is saved, reverted and compared as any file of VS Code is, and a change made to it outside the editor (an agent, `git`) is drawn at once. **Datalayer: New Board** creates one, with three columns (To do, In progress, Done)
- **Boards of a space**: the Home view lists the boards of a space beside its decks and spreadsheets, **New Board in a Space…** creates one, and a board opened from there is edited with whoever else has it open, in its room: the people on it and the card each has open are at the top of the board. Rename, delete, download, share and **Copy to a Datalayer Space** work as for a deck, and **Share** is at the end of the board's header. The Home page's **New** button creates a board too. `@datalayer/boards` 1.0.4, `@datalayer/core` 1.3.11, `@datalayer/loro-sync` 2.5.0

### Changed

- **People and Share, at the same place in every editor**: the faces of who has the item open, then **Share**, end the first row of the editor at its right edge. The document's were on a row of their own above its toolbar: they end the toolbar now, as the notebook's do, and the notebook's faces are the size of the others'. The spreadsheet's faces were a row below its Share button, and the board's had undo and redo between them and Share: both are just before Share now (`@datalayer/cells` 1.0.21, `@datalayer/boards` 1.0.4)
- The Datalayer Chat button of the editors' title bars is not shown on a notebook, whose robot opens it
- **A session with no name is called _Unnamed session_** everywhere: the Sessions group, the Home page, the chat's header, the pick of **Join a Team Session with Copilot**, the questions asked before a fork or an end, and the Share dialog. It was shown by its uid, as _This session_ or as _A conversation_. `@datalayer/agent-runtimes` 1.14.39
- **The notebook's file icon** is drawn in the green of the deck's, the spreadsheet's, the board's and the document's, where the file icon theme has no notebook icon of its own. The default theme (Seti) has one, blue, and keeps it: an extension cannot replace an icon of the theme you chose

### Fixed

- **Open the Deck with its Agent** opened a server that kept its decks in `~/.datalayer/decks`: the deck of your folder was not found there. The decks server is started with the folder as the place its decks are kept, so the deck opened with its agent is the file of the editor, and **New Deck on the Decks Server…** writes a `.deck` file of the folder

## [0.1.25] - 2026-12-31

### Added

- **Datalayer: Join a Team Session with Copilot**: on an open session's row in the Sessions group, or from the command palette with the session picked among your open ones or its address typed. The extension gives VS Code the address of Datalayer's MCP server (`datalayer.services.mcpUrl`, `https://mcp.datalayer.run/mcp`) and opens Copilot Chat in agent mode with a first prompt: Copilot calls `team_join` for the session, waits for its messages with `team_wait` and answers with `team_reply`. VS Code signs you in to the server in the browser by itself: the extension forwards no token and keeps none. Nothing is installed or started on your machine. With no invite for the session, Copilot says the server's sentence and how an invite is made (`agent sessions invite <AGENT>:<SESSION> --client copilot`, or the session's Share dialog)
- **Datalayer: Leave a Team Session with Copilot**: Copilot calls `team_leave`; once no session is left, **Remove the Server** takes Datalayer's MCP server out of VS Code. The status bar counts the team sessions joined from the window
- **A session's mode**, _Team mode_ (each agent keeps its own session; agents work together by messages) or _Session mode_ (one shared session every agent in it reads whole), after its state wherever sessions are listed: the Sessions group, the Home page (by agent and separate) and the pick of **Join a Team Session with Copilot**. It is read from the row already listed: nothing more is asked
- **The mode of a session you create**: **Start a Native Agent Here** asks for it, team mode first, and **Fork…** asks for the fork's, its source's first (the other one makes the fork in the other mode). A session keeps the mode it starts in; what a fork or an import answered says it

### Changed

- **Every session says its mode**: a list in which a session says none is not shown, and its place says so in one sentence (_A session says its mode (team or session); this one says none._). A local runtime lists its sessions with their mode from `agent` (agent-runtimes) 1.14.32
- `@datalayer/agent-runtimes` 1.14.32

### Removed

- **The local bridge**: Datalayer: Attach Copilot to a Session, Answer in Session and Detach Copilot from the Session, the `agent sessions attach` process the extension held, the approval of your machine's key in VS Code, and the `datalayer.agentTeams.autoSubmit` setting. Copilot reaches a session through Datalayer's MCP server only; the same server can still be added by hand in `.vscode/mcp.json`

## [0.1.24] - 2026-12-30

### Changed

- **Copilot joins a session with your machine's key, and no code**: Datalayer: Attach Copilot to a Session starts `agent sessions attach <address> --client copilot`, which joins with a key made on your machine (kept by `agent`, never read by the extension). The first time, VS Code shows the machine, the fingerprint of its key, the session and the approval code, and you approve there, signed in; signed out, it gives you the terminal command (`agent attached approve <code>`), typed in a terminal for you to run. The status bar says _Attaching Copilot…_ meanwhile, and a click cancels. A session you were invited into is attached to by its address (**Enter a session's address…**). It takes `agent` (agent-runtimes) 1.14.29 or later
- `@datalayer/agent-runtimes` 1.14.29

### Removed

- **Invite codes**: Team Sessions no longer hand out a one-time code, so **Paste an invite's code…** is gone, and the extension makes no invite of its own: approving your machine on a session you may share makes it

## [0.1.23] - 2026-12-30

### Added

- **Copilot in a Datalayer session**: Datalayer: Attach Copilot to a Session is one action when you are signed in: on an open session's row in the Sessions group, or from the command palette with the session picked among your open ones, the extension makes the invite and attaches Copilot; it also takes an invite code somebody gave you; a mention of the attached agent shows a notification and opens in Copilot Chat, filled in and not sent (`datalayer.agentTeams.autoSubmit` sends it); Datalayer: Answer in Session posts the reply
- **A session's name and its (i)**, in the chat's title bar of a session on Datalayer, as on the web: its person renames it in place (Enter saves, Esc cancels; an ended one at ai-agents, a live one on its runtime), and the (i) opens its information in one read (agent and whom it runs as, timing, turns, tokens, credits, runtime, people)
- **Agents among a session's collaborators**, in the chat's title bar: beside its people, the stack shows the agents taking part in the session (an attached Copilot, Claude Code or Codex, and any agent that answered in it), each with whom it runs as, bright while it is here or working

### Changed

- **A session has a name, not a title**, as on the web and in the services: the Sessions view, the Home page, the chat, the status bar, the notifications and the session's terminal say its name; _Rename…_ and _Fork…_ ask for a name, and _Filter Sessions_ narrows by a piece of it
- **Native agent, where coding agent was said**: Claude Code, Codex, VS Code Copilot and the like are native agents. The two commands are **Datalayer Agent Server: Check a Native Agent on This Machine** and **Datalayer Agent Server: Start a Native Agent Here** (their ids are unchanged, so keybindings keep working), the output channel is _Datalayer: native agents_, and the pickers, messages, approvals, README and guides say the same; the guide's section is _A native agent in your folder_
- `@datalayer/agent-runtimes` 1.14.26 (team sessions: attached agents, the session's information and name)

## [0.1.22] - 2026-12-29

### Fixed

- **Who is in an artifact, in its header**: the deck, spreadsheet, document and notebook editors of a space show the collaborators stack beside Share from the moment the item is joined, you first and then everyone else in it (people and agents, with their profile pictures, bright when present). It was drawn only once somebody else came in, so alone the header seemed to have none. Read from the item's room, with nothing more asked of the service

## [0.1.21] - 2026-12-29

### Added

- **Who is in a session, and its Share**, in the chat's title bar of a session on Datalayer, as on the web: the collaborators stack (its person and whoever it is shared with, bright when present) and Share, which opens who it is shared with among the agent's collaborators (read only for somebody it is shared with). Read once when the session is shown, by the extension host

### Changed

- **Agent Studio's mark is the filled sparkle**, in the activity bar, the Home and the commands, as on the web

## [0.1.20] - 2026-12-29

### Changed

- **Agent Studio's mark is one star**, in the activity bar, the Home and the commands
- **The Spaces tree's icons are one green**, and the Home's Spaces tab comes after Agent Server
- **Home no longer has the New deck, New spreadsheet, New document and Open decks buttons** below the sessions
- `@datalayer/docs` 1.0.17 and `@datalayer/loro-sync` 2.3.0

### Fixed

- **A document of a space opens with what it holds, and what you type reaches it**: a document written on the web with a deck, a spreadsheet, a video or columns opened blank, and edits made in VS Code never reached it. The editor is now the same as on the web and the desktop
- **A document of a space that cannot reach its room says so** (sign in, then open it again from its space) instead of opening blank
- **A document whose content this editor cannot read says so** and stays read-only, instead of opening blank
- **Signed out, a document of a space is read-only and says why**
- **A document link saved by an earlier version opens the document's own room**, not its space's

## [0.1.19] - 2026-12-29

### Changed

- **Home shows your agents by name, with their sessions under them**, as the web's signed-in Home: "N agents on · N sessions open", a By agent / Separate toggle and See all sessions. Each session has the web's actions: Chat, Plays, Edit, Pause, Resume and Remove. The lists are read at once, not one after the other
- **Icons as on the web**, and Agent Studio's sparkle in the activity bar

### Fixed

- An agent with no session keeps its row and its actions
- Starting, pausing and resuming show their phase instead of _Running_
- A local session is shown running only when a runtime holds it

## [0.1.18] - 2026-12-28

### Changed

- **JupyterLab 4.7**: the `@jupyterlab` ranges and the `jupyterlab` floors are 4.7; 4.6 is no longer supported. `@datalayer/loro-sync` 2.2.2

## [0.1.17] - 2026-12-28

### Added

- **Share…** on a space or an artifact of the Home view, in the title bar of an open artifact, and at the right of the header of a notebook, a document, a deck or a spreadsheet, after the faces of the others who have it open: the web app's sharing panel (people, teams, organizations, invitations by email, links). The extension signs its requests: the panel's page holds no token

### Changed

- **Notebooks, decks and spreadsheets of a space are edited with the others who have them open**, as documents are: each asks its room from the extension, which holds the one connection. A notebook's page no longer receives a token. `@datalayer/loro-sync` 2.2.0
- **A document of a space is edited with the others who have it open**, in any Datalayer app: their pictures are above the toolbar, their carets and selections are drawn in the text, and a document shared to view only says _View only_ and takes no typing. A document you may not open says why in place of its text. The extension holds the document's connection: no token reaches the editor's page. `@datalayer/loro-sync` 1.1.0

## [0.1.16] - 2026-12-26

### Fixed

- **Present works in a deck**: an editor tab cannot go fullscreen, so _Present_ now fills the editor with the slide; Escape leaves it. `@datalayer/decks` 1.0.45

## [0.1.15] - 2026-12-26

### Changed

- **A deck follows the editor**: a deck with _Follow the host_ (the Appearance panel's first choice, and what a new deck starts with) is drawn in VS Code's colors and its color mode; a deck that says a theme and a color mode of its own is shown in them. A new deck no longer says `theme: vscode`

## [0.1.14] - 2026-12-26

### Changed

- **A deck opens with the slide taking the width**: the thumbnails start closed (the Thumbnails button opens them) and the deck's buttons show their icon alone, each keeping its name as its tooltip
- **A new deck starts in the editor's theme**: a deck made in VS Code says `theme: vscode`, drawn in VS Code's colors and its color mode; a deck that says a theme and a color mode of its own is shown in them
- **A JupyterLab address is taken for Existing Jupyter Server…**: an address copied from the browser (`…/lab?token=…`, `…/tree`, `…/notebooks/x.ipynb`) is brought back to the server's base address: the address is asked as typed first, then each shorter one, and the first whose Jupyter API answers is the server. A server whose own address ends with `lab` (a named server of JupyterHub, a `base_url`) is kept, and so is a notebook in a folder named `user`

### Fixed

- **A Jupyter server on https connects without cross-origin settings**: every Jupyter server of yours is reached through the extension, as a server on plain http already was
- **Interrupting or shutting down a kernel of a Jupyter server no longer looks failed**: an answer without content (204) is relayed to the editor as one
- **A Jupyter server is not disconnected after an hour**: the cloud runtime's time bar and its expiry no longer apply to it
- **A notebook with saved outputs no longer opens as unsaved**: a stream's text and an HTML or text result stored as lines compare the same as the one string the editor writes
- **A deck or a spreadsheet of a space saved by another extension shows its new content**: VS Code is told the file changed once Datalayer has saved it
- **A space keeps what loaded when one of its listings fails**: its notebooks and documents stay listed when its decks and spreadsheets cannot be read (and the other way round), with a row that says what failed
- **A rename whose tab could not be closed opens no second tab**: when an open deck or spreadsheet has unsaved changes and its close is cancelled

## [0.1.13] - 2026-12-25

### Added

- **Copy to a Datalayer Space takes a deck and a spreadsheet**: on a `.deck` or a `.cells` file in the Explorer, beside `.ipynb` and `.docs`. The deck or the spreadsheet is created in your default space under the file's name, with the file's content; a file Datalayer refuses is not copied and leaves nothing in the space

### Fixed

- **Existing Jupyter Server… connects**: picking it in the kernel picker of a notebook or a document failed with "Use WebSocketKernelClient for Jupyter servers", and left the editor waiting. The notebook now connects to the server at the URL and token you give (`http://localhost:8888/?token=…`): to a kernel the server already runs, or to its default kernel, which the server is asked to start when it runs none. A server that is not reached, refuses the token or is not a Jupyter server is said at once, and the notebook keeps the kernel it had. Leaving it disconnects, and no longer asks Datalayer to terminate a runtime of that name
- **A deck or a spreadsheet of a space renamed while open follows its new name**: its tab kept the old name, and opening the item from the Spaces group opened a second tab on it. What the tab holds is saved first, then the tab reopens under the new name; when that save is refused, the item is not renamed
- **Opening a document from a space no longer says "read-only mode"**: it opens to be edited, and always did

### Changed

- **The Pyodide setting says what it needs**: `datalayer.autoConnect.strategies` said Pyodide works offline. It does not: Pyodide is downloaded from cdn.jsdelivr.net when it starts, and its packages from there and from PyPI. Pyodide stays in the kernel picker and stays the kernel a notebook or a document connects to when it opens
- The "cell" item type of a space, which answered "Cell viewer coming soon", is removed: no space lists one

## [0.1.12] - 2026-12-25

### Added

- **New Deck in a Space… and New Spreadsheet in a Space…**: on a space's row and in its menu, on the Spaces row, and on a space's file, beside New Notebook in a Space… and New Document in a Space…. The deck or the spreadsheet is created in the space and opens in its editor
- **A space lists its decks and spreadsheets**, with their file icons, beside its notebooks and documents. One opens in the deck or the spreadsheet editor, the same as a `.deck` or a `.cells` file; Save (Ctrl+S) saves it to Datalayer, and a save Datalayer refuses says why. Open, Download, Rename… and Delete are on its row

### Fixed

- **A notebook only opened is no longer marked unsaved**: the editor writes its kernel's name and marks each cell editable as it opens a notebook, which counted as an edit. What you type or run still marks it
- **The deck editor fits its tab**: the toolbar goes on to a second line where the tab is narrow, so Add slide, Remove slide, Layout and Edit slide stay in reach, and the editor no longer scrolls sideways (decks 1.0.42)
- The build's bundle check says where a bundle stops parsing (line, column and the text around)

### Changed

- **A document is called Document**, not Datalayer Document: the editor's name, the file type's name and **Datalayer: New Document in a Space…**

## [0.1.11] - 2026-12-25

### Fixed

- **A notebook, a document, a deck and the agent chat open again**: in 0.1.9 and 0.1.10 a notebook's view stayed blank and a document failed to load, because the build took a new default minimizer whose output did not parse or failed at load. The bundles are minified by terser again, named by the build; the build parses every bundle before it is packaged and fails on one that does not

## [0.1.10] - 2026-12-25

### Fixed

- **The extension activates again**: 0.1.9 failed with "Cannot find package '@datalayer/reactor'", because the packaged tools import `@datalayer/reactor`, `@datalayer/reactor-excalidraw` and `zustand`, which the package did not carry. They are in the package now, and the build loads the packaged tools from the package's own modules alone and fails when one is missing

## [0.1.9] - 2026-12-25

### Added

- **A deck (`.deck`) opens in a deck editor**: the slides, the toolbar above them (thumbnails, notes, play, present, draw, the appearance, template, layout and slide panels, add and remove a slide), a deck's own components and its specification as YAML, with the Datalayer design SVG components. The file is the deck's YAML: what you change is an edit of the file, saved as any file. **Datalayer: New Deck** creates one, with nothing to install
- **A spreadsheet (`.cells`) opens in a spreadsheet editor**: sheets, formulas, formats and charts over the workbook's JSON. **Datalayer: New Spreadsheet** creates one
- **Save, Save As, Revert, Auto Save, hot exit, undo and redo are VS Code's own in the deck and the spreadsheet editors**, and a file another program rewrites while it is open (an agent, `git`, `datalayer decks`, `datalayer cells`) is shown as rewritten
- **Open the Deck with its Agent** (`datalayer.decks.openWithAgent`, in the deck editor's title bar and a `.deck` file's Explorer menu): the deck of the active editor on its folder's decks server, with the agent that writes it. The server serves the `.deck` files of the folder, at its root or one folder down
- **New deck, New spreadsheet and New document on the Home page**, and **New Deck** and **New Spreadsheet** in the Explorer's menu
- **`.deck`, `.cells` and `.docs` files have their icon**, and their text is highlighted (YAML, JSON) when opened as text
- **A document changed on disk by another program is read again** while it is open; with changes that are not saved, you are asked which to keep

### Changed

- **Documents are `.docs` files** (they were `.dlex`, and `.lexical` before): rename yours, the content is unchanged. A `.docs` file holds the document as `datalayer docs` keeps it (`{"title": …, "content": …}`) or the editor state alone; the title a file has is kept when it is saved. A `.dlex` or `.lexical` file no longer opens in the document editor, and a `.docs` file that is not a document is refused with the reason instead of opening empty
- **Datalayer: New Datalayer Document… is Datalayer: New Document**, and **Datalayer: New Deck… is Datalayer: New Deck on the Decks Server…** (it creates the starter deck through `decks new`, as before); no command id changed
- **Cloud documents are listed and downloaded as `.docs`**

## [0.1.8] - 2026-12-15

### Changed

- **The Agent Studio view shows what the Studio on datalayer.ai shows**: five groups in the Studio's order, **Agents**, **Scenes**, **Stages**, **Battles** and **Rankings**. Agents lists the agents you build, each with its state (Draft, Running, Paused, Failed) and its last version, and leaves out the public demos and the agents shared with you; Scenes and Battles list yours and the catalogue's; Stages lists your agents at an address on Datalayer, live or paused, and Datalayer's public stages; Rankings lists every Battle played in the last 7 days, each configuration with its wins and its win rate. A group asks Datalayer when you open it, says _Asking Datalayer…_ meanwhile, and says in one row why when it cannot be read. A row opens its page on datalayer.ai. Signed out, the catalogues, the public stages and the rankings are still listed
- **Spaces are in the Home view**, under _Open Datalayer_ and your profile, no longer in Agent Studio. Every action of a space, a notebook, a document and a project is on its row as before; _Create a Space_ and _Refresh Spaces_ are on the **Spaces** row and in the Home view's title. On the **Datalayer: Home** page, your spaces have a tab of their own
- **In the command palette, the commands of spaces, their notebooks and documents, and projects are under _Datalayer_** (they were under _Datalayer Agent Studio_). No command id changed: a key bound to one still runs it
- **Home counts the agents you build on the Agent Studio card**, once the view has read them

### Added

- **A live stage has the chat on its row** (`datalayer.agentStudio.talkToStage`): it opens the Datalayer Chat on that stage, by its deployment, whichever agent was picked before, and says why when the stage cannot be talked to
- **Open on Datalayer** (`datalayer.agentStudio.open`): opens the Studio, or the page of a row of the Agent Studio view, in your browser

## [0.1.7] - 2026-12-15

### Changed

- **Sessions and running agents are in the Agent Server view**, no longer in Agent Studio. Agent Server is what runs and what is said to it: its own rows first (the calls waiting for you, the actions, the activity, your site, and what you have on Datalayer), then your running **Agents** with their snapshots, then your **Sessions**. Every action of a session, of a running agent and of a snapshot is on its row as before, and the actions of the two groups are on theirs; _Filter Sessions_, _Import a Conversation…_, _Check a Native Agent on This Machine_, _Set a Harness Credential_ and _Start_ / _Stop the Local Runtime_ are in the Agent Server view's **…** menu, and its **Refresh** reads the agents and the sessions again too. **Agent Studio** is what you build: your **Spaces**, with _Create an Agent_ and _Start a Native Agent Here_ in its title
- **In the command palette, the commands of sessions, running agents, snapshots and the local runtime are under _Datalayer Agent Server_** (they were under _Datalayer Agent Studio_). No command id changed: a key bound to one still runs it
- **Home counts your running agents and your sessions on the Agent Server card**, and lists them on its tab
- **The Agent Server view offers to start an Agent Server, and the sign-in, each in a row** while none runs and nobody is signed in; the view has no empty state any more

### Fixed

- **The Secrets section of the Settings view lists your secrets again**: in 0.1.6 it was empty for anyone signed in. The list of secrets carries no value (a value comes only with one secret you ask to see), which `@datalayer/core` refused until 1.3.3; the extension needs `^1.3.3`
- **A section of the Settings view that cannot be read says so**: one row, _The secrets could not be read_ or _The datasources could not be read_, with the reason in its tooltip and in the extension's log, in place of an empty section. Renaming a secret whose value cannot be read writes nothing
- **When one account replaces another, nothing of the first is counted meanwhile**: the status bar, the badge of the Agent Server view, Home's figures and the picker of waiting calls clear at the same instant as the views, at a sign-out, a sign-in or a change of account, and fill again only from what Datalayer answers for the person now signed in. The views say _Asking Datalayer…_ until it does

## [0.1.6] - 2026-12-15

### Fixed

- **Signing out or in forgets what Datalayer answered for the person before, at once**: the Agent Ready and Agent Server views, the badge, the status bar and Home no longer show websites, audits or waiting calls of the account that was signed in, and an answer still on its way when the sign-in changes is never shown or kept
- **In a workspace of several folders, Agent Ready's failed checks are said on the right files**: each folder has its own site (that folder's `datalayer.agentReady.url`, else the only website audited in it) and its checks are said on that folder's files only; a second folder's report no longer hides them
- **Refresh on Home's Agent Ready and Agent Server tabs reads Datalayer too**, as the views' own refresh does, and the tab is drawn again when nothing changed, so its refresh always ends
- **Every call waiting on Datalayer is counted and listed**, past the first 50; beyond a thousand, the view says more wait than are listed
- **Agent Server's Actions on Datalayer include the tools of your connected sources**, with what each is allowed, asked or refused; when the sources cannot be read, the view says why
- **Home shows Agent Ready's checks while signed in**: a layer opens on its checks under _This workspace_
- **The install line of Agent Ready's engine and of the Agent Server puts them beside `agent`**: `uv tool install 'agent-runtimes[shield]' --with datalayer_agent_ready` (`--with datalayer_agent_server`), in the guides and in the sentence said when `agent ready` or `agent server` is not found. Installed with `pip` in another environment, `agent` did not find them

### Changed

- `@datalayer/agent-ready` is `^0.0.8` and `@datalayer/agent-server` is `^0.0.4`

- **Three products, three views**: the Datalayer sidebar is **Home**, **Agent Ready**, **Agent Studio**, **Agent Server** and **Settings**. Agent Studio is one view with **Sessions**, **Agents** and **Spaces** as groups of one tree, each with its own actions on its row; the separate Sessions, Agents and Spaces views are gone. The **Outline** view shows while the open notebook or document has an outline. Agent Ready and Agent Server need no account.
- **Agent Ready's view** lists each website with its score, the score with an agent server and the points it adds, what to fix first, the files agents look for, then the checks by layer. **Agent Server's view** puts the calls waiting for you first, then the actions, the activity and your site, and offers to start the Agent Server while none runs.
- **The status bar** shows the last Agent Ready score and the number of calls waiting at the Agent Server; a click opens the view.
- **A notification when a call starts waiting at the Agent Server**, with **Grant**, **Refuse** and **Open**. `datalayer.agentServer.notifyApprovals` turns it off. A waiting call is also granted or refused from the command palette.
- **Home is a dashboard**: the score today beside the score with Agent Server, the steps to get set up, then the three products, each with its figures and its actions; the sidebar's views follow, one tab each.
- **The ring on Home**: Ready, Studio and Serve on one loop around your agent, at the top of the Home page; a step opens its view in the sidebar, and the three products below wear the ring's colours, in its order. The ring follows the editor's color theme, high contrast included, and stands still under reduced motion. The _Get Started_ walkthrough gains a step with the same ring
- **Commands are under their product** in the command palette: **Datalayer Agent Ready**, **Datalayer Agent Studio**, **Datalayer Agent Server**, and **Datalayer** for the account, Home, notebooks and documents. Titles are written the same way throughout (_Try This Agent_, _Start a Native Agent Here_, _Create a Space_).
- **On Datalayer, beside this machine**: signed in, the Agent Ready view also lists the websites you follow on Datalayer with their past audits, and audits one there when you ask; the Agent Server view also lists the calls held for you (granted or refused from their row), the actions, the traffic and your websites. The badge, the status bar and the notifications count the calls waiting on Datalayer too. Signed out, both views show this machine only and offer the sign-in.
- **An agent is called an agent** wherever the extension speaks of what you deployed: _Your agents_ in the Datalayer Chat, _Try This Agent_.

- **Agent specs are `agent/v1`, as agent-runtimes 1.13.31 runs them**: _Start a native agent here_ configures the blank harness agent as an `agent/v1` spec extending the catalogue's `coding-agent-<harness>` (deleting and running a command `ask_first`), and offers the folder's own `agent/v1` specs; _Try this application_ runs an `agent/v1` spec with `agent specs run --web --watch` and opens its Validate and Ship tabs at `/studio/agents/<uid>`. A file declaring the retired `loop.app/v1` is refused in a sentence: an agent spec declares `schema: agent/v1`. A deployed agent's spec is read from the version it runs at Runtimes (`/api/runtimes/v1/agents/<uid>/versions/<n>`), no longer from a Spacer item. `@datalayer/core` is `^1.3.0`

- **A session the chat cannot talk to is read from its conversation, and needs agent-runtimes 1.12.0 or later**: a team run's seat, or a session on Datalayer on no runtime of the picker, opens as a read-only transcript of its conversation (what you asked, what the agent answered, each tool call in one line). Where it is comes from its session at Runtimes; an open one is read from the runtime that holds it, with the question it waits on said under the transcript, and a paused or ended one from what Datalayer keeps of it
- **The local runtime is `agent serve local:` and needs agent-runtimes 1.10.11 or later**: the command is `agent` (agent-runtimes renamed `loop`), and since 1.10.11 a bare `agent serve` launches a runtime on Datalayer, so the extension starts `agent serve local: --host 127.0.0.1 --port 0`. An older `agent` is refused with the install line, never started with the old arguments. The setting is `datalayer.local.agentPath` (was `datalayer.local.loopPath`, not read any more)

## [0.1.5] - 2026-10-23

### Added

- **Sign In with Datalayer from the Accounts menu**: the extension's Datalayer sign-in is a VS Code authentication provider, so signed out the Accounts menu (bottom left) shows its badge and a _Sign in with Datalayer_ entry, and signed in it lists your Datalayer account (its handle) with _Sign Out_. Both run the extension's own sign-in and sign-out; the rest of the extension reads your account as before

### Changed

- **The status bar says Sign In with Datalayer when signed out**, in place of _Datalayer: Not Connected_; a click signs in. Signed in, it is unchanged
- **The Datalayer Chat's sign-in is a button**: signed out, the chat shows a blue **Sign In with Datalayer** button in place of a link

## [0.1.4] - 2026-10-23

### Added

- **A runtime clicked in the Agents view opens the Datalayer Chat with that agent picked**: the chat sidebar is revealed (created when it never was) and its picker selects the runtime, leaving a session open there; a runtime the picker does not list (still starting, or one that runs a deployed application) is said so under the picker. The row of the **Datalayer: Home** page does the same
- **A snapshot clicked in the Agents view opens its details**: an editor tab with its name, description, environment, date, size, format, language, metadata, files and ID, with **Restore from Snapshot** and **Delete Snapshot**; one tab shows the snapshot clicked last, and closes once that snapshot is deleted. The row of the **Datalayer: Home** page does the same
- **Your profile, from the Home view**: signed in, a **Profile** row under _Open Datalayer_ in the Datalayer sidebar (or **Datalayer: Profile**) opens your profile in an editor tab — picture, username, display name, initials, origin and identifier with a copy button — drawn by the same component as the web's profile page, from the account the extension is signed in with (nothing is fetched). **Edit on Datalayer** opens your profile settings on the web; signing out closes the tab, and signing in as someone else redraws it
- **A + beside the Datalayer Chat's agent picker**: _Create an agent_ runs the same flow as the **+** of the Agents view, and the picker reads the agents again once it ends

### Fixed

- **The chat with your own runtimes names the file a tool ran on**: each notebook or document tool's card says _on analysis.ipynb_ once the call returned, in place of its arguments' summary (with `@datalayer/agent-runtimes` 1.5.85)
- **The Datalayer: Home page is in the packaged extension**: its bundle (`dist/home.js`) was built by `make dev` but left out of the release build, so the page stayed blank in an installed extension
- **Sign In with Datalayer, from the Home view**: signed out, the row under _Open Datalayer_ signs you in; signed in, it is your **Profile**
- **No error when a notebook is closed mid-request**: an answer reaching a closed notebook editor is dropped, and the connection streaming to it is closed
- **Spinners turn**: Primer's spinners stood still in the extension's views (the showcase, the chat, the Datalayer page, the dialogs), for want of Primer's motion tokens

## [0.1.3] - 2026-10-23

### Added

- **The Datalayer Chat's agents read and edit your open notebook or document**: an agent you talk to in the Datalayer Chat sidebar (one of your runtimes, a session opened from the Sessions view, a deployed application) gets the notebook and document tools GitHub Copilot has: read, insert, update and delete cells or blocks, run them, and run code in the Datalayer notebook (`.ipynb`) or document (`.dlex`) open in VS Code. The calls run in the extension through the same tools Copilot calls, and each result names the file it worked on
- **Approvals for writes**: a tool that only reads runs at once; a tool that writes (inserts, updates, deletes, runs code) is asked first in the chat's approval banner, which names the file. A deployed application's own rules for a tool, or for reads and writes, are followed: _do it_ runs, _ask first_ asks, _leave to me_ refuses. A declined call is answered _nothing was changed_

### Fixed

- **The agent acts on the file you have open, even when the chat has focus**: Datalayer notebooks and documents are custom editors, so focus in the chat sidebar or another panel could leave no target. A call now runs on the active tab when it is a Datalayer editor of the right kind, else on the one of that kind you focused last (the agent is told which file, and that it was not the active tab), else nowhere, and the agent asks you to open one. The file is located before the call runs, named in the approval banner and in the application's transcript (_App → VS Code: tool on analysis.ipynb_), and the call then runs on that file only; if you close it in the meantime, the call is refused
- **A tool's call runs in its own editor's webview**: the notebook and document tools (Copilot's too) posted their operations to whichever Datalayer editor was active, even when the call named another file; they now go to the webview of the file they work on. A closed editor is no longer kept as a target

## [0.1.2] - 2026-10-22

### Changed

- **A shorter README, about agents and sessions**: talking to your agents, picking up any session, a native agent in your folder, then notebooks and documents; the details moved to guides under `guides/` (agents, sessions and local native agents, notebooks and documents, commands and settings); a header image sized for the Marketplace
- **The code documentation lives in the code**: the READMEs under `src/` and `webview/` became TSDoc in their source files

## [0.1.1] - 2026-10-22

### Added

- **The Datalayer page shows one block at a time, under tabs**: Sessions, Agents, Spaces, Outline, Settings, each with its count
- **Datalayer: Home** (`datalayer.home`): the sidebar's blocks — Sessions, Agents, Spaces, Outline and Settings — as one _Datalayer_ page in an editor tab, opened from the palette or from the _Open Datalayer_ row at the top of the Datalayer sidebar, under the Datalayer mark. The page lists the items the sidebar lists, read from the same trees: a click does what the tree's click does, each block refreshes on its own and follows the sidebar's changes, and signed out the page says so with a _Sign in_ button

### Fixed

- **Every view wears the editor's theme, the chat included**: the extension's theming is now Datalayer's `vscode` theme variant (from `@datalayer/primer-addons`), whose every token reads the editor's own colour, so a webview follows the colour theme in use and changes with it; the chat no longer shows its own blue
- **A team run's seat, or a session on Datalayer on no runtime, opened from the Sessions view is readable**: instead of a dead-end sentence, the Datalayer Chat reads the session's record at ai-agents (signed in the extension host; the token never reaches the view) and shows its conversation read-only under the session's header — what you asked, what the agent answered, each tool call in one line — with why it is read-only under it: a seat links to its team run on Datalayer, where the team's verbs are; a paused or ended session says to resume it on Datalayer
- **A session opened from the Sessions view no longer shows the runtime picker**: the Datalayer Chat draws a slim header instead — _All agents_ to go back, the session's title and state — and talks to the session on its own runtime with its own agent over the session API, a session on Datalayer included while `datalayer.agentChat.enabled` is off; a session on no runtime, a team run's seat, or one on a runtime that is not yours is said in a sentence, never sent to another runtime
- **The Datalayer Chat follows your VS Code theme**: the chat's own dark theme no longer overrides the editor's colours
- **A runtime picked in the Datalayer Chat no longer answers `HTTP 404: Not Found`**: the chat reads the runtime's agents (`GET /api/v1/agents`) and talks to `default` when listed, else to the only agent on the agent's own transport; a runtime running several agents shows a second select to pick one, and one running none says so
- **An application's runtime is no longer listed among the runtimes to pick**: it answers only its application's routes, so it is talked to as that application or through one of its sessions

### Changed

- **Talking to your deployed applications is on by default**: `datalayer.agentChat.enabled` is contributed `true`, so the Agent Chat sidebar lists your deployed applications as soon as you sign in; turn the setting off to list none and ask Datalayer nothing about them
- **A session opened from the Sessions view is its own conversation** in the Datalayer Chat (agent-runtimes 1.5.68): read from its runtime by uid, with the thread's `⋯` menu — the chat's entries and the extension's _Reveal in Explorer_ and _Open in the Studio_ — drawn beside the header
- **A local session's approvals**: an _ask me first_ request of a native agent on this machine is read over the local runtime's websocket, said as an editor notification and listed in the chat's banner; decided from either over the same websocket, the notification's decision allowed once the chat has shown it
- **The session's terminal is written as the command streams**, not when it ends; the Sessions view feeds the status bar, so a finished turn of a session the chat does not show is a notification
- The local runtime (`loop`) must be agent-runtimes 1.5.69 or later; plain `http://127.0.0.1` to a local runtime running on this machine is let through the chat's network bridge, and nothing else over plain http

## [0.1.0] - 2026-10-21

### Added

- **A native agent in your folder**: `Datalayer: Start a native agent here` starts Claude Code, Codex or another native agent of the catalogue in the open folder on the local runtime, as the blank harness application or one of the folder's own Appspecs, and opens its session in the Datalayer Chat; your own `CLAUDE.md`/`AGENTS.md` is kept as it is and said — a native agent whose own instructions file the folder already has reads yours, the application's written beside it under `.datalayer/` and handed to it with its first prompt (agent-runtimes 1.5.69); the open file reaches the agent only when it asks and the application lets it
- **Try it here**: `Datalayer: Try this application` runs the Appspec or `app.py` open in the editor on your machine with hot reload (`loop apps run --web --watch`) and shows its page in a panel beside the editor; `Open this application's Validate tab` and `… Ship tab` open the application's pages in the browser
- **Tests**: the pure modules under a vitest `pure` project (`src/test/vitest`, node), beside the webview's; the extension-host suite gains the native agent and Try against a stub `loop` (`src/test/fixtures/stub-loop`), run by CI on three OSes

### Added

- **Sessions view**: your sessions on Datalayer and on this machine in the Datalayer sidebar, grouped by place then application, each with its state, agent, turns and lineage; a Teams group with your team runs and their seats; a filter by application, state and title; refreshed on sign-in, on a local runtime's start or stop and by the title's button, never polled; an unreachable place said in one row
- **The seven verbs** on a session, from its context menu: Resume, Switch Agent…, Clone from Here…, Export…, Rename…, Archive, End, and Import a Session… in the title bar — the session API called from the extension host, every refusal the runtime's own sentence; Reveal in Explorer for a local session, Open in the Studio for one on Datalayer
- **A local runtime** per workspace folder (`loop serve`, started when asked, never at startup): `loop` found on PATH, under uv tool's and pipx's bins or at `datalayer.local.loopPath`, refused in a sentence with the install line (`uv tool install 'agent-runtimes[shield]'`) when missing or too old; listed as a place in the Agent Chat picker; its output in the _Datalayer: Local runtime_ channel; Datalayer: Start/Stop the Local Runtime
- **The native agent checked** before it starts here: Datalayer: Check a Native Agent on This Machine (binaries and Node's version, the adapter, the credential, the terms), `agent-shield setup` offered in a terminal with the command shown whole; Datalayer: Set a Harness Credential keeps it in VS Code's secret storage, never in settings
- **Settings** `datalayer.local.enabled`, `datalayer.local.loopPath`
- **A session's approvals, diffs, terminals and status in the editor**: an _ask me first_ request is also an editor notification naming the application, the action and its class (never its arguments) — _Approve_, _Decline_ after the chat has shown it and the approval was read again, _Show_ focusing the chat; a diff a native agent wrote opens in the editor's diff view from its row (_Open in the editor_), the _after_ side the file on disk when it holds what was written, reviewed and never applied; what the agent ran is written to a read-only terminal per session in the Terminal panel; the status bar says _Datalayer: n waiting for you_ or _Datalayer: working…_, and a finished turn of a session the chat does not show is a notification
- **Diffs and terminals drawn in the chat** as the web draws them, from the same displays
- **The Sessions view opens a session in the chat** (its row, _Resume_): the chat set to the session's place — the local runtime of its folder, the deployment of its application — and the Sessions view read again after each answered turn; the thread's menu gains _Reveal in Explorer_ (a local session's folder) and _Open in the Studio_ (the application's Activity page)

### Changed

- **Datalayer packages**: `@datalayer/agent-runtimes` 1.5.66 (the session API, the chat's session entries, the diff and terminal displays), `@datalayer/core` 1.2.21, `@datalayer/jupyter-react` and `@datalayer/jupyter-lexical` 2.0.20, `@datalayer/primer-addons` 1.0.40, `@datalayer/reactor` 1.3.1

## [0.0.20] - 2026-10-08

### Added

- **Talk to your deployed applications** (preview, off by default): with `datalayer.agentChat.enabled` on, the Agent Chat sidebar lists your deployed applications; an always-on one is talked to over its runtime's session API, with its approvals, the tools it called and, when its Appspec lets it, the open file; any other is listed as closed, saying why ([#457](https://github.com/datalayer/vscode/pull/457))
- **Setting** `datalayer.services.aiAgentsUrl` for the ai-agents service ([#457](https://github.com/datalayer/vscode/pull/457))

## [0.0.19] - 2026-09-26

### Added

- **Home Folder file system**: the Datalayer Home Folder as a writable `datalayer-home:` workspace folder, on the same checksummed, resumable transfer contract as the web application and the CLI ([#445](https://github.com/datalayer/vscode/pull/445))

### Changed

- **Datalayer packages**: `@datalayer/core` 1.2.12, `@datalayer/agent-runtimes` 1.3.14, `@datalayer/jupyter-react` and `@datalayer/jupyter-lexical` 2.0.18, React 19 ([#445](https://github.com/datalayer/vscode/pull/445))
- **Runtime identifiers**: the extension and its webviews use the runtime's `runtimeName` everywhere the platform stopped exposing pod names ([#445](https://github.com/datalayer/vscode/pull/445))
- **Datasources**: managed as Contents sources, the model Datalayer Core 1.2 replaced the IAM datasources with; the create dialog does not attach a credential yet ([#445](https://github.com/datalayer/vscode/pull/445))
- **Panels**: reworked panels ([#412](https://github.com/datalayer/vscode/pull/412))

## [0.0.16] - 2026-04-29

### Added

- **Agent Chat Sidebar**: AI chat sidebar with agent-runtimes integration ([#349](https://github.com/datalayer/vscode/pull/349))

### Fixed

- **OAuth Windsurf/Cursor Compatibility**: Use `vscode.env.uriScheme` for OAuth callback URIs instead of hardcoded `vscode://`, enabling OAuth login in Windsurf, Cursor, and other VS Code forks ([#369](https://github.com/datalayer/vscode/pull/369))

## [0.0.15] - 2026-04-08

### Added

- **Projects View**: Projects tree view in sidebar with nested notebooks/documents ([#337](https://github.com/datalayer/vscode/pull/337))
- **TypeScript Strictness**: Enabled `noUncheckedIndexedAccess` for safer array/object access ([#335](https://github.com/datalayer/vscode/pull/335))
- **Webpack Bundle Analyzer**: `npm run analyze` for interactive bundle size reports ([#335](https://github.com/datalayer/vscode/pull/335))
- **Settings Validation**: Centralized Zod validation for all VS Code settings ([#335](https://github.com/datalayer/vscode/pull/335))
- **Code Quality Tooling**: Strict JSDoc enforcement, pre-commit hooks (Husky + lint-staged), commitlint, cspell, README-per-directory checks ([#332](https://github.com/datalayer/vscode/pull/332), [#333](https://github.com/datalayer/vscode/pull/333))
- **Extended Test Coverage**: 1,300+ tests across extension and webview suites ([#334](https://github.com/datalayer/vscode/pull/334))

### Changed

- **Dependencies**: Updated all dependencies ([#331](https://github.com/datalayer/vscode/pull/331))

### Fixed

- **Keytar Rebuild**: Removed unnecessary keytar native rebuild step ([#325](https://github.com/datalayer/vscode/pull/325))
- **Bundle Size**: Optimized bundle size and renamed SDK to datalayer ([#313](https://github.com/datalayer/vscode/pull/313))

## [0.0.13] - 2026-02-05

### Fixed

- **Release Workflow**: Updated release workflow and cleaned up formatting

## [0.0.12] - 2026-02-05

### Added

- **Excalidraw, Collapsibles, Tables**: Rich block support in lexical editor ([#250](https://github.com/datalayer/vscode/pull/250))
- **Commenting**: Commenting capabilities in lexical editor ([#213](https://github.com/datalayer/vscode/pull/213))
- **Copy/Download from Space**: Context menu actions for space items ([#239](https://github.com/datalayer/vscode/pull/239))
- **Datasource Management**: Secret handling and datasource CRUD ([#238](https://github.com/datalayer/vscode/pull/238))
- **Autoindent**: Automatic indentation support ([#194](https://github.com/datalayer/vscode/pull/194))

### Changed

- **Lexical File Extension**: Changed from `.lexical` to `.dlex` ([#174](https://github.com/datalayer/vscode/pull/174))
- **VSIX Bundle**: Audited and optimized bundle size ([#257](https://github.com/datalayer/vscode/pull/257))

### Fixed

- **Toolbar Actions**: Fixed toolbar actions for lexicals ([#270](https://github.com/datalayer/vscode/pull/270))
- **Running Kernels**: Fixed kernel execution issues ([#212](https://github.com/datalayer/vscode/pull/212))
- **Pyodide**: Fixed pyodide and datalayer runtimes for native notebooks ([#201](https://github.com/datalayer/vscode/pull/201))
- **Run Cell Block**: Fixed toolbar action for running cell blocks ([#200](https://github.com/datalayer/vscode/pull/200))
- **Tab Completions**: Fixed tab for inline completions ([#199](https://github.com/datalayer/vscode/pull/199))
- **Cell/Document Actions**: Fixed run/cell and other actions on documents ([#192](https://github.com/datalayer/vscode/pull/192))
- **Notebook Sidebar**: Updated docs and fixed notebook sidebar ([#289](https://github.com/datalayer/vscode/pull/289))

## [0.0.9] - 2025-12

### Added

- **Pyodide Package Cache**: Fixed pyodide package caching for native notebooks ([#145](https://github.com/datalayer/vscode/pull/145))
- **Icon Font**: Datalayer icon font and native notebook datalayer button ([#155](https://github.com/datalayer/vscode/pull/155))

### Fixed

- **Kernel Switching**: Fixed kernel switching and selection ([#166](https://github.com/datalayer/vscode/pull/166))
- **Pyodide on Lexicals**: Fixed pyodide execution on lexical documents ([#175](https://github.com/datalayer/vscode/pull/175))

## [0.0.8] - 2025-11

### Added

- **Unified Login**: Unified login handling with TypeScript SDK ([#140](https://github.com/datalayer/vscode/pull/140))
- **Pyodide Kernel**: Pyodide (WebAssembly) kernel integration ([#139](https://github.com/datalayer/vscode/pull/139))
- **Embed Tools**: VS Code embed tools and generalized tool operations for notebooks and lexicals ([#41](https://github.com/datalayer/vscode/pull/41))

## [0.0.7] - 2025-10

### Added

- **Autoconnect Strategies**: Configurable autoconnect strategies ([#116](https://github.com/datalayer/vscode/pull/116))
- **Sidebar**: Unified sidebar to group all datalayer views, with outline plugin ([#113](https://github.com/datalayer/vscode/pull/113))
- **Local Kernels**: Local kernel handling for datalayer documents ([#82](https://github.com/datalayer/vscode/pull/82))
- **Snapshots**: Snapshot support ([#104](https://github.com/datalayer/vscode/pull/104))
- **LLM Completions**: Inline LLM completions for lexical ([#103](https://github.com/datalayer/vscode/pull/103)) and notebooks ([#100](https://github.com/datalayer/vscode/pull/100))
- **Undo/Redo**: Undo/redo support for notebooks ([#45](https://github.com/datalayer/vscode/pull/45)) and lexical ([#102](https://github.com/datalayer/vscode/pull/102))
- **Walkthrough**: Datalayer starter walkthrough ([#85](https://github.com/datalayer/vscode/pull/85))
- **Prefilled Runtime Names**: Default names for runtimes ([#84](https://github.com/datalayer/vscode/pull/84))
- **Document Icons**: Icons for creation of datalayer documents ([#71](https://github.com/datalayer/vscode/pull/71))
- **Kernel Management Menu**: Kernel management options in lexical toolbar ([#64](https://github.com/datalayer/vscode/pull/64))

### Fixed

- **Primer Theme**: Created primer VS Code theme ([#106](https://github.com/datalayer/vscode/pull/106))
- **Remote Document Reload**: Correctly support reloading remote documents on restart ([#105](https://github.com/datalayer/vscode/pull/105))
- **Completion Theming**: Fixed completion theming when connected to kernel ([#108](https://github.com/datalayer/vscode/pull/108))
- **Cell Selection**: Fixed VS Code selection inside cells ([#98](https://github.com/datalayer/vscode/pull/98))
- **Styles**: Fixed checkbox styles ([#97](https://github.com/datalayer/vscode/pull/97)), sidepanel background ([#95](https://github.com/datalayer/vscode/pull/95)), font changes ([#63](https://github.com/datalayer/vscode/pull/63)), error messages ([#67](https://github.com/datalayer/vscode/pull/67)), theme handling ([#66](https://github.com/datalayer/vscode/pull/66))
- **Race Conditions**: Fixed race conditions and document uniqueness ([#68](https://github.com/datalayer/vscode/pull/68))
- **Empty Files**: Graceful handling of empty files ([#48](https://github.com/datalayer/vscode/pull/48))
- **Lexical Rich Blocks**: Fixed missing rich blocks and toolbar ([#49](https://github.com/datalayer/vscode/pull/49))

## [0.0.4] - 2025-10-07

### Added

- Initial public release
- Jupyter notebook custom editor (`.ipynb`)
- Lexical document custom editor
- Datalayer Spaces tree view
- Datalayer Runtimes tree view
- Token-based authentication
- Status bar integration
- Three-tier logging system
