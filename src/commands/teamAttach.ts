/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Copilot in a Datalayer session: *Datalayer: Attach Copilot to a Session*
 * is one action for somebody signed in. Run on a session of the Sessions
 * list, or with a session picked among the open ones, it makes the invite
 * itself (one request to ai-agents, with the person's sign-in) and starts
 * `agent sessions attach <code>` as a child of the extension host, which
 * owns it: the bridge redeems the code with the person's own sign-in, holds
 * the session's socket and pushes each mention of the attached agent
 * (`chat/teamAttach`). A code somebody else made is pasted instead
 * (*Paste an invite's code…*), the only way while signed out.
 *
 * - A mention shows a notification, its author and first line, with
 *   *Open in Copilot Chat*: the chat's input filled with the mention,
 *   quoted, not sent (`workbench.action.chat.open` with `isPartialQuery`).
 *   With `datalayer.agentTeams.autoSubmit` on in the user settings it is sent at
 *   once; a workspace's value is never read.
 * - Copilot's reply is not read by the extension: *Datalayer: Answer in
 *   Session* posts the selected text, or the text copied, as the answer to
 *   the mention (`session_post` with `reply_to`).
 * - The status bar says attached and waiting, or the mentions held.
 * - *Datalayer: Detach Copilot* ends the bridge; so does the extension's
 *   deactivation.
 *
 * @module commands/teamAttach
 */

import { type ChildProcess, spawn } from "child_process";
import * as os from "os";
import { createInterface } from "readline";
import * as vscode from "vscode";

import {
  type AttachableSession,
  attachableSessionsOf,
  type AttachedMention,
  autoSubmitOf,
  BridgeSlot,
  chatQueryOf,
  COPILOT_CLIENT,
  firstLineOf,
  inviteCodeOf,
  inviteCodeOfAnswer,
  PASTE_CODE,
  sessionInvitesUrl,
  TeamAttachClient,
} from "../chat/teamAttach";
import type { SessionItem } from "../providers/sessionsTreeProvider";
import { launchOf } from "../services/apps/loopProcess";
import { getValidatedSettingsGroup } from "../services/config/settingsValidator";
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
  client: TeamAttachClient;
  /** The bridge's sentence on attaching ("Attached as ... to session ..."). */
  said: string;
}

/** What the attach reads of the person signed in. */
export interface TeamAttachSignIn {
  /** Whether the person is signed in. */
  isAuthenticated(): boolean;
  /** The person's token, or `""` signed out. */
  getToken(): string;
  /** The sessions on Datalayer, as the Sessions list reads them: one request. */
  sessions(): Promise<Parameters<typeof attachableSessionsOf>[0]>;
}

/**
 * Registers the attach, answer and detach commands, the status bar item,
 * and the detach on deactivation.
 *
 * @param context - The extension context; its subscriptions end the bridge.
 * @param localRuntimes - The local runtimes, which find `agent`.
 * @param signIn - The person signed in, who makes the invite, and their sessions.
 */
export function registerTeamAttachCommands(
  context: vscode.ExtensionContext,
  localRuntimes: LocalRuntimeService,
  signIn: TeamAttachSignIn,
): void {
  const output = vscode.window.createOutputChannel(
    "Datalayer: Copilot in a Session",
  );
  const status = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    90,
  );
  const slot = new BridgeSlot<Attached>();

  const show = (): void => {
    const attached = slot.current;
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
      held === 0
        ? "datalayer.agentTeams.detach"
        : "datalayer.agentTeams.answer";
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
    const autoSubmit = autoSubmitOf(
      vscode.workspace
        .getConfiguration("datalayer.agentTeams")
        .inspect<boolean>("autoSubmit"),
    );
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

  /**
   * Ends a bridge: its client, its input, its process, and the slot when
   * it is still the one attached. Every way a bridge stops comes here: a
   * detach, the process's exit or error, its input's error, a failed attach.
   *
   * @param bridge - The bridge that ends.
   * @param why - Why it ends, the client's sentence.
   * @param warn - Whether to say that Copilot is detached.
   */
  const end = (bridge: Attached, why: string, warn: boolean): void => {
    bridge.client.close(why);
    const stdin = bridge.child.stdin;
    if (stdin && !stdin.destroyed) {
      stdin.end();
    }
    if (bridge.child.exitCode === null && !bridge.child.killed) {
      bridge.child.kill("SIGTERM");
    }
    if (slot.release(bridge) && warn) {
      void vscode.window.showWarningMessage(`Copilot is detached: ${why}`);
    }
    show();
  };

  const detach = (): void => {
    // Also cancels an attach still asking: its claim no longer holds.
    const was = slot.release();
    if (was) {
      end(was, "Detached.", false);
    }
    show();
  };

  /**
   * Makes the invite of the person's own Copilot into a session: one request.
   *
   * @param address - The session's address.
   *
   * @returns The invite's code.
   */
  const invited = async (address: string): Promise<string> => {
    const response = await fetch(
      sessionInvitesUrl(
        getValidatedSettingsGroup("services").aiAgentsUrl,
        address,
      ),
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${signIn.getToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ client: COPILOT_CLIENT, sponsor_uid: "" }),
      },
    );
    if (!response.ok) {
      let detail = "";
      try {
        const body = (await response.json()) as { detail?: unknown };
        detail = typeof body.detail === "string" ? body.detail : "";
      } catch {
        // The status says it.
      }
      throw new Error(detail || `ai-agents answered ${response.status}.`);
    }
    return inviteCodeOfAnswer(await response.json());
  };

  /**
   * Asks for a code somebody else made.
   *
   * @returns The code, or undefined when nothing was pasted.
   */
  const pasted = async (): Promise<string | undefined> =>
    inviteCodeOf(
      await vscode.window.showInputBox({
        title: "Attach Copilot to a Session",
        prompt:
          "The invite's code (`agent sessions invite <session> --client copilot`). Copilot reads the whole session and answers in it.",
        ignoreFocusOut: true,
      }),
    );

  /**
   * The code Copilot attaches with: of an invite made here for the session
   * given or picked, else pasted.
   *
   * @param address - The session the command was run on, when it was.
   *
   * @returns The code, or undefined when the person cancelled.
   */
  const codeFor = async (address: string): Promise<string | undefined> => {
    if (address) {
      return invited(address);
    }
    if (!signIn.isAuthenticated()) {
      return pasted();
    }
    const open: AttachableSession[] = attachableSessionsOf(
      await signIn.sessions(),
    );
    if (open.length === 0) {
      return pasted();
    }
    const picked = await vscode.window.showQuickPick(
      [
        ...open.map((one) => ({
          label: one.label,
          description: one.description,
          address: one.address,
        })),
        { label: PASTE_CODE, description: "", address: "" },
      ],
      {
        title: "Attach Copilot to a Session",
        placeHolder:
          "An open session of yours: Copilot reads the whole session and answers in it.",
        ignoreFocusOut: true,
      },
    );
    if (!picked) {
      return undefined;
    }
    return picked.address ? invited(picked.address) : pasted();
  };

  const attach = async (item?: SessionItem): Promise<void> => {
    // Taken before the first await: a second attach is refused at once.
    const claim = slot.reserve();
    if (!claim) {
      void vscode.window.showInformationMessage(
        slot.current
          ? `${slot.current.said} Detach it first to attach to another session.`
          : "Copilot is being attached to a session already.",
      );
      return;
    }
    let code: string;
    let program: string;
    try {
      // `agent` first: no invite is made for a bridge that cannot start.
      // Attaching starts no local runtime: `agent` is found even while
      // local runtimes are turned off.
      program = await agentPath(localRuntimes, { localRuntime: false });
      const row = item?.row;
      const found = await codeFor(
        row?.agentUid ? `${row.agentUid}:${row.uid}` : "",
      );
      if (!found) {
        slot.release(claim);
        return;
      }
      code = found;
    } catch (error) {
      slot.release(claim);
      void vscode.window.showErrorMessage(
        error instanceof Error ? error.message : String(error),
      );
      return;
    }
    // A detach while the code was asked for, or `agent` looked for, let go.
    if (!slot.holds(claim)) {
      return;
    }
    let child: ChildProcess;
    try {
      // A `.cmd` launcher on Windows goes through the shell, each value
      // quoted; the code has only letters, digits, - and _.
      const launch = launchOf(program, ["sessions", "attach", code]);
      child = spawn(launch.command, launch.args, {
        cwd: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? os.homedir(),
        env: commandEnvironment(),
        shell: launch.shell,
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (error) {
      slot.release(claim);
      void vscode.window.showErrorMessage(
        `Copilot could not attach: ${error instanceof Error ? error.message : String(error)}`,
      );
      return;
    }
    const client = new TeamAttachClient(
      (line) => {
        child.stdin?.write(`${line}\n`);
      },
      { onMention: told, onChange: show },
    );
    const current: Attached = { child, client, said: "Attaching..." };
    slot.fill(claim, current);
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
    // The bridge closing its input while a line is written (EPIPE) ends it
    // as its exit does, instead of an uncaught error in the extension host.
    child.stdin?.on("error", (error) =>
      end(
        current,
        lastSaid || `The bridge's input closed: ${error.message}`,
        true,
      ),
    );
    child.on("error", (error) => end(current, lastSaid || error.message, true));
    child.on("exit", (exitCode) =>
      end(
        current,
        lastSaid || `The bridge ended (${exitCode ?? "stopped"}).`,
        true,
      ),
    );
    try {
      await client.initialize();
    } catch (error) {
      end(
        current,
        error instanceof Error ? error.message : String(error),
        false,
      );
      void vscode.window.showErrorMessage(
        `Copilot could not attach: ${lastSaid || (error instanceof Error ? error.message : String(error))}`,
      );
      return;
    }
    show();
  };

  const answer = async (): Promise<void> => {
    const client = slot.current?.client;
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
    vscode.commands.registerCommand(
      "datalayer.agentTeams.attachCopilot",
      attach,
    ),
    vscode.commands.registerCommand("datalayer.agentTeams.answer", answer),
    vscode.commands.registerCommand("datalayer.agentTeams.detach", detach),
    // The extension's deactivation ends the bridge.
    { dispose: detach },
  );
}
