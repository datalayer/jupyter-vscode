/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * How `agent` and `loop` are spawned: as they are, except a `.cmd` or
 * `.bat` launcher on Windows, which goes through the shell with each value
 * quoted, and a value the shell would still read refused.
 */

import { describe, expect, it } from "vitest";

import { launchOf } from "../../services/apps/loopProcess";

describe("launchOf", () => {
  it("spawns a program as it is, its arguments untouched", () => {
    expect(launchOf("/usr/bin/agent", ["sessions", "a b"], "linux")).toEqual({
      command: "/usr/bin/agent",
      args: ["sessions", "a b"],
      shell: false,
    });
    expect(launchOf("C:\\bin\\agent.exe", ['x"y'], "win32")).toEqual({
      command: "C:\\bin\\agent.exe",
      args: ['x"y'],
      shell: false,
    });
  });

  it("quotes a Windows launcher and each argument for the shell", () => {
    expect(
      launchOf(
        "C:\\Program Files\\agent\\agent.CMD",
        [
          "sessions",
          "attach",
          "01HZY7N3Q2K8R5T6V9W0X1A2B3:01HZY7P4R6S8T0V2W4X6Y8Z0A2",
          "--client",
          "copilot",
        ],
        "win32",
      ),
    ).toEqual({
      command: '"C:\\Program Files\\agent\\agent.CMD"',
      args: [
        '"sessions"',
        '"attach"',
        '"01HZY7N3Q2K8R5T6V9W0X1A2B3:01HZY7P4R6S8T0V2W4X6Y8Z0A2"',
        '"--client"',
        '"copilot"',
      ],
      shell: true,
    });
    expect(launchOf("C:\\bin\\agent.bat", ["a & b"], "win32").args).toEqual([
      '"a & b"',
    ]);
  });

  it("refuses a value the shell would read inside quotes", () => {
    for (const value of ['x" & calc', "%PATH%", "x!y", "x\ny", "x\ry"]) {
      expect(() => launchOf("C:\\bin\\agent.cmd", [value], "win32")).toThrow(
        /through the Windows shell/,
      );
    }
    expect(() => launchOf("C:\\100%\\agent.cmd", [], "win32")).toThrow(
      /through the Windows shell/,
    );
  });
});
