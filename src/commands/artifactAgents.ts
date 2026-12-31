/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * A file opened with its agent: *Datalayer: Open the Deck / Document /
 * Spreadsheet / Board with its Agent*, the robot at the top of each of the
 * four editors, shows the file of the active editor on its folder's server
 * (`services/artifactServers`), where the page has its agent beside it.
 * The command starts the folder's server first, a background process the
 * extension manages; the page opens in an editor tab framing the server's
 * own origin (`ui/decks/decksPanelHtml`), where its agent finds its MCP
 * server in `/config` and the file's editing tools as the page's own. One
 * tab per kind and folder, revealed when open. In a window that reaches
 * the server through a forwarded address that is not loopback (a
 * codespace, a tunnel in a browser), the MCP server refuses the page: the
 * person is told.
 *
 * A notebook has no server of its own: its agent is the Datalayer Chat,
 * which *Open the Notebook with its Agent* shows.
 *
 * @module commands/artifactAgents
 */

import { onLoopback } from "@datalayer/agent-runtimes/lib/portable/decksServer";
import * as vscode from "vscode";

import {
  type ArtifactServer,
  ArtifactServerRefused,
  ArtifactServerService,
} from "../services/artifactServers/artifactServerService";
import {
  BOARDS_SERVER,
  CELLS_SERVER,
  DOCS_SERVER,
  NOTEBOOK_AGENT_COMMAND,
  serverIdOfFile,
  type ServerKind,
} from "../services/artifactServers/serverKinds";
import { decksPanelHtml } from "../ui/decks/decksPanelHtml";

/** *Datalayer: Open the Datalayer Chat*. */
const AGENT_CHAT_COMMAND = "datalayer.agentChat.focus";

/**
 * Shows why a server was not started, with the install line to copy and
 * the channel to read.
 *
 * @param service - The service, whose channel is shown.
 * @param error - What was thrown.
 */
export async function showServerRefusal(
  service: ArtifactServerService,
  error: unknown,
): Promise<void> {
  const sentence = error instanceof Error ? error.message : String(error);
  const install =
    error instanceof ArtifactServerRefused &&
    (error.reason === "absent" ||
      error.reason === "too-old" ||
      error.reason === "unanswered");
  const choices = install ? ["Copy the install line"] : ["Show the output"];
  const picked = await vscode.window.showErrorMessage(sentence, ...choices);
  if (picked === "Copy the install line") {
    await vscode.env.clipboard.writeText(service.kind.installLine);
  } else if (picked === "Show the output") {
    service.showLog();
  }
}

/**
 * A folder's server, started when none runs, with the start said while it
 * lasts and a refusal shown.
 *
 * @param service - The kind's servers.
 * @param folder - The workspace folder.
 *
 * @returns The server, or undefined when it is refused.
 */
export async function startedServerOf(
  service: ArtifactServerService,
  folder: vscode.WorkspaceFolder,
): Promise<ArtifactServer | undefined> {
  try {
    return await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: service.kind.words.starting(folder.name),
      },
      () => service.ensureRunning(folder),
    );
  } catch (error) {
    await showServerRefusal(service, error);
    return undefined;
  }
}

/**
 * The file of a kind a command is about: the one it was given, else the
 * one of the active editor.
 *
 * @param kind - The kind the file must be of.
 * @param resource - The file the menu passed, if any.
 *
 * @returns The file, or undefined when neither is of the kind.
 */
export function fileOfKind(
  kind: ServerKind,
  resource?: vscode.Uri,
): vscode.Uri | undefined {
  const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  const uri =
    resource ??
    (input instanceof vscode.TabInputCustom ||
    input instanceof vscode.TabInputText
      ? input.uri
      : undefined);
  return uri?.path.toLowerCase().endsWith(kind.file.extension)
    ? uri
    : undefined;
}

/** The views of a kind's servers, one per folder. */
export class ServerViews implements vscode.Disposable {
  private readonly panels = new Map<string, vscode.WebviewPanel>();

