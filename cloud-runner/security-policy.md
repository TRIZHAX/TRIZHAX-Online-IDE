# TRIZHAX IDE Security Architecture

1. **Zero Untrusted Server Execution**: Browser-native languages run strictly client-side in Web Workers or opaque-origin sandboxed iframes (`sandbox="allow-scripts allow-forms allow-modals allow-downloads"`, intentionally omitting `allow-same-origin`).
2. **IDE Data Isolation**: Because preview iframes have an opaque `null` origin, user scripts cannot read IndexedDB, OPFS, Cache API, localStorage, cookies, or parent DOM. `postMessage` bridges use per-build random nonce tokens.
3. **Path & Archive Safety**: All virtual file paths pass through `normalizePath` and `isUnsafePath` to block traversal (`../`, drive prefixes, null bytes). ZIP imports reject Zip Slip entries.
4. **Cloud Sandbox Hardening**: Ephemeral containers run as non-root (`runner` UID 10001) with `--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--read-only`, `--pids-limit=128`, CPU/memory caps, `--network=none` for CLI runs, execution timeouts, and sliding-window rate limits.
5. **No Secrets / No Sign-In**: All project data stays local on the user's device unless the user explicitly exports a ZIP/JSON backup, copies a URL-hash share link, or configures their own cloud runner endpoint.
