# Installing & Running Tessera

This guide covers running Tessera locally in the browser (web/PWA), building the production bundle, running the test suites, and building the native desktop app with Tauri 2.

---

## Prerequisites

- **Web / PWA**: [Node.js](https://nodejs.org/) (LTS recommended) and `npm`.
- **Desktop app (Tauri 2)**: [Rust](https://www.rust-lang.org/tools/install) (stable toolchain) and the platform prerequisites listed in the [Tauri 2 setup guide](https://v2.tauri.app/start/prerequisites/).

---

## Setup

```bash
npm install
```

---

## Web / PWA Development

```bash
# Start the Vite dev server (http://localhost:5173)
npm run dev

# Type-check and build the production bundle into dist/
npm run lint
npm run build

# Preview the production build locally
npm run preview
```

The production build uses a relative base (`./`) and bundles self-hosted fonts plus `sql-wasm.wasm`, so the same `dist/` directory works at a domain root, a subpath, or inside the Tauri webview.

---

## Desktop App (Tauri 2 / Rust)

```bash
# Launch the desktop app in development mode
npm run tauri dev

# Build a release desktop binary / installer
npm run tauri build
```

---

## Tests & Coverage

```bash
# Frontend unit & component tests (Vitest + jsdom + React Testing Library)
npm test

# Frontend tests with V8 coverage report (outputs to coverage/)
npm run test:coverage

# Rust unit tests (SQLite storage & IPC error handling)
cargo test --manifest-path src-tauri/Cargo.toml --lib
```
