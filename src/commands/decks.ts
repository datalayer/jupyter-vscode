/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Decks with their agent: *Datalayer: Open Decks* shows a folder's decks,
 * *Datalayer: New Deck on the Decks Server…* creates one (the starter deck
 * the interface's New deck makes, a `.deck` file of the folder) and opens
 * it, *Datalayer: Open the Deck with its Agent* shows the `.deck` file of
 * the active editor there, *Datalayer: Stop the Decks Server* stops the
 * folder's server. A `.deck` file is edited without the server in its own
 * editor (`providers/fileEditorProvider`); the server reads and writes the
 * same file. Each command starts the folder's decks server first
 * (`services/decks/decksServerService`), a background process the
 * extension manages; the decks page opens in an editor tab framing the
 * server's own origin (`ui/decks/decksPanelHtml`), where its agent finds
 * its MCP server in `/config` and the deck's editing tools as the page's
 * own. One tab per folder, revealed when open. In a window that reaches the
 * server through a forwarded address that is not loopback (a codespace, a
 * tunnel in a browser), the MCP server refuses the page: the person is told.
 *
 * @module commands/decks
 */

import { DECKS_WORDS } from "@datalayer/agent-runtimes/lib/portable/decksServer";
import * as vscode from "vscode";

import type { ArtifactServer } from "../services/artifactServers/artifactServerService";
import type { DecksServerService } from "../services/decks/decksServerService";
import {
  registerAgentCommand,
  ServerViews,
  showServerRefusal,
  startedServerOf,
} from "./artifactAgents";
import {
  DECKS_NEW_COMMAND,
  DECKS_OPEN_COMMAND,
  DECKS_STOP_COMMAND,
} from "./decksIds";

/**
 * The folder whose decks are opened: the only one, else the one picked.
 *
 * @returns The folder, or undefined when none is open or the person cancelled.
 */
async function pickFolder(): Promise<vscode.WorkspaceFolder | undefined> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  if (folders.length === 0) {
    void vscode.window.showErrorMessage(DECKS_WORDS.noFolder);
    return undefined;
  }
  if (folders.length === 1) {
    return folders[0];
  }
  return vscode.window.showWorkspaceFolderPick({
    placeHolder: "Whose files does the deck's agent read and write?",
  });
}

/**
 * Registers the decks commands; the service is disposed with the
 * extension, which stops every server it started.
 *
 * @param context - The extension context.
 * @param decks - The decks servers.
 */
export function registerDecksCommands(
  context: vscode.ExtensionContext,
  decks: DecksServerService,
): void {
  const views = new ServerViews(context, decks.kind);
  const serverOf = (
    folder: vscode.WorkspaceFolder,
  ): Promise<ArtifactServer | undefined> => startedServerOf(decks, folder);

  context.subscriptions.push(
    decks,
    views,
    vscode.commands.registerCommand(DECKS_OPEN_COMMAND, async () => {
      const folder = await pickFolder();
      const server = folder && (await serverOf(folder));
      if (server) {
        await views.show(server);
      }
    }),
    vscode.commands.registerCommand(DECKS_NEW_COMMAND, async () => {
      const folder = await pickFolder();
      if (!folder) {
        return;
      }
      const title = await vscode.window.showInputBox({
        prompt: DECKS_WORDS.newDeckPrompt,
        placeHolder: "Quarterly review",
        validateInput: (value) =>
          /[a-z0-9]/i.test(value)
            ? undefined
            : "A title needs a letter or a digit to name the deck.",
      });
      if (!title) {
        return;
      }
      const server = await serverOf(folder);
      if (!server) {
        return;
      }
      try {
        const id = await decks.createDeck(server, title.trim());
        await views.show(server, id);
        void vscode.window.showInformationMessage(DECKS_WORDS.created(id));
      } catch (error) {
        await showServerRefusal(decks, error);
      }
    }),
    // *Open the Deck with its Agent*, and a stopped server's view closed.
    ...registerAgentCommand(decks, views),
    vscode.commands.registerCommand(DECKS_STOP_COMMAND, async () => {
      const running = decks.list();
      if (running.length === 0) {
        void vscode.window.showInformationMessage(
          "No decks server runs: Datalayer: Open Decks starts one.",
        );
        return;
      }
      const folder =
        running.length === 1
          ? running[0]?.folder
          : await vscode.window.showWorkspaceFolderPick({
              placeHolder: "Stop the decks server of which folder?",
            });
      if (!folder) {
        return;
      }
      views.close(folder);
      await decks.stop(folder);
    }),
  );
}
