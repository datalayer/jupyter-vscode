/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The servers a file is opened with its agent on, one per kind of file:
 * `decks server` for a `.deck`, `docs server` for a `.docs`, `cells server`
 * for a `.cells`, `boards server` for a `.board`. The four are the same
 * program in four packages: started in a folder on a loopback port, they
 * serve the folder's files of their kind at `/<route>/<id>`, each page with
 * its agent, and name the agent's MCP server (the file tools of the folder)
 * in `GET /config`.
 *
 * A kind says here everything the service that runs the servers
 * (`artifactServerService`) and the command that opens a file on one
 * (`commands/artifactAgents`) need: the command, its version floor, where
 * it is looked for, its sentences. The decks kind is agent-runtimes'
 * `portable/decksServer.ts`, shared with Datalayer Desktop; the three
 * others are made by `serverKindOf` from the same pieces.
 *
 * A server keeps things of its own beside the files (backups, the
 * rooms of open files). They go to a state directory under the extension's
 * storage (`stateDirectoryOf`), named to every command of the kind by a
 * variable (`stateVariableOf`), so the folder holds its files only.
 *
 * Pure: no `vscode`.
 *
 * @module services/artifactServers/serverKinds
 */

import {
  candidateDecksPaths,
  deckPageUrl,
  DECKS_COMMAND,
  DECKS_INSTALL_LINE,
  DECKS_START_TIMEOUT_MS,
  DECKS_VERSION_ARGUMENTS,
  DECKS_WORDS,
  type DecksConfig,
  decksConfigOf,
  type DecksDetection,
  decksDetection,
  decksEnvironment,
  type DecksMcpServer,
  type DecksRefusalReason,
  decksServerArguments,
  VSCODE_DECKS_HOST,
} from "@datalayer/agent-runtimes/lib/portable/decksServer";
import {
  type AgentFound,
  candidateCommandPaths,
  compareVersions,
  type DetectHost,
  TRIMMED_VARIABLES,
  versionOf,
} from "@datalayer/agent-runtimes/lib/portable/localRuntime";
import { createHash } from "crypto";
import * as path from "path";

import { DECKS_AGENT_COMMAND } from "../../commands/decksIds";
import {
  BOARD_FILE,
  CELLS_FILE,
  DECK_FILE,
  DOCS_FILE,
  type FileKindInfo,
} from "../../ui/files/fileKinds";

/** What a server says of itself in `/config`. */
export type ServerConfig = DecksConfig;

/** A server's command found and good, or the sentence that refuses it. */
export type ServerDetection = DecksDetection;

/** Why a server's command is not started. */
export type ServerRefusalReason = DecksRefusalReason;

/** The settings groups that say where a server's command is (`datalayer.<key>.path`). */
export type ServerKey = "decks" | "docs" | "cells" | "boards";

/** The sentences of a kind's server. */
export interface ServerWords {
  /** The server of a folder is being started. */
  starting(folder: string): string;
  /** It answers: where it is, and its agent's MCP server. */
  ready(folder: string, origin: string, mcp: DecksMcpServer): string;
  /** It exited before it answered `/config`, with its last lines. */
  exited(folder: string, why: string, last: string): string;
  /** It did not answer `/config` in time. */
  timedOut(folder: string): string;
  /** It stopped. */
  stopped(folder: string): string;
  /** The window reaches the server through an address that is not loopback. */
  forwarded(address: string): string;
  /** No file of the kind is the command's. */
  openFirst: string;
  /** The file is not one the folder's server serves. */
  notServed: string;
}

