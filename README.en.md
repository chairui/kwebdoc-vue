<p align="center"><a href="https://github.com/chairui/kwebdoc-vue/blob/main/README.md">简体中文</a> · <b>English</b></p>

# kwebdoc-vue

Standalone repository for `@kwebdoc/vue`: the Vue 3 editor UI library, a demo site, and regression tests.

**Live Demo**: [https://chairui.github.io/kwebdoc-vue/](https://chairui.github.io/kwebdoc-vue/) (static site, no backend)

## Repository Structure

```
.
├── packages/vue/    # npm package @kwebdoc/vue (library source + build config)
├── apps/demo-vue/   # Standalone demo site (dev server :5180)
├── tests/           # Specialized regression scripts + fixtures
└── .github/         # CI / release workflows
```

## Development

The engine `@kwebdoc/core` lives in a separate repository; local development uses a `file:../../kwebdoc-core` dependency (equivalent to `npm link`, reproducible in CI).

npm (Vite 8.4.0 + plugin-vue 6.0.11):

```bash
# 1. Build the core first (sibling repository)
cd ../kwebdoc-core && npm install && npm run build

# 2. Install this repository's dependencies (the library and the demo install separately)
cd -
npm install
cd packages/vue && npm install && npm run build
# http://127.0.0.1:5180
cd ../../apps/demo-vue && npm install && npm run dev
```

After `npm run dev` / `npm run preview` starts, the terminal prints the package name, version, MIT license, author and the `@kwebdoc/core` engine version; once the core loads in the browser, the program metadata is also printed once to the DevTools console.

yarn is supported as well (`file:` dependencies are handled natively; use a single package manager throughout):

```bash
# 1. Build the core first (sibling repository)
cd ../kwebdoc-core && yarn && yarn build

# 2. Install this repository's dependencies
cd -
yarn
cd packages/vue && yarn && yarn build
cd ../../apps/demo-vue && yarn && yarn dev
```

## Testing

```bash
# Start the demo (:5180) in another terminal, then run the full suite of specialized regression scripts
npm test
# For projects using yarn, run the equivalent
yarn test
```

Test scripts take the Chromium path (overridable with `CHROMIUM_PATH`), the server address (`KWD_BASE_URL`) and fixtures from the shared `tests/_env.mjs`; there are no machine-specific hardcoded paths.

## Runtime Configuration (config.json)

The demo site reads configuration from `apps/demo-vue/public/config.json` (located at `dist/config.json` after build). `main.ts` fetches `/config.json` on startup and passes the result to the component as `config`. **The library itself never issues this request** — integrators may also pass a `config` prop directly.

### Top-level fields

| Field | Type | Purpose |
|---|---|---|
| `_comment` | string | Documentation only, ignored at runtime |
| `language` | `zh-CN` / `en-US` | UI language; the demo stores the user's choice in localStorage (`kwebdoc-locale`) and uses the local value on the next start |
| `readOnly` | boolean | Global read-only mode; viewing, navigation, import/export and language switching remain allowed, all other editing commands are disabled |
| `documentUrl` | string | Full URL of a `.docx` to open; takes precedence over `doc` and the local snapshot |
| `saveCallbackUrl` | string | Manual-save callback URL; auto-save does not trigger it; the full docx is submitted as an attachment |
| `saveCallbackField` | string | Attachment field name, defaults to `file` |
| `saveCallbackCredentials` / `documentUrlCredentials` | string | `same-origin` / `include` / `omit`, defaults to `same-origin` |
| `menus` | object | Menu visibility and enablement rules, see below |

### Integration (open by URL / save callback)

Passing `documentUrl` automatically downloads and opens the remote document. With `saveCallbackUrl` configured, clicking **Save**, pressing `Ctrl/Cmd+S`, or calling the ref's `save()` submits the complete docx to the integration system as `multipart/form-data` (attachment field defaults to `file`); auto-save does not trigger it. The full URL can also be given in the address bar as `#/editor?documentUrl=<full-url>`. The component expose adds `openDocFromUrl()` / `setIntegrationConfig()`, and the events add `saveCallbackStart/Done/Error`. See the [core integration guide](https://github.com/chairui/kwebdoc-core/blob/main/docs/集成接口-URL打开与保存回调-20261202.md) for the full HTTP contract and examples.

### Read-only mode

Set `readOnly` to `true` in `config.json` to enter view mode; it can also be toggled at runtime via the component ref's `setReadOnly(true)`, or overridden explicitly with the `:read-only="true"` prop. In read-only mode user edits are blocked, while the host can still load documents with `setDoc()` / `importDocx()`. See [read-only mode in the core README](https://github.com/chairui/kwebdoc-core/blob/main/README.en.md#read-only-mode) for examples.

### `menus` rules

Keys in `menus` are menu ids; values are `{ "visible": boolean, "enabled": boolean }` and either field may be omitted. Menus not listed are visible and enabled by default.

- `visible: false`: the button is hidden (`display:none`) and the command cannot run
- `enabled: false`: the button is greyed out and the command cannot run
- Neither field, or both `true`: displayed normally, with availability determined by document state

`undo` / `redo` are special: `enabled: false` greys them out permanently; when enabled, the button state still follows the undo/redo stacks — greyed out when the stack is empty, matching Kdocs.

### Available `menus` ids

The ids below match the `config.json` example, grouped by function:

| Group | id | Purpose |
|---|---|---|
| File | `save` | Save to browser local storage |
| | `import` | Import .docx |
| | `export` | Export as .docx |
| History | `undo` | Undo |
| | `redo` | Redo |
| | `format-painter` | Format painter |
| | `clear-format` | Clear formatting |
| Font | `font` | Font family |
| | `size` | Font size |
| | `fontsize-inc` / `fontsize-dec` | Increase / decrease font size |
| | `bold` / `italic` / `underline` / `strike` | Bold / italic / underline / strikethrough |
| | `highlight` / `color` | Highlight / font color |
| Paragraph | `heading` | Paragraph style (Heading 1/2/3) |
| | `bullet` / `numbering` | Bullets / numbering |
| | `spacing` | Line spacing |
| | `align` | Alignment |
| | `indent-inc` / `indent-dec` | Increase / decrease indent |
| Insert & view | `image` | Insert image |
| | `table` | Insert table (controls the toolbar button, not the floating table menu) |
| | `find` | Find & replace |
| | `pagesetup` | Page setup |
| | `outline` | Outline panel |
| | `zoom-in` / `zoom-out` | Zoom in / out |
| | `more` | More features |

> Sub-items of the floating table menu (for example `table-fit` "fit table to text width" and `table-distribute` "distribute column widths evenly") already have stable ids registered in the core menu registry, but are not yet wired into `config.json` in this version — setting them has no effect.

```json
{ "menus": { "export": { "visible": false }, "find": { "enabled": false } } }
```

## Package Docs & Publishing

Usage documentation for the library is in [`packages/vue/README.en.md`](./packages/vue/README.en.md). Versions are managed with changesets (`.changeset/`); pushing a release tag triggers publication to npm via GitHub Actions.

## License

[MIT](./LICENSE) © 2026 chairui <10525379@qq.com>
