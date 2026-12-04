<!--
  表格浮动工具条（参考 kdocs 表格工具条）：
  光标进入单元格时浮于表格左上角，分组提供 插入 / 合并 / 对齐 / 分布 / 底纹 / 删除
-->
<template>
  <div v-if="ui.tableActive && ui.tableAnchor" class="table-menu" :style="menuStyle" @mousedown.prevent="hideTip" @mouseover="onTipOver" @mouseout="onTipOut">
    <span v-if="ui.tableRangeLabel" class="tm-badge">{{ ui.tableRangeLabel }}</span>

    <!-- 插入 -->
    <div class="tm-group" :class="{ open: open === 'ins' }">
      <button class="tm-btn" title="插入行/列" @click="toggle('ins')">
        <i class="ri-add-line"></i><span class="tm-txt">插入</span><i class="ri-arrow-down-s-line tm-caret"></i>
      </button>
      <div v-if="open === 'ins'" class="tm-panel" @mouseleave="close">
        <button @click="cmd('table-row-above')"><i class="ri-insert-row-top"></i>上方插入行</button>
        <button @click="cmd('table-row-below')"><i class="ri-insert-row-bottom"></i>下方插入行</button>
        <button @click="cmd('table-col-left')"><i class="ri-insert-column-left"></i>左侧插入列</button>
        <button @click="cmd('table-col-right')"><i class="ri-insert-column-right"></i>右侧插入列</button>
      </div>
    </div>

    <!-- 合并 / 拆分 -->
    <div class="tm-group">
      <button class="tm-btn" title="合并选中单元格" :class="{ disabled: !hasRange }" @click="cmd('table-merge')">
        <i class="ri-merge-cells-horizontal"></i>
      </button>
      <button class="tm-btn" title="拆分单元格" @click="cmd('table-split')">
        <i class="ri-split-cells-horizontal"></i>
      </button>
    </div>

    <!-- 对齐（九宫格） -->
    <div class="tm-group" :class="{ open: open === 'align' }">
      <button class="tm-btn" title="单元格对齐" @click="toggle('align')">
        <i class="ri-align-center"></i><i class="ri-arrow-down-s-line tm-caret"></i>
      </button>
      <div v-if="open === 'align'" class="tm-panel tm-grid" @mouseleave="close">
        <button v-for="g in alignGrid" :key="g.k" :title="g.t" @click="cmd('table-align2', g)">
          <i :class="g.i"></i>
        </button>
      </div>
    </div>

    <!-- 分布 / 自适应 -->
    <div class="tm-group" :class="{ open: open === 'size' }">
      <button class="tm-btn" title="平均分布列宽" @click="toggle('size')">
        <svg class="tm-ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path v-for="(p, i) in KD_TABLE_DISTRIBUTE_COL" :key="i" v-bind="p" />
        </svg><i class="ri-arrow-down-s-line tm-caret"></i>
      </button>
      <div v-if="open === 'size'" class="tm-panel" @mouseleave="close">
        <button @click="cmd('table-distribute')">
          <svg class="tm-ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path v-for="(p, i) in KD_TABLE_DISTRIBUTE_COL" :key="i" v-bind="p" />
          </svg>平均分布列宽
        </button>
        <button @click="cmd('table-fit')"><i class="ri-expand-width-line"></i>表格宽度适应版心</button>
        <button @click="hintAutoFit()"><i class="ri-drag-move-2-line"></i>拖拽列线可调列宽（双击自适应）</button>
      </div>
    </div>

    <!-- 底纹 -->
    <div class="tm-group" :class="{ open: open === 'shade' }">
      <button class="tm-btn" title="单元格底纹" @click="toggle('shade')">
        <i class="ri-paint-fill"></i>
      </button>
      <div v-if="open === 'shade'" class="tm-panel tm-colors" @mouseleave="close">
        <button class="tm-clear" title="无填充" @click="cmd('table-shade', null)"><i class="ri-forbid-line"></i></button>
        <button v-for="c in colors" :key="c" :style="{ background: c }" :title="c" @click="cmd('table-shade', c)"></button>
      </div>
    </div>

    <span class="tm-sep"></span>

    <!-- 选择 -->
    <div class="tm-group" :class="{ open: open === 'sel' }">
      <button class="tm-btn" title="选择" @click="toggle('sel')">
        <i class="ri-cursor-line"></i><i class="ri-arrow-down-s-line tm-caret"></i>
      </button>
      <div v-if="open === 'sel'" class="tm-panel" @mouseleave="close">
        <button @click="cmd('table-select-row')"><i class="ri-layout-row-line"></i>选择整行</button>
        <button @click="cmd('table-select-col')"><i class="ri-layout-column-line"></i>选择整列</button>
        <button @click="cmd('table-select-all')"><i class="ri-layout-grid-line"></i>选择整个表格</button>
        <button v-if="ui.tableRangeLabel" @click="cmd('table-clear-sel')"><i class="ri-close-line"></i>取消选择（Esc）</button>
      </div>
    </div>

    <!-- 删除 -->
    <div class="tm-group" :class="{ open: open === 'del' }">
      <button class="tm-btn tm-danger" title="删除" @click="toggle('del')">
        <i class="ri-delete-bin-line"></i><i class="ri-arrow-down-s-line tm-caret"></i>
      </button>
      <div v-if="open === 'del'" class="tm-panel" @mouseleave="close">
        <button class="danger" @click="cmd('table-del-row')"><i class="ri-delete-row"></i>删除行</button>
        <button class="danger" @click="cmd('table-del-col')"><i class="ri-delete-column"></i>删除列</button>
        <button class="danger" @click="cmd('table-del')"><i class="ri-delete-bin-line"></i>删除表格</button>
      </div>
    </div>
  </div>

  <Teleport :to="portalTarget">
    <div v-if="tip.show" class="floating-tip" :style="tipStyle">{{ tip.text }}</div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useKwebEditor } from '../useKwebEditor.ts'
