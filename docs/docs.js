import hljs from '/node_modules/@highlightjs/cdn-assets/es/core.min.js';
import bash from '/node_modules/@highlightjs/cdn-assets/es/languages/bash.min.js';
import css from '/node_modules/@highlightjs/cdn-assets/es/languages/css.min.js';
import json from '/node_modules/@highlightjs/cdn-assets/es/languages/json.min.js';
import scss from '/node_modules/@highlightjs/cdn-assets/es/languages/scss.min.js';
import typescript from '/node_modules/@highlightjs/cdn-assets/es/languages/typescript.min.js';
import xml from '/node_modules/@highlightjs/cdn-assets/es/languages/xml.min.js';

hljs.registerLanguage('xml', xml);
hljs.registerLanguage('css', css);
hljs.registerLanguage('scss', scss);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('json', json);

function highlightCodeElement(el, language) {
  if (!el) {
    return;
  }
  const source = el.textContent ?? '';
  el.innerHTML = hljs.highlight(source, { language }).value;
  el.classList.add('hljs');
}

for (const codeEl of document.querySelectorAll('pre code[class*="language-"]')) {
  const match = /\blanguage-([a-z0-9_-]+)/.exec(codeEl.className);
  if (match && hljs.getLanguage(match[1])) {
    highlightCodeElement(codeEl, match[1]);
  }
}

const navDemo = document.getElementById('nav-demo');
const navApi = document.getElementById('nav-api');
const viewHome = document.getElementById('view-home');
const viewDemo = document.getElementById('view-demo');
const viewApi = document.getElementById('view-api');
const brandNameLink = document.querySelector('.brand-name');
const globalTheme = document.getElementById('global-theme');
const globalPreset = document.getElementById('global-preset');
const globalRtl = document.getElementById('global-rtl');
const presetLink = document.getElementById('peg-preset-link');

let currentThemeMode =
  document.documentElement.getAttribute('data-peg-theme') === 'dark' ? 'dark' : 'light';
let currentView = 'home';

function applyThemeMode(mode) {
  currentThemeMode = mode === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-peg-theme', currentThemeMode);
  document.documentElement.style.colorScheme = currentThemeMode;
  globalTheme.pressed = currentThemeMode === 'dark';
}

function syncRtlState(activeView) {
  const showRtl = activeView === 'demo';
  globalRtl.hidden = !showRtl;
  if (showRtl && globalRtl.checked) {
    document.documentElement.setAttribute('dir', 'rtl');
  } else {
    document.documentElement.removeAttribute('dir');
  }
}

globalTheme.addEventListener('change', () => {
  applyThemeMode(globalTheme.pressed ? 'dark' : 'light');
});

let htmlScriptFormat = 'classic';
let htmlBundleScope = 'all';

const COMPONENT_IMPORT_ENTRIES = [
  ['button', 'button', ''],
  ['toggle-button', 'button', '<!-- Bundled with <peg-button> -->\n'],
  ['input', 'input', ''],
  ['textarea', 'input', '<!-- Bundled with <peg-input> -->\n'],
  ['select', 'select', ''],
  ['date-picker', 'date-picker', ''],
  ['checkbox', 'checkbox', ''],
  ['radio', 'radio', ''],
  ['toggle', 'toggle', ''],
  ['slider', 'slider', ''],
];

function formatScriptTag(file, format) {
  return format === 'module'
    ? `<script type="module" src="https://cdn.jsdelivr.net/npm/peg-wc/dist/${file}.mjs"></script>`
    : `<script src="https://cdn.jsdelivr.net/npm/peg-wc/dist/${file}.js"></script>`;
}

function formatBundleScripts(format, scope) {
  if (scope === 'individual') {
    return `<!-- Load only the primitives you use (<peg-textarea> is in input): -->\n${formatScriptTag('button', format)}\n${formatScriptTag('input', format)}`;
  }
  return formatScriptTag('peg-wc', format);
}

function syncThemeInstallSnippets(preset = 'green') {
  const isDefault = preset === 'green';
  const htmlPresetLines = isDefault
    ? `<!-- Optional color preset (green is the default; change Color above to preview): -->\n<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peg-wc/dist/themes/green.css" />`
    : `<!-- Selected color preset: ${preset} -->\n<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peg-wc/dist/themes/${preset}.css" />`;
  const scssPresetLines = isDefault
    ? `// Optional color preset (green is the default; change Color above to preview):\n@use 'peg-wc/themes/green.css';`
    : `// Selected color preset: ${preset}\n@use 'peg-wc/themes/${preset}.css';`;
  const scriptLines = formatBundleScripts(htmlScriptFormat, htmlBundleScope);
  const scriptHeading =
    htmlScriptFormat === 'module'
      ? '<!-- 2. Non-blocking ES module (faster first paint) -->'
      : '<!-- 2. Blocking script in <head> (zero flash) -->';

  setCode(
    'install-html-code',
    `<!-- 1. Theme CSS (default: green) -->\n<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peg-wc/dist/theme.css" />\n${htmlPresetLines}\n\n${scriptHeading}\n${scriptLines}\n\n<!-- 3. Use native-feeling tags directly in HTML -->\n<peg-button>Save changes</peg-button>`,
    'xml',
  );
  setCode(
    'install-npm-scss',
    `@use 'peg-wc/theme.css';\n${scssPresetLines}\n\n// Or override tokens directly:\n:root {\n  --peg-color-accent: #7c3aed;\n}`,
    'scss',
  );
  setCode(
    'api-install-html-theme',
    `<!-- Required base theme (default: green) -->\n<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peg-wc/dist/theme.css" />\n${htmlPresetLines}`,
    'xml',
  );
  setCode('api-install-html-scripts', scriptLines, 'xml');
  setCode(
    'api-install-npm-scss',
    `@use 'peg-wc/theme.css';\n${scssPresetLines}\n\n// Override any global token directly:\n:root {\n  --peg-color-accent: #7c3aed;\n}`,
    'scss',
  );
  for (const [name, entry, prefix] of COMPONENT_IMPORT_ENTRIES) {
    setCode(`import-${name}-html`, `${prefix}${formatScriptTag(entry, htmlScriptFormat)}`, 'xml');
  }
}