  /**
   * @param context - The extension context.
   * @param kind - The kind whose pages the views frame.
   */
  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly kind: ServerKind,
  ) {}

  /**
   * Shows a folder's files of the kind, or one of them, from its server's origin.
   *
   * @param server - The folder's running server.
   * @param id - A file to open, or nothing for the list.
   */
  async show(server: ArtifactServer, id?: string): Promise<void> {
    const key = server.folder.uri.fsPath;
    const title = `${this.kind.viewTitle} — ${server.folder.name}`;
    // The server's address as this window reaches it: the same on a local
    // machine, forwarded on a remote one — loopback, its own origin.
    const external = await vscode.env.asExternalUri(
      vscode.Uri.parse(server.origin),
    );
    const address = external.toString(true);
    const src = this.kind.pageUrl(new URL(address).origin, id);
    let panel = this.panels.get(key);
    if (panel && !id) {
      // Open already: brought forward as it is, not loaded again.
      panel.reveal();
      return;
    }
    if (!panel) {
      if (!onLoopback(address)) {
        // The MCP server answers its own loopback page only: said, not left to fail in the page.
        void vscode.window.showWarningMessage(
          this.kind.words.forwarded(address),
        );
      }
      panel = vscode.window.createWebviewPanel(
        this.kind.viewType,
        title,
        vscode.ViewColumn.Active,
        {
          // The framed page runs its own scripts: a sandbox without them would stop it.
          enableScripts: true,
          retainContextWhenHidden: true,
          localResourceRoots: [],
        },
      );
      panel.iconPath = vscode.Uri.joinPath(
        this.context.extensionUri,
        "images",
        "datalayer-logo.png",
      );
      this.panels.set(key, panel);
      panel.onDidDispose(() => this.panels.delete(key));
    }
    panel.title = title;
    panel.webview.html = decksPanelHtml(src, title);
    panel.reveal();
  }

  /**
   * Closes every view whose folder has no server running: one that exited,
   * was stopped, or whose folder left the workspace.
   *
   * @param live - The folders with a server running.
   */
  closeAllBut(live: ReadonlySet<string>): void {
    for (const [key, panel] of [...this.panels]) {
      if (!live.has(key)) {
        panel.dispose();
      }
    }
  }

  /**
   * Closes a folder's view, or every view.
   *
   * @param folder - The folder, or nothing for all.
   */
  close(folder?: vscode.WorkspaceFolder): void {
    for (const [key, panel] of [...this.panels]) {
      if (!folder || folder.uri.fsPath === key) {
        panel.dispose();
      }
    }
  }

  /** Closes every view, with the extension. */
  dispose(): void {
    this.close();
  }
}

/**
 * Registers a kind's *Open … with its Agent*, and closes the view of a
 * server that exits or is stopped: the command starts it again.
 *
 * @param service - The kind's servers.
 * @param views - The kind's views.
 *
 * @returns What to dispose with the extension.
 */
export function registerAgentCommand(
  service: ArtifactServerService,
  views: ServerViews,
): vscode.Disposable[] {
  const { kind } = service;
  return [
    vscode.commands.registerCommand(
      kind.agentCommand,
      async (resource?: vscode.Uri) => {
        const uri = fileOfKind(kind, resource);
        if (!uri) {
          void vscode.window.showErrorMessage(kind.words.openFirst);
          return;
        }
        const folder = vscode.workspace.getWorkspaceFolder(uri);
        const id =
          folder && uri.scheme === "file"
            ? serverIdOfFile(folder.uri.fsPath, uri.fsPath, kind.file.extension)
            : undefined;
        if (!folder || !id) {
          void vscode.window.showErrorMessage(kind.words.notServed);
          return;
        }
        // The server reads the file: what the editor holds is saved first.
        const open = vscode.workspace.textDocuments.find(
          (document) => document.uri.toString() === uri.toString(),
        );
        if (open?.isDirty && !(await open.save())) {
          return;
        }
        const server = await startedServerOf(service, folder);
        if (server) {
          await views.show(server, id);
        }
      },
    ),
    service.onDidChange(() => {
      views.closeAllBut(
        new Set(service.list().map((server) => server.folder.uri.fsPath)),
      );
    }),
  ];
}

/**
 * Where the servers keep their state: the workspace's storage of the
 * extension, so nothing of theirs is written in a folder. A window with no
 * workspace storage has no folder to serve; the global storage stands in.
 *
 * @param context - The extension context.
 *
 * @returns The storage directory's path.
 */
export function serverStorageOf(context: vscode.ExtensionContext): string {
  return (context.storageUri ?? context.globalStorageUri).fsPath;
}

/**
 * Registers *Open … with its Agent* for the documents, the spreadsheets,
 * the boards and the notebooks; the decks register theirs with their other
 * commands (`commands/decks`). Each service is disposed with the
 * extension, which stops every server it started.
 *
 * @param context - The extension context.
 */
export function registerArtifactAgentCommands(
  context: vscode.ExtensionContext,
): void {
  const storage = serverStorageOf(context);
  for (const kind of [DOCS_SERVER, CELLS_SERVER, BOARDS_SERVER]) {
    const service = new ArtifactServerService(kind, storage);
    const views = new ServerViews(context, kind);
    context.subscriptions.push(
      service,
      views,
      ...registerAgentCommand(service, views),
    );
  }
  context.subscriptions.push(
    vscode.commands.registerCommand(NOTEBOOK_AGENT_COMMAND, () =>
      vscode.commands.executeCommand(AGENT_CHAT_COMMAND),
    ),
  );
}
