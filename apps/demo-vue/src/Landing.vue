<template>
  <div class="kw-landing">
    <header class="kw-topbar">
      <div class="kw-wrap">
        <a class="kw-brand" href="#/">
          <span class="kw-logo">K</span>
          <span>kwebdoc</span>
        </a>
        <nav class="kw-nav">
          <a href="#features">{{ t.navFeatures }}</a>
          <a href="#sample">{{ t.navSample }}</a>
          <a href="#arch">{{ t.navArch }}</a>
          <a href="#roadmap">{{ t.navRoadmap }}</a>
        </nav>
        <div class="kw-lang" role="group" :aria-label="t.langLabel">
          <button type="button" :aria-pressed="lang === 'zh'" @click="setLang('zh')">中文</button>
          <button type="button" :aria-pressed="lang === 'en'" @click="setLang('en')">EN</button>
        </div>
        <div class="kw-nav-external">
          <a :href="GITHUB_URL" target="_blank" rel="noopener noreferrer">
            <svg class="kw-icon kw-icon-github" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>
            <span>GitHub</span>
          </a>
          <a :href="NPM_URL" target="_blank" rel="noopener noreferrer">
            <span class="kw-icon kw-icon-npm" aria-hidden="true">npm</span>
            <span>npmjs</span>
          </a>
        </div>
      </div>
    </header>

    <main>
      <section class="kw-hero">
        <div class="kw-wrap kw-hero-grid">
          <div class="kw-hero-copy">
            <div class="kw-badge"><span class="kw-badge-dot"></span>{{ t.heroBadge }}</div>
            <h1>{{ t.heroTitleLead }}<br><em>{{ t.heroTitleEm }}</em></h1>
            <p>{{ t.heroDesc }}</p>
            <div class="kw-cta-row">
              <a class="kw-btn kw-btn-primary" href="#/editor">{{ t.heroCtaPrimary }} <span>→</span></a>
              <a class="kw-btn kw-btn-ghost" href="#sample">{{ t.heroCtaSecondary }}</a>
            </div>
            <div class="kw-trust">
              <span>TypeScript</span><span>Vue 3</span><span>React</span><span>Vite 8</span><span>MIT</span>
            </div>
          </div>

          <div class="kw-hero-visual" :aria-label="t.heroVisualLabel">
            <div class="kw-browser">
              <div class="kw-browser-bar">
                <span class="kw-dot"></span><span class="kw-dot"></span><span class="kw-dot"></span>
                <span class="kw-url">kwebdoc · /editor</span>
              </div>
              <div class="kw-editor-mock">
                <div class="kw-mock-toolbar">
                  <span class="kw-tool-icon">↶</span><span class="kw-tool-icon">↷</span>
                  <span class="kw-tool-sep"></span>
                  <span class="kw-tool-icon">B</span><span class="kw-tool-icon">I</span><span class="kw-tool-icon is-active">U</span>
                  <span class="kw-tool-icon">S</span><span class="kw-tool-icon" style="color:#e5484d">A</span>
                  <span class="kw-tool-sep"></span>
                  <span class="kw-tool-icon">☰</span><span class="kw-tool-icon">▦</span><span class="kw-tool-icon">⌕</span>
                </div>
                <div class="kw-mock-stage">
                  <div class="kw-mock-page">
                    <h3>Demonstration of DOCX support</h3>
                    <p>This document demonstrates the ability to convert the various typographic features in a Word document.</p>
                    <h4>Inline formatting</h4>
                    <p>
                      Here is some <b>bold</b>, <i>italic</i>, underlined and struck out text.
                      Now we see some <span class="kw-red">red</span>, <span class="kw-green">green</span> and
                      <span class="kw-blue">blue</span> text. Some text with a <span class="kw-hl">yellow highlight</span>.
                    </p>
                    <table class="kw-mini-table">
                      <thead><tr><th>ITEM</th><th>NEEDED</th></tr></thead>
                      <tbody><tr><td>Books</td><td>1</td></tr><tr><td>Pens</td><td>3</td></tr></tbody>
                    </table>
                    <h4>Tables</h4>
                    <p>Tables in Word can vary from the extremely simple to the extremely complex.</p>
                  </div>
                  <div class="kw-float-card kw-float-table">
                    <div class="kw-float-title">{{ t.heroFloatTitle }}</div>
                    <div class="kw-grid-insert">
                      <i v-for="n in 18" :key="n" :class="{ 'is-on': n <= 8 }"></i>
                    </div>
                    <div class="kw-float-row"><span>{{ t.heroFloatCells }}</span><b>{{ t.heroFloatConfirm }}</b></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="kw-strip">
        <div class="kw-wrap">
          <div v-for="stat in t.stats" :key="stat.value" class="kw-stat">
            <strong>{{ stat.value }}</strong><span>{{ stat.label }}</span>
          </div>
        </div>
      </section>

      <section id="features" class="kw-section">
        <div class="kw-wrap">
          <div class="kw-section-head">
            <div class="kw-kicker">{{ t.featuresKicker }}</div>
            <h2>{{ t.featuresTitle }}</h2>
            <p>{{ t.featuresDescLead }}<code>sample.docx</code>{{ t.featuresDescTail }}</p>
          </div>

          <div class="kw-feature-grid">
            <article v-for="(feature, i) in t.features" :key="feature.title" class="kw-feature-card">
              <div class="kw-visual">
                <img :src="FEATURE_IMAGES[i]" :alt="feature.alt" />
              </div>
              <h3>{{ feature.title }}</h3>
              <p>{{ feature.desc }}</p>
            </article>
          </div>
        </div>
      </section>

      <section id="sample" class="kw-section kw-sample">
        <div class="kw-wrap kw-sample-grid">
          <div class="kw-sample-copy">
            <div class="kw-kicker">{{ t.sampleKicker }}</div>
            <h2>{{ t.sampleTitle }}</h2>
            <p>{{ t.sampleDescLead }}<code>sample.docx</code>{{ t.sampleDescTail }}</p>
            <p class="kw-sample-source">{{ t.sampleSource }}<a href="https://calibre-ebook.com/downloads/demos/demo.docx" target="_blank" rel="noopener noreferrer">calibre-ebook.com/downloads/demos/demo.docx</a></p>
            <div class="kw-sample-list">
              <span v-for="tag in t.sampleTags" :key="tag">{{ tag }}</span>
            </div>
            <div class="kw-cta-row">
              <a class="kw-btn kw-btn-primary" href="#/editor?sample=1">{{ t.sampleOpen }} <span>→</span></a>
              <a class="kw-btn kw-btn-ghost" :href="readOnlyHref">{{ t.sampleDownload }}</a>
            </div>
          </div>

          <div class="kw-sample-preview">
            <span class="kw-doc-tag">{{ t.sampleDocTag }}</span>
            <div class="kw-paper">
              <h3>Demonstration of DOCX support</h3>
              <p>This document demonstrates the ability to convert the various typographic features in a Microsoft Word document.</p>
              <h4>Text Formatting</h4>
              <p>Here is some <b>bold</b>, <i>italic</i>, <span class="kw-red">red</span>, <span class="kw-green">green</span> and <span class="kw-blue">blue</span> text.</p>
              <table class="kw-mini-table">
                <thead><tr><th>ITEM</th><th>NEEDED</th></tr></thead>
                <tbody><tr><td>Books</td><td>1</td></tr><tr><td>Pens</td><td>3</td></tr><tr><td>Notebooks</td><td>2</td></tr></tbody>
              </table>
              <h4>Tables</h4>
              <p>Tables in Word can vary from the extremely simple to the extremely complex.</p>
              <h4>Lists</h4>
              <p>Bulleted List · Numbered List · Multi-level Lists</p>
            </div>
          </div>
        </div>
      </section>

      <section id="arch" class="kw-section kw-arch">
        <div class="kw-wrap">
          <div class="kw-section-head">
            <div class="kw-kicker">{{ t.archKicker }}</div>
            <h2>{{ t.archTitle }}</h2>
            <p>{{ t.archDesc }}</p>
          </div>
          <div class="kw-arch-grid">
            <div v-for="(card, i) in t.archCards" :key="card.tag" class="kw-arch-card">
              <div class="kw-arch-icon">{{ card.tag }}</div>
              <h3>{{ ARCH_NAMES[i] }}</h3>
              <p>{{ card.desc }}</p>
            </div>
          </div>
          <div class="kw-arch-note">{{ t.archNote }}</div>
        </div>
      </section>

      <section id="roadmap" class="kw-section kw-roadmap">
        <div class="kw-wrap">
          <div class="kw-section-head">
            <div class="kw-kicker">{{ t.roadmapKicker }}</div>
            <h2>{{ t.roadmapTitle }}</h2>
            <p>{{ t.roadmapDesc }}</p>
          </div>
          <div class="kw-roadmap-grid">
            <article v-for="card in t.roadmapCards" :key="card.tag" class="kw-arch-card">
              <div class="kw-arch-icon">{{ card.tag }}</div>
              <h3>{{ card.title }}</h3>
              <p>{{ card.desc }}</p>
            </article>
          </div>
          <div class="kw-arch-note">{{ t.roadmapNote }}</div>
        </div>
      </section>

      <section class="kw-final">
        <div class="kw-wrap">
          <h2>{{ t.finalTitle }}</h2>
          <p>{{ t.finalDesc }}</p>
          <a class="kw-btn kw-btn-primary" href="#/editor">{{ t.finalCta }} →</a>
        </div>
      </section>
    </main>

    <footer class="kw-footer">
      <div class="kw-wrap kw-footer-inner">
        <div class="kw-footer-legal">
          <strong>kwebdoc</strong>
          <span>© 2026 · MIT License</span>
        </div>
        <div class="kw-footer-author">
          <span>{{ t.footerAuthor }}{{ AUTHOR }}</span>
          <a :href="`mailto:${AUTHOR_EMAIL}`">{{ AUTHOR_EMAIL }}</a>
        </div>
        <div class="kw-footer-links">
          <a class="kw-footer-disclaimer" :href="DISCLAIMER_URL">{{ t.footerDisclaimer }}</a>
          <a :href="GITHUB_URL" target="_blank" rel="noopener noreferrer">
            <svg class="kw-icon kw-icon-github" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>
            <span>GitHub</span>
          </a>
          <a :href="NPM_URL" target="_blank" rel="noopener noreferrer">
            <span class="kw-icon kw-icon-npm" aria-hidden="true">npm</span>
            <span>npmjs</span>
          </a>
          <span>{{ t.footerTagline }}</span>
        </div>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { LANDING_COPY, applyLang, detectLang, type Lang } from './landing-i18n'
