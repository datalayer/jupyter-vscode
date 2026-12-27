/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The room of a Datalayer document, as the extension host sets it up.
 *
 * A document of a space is edited with others in a `document` room of
 * `@datalayer/loro-sync`. The editor's webview is told which document it
 * is and who the person is; it holds the room. The extension host holds
 * the person's token, asks the room's door with it and holds the room's
 * websocket (`DocumentRoomRelay`): no token reaches the webview.
 *
 * @module services/lexicalCollaboration
 */

import { randomUUID } from "crypto";
import { WebSocket } from "ws";

import { getServiceContainer } from "../../extension";
import { LexicalDocument } from "../../models/lexicalDocument";
import { DocumentBridge } from "../bridges/documentBridge";
import { getValidatedSettingsGroup } from "../config/settingsValidator";
import type { DocumentRoomHostMessage } from "./documentRoomProtocol";
import { DocumentRoomRelay, type RelaySocket } from "./documentRoomRelay";

/**
 * What the webview is told about a document edited with others.
 */
export interface LexicalCollaborationConfig {
  /** Whether the document is edited in a room */
  enabled: boolean;
  /** The document's uid: the room's id */
  documentId: string;
  /**
   * Who the person is in the room: their uid, so the same person in
   * another app is one collaborator, and their name. The webview gives
   * them their colour.
   */
  user: { id: string; name: string; avatarUrl?: string };
}

/**
 * Singleton service for setting up lexical document collaboration.
 *
 */
export class LexicalCollaborationService {
  /** Singleton instance of the collaboration service */
  private static instance: LexicalCollaborationService;

  /**
   * Gets the singleton instance of the collaboration service.
   * Creates a new instance if one doesn't exist.
   *
   * @returns The singleton instance of LexicalCollaborationService.
   */
  static getInstance(): LexicalCollaborationService {
    if (!LexicalCollaborationService.instance) {
      LexicalCollaborationService.instance = new LexicalCollaborationService();
    }
    return LexicalCollaborationService.instance;
  }

  /**
   * Private constructor to enforce singleton pattern.
   * Use getInstance() to obtain an instance.
   */
  private constructor() {}

  /**
   * Says which room a Datalayer document is edited in and who the person
   * is in it. Asks nothing of the network: the door is asked when the
   * webview joins the room.
   *
   * @param document - Lexical document to enable collaboration for.
   *
   * @returns Collaboration configuration or undefined if setup fails.
   */
  async setupCollaboration(
    document: LexicalDocument,
  ): Promise<LexicalCollaborationConfig | undefined> {
    if (document.uri.scheme !== "datalayer") {
      return undefined;
    }

    try {
      const authService = getServiceContainer().authProvider;
      const authState = authService.getAuthState();
      const token = authService.getToken();

      if (!authState.isAuthenticated || !token) {
        return undefined;
      }

      // Extract document ID from URI query parameter (embedded by DocumentBridge)
      const queryParams = new URLSearchParams(document.uri.query);
      let documentId = queryParams.get("docId");

      if (!documentId) {
        // Try to extract from URI path: datalayer://Space/DOCUMENT_UID/Document.docs
        const pathParts = document.uri.path.split("/").filter((p) => p);
        if (pathParts.length >= 2) {
          // Second to last part is the document UID
          documentId = pathParts[pathParts.length - 2] ?? null;
        }

        // Fallback to metadata lookup as last resort
        if (!documentId) {
          try {
            const documentBridge = await DocumentBridge.getInstanceAsync();
            const metadata = documentBridge.getDocumentMetadata(document.uri);

            if (metadata?.document?.uid) {
              documentId = metadata.document.uid;
            }
          } catch (_error) {
            // DocumentBridge not ready or metadata not found
          }
        }
      }

      if (!documentId) {
        return undefined;
      }

      const user = authState.user as unknown as {
        uid?: string;
        id?: string;
        displayName?: string;
        handle?: string;
        email?: string;
        avatarUrl?: string;
      } | null;
      const userId = user?.uid || user?.id;
      if (!userId) {
        return undefined;
      }

      return {
        enabled: true,
        documentId,
        user: {
          id: userId,
          name: user?.displayName || user?.handle || user?.email || "Someone",
          ...(user?.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
        },
      };
    } catch (_error) {
      // Failed to setup collaboration - return undefined
      return undefined;
    }
  }

  /**
   * The relay of one editor's document room: it asks the door with the
   * person's token and holds the room's websocket.
   *
   * @param documentId - The document's uid: the only room the relay opens.
   * @param post - Tells the editor's webview.
   *
   * @returns The relay, to dispose with the editor.
   */
  createRoomRelay(
    documentId: string,
    post: (message: DocumentRoomHostMessage) => void,
  ): DocumentRoomRelay {
    return new DocumentRoomRelay({
      documentId,
      spacerUrl: () => getValidatedSettingsGroup("services").spacerUrl,
      token: () => getServiceContainer().authProvider.getToken() || undefined,
      fetch: (input, init) => fetch(input, init),
      connect: (url) => new WebSocket(url) as unknown as RelaySocket,
      post,
      ticket: () => randomUUID(),
    });
  }
}
