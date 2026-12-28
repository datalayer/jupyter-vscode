/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Share panel's page (`datalayer.shareItem`): its script from the
 * extension's `dist`, and nothing connected to but the extension's own
 * files — the page's requests go through the extension, which signs them.
 *
 * @module ui/templates/shareTemplate
 */

import * as vscode from "vscode";

/**
 * A nonce for the page's scripts.
 *
 * @returns Thirty-two random letters and digits.
 */
function nonceOf(): string {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let text = "";
  for (let index = 0; index < 32; index++) {
    text += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  }
  return text;
}

/**
 * The Share panel's page.
 *
 * @param webview - The panel's webview.
 * @param extensionUri - The extension's root.
 *
 * @returns The document.
 */
export function getShareHtml(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
): string {
  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, "dist", "share.js"),
  );
  const nonce = nonceOf();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none';
    style-src ${webview.cspSource} 'unsafe-inline';
    script-src 'nonce-${nonce}';
    img-src ${webview.cspSource} https: data:;
    font-src ${webview.cspSource};
    connect-src ${webview.cspSource};">
  <title>Share</title>
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      color: var(--vscode-foreground);
      background-color: var(--vscode-editor-background);
      overflow-x: hidden;
    }
    #root { width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script nonce="${nonce}">
    // The nonce for the <script> tags of the chunks webpack loads later:
    // the CSP refuses one without it.
    window.__webpack_nonce__ = '${nonce}';
  </script>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}
