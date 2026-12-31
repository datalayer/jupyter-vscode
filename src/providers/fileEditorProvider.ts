/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The custom editors of a deck (`.deck`), of a spreadsheet (`.cells`) and
 * of a board (`.board`).
 *
 * Both files are text (a deck's YAML, a workbook's JSON), so each editor is
 * a custom *text* editor: VS Code holds the file as a text document, and
 * the dirty mark, save, save as, revert, hot exit, undo and redo are the
 * text document's own. The page (`webview/deck`, `webview/cells`) is sent
 * the text whenever it changes under it — an undo, a revert, the file
 * rewritten on disk by an agent or by `git` — and sends the whole text back
 * at each edit (`ui/files/fileEditorProtocol`).
 *
 * A deck or a spreadsheet of a Datalayer space (a `datalayer:` address) is
 * edited with whoever else has it open: the page is told which room
 * (`load.room`), and this side asks the room's door and holds its
 * websocket (`services/collaboration/documentRoomRelay`), one per editor.
 * The text document then follows the room: it takes the deck or the
 * workbook as text at each change the person makes, and saving it writes
 * the copy the space keeps for its readers.
 *
 * A file opened empty (a new, untitled one) is given the kind's starter
 * content, as an edit: the new file is marked unsaved, and saving it asks
 * where.
 *
 * @module providers/fileEditorProvider
 */

import * as vscode from "vscode";

import {
  createDocumentRoomRelay,
  documentRoomRequestOf,
  onDocumentRoomPersonChanged,
} from "../services/collaboration/documentRoomHost";
import {
  type DocumentRoomRequest,
  isDocumentRoomMessage,
} from "../services/collaboration/documentRoomProtocol";
import type { DocumentRoomRelay } from "../services/collaboration/documentRoomRelay";
import { spaceFileRoomOf } from "../services/documents/spaceFiles";
import { fileEditorHtml } from "../ui/files/fileEditorHtml";
import {
  BOARD_EDITOR_PAGE,
  CELLS_EDITOR_PAGE,
  DECK_EDITOR_PAGE,
  type FileEditorHostMessage,
  type FileEditorPage,
  fileEditorPageMessageOf,
  TextFileSync,
} from "../ui/files/fileEditorProtocol";
import {
  BOARD_FILE,
  CELLS_FILE,
  DECK_FILE,
  type FileKindInfo,
} from "../ui/files/fileKinds";
import { starterTextOf } from "../ui/files/fileStarters";

/**
 * A text document's name, with its extension.
 *
 * @param document - The file open in the editor, whose path ends with the name.
 *
 * @returns The last segment of its path.
 */
function fileNameOf(document: vscode.TextDocument): string {
  return document.uri.path.split("/").pop() ?? document.uri.path;
}

/**
 * VS Code's color mode, as the pages take it.
 *
 * @returns `dark` for a dark or a high-contrast dark theme.
 */
function colorModeOf(): "light" | "dark" {
  const kind = vscode.window.activeColorTheme.kind;
  return kind === vscode.ColorThemeKind.Dark ||
    kind === vscode.ColorThemeKind.HighContrast
    ? "dark"
    : "light";
}

/**
 * The room a file is edited in: the one of the deck or the spreadsheet of
 * a space its address names, for the person signed in now.
 *
 * @param uri - The file's address.
 *
 * @returns The room, or undefined for a file of the workspace or with nobody signed in.
 */
export function roomOfFile(uri: vscode.Uri): DocumentRoomRequest | undefined {
  const room = spaceFileRoomOf(uri.scheme, uri.path);
  return room ? documentRoomRequestOf(room.kind, room.uid) : undefined;
}