/** One kind of file and the server that opens it with its agent. */
export interface ServerKind {
  /** The settings group and the commands' namespace. */
  readonly key: ServerKey;
  /** The kind of file the server serves. */
  readonly file: FileKindInfo;
  /** The executable. */
  readonly command: string;
  /** The Python package that installs it. */
  readonly packageName: string;
  /** The one line that installs it. */
  readonly installLine: string;
  /** What prints its version. */
  readonly versionArguments: readonly string[];
  /** How long a server has to answer `/config`. */
  readonly startTimeoutMs: number;
  /** The output channel of its servers. */
  readonly channel: string;
  /** *Datalayer: Open the … with its Agent*. */
  readonly agentCommand: string;
  /** The type of the view its page is framed in. */
  readonly viewType: string;
  /** What the view is titled with, before the folder's name. */
  readonly viewTitle: string;
  readonly words: ServerWords;
  /** Where the command may be, in the order it is looked for. */
  candidatePaths(host: DetectHost): string[];
  /** Judges what was found: present, answering and at least the floor. */
  detection(found: AgentFound | null): ServerDetection;
  /** The environment a server is given: the trimmed shell and its own variables. */
  environment(host: Record<string, string | undefined>): Record<string, string>;
  /** Reads `/config`. */
  configOf(body: unknown): ServerConfig;
  /** The address of a file's page, or of the list when no id is given. */
  pageUrl(origin: string, id?: string): string;
}

/** A segment of an id, as the four servers' stores take it. */
const ID_SEGMENT = /^[a-z0-9][a-z0-9._-]{0,63}$/;

/**
 * The id a folder's server knows a file by: `slug` for `<folder>/slug.<ext>`,
 * `collection/slug` for `<folder>/collection/slug.<ext>`.
 *
 * @param folder - The workspace folder's path.
 * @param file - The file's path.
 * @param extension - The kind's extension, with its dot.
 *
 * @returns The id, or undefined when the server does not serve the file: it
 * is not of the kind, lies outside the folder or deeper than one
 * collection, or its name is not one the store takes.
 */
export function serverIdOfFile(
  folder: string,
  file: string,
  extension: string,
): string | undefined {
  const root = folder.replace(/\\/g, "/").replace(/\/+$/, "");
  const path = file.replace(/\\/g, "/");
  if (!path.startsWith(`${root}/`) || !path.toLowerCase().endsWith(extension)) {
    return undefined;
  }
  const parts = path
    .slice(root.length + 1, path.length - extension.length)
    .split("/");
  if (parts.length > 2 || !parts.every((part) => ID_SEGMENT.test(part))) {
    return undefined;
  }
  return parts.join("/");
}

/**
 * The option that says where a kind's files are kept.
 *
 * @param kind - The kind whose command takes the option.
 *
 * @returns `--decks-dir`, `--docs-dir`, `--cells-dir`, `--boards-dir`.
 */
export function directoryOptionOf(kind: Pick<ServerKind, "key">): string {
  return `--${kind.key}-dir`;
}

/**
 * The arguments of a kind's server for a folder: loopback only, a port the
 * extension picked, no browser opened, the folder as the place its files
 * are kept.
 *
 * @param kind - The kind whose server is started.
 * @param port - The free port.
 * @param folder - The folder's path.
 *
 * @returns `server --host 127.0.0.1 --port <port> --no-open --<kind>-dir <folder>`.
 */
export function serverArgumentsOf(
  kind: Pick<ServerKind, "key">,
  port: number,
  folder: string,
): string[] {
  return [...decksServerArguments(port), directoryOptionOf(kind), folder];
}

/**
 * The variable that tells a kind's command where its state is kept: the
 * backups and the rooms, which are otherwise written in the folder.
 *
 * @param kind - The kind whose command reads the variable.
 *
 * @returns The variable's name: `DATALAYER_DECKS_STATE_DIR` for the decks.
 */
export function stateVariableOf(kind: Pick<ServerKind, "key">): string {
  return `DATALAYER_${kind.key.toUpperCase()}_STATE_DIR`;
}

/**
 * Where a kind's server keeps its state for a folder: a directory of the
 * extension's storage, one per kind and folder, never in the folder.
 *
 * @param storage - The extension's storage directory.
 * @param kind - The kind of server.
 * @param folder - The folder's path.
 *
 * @returns `<storage>/servers/<kind>/<a name made from the folder's path>`.
 */
