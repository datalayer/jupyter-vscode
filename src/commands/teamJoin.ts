/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Copilot in a Datalayer team session: two commands and one MCP server
 * definition provider. The logic is `chat/teamJoin`; here are VS Code's
 * parts.
 *
 * - *Datalayer: Join a Team Session with Copilot*, on a session of the
 *   Sessions list, with a session picked among the open ones, or with a
 *   session's address typed: Datalayer's MCP server is given to VS Code as
 *   an HTTP server definition, and Copilot Chat opens in agent mode with a
 *   prompt that has it call `team_join` and wait with `team_wait`.
 * - *Datalayer: Leave a Team Session with Copilot*: Copilot is asked to call
 *   `team_leave`; once no session is left, the server can be removed.
 * - The provider answers from the workspace's state and the settings, with
 *   no request. VS Code starts the server when Copilot needs it and signs
 *   the person in with OAuth, found from the server's own metadata: no
 *   header is set, and the extension's sign-in is not used.
 *
 * @module commands/teamJoin
 */

import * as vscode from "vscode";

import {
  ENTER_ADDRESS,
  type JoinableSession,
  type JoinedSession,
  joinWithCopilot,
  leaveWithCopilot,
  TEAM_PROVIDER_ID,
  type TeamJoinHost,
  teamServersOf,
  TeamSessions,
  teamStatusOf,
} from "../chat/teamJoin";
import type { SessionItem } from "../providers/sessionsTreeProvider";
import { getValidatedSettingsGroup } from "../services/config/settingsValidator";

/** The command that opens the chat, with a query. */
const CHAT_OPEN = "workbench.action.chat.open";

/** The setting that holds the address of Datalayer's MCP server. */
const MCP_URL_SETTING = "datalayer.services.mcpUrl";

/** What the join reads of the person signed in to Datalayer in VS Code. */
export interface TeamJoinSignIn {
  /** Whether the person is signed in. */
  isAuthenticated(): boolean;
  /** The sessions on Datalayer, as the Sessions list reads them: one request. */
  sessions(): ReturnType<TeamJoinHost["sessions"]>;
}

/**
 * Registers the join and leave commands, the MCP server definition provider
 * and the status bar item.
 *
 * @param context - The extension context: its workspace state keeps what was joined.
 * @param signIn - The person signed in, for the pick of their open sessions.
 */
export function registerTeamJoinCommands(
  context: vscode.ExtensionContext,
  signIn: TeamJoinSignIn,
): void {
  const serverChanged = new vscode.EventEmitter<void>();
  const teams = new TeamSessions(context.workspaceState, () =>
    serverChanged.fire(),
  );
  const status = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    90,
  );
  status.command = "datalayer.teamSessions.leave";

  const show = (): void => {
    const said = teamStatusOf(teams.sessions());
    if (!said) {
      status.hide();
      return;
    }
    status.text = said.text;
    status.tooltip = said.tooltip;
    status.show();
  };

  const provider: vscode.McpServerDefinitionProvider<vscode.McpHttpServerDefinition> =
    {
      onDidChangeMcpServerDefinitions: serverChanged.event,
      // Asked eagerly by VS Code: the state and the settings only, no request.
      provideMcpServerDefinitions: () =>
        teamServersOf(
          teams.serverOn(),
          getValidatedSettingsGroup("services").mcpUrl,
        ).map(
          (server) =>
            new vscode.McpHttpServerDefinition(
              server.label,
              vscode.Uri.parse(server.url),
            ),
        ),
      // Asked when the server starts: a server removed meanwhile does not.
      resolveMcpServerDefinition: (server) =>
        teams.serverOn() ? server : undefined,
    };

  const host: TeamJoinHost = {
    hasChat: async () =>
      (await vscode.commands.getCommands(true)).includes(CHAT_OPEN),
    openChat: async (prompt) => {
      await vscode.commands.executeCommand(CHAT_OPEN, {
        query: prompt,
        mode: "agent",
      });
    },
    signedIn: () => signIn.isAuthenticated(),
    sessions: () => signIn.sessions(),
    pick: async (sessions: readonly JoinableSession[]) =>
      (
        await vscode.window.showQuickPick(
          [
            ...sessions.map((one) => ({
              label: one.label,
              description: one.description,
              address: one.address,
            })),
            { label: ENTER_ADDRESS, description: "", address: ENTER_ADDRESS },
          ],
          {
            title: "Join a Team Session with Copilot",
            placeHolder:
              "An open session of yours: Copilot joins it as your agent, under its invite.",
            ignoreFocusOut: true,
          },
        )
      )?.address,
    typed: async () =>
      vscode.window.showInputBox({
        title: "Join a Team Session with Copilot",
        prompt:
          "The session's address, <AGENT_ULID>:<SESSION_ULID>. Copilot joins it as your agent, under its invite.",
        ignoreFocusOut: true,
      }),
    pickJoined: async (joined: readonly JoinedSession[]) =>
      (
        await vscode.window.showQuickPick(
          joined.map((one) => ({
            label: one.name || one.address,
            description: one.name ? one.address : "",
            address: one.address,
          })),
          { title: "Leave which team session?" },
        )
      )?.address,
    say: (sentence) => {
      void vscode.window.showInformationMessage(sentence);
    },
    offerRemove: async (sentence) => {
      const remove = "Remove the Server";
      return (
        (await vscode.window.showInformationMessage(sentence, remove)) ===
        remove
      );
    },
  };

  const run = async (act: () => Promise<unknown>): Promise<void> => {
    try {
      await act();
    } catch (error) {
      void vscode.window.showErrorMessage(
        error instanceof Error ? error.message : String(error),
      );
    }
    show();
  };

  context.subscriptions.push(
    serverChanged,
    status,
    vscode.lm.registerMcpServerDefinitionProvider(TEAM_PROVIDER_ID, provider),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(MCP_URL_SETTING) && teams.serverOn()) {
        serverChanged.fire();
      }
    }),
    vscode.commands.registerCommand(
      "datalayer.teamSessions.join",
      (item?: SessionItem) => {
        const row = item?.row;
        return run(() =>
          joinWithCopilot(
            teams,
            host,
            row?.agentUid
              ? { address: `${row.agentUid}:${row.uid}`, name: row.name ?? "" }
              : undefined,
          ),
        );
      },
    ),
    vscode.commands.registerCommand("datalayer.teamSessions.leave", () =>
      run(() => leaveWithCopilot(teams, host)),
    ),
  );
  show();
}
