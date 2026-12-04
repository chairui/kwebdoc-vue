<template>
  <div ref="toolbarEl" class="toolbar" id="toolbar" @mouseover="onToolbarMouseOver" @mouseout="onToolbarMouseOut" @mousedown.capture="onToolbarMouseDown">
    <!-- 窄屏折叠条：常用操作 + 字符样式 + 更多功能（菜单/插入收进「更多功能」） -->
    <div class="toolbar-compact">
      <button title="撤销 (Ctrl+Z)" :disabled="!ui.canUndo" @mousedown.prevent @click="runCmd('undo')"><i class="ri-arrow-go-back-line"></i></button>
      <button title="重做 (Ctrl+Y)" :disabled="!ui.canRedo" @mousedown.prevent @click="runCmd('redo')"><i class="ri-arrow-go-forward-line"></i></button>
      <button title="格式刷" @mousedown.prevent @click="runCmd('format-painter')"><i class="ri-brush-line"></i></button>
      <button title="清除格式" @mousedown.prevent @click="runCmd('clear-format')"><i class="ri-eraser-line"></i></button>
      <span class="tb-divider"></span>
      <button title="加粗 (Ctrl+B)" :class="{ active: ui.bold }" @mousedown.prevent @click="runCmd('bold')"><i class="ri-bold"></i></button>
      <button title="斜体 (Ctrl+I)" :class="{ active: ui.italic }" @mousedown.prevent @click="runCmd('italic')"><i class="ri-italic"></i></button>
      <button title="下划线 (Ctrl+U)" :class="{ active: ui.underline }" @mousedown.prevent @click="runCmd('underline')"><i class="ri-underline"></i></button>
      <button title="删除线" :class="{ active: ui.strike }" @mousedown.prevent @click="runCmd('strike')"><i class="ri-strikethrough"></i></button>
      <button class="compact-more" :class="{ on: moreOpen }" title="更多功能" @mousedown.prevent @click="toggleMore"><i class="ri-more-2-fill"></i></button>
    </div>

    <div ref="mainEl" class="toolbar-main" :class="{ open: moreOpen }">
    <!-- 撤销/重做 -->
    <div class="tgroup">
      <button title="撤销 (Ctrl+Z)" :disabled="!ui.canUndo" @mousedown.prevent @click="runCmd('undo')"><i class="ri-arrow-go-back-line"></i></button>
      <button title="重做 (Ctrl+Y)" :disabled="!ui.canRedo" @mousedown.prevent @click="runCmd('redo')"><i class="ri-arrow-go-forward-line"></i></button>
      <!-- 格式刷：单击一次 / 双击连续，按 Esc 退出（kdocs 风格） -->
      <button
        class="format-painter-btn"
        :class="{ active: ui.formatPainter }"
        title="格式刷(双击可连续使用，按【Esc】键退出)"
        data-testid="format-painter"
        @mousedown.prevent
        @click="onFormatPainterClick"
        @dblclick="onFormatPainterDblClick"
      ><i class="ri-brush-line"></i></button>
      <button class="clear-fmt-btn" title="清除格式(清除所选内容的所有格式，只留下纯文本)" @mousedown.prevent @click="runCmd('clear-format')"><i class="ri-eraser-line"></i></button>
    </div>

    <!-- 字体 / 字号 / 字符样式 -->
    <div class="tgroup">
      <!-- 字体下拉（固定宽度，超长字体名截断） -->
      <div class="dd">
        <button class="dd-btn font-btn" :class="{ on: isOpen('font') }" title="字体" @mousedown.prevent.stop="toggleOpen($event, 'font')">
          <span class="lab" :style="{ fontFamily: ui.fontName || null }">{{ fontLabel }}</span>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
      <!-- 字号下拉 -->
      <div class="dd">
        <button class="dd-btn size-btn" :class="{ on: isOpen('size') }" title="字号" @mousedown.prevent.stop="toggleOpen($event, 'size')">
          <span class="lab">{{ sizeLabel }}</span>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
      <button class="fs-step-btn" :title="`增大字号(${fsShortcut}])`" @mousedown.prevent @click="runCmd('fontsize-inc')">
        <svg class="fs-ico" viewBox="0 0 25 24" width="18" height="17" aria-hidden="true">
          <path v-for="(p, i) in KD_FONT_SIZE_INC" :key="i" v-bind="p" />
        </svg>
      </button>
      <button class="fs-step-btn" :title="`减小字号(${fsShortcut}[)`" @mousedown.prevent @click="runCmd('fontsize-dec')">
        <svg class="fs-ico" viewBox="0 0 25 24" width="18" height="17" aria-hidden="true">
          <path v-for="(p, i) in KD_FONT_SIZE_DEC" :key="i" v-bind="p" />
        </svg>
      </button>
      <span class="tb-divider"></span>
      <button title="加粗 (Ctrl+B)" :class="{ active: ui.bold }" @mousedown.prevent @click="runCmd('bold')"><i class="ri-bold"></i></button>
      <button title="斜体 (Ctrl+I)" :class="{ active: ui.italic }" @mousedown.prevent @click="runCmd('italic')"><i class="ri-italic"></i></button>
      <button title="下划线 (Ctrl+U)" :class="{ active: ui.underline }" @mousedown.prevent @click="runCmd('underline')"><i class="ri-underline"></i></button>
      <button title="删除线" :class="{ active: ui.strike }" @mousedown.prevent @click="runCmd('strike')"><i class="ri-strikethrough"></i></button>
      <!-- 上标/下标：kdocs 风格 A· 下拉 -->
      <div class="dd">
        <button class="dd-btn va-btn" :class="{ on: isOpen('va') || !!ui.vertAlign }" title="上标/下标" data-testid="va-entry" @mousedown.prevent.stop="toggleOpen($event, 'va')">
          <span class="va-ico">A<sup>˙</sup></span>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
    </div>

    <!-- 突出显示 / 字体颜色 / 标题 -->
    <div class="tgroup">
      <!-- 突出显示下拉 -->
      <div class="dd">
        <button class="dd-btn split" :class="{ on: isOpen('hl') }" title="突出显示" @mousedown.prevent.stop="toggleOpen($event, 'hl')">
          <span class="hl-ico" :style="{ borderBottomColor: ui.hl || 'transparent' }"><i class="ri-mark-pen-line"></i></span>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
      <!-- 字体颜色下拉 -->
      <div class="dd">
        <button class="dd-btn split" :class="{ on: isOpen('color') }" title="字体颜色" @mousedown.prevent.stop="toggleOpen($event, 'color')">
          <span class="color-ico" :style="{ color: ui.fontColor || '#000' }">A</span>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
      <!-- 标题下拉（固定宽度，避免切换标题时右侧按钮位移） -->
      <div class="dd">
        <button class="dd-btn heading-btn" :class="{ on: isOpen('heading') }" title="段落样式" @mousedown.prevent.stop="toggleOpen($event, 'heading')">
          <span class="lab">{{ headingLabel }}</span>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
    </div>

    <!-- 行距 / 对齐 / 缩进 -->
    <div class="tgroup">
      <!-- 项目符号：图标与预设预览取自 kdocs 内联 SVG -->
      <div class="dd">
        <button class="dd-btn split" :class="{ on: isOpen('bullet') || !!ui.bullet }" title="项目符号（点图标切换，点箭头选样式）" @mousedown.prevent.stop="toggleOpen($event, 'bullet')">
          <i class="ri-list-unordered bullet-toggle" @mousedown.prevent.stop="runCmd('bullet')"></i>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
      <!-- 编号：参考 kdocs 预设编号面板 -->
      <div class="dd">
        <button class="dd-btn split" :class="{ on: isOpen('numbering') || !!ui.numbering }" title="编号（点图标切换，点箭头选样式）" @mousedown.prevent.stop="toggleOpen($event, 'numbering')">
          <i class="ri-list-ordered numbering-toggle" @mousedown.prevent.stop="runCmd('numbering')"></i>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
      <!-- 行距下拉 -->
      <div class="dd">
        <button class="dd-btn split" :class="{ on: isOpen('spacing') }" title="行间距" @mousedown.prevent.stop="toggleOpen($event, 'spacing')">
          <i class="ri-line-height"></i>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
      <!-- 对齐方式：按 kdocs 收进一个下拉（图标 + 箭头），选中项打勾 -->
      <div class="dd">
        <button class="dd-btn split" :class="{ on: isOpen('align') }" title="对齐方式" @mousedown.prevent.stop="toggleOpen($event, 'align')">
          <i :class="alignIcon"></i>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
      <button title="增加缩进" @mousedown.prevent @click="runCmd('indent-inc')"><i class="ri-indent-increase"></i></button>
      <button title="减少缩进" @mousedown.prevent @click="runCmd('indent-dec')"><i class="ri-indent-decrease"></i></button>
    </div>

    <!-- 插入 -->
    <div class="tgroup">
      <button title="插入图片" @mousedown.prevent @click="runCmd('image')"><i class="ri-image-add-line"></i></button>
      <!-- 插入表格：网格下拉 -->
      <div class="dd">
        <button class="dd-btn split" :class="{ on: isOpen('table') }" title="插入表格" @mousedown.prevent.stop="toggleOpen($event, 'table')">
          <i class="ri-layout-grid-line"></i>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
      <!-- 查找替换：kdocs 样式，点放大镜展开「查找 / 替换」菜单（位于页面设置之前） -->
      <div class="dd">
        <button class="dd-btn split" :class="{ on: isOpen('findmenu') || ui.findOpen }" title="查找替换" data-testid="find-entry" @mousedown.prevent.stop="toggleOpen($event, 'findmenu')">
          <i class="ri-search-line" @mousedown.prevent.stop="runPageCmd('find')"></i>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
      <!-- 页面设置：分页 / 分节 / 页眉 / 页脚 / 纸张方向（原独立按钮与页码按钮已收拢至此） -->
      <div class="dd">
        <button class="dd-btn" :class="{ on: isOpen('pagesetup') || isOpen('page') }" title="页面设置" @mousedown.prevent.stop="toggleOpen($event, 'pagesetup')">
          <i class="ri-file-line"></i>
          <i class="ri-arrow-down-s-line arrow"></i>
        </button>
      </div>
    </div>

    <!-- 大纲按钮已移至左下角状态栏；缩放控件已移至右下角状态栏 -->
    </div>
  </div>

  <!-- ============ 浮动面板：Teleport 到 body，避免影响工具栏 flex 布局 ============ -->
  <Teleport :to="portalTarget">
    <!-- 查找替换入口菜单（kdocs：查找 ⌘F / 替换 ⌘H） -->
    <!-- 上标 / 下标（菜单项与 kdocs 一致：X² 上标、X₂ 下标） -->
    <div v-if="isOpen('va')" class="dd-panel va-panel" :style="panelStyle" data-panel="va">
      <div class="dd-item va-item" :class="{ checked: ui.vertAlign === 'super' }" data-testid="menu-superscript" @mousedown.prevent="runCmd('superscript'); close()">
        <span class="va-glyph">X<sup>2</sup></span><span>上标</span>
      </div>
      <div class="dd-item va-item" :class="{ checked: ui.vertAlign === 'sub' }" data-testid="menu-subscript" @mousedown.prevent="runCmd('subscript'); close()">
        <span class="va-glyph">X<sub>2</sub></span><span>下标</span>
      </div>
    </div>
    <div v-if="isOpen('findmenu')" class="dd-panel findmenu-panel" :style="panelStyle" data-panel="findmenu">
      <button class="findmenu-item" data-testid="menu-find" @click="runPageCmd('find')">
        <i class="ri-search-line"></i><span>查找</span><span class="shortcut">⌘F</span>
      </button>
      <button class="findmenu-item" data-testid="menu-replace" data-menu-id="replace" :disabled="!isMenuEnabled('replace')" @click="runPageCmd('replace')">
        <i class="ri-loop-left-line"></i><span>替换</span><span class="shortcut">⌘H</span>
      </button>
    </div>
      <!-- 字体下拉面板 -->
    <div v-if="isOpen('font')" class="dd-panel" :style="panelStyle" data-panel="font">
      <div class="dd-search"><input ref="fontSearchEl" v-model="fontQuery" placeholder="搜索" @mousedown.stop></div>
      <div v-if="recents.length" class="dd-sec">最近使用</div>
      <div
        v-for="f in recentFonts"
        :key="'r' + f.css"
        class="dd-item"
        :class="{ checked: ui.fontName === f.css }"
        :style="{ fontFamily: f.css }"
        :title="f.label"
        @mousedown.prevent="pickFont(f.css)"
      ><i class="ri-check-line check"></i><span class="lbl">{{ f.label }}</span></div>
      <div v-if="recents.length" class="dd-sep"></div>
      <div
        v-for="f in filteredFonts"
        :key="f.css"
        class="dd-item"
        :class="{ checked: ui.fontName === f.css }"
        :style="{ fontFamily: f.css }"
        :title="f.label"
        @mousedown.prevent="pickFont(f.css)"
      ><i class="ri-check-line check"></i><span class="lbl">{{ f.label }}</span></div>
      <div v-if="!filteredFonts.length" class="dd-empty">无匹配字体</div>
    </div>

    <!-- 字号 -->
    <div v-if="isOpen('size')" class="dd-panel size-panel" :style="panelStyle" data-panel="size">
      <div
        v-for="s in sizeOptions"
        :key="s[0]"
        class="dd-item"
        :class="{ checked: (ui.fontSize ?? DEFAULT_SIZE_PT) === s[1] }"
        @mousedown.prevent="pickSize(s[1])"
      ><i class="ri-check-line check"></i>{{ s[0] }}</div>
    </div>

    <!-- 标题 -->
    <div v-if="isOpen('heading')" class="dd-panel" :style="panelStyle" data-panel="heading">
      <div
        v-for="h in HEADINGS"
        :key="h.value"
        class="dd-item"
        :class="{ checked: ui.heading === h.value }"
        :style="h.style"
        @mousedown.prevent="runCmd('paraType', h.value); close()"
      ><i class="ri-check-line check"></i>{{ h.label }}</div>
    </div>

    <!-- 行距 -->
    <div v-if="isOpen('spacing')" class="dd-panel" :style="panelStyle" data-panel="spacing">
      <div
        v-for="v in SPACINGS"
        :key="v"
        class="dd-item"
        :class="{ checked: ui.lineSpacing === 'auto:' + v }"
        @mousedown.prevent="pickSpacing(v)"
      ><i class="ri-check-line check"></i>{{ v }}</div>
      <div class="dd-sep"></div>
      <div class="dd-item" @mousedown.prevent="openSpacingDialog()"><i class="ri-check-line check"></i>其他(M)…</div>
    </div>

    <!-- 对齐方式：4 项纯图标菜单，当前项蓝色打勾（kdocs） -->
    <div v-if="isOpen('align')" class="dd-panel align-panel" :style="panelStyle" data-panel="align">
      <div v-for="a in ALIGNS" :key="a.v" class="align-item" :class="{ checked: ui.align === a.v }"
        :title="a.label" @mousedown.prevent="pickAlign(a.v)">
        <i class="ri-check-line check"></i><i :class="a.icon" class="align-ico"></i>
      </div>
    </div>

    <!-- 项目符号预设：无 + kdocs 7 种（图标为 kdocs 原版 52×52 SVG） -->
    <div v-if="isOpen('bullet')" class="dd-panel bullet-panel" :style="panelStyle" data-panel="bullet">
      <div class="bullet-grid">
        <div class="bullet-card none" :class="{ on: !ui.bullet }" title="无" @mousedown.prevent="pickBullet(null)">无</div>
        <div v-for="(b, i) in BULLETS" :key="b.v" class="bullet-card" :class="{ on: ui.bullet === b.v }"
          :title="b.label" @mousedown.prevent="pickBullet(b.v)">
          <svg viewBox="0 0 52 52" width="52" height="52" aria-hidden="true">
            <path v-for="(p, j) in KD_BULLETS[i].paths" :key="j" :d="p.d" :fill="p.fill || 'none'"
              :fill-rule="p.fillRule || undefined" :clip-rule="p.clipRule || undefined"
              :stroke="p.stroke || 'none'" :stroke-width="p.strokeWidth || undefined"
              :stroke-linecap="p.strokeLinecap || undefined" :stroke-linejoin="p.strokeLinejoin || undefined"/>
          </svg>
        </div>
      </div>
    </div>

    <!-- kdocs 预设编号：无 + 10 种编号样式 + 自动编号开关 -->
    <div v-if="isOpen('numbering')" class="dd-panel numbering-panel" :style="panelStyle" data-panel="numbering">
      <div class="numbering-title">预设编号</div>
      <div class="numbering-grid">
        <div class="number-card none" :class="{ on: !ui.numbering }" title="无" @mousedown.prevent="pickNumbering(null)">无</div>
        <div v-for="s in NUMBERING_STYLES.filter(x => !x.internal)" :key="s.id" class="number-card" :class="{ on: ui.numbering === s.id }"
          :title="s.label" :data-style="s.id" @mousedown.prevent="pickNumbering(s.id)">
          <div class="number-sample">
            <div v-for="(p, i) in s.preview" :key="i" class="number-sample-row">
              <span>{{ p }}</span><i></i>
            </div>
          </div>
        </div>
      </div>
      <div class="numbering-auto" role="checkbox" :aria-checked="!!ui.autoNumbering"
        @mousedown.prevent.stop="runCmd('auto-numbering', !ui.autoNumbering)">
        <span class="numbering-check" :class="{ on: ui.autoNumbering }"><i v-if="ui.autoNumbering" class="ri-check-line"></i></span>
        <span>输入时应用自动编号</span>
      </div>
    </div>

    <!-- 字体颜色 -->
    <div v-if="isOpen('color')" class="dd-panel color-panel" :style="panelStyle" data-panel="color">
      <div class="dd-item auto-item" @mousedown.prevent="runCmd('color', null); close()">
        <span class="sw big" style="background:#000"></span>自动
      </div>
      <div class="color-grid">
        <template v-for="(row, ri) in themeRows" :key="'tr' + ri">
          <span
            v-for="(c, ci) in row"
            :key="ri + '-' + ci"
            class="sw"
            :class="{ on: (ui.fontColor || '#000').toUpperCase() === '#' + c }"
            :style="{ background: '#' + c }"
            :title="'#' + c"
            @mousedown.prevent="runCmd('color', '#' + c); close()"
          ></span>
        </template>
      </div>
      <div class="dd-sec">标准色</div>
      <div class="color-grid std">
        <span
          v-for="c in STD_COLORS"
          :key="c"
          class="sw"
          :class="{ on: (ui.fontColor || '').toUpperCase() === '#' + c }"
          :style="{ background: '#' + c }"
          :title="'#' + c"
          @mousedown.prevent="runCmd('color', '#' + c); close()"
        ></span>
      </div>
    </div>

    <!-- 突出显示 -->
    <div v-if="isOpen('hl')" class="dd-panel hl-panel" :style="panelStyle" data-panel="hl">
      <div class="dd-item" @mousedown.prevent="runCmd('hl', null); close()">
        <span class="hl-none-sw"></span>无
      </div>
      <div class="color-grid hl-grid">
        <span
          v-for="c in HL_COLORS"
          :key="c"
          class="sw"
          :class="{ on: (ui.hl || '').toUpperCase() === '#' + c }"
          :style="{ background: '#' + c }"
          :title="'#' + c"
          @mousedown.prevent="runCmd('hl', '#' + c); close()"
        ></span>
      </div>
    </div>

    <!-- 页面设置菜单：分页 / 分节 / 页眉 / 页脚 / 纸张方向 -->
    <div v-if="isOpen('pagesetup')" class="dd-panel pagesetup-panel" :style="panelStyle" data-panel="pagesetup" @mouseleave="hidePaperSubDelayed()">
      <div class="dd-item" @mousedown.prevent="runPageCmd('pagebreak')">
        <i class="ri-check-line check"></i>
        <svg class="pgi pgbr-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path v-for="(p, i) in KD_PAGE_BREAK" :key="i" :d="p.d" :fill="p.fill || 'none'"
            stroke="currentColor" vector-effect="non-scaling-stroke"
            :stroke-linecap="p.strokeLinecap || undefined" :stroke-linejoin="p.strokeLinejoin || undefined"/>
        </svg>分页
      </div>
      <div class="dd-item" @mousedown.prevent="runPageCmd('sectbreak')">
        <i class="ri-check-line check"></i>
        <svg class="pgi sectbr-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path v-for="(p, i) in KD_SECTION_BREAK" :key="i" :d="p.d" :fill="p.fill || 'none'"
            stroke="currentColor" vector-effect="non-scaling-stroke"
            :stroke-linecap="p.strokeLinecap || undefined" :stroke-linejoin="p.strokeLinejoin || undefined"/>
        </svg>分节
      </div>
      <div class="dd-sep"></div>
      <div class="dd-item" @mousedown.prevent="runPageCmd('hf-header')">
        <i class="ri-check-line check"></i><i class="ri-layout-top-line pgi"></i>页眉
      </div>
      <div class="dd-item" @mousedown.prevent="runPageCmd('hf-footer')">
        <i class="ri-check-line check"></i><i class="ri-layout-bottom-line pgi"></i>页脚
      </div>
      <div class="dd-sep"></div>
      <div class="dd-item paper-entry" :class="{ 'sub-on': paperSub }"
        @mouseenter="showPaperSub($event)" @mouseleave="hidePaperSubDelayed()"
        @mousedown.prevent.stop="togglePaperSub($event)">
        <i class="ri-check-line check"></i><i class="ri-file-line pgi"></i>
        <span class="paper-current">{{ paperLabel }}<i class="ri-arrow-down-s-line"></i></span>
      </div>
    </div>

    <!-- 纸张方向详情：方向 / 纸张大小 / 应用范围（鼠标悬停「纸张方向」浮出，主菜单保持可见） -->
    <div v-if="isOpen('pagesetup') && paperSub" class="dd-panel page-panel" :style="subPanelStyle"
      data-panel="page" @mouseenter="cancelHidePaperSub()" @mouseleave="hidePaperSubDelayed()">
      <div class="dd-sec">纸张方向</div>
      <div class="dd-item" :class="{ checked: ui.pageOrient === 'portrait' }" @mousedown.prevent="pickOrient('portrait')">
        <i class="ri-check-line check"></i><i class="ri-file-line pgi"></i>纵向
      </div>
      <div class="dd-item" :class="{ checked: ui.pageOrient === 'landscape' }" @mousedown.prevent="pickOrient('landscape')">
        <i class="ri-check-line check"></i><i class="ri-file-shield-2-line pgi"></i>横向
      </div>
      <div class="dd-sep"></div>
      <div class="dd-sec">纸张大小</div>
      <div
        v-for="s in PAGE_SIZES"
        :key="s"
        class="dd-item"
        :class="{ checked: ui.pageSizeName === s }"
        @mousedown.prevent="pickPaper(s)"
      ><i class="ri-check-line check"></i>{{ s }}</div>
      <div class="dd-sep"></div>
      <div class="dd-sec">应用范围</div>
      <div class="dd-item" :class="{ checked: ui.pageScope === 'section' }" @mousedown.prevent="pickScope('section')">
        <i class="ri-check-line check"></i>本节
      </div>
      <div class="dd-item" :class="{ checked: ui.pageScope === 'all' }" @mousedown.prevent="pickScope('all')">
        <i class="ri-check-line check"></i>整篇文档
      </div>
    </div>

    <!-- 插入表格网格 -->
    <div v-if="isOpen('table')" class="dd-panel table-panel" :style="panelStyle" data-panel="table" @mouseleave="gridHover = null">
      <div class="table-grid-label">{{ gridHover ? `${gridHover.c + 1}x${gridHover.r + 1} 表格` : '插入表格' }}</div>
      <div class="table-grid">
        <template v-for="r in GRID_ROWS" :key="'gr' + r">
          <span
            v-for="c in GRID_COLS"
            :key="r + '-' + c"
            class="tg-cell"
            :class="{ on: gridHover && r <= gridHover.r + 1 && c <= gridHover.c + 1 }"
            @mouseenter="gridHover = { r: r - 1, c: c - 1 }"
            @mousedown.prevent="pickTable(r - 1, c - 1)"
          ></span>
        </template>
      </div>
    </div>
  </Teleport>

  <!-- kdocs 风格按钮悬停提示：Teleport 到 body，彻底脱离工具栏 flex 布局，避免菜单位移 -->
  <Teleport :to="portalTarget">
    <div v-if="tip.show" class="toolbar-tip" :style="tipStyle" role="tooltip">{{ tip.text }}</div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { KD_BULLETS, KD_PAGE_BREAK, KD_SECTION_BREAK, KD_FONT_SIZE_INC, KD_FONT_SIZE_DEC } from '@kwebdoc/core'
