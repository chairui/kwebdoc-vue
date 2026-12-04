<!-- 表格右键菜单：参考 kdocs 的表格上下文菜单（插入/删除/合并/对齐/分布/选择） -->
<template>
  <div v-if="ui.ctxMenu" class="ctx-mask" @mousedown="close" @contextmenu.prevent="close">
    <div class="ctx-menu" :style="style" @mousedown.stop>
      <template v-for="(it, i) in ui.ctxMenu.items" :key="i">
        <div v-if="it.sep" class="ctx-sep"></div>
        <button
          v-else
          class="ctx-item"
          :class="{ danger: it.danger, disabled: it.disabled }"
          :disabled="it.disabled"
          @click="pick(it)"
        >
          <i :class="it.icon"></i>
          <span>{{ it.label }}</span>
        </button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount } from 'vue'
import { useKwebEditor } from '../useKwebEditor.ts'
const { ui, runCmd, closeContextMenu } = useKwebEditor()

const close = () => closeContextMenu()

// 贴边翻转，避免菜单出屏
const style = computed(() => {
  const m = ui.ctxMenu
  if (!m) return { display: 'none' }
  const w = 210, h = Math.min(window.innerHeight - 16, m.items.length * 26 + 40)
  let left = m.x, top = m.y
  if (left + w > window.innerWidth - 8) left = window.innerWidth - w - 8
  if (top + h > window.innerHeight - 8) top = Math.max(8, window.innerHeight - h - 8)
  return { left: left + 'px', top: top + 'px' }
})

function pick(it) {
  if (it.disabled) return
  runCmd(it.cmd, it.arg)
  closeContextMenu()
}

function onKey(e) { if (e.key === 'Escape') close() }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped>
.ctx-mask { position: fixed; inset: 0; z-index: 90; }
.ctx-menu {
  position: fixed;
  min-width: 210px;
  padding: 5px;
  background: #fff;
  border: 1px solid #e3e5e8;
  border-radius: 8px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.16);
  user-select: none;
}
.ctx-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 10px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: #333;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
}
.ctx-item i { font-size: 15px; color: #5b6470; width: 16px; }
.ctx-item:hover:not(.disabled) { background: #eef2f7; }
.ctx-item.danger { color: #c0392b; }
.ctx-item.danger i { color: #c0392b; }
.ctx-item.danger:hover:not(.disabled) { background: #fdecea; }
.ctx-item.disabled { color: #b8bcc2; cursor: default; }
.ctx-item.disabled i { color: #c8ccd2; }
.ctx-sep { height: 1px; margin: 4px 6px; background: #eef0f3; }
</style>
