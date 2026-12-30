/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Copilot in a Datalayer session: *Datalayer: Attach Copilot to a Session*
 * is one action. Run on a session of the Sessions list, with a session
 * picked among the open ones, or with a session's address typed, it starts
 * `agent sessions attach <address> --client copilot --wait` as a child of
 * the extension host, which owns it: the bridge joins with the key made on
 * this machine, holds the session's socket and pushes each mention of the
 * attached agent (`chat/teamAttach`). No code is pasted anywhere.
 *
 * - A machine not approved for the session yet asks to join, and the bridge
 *   says an approval code. Signed in, the person reads here what is asked
 *   (the machine, its key's thumbprint, the session, the code: one request
 *   to ai-agents with their sign-in) and approves it, or not; the bridge,
 *   still running, attaches. Signed out, they are given the command that
 *   approves it in a terminal where they are signed in. Nothing is approved
 *   without that act, and the key is never read here.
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
  APPROVAL_REQUEST_TIMEOUT_MS,
  APPROVAL_TIMEOUT_MS,
  approvalDetailOf,
  approveCommandOf,
  type AttachableSession,
  attachableSessionsOf,
  attachArgsOf,
  type AttachedMention,
  attachRequestUrl,
  autoSubmitOf,
  BridgeSlot,
  chatQueryOf,
  ENTER_ADDRESS,
  firstLineOf,
  JOIN_TIMEOUT_MS,
  type JoinAsked,
  joinAskedOf,
  joinWordOf,
  sessionAddressOf,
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
  /** Whether it is attached: false while it joins, or waits for this machine's approval. */
  ready: boolean;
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
 * @param signIn - The person signed in, who approves this machine, and their sessions.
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
    if (!attached.ready) {
      status.text = "$(sync~spin) Attaching Copilot…";
      status.tooltip =
        "Copilot joins the session, or waits for this machine's approval. Click to cancel.";
      status.command = "datalayer.agentTeams.detach";
      status.show();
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
   * One request about a request to join, with the person's sign-in.
   *
   * @param what - Read what is asked, or approve it.
   * @param code - The approval code the bridge said.
   *
   * @returns What ai-agents answered.
   *
   * @throws Error with ai-agents' sentence when it refuses, or does not answer in time.
   */
  const asked = async (
    what: "shown" | "approve",
    code: string,
  ): Promise<unknown> => {
    const response = await fetch(
      attachRequestUrl(getValidatedSettingsGroup("services").aiAgentsUrl, what),
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${signIn.getToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ approval_code: code }),
        signal: AbortSignal.timeout(APPROVAL_REQUEST_TIMEOUT_MS),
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
    return response.json();
  };

  /**
   * Gives the command that approves this machine in a terminal: typed in a
   * new one and not run, or copied. The person runs it, signed in there.
   *
   * @param said - Why it is approved in a terminal, and that the bridge waits.
   * @param code - The approval code the bridge said.
   */
  const approveInTerminal = async (
    said: string,
    code: string,
  ): Promise<void> => {
    const command = approveCommandOf(code);
    const open = "Open a Terminal";
    const copy = "Copy the Command";
    const picked = await vscode.window.showWarningMessage(
      `${said} Approve it within 10 minutes in a terminal where you are signed in (\`datalayer sign in\`): ${command}`,
      open,
      copy,
    );
    if (picked === open) {
      const terminal = vscode.window.createTerminal("Datalayer: approve");
      terminal.show();
      // Typed, not run: approving is the person's own act.
      terminal.sendText(command, false);
    } else if (picked === copy) {
      await vscode.env.clipboard.writeText(command);
    }
  };

  /**
   * The approval of this machine's key for a session, asked by the bridge.
   * Signed in, the person reads what is asked and approves it here, or
   * not; signed out, they are given the terminal command. A request that
   * cannot be read, or is not the one started here, ends the bridge.
   *
   * @param bridge - The bridge that asked, still waiting.
   * @param address - The session it was started for.
   * @param code - The approval code it said.
   *
   * @returns True once approved here; false when it is left to a terminal.
   *
   * @throws Error with the sentence to show when nothing was approved and the bridge is to end.
   */
  const approved = async (
    bridge: Attached,
    address: string,
    code: string,
  ): Promise<boolean> => {
    if (!signIn.isAuthenticated()) {
      void approveInTerminal(
        "Copilot on this machine waits for your approval, and you are signed out of Datalayer in VS Code.",
        code,
      );
      return false;
    }
    const what: JoinAsked = joinAskedOf(await asked("shown", code), address);
    if (slot.current !== bridge) {
      return false;
    }
    const approve = "Approve";
    const picked = await vscode.window.showWarningMessage(
      `Approve Copilot on ${what.label} to join session ${what.name || what.session}?`,
      { modal: true, detail: approvalDetailOf(what, code) },
      approve,
    );
    // A detach, or the bridge's end, while the question was open: nothing is approved.
    if (slot.current !== bridge) {
      return false;
    }
    if (picked !== approve) {
      throw new Error("Not approved: nothing was changed.");
    }
    await asked("approve", code);
    return true;
  };

  /**
   * Asks for a session's address.
   *
   * @returns The address, or undefined when nothing was typed.
   */
  const typed = async (): Promise<string | undefined> =>
    sessionAddressOf(
      await vscode.window.showInputBox({
        title: "Attach Copilot to a Session",
        prompt:
          "The session's address, <AGENT_ULID>:<SESSION_ULID>. Copilot reads the whole session and answers in it.",
        ignoreFocusOut: true,
      }),
    );

  /**
   * The session Copilot attaches to: the one given, one picked among the
   * person's open ones, or one whose address is typed.
   *
   * @param address - The session the command was run on, when it was.
   *
   * @returns The address, or undefined when the person cancelled.
   */
  const addressFor = async (address: string): Promise<string | undefined> => {
    if (address) {
      return sessionAddressOf(address);
    }
    if (!signIn.isAuthenticated()) {
      return typed();
    }
    const open: AttachableSession[] = attachableSessionsOf(
      await signIn.sessions(),
    );
    if (open.length === 0) {
      return typed();
    }
    const picked = await vscode.window.showQuickPick(
      [
        ...open.map((one) => ({
          label: one.label,
          description: one.description,
          address: one.address,
        })),
        { label: ENTER_ADDRESS, description: "", address: "" },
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
    return picked.address ? sessionAddressOf(picked.address) : typed();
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
    let address: string;
    let program: string;
    try {
      // Attaching starts no local runtime: `agent` is found even while
      // local runtimes are turned off.
      program = await agentPath(localRuntimes, { localRuntime: false });
      const row = item?.row;
      const found = await addressFor(
        row?.agentUid ? `${row.agentUid}:${row.uid}` : "",
      );
      if (!found) {
        slot.release(claim);
        return;
      }
      address = found;
    } catch (error) {
      slot.release(claim);
      void vscode.window.showErrorMessage(
        error instanceof Error ? error.message : String(error),
      );
      return;
    }
    // A detach while the session was asked for, or `agent` looked for, let go.
    if (!slot.holds(claim)) {
      return;
    }
    let child: ChildProcess;
    try {
      // A `.cmd` launcher on Windows goes through the shell, each value
      // quoted; the address has only letters, digits and a colon.
      const launch = launchOf(program, attachArgsOf(address));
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
    const current: Attached = {
      child,
      client,
      said: "Attaching...",
      ready: false,
    };
    slot.fill(claim, current);
    show();
    let lastSaid = "";
    // The bridge's word that it is attached, waited for under a bound: it
    // answers no MCP before, and it may first ask for this machine's approval.
    let settle: (refused?: Error) => void = () => undefined;
    let waits = true;
    let bound: ReturnType<typeof setTimeout> | undefined;
    const joined = new Promise<void>((resolve, reject) => {
      settle = (refused) => {
        waits = false;
        clearTimeout(bound);
        if (refused) {
          reject(refused);
        } else {
          resolve();
        }
      };
    });
    const within = (ms: number, late: string): void => {
      if (!waits) {
        return;
      }
      clearTimeout(bound);
      bound = setTimeout(() => settle(new Error(late)), ms);
    };
    within(JOIN_TIMEOUT_MS, "`agent` did not attach in time.");
    let approvalAsked = false;
    createInterface({ input: child.stdout! }).on("line", (line) =>
      client.receive(line),
    );
    createInterface({ input: child.stderr! }).on("line", (line) => {
      output.appendLine(line);
      // A line of a frame drawn around an error says nothing.
      if (/[A-Za-z0-9]/.test(line)) {
        lastSaid = line.replace(/^\u2717\s*/, "");
      }
      const word = joinWordOf(line);
      if (word?.kind === "attached") {
        current.said = word.said;
        settle();
        return;
      }
      // Asked once by a bridge: a second sentence starts no second question.
      if (word?.kind !== "approval" || approvalAsked) {
        return;
      }
      approvalAsked = true;
      within(APPROVAL_TIMEOUT_MS, "Nobody approved this machine in time.");
      approved(current, address, word.code).then(
        (here) => {
          if (here && slot.current === current) {
            // The bridge asks again every few seconds: it attaches on its own.
            within(
              JOIN_TIMEOUT_MS,
              "`agent` did not attach once this machine was approved.",
            );
          }
        },
        (error: unknown) =>
          settle(error instanceof Error ? error : new Error(String(error))),
      );
    });
    // Every way the bridge stops by itself. Attached, it is ended and
    // said; before, the attach below is refused with the bridge's sentence
    // and says it once.
    const stopped = (why: string): void => {
      if (current.ready) {
        end(current, why, true);
        return;
      }
      settle(new Error(why));
      client.close(why);
    };
    // The bridge closing its input while a line is written (EPIPE) ends it
    // as its exit does, instead of an uncaught error in the extension host.
    child.stdin?.on("error", (error) =>
      stopped(lastSaid || `The bridge's input closed: ${error.message}`),
    );
    child.on("error", (error) => stopped(lastSaid || error.message));
    child.on("exit", (exitCode) =>
      stopped(lastSaid || `The bridge ended (${exitCode ?? "stopped"}).`),
    );
    try {
      await joined;
      await client.initialize();
      current.ready = true;
    } catch (error) {
      settle();
      // Detached meanwhile: the person knows.
      if (slot.current !== current) {
        return;
      }
      const why = error instanceof Error ? error.message : String(error);
      end(current, why, false);
      void vscode.window.showErrorMessage(
        `Copilot could not attach: ${why}${
          /No such option/.test(why)
            ? " Attaching takes agent-runtimes 1.14.29 or later: `uv tool upgrade agent-runtimes`."
            : ""
        }`,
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