import { NUMBERING_STYLES } from '@kwebdoc/core'
import { useKwebEditor } from '../useKwebEditor.ts'
const { ui, runCmd, pushFontRecent, getFontRecents, portalTarget, isMenuEnabled } = useKwebEditor()
// 颜色色板与页眉/页脚分割线颜色共用 src/colorPalette.js
import { themeRows, STD_COLORS } from '@kwebdoc/core'

// ---------- 下拉面板框架 ----------
const open = ref(null)          // 当前打开的面板 id
const pos = ref({ left: 0, top: 0 })
const PANEL_W = { font: 280, size: 160, heading: 200, spacing: 160, color: 292, hl: 156, table: 252, page: 210, pagesetup: 168, bullet: 392, numbering: 392, findmenu: 176, align: 112, va: 140 }
const isOpen = (id) => open.value === id
const panelStyle = computed(() => ({ left: pos.value.left + 'px', top: pos.value.top + 'px' }))

// ---------- 窄屏折叠条 ----------
const toolbarEl = ref(null)
const mainEl = ref(null)
const moreOpen = ref(false)
function closeCompact() { moreOpen.value = false }
function toggleMore() { const v = !moreOpen.value; closeCompact(); moreOpen.value = v }

// ---------- kdocs 风格按钮悬停提示 ----------
const tip = ref({ show: false, text: '', left: 0, top: 0, arrow: 0 })
const tipStyle = computed(() => ({
  left: tip.value.left + 'px',
  top: tip.value.top + 'px',
  '--tip-arrow-left': tip.value.arrow + 'px',
}))
// 格式刷：单击=一次性，双击=连续模式。浏览器双击会先发两次 click，
// 故 click 延迟到 dblclick 窗口之后执行，dblclick 到达则取消单击分支。
let fpClickTimer = null
function onFormatPainterClick() {
  clearTimeout(fpClickTimer)
  fpClickTimer = setTimeout(() => {
    fpClickTimer = null
    runCmd('format-painter')
  }, 260)
}
function onFormatPainterDblClick() {
  clearTimeout(fpClickTimer)
  fpClickTimer = null
  runCmd('format-painter', { continuous: true })
}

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
function onToolbarMouseOver(e) {
  const btn = e.target.closest('button')
  if (!btn || !e.currentTarget.contains(btn) || btn.closest('.dd-panel')) return
  if (btn === tipBtn || (e.relatedTarget && btn.contains(e.relatedTarget))) return
  restoreTipTitle(tipBtn)
  const text = btn.getAttribute('title') || ''
  if (!text) { tipBtn = null; tip.value.show = false; return }
  tipBtn = btn
  btn.dataset.tipText = text
  btn.removeAttribute('title') // 避免浏览器原生 tooltip 与自定义浮层重复
  const r = btn.getBoundingClientRect()
  clearTimeout(tipTimer)
  tip.value.show = false
  tipTimer = setTimeout(() => {
    if (tipBtn !== btn) return
    tip.value = { show: true, text, left: 0, top: r.bottom + 8, arrow: 0 }
    nextTick(() => {
      if (tipBtn !== btn) return
      const el = document.querySelector('.toolbar-tip')
      const w = el ? el.offsetWidth : Math.max(80, text.length * 14)
      const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8))
      tip.value = { show: true, text, left, top: r.bottom + 8, arrow: r.left + r.width / 2 - left }
    })
  }, 300)
}
function onToolbarMouseOut(e) {
  if (!tipBtn) return
  const btn = e.target.closest('button') || tipBtn
  if (btn === tipBtn && e.relatedTarget && btn.contains(e.relatedTarget)) return
  hideTip()
}
function onToolbarMouseDown() { hideTip() }