export function stateDirectoryOf(
  storage: string,
  kind: Pick<ServerKind, "key">,
  folder: string,
): string {
  const name = createHash("sha256").update(folder).digest("hex").slice(0, 16);
  return path.join(storage, "servers", kind.key, name);
}

/**
 * The environment of a kind's command on a folder: the kind's own, and
 * where its state is kept. Every command on a folder is given it (the
 * server, and one that creates a file): a file it replaces is backed up there.
 *
 * @param kind - The kind whose command is run.
 * @param host - The extension host's environment.
 * @param storage - The extension's storage directory.
 * @param folder - The folder's path.
 *
 * @returns The environment the command is run with.
 */
export function folderEnvironmentOf(
  kind: Pick<ServerKind, "key" | "environment">,
  host: Record<string, string | undefined>,
  storage: string,
  folder: string,
): Record<string, string> {
  return {
    ...kind.environment(host),
    [stateVariableOf(kind)]: stateDirectoryOf(storage, kind, folder),
  };
}

/** The first versions that keep their state where the variable says. */
export const STATE_DIRECTORY_FLOORS: Record<ServerKey, string> = {
  decks: "1.0.53",
  docs: "1.0.20",
  cells: "1.0.22",
  boards: "1.0.6",
};

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

/** What sets one of the three other kinds apart. */
export interface ServerKindFacts {
  key: Exclude<ServerKey, "decks">;
  file: FileKindInfo;
  /** `datalayer_docs`. */
  packageName: string;
  /** The first version whose server keeps its state out of the folder. */
  minVersion: string;
  /** The page's path before the id: `documents` in `/documents/<id>`. */
  route: string;
  /** The variable that says where the files are kept. */
  directoryVariable: string;
  /** *Document*: the noun of the command's title. */
  title: string;
}

/**
 * A kind made from its facts: the sentences and the rules are the decks
 * server's, said of this one.
 *
 * @param facts - What sets the kind apart.
 *
 * @returns The kind, with its sentences and its rules.
 */
