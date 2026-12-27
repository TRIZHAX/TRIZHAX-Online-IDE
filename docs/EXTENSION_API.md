# TRIZHAX IDE Extension API (v1.0)

TRIZHAX IDE provides a **browser-safe, declarative Extension API** for adding custom themes, icon packs, code snippets, commands, formatters, linters, and preview tools.

> **Important compatibility note:** TRIZHAX IDE does **not** execute arbitrary native VS Code Node.js extensions. Extensions run purely inside the browser sandbox without sign-in or server privileges.

## Manifest Schema

Extensions are installed as validated JSON manifests (`ExtensionManifest`):

```json
{
  "id": "publisher.my-extension",
  "name": "My TRIZHAX Extension",
  "version": "1.0.0",
  "publisher": "your-handle",
  "category": "Snippets",
  "icon": "Code2",
  "color": "#00e5ff",
  "apiVersion": "1.0",
  "description": "Adds helpful snippets for my workflow.",
  "contributes": {
    "themes": ["cyber-dark"],
    "iconThemes": ["cyber-neon"],
    "commands": [
      { "id": "publisher.sayHello", "title": "Say Hello" }
    ],
    "snippets": [
      {
        "label": "hello",
        "insertText": "console.log('${1:Hello from TRIZHAX}');",
        "documentation": "Logs a greeting",
        "languages": ["javascript", "typescript"]
      }
    ],
    "features": ["custom-snippets"]
  }
}
```

## Valid Categories
- `Themes`
- `Formatters`
- `Linters`
- `Tools`
- `Languages`
- `Snippets`
- `Preview`

## Installing a Custom Extension
1. Open the **Extensions** panel from the left activity bar (or mobile bottom navigation).
2. Expand **Install Custom Extension (API v1.0 JSON)**.
3. Paste or edit a manifest JSON and click **Validate & Install**.
4. Extensions persist locally in **IndexedDB** and can be toggled on/off or removed at any time.

## Built-in Extensions
- `trizhax.python-tools` — Python WASM hints, snippets, syntax diagnostics, Desktop GUI detection
- `trizhax.color-picker` — Interactive HEX/RGB/HSL color picker + cursor insertion
- `trizhax.prettier` — Prettier v3 standalone code formatter
- `trizhax.eslint` — Static analyzer feeding Monaco markers & Problems panel
- `trizhax.emmet` — Tab-expandable HTML & JSX abbreviations
- `trizhax.live-server` — Auto-reloading sandboxed Live Preview
- `trizhax.markdown-preview` — Sanitized GFM preview (marked + DOMPurify)
- `trizhax.cyber-themes` — 6 cohesive dark themes
- `trizhax.icon-themes` — 3 file icon themes
- `trizhax.snippets` — Starter snippets for HTML, React, JS/TS, SQL, C++
- `trizhax.git-tools` — Browser-local Git VCS with diff & branches
