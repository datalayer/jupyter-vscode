/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The servers a file is opened with its agent on (`serverKinds`: decks,
 * documents, spreadsheets, boards), processes the extension manages as it
 * manages the local runtime: one server of a kind per folder, started when
 * a file of the kind is opened with its agent (never at activation), on a
 * free loopback port the extension picks, ready once `GET /config` answers
 * and names its MCP server, its output in the kind's channel, stopped on
 * deactivation and when the folder closes, one still starting too. The
 * command is always run without a shell (`decksInvocation`), with the
 * trimmed environment.
 *
 * A server is started with the folder as the place its files are kept
 * (`--<kind>-dir`): the page it serves at `/<route>/<id>` is the folder's
 * own file, read and written where it is.
 *
 * The server carries the agent's MCP server at `/mcp` of its own origin
 * (file tools on the folder), which answers that origin's page only: the
 * view loads the page from the server's origin (`ui/decks/decksPanelHtml`).
 *
 * @module services/artifactServers/artifactServerService
 */

import {
  decksInvocation,
  decksOriginOf,
} from "@datalayer/agent-runtimes/lib/portable/decksServer";
import { type ChildProcess, execFile, spawn } from "child_process";
import * as net from "net";
import * as os from "os";
import * as readline from "readline";
import * as vscode from "vscode";

import { getValidatedSettingsGroup } from "../config/settingsValidator";
import { exists, terminate } from "../localRuntime/localRuntimeService";
import {
  folderEnvironmentOf,
  serverArgumentsOf,
  type ServerConfig,
  type ServerDetection,
  type ServerKind,
  type ServerRefusalReason,
} from "./serverKinds";

/** How long a command (`about`, `new`) has to answer. */
const COMMAND_TIMEOUT_MS = 30_000;

/**
 * Runs a kind's command to completion, stdout and stderr together: no
 * shell (`decksInvocation`), the trimmed environment.
 *
 * @param kind - The kind whose command it is.
 * @param path - Where the command is.
 * @param args - Its arguments.
 * @param environment - What it is run with: the kind's own environment when
 * none is given; a command on a folder is given the folder's
 * (`folderEnvironmentOf`), so its state is kept out of the folder.
 *
 * @returns Whether it exited 0, and what it wrote.
 */
export function runServerCommand(
  kind: ServerKind,
  path: string,
  args: readonly string[],
  environment: Record<string, string> = kind.environment(process.env),
): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    let invocation: ReturnType<typeof decksInvocation>;
    try {
      invocation = decksInvocation(process.platform, path, args);
    } catch (error) {
      resolve({
        ok: false,
        output: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    execFile(
      invocation.command,
      invocation.args,
      {
        encoding: "utf8",
        timeout: COMMAND_TIMEOUT_MS,
        env: environment,
        shell: invocation.shell,
        maxBuffer: 4 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const output = `${stdout}${stderr ? `\n${stderr}` : ""}`;
        resolve({
          ok: !error,
          output: error && !output.trim() ? error.message : output,
        });
      },
    );
  });
}

/** A server running for one folder. */
export interface ArtifactServer {
  folder: vscode.WorkspaceFolder;
  /** `http://127.0.0.1:<port>`: the page's origin, the one its MCP server answers. */
  origin: string;
  port: number;
  pid: number;
  /** The package's version, as the command's `about` said it. */
  version: string;
  config: ServerConfig;
}

/** A server is not started: the sentence says why and what to do. */
export class ArtifactServerRefused extends Error {
  /**
   * @param reason - Why.
   * @param sentence - The sentence shown.
   */
  constructor(
    public readonly reason: ServerRefusalReason | "failed",
    sentence: string,
  ) {
    super(sentence);
    this.name = "ArtifactServerRefused";
  }
}

interface Running {
  server: ArtifactServer;
  child: ChildProcess;
}

/**
 * A free port on loopback: listened on, then let go for the server.
 *
 * @returns A port number nothing listens on.
 */
export function freeLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address ? address.port : 0;
      probe.close(() =>
        port ? resolve(port) : reject(new Error("No free port on 127.0.0.1.")),
      );
    });
  });
}

/** Starts, lists and stops the servers of one kind, one per workspace folder. */
export class ArtifactServerService implements vscode.Disposable {
  private readonly running = new Map<string, Running>();
  private readonly starting = new Map<string, Promise<ArtifactServer>>();
  /** Every process spawned and not exited, by folder: one still starting is stopped as one running is. */
  private readonly children = new Map<string, ChildProcess>();
  /** The folders stopped while their server was still to be spawned: the start ends there. */
  private readonly cancelled = new Set<string>();
  private disposed = false;
  private readonly changed = new vscode.EventEmitter<void>();
  private readonly subscriptions: vscode.Disposable[] = [];
  private channel: vscode.OutputChannel | undefined;

  /** Fires when a server starts or stops. */
  readonly onDidChange: vscode.Event<void> = this.changed.event;

