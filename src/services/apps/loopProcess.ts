/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Running `loop` as a child of the extension host: spawning
 * it with a line reader over its output, and picking a free loopback port.
 * Where `loop` is and whether it answers is `LocalRuntimeService.detect`'s
 *. No `vscode` import: the commands own the editor.
 *
 * @module services/apps/loopProcess
 */

import { type ChildProcess, spawn } from "child_process";
import { createServer } from "net";

/**
 * A free loopback port, picked by the OS.
 *
 * @returns The port number, free at the moment it was picked.
 */
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

/**
 * Characters `cmd.exe` acts on even inside double quotes: the quote that
 * would end the argument, the variable expansions, and the line breaks.
 */
const UNQUOTABLE_IN_CMD = /["%!\r\n]/;

/** How a program is spawned: the command, its arguments, through a shell or not. */
export interface Launch {
  /** The command: the program, quoted when it goes through the shell. */
  command: string;
  /** The arguments, each quoted when they go through the shell. */
  args: string[];
  /** Whether `spawn` runs it through the shell. */
  shell: boolean;
}

/**
 * How to spawn a program with its arguments on this platform. A `.cmd` or
 * `.bat` launcher on Windows runs through the shell (Node refuses to spawn
 * one without it, EINVAL); the shell joins the command and its arguments,
 * so each is put in double quotes, and a value `cmd.exe` would still read
 * inside them (`"`, `%`, `!`, a line break) is refused, never passed on.
 * Elsewhere the program is spawned as it is, its arguments untouched.
 *
 * @param program - The program's path.
 * @param args - Its arguments.
 * @param platform - The platform, `process.platform` unsaid.
 *
 * @returns The command, its arguments and whether the shell runs them.
 *
 * @throws Error naming the value when the shell could not be given it safely.
 */
export function launchOf(
  program: string,
  args: readonly string[],
  platform: NodeJS.Platform = process.platform,
): Launch {
  const viaShell = platform === "win32" && /\.(cmd|bat)$/i.test(program);
  if (!viaShell) {
    return { command: program, args: [...args], shell: false };
  }
  const quoted = (value: string): string => {
    if (UNQUOTABLE_IN_CMD.test(value)) {
      throw new Error(
        `${JSON.stringify(value)} cannot be passed to ${program} through the Windows shell: it holds ", %, ! or a line break.`,
      );
    }
    return `"${value}"`;
  };
  return { command: quoted(program), args: args.map(quoted), shell: true };
}

/** A running `loop` process, its lines read as they come. */
export interface LoopProcess {
  child: ChildProcess;
  /** Resolves with the exit code (null when killed) once the process ends. */
  exited: Promise<number | null>;
  /** Ends the process. */
  stop(): void;
}

/**
 * Spawns `loop` with its arguments, reading stdout and stderr line by line.
 *
 * @param loopPath - Where `loop` is.
 * @param args - Its arguments.
 * @param options - The working directory, the environment, the line reader.
 * @param options.cwd - The working directory.
 * @param options.env - The environment the process gets.
 * @param options.onLine - Told each line of stdout and stderr.
 *
 * @returns The process.
 *
 * @throws Error when an argument cannot pass through the Windows shell (`launchOf`).
 */
export function spawnLoop(
  loopPath: string,
  args: readonly string[],
  options: {
    cwd: string;
    env: Record<string, string>;
    onLine: (line: string, stream: "stdout" | "stderr") => void;
  },
): LoopProcess {
  const launch = launchOf(loopPath, args);
  const child = spawn(launch.command, launch.args, {
    cwd: options.cwd,
    env: options.env,
    windowsHide: true,
    shell: launch.shell,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const read = (
    stream: "stdout" | "stderr",
    chunkSource: NodeJS.ReadableStream | null,
  ) => {
    if (!chunkSource) {
      return;
    }
    let rest = "";
    chunkSource.setEncoding("utf8");
    chunkSource.on("data", (chunk: string) => {
      rest += chunk;
      const lines = rest.split(/\r?\n/);
      rest = lines.pop() ?? "";
      for (const line of lines) {
        options.onLine(line, stream);
      }
    });
    chunkSource.on("end", () => {
      if (rest) {
        options.onLine(rest, stream);
        rest = "";
      }
    });
  };
  read("stdout", child.stdout);
  read("stderr", child.stderr);
  const exited = new Promise<number | null>((resolve) => {
    child.on("exit", (code) => resolve(code));
    child.on("error", () => resolve(null));
  });
  return {
    child,
    exited,
    stop: () => {
      if (child.exitCode === null && !child.killed) {
        child.kill();
      }
    },
  };
}