const { ui, runCmd, refreshTableAnchor, portalTarget } = useKwebEditor()
import { KD_TABLE_DISTRIBUTE_COL } from '@kwebdoc/core'

const open = ref('')
const hasRange = computed(() => !!ui.tableRangeLabel && ui.tableRangeLabel !== '1×1')

const colors = ['#f5f5f5', '#fde8e8', '#fdf0e0', '#fdf9d8', '#e6f6e6', '#e2f0fb', '#eae4f7', '#f7e6f0']

// 九宫格对齐：水平 + 垂直
const alignGrid = [
  { k: 'l-t', t: '左上', i: 'ri-align-left', h: 'left', v: 'top' },
  { k: 'c-t', t: '居中上', i: 'ri-align-center', h: 'center', v: 'top' },
  { k: 'r-t', t: '右上', i: 'ri-align-right', h: 'right', v: 'top' },
  { k: 'l-m', t: '左中', i: 'ri-align-left', h: 'left', v: 'middle' },
  { k: 'c-m', t: '居中', i: 'ri-align-center', h: 'center', v: 'middle' },
  { k: 'r-m', t: '右中', i: 'ri-align-right', h: 'right', v: 'middle' },
  { k: 'l-b', t: '左下', i: 'ri-align-left', h: 'left', v: 'bottom' },
  { k: 'c-b', t: '居中下', i: 'ri-align-center', h: 'center', v: 'bottom' },
  { k: 'r-b', t: '右下', i: 'ri-align-right', h: 'right', v: 'bottom' }
]

const toggle = (k) => { open.value = open.value === k ? '' : k }
const close = () => { open.value = '' }

function cmd(name, arg) {
  if (name === 'table-align2') {
    runCmd('table-align', arg.h)
    runCmd('table-valign', arg.v)
  } else {
    runCmd(name, arg)
  }
  open.value = ''
}

function hintAutoFit() { open.value = '' }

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
  const a = ui.tableAnchor
  if (!a) return { display: 'none' }
  const h = 36
  const top = a.top - h - 6 < 8 ? a.top + 6 : a.top - h - 6
  return { left: Math.max(8, a.left) + 'px', top: top + 'px' }
})

function onScroll() { refreshTableAnchor(); close(); hideTip() }
function onKey(e) { if (e.key === 'Escape') { close(); hideTip() } }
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
.table-menu {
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
.tm-badge {
  padding: 2px 6px;
  margin-right: 3px;
  border-radius: 4px;
  background: #e8f0fe;
  color: #1a73e8;
  font-size: 11px;
  font-weight: 600;
}
.tm-group { position: relative; display: flex; }
.tm-btn {
  height: 28px;
  min-width: 28px;
  padding: 0 5px;
  display: flex;
  align-items: center;
  gap: 2px;
  border: none;
  background: transparent;
  border-radius: 5px;
  color: #444;
  font-size: 16px;
  cursor: pointer;
}
.tm-btn:hover, .tm-group.open .tm-btn { background: #eef2f7; color: #1a73e8; }
.tm-btn.disabled { color: #b8bcc2; cursor: default; }
.tm-txt { font-size: 12px; }
.tm-ico { display: block; width: 16px; height: 16px; flex-shrink: 0; }
.tm-caret { font-size: 12px; color: #8a9099; }
.tm-danger:hover { background: #fdecea; color: #d93025; }
.tm-sep { width: 1px; height: 16px; background: #e6e8eb; margin: 0 3px; }

.tm-panel {
  position: absolute;
  top: 34px;
  left: 0;
  z-index: 61;
  min-width: 158px;
  padding: 5px;
  background: #fff;
  border: 1px solid #e3e5e8;
  border-radius: 8px;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.16);
}
.tm-panel button {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  padding: 6px 9px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: #333;
  font-size: 12.5px;
  white-space: nowrap;
  text-align: left;
  cursor: pointer;
}
.tm-panel button:hover { background: #eef2f7; }
.tm-panel button.danger { color: #c0392b; }
.tm-panel button.danger:hover { background: #fdecea; }
.tm-grid { display: grid; grid-template-columns: repeat(3, 30px); gap: 2px; min-width: auto; }
.tm-grid button { justify-content: center; padding: 5px; }
.tm-colors { display: grid; grid-template-columns: repeat(5, 24px); gap: 4px; min-width: auto; }
.tm-colors button { width: 24px; height: 24px; padding: 0; border: 1px solid #dcdfe3; border-radius: 4px; }
.tm-clear { display: flex; align-items: center; justify-content: center; background: #fff !important; color: #888; }
</style>
