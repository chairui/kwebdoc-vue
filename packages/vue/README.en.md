<p align="center"><a href="https://github.com/chairui/kwebdoc-vue/blob/main/packages/vue/README.md">简体中文</a> · <b>English</b></p>

# @kwebdoc/vue

A Vue 3 editor component built on [`@kwebdoc/core`](https://github.com/chairui/kwebdoc-core). Nine sub-components share instance state via `provide/inject`, so multiple instances can coexist on one page.

## Installation

```bash
npm install @kwebdoc/core @kwebdoc/vue
```

The icon font ships with the package — just import the bundled stylesheet; there is no need to install remixicon separately:

```js
import '@kwebdoc/vue/style.css'
```

## Global Registration

```js
import { createApp } from 'vue'
import KwebDoc from '@kwebdoc/vue'

createApp(App).use(KwebDoc).mount('#app')
// Registered as <KwebDocEditor>
```

## On-demand Import

```vue
<script setup>
import { ref } from 'vue'
import { KwebDocEditor } from '@kwebdoc/vue'

const editor = ref(null)
const save = () => editor.value.save()
</script>

<template>
  <KwebDocEditor
    ref="editor"
    title="Document title"
    locale="zh-CN"
    :toolbar="{ compactBreakpoint: 700 }"
    storage-key="my-doc"
    @change="({ doc }) => console.log(doc)"
    @save="() => console.log('saved')"
  />
</template>
```

## Props / Events / Handle

- **Props**: `doc`, `readOnly`, `locale`, `menus`, `messages`, `config`, `title`, `toolbar`, `titlebar`, `statusbar`, `portalTarget`, `storageKey`, `outlineOffset`
- **Events**: `change`, `update:doc`, `save`, `selectionChange`, `importProgress`, `importStart`, `importDone`, `importError`, `exportDone`, `exportError`, `command`, `dialog`, `localeChange`, `error`
- **Handle (ref)**: `getDoc`, `setDoc`, `getState`, `exec`, `canExec`, `importDocx`, `exportDocx`, `save`, `setLocale`, `setReadOnly`, `focus`, `getEditor`

## Advanced Usage

When building a custom UI, compose the components yourself from the runtime:

```js
import { createEditorRuntime, useKwebEditor, provideKwebEditor } from '@kwebdoc/vue'

const runtime = createEditorRuntime({ language: 'en-US' })
provideKwebEditor(runtime)
const { ui, runCmd, t } = useKwebEditor()
```

> By default the library does not write to localStorage, does not expose `window.__kwebEd`, and never fetches `config.json`. These behaviors are enabled only by the demo through `config.demo`.

Full type declarations are in `dist/index.d.ts`.

## License

[MIT](./LICENSE) © 2026 chairui <10525379@qq.com>