for (const radio of document.querySelectorAll('peg-radio[data-html-format]')) {
  radio.addEventListener('change', () => {
    if (!radio.checked) {
      return;
    }
    htmlScriptFormat = radio.dataset.htmlFormat === 'module' ? 'module' : 'classic';
    for (const other of document.querySelectorAll('peg-radio[data-html-format]')) {
      other.checked = other.dataset.htmlFormat === htmlScriptFormat;
    }
    syncThemeInstallSnippets(globalPreset.value);
  });
}

for (const radio of document.querySelectorAll('peg-radio[data-html-scope]')) {
  radio.addEventListener('change', () => {
    if (!radio.checked) {
      return;
    }
    htmlBundleScope = radio.dataset.htmlScope === 'individual' ? 'individual' : 'all';
    for (const other of document.querySelectorAll('peg-radio[data-html-scope]')) {
      other.checked = other.dataset.htmlScope === htmlBundleScope;
    }
    syncThemeInstallSnippets(globalPreset.value);
  });
}

globalPreset.addEventListener('change', () => {
  const preset = globalPreset.value;
  presetLink.href = `/dist/themes/${preset}.css`;
  syncThemeInstallSnippets(preset);
});

globalRtl.addEventListener('change', () => {
  syncRtlState(currentView);
});

applyThemeMode('light');
syncThemeInstallSnippets(globalPreset.value);

const VIEW_TITLES = {
  home: 'Peg Web Components',
  demo: 'Demo - Peg Web Components',
  api: 'API - Peg Web Components',
};

const sideNavMap = {
  demo: document.getElementById('demo-side-nav'),
  api: document.getElementById('api-side-nav'),
};
const supportsScrollTargetGroup = CSS.supports('scroll-target-group: auto');
let scrollspyRafId = 0;
let pendingScrollspyHash = '';
let pendingScrollspyInstant = false;
let pinnedTargetId = '';
let pinnedScrollY = -1;

function positionSideNavIndicator(nav, activeLink, { instant = false } = {}) {
  const indicator = nav.querySelector('.side-nav-indicator');
  if (!indicator) {
    return;
  }
  if (!activeLink) {
    indicator.classList.remove('is-visible');
    return;
  }
  const navRect = nav.getBoundingClientRect();
  const linkRect = activeLink.getBoundingClientRect();
  if (linkRect.height === 0) {
    indicator.classList.remove('is-visible');
    return;
  }

  const top = linkRect.top - navRect.top + nav.scrollTop;
  const height = linkRect.height;
  const snap = instant || !indicator.classList.contains('is-visible');

  if (snap) {
    indicator.classList.add('is-instant');
  } else {
    indicator.classList.remove('is-instant');
  }

  indicator.style.transform = `translateY(${top}px)`;
  indicator.style.height = `${height}px`;
  indicator.classList.add('is-visible');

  if (snap) {
    void indicator.offsetWidth;
    indicator.classList.remove('is-instant');
  }
}

function setActiveSideNavLink(nav, activeLink, { instant = false } = {}) {
  let changed = false;
  for (const link of nav.querySelectorAll('a[href^="#"]')) {
    const isActive = link === activeLink;
    if (isActive !== (link.getAttribute('aria-current') === 'true')) {
      changed = true;
    }
    if (!supportsScrollTargetGroup) {
      link.classList.toggle('target-current', isActive);
    }
    if (isActive) {
      link.setAttribute('aria-current', 'true');
    } else {
      link.removeAttribute('aria-current');
    }
  }
  const indicator = nav.querySelector('.side-nav-indicator');
  if (changed || instant || !indicator?.classList.contains('is-visible')) {
    positionSideNavIndicator(nav, activeLink, { instant });
  }
}

function syncNativeScrollspy(preferredHash = '', { instant = false } = {}) {
  const nav = sideNavMap[currentView];
  if (!nav) {
    return;
  }
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const current =
    nav.querySelector('a:target-current') ??
    (preferredHash ? nav.querySelector(`a[href="#${CSS.escape(preferredHash)}"]`) : null) ??
    links[0] ??
    null;
  setActiveSideNavLink(nav, current, { instant });
}

function syncFallbackScrollspy(preferredHash = '', { instant = false } = {}) {
  const nav = sideNavMap[currentView];
  if (!nav) {
    return;
  }
  const pairs = [...nav.querySelectorAll('a[href^="#"]')]
    .map((link) => {
      const id = link.getAttribute('href')?.slice(1) ?? '';
      return { link, target: id ? document.getElementById(id) : null };
    })
    .filter((pair) => pair.target !== null);
  if (pairs.length === 0) {
    return;
  }

  if (preferredHash) {
    const matched = pairs.find(({ target }) => target.id === preferredHash);
    if (matched) {
      pinnedTargetId = preferredHash;
      pinnedScrollY = window.scrollY;
      setActiveSideNavLink(nav, matched.link, { instant });
      return;
    }
  }

  if (pinnedTargetId) {
    if (Math.abs(window.scrollY - pinnedScrollY) < 4) {
      if (instant) {
        const pinned = pairs.find(({ target }) => target.id === pinnedTargetId);
        positionSideNavIndicator(nav, pinned?.link ?? null, { instant: true });
      }
      return;
    }
    pinnedTargetId = '';
    pinnedScrollY = -1;
  }

  const atBottom =
    window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  let activePair = pairs[0];
  if (atBottom) {
    activePair = pairs[pairs.length - 1];
  } else {
    for (const pair of pairs) {
      if (pair.target.getBoundingClientRect().top <= 112) {
        activePair = pair;
      } else {
        break;
      }
    }
  }
  setActiveSideNavLink(nav, activePair.link, { instant });
}

function scheduleScrollspySync(preferredHash = '', { instant = false } = {}) {
  if (preferredHash) {
    pendingScrollspyHash = preferredHash;
  }
  if (instant) {
    pendingScrollspyInstant = true;
  }
  if (scrollspyRafId !== 0) {
    if (!preferredHash) {
      return;
    }
    cancelAnimationFrame(scrollspyRafId);
    scrollspyRafId = 0;
  }
  scrollspyRafId = requestAnimationFrame(() => {
    const hash = pendingScrollspyHash;
    const snap = pendingScrollspyInstant;
    if (supportsScrollTargetGroup) {
      // Wait for Chromium's post-rAF style/layout pass so :target-current is fresh.
      scrollspyRafId = requestAnimationFrame(() => {
        scrollspyRafId = 0;
        pendingScrollspyHash = '';
        pendingScrollspyInstant = false;
        syncNativeScrollspy(hash, { instant: snap });
      });
      return;
    }
    scrollspyRafId = 0;
    pendingScrollspyHash = '';
    pendingScrollspyInstant = false;
    syncFallbackScrollspy(hash, { instant: snap });
  });
}

