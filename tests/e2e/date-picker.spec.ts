import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const FIXTURE_URL = '/tests/e2e/fixtures/date-picker.html';

test.describe('<peg-date-picker>', () => {
  test('auto-opens on focus keeping focus on input and shows current month when empty', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);
    const dp = page.locator('#dp-main');
    const input = dp.getByRole('combobox', { name: 'Event date' });

    await input.focus();
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await expect(dp.getByRole('dialog')).toBeVisible();

    const now = new Date();
    const expectedMonth = new Intl.DateTimeFormat('en-US', { month: 'long' }).format(now);
    const expectedYear = String(now.getFullYear());
    await expect(dp.locator('.text-tab').first()).toContainText(expectedMonth);
    await expect(dp.locator('.text-tab').nth(1)).toContainText(expectedYear);

    // Wait for popover fade-in to settle so axe measures true final contrast.
    await expect(dp.locator('#popover')).toHaveCSS('opacity', '1');
    const axeOpen = await new AxeBuilder({ page }).analyze();
    expect(axeOpen.violations).toEqual([]);
  });

  test('supports typing with and without slashes, clean Backspace, paste, and inline clear', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);
    const dp = page.locator('#dp-main');
    const input = dp.getByRole('combobox', { name: 'Event date' });

    // Measure empty width (inline clear hidden) before typing.
    const emptyBox = await dp.boundingBox();
    expect(emptyBox).not.toBeNull();
    expect(emptyBox!.width).toBeLessThanOrEqual(200);

    // Type raw digits (no slashes).
    await input.click();
    await input.pressSequentially('12132026');
    await expect(input).toHaveValue('12/13/2026');
    await expect(dp).toHaveJSProperty('value', '2026-12-13');

    // Width stays identical when inline clear button appears, and popover stays full calendar width.
    const filledBox = await dp.boundingBox();
    expect(filledBox).not.toBeNull();
    expect(Math.abs(filledBox!.width - emptyBox!.width)).toBeLessThanOrEqual(0.5);
    const popoverBox = await dp.getByRole('dialog').boundingBox();
    expect(popoverBox).not.toBeNull();
    expect(popoverBox!.width).toBeGreaterThanOrEqual(260);

    // Backspace past auto-inserted separator cleanly.
    await input.fill('');
    await input.pressSequentially('12');
    await expect(input).toHaveValue('12/');
    await input.press('Backspace');
    await expect(input).toHaveValue('1');

    // Type with single-digit segment + slash (auto-pads).
    await input.fill('');
    await input.pressSequentially('3/5/2026');
    await expect(input).toHaveValue('03/05/2026');
    await expect(dp).toHaveJSProperty('value', '2026-03-05');

    // Paste ISO date (define clipboardData directly so Firefox exposes getData() reliably).
    await input.evaluate((el) => {
      const evt = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(evt, 'clipboardData', {
        value: { getData: (type: string) => (type === 'text' || type === 'text/plain' ? '2026-12-13' : '') },
      });
      el.dispatchEvent(evt);
    });
    await expect(input).toHaveValue('12/13/2026');
    await expect(dp).toHaveJSProperty('value', '2026-12-13');

    // Inline clear button clears input & value without closing.
    await dp.locator('[part="clear"]').click();
    await expect(input).toHaveValue('');
    await expect(dp).toHaveJSProperty('value', '');
    await expect(input).toBeFocused();
  });

  test('first Enter closes open calendar without submitting; second Enter submits form', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);
    const dp = page.locator('#dp-main');
    const input = dp.getByRole('combobox', { name: 'Event date' });

    await input.click();
    await input.pressSequentially('12132026');
    await expect(dp.getByRole('dialog')).toBeVisible();

    await input.press('Enter');
    await expect(dp.getByRole('dialog')).toBeHidden();
    await expect(input).toBeFocused();
    expect(await page.evaluate(() => (window as unknown as { __submitCount: number }).__submitCount)).toBe(0);

    await input.press('Enter');
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __submitCount: number }).__submitCount))
      .toBe(1);
    const submitted = JSON.parse((await page.locator('#form-output').textContent()) ?? '{}');
    expect(submitted.event_date).toBe('2026-12-13');
  });

  test('supports ArrowDown into grid, Tab into popover, Escape without re-open, and Speed Picker jumps', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);
    const dp = page.locator('#dp-main');
    const input = dp.getByRole('combobox', { name: 'Event date' });

    await input.click();
    await input.pressSequentially('06152026');
    await expect(dp.getByRole('dialog')).toBeVisible();

    // ArrowDown enters the day grid on the selected date.
    await input.press('ArrowDown');
    await expect(dp.locator('.day[data-iso="2026-06-15"]')).toBeFocused();

    // ArrowRight moves focus to next day, Enter selects and closes.
    await page.keyboard.press('ArrowRight');
    await expect(dp.locator('.day[data-iso="2026-06-16"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dp).toHaveJSProperty('value', '2026-06-16');
    await expect(dp.getByRole('dialog')).toBeHidden();
    await expect(input).toBeFocused();

    // Escape closes without auto-reopening.
    await dp.locator('[part="toggle"]').click();
    await expect(dp.getByRole('dialog')).toBeVisible();
    await input.press('Escape');
    await expect(dp.getByRole('dialog')).toBeHidden();
    await expect(input).toBeFocused();

    // Tab enters popover controls; Month / Year triggers jump quickly.
    await dp.locator('[part="toggle"]').click();
    await input.press('Tab');
    await expect(dp.locator('.nav-btn').first()).toBeFocused();
    await dp.locator('.text-tab').first().click();
    await dp.locator('.choice', { hasText: 'Oct' }).click();
    await dp.locator('.text-tab').nth(1).click();
    await dp.locator('.choice', { hasText: '2027' }).click();
    await dp.locator('.day[data-iso="2027-10-05"]').click();
    await expect(dp).toHaveJSProperty('value', '2027-10-05');
    await expect(input).toHaveValue('10/05/2027');
  });

  test('reacts live to <html lang> changes and enforces min/max bounds, readonly, fieldset disabled, and reset', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);
    const bounded = page.locator('#dp-bounded');
    const boundedInput = bounded.getByRole('combobox', { name: 'Bounded date' });

    // Switch locale live to German.
    await page.evaluate(() => document.documentElement.setAttribute('lang', 'de-DE'));
    await expect(boundedInput).toHaveAttribute('placeholder', 'DD.MM.YYYY');
    await expect(boundedInput).toHaveValue('15.06.2026');

    // Switch locale live to Japanese.
    await page.evaluate(() => document.documentElement.setAttribute('lang', 'ja-JP'));
    await expect(boundedInput).toHaveAttribute('placeholder', 'YYYY/MM/DD');
    await expect(boundedInput).toHaveValue('2026/06/15');

    // Switch back to en-US and check min/max disabled days.
    await page.evaluate(() => document.documentElement.setAttribute('lang', 'en-US'));
    await boundedInput.click();
    await expect(bounded.locator('.day[data-iso="2026-06-09"]')).toBeDisabled();
    await expect(bounded.locator('.day[data-iso="2026-06-21"]')).toBeDisabled();
    await expect(bounded.locator('.day[data-iso="2026-06-15"]')).toBeEnabled();
    await boundedInput.press('Escape');

    // Range underflow validation.
    await boundedInput.fill('');
    await boundedInput.pressSequentially('06012026');
    const underflow = await bounded.evaluate(
      (el) => (el as HTMLElement & { checkValidity: () => boolean; validity: ValidityState }).validity.rangeUnderflow,
    );
    expect(underflow).toBe(true);

    // Reset restores initial attribute value.
    await page.locator('#btn-reset').click();
    await expect(bounded).toHaveJSProperty('value', '2026-06-15');
    await expect(boundedInput).toHaveValue('06/15/2026');

    // Readonly & fieldset disabled block editing and popover open.
    const roInput = page.locator('#dp-readonly').getByRole('combobox');
    await expect(roInput).toHaveAttribute('readonly', '');
    await roInput.click();
    await expect(page.locator('#dp-readonly').getByRole('dialog')).toBeHidden();

    const fsInput = page.locator('#dp-fs').getByRole('combobox');
    await expect(fsInput).toBeDisabled();

    // Closed-state accessibility check (wait for Reset button hover transition to settle).
    await page.mouse.move(0, 0);
    await expect(page.locator('#btn-reset')).not.toBeFocused();
    await expect
      .poll(() =>
        page.locator('#btn-reset').evaluate((el) =>
          el.shadowRoot
            ? el.shadowRoot.getAnimations().filter((a) => a.playState === 'running').length
            : 0,
        ),
      )
      .toBe(0);
    const axeClosed = await new AxeBuilder({ page }).analyze();
    expect(axeClosed.violations).toEqual([]);
  });

  test('defers visual invalid state until blur while typing or editing', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    const bounded = page.locator('#dp-bounded');
    const boundedInput = bounded.getByRole('combobox', { name: 'Bounded date' });
    const isMarkedInvalid = () =>
      bounded.evaluate((el) => ({
        field: el.shadowRoot?.querySelector('.field')?.classList.contains('is-invalid') ?? false,
        aria: el.shadowRoot?.querySelector('#control')?.getAttribute('aria-invalid') ?? null,
      }));

    // Typing a partial date should NOT visually invalidate while focused.
    await boundedInput.click();
    await boundedInput.fill('');
    await boundedInput.pressSequentially('061');
    await expect(boundedInput).toBeFocused();
    expect(await isMarkedInvalid()).toEqual({ field: false, aria: null });

    // Programmatic validity still reflects badInput immediately.
    const badInput = await bounded.evaluate(
      (el) => (el as HTMLElement & { validity: ValidityState }).validity.badInput,
    );
    expect(badInput).toBe(true);

    // Clicking outside (blur) reveals invalid styling and aria-invalid.
    await page.locator('h1').click();
    await expect.poll(isMarkedInvalid).toEqual({ field: true, aria: 'true' });

    // Typing again suppresses invalid styling until blur, and a valid date clears it.
    await boundedInput.click();
    await boundedInput.pressSequentially('5');
    await expect.poll(isMarkedInvalid).toEqual({ field: false, aria: null });
    await boundedInput.pressSequentially('2026');
    await page.locator('h1').click();
    await expect(bounded).toHaveJSProperty('value', '2026-06-15');
    await expect.poll(isMarkedInvalid).toEqual({ field: false, aria: null });
  });

  test('dismisses open calendar cleanly on outer page scroll', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await page.evaluate(() => {
      document.body.style.minHeight = '200vh';
      document.body.style.paddingTop = '220px';
    });

    const dp = page.locator('#dp-main');
    const input = dp.getByRole('combobox', { name: 'Event date' });
    await input.click();
    await expect(dp.getByRole('dialog')).toBeVisible();
    await expect(dp.locator('#popover')).toHaveCSS('opacity', '1');

    await page.evaluate(() => window.scrollTo(0, 120));
    await expect(dp.getByRole('dialog')).toBeHidden();
  });
});