// 纸张方向下级菜单：相对触发行右浮出，不替换主菜单
const paperSub = ref(false)
const subPos = ref({ left: 0, top: 0 })
const subPanelStyle = computed(() => ({ left: subPos.value.left + 'px', top: subPos.value.top + 'px' }))
let paperSubTimer = null

function toggleOpen(ev, id) {
  if (open.value === id) { close(); return }
  const r = ev.currentTarget.getBoundingClientRect()
  pos.value = { left: Math.min(r.left, window.innerWidth - (PANEL_W[id] || 220) - 8), top: r.bottom + 4 }
  open.value = id
  if (id === 'font') { recents.value = getFontRecents(); fontQuery.value = '' }
}
function close() { open.value = null; paperSub.value = false; clearTimeout(paperSubTimer) }
function onDocDown(e) {
  if (e.target.closest('.dd') || e.target.closest('.dd-panel')) return
  if (e.target.closest('.compact-pop, .compact-menu-btn, .compact-insert-btn, .compact-more')) return
  if (e.target.closest('.toolbar-main.open')) return
  closeCompact()
  close()
}

// ---------- 纸张方向：悬停浮出下级菜单 ----------
function placePaperSub(entryEl, realWidth) {
  if (!entryEl) return
  const r = entryEl.getBoundingClientRect()
  const root = document.querySelector('.dd-panel[data-panel="pagesetup"]')?.getBoundingClientRect()
  const subEl = document.querySelector('.dd-panel[data-panel="page"]')
  // 面板实际宽度由内容决定（min-width 180），渲染后用真实宽度贴合主菜单边缘
  const w = realWidth || subEl?.getBoundingClientRect().width || PANEL_W.page
  // 右侧放不下时翻到主菜单左侧，避免遮挡菜单项（工具栏常贴近窗口右缘）
  const right = r.right + 2
  const left = right + w <= window.innerWidth - 8
    ? right
    : Math.max(8, (root ? root.left : r.left) - w - 2)
  subPos.value = {
    left,
    top: Math.max(4, Math.min(r.top - 8, window.innerHeight - 300)),
  }
}
function showPaperSub(ev) {
  clearTimeout(paperSubTimer)
  const entryEl = ev.currentTarget || ev.target
  placePaperSub(entryEl)
  paperSub.value = true
  nextTick(() => {
    if (!paperSub.value) return
    const subEl = document.querySelector('.dd-panel[data-panel="page"]')
    if (subEl) placePaperSub(entryEl, subEl.getBoundingClientRect().width)
  })
}
function togglePaperSub(ev) { paperSub.value ? close() : showPaperSub(ev) }
function hidePaperSubDelayed() {
  clearTimeout(paperSubTimer)
  paperSubTimer = setTimeout(() => { paperSub.value = false }, 180)
}
function cancelHidePaperSub() { clearTimeout(paperSubTimer) }
const paperLabel = computed(() =>
  `${ui.pageSizeName || 'A4'} · ${ui.pageOrient === 'landscape' ? '横向' : '纵向'}`)
