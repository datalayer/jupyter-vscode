/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * @module stores/lexicalStore
 * Centralized state management for lexical webview using Zustand.
 * Mirrors the pattern used by notebookStore for consistency.
 */

import type { InlineCompletionConfig } from "@datalayer/docs";
import type { StoreApi, UseBoundStore } from "zustand";
import { create } from "zustand";

/**
 * What the extension says about a document edited with others: which
 * room it is and who the person is in it. No address and no token: the
 * extension host holds the room's door and its websocket.
 */
export interface CollaborationConfig {
  /** Whether the document is edited in a room */
  enabled: boolean;
  /** The document's uid: the room's id */
  documentId?: string;
  /** Who the person is in the room */
  user?: { id: string; name: string; avatarUrl?: string };
  /**
   * Why a document of a space has no room (its person signed out): the
   * page is read only and says it. A file has none.
   */
  notice?: string;
}

/** What the page lets the person do with the document. */
export interface DocumentAccess {
  /** Whether the person may type in it. */
  editable: boolean;
  /** What the page says above the document, if anything. */
  notice?: string;
  /** Whether what is typed goes to the host to be saved: a file's edits. */
  sendsEdits: boolean;
}

/**
 * What the page lets the person do with the document. A document in its
 * room is saved by the room; a document of a space without its room is
 * read only and says why, its edits having nowhere to go; a file is saved
 * by the host.
 *
 * @param collaboration - What the host said of the document's room.
 * @param isEditable - Whether the host opened the document to be edited.
 *
 * @returns Whether the person may type, what the page says, and whether edits go to the host.
 */
export function documentAccessOf(
  collaboration: CollaborationConfig,
  isEditable: boolean,
): DocumentAccess {
  if (collaboration.notice !== undefined) {
    return {
      editable: false,
      notice: collaboration.notice,
      sendsEdits: false,
    };
  }
  return { editable: isEditable, sendsEdits: !collaboration.enabled };
}

/**
 * Lexical state interface
 *
 * Defines the complete state structure for the Lexical editor store,
 * including document properties, editor settings, collaboration state, and action methods.
 */
export interface LexicalState {
  // Document state
  /** Current content of the Lexical document */
  content: string;
  /** Whether the document is in edit mode (true) or read-only (false) */
  isEditable: boolean;
  /** Whether the Lexical editor has been initialized and is ready to render */
  isReady: boolean;
  /** Whether this is the first load of the document */
  isInitialLoad: boolean;
  /** Counts the times the host replaced the document with the file read again */
  contentRevision: number;
  /** Full URI of the document (used for outline and navigation context) */
  documentUri: string;
  /** ID of outline item to navigate to (null if no pending navigation) */
  navigationTarget: string | null;
  /** Lexical document ID for tool execution context and tracking */
  lexicalId: string | null;

  // Theme state
  /** Current editor theme: 'light' or 'dark' */
  theme: "light" | "dark";

  // Collaboration state
  /** Configuration for real-time collaboration features */
  collaborationConfig: CollaborationConfig;
  /** User information for comments (independent of collaboration sync) */
  userInfo: { username: string; userColor: string } | null;

  // Completion configuration
  /** Configuration for inline completions (code and prose) */
  completionConfig: InlineCompletionConfig | null;

  // Actions
  /**
   * Updates the document content
   * @param content - The new document content
   */
  setContent: (content: string) => void;
  /**
   * Updates the editable state of the document
   * @param editable - True for edit mode, false for read-only
   */
  setIsEditable: (editable: boolean) => void;
  /**
   * Updates the ready state of the editor
   * @param ready - True when editor has initialized and is ready to render
   */
  setIsReady: (ready: boolean) => void;
  /**
   * Updates the initial load flag
   * @param isInitial - True for the first load, false after initial rendering
   */
  setIsInitialLoad: (isInitial: boolean) => void;
  /** Replaces the document with what the host read again from the file */
  reloadContent: (content: string) => void;
  /**
   * Updates the document URI
   * @param uri - The new document URI
   */
  setDocumentUri: (uri: string) => void;
  /**
   * Updates the navigation target outline item
   * @param itemId - The ID of the outline item to navigate to, or null to clear
   */
  setNavigationTarget: (itemId: string | null) => void;
  /**
   * Updates the Lexical document ID
   * @param id - The new Lexical document ID
   */
  setLexicalId: (id: string) => void;
  /**
   * Updates the editor theme
   * @param theme - The new theme: 'light' or 'dark'
   */
  setTheme: (theme: "light" | "dark") => void;
  /**
   * Updates the collaboration configuration
   * @param config - The new collaboration configuration
   */
  setCollaborationConfig: (config: CollaborationConfig) => void;
  /**
   * Updates the user information for comments
   * @param info - User information (username and color) or null if not logged in
   */
  setUserInfo: (info: { username: string; userColor: string } | null) => void;
  /**
   * Updates the completion configuration
   * @param config - Completion configuration for inline completions
   */
  setCompletionConfig: (config: InlineCompletionConfig | null) => void;
  /**
   * Resets the entire store to initial state
   */
  reset: () => void;
}

/**
 * Initial state for the Lexical store
 *
 * Defines the default values for all state properties when creating a new store instance.
 * All documents start in edit mode with an empty theme, and no collaboration enabled.
 */
const initialState = {
  /** Default empty content */
  content: "",
  /** Default to editable mode */
  isEditable: true,
  /** Default to not ready until editor initializes */
  isReady: false,
  /** Default to initial load state */
  isInitialLoad: true,
  /** Nothing replaced yet */
  contentRevision: 0,
  /** Default to empty URI */
  documentUri: "",
  /** Default to no navigation target */
  navigationTarget: null as string | null,
  /** Default to no Lexical ID assigned */
  lexicalId: null as string | null,
  /** Default theme is dark */
  theme: "dark" as const,
  /** Default collaboration is disabled */
  collaborationConfig: {
    enabled: false,
  },
  /** Default to no user info (not logged in) */
  userInfo: null as { username: string; userColor: string } | null,
  /** Default to no completion config */
  completionConfig: null as InlineCompletionConfig | null,
};

/**
 * Creates a new isolated Lexical store instance; each webview should call this to prevent state sharing across editors.
 * @returns A new Zustand store instance for Lexical state management.
 */
export const createLexicalStore = (): UseBoundStore<StoreApi<LexicalState>> =>
  create<LexicalState>((set) => ({
    ...initialState,
    setContent: (content) => set({ content }),
    setTheme: (theme) => set({ theme }),
    setIsEditable: (editable) => set({ isEditable: editable }),
    setIsReady: (ready) => set({ isReady: ready }),
    setIsInitialLoad: (isInitial) => set({ isInitialLoad: isInitial }),
    reloadContent: (content) =>
      set((state) => ({
        content,
        isInitialLoad: true,
        contentRevision: state.contentRevision + 1,
      })),
    setDocumentUri: (uri) => set({ documentUri: uri }),
    setNavigationTarget: (itemId) => set({ navigationTarget: itemId }),
    setLexicalId: (lexicalId) => set({ lexicalId }),
    setCollaborationConfig: (config) => set({ collaborationConfig: config }),
    setUserInfo: (info) => set({ userInfo: info }),
    setCompletionConfig: (config) => set({ completionConfig: config }),
    reset: () => set(initialState),
  }));
