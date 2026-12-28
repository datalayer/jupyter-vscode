/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * Authentication state synchronization for VS Code UI components.
 * Coordinates authentication events with spaces tree and runtime controllers.
 *
 * @module services/authManager
 */

import * as vscode from "vscode";

import { getServiceContainer } from "../../extension";
import { RuntimesTreeProvider } from "../../providers/runtimesTreeProvider";
import { SettingsTreeProvider } from "../../providers/settingsTreeProvider";
import { SmartDynamicControllerManager } from "../../providers/smartDynamicControllerManager";
import { SpacesTreeProvider } from "../../providers/spacesTreeProvider";
import { EnvironmentCache } from "../cache/environmentCache";
import { DatalayerAuthProvider } from "./authProvider";

/**
 * Sets up authentication state synchronization with UI components.
 * Configures event handlers and initial context variables.
 *
 * @param authProvider - Authentication provider instance.
 * @param spacesTreeProvider - Spaces tree view provider.
 * @param controllerManager - Dynamic controller manager.
 * @param runtimesTreeProvider - Runtimes tree view provider.
 * @param settingsTreeProvider - Settings tree view provider.
 *
 * @returns Function to manually update authentication state.
 *
 */
export function setupAuthStateManagement(
  authProvider: DatalayerAuthProvider,
  spacesTreeProvider: SpacesTreeProvider,
  controllerManager: SmartDynamicControllerManager,
  runtimesTreeProvider?: RuntimesTreeProvider,
  settingsTreeProvider?: SettingsTreeProvider,
): () => void {
  /**
   * Updates VS Code context variables and refreshes UI components.
   * Synchronizes authentication status across the extension.
   */
  const updateAuthState = (): void => {
    const authState = authProvider.getAuthState();
    vscode.commands.executeCommand(
      "setContext",
      "datalayer.authenticated",
      authState.isAuthenticated,
    );
    spacesTreeProvider.refresh();

    // Refresh runtimes tree on auth change
    runtimesTreeProvider?.refresh();

    // Refresh settings tree on auth change
    settingsTreeProvider?.refresh();

    // Refresh controllers on auth change
    void controllerManager.refreshControllers();
  };

  authProvider.onAuthStateChanged((authState) => {
    updateAuthState();

    // Handle EnvironmentCache based on authentication state
    const envCache = EnvironmentCache.getInstance();
    if (authState.isAuthenticated) {
      // User logged in - refresh environment cache
      const datalayer = getServiceContainer().datalayer;
      envCache.onUserLogin(datalayer).catch(() => {
        // Silently handle cache refresh errors
      });
    } else {
      // User logged out - clear environment cache
      envCache.onUserLogout();
    }
  });

  const initialAuthState = authProvider.getAuthState();
  vscode.commands.executeCommand(
    "setContext",
    "datalayer.authenticated",
    initialAuthState.isAuthenticated,
  );

  return updateAuthState;
}
