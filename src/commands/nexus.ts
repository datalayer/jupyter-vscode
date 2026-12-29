/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Copilot in a Datalayer session: *Datalayer: Attach Copilot to a Session*
 * takes an invite's code and starts `agent sessions attach <code>` as a
 * child of the extension host, which owns it: the bridge redeems the code
 * with the person's own sign-in, holds the session's socket and pushes
 * each mention of the attached agent (`chat/nexusAttach`).
 *
 * - A mention shows a notification, its author and first line, with
 *   *Open in Copilot Chat*: the chat's input filled with the mention,
 *   quoted, not sent (`workbench.action.chat.open` with `isPartialQuery`).
 *   With `datalayer.nexus.autoSubmit` it is sent at once.
 * - Copilot's reply is not read by the extension: *Datalayer: Answer in
 *   Session* posts the selected text, or the text copied, as the answer to
 *   the mention (`session_post` with `reply_to`).
 * - The status bar says attached and waiting, or the mentions held.
 * - *Datalayer: Detach Copilot* ends the bridge; so does the extension's
 *   deactivation.
 *
 * @module commands/nexus
 */

import { type ChildProcess, spawn } from "child_process";
import * as os from "os";
import { createInterface } from "readline";
import * as vscode from "vscode";

import {
  type AttachedMention,
  chatQueryOf,
  firstLineOf,
  NexusClient,
} from "../chat/nexusAttach";
import type { LocalRuntimeService } from "../services/localRuntime/localRuntimeService";
import {
  agentPath,
  commandEnvironment,
} from "../services/products/agentCommand";

/** The command that opens the chat, with a query. */
const CHAT_OPEN = "workbench.action.chat.open";

/** One bridge, attached: its process, its client, what it said of itself. */
interface Attached {
  child: ChildProcess;
  client: NexusClient;
  /** The bridge's sentence on attaching ("Attached as ... to session ..."). */
  said: string;
}

/**
 * Registers the attach, answer and detach commands, the status bar item,
 * and the detach on deactivation.
 *
 * @param context - The extension context; its subscriptions end the bridge.
 * @param localRuntimes - The local runtimes, which find `agent`.
 */