  /**
   * @param kind - The kind of file the servers serve.
   * @param storage - The extension's storage directory: each folder's server
   * keeps its backups and its rooms under it, not in the folder.
   */
  constructor(
    readonly kind: ServerKind,
    private readonly storage: string,
  ) {
    this.subscriptions.push(
      vscode.workspace.onDidChangeWorkspaceFolders((event) => {
        for (const folder of event.removed) {
          void this.stop(folder);
        }
      }),
    );
  }

  /** Stops every server, one still starting too: the extension is deactivated. */
  dispose(): void {
    for (const subscription of this.subscriptions) {
      subscription.dispose();
    }
    // Said before anything is waited for: a start still detecting or
    // looking for a port spawns nothing after this. Every process is
    // signalled before this returns; the wait is for their exits.
    this.disposed = true;
    void this.stop().finally(() => {
      this.channel?.dispose();
      this.channel = undefined;
      this.changed.dispose();
    });
  }

  /**
   * The environment of the kind's command on a folder: its state is kept
   * under the extension's storage.
   *
   * @param folder - The folder's path.
   *
   * @returns The environment the command is run with.
   */
  environmentOf(folder: string): Record<string, string> {
    return folderEnvironmentOf(this.kind, process.env, this.storage, folder);
  }

  /**
   * The servers running now.
   *
   * @returns One per folder started.
   */
  list(): ArtifactServer[] {
    return [...this.running.values()].map((entry) => entry.server);
  }

  /**
   * Finds the command and judges it: the configured path, `PATH`, uv tool's and pipx's bins.
   *
   * @returns The detection, with the refusal's sentence when it is refused.
   */
  async detect(): Promise<ServerDetection> {
    const candidates = this.kind.candidatePaths({
      platform: process.platform,
      home: os.homedir(),
      pathVariable: process.env.PATH,
      configured: getValidatedSettingsGroup(this.kind.key).path,
    });
    let found: string | null = null;
    for (const candidate of candidates) {
      if (await exists(candidate)) {
        found = candidate;
        break;
      }
    }
    if (!found) {
      return this.kind.detection(null);
    }
    const answer = await runServerCommand(
      this.kind,
      found,
      this.kind.versionArguments,
    );
    return this.kind.detection({
      path: found,
      versionOutput: answer.ok ? answer.output : null,
      failure: answer.ok ? undefined : answer.output,
    });
  }

  /**
   * The server of a folder, started when it is not running.
   *
   * @param folder - The workspace folder: its files are the agent's.
   *
   * @returns The folder's server, started when none ran.
   *
   * @throws ArtifactServerRefused when the command is absent, too old, unanswered, or the start fails.
   */
  async ensureRunning(folder: vscode.WorkspaceFolder): Promise<ArtifactServer> {
    const key = folder.uri.fsPath;
    const already = this.running.get(key);
    if (already) {
      return already.server;
    }
    const pending = this.starting.get(key);
    if (pending) {
      return pending;
    }
    this.cancelled.delete(key);
    const start = this.start(folder).finally(() => {
      this.starting.delete(key);
      this.cancelled.delete(key);
    });
    this.starting.set(key, start);
    return start;
  }

  /**
   * Stops a folder's server, or every server when no folder is named.
   *
   * @param folder - The workspace folder, or nothing for all.
   */
  async stop(folder?: vscode.WorkspaceFolder): Promise<void> {
    const keys = folder
      ? [folder.uri.fsPath]
      : [...new Set([...this.children.keys(), ...this.starting.keys()])];
    const stopping: Promise<void>[] = [];
    let listed = false;
    for (const key of keys) {
      const child = this.children.get(key);
      if (!child) {
        if (this.starting.has(key)) {
          // Not spawned yet (detecting, looking for a port): its start is
          // told to end before it spawns.
          this.cancelled.add(key);
        }
        continue;
      }
      this.children.delete(key);
      const name = this.running.get(key)?.server.folder.name ?? key;
      listed = this.running.delete(key) || listed;
      this.log(
        `Stopping the ${this.kind.key} server of ${name} (pid ${child.pid ?? "none"}).`,
      );
      // Signalled now, each of them, before any is waited for.
      stopping.push(
        terminate(child).then(() => this.log(this.kind.words.stopped(name))),
      );
    }
    await Promise.all(stopping);
    if (listed && !this.disposed) {
      this.changed.fire();
    }
  }

