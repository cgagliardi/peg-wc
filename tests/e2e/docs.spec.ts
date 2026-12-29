import { expect, test } from '@playwright/test';
import { chooseSelectOption, expectNoAxeViolations } from './helpers.ts';

const DOCS_URL = '/docs/';

test.describe('Docs & Interactive Playground', () => {
  test('lands on hashless Home view with 9 interactive feature checkboxes and Install tabs', async ({ page }) => {
    await page.goto(DOCS_URL);

    expect(new URL(page.url()).hash).toBe('');
    await expect(page.locator('#view-home')).toBeVisible();
    await expect(page.locator('#view-demo')).toBeHidden();
    await expect(page.locator('#view-api')).toBeHidden();
    await expect(page.locator('#nav-home')).toHaveCount(0);
    await expect(page.locator('.view-nav a')).toHaveCount(2);
    await expect(page.locator('#nav-demo')).not.toHaveAttribute('aria-current');
    await expect(page.locator('#nav-api')).not.toHaveAttribute('aria-current');
    await expect(page.locator('.brand-name')).not.toHaveAttribute('aria-current');

    // Defaults to light mode with moon theme toggle; Reduced motion removed; RTL hidden off Demo.
    await expect(page.locator('html')).toHaveAttribute('data-peg-theme', 'light');
    await expect(page.locator('#global-theme').getByRole('button', { name: 'Dark mode' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(page.locator('#global-reduced-motion')).toHaveCount(0);
    await expect(page.locator('#global-rtl')).toBeHidden();

    // Hero title and cleaned copy.
    await expect(page.locator('#view-home h1')).toHaveText('Peg Web Components');
    await expect(page.locator('#view-home .home-hero p')).toHaveCount(0);
    await expect(page.locator('#home-features-heading')).toHaveCount(0);

    // Topbar stays on a single row on desktop viewports.
    await page.setViewportSize({ width: 1024, height: 768 });
    const topbarBoxes = await page.evaluate(() => {
      const header = document.querySelector('.topbar-inner')!;
      const nav = document.querySelector('.view-nav')!.getBoundingClientRect();
      const controls = document.querySelector('.global-controls')!.getBoundingClientRect();
      const github = document.getElementById('global-github')!.getBoundingClientRect();
      return {
        headerHeight: header.getBoundingClientRect().height,
        navCenterY: nav.top + nav.height / 2,
        controlsCenterY: controls.top + controls.height / 2,
        githubCenterY: github.top + github.height / 2,
      };
    });
    expect(Math.abs(topbarBoxes.navCenterY - topbarBoxes.controlsCenterY)).toBeLessThan(8);
    expect(Math.abs(topbarBoxes.navCenterY - topbarBoxes.githubCenterY)).toBeLessThan(8);

    // GitHub icon-only button is visible and opens the repository safely in a new tab.
    const githubLink = page.locator('#global-github').getByRole('link', { name: 'GitHub repository' });
    await expect(githubLink).toBeVisible();
    await expect(githubLink).toHaveAttribute('href', 'https://github.com/cgagliardi/peg-wc');
    await expect(githubLink).toHaveAttribute('target', '_blank');
    await expect(githubLink).toHaveAttribute('rel', 'noopener noreferrer');

    // Verify subtle pegboard background is rendered on body.
    const bgImage = await page.evaluate(() => getComputedStyle(document.body).backgroundImage);
    expect(bgImage).toContain('radial-gradient');

    // Verify 9 interactive feature checkboxes are checked by default and toggle cleanly.
    const featureCheckboxes = page.locator('#view-home .feature-grid peg-checkbox');
    await expect(featureCheckboxes).toHaveCount(9);
    for (let i = 1; i <= 9; i += 1) {
      const cb = page.locator(`#feat-${i}`);
      await expect(cb).toHaveJSProperty('checked', true);
      await expect(cb).toHaveAttribute('sparks', '');
    }

    await page.locator('#feat-1').getByRole('checkbox').click();
    await expect(page.locator('#feat-1')).toHaveJSProperty('checked', false);
    await page.locator('label[for="feat-1"]').click();
    await expect(page.locator('#feat-1')).toHaveJSProperty('checked', true);

    // Radix Colors link should not be nested inside the label and should not toggle feat-5.
    const radixLink = page.locator('#view-home .feature-grid').getByRole('link', { name: 'Radix Colors' });
    await expect(radixLink).toHaveAttribute('href', 'https://www.radix-ui.com/colors');
    const isLinkInsideLabel = await radixLink.evaluate((el) => el.closest('label') !== null);
    expect(isLinkInsideLabel).toBe(false);

    // SKILL.md link in feat-9 should point to GitHub and not be nested inside the label.
    const skillLink = page.locator('#view-home .feature-grid').getByRole('link', { name: 'SKILL.md' });
    await expect(skillLink).toHaveAttribute('href', 'https://github.com/cgagliardi/peg-wc/blob/main/SKILL.md');
    const isSkillLinkInsideLabel = await skillLink.evaluate((el) => el.closest('label') !== null);
    expect(isSkillLinkInsideLabel).toBe(false);

    // Install tabs: click and keyboard (LTR + RTL), plus syntax highlighting spans.
    const htmlTab = page.locator('#view-home').getByRole('tab', { name: 'Plain HTML' });
    const npmTab = page.locator('#view-home').getByRole('tab', { name: 'npm / SCSS / TypeScript' });
    const htmlPanel = page.locator('#panel-install-html');
    const npmPanel = page.locator('#panel-install-npm');

    await expect(htmlTab).toHaveAttribute('aria-selected', 'true');
    await expect(npmTab).toHaveAttribute('aria-selected', 'false');
    await expect(htmlPanel).toBeVisible();
    await expect(npmPanel).toBeHidden();

    // Check highlight.js spans and raw text preservation on HTML snippet.
    const htmlHljsCount = await page.locator('#install-html-code .hljs-name, #install-html-code .hljs-attr, #install-html-code .hljs-string').count();
    expect(htmlHljsCount).toBeGreaterThan(0);
    await expect(page.locator('#install-html-code')).toContainText('https://cdn.jsdelivr.net/npm/peg-wc/dist/peg-wc.js');
    await expect(page.locator('#install-html-code')).not.toContainText('type="module"');
    await page.locator('#view-home').getByRole('radio', { name: 'Non-blocking (ES module)' }).click();
    await page.locator('#view-home').getByRole('radio', { name: 'Individual components' }).click();
    await expect(page.locator('#install-html-code')).toContainText(
      '<script type="module" src="https://cdn.jsdelivr.net/npm/peg-wc/dist/button.mjs"></script>',
    );
    await page.locator('#view-home').getByRole('radio', { name: 'Blocking (classic script)' }).click();
    await page.locator('#view-home').getByRole('radio', { name: 'All components' }).click();
    await expect(page.locator('#install-html-code')).toContainText('https://cdn.jsdelivr.net/npm/peg-wc/dist/peg-wc.js');

    await npmTab.click();
    await expect(npmTab).toHaveAttribute('aria-selected', 'true');
    await expect(npmPanel).toBeVisible();
    await expect(htmlPanel).toBeHidden();
    expect(await page.locator('#install-npm-scss .hljs-keyword, #install-npm-scss .hljs-string').count()).toBeGreaterThan(0);
    expect(await page.locator('#install-npm-ts .hljs-keyword, #install-npm-ts .hljs-string').count()).toBeGreaterThan(0);

    // Keyboard navigation in LTR.
    await npmTab.focus();
    await npmTab.press('ArrowLeft');
    await expect(htmlTab).toHaveAttribute('aria-selected', 'true');
    await expect(htmlTab).toBeFocused();
    await htmlTab.press('ArrowRight');
    await expect(npmTab).toHaveAttribute('aria-selected', 'true');
    await expect(npmTab).toBeFocused();

    // Keyboard navigation in RTL flips ArrowLeft/ArrowRight.
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    await npmTab.focus();
    await npmTab.press('ArrowRight');
    await expect(htmlTab).toHaveAttribute('aria-selected', 'true');
    await expect(htmlTab).toBeFocused();
    await htmlTab.press('ArrowLeft');
    await expect(npmTab).toHaveAttribute('aria-selected', 'true');
    await expect(npmTab).toBeFocused();
    await page.evaluate(() => document.documentElement.removeAttribute('dir'));

    // Hero CTA navigation to Demo and API, returning to hashless Home via brand-name.
    await page.locator('#view-home .home-cta').getByRole('link', { name: 'Explore Demos' }).click();
    await expect(page).toHaveURL(/#demo$/);
    await expect(page.locator('#view-demo')).toBeVisible();
    await expect(page.locator('#view-home')).toBeHidden();
    await expect(page.locator('#nav-demo')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#nav-api')).not.toHaveAttribute('aria-current');

    // Active nav link uses clear accent styling, bold weight, and tinted background (without underline).
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const demo = document.getElementById('nav-demo')!;
          const api = document.getElementById('nav-api')!;
          const demoStyle = getComputedStyle(demo);
          const apiStyle = getComputedStyle(api);
          return {
            weightOk: Number(demoStyle.fontWeight) >= 600,
            bgChanged:
              demoStyle.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
              demoStyle.backgroundColor !== apiStyle.backgroundColor,
            colorChanged: demoStyle.color !== apiStyle.color,
            afterContent: getComputedStyle(demo, '::after').content,
          };
        }),
      )
      .toEqual({
        weightOk: true,
        bgChanged: true,
        colorChanged: true,
        afterContent: 'none',
      });

    await page.locator('.brand-name').click();
    expect(new URL(page.url()).hash).toBe('');
    await expect(page.locator('#view-home')).toBeVisible();
    await expect(page.locator('#nav-demo')).not.toHaveAttribute('aria-current');
    await expect(page.locator('#nav-api')).not.toHaveAttribute('aria-current');
    await expect(page.locator('.brand-name')).not.toHaveAttribute('aria-current');

    await page.locator('#view-home .home-cta').getByRole('link', { name: 'API Reference' }).click();
    await expect(page).toHaveURL(/#api$/);
    await expect(page.locator('#view-api')).toBeVisible();
    await expect(page.locator('#nav-api')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#nav-demo')).not.toHaveAttribute('aria-current');

    await page.locator('.brand-name').click();
    expect(new URL(page.url()).hash).toBe('');
    await expect(page.locator('#view-home')).toBeVisible();
    await expect(page.locator('#nav-api')).not.toHaveAttribute('aria-current');
  });

  test('blocks render until docs scripts initialize and starts home checkboxes checked without animation', async ({ page }) => {
    await page.goto(DOCS_URL);

    await expect(page.locator('script[src="/dist/index.mjs"]')).toHaveAttribute('blocking', 'render');
    await expect(page.locator('script[src="/docs/docs.js"]')).toHaveAttribute('blocking', 'render');

    const readyState = await page.evaluate(() => ({
      isLoading: document.documentElement.classList.contains('docs-loading'),
      bodyVisibility: getComputedStyle(document.body).visibility,
      boxes: [...document.querySelectorAll('#view-home .feature-grid peg-checkbox')].map((el) => ({
        checkedAttr: el.hasAttribute('checked'),
        checked: (el as HTMLElement & { checked: boolean }).checked,
        rising: Boolean(el.shadowRoot?.querySelector('.is-rising')),
        burst: Boolean(el.shadowRoot?.querySelector('.burst')),
      })),
    }));

    expect(readyState.isLoading).toBe(false);
    expect(readyState.bodyVisibility).toBe('visible');
    expect(readyState.boxes).toHaveLength(9);
    for (const item of readyState.boxes) {
      expect(item).toEqual({ checkedAttr: true, checked: true, rising: false, burst: false });
    }
  });

  test('switches between Demo and API views via hash links without reloading', async ({ page }) => {
    await page.goto(`${DOCS_URL}#demo`);

    await expect(page.locator('#view-demo')).toBeVisible();
    await expect(page.locator('#view-api')).toBeHidden();
    await expect(page.locator('#view-home')).toBeHidden();
    for (const id of [
      'demo-button',
      'demo-toggle-button',
      'demo-input',
      'demo-textarea',
      'demo-select',
      'demo-date-picker',
      'demo-checkbox',
      'demo-radio',
      'demo-toggle',
      'demo-slider',
    ]) {
      await expect(page.locator(`#${id}`)).toBeVisible();
    }

    await page.locator('#demo-button a.api-link').click();
    await expect(page).toHaveURL(/#api-button$/);
    await expect(page.locator('#view-api')).toBeVisible();
    await expect(page.locator('#view-demo')).toBeHidden();
    await expect(page.locator('#nav-api')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#global-github').getByRole('link', { name: 'GitHub repository' })).toBeVisible();

    await page.locator('#nav-demo').click();
    await expect(page.locator('#view-demo')).toBeVisible();
    await expect(page.locator('#view-api')).toBeHidden();
    await expect(page.locator('#nav-demo')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#global-github').getByRole('link', { name: 'GitHub repository' })).toBeVisible();
  });

  test('applies global Theme, Color preset, and Demo-scoped RTL controls live', async ({ page }) => {
    await page.goto(`${DOCS_URL}#demo`);

    const themeBtn = page.locator('#global-theme');
    await expect(page.locator('html')).toHaveAttribute('data-peg-theme', 'light');
    const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    await themeBtn.getByRole('button', { name: 'Dark mode' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-peg-theme', 'dark');
    await expect(themeBtn.getByRole('button', { name: 'Dark mode' })).toHaveAttribute('aria-pressed', 'true');
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).not.toBe(lightBg);

    await themeBtn.getByRole('button', { name: 'Dark mode' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-peg-theme', 'light');
    await expect(themeBtn.getByRole('button', { name: 'Dark mode' })).toHaveAttribute('aria-pressed', 'false');
    const defaultAccent = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--peg-color-accent').trim(),
    );

    const logo = page.locator('.brand-logo');
    await expect(logo).toBeVisible();
    const logoPill = logo.locator('.logo-pill');
    const defaultLogoFill = await logoPill.evaluate((el) => getComputedStyle(el).fill);
    expect(defaultLogoFill).toBe('rgb(33, 131, 88)');

    const presetHost = page.locator('#global-preset');
    const presetValue = await presetHost.evaluate(
      (el) => (el as HTMLElement & { value: string }).value,
    );
    expect(presetValue).toBe('green');
    const presetMeta = await presetHost.evaluate((el) => {
      const groups = [...el.querySelectorAll('optgroup')].map((g) => ({
        label: g.label,
        count: g.querySelectorAll('option').length,
      }));
      const options = [...el.querySelectorAll('option')];
      const values = options.map((o) => o.value);
      const swatchCount = options.filter((o) => o.querySelector('[slot="icon"]')).length;
      const renderedSwatchCount = el.shadowRoot?.querySelectorAll('.option .icon').length ?? 0;
      return {
        groups,
        total: options.length,
        swatchCount,
        renderedSwatchCount,
        hasDefault: values.includes('default'),
      };
    });
    expect(presetMeta.hasDefault).toBe(false);
    expect(presetMeta.total).toBe(31);
    expect(presetMeta.swatchCount).toBe(31);
    expect(presetMeta.renderedSwatchCount).toBe(31);
    expect(presetMeta.groups).toEqual([
      { label: 'Colors', count: 25 },
      { label: 'Neutrals', count: 6 },
    ]);

    await expect(page.locator('#install-html-code')).toContainText(
      '\n<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peg-wc/dist/themes/green.css" />',
    );
    await expect(page.locator('#install-npm-scss')).toContainText(
      "\n@use 'peg-wc/themes/green.css';",
    );
    await chooseSelectOption(presetHost, 'Blue');
    await expect(page.locator('#peg-preset-link')).toHaveAttribute('href', '/dist/themes/blue.css');
    await expect(page.locator('#install-html-code')).toContainText(
      '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peg-wc/dist/themes/blue.css" />',
    );
    await expect(page.locator('#api-install-html-theme')).toContainText(
      '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peg-wc/dist/themes/blue.css" />',
    );
    await expect(page.locator('#install-npm-scss')).toContainText("@use 'peg-wc/themes/blue.css';");
    await expect(page.locator('#api-install-npm-scss')).toContainText("@use 'peg-wc/themes/blue.css';");
    await expect
      .poll(async () =>
        page.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue('--peg-color-accent').trim(),
        ),
      )
      .not.toBe(defaultAccent);
    await expect
      .poll(async () => logoPill.evaluate((el) => getComputedStyle(el).fill))
      .not.toBe(defaultLogoFill);

    const rtlToggle = page.getByRole('switch', { name: 'RTL' });
    await expect(rtlToggle).toBeVisible();
    await rtlToggle.click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const rtlState = await page.evaluate(() => ({
      rootDir: getComputedStyle(document.documentElement).direction,
      buttonDir: getComputedStyle(
        document.getElementById('preview-button')!.shadowRoot!.querySelector('.control')!,
      ).direction,
      codeDir: getComputedStyle(document.querySelector('.code-block')!).direction,
    }));
    expect(rtlState).toEqual({
      rootDir: 'rtl',
      buttonDir: 'rtl',
      codeDir: 'ltr',
    });

    // RTL toggle hides and resets direction on API/Home, then restores on Demo.
    await page.locator('#nav-api').click();
    await expect(page.locator('#global-rtl')).toBeHidden();
    await expect(page.locator('html')).not.toHaveAttribute('dir');
    await expect(
      page.locator('#api-theming').getByRole('link', { name: 'Radix Colors' }),
    ).toHaveAttribute('href', 'https://www.radix-ui.com/colors');

    await page.locator('#nav-demo').click();
    await expect(rtlToggle).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

    await rtlToggle.click();
    await expect(page.locator('html')).not.toHaveAttribute('dir');
    const ltrDir = await page.evaluate(() => getComputedStyle(document.documentElement).direction);
    expect(ltrDir).toBe('ltr');
  });

  test('serves SVG favicon matching the mounted-pill logo', async ({ page, request }) => {
    await page.goto(DOCS_URL);

    const favicon = page.locator('link[rel="icon"][type="image/svg+xml"]');
    await expect(favicon).toHaveAttribute('href', '/docs/logo.svg');

    const response = await request.get('/docs/logo.svg');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/svg+xml');

    const githubResponse = await request.get('/docs/github.svg');
    expect(githubResponse.status()).toBe(200);
    expect(githubResponse.headers()['content-type']).toContain('image/svg+xml');
  });

  test('randomizes 1-3 pegboard logo objects on icon click without navigating', async ({ page }) => {
    await page.goto(`${DOCS_URL}#api`);
    await expect(page.locator('#view-api')).toBeVisible();

    const shuffleBtn = page.getByRole('button', { name: 'Randomize pegboard logo' });
    const readLayout = async () =>
      page.evaluate(() => {
        const nodes = [...document.querySelectorAll('#logo-pegs .logo-peg')];
        return nodes.map((el) => ({
          tag: el.tagName.toLowerCase(),
          peg: el.getAttribute('data-peg') ?? '',
          leaving: el.classList.contains('is-leaving'),
          isDot: el.classList.contains('logo-dot'),
          isPill: el.classList.contains('logo-pill'),
        }));
      });

    let previousKey = (await readLayout())
      .map((item) => item.peg)
      .sort()
      .join('|');

    for (let click = 0; click < 5; click += 1) {
      await shuffleBtn.click();
      await expect(page).toHaveURL(/#api$/);
      await expect(page.locator('#view-api')).toBeVisible();

      await expect
        .poll(async () => {
          const items = await readLayout();
          if (items.length === 0 || items.some((item) => item.leaving)) {
            return '';
          }
          return items
            .map((item) => item.peg)
            .sort()
            .join('|');
        })
        .not.toMatch(new RegExp(`^(?:${previousKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|)$`));

      const items = await readLayout();
      expect(items.length).toBeGreaterThanOrEqual(1);
      expect(items.length).toBeLessThanOrEqual(3);

      const usedCells = new Set<string>();
      for (const item of items) {
        const match = /^(dot|pill):([0-2]),([0-2])$/.exec(item.peg);
        expect(match).not.toBeNull();
        const type = match![1];
        const col = Number(match![2]);
        const row = Number(match![3]);

        if (type === 'dot') {
          expect(item.tag).toBe('circle');
          expect(item.isDot).toBe(true);
          expect(usedCells.has(`${col},${row}`)).toBe(false);
          usedCells.add(`${col},${row}`);
        } else {
          expect(item.tag).toBe('rect');
          expect(item.isPill).toBe(true);
          expect(col).toBeLessThan(2);
          expect(usedCells.has(`${col},${row}`)).toBe(false);
          expect(usedCells.has(`${col + 1},${row}`)).toBe(false);
          usedCells.add(`${col},${row}`);
          usedCells.add(`${col + 1},${row}`);
        }
      }

      previousKey = items
        .map((item) => item.peg)
        .sort()
        .join('|');
    }

    await page.locator('.brand-name').click();
    expect(new URL(page.url()).hash).toBe('');
    await expect(page.locator('#view-home')).toBeVisible();
  });

  test('updates live preview and HTML snippet when demo controls change', async ({ page }) => {
    await page.goto(`${DOCS_URL}#demo`);

    const btnCard = page.locator('#demo-button');
    for (const label of ['Primary', 'Secondary', 'Outline', 'Ghost']) {
      await expect(btnCard.getByRole('button', { name: label })).toBeVisible();
    }
    await expect(page.locator('#code-button')).toContainText('variant="secondary"');
    await expect(page.locator('#code-button')).toContainText('variant="outline"');
    await expect(page.locator('#code-button')).toContainText('variant="ghost"');

    await chooseSelectOption(btnCard.locator('#btn-opt-icon'), 'icon-only');
    await expect(page.locator('#preview-button')).toHaveAttribute('aria-label', 'Primary');
    await expect(page.locator('#code-button')).toContainText('slot="icon"');
    await expect(page.locator('#code-button')).toContainText('aria-label="Primary"');

    await btnCard.getByRole('checkbox', { name: 'disabled' }).click();
    await expect(page.locator('#preview-button').getByRole('button')).toBeDisabled();
    await expect(page.locator('#code-button')).toContainText('disabled');

    await btnCard.getByRole('checkbox', { name: 'loading' }).click();
    await expect(page.locator('#preview-button')).toHaveAttribute('loading', '');
    await expect(page.locator('#preview-button').getByRole('button')).toBeDisabled();
    await expect(btnCard.getByRole('checkbox', { name: 'disabled' })).toBeChecked();
    await expect(btnCard.getByRole('checkbox', { name: 'disabled' })).toBeDisabled();
    await expect(page.locator('#code-button')).toContainText('loading');
    await expect(page.locator('#code-button')).toContainText('disabled');

    await btnCard.getByRole('checkbox', { name: 'loading' }).click();
    await expect(page.locator('#preview-button')).not.toHaveAttribute('loading');
    await expect(btnCard.getByRole('checkbox', { name: 'disabled' })).toBeEnabled();
    await expect(btnCard.getByRole('checkbox', { name: 'disabled' })).toBeChecked();

    await btnCard.getByRole('checkbox', { name: 'href' }).click();
    await expect(page.locator('#preview-button').getByRole('link')).toHaveAttribute(
      'href',
      'https://example.com',
    );
    await expect(page.locator('#code-button')).toContainText('href="https://example.com"');
    await expect(page.locator('#code-button')).not.toContainText('disabled');

    const inputCard = page.locator('#demo-input');
    await chooseSelectOption(inputCard.locator('#input-opt-icon'), 'end (clickable)');
    await expect(page.locator('#code-input')).toContainText('slot="end"');
    await expect(page.locator('#code-input')).toContainText('src="./search.svg"');
    const searchBtn = inputCard.getByRole('button', { name: 'Search' });
    const searchImgBox = await searchBtn.locator('img').boundingBox();
    expect(searchImgBox).not.toBeNull();
    expect(searchImgBox!.width).toBeGreaterThanOrEqual(12);
    expect(Math.abs(searchImgBox!.width - searchImgBox!.height)).toBeLessThanOrEqual(1);
    await searchBtn.click();
    await expect(page.locator('#input-icon-status')).toContainText('Search clicked.');

    await page.locator('#nav-api').click();
    await expect(page.locator('#api-button')).toContainText('loading');
    await expect(page.locator('#api-button').getByRole('heading', { name: 'Accessibility' })).toBeVisible();
    await expect(page.locator('#api-toggle-button')).toContainText('aria-pressed');
    await expect(page.locator('#api-input')).toContainText('slot="start"');
    await expect(page.locator('#api-input')).toContainText('slot="end"');

    await page.locator('#nav-demo').click();
    const tbCard = page.locator('#demo-toggle-button');
    await tbCard.getByRole('button', { name: 'Outline' }).click();
    await expect(tbCard.getByRole('button', { name: 'Outline' })).toHaveAttribute('aria-pressed', 'true');
    await expect(tbCard.getByRole('button', { name: 'Ghost' })).toHaveAttribute('aria-pressed', 'true');
    await expect(tbCard.getByRole('checkbox', { name: 'pressed' })).toBeChecked();
    await expect(page.locator('#code-toggle-button')).toContainText('pressed');
    await chooseSelectOption(tbCard.locator('#tb-opt-icon'), 'icon-only');
    await expect(page.locator('#code-toggle-button')).toContainText('aria-label="Dark mode"');
    await expect(page.locator('#code-toggle-button')).toContainText('slot="icon-pressed"');
    const selectCard = page.locator('#demo-select');
    await selectCard.getByRole('checkbox', { name: 'icons' }).click();
    await expect(page.locator('#code-select')).toContainText('slot="icon"');
    const previewHasIcons = await page.evaluate(
      () => (document.getElementById('preview-select')?.shadowRoot?.querySelectorAll('.option .icon').length ?? 0) === 3,
    );
    expect(previewHasIcons).toBe(true);

    await selectCard.getByRole('button', { name: 'Test invalid' }).click();
    const selectIsInvalid = await page.evaluate(
      () => document.getElementById('preview-select')?.shadowRoot?.querySelector('.field')?.classList.contains('is-invalid') ?? false,
    );
    expect(selectIsInvalid).toBe(true);

    const dpCard = page.locator('#demo-date-picker');
    const dpInput = page.locator('#preview-date-picker').getByRole('combobox', { name: 'Event date' });
    await chooseSelectOption(dpCard.locator('#dp-opt-locale'), 'de-DE');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de-DE');
    await expect(dpInput).toHaveAttribute('placeholder', 'DD.MM.YYYY');
    await expect(page.locator('#code-date-picker')).toContainText('<html lang="de-DE">');
    await chooseSelectOption(dpCard.locator('#dp-opt-locale'), 'en (default)');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await dpCard.getByRole('button', { name: 'Test invalid' }).click();
    const dpIsInvalid = await page.evaluate(
      () => document.getElementById('preview-date-picker')?.shadowRoot?.querySelector('.field')?.classList.contains('is-invalid') ?? false,
    );
    expect(dpIsInvalid).toBe(true);

    const cbCard = page.locator('#demo-checkbox');
    await cbCard.getByRole('checkbox', { name: 'sparks' }).click();
    await expect(page.locator('#preview-checkbox')).toHaveAttribute('sparks', '');
    await expect(page.locator('#preview-checkbox')).toHaveJSProperty('checked', true);
    await expect(cbCard.getByRole('checkbox', { name: 'checked' })).toBeChecked();
    await expect(page.locator('#code-checkbox')).toContainText('sparks');
    await expect(page.locator('#code-checkbox')).toContainText('checked');
    await cbCard.getByRole('button', { name: 'Test invalid' }).click();
    const cbIsInvalid = await page.evaluate(
      () => document.getElementById('preview-checkbox')?.shadowRoot?.querySelector('.control')?.classList.contains('is-invalid') ?? false,
    );
    expect(cbIsInvalid).toBe(true);
    await cbCard.getByRole('checkbox', { name: 'Accept terms' }).click();
    const cbCleared = await page.evaluate(
      () => document.getElementById('preview-checkbox')?.shadowRoot?.querySelector('.control')?.classList.contains('is-invalid') ?? false,
    );
    expect(cbCleared).toBe(false);
    await expect(cbCard.getByRole('checkbox', { name: 'checked' })).not.toBeChecked();

    // When checked is already on, enabling sparks unchecks and re-checks to replay the burst.
    await cbCard.getByRole('checkbox', { name: 'checked' }).click();
    await cbCard.getByRole('checkbox', { name: 'sparks' }).click();
    await expect(page.locator('#preview-checkbox')).toHaveJSProperty('checked', true);
    await cbCard.getByRole('checkbox', { name: 'sparks' }).click();
    await expect(page.locator('#preview-checkbox')).toHaveJSProperty('checked', false);
    await expect(page.locator('#preview-checkbox')).toHaveJSProperty('checked', true);
    await expect(cbCard.getByRole('checkbox', { name: 'checked' })).toBeChecked();
    const hasBurstLayer = await page.evaluate(
      () => document.getElementById('preview-checkbox')?.shadowRoot?.querySelector('.burst') !== null,
    );
    expect(hasBurstLayer).toBe(true);

    const radioCard = page.locator('#demo-radio');
    await radioCard.getByRole('button', { name: 'Test invalid' }).click();
    const radioIsInvalid = await page.evaluate(
      () => document.getElementById('preview-radio-1')?.shadowRoot?.querySelector('.control')?.classList.contains('is-invalid') ?? false,
    );
    expect(radioIsInvalid).toBe(true);
    await radioCard.getByRole('radio', { name: 'Monthly' }).click();
    const radioCleared = await page.evaluate(
      () => document.getElementById('preview-radio-1')?.shadowRoot?.querySelector('.control')?.classList.contains('is-invalid') ?? false,
    );
    expect(radioCleared).toBe(false);

    const toggleCard = page.locator('#demo-toggle');
    await toggleCard.getByRole('button', { name: 'Test invalid' }).click();
    const toggleIsInvalid = await page.evaluate(
      () => document.getElementById('preview-toggle')?.shadowRoot?.querySelector('.control')?.classList.contains('is-invalid') ?? false,
    );
    expect(toggleIsInvalid).toBe(true);
    await toggleCard.getByRole('switch', { name: 'Email notifications' }).click();
    const toggleCleared = await page.evaluate(
      () => document.getElementById('preview-toggle')?.shadowRoot?.querySelector('.control')?.classList.contains('is-invalid') ?? false,
    );
    expect(toggleCleared).toBe(false);

    const sliderCard = page.locator('#demo-slider');
    await sliderCard.getByRole('checkbox', { name: 'ticks' }).click();
    await expect(page.locator('#preview-slider')).toHaveAttribute('ticks', '');
    await expect(page.locator('#code-slider')).toContainText('ticks');
  });

  test('renders borderless radio group fieldsets with legend aligned above options in LTR and RTL', async ({ page }) => {
    await page.goto(`${DOCS_URL}#demo`);

    const selectors = ['#demo-radio .form-fieldset', '#demo-form .form-fieldset'];

    for (const selector of selectors) {
      const ltr = await page.evaluate((sel) => {
        const fieldset = document.querySelector(sel)!;
        const legend = fieldset.querySelector('legend')!;
        const firstRadio = fieldset.querySelector('peg-radio')!;
        const style = getComputedStyle(fieldset);
        const legendBox = legend.getBoundingClientRect();
        const radioBox = firstRadio.getBoundingClientRect();
        return {
          borderTopStyle: style.borderTopStyle,
          borderTopWidth: style.borderTopWidth,
          legendTop: legendBox.top,
          legendBottom: legendBox.bottom,
          legendLeft: legendBox.left,
          radioTop: radioBox.top,
          radioLeft: radioBox.left,
        };
      }, selector);

      expect(ltr.borderTopStyle, selector).toBe('none');
      expect(ltr.borderTopWidth, selector).toBe('0px');
      expect(ltr.legendTop, selector).toBeLessThan(ltr.radioTop);
      expect(ltr.legendBottom, selector).toBeLessThanOrEqual(ltr.radioTop + 1);
      expect(Math.abs(ltr.legendLeft - ltr.radioLeft), selector).toBeLessThanOrEqual(1);
    }

    const rtlToggle = page.getByRole('switch', { name: 'RTL' });
    await rtlToggle.click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

    for (const selector of selectors) {
      const rtl = await page.evaluate((sel) => {
        const fieldset = document.querySelector(sel)!;
        const legend = fieldset.querySelector('legend')!;
        const firstRadio = fieldset.querySelector('peg-radio')!;
        const legendBox = legend.getBoundingClientRect();
        const radioBox = firstRadio.getBoundingClientRect();
        return {
          legendTop: legendBox.top,
          legendBottom: legendBox.bottom,
          legendRight: legendBox.right,
          radioTop: radioBox.top,
          radioRight: radioBox.right,
        };
      }, selector);

      expect(rtl.legendTop, selector).toBeLessThan(rtl.radioTop);
      expect(rtl.legendBottom, selector).toBeLessThanOrEqual(rtl.radioTop + 1);
      expect(Math.abs(rtl.legendRight - rtl.radioRight), selector).toBeLessThanOrEqual(1);
    }

    await rtlToggle.click();
    await expect(page.locator('html')).not.toHaveAttribute('dir');
  });

  test('uses unified rounded-box demo layout with vertical divider and always-visible full-width HTML', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(`${DOCS_URL}#demo`);

    const btnSection = page.locator('#demo-button');
    const inputSection = page.locator('#demo-input');
    const btnBox = await btnSection.boundingBox();
    const inputBox = await inputSection.boundingBox();
    expect(btnBox).not.toBeNull();
    expect(inputBox).not.toBeNull();
    expect(inputBox!.y - (btnBox!.y + btnBox!.height)).toBeGreaterThanOrEqual(40);

    // Zero HTML toggle buttons remain on the Demo view.
    await expect(page.locator('#view-demo .code-toggle-btn')).toHaveCount(0);

    const layout = btnSection.locator('.demo-layout');
    const layoutStyle = await layout.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        borderTopWidth: style.borderTopWidth,
        borderRadius: parseFloat(style.borderRadius),
      };
    });
    expect(layoutStyle.borderTopWidth).toBe('1px');
    expect(layoutStyle.borderRadius).toBeGreaterThan(0);

    const controlsBox = await btnSection.locator('.demo-controls').boundingBox();
    const stageBox = await btnSection.locator('.stage').boundingBox();
    const codeBox = await btnSection.locator('.code-block').boundingBox();
    expect(controlsBox).not.toBeNull();
    expect(stageBox).not.toBeNull();
    expect(codeBox).not.toBeNull();
    // Side-by-side with zero gap on desktop.
    expect(Math.abs(controlsBox!.x + controlsBox!.width - stageBox!.x)).toBeLessThanOrEqual(1);

    const paneStyles = await btnSection.evaluate((el) => ({
      controlsBg: getComputedStyle(el.querySelector('.demo-controls')!).backgroundColor,
      controlsBorderRight: getComputedStyle(el.querySelector('.demo-controls')!).borderRightWidth,
      stageBg: getComputedStyle(el.querySelector('.stage')!).backgroundColor,
      codeBg: getComputedStyle(el.querySelector('.code-block')!).backgroundColor,
    }));
    expect(paneStyles.controlsBorderRight).toBe('1px');
    expect(paneStyles.controlsBg).not.toBe('rgba(0, 0, 0, 0)');
    expect(paneStyles.stageBg).toBe('rgba(0, 0, 0, 0)');
    expect(paneStyles.codeBg).not.toBe('rgba(0, 0, 0, 0)');

    // Vertical button stack stays intact.
    const previewButtons = btnSection.locator('[data-preview-button]');
    const buttonBoxes = await previewButtons.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().top),
    );
    expect(buttonBoxes).toHaveLength(4);
    for (let i = 1; i < buttonBoxes.length; i += 1) {
      expect(buttonBoxes[i]!).toBeGreaterThan(buttonBoxes[i - 1]!);
    }

    // Every component demo shows full-width HTML and Copy button inside the rounded box.
    const componentIds = [
      'demo-button',
      'demo-toggle-button',
      'demo-input',
      'demo-textarea',
      'demo-select',
      'demo-date-picker',
      'demo-checkbox',
      'demo-radio',
      'demo-toggle',
      'demo-slider',
    ];
    for (const id of componentIds) {
      const section = page.locator(`#${id}`);
      const cBox = await section.locator('.demo-controls').boundingBox();
      const sBox = await section.locator('.stage').boundingBox();
      const kBox = await section.locator('.code-block').boundingBox();
      const copyBtn = section.locator('.copy-btn');
      const lBox = await section.locator('.demo-layout').boundingBox();

      await expect(section.locator('.code-block'), id).toBeVisible();
      await expect(copyBtn, id).toBeVisible();
      expect(kBox!.y, id).toBeGreaterThanOrEqual(Math.max(cBox!.y + cBox!.height, sBox!.y + sBox!.height) - 1);
      expect(Math.abs(kBox!.width - (cBox!.width + sBox!.width)), id).toBeLessThanOrEqual(1.5);

      const copyBox = await copyBtn.boundingBox();
      expect(copyBox!.x + copyBox!.width, id).toBeLessThanOrEqual(lBox!.x + lBox!.width + 0.5);
    }

    // Toggling loading updates the always-visible #code-button live.
    await btnSection.getByRole('checkbox', { name: 'loading' }).click();
    await expect(page.locator('#code-button')).toBeVisible();
    await expect(page.locator('#code-button')).toContainText('loading');
    await btnSection.getByRole('checkbox', { name: 'loading' }).click();

    // RTL flips controls to the right with a left vertical divider while keeping HTML LTR full-width.
    await page.getByRole('switch', { name: 'RTL' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const rtlControlsBox = await btnSection.locator('.demo-controls').boundingBox();
    const rtlStageBox = await btnSection.locator('.stage').boundingBox();
    const rtlCodeBox = await btnSection.locator('.code-block').boundingBox();
    expect(Math.abs(rtlStageBox!.x + rtlStageBox!.width - rtlControlsBox!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(rtlCodeBox!.width - (rtlControlsBox!.width + rtlStageBox!.width))).toBeLessThanOrEqual(1.5);
    const rtlStyles = await btnSection.evaluate((el) => ({
      controlsBorderLeft: getComputedStyle(el.querySelector('.demo-controls')!).borderLeftWidth,
      codeDir: getComputedStyle(el.querySelector('.code-block')!).direction,
    }));
    expect(rtlStyles).toEqual({
      controlsBorderLeft: '1px',
      codeDir: 'ltr',
    });
    await page.getByRole('switch', { name: 'RTL' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('dir');

    // Form Integration uses matching zero-gap side-by-side box.
    const formBox = await page.locator('#combined-form').boundingBox();
    const outputBox = await page.locator('.form-output-panel').boundingBox();
    expect(formBox).not.toBeNull();
    expect(outputBox).not.toBeNull();
    expect(Math.abs(formBox!.x + formBox!.width - outputBox!.x)).toBeLessThanOrEqual(1);

    // Mobile viewport keeps Copy buttons inside the box with zero horizontal page overflow.
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileNoOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(mobileNoOverflow).toBe(true);
    const mobileLayoutBox = await btnSection.locator('.demo-layout').boundingBox();
    const mobileCopyBox = await btnSection.locator('.copy-btn').boundingBox();
    expect(mobileCopyBox!.x + mobileCopyBox!.width).toBeLessThanOrEqual(
      mobileLayoutBox!.x + mobileLayoutBox!.width + 0.5,
    );
  });

  test('submits and resets combined FormData JSON demo', async ({ page }) => {
    await page.goto(`${DOCS_URL}#demo`);

    const form = page.locator('#combined-form');
    await form.getByRole('textbox', { name: 'Email (required)' }).fill('dev@example.com');
    await form.getByRole('checkbox', { name: 'Receive updates' }).click();
    await form.getByRole('button', { name: 'Submit form' }).click();

    await expect(page.locator('#form-output')).toContainText('"email": "dev@example.com"');
    await expect(page.locator('#form-output')).toContainText('"updates": "yes"');
    await expect(page.locator('#form-output')).toContainText('"digest": "weekly"');
    expect(await page.locator('#form-output .hljs-attr, #form-output .hljs-string').count()).toBeGreaterThan(0);

    await form.getByRole('button', { name: 'Reset' }).click();
    await expect(page.locator('#form-output')).toHaveText('Form reset.');
    await expect(form.getByRole('textbox', { name: 'Email (required)' })).toHaveValue('');
  });

  test('supports data-peg-theme on html, subtrees, and individual components', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    await page.goto(`${DOCS_URL}#demo`);

    const readControlColors = (id: string) =>
      page.evaluate((targetId) => {
        const root = document.getElementById(targetId)?.shadowRoot;
        const field = root?.querySelector('.field');
        const control = root?.querySelector('.control');
        if (!field || !control) {
          throw new Error(`Missing .field/.control for #${targetId}`);
        }
        return {
          backgroundColor: getComputedStyle(field).backgroundColor,
          color: getComputedStyle(control).color,
        };
      }, id);

    // Clear the docs shell's inline color-scheme so pure [data-peg-theme] CSS rules are exercised.
    await page.evaluate(() => {
      document.documentElement.style.colorScheme = '';
    });

    const lightColors = await readControlColors('preview-input');

    await page.evaluate(() => {
      document.documentElement.setAttribute('data-peg-theme', 'dark');
    });
    const darkColors = await readControlColors('preview-input');
    expect(darkColors.backgroundColor).not.toBe(lightColors.backgroundColor);
    expect(darkColors.color).not.toBe(lightColors.color);

    await page.evaluate(() => {
      document.documentElement.setAttribute('data-peg-theme', 'light');
      const wrap = document.createElement('div');
      wrap.id = 'theme-override-test';
      wrap.innerHTML = `
        <peg-input id="ov-direct-dark" data-peg-theme="dark" aria-label="Direct dark"></peg-input>
        <div data-peg-theme="dark">
          <peg-input id="ov-sub-dark" aria-label="Subtree dark"></peg-input>
          <peg-input id="ov-nested-light" data-peg-theme="light" aria-label="Nested light"></peg-input>
        </div>
        <peg-input id="ov-nested-system" data-peg-theme="system" aria-label="Nested system"></peg-input>
      `;
      document.body.append(wrap);
    });

    expect(await readControlColors('ov-direct-dark')).toEqual(darkColors);
    expect(await readControlColors('ov-sub-dark')).toEqual(darkColors);
    expect(await readControlColors('ov-nested-light')).toEqual(lightColors);

    await page.evaluate(() => {
      document.documentElement.setAttribute('data-peg-theme', 'dark');
    });
    expect(await readControlColors('ov-nested-system')).toEqual(lightColors);
  });

  test('shows sticky left sidebar on Demo and API desktop views and omits it on narrow viewports', async ({ page, browserName }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(DOCS_URL);

    // Home view has no sidebar.
    await expect(page.locator('#demo-side-nav')).toBeHidden();
    await expect(page.locator('#api-side-nav')).toBeHidden();

    // Demo view shows left sidebar with all 11 links in LTR.
    await page.locator('#nav-demo').click();
    const demoNav = page.locator('#demo-side-nav');
    await expect(demoNav).toBeVisible();
    await expect(page.locator('#api-side-nav')).toBeHidden();
    await expect(demoNav.locator('a')).toHaveCount(11);

    const demoIndicator = demoNav.locator('.side-nav-indicator');
    await expect(demoNav.locator('a[href="#demo-button"]')).toHaveAttribute('aria-current', 'true');
    await expect(demoIndicator).toHaveClass(/is-visible/);
    const indicatorTransition = await demoIndicator.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        timing: style.transitionTimingFunction,
        duration: style.transitionDuration,
        opacity: style.opacity,
      };
    });
    expect(indicatorTransition.opacity).toBe('1');
    expect(indicatorTransition.timing).toContain('cubic-bezier(0.2, 0.85, 0.25, 1)');
    expect(parseFloat(indicatorTransition.duration)).toBeGreaterThan(0);

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const ind = document.querySelector('#demo-side-nav .side-nav-indicator')!.getBoundingClientRect();
          const link = document.querySelector('#demo-side-nav a[href="#demo-button"]')!.getBoundingClientRect();
          return Math.max(Math.abs(ind.top - link.top), Math.abs(ind.height - link.height));
        }),
      )
      .toBeLessThanOrEqual(1.5);

    const demoLtrBoxes = await page.evaluate(() => ({
      nav: document.getElementById('demo-side-nav')!.getBoundingClientRect(),
      ul: document.querySelector('#demo-side-nav ul')!.getBoundingClientRect(),
      link: document.querySelector('#demo-side-nav a[href="#demo-input"]')!.getBoundingClientRect(),
      card: document.getElementById('demo-button')!.getBoundingClientRect(),
    }));
    expect(demoLtrBoxes.nav.right).toBeLessThanOrEqual(demoLtrBoxes.card.left);
    expect(demoLtrBoxes.link.left).toBeGreaterThanOrEqual(demoLtrBoxes.ul.left + 0.5);

    // RTL flips the sidebar and its indicator to the right (inline-start).
    await page.getByRole('switch', { name: 'RTL' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const demoRtlBoxes = await page.evaluate(() => ({
      nav: document.getElementById('demo-side-nav')!.getBoundingClientRect(),
      ul: document.querySelector('#demo-side-nav ul')!.getBoundingClientRect(),
      link: document.querySelector('#demo-side-nav a[href="#demo-input"]')!.getBoundingClientRect(),
      card: document.getElementById('demo-button')!.getBoundingClientRect(),
      indicator: document.querySelector('#demo-side-nav .side-nav-indicator')!.getBoundingClientRect(),
    }));
    expect(demoRtlBoxes.nav.left).toBeGreaterThanOrEqual(demoRtlBoxes.card.right);
    expect(demoRtlBoxes.link.right).toBeLessThanOrEqual(demoRtlBoxes.ul.right - 0.5);
    expect(Math.abs(demoRtlBoxes.indicator.right - demoRtlBoxes.nav.right)).toBeLessThanOrEqual(1.5);
    await page.getByRole('switch', { name: 'RTL' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('dir');

    // Clicking a sidebar link jumps, marks aria-current + bold active style, and glides indicator down.
    const formNavLink = demoNav.locator('a[href="#demo-form"]');
    await formNavLink.click();
    await expect(page).toHaveURL(/#demo-form$/);
    await expect(formNavLink).toHaveAttribute('aria-current', 'true');
    const formLinkWeight = await formNavLink.evaluate((el) => Number(getComputedStyle(el).fontWeight));
    expect(formLinkWeight).toBeGreaterThanOrEqual(600);
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const ind = document.querySelector('#demo-side-nav .side-nav-indicator')!.getBoundingClientRect();
          const link = document.querySelector('#demo-side-nav a[href="#demo-form"]')!.getBoundingClientRect();
          return Math.max(Math.abs(ind.top - link.top), Math.abs(ind.height - link.height));
        }),
      )
      .toBeLessThanOrEqual(1.5);
    const formTop = await page.evaluate(() => {
      const topbar = document.querySelector('.topbar')!.getBoundingClientRect();
      const card = document.getElementById('demo-form')!.getBoundingClientRect();
      return { cardTop: card.top, topbarBottom: topbar.bottom };
    });
    expect(formTop.cardTop).toBeGreaterThanOrEqual(formTop.topbarBottom - 2);

    // Scrolling back to top updates the active link and glides indicator back to #demo-button.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(demoNav.locator('a[href="#demo-button"]')).toHaveAttribute('aria-current', 'true');
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const ind = document.querySelector('#demo-side-nav .side-nav-indicator')!.getBoundingClientRect();
          const link = document.querySelector('#demo-side-nav a[href="#demo-button"]')!.getBoundingClientRect();
          return Math.max(Math.abs(ind.top - link.top), Math.abs(ind.height - link.height));
        }),
      )
      .toBeLessThanOrEqual(1.5);

    // Reduced motion disables the indicator transition.
    await page.evaluate(() => document.documentElement.setAttribute('data-peg-reduced-motion', ''));
    const reducedDuration = await demoIndicator.evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(parseFloat(reducedDuration)).toBe(0);
    await page.evaluate(() => document.documentElement.removeAttribute('data-peg-reduced-motion'));

    // API view replaces top .api-jump bar with left sidebar containing all 12 links.
    await page.locator('#nav-api').click();
    const apiNav = page.locator('#api-side-nav');
    await expect(apiNav).toBeVisible();
    await expect(page.locator('#demo-side-nav')).toBeHidden();
    await expect(page.locator('.api-jump')).toHaveCount(0);
    await expect(apiNav.locator('a')).toHaveCount(14);
    await expect(apiNav.locator('a[href="#api-install"]')).toHaveAttribute('aria-current', 'true');
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const ind = document.querySelector('#api-side-nav .side-nav-indicator')!.getBoundingClientRect();
          const link = document.querySelector('#api-side-nav a[href="#api-install"]')!.getBoundingClientRect();
          return Math.max(Math.abs(ind.top - link.top), Math.abs(ind.height - link.height));
        }),
      )
      .toBeLessThanOrEqual(1.5);

    const apiLtrBoxes = await page.evaluate(() => ({
      nav: document.getElementById('api-side-nav')!.getBoundingClientRect(),
      section: document.getElementById('api-install')!.getBoundingClientRect(),
    }));
    expect(apiLtrBoxes.nav.right).toBeLessThanOrEqual(apiLtrBoxes.section.left);

    const sassNavLink = apiNav.locator('a[href="#api-sass"]');
    await sassNavLink.click();
    await expect(page).toHaveURL(/#api-sass$/);
    await expect(sassNavLink).toHaveAttribute('aria-current', 'true');
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const ind = document.querySelector('#api-side-nav .side-nav-indicator')!.getBoundingClientRect();
          const link = document.querySelector('#api-side-nav a[href="#api-sass"]')!.getBoundingClientRect();
          return Math.max(Math.abs(ind.top - link.top), Math.abs(ind.height - link.height));
        }),
      )
      .toBeLessThanOrEqual(1.5);

    // Narrow and mobile viewports omit both sidebars with zero horizontal overflow.
    for (const viewport of [
      { width: 768, height: 900 },
      { width: 375, height: 812 },
    ]) {
      await page.setViewportSize(viewport);
      for (const navId of ['#nav-demo', '#nav-api']) {
        await page.locator(navId).click();
        await expect(demoNav).toBeHidden();
        await expect(apiNav).toBeHidden();
        const noOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        );
        expect(noOverflow, `no horizontal overflow on ${navId} at ${viewport.width}px`).toBe(true);
      }
    }

    // Mobile axe checks on Demo and API views.
    await page.locator('#nav-demo').click();
    await expectNoAxeViolations(page, browserName, 'axe violations on mobile Demo');
    await page.locator('#nav-api').click();
    await expectNoAxeViolations(page, browserName, 'axe violations on mobile API');
  });

  test('renders Installation first on API view, syncs Plain HTML/TypeScript tabs globally, and uses uniform tables and bulleted lists', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`${DOCS_URL}#api`);

    const firstSectionId = await page.locator('#view-api .api-section').first().getAttribute('id');
    expect(firstSectionId).toBe('api-install');
    await expect(page.locator('#api-install').getByRole('tab', { name: 'Plain HTML' })).toBeVisible();
    await expect(page.locator('#api-install').getByRole('tab', { name: 'npm / SCSS / TypeScript' })).toBeVisible();
    await expect(page.locator('#api-install-html-scripts')).toContainText('peg-wc.js');
    await expect(page.locator('#api-install')).not.toContainText('visibility: hidden');

    const loadComponentsLayout = await page.evaluate(() => {
      const codeBlock = document.getElementById('api-install-html-scripts')!.closest('.code-block')!;
      const options = document.querySelector('#panel-api-install-html .install-options')!;
      const codeRect = codeBlock.getBoundingClientRect();
      const optionsRect = options.getBoundingClientRect();
      const optionsStyle = getComputedStyle(options);
      return {
        optionsTop: optionsRect.top,
        codeBottom: codeRect.bottom,
        borderBlockStartWidth: optionsStyle.borderBlockStartWidth,
        borderBlockEndWidth: optionsStyle.borderBlockEndWidth,
      };
    });
    expect(loadComponentsLayout.optionsTop).toBeGreaterThanOrEqual(loadComponentsLayout.codeBottom - 1);
    expect(loadComponentsLayout.borderBlockStartWidth).toBe('1px');
    expect(loadComponentsLayout.borderBlockEndWidth).toBe('0px');

    // Every Copy button in #api-install fits inside its card without clipping on desktop and mobile.
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 375, height: 812 },
    ]) {
      await page.setViewportSize(viewport);
      const installCard = page.locator('#api-install .install-card');
      const cardBox = await installCard.boundingBox();
      expect(cardBox).not.toBeNull();
      const copyBoxes = await page
        .locator('#panel-api-install-html .copy-btn')
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
      expect(copyBoxes).toHaveLength(2);
      for (const box of copyBoxes) {
        expect(box.right, `copy btn inside card at ${viewport.width}px`).toBeLessThanOrEqual(
          cardBox!.x + cardBox!.width + 0.5,
        );
      }
    }
    await page.setViewportSize({ width: 1280, height: 720 });

    const components = ['button', 'toggle-button', 'input', 'textarea', 'select', 'date-picker', 'checkbox', 'radio', 'toggle', 'slider'];
    for (const name of components) {
      const section = page.locator(`#api-${name}`);
      await expect(section.getByRole('tab', { name: 'Plain HTML' })).toBeVisible();
      await expect(section.getByRole('tab', { name: 'TypeScript' })).toBeVisible();
      await expect(section.locator(`#import-${name}-html`)).toContainText('.js"');
      await expect(section.locator(`#import-${name}-html`)).not.toContainText('.iife.js');
      await expect(section.locator(`#import-${name}-html`)).not.toContainText('type="module"');
      await expect(section.locator('dl.api-meta')).toBeVisible();

      const tableWrap = section.locator('.table-wrap');
      await expect(tableWrap).toHaveAttribute('role', 'region');
      await expect(tableWrap).toHaveAttribute('tabindex', '0');
      const headers = await section.locator('thead th').allTextContents();
      expect(headers, `4-column headers on #api-${name}`).toEqual([
        'Attribute / Property',
        'Type',
        'Default',
        'Notes',
      ]);
    }

    // Toggling TypeScript mid-page syncs every tablist globally without jumping scroll position.
    const cbTsTab = page.locator('#tab-api-checkbox-ts');
    await cbTsTab.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const beforeTop = await cbTsTab.evaluate((el) => el.getBoundingClientRect().top);
    await cbTsTab.click();
    const afterTop = await cbTsTab.evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(afterTop - beforeTop)).toBeLessThanOrEqual(2);

    const allSyncedToTs = await page.evaluate(() => {
      const groups = [...document.querySelectorAll('[data-sync-tabs="code-mode"]')];
      return (
        groups.length === 12 &&
        groups.every(
          (group) =>
            group.querySelector('[data-tab-mode="ts"]')?.getAttribute('aria-selected') === 'true' &&
            group.querySelector('[data-tab-mode="html"]')?.getAttribute('aria-selected') === 'false' &&
            !group.querySelector('[data-tab-panel="ts"]')?.hasAttribute('hidden') &&
            group.querySelector('[data-tab-panel="html"]')?.hasAttribute('hidden'),
        )
      );
    });
    expect(allSyncedToTs).toBe(true);

    // Clicking Plain HTML on another component switches all groups back.
    await page.locator('#tab-api-button-html').click();
    const allSyncedToHtml = await page.evaluate(() => {
      const groups = [...document.querySelectorAll('[data-sync-tabs="code-mode"]')];
      return groups.every(
        (group) =>
          group.querySelector('[data-tab-mode="html"]')?.getAttribute('aria-selected') === 'true' &&
          group.querySelector('[data-tab-panel="ts"]')?.hasAttribute('hidden'),
      );
    });
    expect(allSyncedToHtml).toBe(true);

    // Toggling script loading and bundle radios in #api-install syncs Home and component snippets.
    await page.locator('#api-install').getByRole('radio', { name: 'Non-blocking (ES module)' }).click();
    await page.locator('#api-install').getByRole('radio', { name: 'Individual components' }).click();
    await expect(page.locator('#api-install-html-scripts')).toContainText(
      '<script type="module" src="https://cdn.jsdelivr.net/npm/peg-wc/dist/button.mjs"></script>',
    );
    await expect(page.locator('#install-html-code')).toContainText('type="module"');
    await expect(page.locator('#import-button-html')).toContainText('button.mjs');
    await expect(page.locator('#import-toggle-button-html')).toContainText('button.mjs');
    await expect(page.locator('#import-textarea-html')).toContainText('input.mjs');
    await page.locator('#api-install').getByRole('radio', { name: 'Blocking (classic script)' }).click();
    await page.locator('#api-install').getByRole('radio', { name: 'All components' }).click();
    await expect(page.locator('#api-install-html-scripts')).toContainText('peg-wc.js');
    await expect(page.locator('#import-button-html')).toContainText('button.js');
    await expect(page.locator('#import-toggle-button-html')).toContainText('button.js');

    // Bulleted lists, MDN links, part descriptions, Light & Dark guide, and copyable guide code blocks.
    for (const id of ['#api-install', '#api-button', '#api-toggle-button', '#api-input', '#api-select']) {
      expect(await page.locator(`${id} ul.api-list li`).count(), `bullets in ${id}`).toBeGreaterThan(0);
    }
    await expect(
      page.locator('#api-button .api-meta').getByRole('link', { name: 'CSS Parts' }),
    ).toHaveAttribute(
      'href',
      'https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/::part',
    );
    await expect(
      page.locator('#api-button .api-meta').getByRole('link', { name: 'Slots' }),
    ).toHaveAttribute(
      'href',
      'https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/slot',
    );
    expect(await page.locator('#api-button .api-meta li').count()).toBeGreaterThanOrEqual(3);
    await expect(
      page.locator('#api-theming').getByRole('heading', { name: 'Light & Dark Mode' }),
    ).toBeVisible();
    await expect(page.locator('#code-api-theme-attr')).toContainText('data-peg-theme="dark"');
    await expect(page.locator('#code-api-light-dark-modern')).toContainText('light-dark(');
    await expect(page.locator('#code-api-light-dark')).toContainText('prefers-color-scheme: dark');
    await expect(page.locator('#api-theming .copy-btn')).toHaveCount(4);
    await expect(page.locator('#api-sass .copy-btn')).toBeVisible();
  });

  async function setDocsTheme(
    page: import('@playwright/test').Page,
    mode: 'light' | 'dark',
  ): Promise<void> {
    const currentMode = await page.locator('html').getAttribute('data-peg-theme');
    if (currentMode !== mode) {
      await page.locator('#global-theme').getByRole('button').click();
    }
    await expect(page.locator('html')).toHaveAttribute('data-peg-theme', mode);
  }

  test('has no axe accessibility violations on Home view in light, dark, and RTL modes', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Axe audits run on Chromium only');
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(DOCS_URL);
    const htmlTab = page.locator('#view-home').getByRole('tab', { name: 'Plain HTML' });
    const npmTab = page.locator('#view-home').getByRole('tab', { name: 'npm / SCSS / TypeScript' });

    for (const mode of ['light', 'dark'] as const) {
      await setDocsTheme(page, mode);

      await htmlTab.click();
      await expectNoAxeViolations(page, browserName, `axe violations on Home Plain HTML (${mode})`);

      await npmTab.click();
      await expectNoAxeViolations(page, browserName, `axe violations on Home npm/SCSS/TS (${mode})`);
    }

    await setDocsTheme(page, 'light');
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));

    await htmlTab.click();
    await expectNoAxeViolations(page, browserName, 'axe violations on Home Plain HTML (rtl)');

    await npmTab.click();
    await expectNoAxeViolations(page, browserName, 'axe violations on Home npm/SCSS/TS (rtl)');
  });

  test('has no axe accessibility violations on Demo view in light, dark, and RTL modes', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Axe audits run on Chromium only');
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`${DOCS_URL}#demo`);

    for (const mode of ['light', 'dark'] as const) {
      await setDocsTheme(page, mode);

      await expectNoAxeViolations(page, browserName, `axe violations on Demo (${mode})`);

      await page.locator('#global-preset').getByRole('combobox').click();
      await expect(page.locator('#global-preset').getByRole('listbox')).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(() => {
            const menu = document.getElementById('global-preset')?.shadowRoot?.querySelector('.menu');
            return menu ? getComputedStyle(menu).opacity : '0';
          }),
        )
        .toBe('1');
      await expectNoAxeViolations(page, browserName, `axe violations on open Color selector (${mode})`);
      await page.locator('#global-preset').getByRole('combobox').press('Escape');
      await expect(page.locator('#global-preset').getByRole('listbox')).toBeHidden();
    }

    await setDocsTheme(page, 'light');
    await page.getByRole('switch', { name: 'RTL' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expectNoAxeViolations(page, browserName, 'axe violations on Demo (rtl)');
  });

  test('has no axe accessibility violations on API view in light, dark, and RTL modes', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Axe audits run on Chromium only');
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`${DOCS_URL}#api`);

    for (const mode of ['light', 'dark'] as const) {
      await setDocsTheme(page, mode);

      await page.locator('#tab-api-install-html').click();
      await expectNoAxeViolations(page, browserName, `axe violations on API Plain HTML (${mode})`);

      await page.locator('#tab-api-install-npm').click();
      await expectNoAxeViolations(page, browserName, `axe violations on API TypeScript (${mode})`);
    }

    await setDocsTheme(page, 'light');
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));

    await page.locator('#tab-api-install-html').click();
    await expectNoAxeViolations(page, browserName, 'axe violations on API Plain HTML (rtl)');

    await page.locator('#tab-api-install-npm').click();
    await expectNoAxeViolations(page, browserName, 'axe violations on API TypeScript (rtl)');
  });
});