export function registerNexusCommands(
  context: vscode.ExtensionContext,
  localRuntimes: LocalRuntimeService,
): void {
  const output = vscode.window.createOutputChannel(
    "Datalayer: Copilot in a Session",
  );
  const status = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    90,
  );
  let attached: Attached | undefined;

  const show = (): void => {
    if (!attached || attached.client.closed !== undefined) {
      status.hide();
      return;
    }
    const held = attached.client.mentions().length;
    status.text =
      held === 0
        ? "$(copilot) Attached, waiting"
        : `$(bell-dot) ${held} ${held === 1 ? "mention" : "mentions"}`;
    status.tooltip = `${attached.said}\n${
      held === 0
        ? "No mention waits. Click to detach."
        : "Click to answer in the session."
    }`;
    status.command =
      held === 0 ? "datalayer.nexus.detach" : "datalayer.nexus.answer";
    status.show();
  };

  const openInChat = async (
    mention: AttachedMention,
    submit: boolean,
  ): Promise<void> => {
    const known = await vscode.commands.getCommands(true);
    if (!known.includes(CHAT_OPEN)) {
      void vscode.window.showErrorMessage(
        "This VS Code has no chat to open: install GitHub Copilot Chat.",
      );
      return;
    }
    await vscode.commands.executeCommand(CHAT_OPEN, {
      query: chatQueryOf(mention),
      mode: "agent",
      isPartialQuery: !submit,
    });
  };

  const told = (mention: AttachedMention): void => {
    output.appendLine(
      `Mention ${mention.uid} by ${mention.by}, due ${mention.deadline}.`,
    );
    const autoSubmit = vscode.workspace
      .getConfiguration("datalayer.nexus")
      .get<boolean>("autoSubmit", false);
    if (autoSubmit) {
      void openInChat(mention, true);
    }
    const open = "Open in Copilot Chat";
    void vscode.window
      .showInformationMessage(
        `${mention.by || "Someone"} mentions Copilot: ${firstLineOf(mention)}`,
        ...(autoSubmit ? [] : [open]),
      )
      .then((picked) => {
        if (picked === open) {
          void openInChat(mention, false);
        }
      });
  };

  const detach = (): void => {
    const was = attached;
    attached = undefined;
    if (was) {
      was.client.close("Detached.");
      was.child.stdin?.end();
      if (was.child.exitCode === null) {
        was.child.kill("SIGTERM");
      }
    }
    show();
  };

  const attach = async (): Promise<void> => {
    if (attached) {
      void vscode.window.showInformationMessage(
        `${attached.said} Detach it first to attach to another session.`,
      );
      return;
    }
    const code = (
      await vscode.window.showInputBox({
        title: "Attach Copilot to a Session",
        prompt:
          "The invite's code (`agent sessions invite <session> --client copilot`). Copilot reads the whole session and answers in it.",
        ignoreFocusOut: true,
      })
    )?.trim();
    if (!code) {
      return;
    }
    let program: string;
    try {
      program = await agentPath(localRuntimes);
    } catch (error) {
      void vscode.window.showErrorMessage(
        error instanceof Error ? error.message : String(error),
      );
      return;
    }
    const child = spawn(program, ["sessions", "attach", code], {
      cwd: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? os.homedir(),
      env: commandEnvironment(),
      stdio: ["pipe", "pipe", "pipe"],
    });
    const client = new NexusClient(
      (line) => {
        child.stdin?.write(`${line}\n`);
      },
      { onMention: told, onChange: show },
    );
    const current: Attached = { child, client, said: "Attaching..." };
    attached = current;
    let lastSaid = "";
    createInterface({ input: child.stdout! }).on("line", (line) =>
      client.receive(line),
    );
    createInterface({ input: child.stderr! }).on("line", (line) => {
      output.appendLine(line);
      lastSaid = line.replace(/^\u2717\s*/, "");
      if (line.startsWith("Attached as ")) {
        current.said = line;
        show();
      }
    });
    child.on("error", (error) => client.close(error.message));
    child.on("exit", (exitCode) => {
      const why = lastSaid || `The bridge ended (${exitCode ?? "stopped"}).`;
      client.close(why);
      if (attached === current) {
        attached = undefined;
        void vscode.window.showWarningMessage(`Copilot is detached: ${why}`);
      }
      show();
    });
    try {
      await client.initialize();
    } catch (error) {
      if (attached === current) {
        detach();
      }
      void vscode.window.showErrorMessage(
        `Copilot could not attach: ${lastSaid || (error instanceof Error ? error.message : String(error))}`,
      );
      return;
    }
    show();
  };

  const answer = async (): Promise<void> => {
    const client = attached?.client;
    const held = client?.mentions() ?? [];
    if (!client || held.length === 0) {
      void vscode.window.showInformationMessage(
        "No mention of Copilot waits for an answer.",
      );
      return;
    }
    const mention =
      held.length === 1
        ? held[0]
        : (
            await vscode.window.showQuickPick(
              held.map((one) => ({
                label: one.by || "Someone",
                description: firstLineOf(one),
                mention: one,
              })),
              { title: "Answer which mention?" },
            )
          )?.mention;
    if (!mention) {
      return;
    }
    const editor = vscode.window.activeTextEditor;
    const selected =
      editor && !editor.selection.isEmpty
        ? editor.document.getText(editor.selection)
        : "";
    const text = (selected || (await vscode.env.clipboard.readText())).trim();
    if (!text) {
      void vscode.window.showErrorMessage(
        "Select Copilot's reply, or copy it, then answer in the session.",
      );
      return;
    }
    const post = "Post";
    const preview = text.length > 200 ? `${text.slice(0, 199)}…` : text;
    const confirmed = await vscode.window.showInformationMessage(
      `Post this answer to ${mention.by ? `${mention.by}'s mention` : "the mention"} in the session?`,
      { modal: true, detail: preview },
      post,
    );
    if (confirmed !== post) {
      return;
    }
    try {
      await client.answer(text, mention.uid);
      void vscode.window.showInformationMessage("Answered in the session.");
    } catch (error) {
      void vscode.window.showErrorMessage(
        error instanceof Error ? error.message : String(error),
      );
    }
  };

  context.subscriptions.push(
    output,
    status,
    vscode.commands.registerCommand("datalayer.nexus.attachCopilot", attach),
    vscode.commands.registerCommand("datalayer.nexus.answer", answer),
    vscode.commands.registerCommand("datalayer.nexus.detach", detach),
    // The extension's deactivation ends the bridge.
    { dispose: detach },
  );
}
