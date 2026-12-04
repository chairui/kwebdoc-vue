<template>
  <div class="dialog-mask" @mousedown.self="cancelDialog">
    <div class="dialog" :class="{ 'dialog-wide': ['pagenum'].includes(ui.dialog.kind) }">
      <div class="dialog-title">{{ dialogTitle }}</div>

      <!-- 表格：行 x 列 -->
      <div v-if="ui.dialog.kind === 'table'" class="dialog-body row2">
        <label>行数 <input type="number" min="1" max="49" v-model="ui.dialog.value"></label>
        <label>列数 <input type="number" min="1" max="19" v-model="ui.dialog.extra"></label>
      </div>

      <!-- 拆分单元格：行数 x 列数 -->
      <div v-else-if="ui.dialog.kind === 'splitcell'" class="dialog-body row2">
        <label>行数 <input type="number" min="1" max="9" v-model="ui.dialog.value"></label>
        <label>列数 <input type="number" min="1" max="9" v-model="ui.dialog.extra"></label>
      </div>

      <!-- 图片大小：宽 x 高（px） -->
      <div v-else-if="ui.dialog.kind === 'imgsize'" class="dialog-body row2">
        <label>宽度 <input type="number" min="24" v-model="ui.dialog.value"></label>
        <label>高度 <input type="number" min="24" v-model="ui.dialog.extra"></label>
      </div>

      <!-- 自定义行距 -->
      <div v-else-if="ui.dialog.kind === 'linespacing'" class="dialog-body row2 linespacing-form">
        <div class="dialog-field">
          <span class="dialog-label">类型</span>
          <button ref="typeBtnEl" type="button" class="dialog-select" :class="{ open: typeOpen }"
            :aria-expanded="typeOpen" aria-haspopup="listbox" @click.stop="toggleTypeMenu">
            <span>{{ currentTypeLabel }}</span>
            <i class="ri-arrow-down-s-line"></i>
          </button>
        </div>
        <label class="dialog-field">
          <span class="dialog-label">数值</span>
          <input type="number" :min="isExact ? 1 : 0.5" :step="isExact ? 1 : 0.25"
            :placeholder="isExact ? '如 28' : '如 1.5'" v-model="ui.dialog.value" @keydown.enter="confirmDialog">
        </label>
      </div>

      <!-- 页码设置（kdocs 面板：样式 / 位置 / 应用范围 / 重设页码 / 页面不同设置） -->
      <div v-else-if="ui.dialog.kind === 'pagenum'" class="dialog-body pagenum-form">
        <div class="pn-sec">
          <div class="pn-h">页码样式</div>
          <select v-model="ui.dialog.cfg.pageNumStyle" class="pn-sel">
            <option value="decimal">1,2,3...</option>
            <option value="dash">- 1 - , - 2 - , - 3 -</option>
            <option value="brackets">(1),(2),(3)</option>
            <option value="upperRoman">I,II,III...</option>
            <option value="lowerRoman">i,ii,iii...</option>
            <option value="upperLetter">A,B,C...</option>
            <option value="lowerLetter">a,b,c...</option>
            <option value="cn">一,二,三...</option>
            <option value="cnFormal">壹,贰,叁...</option>
            <option value="pageNum">第 1 页</option>
            <option value="pageNumTotal">第 1 页 共 x 页</option>
            <option value="slash">1 / x</option>
            <option value="pageCn">第一页</option>
            <option value="cnPageTotal">第一页 共 x 页</option>
          </select>
        </div>
        <div class="pn-sec">
          <div class="pn-h">位置</div>
          <div class="pn-pos">
            <label v-for="p in [
              { v:'left', t:'左侧' }, { v:'center', t:'居中' }, { v:'right', t:'右侧' },
              { v:'mirrorOuter', t:'双面打印1' }, { v:'mirrorInner', t:'双面打印2' }]"
              :key="p.v" class="pn-pos-item" :class="{ on: ui.dialog.cfg.pageNumPos === p.v }">
              <input type="radio" v-model="ui.dialog.cfg.pageNumPos" :value="p.v">
              <span class="pn-ico"><i></i></span>
              <span class="pn-t">{{ p.t }}</span>
            </label>
          </div>
        </div>
        <div class="pn-sec">
          <div class="pn-h">应用范围</div>
          <label class="pn-radio"><input type="radio" v-model="ui.dialog.cfg.pageNumScope" value="all"><span>整篇文档</span></label>
          <label class="pn-radio"><input type="radio" v-model="ui.dialog.cfg.pageNumScope" value="fromHere"><span>本页及以后</span></label>
          <label class="pn-radio"><input type="radio" v-model="ui.dialog.cfg.pageNumScope" value="section"><span>本节</span></label>
        </div>
        <div class="pn-sec">
          <div class="pn-h">重设页码</div>
          <label class="pn-row"><span>页码编号设为：</span>
            <input type="number" min="1" max="9999" v-model.number="ui.dialog.cfg.pageNumStart" class="pn-num">
          </label>
        </div>
        <div class="pn-sec">
          <div class="pn-h">页面不同设置</div>
          <label class="pn-check"><input type="checkbox" v-model="ui.dialog.cfg.differentFirst"><span>首页不同</span></label>
          <label class="pn-check"><input type="checkbox" v-model="ui.dialog.cfg.differentOddEven"><span>奇偶页不同</span></label>
          <label class="pn-check pn-enable"><input type="checkbox" v-model="ui.dialog.cfg.enabled"><span>显示页码</span></label>
        </div>
      </div>

      <!-- 单行文本：页眉/页脚 -->
      <div v-else class="dialog-body">
        <input type="text" v-model="ui.dialog.value" @keydown.enter="confirmDialog">
      </div>

      <div class="dialog-actions">
        <button class="btn-ghost" @click="cancelDialog">取消</button>
        <button class="btn-primary" @click="confirmDialog">确定</button>
      </div>
    </div>

    <!-- 自定义行距「类型」下拉：复用工具栏 dd-panel 外观，Teleport 避免被弹窗裁切 -->
    <Teleport :to="portalTarget">
      <div v-if="typeOpen && ui.dialog?.kind === 'linespacing'" ref="typeMenuEl"
        class="dd-panel dialog-select-panel" :style="typeMenuStyle" data-panel="linespacing-type"
        role="listbox" @mousedown.stop @click.stop>
        <div v-for="opt in TYPE_OPTIONS" :key="opt.value" class="dd-item"
          :class="{ checked: ui.dialog.extra === opt.value }" role="option"
          @click.stop="pickType(opt)">
          <i class="ri-check-line check"></i>{{ opt.label }}
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useKwebEditor } from '../useKwebEditor.ts'
const { ui, confirmDialog, cancelDialog, portalTarget } = useKwebEditor()