import { SAMPLE_URL } from './sample-doc.ts'

// 发布信息集中维护：仓库或包名变化时只改这里。
const GITHUB_URL = 'https://github.com/chairui/kwebdoc-core'
const NPM_URL = 'https://www.npmjs.com/package/@kwebdoc/core'
const DISCLAIMER_URL = `${import.meta.env.BASE_URL}disclaimer.html`
const AUTHOR = 'chairui'
const AUTHOR_EMAIL = '10525379@qq.com'

const FEATURE_IMAGES = [
  `${import.meta.env.BASE_URL}shots/feature-table.png`,
  `${import.meta.env.BASE_URL}shots/feature-image.png`,
  `${import.meta.env.BASE_URL}shots/feature-color.png`,
  `${import.meta.env.BASE_URL}shots/feature-find.png`,
]
const ARCH_NAMES = ['@kwebdoc/core', '@kwebdoc/vue', '@kwebdoc/react']

// 「只读模式查看文档」：直接用同域 sample.docx，编辑器内以 readOnly=1 打开。
const readOnlyHref = `#/editor?documentUrl=${encodeURIComponent(SAMPLE_URL)}&readOnly=1`

const lang = ref<Lang>(detectLang())
const t = computed(() => LANDING_COPY[lang.value])
function setLang(next: Lang) { lang.value = next }
watch(lang, applyLang, { immediate: true })
</script>
