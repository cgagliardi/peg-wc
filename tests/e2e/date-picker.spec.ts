import { expect, test } from '@playwright/test';
import { expectNoAxeViolations } from './helpers.ts';

const FIXTURE_URL = '/tests/e2e/fixtures/date-picker.html';

test.describe('<peg-date-picker>', () => {
  test('auto-opens on focus keeping focus on input and shows current month when empty', async ({
    page,
    browserName,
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
    await expect(dp.locator('.text-tab').first()).toContainText(expectedMonth);
    await expect(dp.locator('.text-tab').nth(1)).toContainText(String(now.getFullYear()));

    await expect(dp.locator('#popover')).toHaveCSS('opacity', '1');
    await expectNoAxeViolations(page, browserName, 'axe violations on open date picker');
  });

  test('supports typing with and without slashes, clean Backspace, paste, and inline clear', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);
    const dp = page.locator('#dp-main');
    const input = dp.getByRole('combobox', { name: 'Event date' });

    const emptyBox = await dp.boundingBox();
    expect(emptyBox).not.toBeNull();

    await input.click();
    await input.pressSequentially('12132026');
    await expect(input).toHaveValue('12/13/2026');
    await expect(dp).toHaveJSProperty('value', '2026-12-13');

    const filledBox = await dp.boundingBox();
    expect(Math.abs(filledBox!.width - emptyBox!.width)).toBeLessThanOrEqual(0.5);

    await input.fill('');
    await input.pressSequentially('12');
    await expect(input).toHaveValue('12/');
    await input.press('Backspace');
    await expect(input).toHaveValue('1');

    await input.fill('');
    await input.pressSequentially('3/5/2026');
    await expect(input).toHaveValue('03/05/2026');
    await expect(dp).toHaveJSProperty('value', '2026-03-05');

    await input.evaluate((el) => {
      const evt = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(evt, 'clipboardData', {
        value: { getData: (type: string) => (type === 'text' || type === 'text/plain' ? '2026-12-13' : '') },
      });
      el.dispatchEvent(evt);
    });
    await expect(input).toHaveValue('12/13/2026');
    await expect(dp).toHaveJSProperty('value', '2026-12-13');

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
    expect(await page.evaluate(() => (window as unknown as { __submitCount: number }).__submitCount)).toBe(0);

    await input.press('Enter');
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __submitCount: number }).__submitCount))
      .toBe(1);
    const submitted = JSON.parse((await page.locator('#form-output').textContent()) ?? '{}');
    expect(submitted.event_date).toBe('2026-12-13');
  });

  test('preserves keyboard focus on Prev/Next/Month/Year and supports ArrowDown + Speed Picker', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);
    const dp = page.locator('#dp-main');
    const input = dp.getByRole('combobox', { name: 'Event date' });

    await input.click();
    await input.pressSequentially('06152026');
    await expect(dp.getByRole('dialog')).toBeVisible();

    // Pressing Enter/Space on Next keeps focus on the Next button and updates live status.
    const nextBtn = dp.locator('.nav-btn[data-nav="next"]');
    await nextBtn.focus();
    await page.keyboard.press('Enter');
    await expect(nextBtn).toBeFocused();
    await expect(dp.locator('.text-tab').first()).toContainText('July');
    await expect(dp.locator('.sr-status')).toContainText('July 2026');

    const prevBtn = dp.locator('.nav-btn[data-nav="prev"]');
    await prevBtn.focus();
    await page.keyboard.press('Enter');
    await expect(prevBtn).toBeFocused();
    await expect(dp.locator('.text-tab').first()).toContainText('June');

    // ArrowDown enters the day grid; ArrowRight + Enter selects and closes.
    await input.focus();
    await input.press('ArrowDown');
    await expect(dp.locator('.day[data-iso="2026-06-15"]')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(dp).toHaveJSProperty('value', '2026-06-16');
    await expect(dp.getByRole('dialog')).toBeHidden();
    await expect(input).toBeFocused();

    // Speed Picker moves focus into the grid and back to days on selection.
    await dp.locator('[part="toggle"]').click();
    await dp.locator('.text-tab[data-tab="month"]').click();
    await expect(dp.locator('.choice.is-selected')).toBeFocused();
    await dp.locator('.choice', { hasText: 'Oct' }).click();
    await dp.locator('.text-tab[data-tab="year"]').click();
    await dp.locator('.choice', { hasText: '2027' }).click();
    await expect(dp.locator('.day[data-iso="2027-10-16"]')).toBeFocused();
    await dp.locator('.day[data-iso="2027-10-05"]').click();
    await expect(dp).toHaveJSProperty('value', '2027-10-05');
  });

  test('reacts live to <html lang>, supports label override attrs, enforces min/max/readonly/fieldset/reset, and hydrates DSD', async ({
    page,
    browserName,
  }) => {
    await page.goto(FIXTURE_URL);
    const bounded = page.locator('#dp-bounded');
    const boundedInput = bounded.getByRole('combobox', { name: 'Bounded date' });

    await page.evaluate(() => document.documentElement.setAttribute('lang', 'de-DE'));
    await expect(boundedInput).toHaveAttribute('placeholder', 'DD.MM.YYYY');
    await expect(boundedInput).toHaveValue('15.06.2026');
    await expect(bounded.locator('.foot-btn')).toHaveText('Heute');

    await page.evaluate(() => document.documentElement.setAttribute('lang', 'ja-JP'));
    await expect(boundedInput).toHaveAttribute('placeholder', 'YYYY/MM/DD');
    await expect(boundedInput).toHaveValue('2026/06/15');

    await page.evaluate(() => {
      document.documentElement.setAttribute('lang', 'en-US');
      const el = document.getElementById('dp-bounded')!;
      el.setAttribute('clear-label', 'Effacer');
      el.setAttribute('toggle-label', 'Calendrier');
      el.setAttribute('previous-label', 'Précédent');
      el.setAttribute('next-label', 'Suivant');
      el.setAttribute('today-label', 'Aujourd’hui');
    });
    await expect(bounded.locator('[part="clear"]')).toHaveAttribute('aria-label', 'Effacer');
    await expect(bounded.locator('[part="toggle"]')).toHaveAttribute('aria-label', 'Calendrier');
    await expect(bounded.locator('.nav-btn[data-nav="prev"]')).toHaveAttribute('aria-label', 'Précédent');
    await expect(bounded.locator('.nav-btn[data-nav="next"]')).toHaveAttribute('aria-label', 'Suivant');
    await expect(bounded.locator('.foot-btn')).toHaveText('Aujourd’hui');

    await boundedInput.click();
    await expect(bounded.locator('.day[data-iso="2026-06-09"]')).toBeDisabled();
    await expect(bounded.locator('.day[data-iso="2026-06-21"]')).toBeDisabled();
    await expect(bounded.locator('.day[data-iso="2026-06-15"]')).toBeEnabled();
    await boundedInput.press('Escape');

    await boundedInput.fill('');
    await boundedInput.pressSequentially('06012026');
    expect(
      await bounded.evaluate(
        (el) => (el as HTMLElement & { validity: ValidityState }).validity.rangeUnderflow,
      ),
    ).toBe(true);

    await page.locator('#btn-reset').click();
    await expect(bounded).toHaveJSProperty('value', '2026-06-15');
    await expect(boundedInput).toHaveValue('06/15/2026');

    const roInput = page.locator('#dp-readonly').getByRole('combobox');
    await expect(roInput).toHaveAttribute('readonly', '');
    await roInput.click();
    await expect(page.locator('#dp-readonly').getByRole('dialog')).toBeHidden();
    await expect(page.locator('#dp-fs').getByRole('combobox')).toBeDisabled();

    // DSD hydration reuses existing parts without duplicating actions/popover.
    const dsdCounts = await page.evaluate(() => {
      const tpl = document.createElement('template');
      tpl.innerHTML =
        '<peg-date-picker id="dp-dsd" aria-label="DSD Date"><template shadowrootmode="open">' +
        '<div class="field" part="field"><input id="control" class="control" part="control" />' +
        '<div class="actions"><button type="button" part="clear"></button><button type="button" part="toggle"></button></div></div>' +
        '<div id="popover" part="popover"></div>' +
        '</template></peg-date-picker>';
      document.querySelector('main')!.appendChild(tpl.content.cloneNode(true));
      const root = document.getElementById('dp-dsd')!.shadowRoot!;
      return {
        controls: root.querySelectorAll('[part="control"]').length,
        clears: root.querySelectorAll('[part="clear"]').length,
        toggles: root.querySelectorAll('[part="toggle"]').length,
        popovers: root.querySelectorAll('[part="popover"]').length,
      };
    });
    expect(dsdCounts).toEqual({ controls: 1, clears: 1, toggles: 1, popovers: 1 });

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
    await expectNoAxeViolations(page, browserName, 'axe violations on closed date picker');
  });

  test('keeps untouched required date picker clean and defers invalid state until blur while editing', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);
    const main = page.locator('#dp-main');
    main.evaluate((el) => el.setAttribute('required', ''));
    const mainInput = main.getByRole('combobox', { name: 'Event date' });
    await mainInput.focus();
    await page.locator('h1').click();
    expect(
      await main.evaluate(
        (el) => el.shadowRoot?.querySelector('.field')?.classList.contains('is-invalid') ?? false,
      ),
    ).toBe(false);

    const bounded = page.locator('#dp-bounded');
    const boundedInput = bounded.getByRole('combobox', { name: 'Bounded date' });
    const isMarkedInvalid = () =>
      bounded.evaluate((el) => ({
        field: el.shadowRoot?.querySelector('.field')?.classList.contains('is-invalid') ?? false,
        aria: el.shadowRoot?.querySelector('#control')?.getAttribute('aria-invalid') ?? null,
      }));

    await boundedInput.click();
    await boundedInput.fill('');
    await boundedInput.pressSequentially('061');
    expect(await isMarkedInvalid()).toEqual({ field: false, aria: null });
    expect(
      await bounded.evaluate((el) => (el as HTMLElement & { validity: ValidityState }).validity.badInput),
    ).toBe(true);

    await page.locator('h1').click();
    await expect.poll(isMarkedInvalid).toEqual({ field: true, aria: 'true' });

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
    await dp.getByRole('combobox', { name: 'Event date' }).click();
    await expect(dp.getByRole('dialog')).toBeVisible();
    await expect(dp.locator('#popover')).toHaveCSS('opacity', '1');

    await page.evaluate(() => window.scrollTo(0, 120));
    await expect(dp.getByRole('dialog')).toBeHidden();
  });
});