if (supportsScrollTargetGroup) {
  document.addEventListener('scrollend', () => scheduleScrollspySync());
} else {
  const sectionObserver = new IntersectionObserver(
    () => {
      scheduleScrollspySync();
    },
    { rootMargin: '-80px 0px -55% 0px', threshold: 0 },
  );
  for (const section of document.querySelectorAll('article[id^="demo-"], article[id^="api-"]')) {
    sectionObserver.observe(section);
  }
}
window.addEventListener('scroll', () => scheduleScrollspySync(), { passive: true });
window.matchMedia('(min-width: 56rem)').addEventListener('change', () => {
  scheduleScrollspySync('', { instant: true });
});

function routeFromHash() {
  const hash = window.location.hash.replace(/^#/, '');
  let active = 'home';
  if (hash === 'demo' || hash.startsWith('demo-')) {
    active = 'demo';
  } else if (hash === 'api' || hash.startsWith('api-')) {
    active = 'api';
  }

  const previousView = currentView;
  const viewChanged = previousView !== active;
  if (viewChanged) {
    sideNavMap[previousView]?.querySelector('.side-nav-indicator')?.classList.remove('is-visible');
  }

  currentView = active;
  viewHome.hidden = active !== 'home';
  viewDemo.hidden = active !== 'demo';
  viewApi.hidden = active !== 'api';
  syncRtlState(active);

  const navMap = {
    demo: navDemo,
    api: navApi,
  };
  for (const [key, link] of Object.entries(navMap)) {
    if (key === active) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }

  document.title = VIEW_TITLES[active];

  if (hash && hash !== 'demo' && hash !== 'api') {
    const target = document.getElementById(hash);
    if (target) {
      target.scrollIntoView({ behavior: 'auto' });
      scheduleScrollspySync(hash, { instant: viewChanged });
      return;
    }
  }
  pinnedTargetId = '';
  pinnedScrollY = -1;
  window.scrollTo(0, 0);
  scheduleScrollspySync(hash, { instant: viewChanged });
}

function goHomeWithoutHash(event) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  event.preventDefault();
  if (window.location.hash !== '') {
    history.pushState(null, '', `${window.location.pathname}${window.location.search}`);
  }
  routeFromHash();
}

brandNameLink?.addEventListener('click', goHomeWithoutHash);
window.addEventListener('hashchange', routeFromHash);
window.addEventListener('popstate', routeFromHash);
routeFromHash();

// Globally synced Plain HTML / TypeScript tabs across Home and API views.
const codeTabGroups = [...document.querySelectorAll('[data-sync-tabs="code-mode"]')];

function selectCodeMode(mode, { anchorTab = null, focusTab = null } = {}) {
  const beforeTop = anchorTab ? anchorTab.getBoundingClientRect().top : null;

  for (const group of codeTabGroups) {
    for (const tab of group.querySelectorAll('[role="tab"]')) {
      const selected = tab.dataset.tabMode === mode;
      tab.setAttribute('aria-selected', String(selected));
      tab.setAttribute('tabindex', selected ? '0' : '-1');
    }
    for (const panel of group.querySelectorAll('[role="tabpanel"]')) {
      if (panel.dataset.tabPanel === mode) {
        panel.removeAttribute('hidden');
      } else {
        panel.setAttribute('hidden', 'until-found');
      }
    }
  }

  if (anchorTab && beforeTop !== null) {
    const deltaY = anchorTab.getBoundingClientRect().top - beforeTop;
    if (Math.abs(deltaY) > 0.5) {
      window.scrollBy(0, deltaY);
    }
  }

  scheduleScrollspySync('', { instant: true });
  focusTab?.focus();
}

for (const group of codeTabGroups) {
  const tabs = [...group.querySelectorAll('[role="tab"]')];
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      const mode = tab.dataset.tabMode;
      if (mode) {
        selectCodeMode(mode, { anchorTab: tab });
      }
    });

    tab.addEventListener('keydown', (event) => {
      const isRtl = getComputedStyle(tab).direction === 'rtl';
      let targetIndex = null;
      if (event.key === 'ArrowRight') {
        targetIndex = isRtl ? index - 1 : index + 1;
      } else if (event.key === 'ArrowLeft') {
        targetIndex = isRtl ? index + 1 : index - 1;
      } else if (event.key === 'Home') {
        targetIndex = 0;
      } else if (event.key === 'End') {
        targetIndex = tabs.length - 1;
      }

      if (targetIndex !== null) {
        event.preventDefault();
        const clamped = ((targetIndex % tabs.length) + tabs.length) % tabs.length;
        const nextTab = tabs[clamped];
        const mode = nextTab?.dataset.tabMode;
        if (nextTab && mode) {
          selectCodeMode(mode, { anchorTab: nextTab, focusTab: nextTab });
        }
      }
    });
  });

  for (const panel of group.querySelectorAll('[role="tabpanel"]')) {
    panel.addEventListener('beforematch', () => {
      const mode = panel.dataset.tabPanel;
      if (mode) {
        selectCodeMode(mode);
      }
    });
  }
}

