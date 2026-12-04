<template>
  <div class="editor-main">
    <OutlinePanel v-if="ui.outlineOpen" />
    <div class="viewport" id="viewport" :class="{ 'format-painter-mode': ui.formatPainter }">
      <div class="pages" ref="pagesEl"></div>
      <textarea
        ref="imeEl"
        class="ime"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
      ></textarea>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import OutlinePanel from './OutlinePanel.vue'
import { useKwebEditor } from '../useKwebEditor.ts'
const { ui, initEditor, destroyEditor } = useKwebEditor()

const pagesEl = ref(null)
const imeEl = ref(null)

onMounted(() => {
  initEditor(pagesEl.value, imeEl.value)
})
onBeforeUnmount(() => {
  destroyEditor()
})
</script>
