import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const FIXTURE_URL = '/tests/e2e/fixtures/forms.html';

async function chooseSelectOption(
  host: import('@playwright/test').Locator,
  optionName: string,
): Promise<void> {
  await host.getByRole('combobox').click();
  await host.getByRole('option', { name: optionName, exact: true }).click();
}

async function readSelectValue(
  page: import('@playwright/test').Page,
  id: string,
): Promise<string> {
  return page.evaluate(
    (elId) => (document.getElementById(elId) as (HTMLElement & { value: string }) | null)?.value ?? '',
    id,
  );
}

test.describe('<peg-input>, <peg-textarea>, and <peg-select>', () => {
  test('exposes external <label for="..."> accessible names and forwards focus', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    await expect(page.getByRole('textbox', { name: 'Email' })).toBeVisible();
    await expect(page.locator('#email').getByLabel('Email')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Username' })).toHaveValue('alice');
    await expect(page.getByRole('textbox', { name: 'Bio' })).toHaveValue('Hello');
    await expect(page.getByRole('combobox', { name: 'Country' })).toBeVisible();

    await page.locator('label[for="email"]').click();
    const emailFocused = await page.evaluate(
      () => document.getElementById('email')?.shadowRoot?.activeElement?.id === 'control',
    );
    expect(emailFocused).toBe(true);

    await page.locator('label[for="bio"]').click();
    const bioFocused = await page.evaluate(
      () => document.getElementById('bio')?.shadowRoot?.activeElement?.id === 'control',
    );
    expect(bioFocused).toBe(true);

    await page.locator('label[for="country"]').click();
    const selectFocused = await page.evaluate(
      () => document.getElementById('country')?.shadowRoot?.activeElement?.id === 'control',
    );
    expect(selectFocused).toBe(true);
  });

  test('forwards aria-label when no external <label> is present', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await expect(page.getByRole('searchbox', { name: 'Quick search' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Quick note' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Quick sort' })).toBeVisible();
  });

  test('participates in FormData submission, validation, Enter submit, and reset', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await page.evaluate(() => {
      const form = document.getElementById('signup-form') as HTMLFormElement;
      const win = window as unknown as { __submissions: Array<Record<string, string>> };
      win.__submissions = [];
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const data = new FormData(form);
        win.__submissions.push(Object.fromEntries(data.entries()) as Record<string, string>);
      });
    });

    // Empty required fields block submission.
    await page.getByRole('button', { name: 'Submit' }).click();
    let submissions = await page.evaluate(
      () => (window as unknown as { __submissions: Array<Record<string, string>> }).__submissions,
    );
    expect(submissions).toHaveLength(0);

    const emailValid = await page.evaluate(() =>
      (document.getElementById('email') as HTMLInputElement).checkValidity(),
    );
    expect(emailValid).toBe(false);

    // Fill valid values and submit via Enter inside <peg-input>.
    await page.getByRole('textbox', { name: 'Email' }).fill('alice@example.com');
    await page.getByRole('textbox', { name: 'Username' }).fill('alice_dev');
    await page.getByRole('spinbutton', { name: 'Age' }).fill('34');
    await page.getByRole('textbox', { name: 'Bio' }).fill('Web components fan');
    await chooseSelectOption(page.locator('#country'), 'Canada');

    await page.getByRole('textbox', { name: 'Username' }).press('Enter');
    submissions = await page.evaluate(
      () => (window as unknown as { __submissions: Array<Record<string, string>> }).__submissions,
    );
    expect(submissions).toEqual([
      {
        email: 'alice@example.com',
        username: 'alice_dev',
        age: '34',
        bio: 'Web components fan',
        country: 'ca',
      },
    ]);

    // Custom validity blocks submission until cleared.
    await page.evaluate(() => {
      (document.getElementById('username') as unknown as { setCustomValidity: (m: string) => void }).setCustomValidity('Reserved name');
    });
    expect(
      await page.evaluate(() =>
        (document.getElementById('username') as unknown as { checkValidity: () => boolean }).checkValidity(),
      ),
    ).toBe(false);
    await page.evaluate(() => {
      (document.getElementById('username') as unknown as { setCustomValidity: (m: string) => void }).setCustomValidity('');
    });
    expect(
      await page.evaluate(() =>
        (document.getElementById('username') as unknown as { checkValidity: () => boolean }).checkValidity(),
      ),
    ).toBe(true);

    // Reset restores initial attribute and light-DOM text values.
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue('');
    await expect(page.getByRole('textbox', { name: 'Username' })).toHaveValue('alice');
    await expect(page.getByRole('textbox', { name: 'Bio' })).toHaveValue('Hello');
    expect(await readSelectValue(page, 'country')).toBe('');
  });

  test('dispatches input and composed change events from host elements', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await page.evaluate(() => {
      const win = window as unknown as { __events: string[] };
      win.__events = [];
      for (const id of ['username', 'bio', 'country']) {
        const el = document.getElementById(id)!;
        el.addEventListener('input', () => win.__events.push(`${id}:input`));
        el.addEventListener('change', () => win.__events.push(`${id}:change`));
      }
    });

    await page.getByRole('textbox', { name: 'Username' }).fill('charlie');
    await page.getByRole('textbox', { name: 'Username' }).blur();
    await page.getByRole('textbox', { name: 'Bio' }).fill('Updated bio');
    await page.getByRole('textbox', { name: 'Bio' }).blur();
    await chooseSelectOption(page.locator('#country'), 'Japan');

    const events = await page.evaluate(
      () => (window as unknown as { __events: string[] }).__events,
    );
    expect(events).toContain('username:input');
    expect(events).toContain('username:change');
    expect(events).toContain('bio:input');
    expect(events).toContain('bio:change');
    expect(events).toContain('country:change');
  });

  test('mirrors dynamically added and removed light-DOM options in <peg-select>', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    const selectHost = page.locator('#country');

    await page.evaluate(() => {
      const host = document.getElementById('country')!;
      const opt = document.createElement('option');
      opt.value = 'de';
      opt.textContent = 'Germany';
      host.appendChild(opt);
    });
    await chooseSelectOption(selectHost, 'Germany');
    expect(await readSelectValue(page, 'country')).toBe('de');

    await page.evaluate(() => {
      document.querySelector('#country option[value="de"]')?.remove();
    });
    await selectHost.getByRole('combobox').click();
    await expect(selectHost.getByRole('option', { name: 'Germany' })).toHaveCount(0);
  });

  test('respects <fieldset disabled> without mutating host disabled attributes', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    await expect(page.getByRole('textbox', { name: 'Disabled Input' })).toBeDisabled();
    await expect(page.getByRole('textbox', { name: 'Disabled Textarea' })).toBeDisabled();
    await expect(page.getByRole('combobox', { name: 'Disabled Select' })).toBeDisabled();

    await page.evaluate(() => {
      (document.getElementById('disabled-fs') as HTMLFieldSetElement).disabled = false;
    });

    await expect(page.getByRole('textbox', { name: 'Disabled Input' })).toBeEnabled();
    await expect(page.getByRole('textbox', { name: 'Disabled Textarea' })).toBeEnabled();
    await expect(page.getByRole('combobox', { name: 'Disabled Select' })).toBeEnabled();

    const hostDisabled = await page.evaluate(() =>
      ['fs-input', 'fs-textarea', 'fs-select'].map(
        (id) => document.getElementById(id)?.hasAttribute('disabled') ?? true,
      ),
    );
    expect(hostDisabled).toEqual([false, false, false]);
  });

  test('validates synchronously on connect and defers mutations via microtask', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(FIXTURE_URL);
    await page.evaluate(() => {
      const mount = document.getElementById('dynamic-mount')!;

      const badInput = document.createElement('peg-input');
      badInput.setAttribute('type', 'checkbox');
      mount.appendChild(badInput);

      const badTextarea = document.createElement('peg-textarea');
      badTextarea.setAttribute('rows', '0');
      mount.appendChild(badTextarea);

      const badSelect = document.createElement('peg-select');
      badSelect.setAttribute('multiple', '');
      mount.appendChild(badSelect);
    });

    await expect.poll(() => errors.length).toBe(3);
    expect(errors.some((m) => m.includes('<peg-checkbox>'))).toBe(true);
    expect(errors.some((m) => m.includes('"rows" must be a positive integer'))).toBe(true);
    expect(errors.some((m) => m.includes('"multiple" is not supported in v1'))).toBe(true);

    // Valid sequential mutation settles cleanly in the same tick.
    errors.length = 0;
    await page.evaluate(async () => {
      const input = document.createElement('peg-input');
      input.setAttribute('maxlength', '3');
      document.getElementById('dynamic-mount')!.appendChild(input);

      input.setAttribute('minlength', '5');
      input.setAttribute('maxlength', '10');
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(errors).toEqual([]);
  });

  test('applies --peg-font-size and --peg-font-weight overrides across controls', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    const styles = await page.evaluate(() =>
      ['typo-btn', 'typo-input', 'typo-textarea', 'typo-select'].map((id) => {
        const control = document.getElementById(id)?.shadowRoot?.querySelector('.control');
        if (!control) {
          return null;
        }
        const computed = getComputedStyle(control);
        return { fontSize: computed.fontSize, fontWeight: computed.fontWeight };
      }),
    );

    expect(styles).toEqual([
      { fontSize: '18px', fontWeight: '700' },
      { fontSize: '18px', fontWeight: '700' },
      { fontSize: '18px', fontWeight: '700' },
      { fontSize: '18px', fontWeight: '700' },
    ]);
  });

  test('applies click-origin focus sweep, reverse retract on blur, invalid bump, and readonly state', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    for (const id of ['username', 'bio']) {
      const loc = page.locator(`#${id}`);
      const box = await loc.boundingBox();
      expect(box).not.toBeNull();

      await page.mouse.click(box!.x + 28, box!.y + Math.min(18, box!.height / 2));

      const origin = await page.evaluate((elId) => {
        const field = document.getElementById(elId)?.shadowRoot?.querySelector<HTMLElement>('.field');
        return {
          fx: field?.style.getPropertyValue('--_fx') ?? '',
          fy: field?.style.getPropertyValue('--_fy') ?? '',
          fr: field?.style.getPropertyValue('--_fr') ?? '',
        };
      }, id);
      expect(origin.fx).toMatch(/px$/);
      expect(origin.fy).toMatch(/px$/);
      expect(origin.fr).toMatch(/px$/);

      await expect
        .poll(async () =>
          page.evaluate(
            (elId) =>
              document.getElementById(elId)?.shadowRoot?.querySelector('.field')?.classList.contains('is-sweeping') ??
              true,
            id,
          ),
        )
        .toBe(false);

      let radiusBeforeResize = 0;
      if (id === 'bio') {
        radiusBeforeResize = await page.evaluate(() => {
          const field = document.getElementById('bio')?.shadowRoot?.querySelector<HTMLElement>('.field');
          const ta = document.getElementById('bio')?.shadowRoot?.querySelector<HTMLTextAreaElement>('textarea');
          const prev = Number.parseFloat(field?.style.getPropertyValue('--_fr') ?? '0');
          if (ta) {
            ta.style.height = '260px';
          }
          return prev;
        });
      }

      await page.evaluate((elId) => {
        document.getElementById(elId)?.shadowRoot?.querySelector<HTMLElement>('[part="control"]')?.blur();
      }, id);

      if (id === 'bio') {
        const radiusAfterResizeBlur = await page.evaluate(() => {
          const field = document.getElementById('bio')?.shadowRoot?.querySelector<HTMLElement>('.field');
          return Number.parseFloat(field?.style.getPropertyValue('--_fr') ?? '0');
        });
        expect(radiusAfterResizeBlur).toBeGreaterThan(radiusBeforeResize);
      }

      await expect
        .poll(async () =>
          page.evaluate(
            (elId) =>
              document.getElementById(elId)?.shadowRoot?.querySelector('.field')?.classList.contains('is-retracting') ??
              true,
            id,
          ),
        )
        .toBe(false);
    }

    const inputBundleExports = await page.evaluate(async (moduleUrl: string) => {
      const mod = (await import(moduleUrl)) as { PegInput?: unknown; PegTextarea?: unknown };
      return {
        hasInput: typeof mod.PegInput === 'function',
        hasTextarea: typeof mod.PegTextarea === 'function',
      };
    }, '/dist/input.mjs');
    expect(inputBundleExports).toEqual({ hasInput: true, hasTextarea: true });

    await page.evaluate(() => {
      const input = document.getElementById('username') as HTMLElement & {
        setCustomValidity: (m: string) => void;
      };
      input.setCustomValidity('Invalid value');
      input.dispatchEvent(new Event('invalid'));
    });

    const invalidState = await page.evaluate(() => {
      const field = document.getElementById('username')?.shadowRoot?.querySelector('.field');
      return {
        isInvalid: field?.classList.contains('is-invalid') ?? false,
        isBumping: field?.classList.contains('is-bumping') ?? false,
      };
    });
    expect(invalidState).toEqual({ isInvalid: true, isBumping: true });

    await page.evaluate(() => {
      const input = document.getElementById('username')!;
      input.setAttribute('readonly', '');
    });
    const isReadonly = await page.evaluate(
      () => document.getElementById('username')?.shadowRoot?.querySelector('.field')?.classList.contains('is-readonly') ?? false,
    );
    expect(isReadonly).toBe(true);
  });

  test('supports animated dropdown, gliding pill, keyboard navigation, disabled option skip, icons, and outside dismiss', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    const iconSelect = page.locator('#icon-select');
    const trigger = iconSelect.getByRole('combobox', { name: 'Accent' });
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toContainText('Green');

    // Icon renders inside the trigger.
    const triggerHasIcon = await page.evaluate(
      () => Boolean(document.getElementById('icon-select')?.shadowRoot?.querySelector('.value .icon span')),
    );
    expect(triggerHasIcon).toBe(true);

    // Open with ArrowDown and verify gliding pill + disabled option skip.
    await trigger.focus();
    await trigger.press('ArrowDown');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const pillVisible = await page.evaluate(
      () =>
        document
          .getElementById('icon-select')
          ?.shadowRoot?.querySelector('.glide-pill')
          ?.classList.contains('is-visible') ?? false,
    );
    expect(pillVisible).toBe(true);

    await expect(iconSelect.getByRole('option', { name: 'Green' })).toHaveCount(1);
    await expect(iconSelect.getByRole('option', { name: 'Blue' })).toHaveCount(1);

    // Blue -> skips disabled Locked -> lands on Amber.
    await trigger.press('ArrowDown');
    await expect(trigger).toHaveAttribute('aria-activedescendant', 'opt-1');
    await trigger.press('ArrowDown');
    await expect(trigger).toHaveAttribute('aria-activedescendant', 'opt-3');

    // Home/End navigation.
    await trigger.press('Home');
    await expect(trigger).toHaveAttribute('aria-activedescendant', 'opt-0');
    await trigger.press('End');
    await expect(trigger).toHaveAttribute('aria-activedescendant', 'opt-3');

    // Enter selects Amber, clones swatch icon, and closes.
    await trigger.press('Enter');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(await readSelectValue(page, 'icon-select')).toBe('amber');
    await expect(trigger).toContainText('Amber');

    // Type-ahead jumps to Blue.
    await trigger.press('b');
    expect(await readSelectValue(page, 'icon-select')).toBe('blue');
    const hasSvgIcon = await page.evaluate(
      () => Boolean(document.getElementById('icon-select')?.shadowRoot?.querySelector('.value .icon svg')),
    );
    expect(hasSvgIcon).toBe(true);

    // Escape closes without changing value and keeps focus on trigger.
    await trigger.press('Enter');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await trigger.press('ArrowUp');
    await trigger.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(await readSelectValue(page, 'icon-select')).toBe('blue');

    // Clicking outside dismisses the open dropdown.
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await page.locator('h1').click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');

    // Invalid state triggers bump on <peg-select>.
    await page.evaluate(() => {
      const el = document.getElementById('country') as HTMLElement & {
        setCustomValidity: (m: string) => void;
      };
      el.setCustomValidity('Please pick a country');
      el.dispatchEvent(new Event('invalid'));
    });
    const selectInvalid = await page.evaluate(() => {
      const field = document.getElementById('country')?.shadowRoot?.querySelector('.field');
      return {
        isInvalid: field?.classList.contains('is-invalid') ?? false,
        isBumping: field?.classList.contains('is-bumping') ?? false,
      };
    });
    expect(selectInvalid).toEqual({ isInvalid: true, isBumping: true });
  });

  test('skips sweep, retract, and bump animations under prefers-reduced-motion: reduce', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(FIXTURE_URL);

    const input = page.locator('#username');
    await input.getByRole('textbox').focus();
    const afterFocus = await page.evaluate(
      () => document.getElementById('username')?.shadowRoot?.querySelector('.field')?.classList.contains('is-sweeping') ?? true,
    );
    expect(afterFocus).toBe(false);

    await input.getByRole('textbox').blur();
    const afterBlur = await page.evaluate(
      () => document.getElementById('username')?.shadowRoot?.querySelector('.field')?.classList.contains('is-retracting') ?? true,
    );
    expect(afterBlur).toBe(false);

    await page.evaluate(() => {
      const el = document.getElementById('username') as HTMLElement & {
        setCustomValidity: (m: string) => void;
      };
      el.setCustomValidity('Invalid value');
      el.dispatchEvent(new Event('invalid'));

      const select = document.getElementById('country') as HTMLElement & {
        setCustomValidity: (m: string) => void;
      };
      select.setCustomValidity('Invalid select');
      select.dispatchEvent(new Event('invalid'));
    });
    const afterInvalid = await page.evaluate(() => {
      const field = document.getElementById('username')?.shadowRoot?.querySelector('.field');
      const selectField = document.getElementById('country')?.shadowRoot?.querySelector('.field');
      return {
        isInvalid: field?.classList.contains('is-invalid') ?? false,
        isBumping: field?.classList.contains('is-bumping') ?? true,
        selectInvalid: selectField?.classList.contains('is-invalid') ?? false,
        selectBumping: selectField?.classList.contains('is-bumping') ?? true,
      };
    });
    expect(afterInvalid).toEqual({
      isInvalid: true,
      isBumping: false,
      selectInvalid: true,
      selectBumping: false,
    });
  });

  test('supports start/end icons, clickable buttons, focus separation, RTL, disabled inert, and readonly', async ({ page, browserName }) => {
    await page.goto(FIXTURE_URL);

    // Track clicks on decorative SVG, trailing button, leading button, disabled/readonly buttons.
    await page.evaluate(() => {
      const win = window as unknown as { __clicks: string[] };
      win.__clicks = [];
      document.querySelector('#icon-input-search svg[slot="start"]')?.addEventListener('click', () => {
        win.__clicks.push('start-svg');
      });
      document.querySelector('#icon-input-search button[slot="end"]')?.addEventListener('click', () => {
        win.__clicks.push('end-btn');
      });
      document.querySelector('#icon-input-start-btn button[slot="start"]')?.addEventListener('click', () => {
        win.__clicks.push('start-btn');
      });
      document.querySelector('#icon-input-disabled button[slot="end"]')?.addEventListener('click', () => {
        win.__clicks.push('disabled-btn');
      });
      document.querySelector('#icon-input-readonly button[slot="end"]')?.addEventListener('click', () => {
        win.__clicks.push('readonly-btn');
      });
    });

    // Clicking decorative start SVG focuses #control AND fires its own click handler.
    const startSvg = page.locator('#icon-input-search svg[slot="start"]');
    await startSvg.click();
    const controlFocusedAfterSvg = await page.evaluate(() => {
      const root = document.getElementById('icon-input-search')?.shadowRoot;
      return {
        activeId: root?.activeElement?.id ?? '',
        hasFocusedClass: root?.querySelector('.field')?.classList.contains('is-focused') ?? false,
      };
    });
    expect(controlFocusedAfterSvg).toEqual({ activeId: 'control', hasFocusedClass: true });

    // Clicking trailing button fires click handler, does NOT focus #control, and clears .is-focused.
    const endBtn = page.locator('#icon-input-search button[slot="end"]');
    const endSvgBox = await endBtn.locator('svg').boundingBox();
    expect(endSvgBox).not.toBeNull();
    expect(endSvgBox!.width).toBeGreaterThanOrEqual(12);
    expect(Math.abs(endSvgBox!.width - endSvgBox!.height)).toBeLessThanOrEqual(1);

    await endBtn.click();
    const afterEndClick = await page.evaluate(() => {
      const root = document.getElementById('icon-input-search')?.shadowRoot;
      return {
        controlFocused: root?.activeElement?.id === 'control',
        hasFocusedClass: root?.querySelector('.field')?.classList.contains('is-focused') ?? false,
      };
    });
    if (browserName === 'webkit') {
      // macOS WebKit does not focus <button> on click; delegatesFocus keeps #control focused.
      expect(afterEndClick.hasFocusedClass).toBe(afterEndClick.controlFocused);
    } else {
      expect(afterEndClick).toEqual({ controlFocused: false, hasFocusedClass: false });
    }

    // Tabbing from #control to trailing button removes .is-focused and focuses the button.
    const searchInput = page.locator('#icon-input-search').getByRole('searchbox', { name: 'Search field' });
    await searchInput.focus();
    const whileControlFocused = await page.evaluate(
      () => document.getElementById('icon-input-search')?.shadowRoot?.querySelector('.field')?.classList.contains('is-focused') ?? false,
    );
    expect(whileControlFocused).toBe(true);
    // macOS WebKit skips <button> on plain Tab unless Option+Tab (Alt+Tab) is used.
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    const afterTab = await page.evaluate(() => ({
      activeTag: document.activeElement?.tagName.toLowerCase() ?? '',
      activeSlot: document.activeElement?.getAttribute('slot') ?? '',
      hasFocusedClass: document.getElementById('icon-input-search')?.shadowRoot?.querySelector('.field')?.classList.contains('is-focused') ?? false,
    }));
    expect(afterTab).toEqual({ activeTag: 'button', activeSlot: 'end', hasFocusedClass: false });

    // Leading <button slot="start">: both <label for> click and .focus() target #control without clicking button.
    await page.locator('label[for="icon-input-start-btn"]').click();
    const afterLabelClick = await page.evaluate(
      () => document.getElementById('icon-input-start-btn')?.shadowRoot?.activeElement?.id === 'control',
    );
    expect(afterLabelClick).toBe(true);

    await page.evaluate(() => {
      (document.getElementById('icon-input-start-btn') as HTMLElement).focus();
    });
    const afterHostFocus = await page.evaluate(
      () => document.getElementById('icon-input-start-btn')?.shadowRoot?.activeElement?.id === 'control',
    );
    expect(afterHostFocus).toBe(true);

    // RTL places start to the right of control and end to the left.
    const rtlBoxes = await page.evaluate(() => {
      const root = document.getElementById('icon-input-rtl')?.shadowRoot;
      const start = root?.querySelector('.adornment-start')?.getBoundingClientRect();
      const control = root?.querySelector('.control')?.getBoundingClientRect();
      const end = root?.querySelector('.adornment-end')?.getBoundingClientRect();
      return {
        startX: start?.x ?? 0,
        controlX: control?.x ?? 0,
        endX: end?.x ?? 0,
      };
    });
    expect(rtlBoxes.startX).toBeGreaterThan(rtlBoxes.controlX);
    expect(rtlBoxes.controlX).toBeGreaterThan(rtlBoxes.endX);

    // Disabled input sets inert on adornments (button cannot be clicked or focused).
    const disabledInert = await page.evaluate(() => {
      const root = document.getElementById('icon-input-disabled')?.shadowRoot;
      return {
        startInert: (root?.querySelector('.adornment-start') as HTMLElement | null)?.inert ?? false,
        endInert: (root?.querySelector('.adornment-end') as HTMLElement | null)?.inert ?? false,
      };
    });
    expect(disabledInert).toEqual({ startInert: true, endInert: true });
    await page.locator('#icon-input-disabled button[slot="end"]').click({ force: true });

    // Readonly input keeps slotted button interactive.
    await page.locator('#icon-input-readonly button[slot="end"]').click();

    const clicks = await page.evaluate(
      () => (window as unknown as { __clicks: string[] }).__clicks,
    );
    expect(clicks).toEqual(['start-svg', 'end-btn', 'readonly-btn']);
  });

  test('hydrates Declarative Shadow DOM <peg-input> and <peg-select> without duplicating controls', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await expect(page.getByRole('textbox', { name: 'DSD Input' })).toHaveValue('dsd');
    await expect(page.getByRole('textbox', { name: 'DSD Icon Input' })).toHaveValue('find');
    await expect(page.getByRole('combobox', { name: 'DSD Select' })).toContainText('Two');

    const state = await page.evaluate(() => {
      const inputRoot = document.getElementById('dsd-input')?.shadowRoot;
      const inputControl = inputRoot?.querySelector('[part="control"]');
      const dsdIconRoot = document.getElementById('dsd-input-icon')?.shadowRoot;
      const selectRoot = document.getElementById('dsd-select')?.shadowRoot;
      const selectControl = selectRoot?.querySelector('[part="control"]');
      return {
        controlCount: inputRoot?.querySelectorAll('[part="control"]').length ?? 0,
        hasField: Boolean(inputControl?.closest('.field')),
        hasRing: Boolean(inputRoot?.querySelector('.ring .ring-fill')),
        hasInner: Boolean(inputRoot?.querySelector('.inner')),
        dsdIconControlCount: dsdIconRoot?.querySelectorAll('[part="control"]').length ?? 0,
        dsdIconStartSlots: dsdIconRoot?.querySelectorAll('slot[name="start"]').length ?? 0,
        dsdIconEndSlots: dsdIconRoot?.querySelectorAll('slot[name="end"]').length ?? 0,
        dsdIconHasStart: dsdIconRoot?.querySelector('.field')?.classList.contains('has-start') ?? false,
        selectControlCount: selectRoot?.querySelectorAll('[part="control"]').length ?? 0,
        selectHasField: Boolean(selectControl?.closest('.field')),
        selectHasListbox: Boolean(selectRoot?.querySelector('[part="listbox"]')),
      };
    });
    expect(state).toEqual({
      controlCount: 1,
      hasField: true,
      hasRing: true,
      hasInner: true,
      dsdIconControlCount: 1,
      dsdIconStartSlots: 1,
      dsdIconEndSlots: 1,
      dsdIconHasStart: true,
      selectControlCount: 1,
      selectHasField: true,
      selectHasListbox: true,
    });
  });

  test('aligns <peg-select> popover menu to inline-start edge in RTL', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await page.evaluate(() => {
      document.documentElement.setAttribute('dir', 'rtl');
      const select = document.createElement('peg-select');
      select.id = 'rtl-select';
      select.setAttribute('aria-label', 'RTL Select');
      select.style.width = '6rem';
      const opt1 = document.createElement('option');
      opt1.value = 'short';
      opt1.textContent = 'Short';
      const opt2 = document.createElement('option');
      opt2.value = 'wide';
      opt2.textContent = 'A much wider option label for RTL alignment';
      select.append(opt1, opt2);
      const mount = document.getElementById('dynamic-mount') ?? document.body;
      mount.append(select);
    });

    const host = page.locator('#rtl-select');
    await host.getByRole('combobox', { name: 'RTL Select' }).click();
    await expect(host.getByRole('listbox')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const menu = document.getElementById('rtl-select')?.shadowRoot?.querySelector('.menu');
          return menu ? getComputedStyle(menu).opacity : '0';
        }),
      )
      .toBe('1');

    const metrics = await page.evaluate(() => {
      const root = document.getElementById('rtl-select')!.shadowRoot!;
      const fieldRect = root.querySelector('.field')!.getBoundingClientRect();
      const menuRect = root.querySelector('.menu')!.getBoundingClientRect();
      return {
        fieldRight: fieldRect.right,
        menuLeft: menuRect.left,
        menuRight: menuRect.right,
        viewportWidth: window.innerWidth,
      };
    });

    expect(Math.abs(metrics.menuRight - metrics.fieldRight)).toBeLessThanOrEqual(2);
    expect(metrics.menuLeft).toBeGreaterThanOrEqual(7);
    expect(metrics.menuRight).toBeLessThanOrEqual(metrics.viewportWidth - 7);
  });

  test('has no axe accessibility violations in light and dark modes (including open select)', async ({ page }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto(FIXTURE_URL);
      const closedResults = await new AxeBuilder({ page }).analyze();
      expect(closedResults.violations, `axe violations in ${colorScheme} mode (closed)`).toEqual([]);

      await page.locator('#icon-select').getByRole('combobox').click();
      await expect(page.locator('#icon-select').getByRole('listbox')).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(() => {
            const menu = document.getElementById('icon-select')?.shadowRoot?.querySelector('.menu');
            return menu ? getComputedStyle(menu).opacity : '0';
          }),
        )
        .toBe('1');
      const openResults = await new AxeBuilder({ page }).analyze();
      expect(openResults.violations, `axe violations in ${colorScheme} mode (open)`).toEqual([]);
    }
  });
});
