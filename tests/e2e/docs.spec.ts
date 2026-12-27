import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const DOCS_URL = '/docs/';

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

  test('applies global Theme, Color preset, and Reduced Motion controls live', async ({ page }) => {
    await page.goto(DOCS_URL);

    const themeSelect = page.getByRole('combobox', { name: 'Theme' });
    await themeSelect.selectOption('light');
    const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    await themeSelect.selectOption('dark');
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).not.toBe(lightBg);

    await themeSelect.selectOption('light');
    const defaultAccent = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--peg-color-accent').trim(),
    );

    const logo = page.locator('.brand-logo');
    await expect(logo).toBeVisible();
    const logoPill = logo.locator('.logo-pill');
    const defaultLogoFill = await logoPill.evaluate((el) => getComputedStyle(el).fill);

    const presetSelect = page.getByRole('combobox', { name: 'Color' });
    await presetSelect.selectOption('green');
    await expect(page.locator('#peg-preset-link')).toHaveAttribute('href', '/dist/themes/green.css');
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
  });

  test('serves SVG favicon matching the mounted-pill logo', async ({ page, request }) => {
    await page.goto(DOCS_URL);

    const favicon = page.locator('link[rel="icon"][type="image/svg+xml"]');
    await expect(favicon).toHaveAttribute('href', '/docs/logo.svg');

    const response = await request.get('/docs/logo.svg');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/svg+xml');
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

    await btnCard.getByRole('combobox', { name: 'icon' }).selectOption('only');
    await expect(page.locator('#preview-button')).toHaveAttribute('aria-label', 'Primary');
    await expect(page.locator('#code-button')).toContainText('slot="icon"');
    await expect(page.locator('#code-button')).toContainText('aria-label="Primary"');

    await btnCard.getByRole('checkbox', { name: 'disabled' }).click();
    await expect(page.locator('#preview-button').getByRole('button')).toBeDisabled();
    await expect(page.locator('#code-button')).toContainText('disabled');

    await btnCard.getByRole('checkbox', { name: 'href' }).click();
    await expect(page.locator('#preview-button').getByRole('link')).toHaveAttribute(
      'href',
      'https://example.com',
    );
    await expect(page.locator('#code-button')).toContainText('href="https://example.com"');
    await expect(page.locator('#code-button')).not.toContainText('disabled');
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
    const themeSelect = page.getByRole('combobox', { name: 'Theme' });

    for (const mode of ['light', 'dark'] as const) {
      await themeSelect.selectOption(mode);
      await page.locator('#nav-demo').click();
      const demoResults = await new AxeBuilder({ page }).analyze();
      expect(demoResults.violations, `axe violations on Demo (${mode})`).toEqual([]);

      await page.locator('#nav-api').click();
      const apiResults = await new AxeBuilder({ page }).analyze();
      expect(apiResults.violations, `axe violations on API (${mode})`).toEqual([]);
    }
  });
});