export function serverKindOf(facts: ServerKindFacts): ServerKind {
  const { key, file, packageName, minVersion, route } = facts;
  const command = key;
  const { noun } = file;
  const installLine = `uv tool install ${packageName}`;
  const channel = `Datalayer: ${facts.title}s`;
  const logPlace = `the ${channel} channel`;
  const variables = [facts.directoryVariable, "DATALAYER_AI_INFERENCE_URL"];
  return {
    key,
    file,
    command,
    packageName,
    installLine,
    versionArguments: DECKS_VERSION_ARGUMENTS,
    startTimeoutMs: DECKS_START_TIMEOUT_MS,
    channel,
    agentCommand: `datalayer.${key}.openWithAgent`,
    viewType: `datalayer.${key}`,
    viewTitle: `${facts.title}s`,
    words: {
      starting: (folder) =>
        `Starting the ${key} server in ${folder} (its agent's Jupyter first)…`,
      ready: (folder, origin, mcp) =>
        `The ${key} server of ${folder} is at ${origin}; its agent's MCP server at ${origin}${mcp.url} (tools: ${mcp.tools.join(", ") || "none"}).`,
      exited: (folder, why, last) =>
        `The ${key} server of ${folder} exited (${why}) before it answered /config: ${last || "nothing was written"}.`,
      timedOut: (folder) =>
        `The ${key} server of ${folder} did not answer /config within ${DECKS_START_TIMEOUT_MS / 1000} s: its output is in ${logPlace}.`,
      stopped: (folder) => `The ${key} server of ${folder} stopped.`,
      forwarded: (address) =>
        `This window reaches the ${key} server through ${address}, not this machine's own address: the ${noun} opens and is edited, but its agent's MCP server (the file tools of the folder) answers a page of its own loopback address only and refuses this one. Open the folder in a local window to use the file tools.`,
      openFirst: `Open a ${file.extension} file first: its agent works on the ${noun} of the active editor.`,
      notServed: `The ${key} server serves the ${file.extension} files of an open folder, at its root or one folder down, named in lower-case letters, digits, '.', '_' or '-': save the ${noun} there to open it with its agent.`,
    },
    candidatePaths: (host) =>
      candidateCommandPaths(host, command, [
        packageName.replace(/_/g, "-"),
        packageName,
      ]),
    detection: (found) => {
      if (!found) {
        return {
          ok: false,
          reason: "absent",
          sentence:
            `\`${command}\` was not found on this machine (not on PATH, nor under uv tool's or pipx's bins): ` +
            `install it with \`${installLine}\`, or set datalayer.${key}.path to where it is.`,
        };
      }
      const version = found.versionOutput
        ? versionOf(found.versionOutput)
        : null;
      if (!version) {
        const why = (found.failure ?? found.versionOutput ?? "")
          .split("\n")
          .map((line) => line.trim())
          .find((line) => line.length > 0);
        return {
          ok: false,
          reason: "unanswered",
          sentence:
            `\`${command}\` at ${found.path} did not answer \`${command} about\`` +
            (why ? ` (${why})` : "") +
            `: reinstall it with \`${installLine}\`.`,
        };
      }
      if (compareVersions(version, minVersion) < 0) {
        return {
          ok: false,
          reason: "too-old",
          sentence:
            `\`${command}\` at ${found.path} is ${packageName} ${version}, and this extension needs ${minVersion} or later ` +
            `(the first whose server keeps its own files out of your folder): update it with \`${installLine} --upgrade\`.`,
        };
      }
      return { ok: true, path: found.path, version };
    },
    environment: (host) => {
      const environment: Record<string, string> = {};
      for (const name of [...TRIMMED_VARIABLES, ...variables]) {
        const value = host[name];
        if (value !== undefined && value !== "") {
          environment[name] = value;
        }
      }
      environment.PYTHONUNBUFFERED = "1";
      environment.NO_COLOR = "1";
      return environment;
    },
    configOf: (body) => {
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new Error(`The ${key} server answered /config with no object.`);
      }
      const raw = body as Record<string, unknown>;
      const mcp = raw.mcp_server;
      if (!mcp || typeof mcp !== "object") {
        throw new Error(
          `The ${key} server names no MCP server in /config: it is older than ${minVersion}, ` +
            `or it was not started by \`${command} server\` in a folder — update it with \`${installLine} --upgrade\`.`,
        );
      }
      const server = mcp as Record<string, unknown>;
      const url = typeof server.url === "string" ? server.url : "";
      if (!url.startsWith("/")) {
        throw new Error(
          `The ${key} server's MCP server is at ${JSON.stringify(url)}: a path of its own origin was expected (/mcp).`,
        );
      }
      return {
        mcpServer: {
          url,
          name: typeof server.name === "string" ? server.name : "",
          tools: strings(server.tools),
          toolsets: strings(server.toolsets),
        },
        sandbox: Boolean(raw.sandbox),
        aiInferenceUrl:
          typeof raw.ai_inference_url === "string" && raw.ai_inference_url
            ? raw.ai_inference_url
            : null,
      };
    },
    pageUrl: (origin, id) => {
      const root = origin.replace(/\/+$/, "");
      if (!id) {
        return `${root}/`;
      }
      const parts = id.split("/");
      if (parts.length > 2 || !parts.every((part) => ID_SEGMENT.test(part))) {
        throw new Error(
          `${JSON.stringify(id)} is not a ${noun}'s id: \`slug\` or \`collection/slug\`, each up to 64 lower-case letters, digits, '.', '_' or '-'.`,
        );
      }
      return `${root}/${route}/${parts.map(encodeURIComponent).join("/")}`;
    },
  };
}

