<!--
  图片浮动工具条（参考 kdocs 图片编辑态）：
  点选图片后浮于图片上方：更换图片 / 裁剪 / 旋转 / 大小 / 对齐 / 删除
  裁剪模式切换为：✓ 应用裁剪 / ✕ 取消
-->
<template>
  <div v-if="ui.imgActive && ui.imgAnchor" class="img-menu" :style="menuStyle" @mousedown.prevent="hideTip" @mouseover="onTipOver" @mouseout="onTipOut">
    <span class="im-badge">{{ ui.imgAnchor.w }}×{{ ui.imgAnchor.h }}</span>

    <template v-if="!ui.imgCrop">
      <!-- 更换图片 -->
      <button class="im-btn" title="更换图片" @click="pickReplace">
        <i class="ri-image-edit-line"></i>
      </button>
      <input ref="replaceEl" type="file" accept="image/*" style="display:none" @change="onReplace" />

      <!-- 裁剪 -->
      <button class="im-btn" title="裁剪" @click="runCmd('img-crop-start')">
        <i class="ri-crop-line"></i>
      </button>

      <!-- 旋转 90° -->
      <button class="im-btn" title="旋转 90°" @click="runCmd('img-rotate')">
        <i class="ri-refresh-line" style="transform:rotate(90deg)"></i>
      </button>

      <!-- 大小 -->
      <button class="im-btn" title="图片大小" @click="runCmd('img-size')">
        <i class="ri-aspect-ratio-line"></i>
      </button>

      <!-- 环绕方式 -->
      <div class="im-group" :class="{ open: open === 'wrap' }">
        <button class="im-btn" title="环绕方式" @click="toggle('wrap')">
          <i class="ri-text-wrap"></i><i class="ri-arrow-down-s-line im-caret"></i>
        </button>
        <div v-if="open === 'wrap'" class="im-panel" @mouseleave="open = ''">
          <button :class="{ on: ui.imgWrap === 'inline' }" @click="cmd('img-wrap', 'inline')"><i class="ri-insert-column-left"></i>嵌入型</button>
          <button :class="{ on: ui.imgWrap === 'square' }" @click="cmd('img-wrap', 'square')"><i class="ri-text-wrap"></i>四周型</button>
          <button :class="{ on: ui.imgWrap === 'topBottom' }" @click="cmd('img-wrap', 'topBottom')"><i class="ri-align-item-vertical-center-line"></i>上下型</button>
          <button :class="{ on: ui.imgWrap === 'behind' }" @click="cmd('img-wrap', 'behind')"><i class="ri-send-backward"></i>衬于文字下方</button>
          <button :class="{ on: ui.imgWrap === 'front' }" @click="cmd('img-wrap', 'front')"><i class="ri-bring-forward"></i>浮于文字上方</button>
        </div>
      </div>

      <!-- 压缩 -->
      <button class="im-btn" title="压缩图片" @click="runCmd('img-compress')">
        <i class="ri-file-reduce-line"></i>
      </button>

      <!-- 对齐 -->
      <div class="im-group" :class="{ open: open === 'align' }">
        <button class="im-btn" title="图片对齐" @click="toggle('align')">
          <i class="ri-align-center"></i><i class="ri-arrow-down-s-line im-caret"></i>
        </button>
        <div v-if="open === 'align'" class="im-panel" @mouseleave="open = ''">
          <button @click="cmd('img-align', 'left')"><i class="ri-align-left"></i>左对齐</button>
          <button @click="cmd('img-align', 'center')"><i class="ri-align-center"></i>居中</button>
          <button @click="cmd('img-align', 'right')"><i class="ri-align-right"></i>右对齐</button>
        </div>
      </div>

      <!-- 删除 -->
      <button class="im-btn im-danger" title="删除图片" @click="runCmd('img-delete')">
        <i class="ri-delete-bin-line"></i>
      </button>
    </template>

    <template v-else>
      <span class="im-tip">拖动裁剪框调整范围</span>
      <button class="im-btn im-ok" title="应用裁剪" @click="runCmd('img-crop-apply')">
        <i class="ri-check-line"></i>
      </button>
      <button class="im-btn im-danger" title="取消裁剪" @click="runCmd('img-crop-cancel')">
        <i class="ri-close-line"></i>
      </button>
    </template>
  </div>

  <Teleport :to="portalTarget">
    <div v-if="tip.show" class="floating-tip" :style="tipStyle">{{ tip.text }}</div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useKwebEditor } from '../useKwebEditor.ts'
const { ui, runCmd, refreshTableAnchor, replaceImageFile, portalTarget } = useKwebEditor()

const open = ref('')
const replaceEl = ref(null)