  /**
   * Starts the server for a folder on a free port and waits until it
   * answers. The folder is where the files of the kind are kept: the
   * server serves and writes the folder's own files.
   *
   * @param folder - The workspace folder it serves.
   *
   * @returns The running server.
   */
  private async start(folder: vscode.WorkspaceFolder): Promise<ArtifactServer> {
    const detection = await this.detect();
    if (!detection.ok) {
      throw new ArtifactServerRefused(detection.reason, detection.sentence);
    }
    const port = await freeLoopbackPort();
    const origin = decksOriginOf(port);
    const key = folder.uri.fsPath;
    const args = serverArgumentsOf(this.kind, port, key);
    this.log(this.kind.words.starting(folder.uri.fsPath));
    this.log(
      `\`${this.kind.command} ${args.join(" ")}\` (${detection.path}, ${this.kind.packageName} ${detection.version}).`,
    );
    if (this.disposed || this.cancelled.has(key)) {
      // Stopped while it was detected or its port found: nothing is spawned.
      throw new ArtifactServerRefused(
        "failed",
        this.kind.words.stopped(folder.name),
      );
    }
    const invocation = decksInvocation(process.platform, detection.path, args);
    const child = spawn(invocation.command, invocation.args, {
      cwd: key,
      env: this.environmentOf(key),
      stdio: ["ignore", "pipe", "pipe"],
      shell: invocation.shell,
      windowsHide: true,
    });
    // Tracked from its spawn: stopped with the folder or the window while it starts.
    this.children.set(key, child);
    const forget = (): void => {
      if (this.children.get(key) === child) {
        this.children.delete(key);
      }
    };
    child.once("exit", forget);
    child.once("error", forget);
    const lastLines: string[] = [];
    for (const stream of [child.stdout, child.stderr]) {
      if (stream) {
        readline.createInterface({ input: stream }).on("line", (line) => {
          this.log(`[${folder.name}] ${line}`);
          lastLines.push(line);
          if (lastLines.length > 5) {
            lastLines.shift();
          }
        });
      }
    }
    let config: ServerConfig;
    try {
      config = await this.awaitConfig(origin, child, folder, lastLines);
    } catch (error) {
      forget();
      // One that never spawned has no exit to wait for.
      if (child.pid !== undefined) {
        await terminate(child);
      }
      throw error;
    }
    if (this.children.get(key) !== child) {
      // Stopped as it answered: the folder closed, or the window.
      await terminate(child);
      throw new ArtifactServerRefused(
        "failed",
        this.kind.words.stopped(folder.name),
      );
    }
    const server: ArtifactServer = {
      folder,
      origin,
      port,
      pid: child.pid ?? 0,
      version: detection.version,
      config,
    };
    this.running.set(key, { server, child });
    child.on("exit", (code, signal) => {
      const entry = this.running.get(key);
      if (entry && entry.child === child) {
        this.running.delete(key);
        this.log(
          `The ${this.kind.key} server of ${folder.name} exited (${signal ?? code}).`,
        );
        this.changed.fire();
      }
    });
    this.log(this.kind.words.ready(folder.name, origin, config.mcpServer));
    this.changed.fire();
    return server;
  }

  /**
   * Waits until the server answers `/config` naming its MCP server, or refuses in a sentence.
   *
   * @param origin - Scheme, host and port the server answers on.
   * @param child - The process, watched for an early exit.
   * @param folder - The folder it serves, named in the refusal.
   * @param lastLines - Its last lines, said when it exits.
   *
   * @returns What `/config` says.
   */
  private async awaitConfig(
    origin: string,
    child: ChildProcess,
    folder: vscode.WorkspaceFolder,
    lastLines: string[],
  ): Promise<ServerConfig> {
    const until = Date.now() + this.kind.startTimeoutMs;
    let spawnError = "";
    child.once("error", (error) => {
      spawnError = error.message;
    });
    while (Date.now() < until) {
      if (spawnError) {
        throw new ArtifactServerRefused(
          "failed",
          `The ${this.kind.key} server of ${folder.name} could not start: ${spawnError}`,
        );
      }
      if (child.exitCode !== null || child.signalCode !== null) {
        throw new ArtifactServerRefused(
          "failed",
          this.kind.words.exited(
            folder.name,
            String(child.signalCode ?? child.exitCode),
            lastLines.join(" | "),
          ),
        );
      }
      let body: unknown;
      try {
        const response = await fetch(`${origin}/config`);
        body = response.ok ? await response.json() : undefined;
      } catch {
        // Not listening yet.
      }
      if (body !== undefined) {
        try {
          return this.kind.configOf(body);
        } catch (error) {
          throw new ArtifactServerRefused(
            "failed",
            error instanceof Error ? error.message : String(error),
          );
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new ArtifactServerRefused(
      "failed",
      this.kind.words.timedOut(folder.name),
    );
  }

  /**
   * Writes a line to the kind's channel, made on first use.
   *
   * @param line - What to write.
   */
  protected log(line: string): void {
    if (this.disposed) {
      return;
    }
    if (!this.channel) {
      this.channel = vscode.window.createOutputChannel(this.kind.channel);
    }
    this.channel.appendLine(line);
  }

  /** Shows the channel: where a refusal points. */
  showLog(): void {
    this.log("");
    this.channel?.show(true);
  }
}
