/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Share (`datalayer.shareItem`): who a notebook, a document, a deck, a
 * spreadsheet or a space is shared with, in a panel drawn by core's
 * `ShareAccessComponent`, the one of the web application: the people, the
 * teams and the organizations it is shared with and their level, an
 * invitation by email for somebody without an account, and view-only
 * links.
 *
 * The command runs on a row of the Spaces view, on the editor in front
 * (the title bar's button, the Share button of a deck's or a
 * spreadsheet's bar) or on an address it is given.
 *
 * One panel, shown again on what is shared next. Nothing is asked before
 * the panel is opened: the page then reads the sharing once. Its requests
 * go through the extension, which signs the ones to Spacer and to IAM
 * with the person's token (`ui/share/shareTarget`): the page holds none.
 *
 * @module commands/share
 */

import * as vscode from "vscode";

import { AgentChatNetworkBridge } from "../bridges/agentChatNetworkBridge";
import { getValidatedSettingsGroup } from "../services/config/settingsValidator";
import type { DatalayerAuthProvider } from "../services/core/authProvider";
import {
  hostSigns,
  SHARE_WORDS,
  type ShareHostMessage,
  sharePageMessageOf,
  type SharePerson,
  shareRequestUrl,
  type ShareTarget,
  shareTargetOfPath,
  shareTargetOfRow,
} from "../ui/share/shareTarget";
import { getShareHtml } from "../ui/templates/shareTemplate";

/** The command's id. */
export const SHARE_COMMAND = "datalayer.shareItem";

/** The panel's view type. */
export const SHARE_VIEW_TYPE = "datalayer.share";

/**
 * The address of the editor in front, when it is a custom or a text
 * editor.
 *
 * @returns The address, or undefined.
 */
function activeUri(): vscode.Uri | undefined {
  const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  if (
    input instanceof vscode.TabInputCustom ||
    input instanceof vscode.TabInputText
  ) {
    return input.uri;
  }
  return undefined;
}

/**
 * What the command was run on.
 *
 * @param given - A row of the Spaces view, an address, or nothing for the editor in front.
 *
 * @returns What to share, or undefined.
 */
function targetOf(given: unknown): ShareTarget | undefined {
  if (given instanceof vscode.Uri) {
    return shareTargetOfPath(given.scheme, given.path);
  }
  const row = shareTargetOfRow(given);
  if (row) {
    return row;
  }
  const uri = activeUri();
  return uri ? shareTargetOfPath(uri.scheme, uri.path) : undefined;
}

/**
 * Registers `datalayer.shareItem`.
 *
 * @param context - Extension context for subscriptions.
 * @param authProvider - The sign-in, whose token signs the panel's requests.
 */
export function registerShareCommands(
  context: vscode.ExtensionContext,
  authProvider: DatalayerAuthProvider,
): void {
  const share = new SharePanel(context, authProvider);
  context.subscriptions.push(
    vscode.commands.registerCommand(SHARE_COMMAND, async (given: unknown) => {
      if (!authProvider.isAuthenticated()) {
        const login = "Login";
        const choice = await vscode.window.showInformationMessage(
          SHARE_WORDS.signedOut,
          login,
        );
        if (choice === login) {
          await vscode.commands.executeCommand("datalayer.login");
        }
        return;
      }
      const target = targetOf(given);
      if (!target) {
        void vscode.window.showInformationMessage(SHARE_WORDS.nothing);
        return;
      }
      share.show(target);
    }),
    share,
  );
}

/** The one Share panel: opened, or shown again on what is shared next. */
class SharePanel implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private disposables: vscode.Disposable[] = [];
  private target: ShareTarget | undefined;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly authProvider: DatalayerAuthProvider,
  ) {}

  /**
   * Opens the panel on something, or shows it again on it when open.
   *
   * @param target - What to show the sharing of.
   */
  show(target: ShareTarget): void {
    this.target = target;
    if (this.panel) {
      this.panel.title = SHARE_WORDS.title(target.name);
      this.panel.reveal();
      this.postTarget();
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      SHARE_VIEW_TYPE,
      SHARE_WORDS.title(target.name),
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.joinPath(this.context.extensionUri, "dist"),
        ],
      },
    );
    this.panel = panel;
    panel.iconPath = new vscode.ThemeIcon("share");
    // The page's requests, signed here for Spacer and IAM and for nothing else.
    // The item shown now: a request for another item's sharing is not signed.
    const network = new AgentChatNetworkBridge((url, method) =>
      this.authProvider.isAuthenticated() &&
      hostSigns(
        { url, method },
        getValidatedSettingsGroup("services"),
        this.target,
      )
        ? this.authProvider.getToken() || undefined
        : undefined,
    );
    this.disposables.push(
      network.attach(panel.webview),
      vscode.window.onDidChangeActiveColorTheme(() => this.postTheme()),
      // Signed out: nothing is left to show. Another person: read again.
      this.authProvider.onAuthStateChanged((state) => {
        if (!state.isAuthenticated || !state.user) {
          this.dispose();
        } else {
          this.postTarget();
        }
      }),
      panel.webview.onDidReceiveMessage((raw) => this.onMessage(raw)),
      panel.onDidDispose(() => this.closed()),
    );
    panel.webview.html = getShareHtml(panel.webview, this.context.extensionUri);
  }

  /** Closes the panel, when it is open. */
  dispose(): void {
    this.panel?.dispose();
  }

  /** The panel closed: its listeners and its requests let go. */
  private closed(): void {
    for (const disposable of this.disposables) {
      disposable.dispose();
    }
    this.disposables = [];
    this.panel = undefined;
    this.target = undefined;
  }

  /**
   * Posts a message to the page, when the panel is open.
   *
   * @param message - What the page is told.
   */
  private post(message: ShareHostMessage): void {
    void this.panel?.webview.postMessage(message);
  }

  /** Tells the page what to show the sharing of, and who the person is. */
  private postTarget(): void {
    const user = this.authProvider.getAuthState().user as unknown as
      (Partial<SharePerson> & { email?: string }) | null;
    if (!this.target || !user?.uid) {
      return;
    }
    const { spacerUrl, iamUrl } = getValidatedSettingsGroup("services");
    this.post({
      type: "share",
      target: this.target,
      requestUrl: shareRequestUrl(spacerUrl, this.target),
      iamUrl,
      person: {
        uid: user.uid,
        handle: user.handle ?? "",
        displayName: user.displayName || user.handle || user.email || "You",
        ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
      },
    });
  }

  /** Tells the page whether VS Code's theme is light or dark. */
  private postTheme(): void {
    const kind = vscode.window.activeColorTheme.kind;
    this.post({
      type: "theme-changed",
      theme:
        kind === vscode.ColorThemeKind.Dark ||
        kind === vscode.ColorThemeKind.HighContrast
          ? "dark"
          : "light",
    });
  }

  /**
   * Answers the page: its first paint, its close.
   *
   * @param raw - The page's message, before it is read.
   */
  private onMessage(raw: unknown): void {
    switch (sharePageMessageOf(raw)?.type) {
      case "ready":
        this.postTheme();
        this.postTarget();
        return;
      case "close":
        this.dispose();
        return;
      default:
        return;
    }
  }
}
