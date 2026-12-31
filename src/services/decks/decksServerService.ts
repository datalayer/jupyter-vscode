/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The decks server of a workspace folder: the server of the decks kind
 * (`artifactServers/artifactServerService`, which starts, lists and stops
 * it), and what the decks alone have: a deck created on it
 * (*Datalayer: New Deck on the Decks Server…*).
 *
 * @module services/decks/decksServerService
 */

import {
  deckIdOf,
  deckIdsOf,
  decksNewArguments,
  VSCODE_DECKS_HOST,
} from "@datalayer/agent-runtimes/lib/portable/decksServer";

import {
  type ArtifactServer,
  ArtifactServerRefused,
  ArtifactServerService,
  runServerCommand,
} from "../artifactServers/artifactServerService";
import {
  DECKS_SERVER,
  directoryOptionOf,
} from "../artifactServers/serverKinds";
import { firstLine } from "../localRuntime/localRuntimeService";

/** Starts, lists and stops the decks servers, and creates decks on them. */
export class DecksServerService extends ArtifactServerService {
  /**
   * @param storage - The extension's storage directory, where each folder's
   * server keeps its state.
   */
  constructor(storage: string) {
    super(DECKS_SERVER, storage);
  }

  /**
   * Creates the starter deck New deck creates in the interface, under an id
   * made from its title and free in the server's store: a `.deck` file of
   * the folder.
   *
   * @param server - The folder's running server.
   * @param title - What the person named the deck.
   *
   * @returns The new deck's id.
   *
   * @throws Error with the server's or the command's words when it is refused.
   */
  async createDeck(server: ArtifactServer, title: string): Promise<string> {
    const response = await fetch(`${server.origin}/decks`, {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error(
        `The decks server answered ${response.status} for /decks: its output is in ${VSCODE_DECKS_HOST.logPlace}.`,
      );
    }
    const id = deckIdOf(title, deckIdsOf(await response.json()));
    const detection = await this.detect();
    if (!detection.ok) {
      throw new ArtifactServerRefused(detection.reason, detection.sentence);
    }
    const answer = await runServerCommand(
      DECKS_SERVER,
      detection.path,
      [
        ...decksNewArguments(id, title),
        directoryOptionOf(DECKS_SERVER),
        server.folder.uri.fsPath,
      ],
      // Its state is where the folder's server keeps it.
      this.environmentOf(server.folder.uri.fsPath),
    );
    this.log(
      `[${server.folder.name}] decks new ${id}: ${firstLine(answer.output)}`,
    );
    if (!answer.ok) {
      throw new Error(
        `\`decks new ${id}\` refused: ${firstLine(answer.output)}`,
      );
    }
    return id;
  }
}
