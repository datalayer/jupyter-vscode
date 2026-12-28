/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The rooms of the items of a space, as the extension host sets them up
 * for an editor's webview: which room an editor joins and who the person
 * is in it (`documentRoomRequestOf`), and the relay that asks the room's
 * door and holds its websocket (`createDocumentRoomRelay`).
 *
 * One construct for the documents, the decks, the spreadsheets and the
 * notebooks. Nothing is asked of the network here: the door is asked when
 * the webview joins the room.
 *
 * @module services/collaboration/documentRoomHost
 */

import { randomUUID } from "crypto";
import { WebSocket } from "ws";

import { getServiceContainer } from "../../extension";
import { getValidatedSettingsGroup } from "../config/settingsValidator";
import type {
  DocumentRoomHostMessage,
  DocumentRoomKind,
  DocumentRoomRequest,
} from "./documentRoomProtocol";
import { DocumentRoomRelay, type RelaySocket } from "./documentRoomRelay";

/** The signed-in person, as far as a room needs them. */
interface SignedInPerson {
  uid?: string;
  displayName?: string;
  handle?: string;
  email?: string;
  avatarUrl?: string;
}

/**
 * A person as a room knows them.
 *
 * @param id - Their uid.
 * @param person - What the account says of them.
 *
 * @returns Their uid, the name shown to the others and their picture.
 */
function roomUser(
  id: string,
  person: SignedInPerson,
): DocumentRoomRequest["user"] {
  return {
    id,
    name: person.displayName || person.handle || person.email || "Someone",
    ...(person.avatarUrl ? { avatarUrl: person.avatarUrl } : {}),
  };
}

/**
 * Who the signed-in person is in a room: their uid, so the same person in
 * another app is one collaborator, and their name.
 *
 * @param person - The signed-in person, or nobody.
 *
 * @returns The room's user, or undefined when nobody is signed in.
 */
export function documentRoomUserOf(
  person: object | null | undefined,
): DocumentRoomRequest["user"] | undefined {
  const { uid: id, ...rest } = (person ?? {}) as SignedInPerson;
  return id ? roomUser(id, rest) : undefined;
}

/**
 * Which room the editor of an item of a space joins, for the person signed
 * in now.
 *
 * @param kind - The kind of the item.
 * @param documentId - The item's uid.
 *
 * @returns What the webview is told, or undefined when nobody is signed in.
 */
export function documentRoomRequestOf(
  kind: DocumentRoomKind,
  documentId: string,
): DocumentRoomRequest | undefined {
  const auth = getServiceContainer().authProvider;
  if (!auth.getAuthState().isAuthenticated || !auth.getToken()) {
    return undefined;
  }
  const user = documentRoomUserOf(auth.getAuthState().user);
  return user ? { kind, documentId, user } : undefined;
}

/**
 * The relay of one editor's room: it asks the door with the person's token
 * and holds the room's websocket.
 *
 * @param kind - The kind of the item.
 * @param documentId - The item's uid: the only room the relay opens.
 * @param post - Tells the editor's webview.
 *
 * @returns The relay, to dispose with the editor.
 */
export function createDocumentRoomRelay(
  kind: DocumentRoomKind,
  documentId: string,
  post: (message: DocumentRoomHostMessage) => void,
): DocumentRoomRelay {
  return new DocumentRoomRelay({
    kind,
    documentId,
    spacerUrl: () => getValidatedSettingsGroup("services").spacerUrl,
    token: () => getServiceContainer().authProvider.getToken() || undefined,
    fetch: (input, init) => fetch(input, init),
    connect: (url) => new WebSocket(url) as unknown as RelaySocket,
    post,
    ticket: () => randomUUID(),
  });
}