const toggle = (k) => { open.value = open.value === k ? '' : k }
function cmd(name, arg) { runCmd(name, arg); open.value = '' }
function pickReplace() { replaceEl.value?.click() }
function onReplace(e) {
  const f = e.target.files && e.target.files[0]
  if (f) replaceImageFile(f)
  e.target.value = ''
}

// 与主工具栏同款悬停提示条（Teleport 到 body，避免被浮动菜单裁切）
const tip = ref({ show: false, text: '', left: 0, top: 0, arrow: 0 })
const tipStyle = computed(() => ({
  left: tip.value.left + 'px', top: tip.value.top + 'px',
  '--tip-arrow-left': tip.value.arrow + 'px',
}))
let tipBtn = null
let tipTimer = null
function restoreTipTitle(btn) {
  if (btn && btn.dataset.tipText != null) {
    btn.setAttribute('title', btn.dataset.tipText)
    delete btn.dataset.tipText
  }
}
function hideTip() {
  clearTimeout(tipTimer)
  restoreTipTitle(tipBtn)
  tipBtn = null
  tip.value.show = false
}
function onTipOver(e) {
  const btn = e.target.closest('button')
  if (!btn || !e.currentTarget.contains(btn)) return
  if (btn === tipBtn || (e.relatedTarget && btn.contains(e.relatedTarget))) return
  restoreTipTitle(tipBtn)
  const text = btn.getAttribute('title') || ''
  if (!text) { tipBtn = null; tip.value.show = false; return }
  tipBtn = btn
  btn.dataset.tipText = text
  btn.removeAttribute('title')
  const r = btn.getBoundingClientRect()
  clearTimeout(tipTimer)
  tip.value.show = false
  tipTimer = setTimeout(() => {
    if (tipBtn !== btn) return
    tip.value = { show: true, text, left: 0, top: r.bottom + 8, arrow: 0 }
    nextTick(() => {
      if (tipBtn !== btn) return
      const el = document.querySelector('.floating-tip')
      const w = el ? el.offsetWidth : Math.max(80, text.length * 14)
      const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8))
      tip.value = { show: true, text, left, top: r.bottom + 8, arrow: r.left + r.width / 2 - left }
    })
  }, 260)
}
function onTipOut(e) {
  if (!tipBtn) return
  const btn = e.target.closest('button') || tipBtn
  if (btn === tipBtn && e.relatedTarget && btn.contains(e.relatedTarget)) return
  hideTip()
}

const menuStyle = computed(() => {
  const a = ui.imgAnchor
  if (!a) return { display: 'none' }
  const h = 36
  const top = a.top - h - 6 < 8 ? a.top + 6 : a.top - h - 6
  return { left: Math.max(8, a.left) + 'px', top: top + 'px' }
})

function onScroll() { refreshTableAnchor(); open.value = ''; hideTip() }
function onKey(e) { if (e.key === 'Escape') { open.value = ''; hideTip() } }
onMounted(() => {
  window.addEventListener('scroll', onScroll, true)
  window.addEventListener('resize', onScroll)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  hideTip()
  window.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', onScroll)
  window.removeEventListener('keydown', onKey)
})
</script>

<style scoped>
.img-menu {
  position: fixed;
  z-index: 60;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 3px 5px;
  background: #fff;
  border: 1px solid #e3e5e8;
  border-radius: 8px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.14);
  user-select: none;
}
.im-badge {
  padding: 2px 6px;
  margin-right: 3px;
  border-radius: 4px;
  background: #e8f0fe;
  color: #1a73e8;
  font-size: 11px;
  white-space: nowrap;
}
.im-tip { font-size: 12px; color: #666; padding: 0 4px; white-space: nowrap; }
.im-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 28px;
  border: none;
  background: transparent;
  border-radius: 5px;
  cursor: pointer;
  color: #333;
  font-size: 16px;
}
.im-btn:hover { background: #eef1f5; }
.im-danger:hover { background: #fdecec; color: #d93025; }
.im-ok:hover { background: #e6f4ea; color: #188038; }
.im-caret { font-size: 13px; margin-left: -2px; }
.im-group { position: relative; display: inline-flex; }
.im-panel {
  position: absolute;
  top: 32px;
  left: 0;
  display: flex;
  flex-direction: column;
  min-width: 108px;
  padding: 4px;
  background: #fff;
  border: 1px solid #e3e5e8;
  border-radius: 8px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.14);
}
.im-panel button {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border: none;
  background: transparent;
  border-radius: 5px;
  cursor: pointer;
  font-size: 13px;
  color: #333;
  white-space: nowrap;
}
.im-panel button:hover { background: #eef1f5; }
.im-panel button.on { background: #e8f0fe; color: #1a73e8; }
</style>