// Copy buttons.
const copyTimers = new WeakMap();
for (const btn of document.querySelectorAll('.copy-btn')) {
  btn.addEventListener('click', async () => {
    const targetId = btn.getAttribute('data-copy-target');
    const code = targetId ? document.getElementById(targetId) : null;
    if (!code) {
      return;
    }
    try {
      await navigator.clipboard.writeText(code.textContent ?? '');
      const original = (btn.dataset.copyLabel ??= btn.textContent ?? 'Copy');
      window.clearTimeout(copyTimers.get(btn));
      btn.textContent = 'Copied';
      copyTimers.set(
        btn,
        window.setTimeout(() => {
          btn.textContent = original;
          copyTimers.delete(btn);
        }, 1200),
      );
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  });
}

function setCode(id, snippet, language = 'xml') {
  const el = document.getElementById(id);
  if (!el) {
    return;
  }
  el.textContent = snippet;
  highlightCodeElement(el, language);
}

function formatAttrs(pairs) {
  const parts = [];
  for (const [key, value] of pairs) {
    if (value === true) {
      parts.push(key);
    } else if (typeof value === 'string' && value.length > 0) {
      parts.push(`${key}="${value}"`);
    }
  }
  return parts.length > 0 ? ` ${parts.join(' ')}` : '';
}

// <peg-button> demo.
const previewButtons = [...document.querySelectorAll('#demo-button [data-preview-button]')];
const btnIcon = document.getElementById('btn-opt-icon');
const btnLoading = document.getElementById('btn-opt-loading');
const btnDisabled = document.getElementById('btn-opt-disabled');
const btnHref = document.getElementById('btn-opt-href');
const btnBlank = document.getElementById('btn-opt-blank');

let disabledBeforeLoading = false;

const MOON_ICON_MARKUP =
  '<svg slot="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><use href="./moon.svg#moon"></use></svg>';

btnLoading.addEventListener('change', () => {
  if (btnLoading.checked) {
    disabledBeforeLoading = !btnHref.checked && btnDisabled.checked;
  } else if (!btnHref.checked) {
    btnDisabled.checked = disabledBeforeLoading;
  }
});

function syncButtonDemo() {
  const iconMode = btnIcon.value;
  const loading = btnLoading.checked;
  const asLink = btnHref.checked;
  btnDisabled.disabled = asLink || loading;
  if (asLink) {
    btnDisabled.checked = false;
  } else if (loading) {
    btnDisabled.checked = true;
  }
  btnBlank.disabled = !asLink;
  if (!asLink && btnBlank.checked) {
    btnBlank.checked = false;
  }

  const disabled = !asLink && (loading || btnDisabled.checked);
  const blank = asLink && btnBlank.checked;

  const lines = previewButtons.map((btn) => {
    const label = btn.getAttribute('data-label') ?? '';
    const variant = btn.getAttribute('variant') ?? '';

    btn.toggleAttribute('loading', loading);
    btn.toggleAttribute('disabled', disabled);
    if (asLink) {
      btn.setAttribute('href', 'https://example.com');
    } else {
      btn.removeAttribute('href');
    }
    if (blank) {
      btn.setAttribute('target', '_blank');
    } else {
      btn.removeAttribute('target');
    }

    if (iconMode === 'only') {
      btn.setAttribute('aria-label', label);
      btn.innerHTML = MOON_ICON_MARKUP;
    } else if (iconMode === 'leading') {
      btn.removeAttribute('aria-label');
      btn.innerHTML = `${MOON_ICON_MARKUP}${label}`;
    } else {
      btn.removeAttribute('aria-label');
      btn.textContent = label;
    }

    const attrs = formatAttrs([
      ['variant', variant],
      ['href', asLink ? 'https://example.com' : ''],
      ['target', blank ? '_blank' : ''],
      ['loading', loading],
      ['disabled', disabled],
      ['aria-label', iconMode === 'only' ? label : ''],
    ]);

    if (iconMode === 'only') {
      return `<peg-button${attrs}>\n  ${MOON_ICON_MARKUP}\n</peg-button>`;
    }
    if (iconMode === 'leading') {
      return `<peg-button${attrs}>\n  ${MOON_ICON_MARKUP}\n  ${label}\n</peg-button>`;
    }
    return `<peg-button${attrs}>${label}</peg-button>`;
  });

  setCode('code-button', lines.join('\n'));
}

for (const el of [btnIcon, btnLoading, btnDisabled, btnHref, btnBlank]) {
  el.addEventListener('change', syncButtonDemo);
}
syncButtonDemo();

// <peg-toggle-button> demo.
const previewToggleButtons = [
  ...document.querySelectorAll('#demo-toggle-button [data-preview-toggle-button]'),
];
const tbIcon = document.getElementById('tb-opt-icon');
const tbPressed = document.getElementById('tb-opt-pressed');
const tbDisabled = document.getElementById('tb-opt-disabled');

const SUN_ICON_MARKUP =
  '<svg slot="icon-pressed" viewBox="0 0 24 24" aria-hidden="true"><use href="./sun.svg#sun"></use></svg>';
const STAR_OUTLINE_MARKUP =
  '<svg slot="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><use href="./star.svg#star"></use></svg>';
const STAR_FILLED_MARKUP =
  '<svg slot="icon-pressed" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><use href="./star.svg#star"></use></svg>';

function syncToggleButtonCode() {
  const iconMode = tbIcon.value;
  const pressed = tbPressed.checked;
  const disabled = tbDisabled.checked;

  const lines = previewToggleButtons.map((btn) => {
    const label = btn.getAttribute('data-label') ?? '';
    const variant = btn.getAttribute('variant') ?? '';
    const attrs = formatAttrs([
      ['variant', variant],
      ['pressed', pressed],
      ['disabled', disabled],
      ['aria-label', iconMode === 'only' ? 'Dark mode' : ''],
    ]);

    if (iconMode === 'only') {
      return `<peg-toggle-button${attrs}>\n  ${MOON_ICON_MARKUP}\n  ${SUN_ICON_MARKUP}\n</peg-toggle-button>`;
    }
    if (iconMode === 'dual') {
      return `<peg-toggle-button${attrs}>\n  ${STAR_OUTLINE_MARKUP}\n  ${STAR_FILLED_MARKUP}\n  ${label}\n</peg-toggle-button>`;
    }
    if (iconMode === 'single') {
      return `<peg-toggle-button${attrs}>\n  ${MOON_ICON_MARKUP}\n  ${label}\n</peg-toggle-button>`;
    }
    return `<peg-toggle-button${attrs}>${label}</peg-toggle-button>`;
  });

  setCode('code-toggle-button', lines.join('\n'));
}

function syncToggleButtonDemo() {
  const iconMode = tbIcon.value;
  const pressed = tbPressed.checked;
  const disabled = tbDisabled.checked;

  for (const btn of previewToggleButtons) {
    const label = btn.getAttribute('data-label') ?? '';
    btn.pressed = pressed;
    btn.toggleAttribute('disabled', disabled);

    if (iconMode === 'only') {
      btn.setAttribute('aria-label', 'Dark mode');
      btn.innerHTML = `${MOON_ICON_MARKUP}${SUN_ICON_MARKUP}`;
    } else if (iconMode === 'dual') {
      btn.removeAttribute('aria-label');
      btn.innerHTML = `${STAR_OUTLINE_MARKUP}${STAR_FILLED_MARKUP}${label}`;
    } else if (iconMode === 'single') {
      btn.removeAttribute('aria-label');
      btn.innerHTML = `${MOON_ICON_MARKUP}${label}`;
    } else {
      btn.removeAttribute('aria-label');
      btn.textContent = label;
    }
  }

  syncToggleButtonCode();
}

for (const el of [tbIcon, tbPressed, tbDisabled]) {
  el.addEventListener('change', syncToggleButtonDemo);
}
for (const btn of previewToggleButtons) {
  btn.addEventListener('change', () => {
    tbPressed.checked = btn.pressed;
    for (const other of previewToggleButtons) {
      if (other !== btn) {
        other.pressed = btn.pressed;
      }
    }
    syncToggleButtonCode();
  });
}
syncToggleButtonDemo();

// <peg-input> demo.
const previewInput = document.getElementById('preview-input');
const inputType = document.getElementById('input-opt-type');
const inputIcon = document.getElementById('input-opt-icon');
const inputIconStatus = document.getElementById('input-icon-status');
const inputDisabled = document.getElementById('input-opt-disabled');
const inputReadonly = document.getElementById('input-opt-readonly');
const inputRequired = document.getElementById('input-opt-required');
const inputTestInvalid = document.getElementById('input-opt-invalid');

const SEARCH_START_MARKUP = '<img slot="start" src="./search.svg" alt="">';
const SEARCH_END_BUTTON_MARKUP =
  '<button slot="end" type="button" aria-label="Search"><img src="./search.svg" alt=""></button>';
const CLEAR_END_BUTTON_MARKUP =
  '<button slot="end" type="button" aria-label="Clear input"><img src="./x.svg" alt=""></button>';

function syncInputDemo() {
  const type = inputType.value;
  const iconMode = inputIcon.value;
  previewInput.setAttribute('type', type);
  previewInput.toggleAttribute('disabled', inputDisabled.checked);
  previewInput.toggleAttribute('readonly', inputReadonly.checked);
  previewInput.toggleAttribute('required', inputRequired.checked);

  if (iconMode === 'start') {
    previewInput.innerHTML = SEARCH_START_MARKUP;
  } else if (iconMode === 'end') {
    previewInput.innerHTML = SEARCH_END_BUTTON_MARKUP;
  } else if (iconMode === 'both') {
    previewInput.innerHTML = `${SEARCH_START_MARKUP}${CLEAR_END_BUTTON_MARKUP}`;
  } else {
    previewInput.innerHTML = '';
  }

  const endBtn = previewInput.querySelector('button[slot="end"]');
  if (endBtn) {
    endBtn.addEventListener('click', () => {
      if (iconMode === 'both') {
        previewInput.value = '';
        previewInput.focus();
        inputIconStatus.textContent = 'Input cleared.';
      } else {
        const query = previewInput.value.trim();
        inputIconStatus.textContent = query ? `Search clicked for "${query}".` : 'Search clicked.';
      }
      inputIconStatus.hidden = false;
    });
  } else {
    inputIconStatus.textContent = '';
    inputIconStatus.hidden = true;
  }

  const attrs = formatAttrs([
    ['id', 'field'],
    ['type', type === 'text' ? '' : type],
    ['placeholder', 'Enter value...'],
    ['disabled', inputDisabled.checked],
    ['readonly', inputReadonly.checked],
    ['required', inputRequired.checked],
  ]);

  let inner = '';
  if (iconMode === 'start') {
    inner = `\n  ${SEARCH_START_MARKUP}\n`;
  } else if (iconMode === 'end') {
    inner = `\n  ${SEARCH_END_BUTTON_MARKUP}\n`;
  } else if (iconMode === 'both') {
    inner = `\n  ${SEARCH_START_MARKUP}\n  ${CLEAR_END_BUTTON_MARKUP}\n`;
  }

  setCode('code-input', `<label for="field">Field label</label>\n<peg-input${attrs}>${inner}</peg-input>`);
}

for (const el of [inputType, inputIcon, inputDisabled, inputReadonly, inputRequired]) {
  el.addEventListener('change', syncInputDemo);
}
previewInput.addEventListener('input', () => {
  previewInput.setCustomValidity('');
});
inputTestInvalid.addEventListener('click', () => {
  if (!previewInput.disabled) {
    previewInput.setCustomValidity('Please check this value');
    previewInput.dispatchEvent(new Event('invalid'));
  }
});
syncInputDemo();

// <peg-textarea> demo.
const previewTextarea = document.getElementById('preview-textarea');
const textareaRows = document.getElementById('textarea-opt-rows');
const textareaDisabled = document.getElementById('textarea-opt-disabled');
const textareaReadonly = document.getElementById('textarea-opt-readonly');
const textareaRequired = document.getElementById('textarea-opt-required');
const textareaTestInvalid = document.getElementById('textarea-opt-invalid');

function syncTextareaDemo() {
  const rows = Number(textareaRows.value) || 3;
  const clampedRows = Math.min(12, Math.max(1, Math.round(rows)));
  previewTextarea.setAttribute('rows', String(clampedRows));
  previewTextarea.toggleAttribute('disabled', textareaDisabled.checked);
  previewTextarea.toggleAttribute('readonly', textareaReadonly.checked);
  previewTextarea.toggleAttribute('required', textareaRequired.checked);

  const attrs = formatAttrs([
    ['id', 'notes'],
    ['rows', String(clampedRows)],
    ['placeholder', 'Write something...'],
    ['disabled', textareaDisabled.checked],
    ['readonly', textareaReadonly.checked],
    ['required', textareaRequired.checked],
  ]);
  setCode('code-textarea', `<label for="notes">Notes</label>\n<peg-textarea${attrs}></peg-textarea>`);
}

for (const el of [textareaRows, textareaDisabled, textareaReadonly, textareaRequired]) {
  el.addEventListener('input', syncTextareaDemo);
  el.addEventListener('change', syncTextareaDemo);
}
previewTextarea.addEventListener('input', () => {
  previewTextarea.setCustomValidity('');
});
textareaTestInvalid.addEventListener('click', () => {
  if (!previewTextarea.disabled) {
    previewTextarea.setCustomValidity('Please check this value');
    previewTextarea.dispatchEvent(new Event('invalid'));
  }
});
syncTextareaDemo();

// <peg-select> demo.
const previewSelect = document.getElementById('preview-select');
const selectIcons = document.getElementById('select-opt-icons');
const selectDisabled = document.getElementById('select-opt-disabled');
const selectRequired = document.getElementById('select-opt-required');
const selectTestInvalid = document.getElementById('select-opt-invalid');

const SELECT_ICON_MARKUP = {
  html: '<span slot="icon" style="background:#f76b15;border-radius:0.25rem;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--peg-color-text) 18%,transparent)" aria-hidden="true"></span>',
  wc: '<svg slot="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="./layers.svg#layers"></use></svg>',
  other: '<span slot="icon" style="background:#8b8d98;border-radius:0.25rem;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--peg-color-text) 18%,transparent)" aria-hidden="true"></span>',
};

function syncSelectDemo() {
  const showIcons = selectIcons.checked;
  previewSelect.toggleAttribute('disabled', selectDisabled.checked);
  previewSelect.toggleAttribute('required', selectRequired.checked);

  for (const option of previewSelect.querySelectorAll('option')) {
    const existing = option.querySelector('[slot="icon"]');
    if (existing) {
      existing.remove();
    }
    const markup = showIcons ? SELECT_ICON_MARKUP[option.value] : '';
    if (markup) {
      option.insertAdjacentHTML('afterbegin', markup);
    }
  }

  const attrs = formatAttrs([
    ['id', 'framework'],
    ['disabled', selectDisabled.checked],
    ['required', selectRequired.checked],
  ]);
  if (showIcons) {
    setCode(
      'code-select',
      `<label for="framework">Framework</label>\n<peg-select${attrs}>\n  <option value="">Choose one</option>\n  <optgroup label="Standard">\n    <option value="html">\n      <span slot="icon" style="background:#f76b15;border-radius:0.25rem" aria-hidden="true"></span>\n      Vanilla HTML\n    </option>\n    <option value="wc">\n      <svg slot="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="./layers.svg#layers"></use></svg>\n      Web Components\n    </option>\n  </optgroup>\n  <option value="other">\n    <span slot="icon" style="background:#8b8d98;border-radius:0.25rem" aria-hidden="true"></span>\n    Other\n  </option>\n</peg-select>`,
    );
  } else {
    setCode(
      'code-select',
      `<label for="framework">Framework</label>\n<peg-select${attrs}>\n  <option value="">Choose one</option>\n  <optgroup label="Standard">\n    <option value="html">Vanilla HTML</option>\n    <option value="wc">Web Components</option>\n  </optgroup>\n  <option value="other">Other</option>\n</peg-select>`,
    );
  }
}

for (const el of [selectIcons, selectDisabled, selectRequired]) {
  el.addEventListener('change', syncSelectDemo);
}
previewSelect.addEventListener('change', () => {
  previewSelect.setCustomValidity('');
});
selectTestInvalid.addEventListener('click', () => {
  if (!previewSelect.disabled) {
    previewSelect.setCustomValidity('Please choose a framework');
    previewSelect.dispatchEvent(new Event('invalid'));
  }
});
syncSelectDemo();

// <peg-date-picker> demo.
const previewDatePicker = document.getElementById('preview-date-picker');
const dpLocale = document.getElementById('dp-opt-locale');
const dpBounds = document.getElementById('dp-opt-bounds');
const dpDisabled = document.getElementById('dp-opt-disabled');
const dpReadonly = document.getElementById('dp-opt-readonly');
const dpRequired = document.getElementById('dp-opt-required');
const dpTestInvalid = document.getElementById('dp-opt-invalid');
const dpReadout = document.getElementById('date-picker-readout');

function syncDatePickerReadout() {
  if (dpReadout) {
    dpReadout.textContent = `value: ${previewDatePicker.value || '—'}`;
  }
}

function syncDatePickerDemo() {
  const locale = dpLocale.value || 'en';
  document.documentElement.setAttribute('lang', locale);

  if (dpBounds.checked) {
    previewDatePicker.setAttribute('min', '2026-01-01');
    previewDatePicker.setAttribute('max', '2026-12-31');
  } else {
    previewDatePicker.removeAttribute('min');
    previewDatePicker.removeAttribute('max');
  }
  previewDatePicker.toggleAttribute('disabled', dpDisabled.checked);
  previewDatePicker.toggleAttribute('readonly', dpReadonly.checked);
  previewDatePicker.toggleAttribute('required', dpRequired.checked);
  syncDatePickerReadout();

  const attrs = formatAttrs([
    ['id', 'event-date'],
    ['min', dpBounds.checked ? '2026-01-01' : ''],
    ['max', dpBounds.checked ? '2026-12-31' : ''],
    ['disabled', dpDisabled.checked],
    ['readonly', dpReadonly.checked],
    ['required', dpRequired.checked],
  ]);
  const langNote = locale === 'en' ? '' : `<!-- <html lang="${locale}"> sets date format & calendar language -->\n`;
  setCode('code-date-picker', `${langNote}<label for="event-date">Event date</label>\n<peg-date-picker${attrs}></peg-date-picker>`);
}

for (const el of [dpLocale, dpBounds, dpDisabled, dpReadonly, dpRequired]) {
  el.addEventListener('change', syncDatePickerDemo);
}
previewDatePicker.addEventListener('input', () => {
  previewDatePicker.setCustomValidity('');
  syncDatePickerReadout();
});
previewDatePicker.addEventListener('change', () => {
  previewDatePicker.setCustomValidity('');
  syncDatePickerReadout();
});
dpTestInvalid.addEventListener('click', () => {
  if (!previewDatePicker.disabled) {
    previewDatePicker.setCustomValidity('Please choose a valid date');
    previewDatePicker.dispatchEvent(new Event('invalid'));
  }
});
syncDatePickerDemo();

// <peg-checkbox> demo.
const previewCb = document.getElementById('preview-checkbox');
const cbChecked = document.getElementById('cb-opt-checked');
const cbIndet = document.getElementById('cb-opt-indeterminate');
const cbSparks = document.getElementById('cb-opt-sparks');
const cbDisabled = document.getElementById('cb-opt-disabled');
const cbRequired = document.getElementById('cb-opt-required');
const cbTestInvalid = document.getElementById('cb-opt-invalid');

let cbSparksReplayTimer = null;

function clearCbSparksReplay() {
  window.clearTimeout(cbSparksReplayTimer);
  cbSparksReplayTimer = null;
}

function syncCheckboxDemo() {
  // Set sparks before checked/indeterminate so <peg-checkbox> sees it during the transition.
  previewCb.toggleAttribute('sparks', cbSparks.checked);
  previewCb.checked = cbChecked.checked;
  previewCb.indeterminate = cbIndet.checked;
  previewCb.toggleAttribute('disabled', cbDisabled.checked);
  previewCb.toggleAttribute('required', cbRequired.checked);

  const attrs = formatAttrs([
    ['checked', cbChecked.checked],
    ['sparks', cbSparks.checked],
    ['disabled', cbDisabled.checked],
    ['required', cbRequired.checked],
  ]);
  const note = cbIndet.checked ? '\n// JS: el.indeterminate = true;' : '';
  setCode('code-checkbox', `<peg-checkbox${attrs}>Accept terms</peg-checkbox>${note}`);
}

for (const el of [cbChecked, cbIndet, cbDisabled, cbRequired]) {
  el.addEventListener('change', () => {
    if (el === cbChecked || el === cbIndet) {
      clearCbSparksReplay();
    }
    syncCheckboxDemo();
  });
}
cbSparks.addEventListener('change', () => {
  clearCbSparksReplay();
  if (!cbSparks.checked) {
    syncCheckboxDemo();
    return;
  }
  cbIndet.checked = false;
  if (cbChecked.checked) {
    cbChecked.checked = false;
    syncCheckboxDemo();
    cbSparksReplayTimer = window.setTimeout(() => {
      cbSparksReplayTimer = null;
      cbChecked.checked = true;
      syncCheckboxDemo();
    }, 180);
  } else {
    cbChecked.checked = true;
    syncCheckboxDemo();
  }
});
previewCb.addEventListener('change', () => {
  clearCbSparksReplay();
  previewCb.setCustomValidity('');
  cbChecked.checked = previewCb.checked;
  cbIndet.checked = previewCb.indeterminate;
  syncCheckboxDemo();
});
cbTestInvalid.addEventListener('click', () => {
  if (!previewCb.disabled) {
    previewCb.setCustomValidity('Please accept the terms');
    previewCb.dispatchEvent(new Event('invalid'));
  }
});
syncCheckboxDemo();

// <peg-radio> demo.
const radioMid = document.getElementById('preview-radio-2');
const radio3 = document.getElementById('preview-radio-3');
const radioReq = document.getElementById('radio-opt-required');
const radioDisableMid = document.getElementById('radio-opt-disable-mid');
const radioTestInvalid = document.getElementById('radio-opt-invalid');
const radio1 = document.getElementById('preview-radio-1');

function syncRadioDemo() {
  radioMid.toggleAttribute('disabled', radioDisableMid.checked);
  radio1.toggleAttribute('required', radioReq.checked);

  const r1Attrs = formatAttrs([
    ['name', 'plan'],
    ['value', 'monthly'],
    ['checked', true],
    ['required', radioReq.checked],
  ]);
  const r2Attrs = formatAttrs([
    ['name', 'plan'],
    ['value', 'annual'],
    ['disabled', radioDisableMid.checked],
  ]);
  setCode(
    'code-radio',
    `<fieldset>\n  <legend>Billing cycle</legend>\n  <peg-radio${r1Attrs}>Monthly</peg-radio>\n  <peg-radio${r2Attrs}>Annual</peg-radio>\n  <peg-radio name="plan" value="team">Team</peg-radio>\n</fieldset>`,
  );
}

for (const el of [radioReq, radioDisableMid]) {
  el.addEventListener('change', syncRadioDemo);
}
radioTestInvalid.addEventListener('click', () => {
  radioReq.checked = true;
  for (const r of [radio1, radioMid, radio3]) {
    r.checked = false;
  }
  syncRadioDemo();
  if (!radio1.disabled) {
    radio1.dispatchEvent(new Event('invalid'));
  }
});
syncRadioDemo();

// <peg-toggle> demo.
const previewToggle = document.getElementById('preview-toggle');
const toggleChecked = document.getElementById('toggle-opt-checked');
const toggleDisabled = document.getElementById('toggle-opt-disabled');
const toggleRequired = document.getElementById('toggle-opt-required');
const toggleTestInvalid = document.getElementById('toggle-opt-invalid');

function syncToggleDemo() {
  previewToggle.checked = toggleChecked.checked;
  previewToggle.toggleAttribute('disabled', toggleDisabled.checked);
  previewToggle.toggleAttribute('required', toggleRequired.checked);

  const attrs = formatAttrs([
    ['checked', toggleChecked.checked],
    ['disabled', toggleDisabled.checked],
    ['required', toggleRequired.checked],
  ]);
  setCode('code-toggle', `<peg-toggle${attrs}>Email notifications</peg-toggle>`);
}

for (const el of [toggleChecked, toggleDisabled, toggleRequired]) {
  el.addEventListener('change', syncToggleDemo);
}
previewToggle.addEventListener('change', () => {
  previewToggle.setCustomValidity('');
  toggleChecked.checked = previewToggle.checked;
  syncToggleDemo();
});
toggleTestInvalid.addEventListener('click', () => {
  if (!previewToggle.disabled) {
    previewToggle.setCustomValidity('Please enable notifications');
    previewToggle.dispatchEvent(new Event('invalid'));
  }
});
syncToggleDemo();

// <peg-slider> demo.
const previewSlider = document.getElementById('preview-slider');
const sliderReadout = document.getElementById('slider-readout');
const sliderStep = document.getElementById('slider-opt-step');
const sliderTicks = document.getElementById('slider-opt-ticks');
const sliderDisabled = document.getElementById('slider-opt-disabled');

function syncSliderDemo() {
  const step = sliderStep.value;
  previewSlider.setAttribute('step', step);
  previewSlider.toggleAttribute('ticks', sliderTicks.checked);
  previewSlider.toggleAttribute('disabled', sliderDisabled.checked);
  sliderReadout.textContent = previewSlider.value;

  const attrs = formatAttrs([
    ['id', 'volume'],
    ['min', '0'],
    ['max', '100'],
    ['step', step],
    ['value', previewSlider.value],
    ['ticks', sliderTicks.checked],
    ['disabled', sliderDisabled.checked],
  ]);
  setCode('code-slider', `<label for="volume">Volume</label>\n<peg-slider${attrs}></peg-slider>`);
}

for (const el of [sliderStep, sliderTicks, sliderDisabled]) {
  el.addEventListener('change', syncSliderDemo);
}
previewSlider.addEventListener('input', syncSliderDemo);
syncSliderDemo();

// Combined form demo.
const combinedForm = document.getElementById('combined-form');
const formOutput = document.getElementById('form-output');

combinedForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(combinedForm).entries());
  formOutput.textContent = JSON.stringify(data, null, 2);
  highlightCodeElement(formOutput, 'json');
});