function onWindowResize() {
  hideTip()
  if (window.innerWidth > 1100) closeCompact()
}
onMounted(() => {
  document.addEventListener('mousedown', onDocDown)
  window.addEventListener('scroll', hideTip, true)
  window.addEventListener('resize', onWindowResize)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocDown)
  window.removeEventListener('scroll', hideTip, true)
  window.removeEventListener('resize', onWindowResize)
  hideTip()
})

// ---------- 字体 ----------
const FONTS = [
  { label: '仿宋', css: '仿宋, FangSong, STFangsong, serif' },
  { label: '黑体', css: '黑体, SimHei, sans-serif' },
  { label: '楷体', css: '楷体, KaiTi, STKaiti, serif' },
  { label: '宋体', css: '宋体, SimSun, serif' },
  { label: '微软雅黑', css: "'Microsoft YaHei', 微软雅黑, sans-serif" },
  { label: 'Arial', css: 'Arial, Helvetica, sans-serif' },
  { label: 'Calibri', css: 'Calibri, sans-serif' },
  { label: 'Times New Roman', css: "'Times New Roman', Times, serif" },
]
const fontQuery = ref('')
const recents = ref([])
const fontSearchEl = ref(null)
const filteredFonts = computed(() => {
  const q = fontQuery.value.trim().toLowerCase()
  if (!q) return FONTS
  return FONTS.filter(f => f.label.toLowerCase().includes(q) || f.css.toLowerCase().includes(q))
})
const recentFonts = computed(() => {
  if (!recents.value.length) return []
  const q = fontQuery.value.trim().toLowerCase()
  return recents.value
    .map(css => FONTS.find(f => f.css === css) || { label: String(css).split(',')[0].replace(/'/g, ''), css })
    .filter(f => !q || f.label.toLowerCase().includes(q))
})
const fontLabel = computed(() => {
  if (!ui.fontName) return '宋体'
  const hit = FONTS.find(f => f.css === ui.fontName)
  return hit ? hit.label : String(ui.fontName).split(',')[0].replace(/'/g, '')
})
function pickFont(css) { runCmd('font', css); recents.value = getFontRecents(); close() }
// 页眉/页脚就地编辑态下不要自动 focus 搜索框：会抢走 contenteditable 的选区，
// 导致「选中文字后点字体」时选区丢失、格式无处可落（kdocs 编辑域不会这样）
watch(() => open.value === 'font', (v) => {
  if (v && !ui.hfEditing) setTimeout(() => fontSearchEl.value && fontSearchEl.value.focus(), 0)
})

// ---------- 字号 ----------
const SIZES = [
  ['初号', 42], ['小初', 36], ['一号', 26], ['小一', 24], ['二号', 22], ['小二', 18],
  ['三号', 16], ['小三', 15], ['四号', 14], ['小四', 12], ['五号', 10.5], ['小五', 9],
  ['六号', 7.5], ['小六', 6.5],
]
// 光标处字号可能不在中文字号阶梯内（DOCX 常见的 13pt / 11pt / 20pt 等）。
// kdocs 字号框会直接回显该磅值；这里把它作为一个额外选项按大小插入列表并勾选，
// 保证「点击光标 → 打开字号下拉」总能还原出光标处的字体大小选项。
const sizeOptions = computed(() => {
  const v = ui.fontSize
  if (v == null || SIZES.some(s => s[1] === v)) return SIZES
  const extra = [String(v), v]
  const idx = SIZES.findIndex(s => s[1] < v)
  const list = SIZES.slice()
  list.splice(idx < 0 ? list.length : idx, 0, extra)
  return list
})
// 空白文档 run.size=null 时，kdocs 字号框回显默认「五号」（10.5pt）而非占位符。
// 状态里 fontSize 仍保持 null（不改写 number|null 语义），只在呈现层回填默认值。
// 与 core layout.ts BASE_SIZE / editor.ts DEF_PT 一致。
const DEFAULT_SIZE_PT = 10.5
const sizeLabel = computed(() => {
  if (ui.fontSize == null) return '五号'
  const hit = SIZES.find(s => s[1] === ui.fontSize)
  return hit ? hit[0] : String(ui.fontSize)
})
function pickSize(pt) { runCmd('size', String(pt)); close() }
const fsShortcut = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl+'

// ---------- 标题 ----------
const HEADINGS = [
  { value: 'p', label: '正文', style: {} },
  { value: 'heading1', label: '标题 1', style: { fontSize: '17px', fontWeight: 600 } },
  { value: 'heading2', label: '标题 2', style: { fontSize: '15.5px', fontWeight: 600 } },
  { value: 'heading3', label: '标题 3', style: { fontSize: '14px', fontWeight: 600 } },
  { value: 'heading4', label: '标题 4', style: { fontSize: '13px', fontWeight: 600 } },
  { value: 'heading5', label: '标题 5', style: { fontSize: '12.5px', fontWeight: 600 } },
]
const headingLabel = computed(() => {
  const hit = HEADINGS.find(h => h.value === ui.heading)
  return hit ? hit.label : '正文'
})

// ---------- 项目符号（kdocs 7 种预设 + 无） ----------
const BULLETS = [
  { v: 'disc', label: '带填充效果的大圆项目符号' },
  { v: 'arrow', label: '箭头项目符号' },
  { v: 'check', label: '选中标记项目符号' },
  { v: 'diamond', label: '带填充效果的钻石菱形项目符号' },
  { v: 'square', label: '带填充效果的大方形项目符号' },
  { v: 'diamondOutline', label: '空心菱形项目符号' },
  { v: 'diamondDot', label: '带点菱形项目符号' },
]
function pickBullet(v) { runCmd('bullet', v); close() }
function pickNumbering(v) { runCmd('numbering', v); close() }

// ---------- 对齐方式（kdocs 风格单一下拉） ----------
const ALIGNS = [
  { v: 'left', label: '左对齐', icon: 'ri-align-left' },
  { v: 'center', label: '居中', icon: 'ri-align-center' },
  { v: 'right', label: '右对齐', icon: 'ri-align-right' },
  { v: 'justify', label: '两端对齐', icon: 'ri-align-justify' },
]
const alignIcon = computed(() => ALIGNS.find(a => a.v === ui.align)?.icon || 'ri-align-left')
function pickAlign(v) { runCmd('align-' + v); close() }

// ---------- 行距 ----------
const SPACINGS = [1, 1.25, 1.5, 1.75, 2, 2.5, 3]
function pickSpacing(v) { runCmd('lineSpacing', 'auto:' + v); close() }
function openSpacingDialog() { close(); runCmd('linespacing-dialog') }

// ---------- 颜色 ----------

// ---------- 插入表格网格 ----------
const GRID_COLS = 10
const GRID_ROWS = 8
const gridHover = ref(null)
function pickTable(r, c) { gridHover.value = null; close(); runCmd('insert-table', (r + 1) + ',' + (c + 1)) }

// ---------- 页面设置 ----------
const PAGE_SIZES = ['A4', 'A3', 'A5', 'B5', 'Letter']
// 主菜单命令入口：先关面板再执行，避免命令触发的重绘把面板留在错误锚点
function runPageCmd(cmd) { close(); runCmd(cmd); }
function pickOrient(o) { runCmd('page-orient', o); close() }
function pickPaper(s) { runCmd('page-size', s); close() }
function pickScope(s) { runCmd('page-scope', s); close() }

// ---------- 突出显示 ----------
const HL_COLORS = [
  'FFFF00', '00FF00', '00FFFF', 'FF00FF', '0000FF',
  'FF0000', '000080', '008080', '008000', '800080',
  '800000', '808000', '808080', 'C0C0C0', '000000',
]
</script>