/** The decks server: agent-runtimes' own, with this extension's words. */
export const DECKS_SERVER: ServerKind = {
  key: "decks",
  file: DECK_FILE,
  command: DECKS_COMMAND,
  packageName: "datalayer_decks",
  installLine: DECKS_INSTALL_LINE,
  versionArguments: DECKS_VERSION_ARGUMENTS,
  startTimeoutMs: DECKS_START_TIMEOUT_MS,
  channel: "Datalayer: Decks",
  agentCommand: DECKS_AGENT_COMMAND,
  viewType: "datalayer.decks",
  viewTitle: "Decks",
  words: {
    starting: DECKS_WORDS.starting,
    ready: DECKS_WORDS.ready,
    exited: DECKS_WORDS.exited,
    timedOut: (folder) => DECKS_WORDS.timedOut(folder, VSCODE_DECKS_HOST),
    stopped: DECKS_WORDS.stopped,
    forwarded: DECKS_WORDS.forwarded,
    openFirst:
      "Open a .deck file first: its agent works on the deck of the active editor.",
    notServed:
      "The decks server serves the .deck files of an open folder, at its root or one folder down, named in lower-case letters, digits, '.', '_' or '-': save the deck there to open it with its agent.",
  },
  candidatePaths: candidateDecksPaths,
  detection: (found) =>
    decksDetection(found, VSCODE_DECKS_HOST, STATE_DIRECTORY_FLOORS.decks),
  environment: decksEnvironment,
  configOf: decksConfigOf,
  pageUrl: deckPageUrl,
};

/** The documents server (`docs server`). */
export const DOCS_SERVER: ServerKind = serverKindOf({
  key: "docs",
  file: DOCS_FILE,
  packageName: "datalayer_docs",
  minVersion: STATE_DIRECTORY_FLOORS.docs,
  route: "documents",
  directoryVariable: "DATALAYER_DOCS_DIR",
  title: "Document",
});

/** The spreadsheets server (`cells server`). */
export const CELLS_SERVER: ServerKind = serverKindOf({
  key: "cells",
  file: CELLS_FILE,
  packageName: "datalayer_cells",
  minVersion: STATE_DIRECTORY_FLOORS.cells,
  route: "cells",
  directoryVariable: "DATALAYER_CELLS_DIR",
  title: "Spreadsheet",
});

/** The boards server (`boards server`). */
export const BOARDS_SERVER: ServerKind = serverKindOf({
  key: "boards",
  file: BOARD_FILE,
  packageName: "datalayer_boards",
  minVersion: STATE_DIRECTORY_FLOORS.boards,
  route: "boards",
  directoryVariable: "DATALAYER_BOARDS_DIR",
  title: "Board",
});

/** Every kind of file opened with its agent on a server of its folder. */
export const SERVER_KINDS: readonly ServerKind[] = [
  DECKS_SERVER,
  DOCS_SERVER,
  CELLS_SERVER,
  BOARDS_SERVER,
];

/** *Datalayer: Open the Notebook with its Agent*: a notebook's agent is the Datalayer Chat. */
export const NOTEBOOK_AGENT_COMMAND = "datalayer.notebook.openWithAgent";

/** The notebook editor's view type (`contributes.customEditors`). */
export const NOTEBOOK_VIEW_TYPE = "datalayer.jupyter-notebook";

/** The one icon of *Open … with its Agent*, whatever the kind. */
export const AGENT_ACTION_ICON = "$(robot)";

/**
 * The custom editors and the command that opens each one's file with its
 * agent: every editor of the extension has one.
 */
export const AGENT_ACTIONS: readonly { viewType: string; command: string }[] = [
  { viewType: NOTEBOOK_VIEW_TYPE, command: NOTEBOOK_AGENT_COMMAND },
  ...SERVER_KINDS.map((kind) => ({
    viewType: kind.file.viewType,
    command: kind.agentCommand,
  })),
];
