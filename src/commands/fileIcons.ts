/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * *Datalayer: Use the Datalayer File Icons*: selects the file icon theme
 * the extension ships, "Datalayer (Seti)". It is VS Code's Seti theme with
 * the icons of the five kinds of file the extension edits drawn in their
 * one green, the notebook's too: Seti has a notebook icon of its own, and
 * an extension cannot replace an icon of the theme a person chose.
 *
 * @module commands/fileIcons
 */

import * as vscode from "vscode";

import {
  FILE_ICON_THEME,
  FILE_ICON_THEME_COMMAND,
  FILE_ICON_THEME_LABEL,
} from "../ui/files/fileKinds";

/**
 * Registers the command that selects the extension's file icon theme.
 *
 * @param context - The extension context.
 */
export function registerFileIconCommands(
  context: vscode.ExtensionContext,
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(FILE_ICON_THEME_COMMAND, async () => {
      const workbench = vscode.workspace.getConfiguration("workbench");
      if (workbench.get<string>("iconTheme") === FILE_ICON_THEME) {
        void vscode.window.showInformationMessage(
          `The file icons are already ${FILE_ICON_THEME_LABEL}.`,
        );
        return;
      }
      await workbench.update(
        "iconTheme",
        FILE_ICON_THEME,
        vscode.ConfigurationTarget.Global,
      );
      void vscode.window.showInformationMessage(
        `The file icons are ${FILE_ICON_THEME_LABEL}: Seti's, with the notebook, the document, the spreadsheet, the deck and the board in green. Preferences: File Icon Theme changes it back.`,
      );
    }),
  );
}
