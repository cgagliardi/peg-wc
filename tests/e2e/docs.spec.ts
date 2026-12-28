import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const DOCS_URL = '/docs/';

async function chooseSelectOption(
  host: import('@playwright/test').Locator,
  optionName: string,
): Promise<void> {
  await host.getByRole('combobox').click();
  await host.getByRole('option', { name: optionName, exact: true }).click();
}

test.describe('Docs & Interactive Playground', () => {
  test('switches between Demo and API views via hash links without reloading', async ({ page }) => {
    await page.goto(DOCS_URL);

    await expect(page.locator('#view-demo')).toBeVisible();
    await expect(page.locator('#view-api')).toBeHidden();
    for (const id of [
      'demo-button',
      'demo-input',
      'demo-textarea',
      'demo-select',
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

    await page.locator('#nav-demo').click();
    await expect(page.locator('#view-demo')).toBeVisible();
    await expect(page.locator('#view-api')).toBeHidden();
    await expect(page.locator('#nav-demo')).toHaveAttribute('aria-current', 'page');
  });

  test('applies global Theme, Color preset, Reduced Motion, and RTL controls live', async ({ page }) => {
    await page.goto(DOCS_URL);

    const themeHost = page.locator('#global-theme');
    await chooseSelectOption(themeHost, 'Light');
    const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    await chooseSelectOption(themeHost, 'Dark');
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).not.toBe(lightBg);

    await chooseSelectOption(themeHost, 'Light');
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

    await chooseSelectOption(presetHost, 'Blue');
    await expect(page.locator('#peg-preset-link')).toHaveAttribute('href', '/dist/themes/blue.css');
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

    await page.getByRole('switch', { name: 'Reduced motion' }).click();
    const duration = await page.evaluate(() => {
      const btn = document.getElementById('preview-button')?.shadowRoot?.querySelector('.control');
      return btn ? getComputedStyle(btn).transitionDuration : null;
    });
    expect(duration?.split(',').every((part) => part.trim() === '0s')).toBe(true);

    const rtlToggle = page.getByRole('switch', { name: 'RTL' });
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

    await rtlToggle.click();
    await expect(page.locator('html')).not.toHaveAttribute('dir');
    const ltrDir = await page.evaluate(() => getComputedStyle(document.documentElement).direction);
    expect(ltrDir).toBe('ltr');

    await page.locator('#nav-api').click();
    await expect(
      page.locator('#api-theming').getByRole('link', { name: 'Radix Colors' }),
    ).toHaveAttribute('href', 'https://www.radix-ui.com/colors');
  });

  test('serves SVG favicon matching the mounted-pill logo', async ({ page, request }) => {
    await page.goto(DOCS_URL);

    const favicon = page.locator('link[rel="icon"][type="image/svg+xml"]');
    await expect(favicon).toHaveAttribute('href', '/docs/logo.svg');

    const response = await request.get('/docs/logo.svg');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/svg+xml');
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
    await expect(page).toHaveURL(/#demo$/);
    await expect(page.locator('#view-demo')).toBeVisible();
  });

  test('updates live preview and HTML snippet when demo controls change', async ({ page }) => {
    await page.goto(DOCS_URL);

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
    await expect(page.locator('#code-input')).toContainText('src="/docs/search.svg"');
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
    await expect(page.locator('#api-input')).toContainText('slot="start"');
    await expect(page.locator('#api-input')).toContainText('slot="end"');

    await page.locator('#nav-demo').click();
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

    const cbCard = page.locator('#demo-checkbox');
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
    await expect(page.locator('#code-checkbox')).toContainText('checked');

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
  });

  test('submits and resets combined FormData JSON demo', async ({ page }) => {
    await page.goto(DOCS_URL);

    const form = page.locator('#combined-form');
    await form.getByRole('textbox', { name: 'Email (required)' }).fill('dev@example.com');
    await form.getByRole('checkbox', { name: 'Receive updates' }).click();
    await form.getByRole('button', { name: 'Submit form' }).click();

    await expect(page.locator('#form-output')).toContainText('"email": "dev@example.com"');
    await expect(page.locator('#form-output')).toContainText('"updates": "yes"');
    await expect(page.locator('#form-output')).toContainText('"digest": "weekly"');

    await form.getByRole('button', { name: 'Reset' }).click();
    await expect(page.locator('#form-output')).toHaveText('Form reset.');
    await expect(form.getByRole('textbox', { name: 'Email (required)' })).toHaveValue('');
  });

  test('has no axe accessibility violations on Demo and API views in light and dark modes', async ({ page }) => {
    await page.goto(DOCS_URL);
    const themeHost = page.locator('#global-theme');
    const rtlToggle = page.getByRole('switch', { name: 'RTL' });

    for (const [mode, label] of [
      ['light', 'Light'],
      ['dark', 'Dark'],
    ] as const) {
      await chooseSelectOption(themeHost, label);
      await expect(themeHost.getByRole('listbox')).toBeHidden();
      await expect
        .poll(() =>
          page.evaluate(() => {
            const inner = document.getElementById('global-theme')?.shadowRoot?.querySelector('.inner');
            return inner ? getComputedStyle(inner).backgroundColor : '';
          }),
        )
        .toBe(await page.evaluate(() => getComputedStyle(document.body).backgroundColor));
      await page.locator('#nav-demo').click();
      const demoResults = await new AxeBuilder({ page }).analyze();
      expect(demoResults.violations, `axe violations on Demo (${mode})`).toEqual([]);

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
      const openPresetResults = await new AxeBuilder({ page }).analyze();
      expect(openPresetResults.violations, `axe violations on open Color selector (${mode})`).toEqual([]);
      await page.locator('#global-preset').getByRole('combobox').press('Escape');
      await expect(page.locator('#global-preset').getByRole('listbox')).toBeHidden();

      await page.locator('#nav-api').click();
      const apiResults = await new AxeBuilder({ page }).analyze();
      expect(apiResults.violations, `axe violations on API (${mode})`).toEqual([]);
    }

    await chooseSelectOption(themeHost, 'Light');
    await expect(themeHost.getByRole('listbox')).toBeHidden();
    await rtlToggle.click();
    await page.locator('#nav-demo').click();
    const rtlDemoResults = await new AxeBuilder({ page }).analyze();
    expect(rtlDemoResults.violations, 'axe violations on Demo (rtl)').toEqual([]);

    await page.locator('#nav-api').click();
    const rtlApiResults = await new AxeBuilder({ page }).analyze();
    expect(rtlApiResults.violations, 'axe violations on API (rtl)').toEqual([]);
  });
});
