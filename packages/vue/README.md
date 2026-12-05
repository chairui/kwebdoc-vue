<p align="center"><b>简体中文</b> · <a href="https://github.com/chairui/kwebdoc-vue/blob/main/packages/vue/README.en.md">English</a></p>

# @kwebdoc/vue

基于 [`@kwebdoc/core`](https://github.com/chairui/kwebdoc-core) 的 Vue 3 编辑器组件。9 个子组件通过 `provide/inject` 共享实例状态，支持多实例共存。

## 安装

```bash
npm install @kwebdoc/core @kwebdoc/vue
```

图标字体已随包发布，引入包内样式即可，无需单独安装 remixicon：

```js
import '@kwebdoc/vue/style.css'
```

## 全局注册

```js
import { createApp } from 'vue'
import KwebDoc from '@kwebdoc/vue'

createApp(App).use(KwebDoc).mount('#app')
// 注册为 <KwebDocEditor>
```

## 按需引入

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
    title="文档标题"
    locale="zh-CN"
    :toolbar="{ compactBreakpoint: 700 }"
    storage-key="my-doc"
    @change="({ doc }) => console.log(doc)"
    @save="() => console.log('saved')"
  />
</template>
```

## Props / Events / Handle

- **Props**：`doc`、`readOnly`、`locale`、`menus`、`messages`、`config`、`title`、`toolbar`、`titlebar`、`statusbar`、`portalTarget`、`storageKey`、`outlineOffset`
- **Events**：`change`、`update:doc`、`save`、`selectionChange`、`importProgress`、`importStart`、`importDone`、`importError`、`exportDone`、`exportError`、`command`、`dialog`、`localeChange`、`error`
- **Handle（ref）**：`getDoc`、`setDoc`、`getState`、`exec`、`canExec`、`importDocx`、`exportDocx`、`save`、`setLocale`、`setReadOnly`、`focus`、`getEditor`

## 高级用法

自定义 UI 时可基于实例自行组装组件：

```js
import { createEditorRuntime, useKwebEditor, provideKwebEditor } from '@kwebdoc/vue'

const runtime = createEditorRuntime({ language: 'en-US' })
provideKwebEditor(runtime)
const { ui, runCmd, t } = useKwebEditor()
```

> 库默认不写 localStorage、不挂 `window.__kwebEd`、不发 `config.json` 请求。这些行为仅由 demo 通过 `config.demo` 显式开启。

完整类型见 `dist/index.d.ts`。

## License

[MIT](./LICENSE) © 2026 chairui <10525379@qq.com>
