/*
 * Copyright (c) 2021-2025 Datalayer, Inc.
 *
 * MIT License
 */

/**
 * The Share panel's entry (`datalayer.shareItem`): the network bridge
 * first, the page after. Nothing but the bridge is imported statically, so
 * that every request of the page — core's sharing components make their
 * own — leaves through the extension, which signs it: the page holds no
 * token (`./hostSigned`).
 *
 * Webpack emits this entry as `dist/share.js` (`shareWebviewConfig`).
 *
 * @module webview/share/index
 */

// Tell webpack the nonce for the <script> tags of the chunks it loads (this
// page's own `import("./main")` first): the webview's CSP refuses one
// without it. The value is set by the page's template.
// eslint-disable-next-line @typescript-eslint/naming-convention, camelcase
declare let __webpack_nonce__: string | undefined;
// eslint-disable-next-line @typescript-eslint/naming-convention, camelcase, prefer-const
__webpack_nonce__ = (window as unknown as { __webpack_nonce__?: string })
  .__webpack_nonce__;

import { installNetworkBridge } from "../agentChat/networkBridge";
import { vscode } from "../agentChat/vscodeApi";
import { hostSignedFetch } from "./hostSigned";

installNetworkBridge(vscode);
window.fetch = hostSignedFetch(window.fetch.bind(window));

void import("./main");