const TYPE_OPTIONS = [
  { value: 'multiple', label: '倍数' },
  { value: 'exact', label: '固定值（磅）' },
]
const typeOpen = ref(false)
const typeBtnEl = ref(null)
const typeMenuEl = ref(null)
const typeMenuStyle = ref({ left: '0px', top: '0px', width: '140px' })
const isExact = computed(() => ui.dialog?.extra === 'exact')
const currentTypeLabel = computed(() =>
  TYPE_OPTIONS.find(o => o.value === ui.dialog?.extra)?.label || '倍数')

function placeTypeMenu(rect) {
  if (!rect) return
  const menuH = typeMenuEl.value?.offsetHeight || 84
  let top = rect.bottom + 5
  if (top + menuH > window.innerHeight - 10) top = Math.max(8, rect.top - menuH - 5)
  typeMenuStyle.value = {
    left: `${Math.round(rect.left)}px`,
    top: `${Math.round(top)}px`,
    width: `${Math.round(rect.width)}px`,
  }
}

async function toggleTypeMenu(e) {
  if (typeOpen.value) { typeOpen.value = false; return }
  placeTypeMenu(e.currentTarget.getBoundingClientRect())
  typeOpen.value = true
  await nextTick()
  placeTypeMenu(typeBtnEl.value?.getBoundingClientRect())
}

function pickType(opt) {
  if (ui.dialog?.extra !== opt.value) {
    // 切换类型时给出该类型的常用默认值，避免把 1.5 当磅值提交
    if (opt.value === 'exact' && ui.dialog.value === '1.5') ui.dialog.value = '28'
    if (opt.value === 'multiple' && ui.dialog.value === '28') ui.dialog.value = '1.5'
    ui.dialog.extra = opt.value
  }
  typeOpen.value = false
}

function onDocMouseDown(e) {
  if (!typeOpen.value) return
  if (typeBtnEl.value?.contains(e.target) || typeMenuEl.value?.contains(e.target)) return
  typeOpen.value = false
}
function onViewportChange() { if (typeOpen.value) placeTypeMenu(typeBtnEl.value?.getBoundingClientRect()) }
function onKeydown(e) {
  if (e.key === 'Escape' && typeOpen.value) { e.stopPropagation(); typeOpen.value = false }
}

onMounted(() => {
  document.addEventListener('mousedown', onDocMouseDown, true)
  document.addEventListener('keydown', onKeydown, true)
  window.addEventListener('resize', onViewportChange, true)
  window.addEventListener('scroll', onViewportChange, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocMouseDown, true)
  document.removeEventListener('keydown', onKeydown, true)
  window.removeEventListener('resize', onViewportChange, true)
  window.removeEventListener('scroll', onViewportChange, true)
})
watch(() => ui.dialog?.kind, () => { typeOpen.value = false })

const dialogTitle = computed(() => ({
  table: '插入表格', splitcell: '拆分单元格', imgsize: '图片大小', linespacing: '自定义行距', pagenum: '页码设置'
}[ui.dialog?.kind] || ''))
</script>