combinedForm.addEventListener('reset', () => {
  formOutput.classList.remove('hljs');
  formOutput.textContent = 'Form reset.';
});

// Interactive pegboard logo shuffle.
const SVG_NS = 'http://www.w3.org/2000/svg';
const PEG_COORDS = [10, 16, 22];
const logoShuffleBtn = document.getElementById('logo-shuffle');
const logoSvg = logoShuffleBtn?.querySelector('.brand-logo');
const logoPegsGroup = document.getElementById('logo-pegs');

let currentLogoKey = 'pill:1,0';
let shuffleTimerId = null;

function serializePegLayout(items) {
  return items
    .map((item) => `${item.type}:${item.col},${item.row}`)
    .sort()
    .join('|');
}

function generatePegLayout(previousKey) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const targetCount = 1 + Math.floor(Math.random() * 3);
    const occupied = Array.from({ length: 3 }, () => [false, false, false]);
    const items = [];

    for (let i = 0; i < targetCount; i += 1) {
      const dotSlots = [];
      const pillSlots = [];

      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 3; col += 1) {
          if (!occupied[row][col]) {
            dotSlots.push({ col, row });
            if (col < 2 && !occupied[row][col + 1]) {
              pillSlots.push({ col, row });
            }
          }
        }
      }

      if (dotSlots.length === 0 && pillSlots.length === 0) {
        break;
      }

      let pickType;
      if (pillSlots.length > 0 && dotSlots.length > 0) {
        pickType = Math.random() < 0.5 ? 'pill' : 'dot';
      } else {
        pickType = pillSlots.length > 0 ? 'pill' : 'dot';
      }

      const pool = pickType === 'pill' ? pillSlots : dotSlots;
      const slot = pool[Math.floor(Math.random() * pool.length)];
      occupied[slot.row][slot.col] = true;
      if (pickType === 'pill') {
        occupied[slot.row][slot.col + 1] = true;
      }

      items.push({ type: pickType, col: slot.col, row: slot.row });
    }

    if (serializePegLayout(items) !== previousKey) {
      return items;
    }
  }

  return previousKey === 'dot:1,1'
    ? [{ type: 'pill', col: 1, row: 0 }]
    : [{ type: 'dot', col: 1, row: 1 }];
}

