<template>
  <div class="outline-panel">
    <!-- 标题行：左侧标题 + 右侧关闭按钮（kdocs 同款浅灰圆角方块） -->
    <div class="outline-head">
      <div class="outline-title">大纲</div>
      <button class="outline-close" title="关闭大纲" @mousedown.prevent @click="closeOutline"><i class="ri-close-line"></i></button>
    </div>
    <div class="outline-list">
      <div
        v-for="item in ui.outline"
        :key="item.uid"
        class="outline-item"
        :data-level="item.level"
        :title="item.text"
        @click="jumpToHeading(item.uid)"
      >{{ item.text }}</div>
      <div v-if="!ui.outline.length" class="outline-empty">
        文档中还没有标题。<br>选中段落设为"标题 1/2/3"后自动加入大纲。
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useKwebEditor } from '../useKwebEditor.ts'
const { ui, jumpToHeading } = useKwebEditor()

// 关闭大纲面板：直接置 false（kdocs 关闭按钮语义明确，状态栏按钮 active 态会自动跟随）
function closeOutline() { ui.outlineOpen = false }
</script>