/** The custom text editor of one kind of file. */
export class FileEditorProvider implements vscode.CustomTextEditorProvider {
  /**
   * Registers the deck's, the spreadsheet's and the board's editors.
   *
   * @param context - The extension context.
   *
   * @returns What unregisters them.
   */
  public static register(context: vscode.ExtensionContext): vscode.Disposable {
    const options = {
      webviewOptions: { retainContextWhenHidden: true },
      supportsMultipleEditorsPerDocument: true,
    };
    return vscode.Disposable.from(
      vscode.window.registerCustomEditorProvider(
        DECK_FILE.viewType,
        new FileEditorProvider(context, DECK_FILE, DECK_EDITOR_PAGE),
        options,
      ),
      vscode.window.registerCustomEditorProvider(
        CELLS_FILE.viewType,
        new FileEditorProvider(context, CELLS_FILE, CELLS_EDITOR_PAGE),
        options,
      ),
      vscode.window.registerCustomEditorProvider(
        BOARD_FILE.viewType,
        new FileEditorProvider(context, BOARD_FILE, BOARD_EDITOR_PAGE),
        options,
      ),
    );
  }

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly info: FileKindInfo,
    private readonly page: FileEditorPage,
  ) {}

  /**
   * Shows a file in its editor and keeps the two in step.
   *
   * @param document - The text document VS Code holds for the file: its text is the deck's YAML or the workbook's JSON.
   * @param webviewPanel - Where VS Code shows the editor: its webview is given the kind's page.
   */
  async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
  ): Promise<void> {
    const dist = vscode.Uri.joinPath(this.context.extensionUri, "dist");
    const { webview } = webviewPanel;
    webview.options = { enableScripts: true, localResourceRoots: [dist] };
    webview.html = fileEditorHtml({
      page: this.page,
      scriptUri: webview
        .asWebviewUri(vscode.Uri.joinPath(dist, this.page.script))
        .toString(),
      cspSource: webview.cspSource,
    });

    const sync = new TextFileSync();
    const post = (message: FileEditorHostMessage): void => {
      void webview.postMessage(message);
    };
    // The room of a space's item: said with each load, its relay made once
    // (a page that says it is ready again finds the same one), and made
    // again for another person.
    let relay: { key: string; relay: DocumentRoomRelay } | undefined;
    const roomNow = (): DocumentRoomRequest | undefined => {
      const room = roomOfFile(document.uri);
      const key = room
        ? `${room.kind}\n${room.documentId}\n${room.user.id}`
        : "";
      if (relay && relay.key !== key) {
        relay.relay.dispose();
        relay = undefined;
      }
      if (room && !relay) {
        relay = {
          key,
          relay: createDocumentRoomRelay(
            room.kind,
            room.documentId,
            (message) => {
              void webview.postMessage(message);
            },
          ),
        };
      }
      return room;
    };
    const loaded = (
      load: Extract<FileEditorHostMessage, { type: "load" }>,
    ): FileEditorHostMessage => {
      const room = roomNow();
      return room ? { ...load, room } : load;
    };

    // Whether the page listens: it is sent nothing before it said so.
    let listening = false;

    // The page's edits enter the document one at a time, in the order made.
    let applying: Promise<void> = Promise.resolve();
    const apply = (text: string): void => {
      applying = applying.then(async () => {
        if (document.getText() === text) {
          sync.editDropped(text);
          return;
        }
        const edit = new vscode.WorkspaceEdit();
        edit.replace(
          document.uri,
          new vscode.Range(0, 0, document.lineCount, 0),
          text,
        );
        if (!(await vscode.workspace.applyEdit(edit))) {
          sync.editDropped(text);
          void vscode.window.showErrorMessage(
            `The ${this.info.noun} was not changed: ${fileNameOf(document)} refused the edit.`,
          );
        }
      });
    };

    const subscriptions: vscode.Disposable[] = [
      vscode.workspace.onDidChangeTextDocument((event) => {
        if (
          event.document.uri.toString() !== document.uri.toString() ||
          event.contentChanges.length === 0
        ) {
          return;
        }
        const load = sync.documentChanged(
          document.getText(),
          fileNameOf(document),
        );
        if (load) {
          post(loaded(load));
        }
      }),
      vscode.window.onDidChangeActiveColorTheme(() => {
        post({ type: "theme-changed", theme: colorModeOf() });
      }),
      webview.onDidReceiveMessage(async (raw: unknown) => {
        if (isDocumentRoomMessage(raw)) {
          relay?.relay.handle(raw);
          return;
        }
        const message = fileEditorPageMessageOf(raw);
        switch (message?.type) {
          case "ready":
            listening = true;
            post({ type: "theme-changed", theme: colorModeOf() });
            if (document.getText() === "") {
              // A new file: the starter, as an edit the person may undo or
              // save. The document's change sends it to the page.
              apply(starterTextOf(this.info, fileNameOf(document)));
              await applying;
              if (document.getText() !== "") {
                break;
              }
            }
            post(loaded(sync.load(document.getText(), fileNameOf(document))));
            break;
          case "edit": {
            const decision = sync.pageEdited(message.text, document.getText());
            if (decision.apply) {
              apply(decision.text);
            }
            break;
          }
          case "save":
            await applying;
            await document.save();
            break;
          case "share":
            await vscode.commands.executeCommand(
              "datalayer.shareItem",
              document.uri,
            );
            break;
          case "open-as-text":
            await vscode.commands.executeCommand(
              "vscode.openWith",
              document.uri,
              "default",
            );
            break;
          case "notice":
            if (message.variant === "error") {
              void vscode.window.showErrorMessage(message.message);
            } else {
              void vscode.window.showInformationMessage(message.message);
            }
            break;
          default:
            break;
        }
      }),
    ];
    if (spaceFileRoomOf(document.uri.scheme, document.uri.path)) {
      // An item of a space: when the signed-in person is another one, or
      // nobody, the room is left and the page is sent the file with the
      // room of the person signed in now, or with none.
      subscriptions.push(
        onDocumentRoomPersonChanged(() => {
          relay?.relay.leave();
          if (listening) {
            post(loaded(sync.load(document.getText(), fileNameOf(document))));
          } else {
            roomNow();
          }
        }),
      );
    }
    webviewPanel.onDidDispose(() => {
      relay?.relay.dispose();
      relay = undefined;
      for (const subscription of subscriptions) {
        subscription.dispose();
      }
    });
  }
}