function createPegElement(item, index, animate) {
  const key = `${item.type}:${item.col},${item.row}`;
  let el;

  if (item.type === 'pill') {
    el = document.createElementNS(SVG_NS, 'rect');
    el.setAttribute('class', 'logo-peg logo-pill');
    el.setAttribute('x', String(PEG_COORDS[item.col] - 2.15));
    el.setAttribute('y', String(PEG_COORDS[item.row] - 2.15));
    el.setAttribute('width', '10.3');
    el.setAttribute('height', '4.3');
    el.setAttribute('rx', '2.15');
  } else {
    el = document.createElementNS(SVG_NS, 'circle');
    el.setAttribute('class', 'logo-peg logo-dot');
    el.setAttribute('cx', String(PEG_COORDS[item.col]));
    el.setAttribute('cy', String(PEG_COORDS[item.row]));
    el.setAttribute('r', '2.35');
  }

  el.setAttribute('data-peg', key);
  if (animate) {
    el.classList.add('is-entering');
    el.style.setProperty('--peg-delay', `${index * 55}ms`);
  }

  return el;
}

function isReducedMotion() {
  return (
    document.documentElement.hasAttribute('data-peg-reduced-motion') ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

if (logoShuffleBtn && logoPegsGroup) {
  logoSvg?.addEventListener('animationend', () => {
    logoShuffleBtn.classList.remove('is-shaking');
  });

  logoShuffleBtn.addEventListener('click', () => {
    if (shuffleTimerId !== null) {
      window.clearTimeout(shuffleTimerId);
      shuffleTimerId = null;
    }

    const nextItems = generatePegLayout(currentLogoKey);
    currentLogoKey = serializePegLayout(nextItems);

    if (isReducedMotion()) {
      logoPegsGroup.replaceChildren(...nextItems.map((item, i) => createPegElement(item, i, false)));
      return;
    }

    // Force reflow so rapid clicks retrigger the shake animation cleanly.
    logoShuffleBtn.classList.remove('is-shaking');
    void logoShuffleBtn.offsetWidth;
    logoShuffleBtn.classList.add('is-shaking');

    const leaving = [...logoPegsGroup.children];
    leaving.forEach((el, i) => {
      el.classList.remove('is-entering');
      el.style.setProperty('--peg-delay', `${i * 25}ms`);
      el.classList.add('is-leaving');
    });

    shuffleTimerId = window.setTimeout(() => {
      shuffleTimerId = null;
      logoPegsGroup.replaceChildren(...nextItems.map((item, i) => createPegElement(item, i, true)));
    }, 135);
  });
}

// Reveal the page once initial JS setup is complete (fallback for browsers without blocking="render").
document.documentElement.classList.remove('docs-loading');
