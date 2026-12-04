<template>
  <div class="statusbar">
    <!-- 左下角开头：只读标识与大纲面板开关 -->
    <span v-if="ui.readOnly" class="readonly-badge" data-testid="readonly-badge">只读</span>
    <button class="sb-outline" :class="{ active: ui.outlineOpen }" title="大纲面板" @mousedown.prevent @click="runCmd('toggle-outline')"><i class="ri-list-ordered"></i></button>
    <span>页面: {{ Math.min(ui.page, ui.pages) }}/{{ ui.pages }}</span>
    <span>字数: {{ ui.chars }}</span>
    <span class="st-save">{{ ui.saveLabel }}</span>
    <!-- 右下角：选中字符数 + 缩放控件（原工具栏右上角移入，kdocs 同款边框小框） -->
    <div class="sb-right">
      <span v-if="ui.selChars > 0" class="sb-selcount">已选 {{ ui.selChars }} 字符</span>
      <div class="sb-zoom">
        <button title="缩小" @mousedown.prevent @click="runCmd('zoom-out')"><i class="ri-zoom-out-line"></i></button>
        <span class="zoom-label">{{ Math.round(ui.zoom * 100) }}%</span>
        <button title="放大" @mousedown.prevent @click="runCmd('zoom-in')"><i class="ri-zoom-in-line"></i></button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useKwebEditor } from '../useKwebEditor.ts'
const { ui, runCmd } = useKwebEditor()
</script>
