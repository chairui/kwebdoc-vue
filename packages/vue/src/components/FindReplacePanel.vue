<template>
  <div v-if="ui.findOpen" class="find-panel" data-testid="find-panel">
    <!-- Tab + 关闭 -->
    <div class="fp-head">
      <div class="fp-tabs">
        <button class="fp-tab" :class="{ on: ui.findTab === 'find' }" data-testid="tab-find" @click="setFindTab('find')">查找</button>
        <button v-if="!ui.readOnly" class="fp-tab" :class="{ on: ui.findTab === 'replace' }" data-testid="tab-replace" @click="setFindTab('replace')">替换</button>
      </div>
      <button class="fp-close" title="关闭 (Esc)" data-testid="find-close" @click="closeFind()"><i class="ri-close-line"></i></button>
    </div>

    <!-- 查找 / 替换表单 -->
    <div class="fp-form">
      <div class="fp-field">
        <label>查找</label>
        <input ref="queryEl" v-model="ui.findQuery" data-testid="find-input" placeholder="输入查找内容"
               @input="onQueryInput" @keydown.enter.prevent="onEnter($event)" @keydown.esc.prevent="closeFind()">
      </div>
      <div v-if="ui.findTab === 'replace' && !ui.readOnly" class="fp-field">
        <label>替换为</label>
        <input v-model="ui.findReplace" data-testid="replace-input" placeholder="输入替换内容"
               @keydown.enter.prevent="replaceCurrent()" @keydown.esc.prevent="closeFind()">
      </div>

      <div class="fp-options">
        <label><input type="checkbox" data-testid="opt-case" :checked="ui.findOptions.caseSensitive" @change="setFindOption('caseSensitive', $event.target.checked)">区分大小写</label>
        <label><input type="checkbox" data-testid="opt-word" :checked="ui.findOptions.wholeWord" @change="setFindOption('wholeWord', $event.target.checked)">全字匹配</label>
        <label><input type="checkbox" data-testid="opt-wildcard" :checked="ui.findOptions.wildcard" @change="setFindOption('wildcard', $event.target.checked)">使用通配符</label>
        <label><input type="checkbox" data-testid="opt-width" :checked="ui.findOptions.ignoreWidth" @change="setFindOption('ignoreWidth', $event.target.checked)">忽略全/半角</label>
      </div>
    </div>

    <!-- 操作行 -->
    <div class="fp-actions">
      <button class="fp-nav" title="上一个 (Shift+Enter)" data-testid="find-prev" :disabled="!count" @click="nextMatch(-1)"><i class="ri-arrow-left-s-line"></i></button>
      <button class="fp-nav" title="下一个 (Enter)" data-testid="find-next" :disabled="!count" @click="nextMatch(1)"><i class="ri-arrow-right-s-line"></i></button>
      <template v-if="ui.findTab === 'replace' && !ui.readOnly">
        <div class="fp-split">
          <button class="fp-action" data-testid="replace-one" :disabled="!count" @click="replaceCurrent()">替换</button>
          <button class="fp-caret" title="更多替换操作" @click="allMenu = !allMenu"><i class="ri-arrow-down-s-line"></i></button>
          <div v-if="allMenu" class="fp-menu">
            <button @click="allMenu = false; replaceAll()">全部替换</button>
            <button @click="allMenu = false; replaceCurrent()">替换当前项</button>
          </div>
        </div>
        <button class="fp-action" data-testid="replace-all" :disabled="!count" @click="replaceAll()">全部替换</button>
      </template>
      <button class="fp-findall" data-testid="find-all" :disabled="!ui.findQuery" @click="runFind()">查找全部</button>
    </div>

    <!-- 命中计数 / 精确查找 -->
    <div class="fp-sub">
      <button class="fp-count" data-testid="find-count" @click="showResults = !showResults">
        找到 <b>{{ count }}</b> 个匹配项
        <i class="ri-arrow-up-s-line" :class="{ fold: !showResults }"></i>
      </button>
      <div class="fp-mode">
        <button :class="{ on: ui.findMode === 'exact' }" data-testid="mode-exact" @click="setFindMode('exact')">精确查找</button>
      </div>
    </div>

    <!-- 结果列表 / 空状态 -->
    <div v-if="showResults" class="fp-results" data-testid="find-results">
      <template v-if="count">
        <button v-for="(m, i) in ui.findMatches" :key="i" class="fp-result"
                :class="{ on: i === ui.findIndex }" data-testid="find-result" @click="gotoMatch(i)">
          <span class="fp-idx">{{ i + 1 }}</span>
          <span class="fp-text"><span>{{ m.preview.before }}</span><mark>{{ m.preview.hit }}</mark><span>{{ m.preview.after }}</span></span>
        </button>
      </template>
      <div v-else class="fp-empty">
        <div class="fp-empty-ico"><i class="ri-file-list-3-line"></i></div>
        <p>请先输入查找/替换内容</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { useKwebEditor } from '../useKwebEditor.ts'
const {
  ui, closeFind, setFindTab, setFindOption, setFindMode, runFind,
  gotoMatch, nextMatch, replaceCurrent, replaceAll,
} = useKwebEditor()

const queryEl = ref(null)
const showResults = ref(true)
const allMenu = ref(false)
const count = computed(() => ui.findMatches.length)

function onQueryInput() { runFind() }
function onEnter(e) { nextMatch(e.shiftKey ? -1 : 1) }

watch(() => ui.findOpen, (v) => {
  if (v) nextTick(() => queryEl.value && queryEl.value.focus())
})
watch(() => ui.readOnly, (readOnly) => {
  if (readOnly && ui.findTab === 'replace') setFindTab('find')
})
</script>
