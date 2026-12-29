import { expect, test } from '@playwright/test';
import {
  captureFormSubmissions,
  capturePageErrors,
  chooseSelectOption,
  expectNoAxeViolations,
  readFormSubmissions,
  readHostValue,
} from './helpers.ts';

const FIXTURE_URL = '/tests/e2e/fixtures/forms.html';

test.describe('<peg-input>, <peg-textarea>, and <peg-select>', () => {
  test('exposes accessible names (label, aria-label, aria-describedby), forwards focus, and honors typography tokens', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);

    await expect(page.getByRole('textbox', { name: 'Email' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Username' })).toHaveValue('alice');
    await expect(page.getByRole('textbox', { name: 'Bio' })).toHaveValue('Hello');
    await expect(page.getByRole('combobox', { name: 'Country' })).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Quick search' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Quick note' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Quick sort' })).toBeVisible();

    for (const id of ['email', 'bio', 'country']) {
      await page.locator(`label[for="${id}"]`).click();
      const focused = await page.evaluate(
        (elId) => document.getElementById(elId)?.shadowRoot?.activeElement?.id === 'control',
        id,
      );
      expect(focused, `focus forwarded for #${id}`).toBe(true);
    }

    // aria-describedby bridges to the internal control.
    const desc = await page.evaluate(() => {
      const hint = document.createElement('span');
      hint.id = 'email-hint';
      hint.textContent = 'We never share your email';
      document.body.append(hint);
      const email = document.getElementById('email')!;
      email.setAttribute('aria-describedby', 'email-hint');
      return email.shadowRoot?.querySelector('[part="control"]')?.getAttribute('aria-description') ?? null;
    });
    expect(desc).toBe('We never share your email');

    // --peg-font-size and --peg-font-weight overrides apply across controls.
    const styles = await page.evaluate(() =>
      ['typo-btn', 'typo-input', 'typo-textarea', 'typo-select'].map((id) => {
        const control = document.getElementById(id)?.shadowRoot?.querySelector('.control')!;
        const cs = getComputedStyle(control);
        return { fontSize: cs.fontSize, fontWeight: cs.fontWeight };
      }),
    );
    expect(styles).toEqual([
      { fontSize: '18px', fontWeight: '700' },
      { fontSize: '18px', fontWeight: '700' },
      { fontSize: '18px', fontWeight: '700' },
      { fontSize: '18px', fontWeight: '700' },
    ]);
  });

  test('participates in FormData submission, validation, Enter submit, and reset', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await captureFormSubmissions(page, 'signup-form');

    await page.getByRole('button', { name: 'Submit' }).click();
    expect(await readFormSubmissions(page)).toHaveLength(0);

    await page.getByRole('textbox', { name: 'Email' }).fill('alice@example.com');
    await page.getByRole('textbox', { name: 'Username' }).fill('alice_dev');
    await page.getByRole('spinbutton', { name: 'Age' }).fill('34');
    await page.getByRole('textbox', { name: 'Bio' }).fill('Web components fan');
    await chooseSelectOption(page.locator('#country'), 'Canada');

    await page.getByRole('textbox', { name: 'Username' }).press('Enter');
    expect(await readFormSubmissions(page)).toEqual([
      { email: 'alice@example.com', username: 'alice_dev', age: '34', bio: 'Web components fan', country: 'ca' },
    ]);

    // Custom validity blocks submission until cleared.
    const validity = await page.evaluate(() => {
      const el = document.getElementById('username') as HTMLElement & {
        setCustomValidity: (m: string) => void;
        checkValidity: () => boolean;
      };
      el.setCustomValidity('Reserved name');
      const bad = el.checkValidity();
      el.setCustomValidity('');
      return { bad, ok: el.checkValidity() };
    });
    expect(validity).toEqual({ bad: false, ok: true });

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue('');
    await expect(page.getByRole('textbox', { name: 'Username' })).toHaveValue('alice');
    await expect(page.getByRole('textbox', { name: 'Bio' })).toHaveValue('Hello');
    expect(await readHostValue(page, 'country')).toBe('');
  });

  test('dispatches input/change events, mirrors dynamic options, and keeps untouched required select clean on blur', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);

    // Tabbing past an untouched required select does not prematurely show invalid styling.
    const countryTrigger = page.locator('#country').getByRole('combobox');
    await countryTrigger.focus();
    await countryTrigger.blur();
    expect(
      await page.evaluate(
        () => document.getElementById('country')?.shadowRoot?.querySelector('.field')?.classList.contains('is-invalid') ?? false,
      ),
    ).toBe(false);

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

    const events = await page.evaluate(() => (window as unknown as { __events: string[] }).__events);
    expect(events).toContain('username:input');
    expect(events).toContain('username:change');
    expect(events).toContain('bio:input');
    expect(events).toContain('bio:change');
    expect(events).toContain('country:change');

    // Dynamic light-DOM option mirroring.
    await page.evaluate(() => {
      const opt = document.createElement('option');
      opt.value = 'de';
      opt.textContent = 'Germany';
      document.getElementById('country')!.appendChild(opt);
    });
    await chooseSelectOption(page.locator('#country'), 'Germany');
    expect(await readHostValue(page, 'country')).toBe('de');

    await page.evaluate(() => document.querySelector('#country option[value="de"]')?.remove());
    await countryTrigger.click();
    await expect(page.locator('#country').getByRole('option', { name: 'Germany' })).toHaveCount(0);
  });

  test('respects <fieldset disabled> and validates attributes on connect/mutation', async ({ page }) => {
    const errors = capturePageErrors(page);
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

    await page.evaluate(() => {
      const mount = document.getElementById('dynamic-mount')!;
      const badInput = document.createElement('peg-input');
      badInput.setAttribute('type', 'checkbox');
      const badTextarea = document.createElement('peg-textarea');
      badTextarea.setAttribute('rows', '0');
      const badSelect = document.createElement('peg-select');
      badSelect.setAttribute('multiple', '');
      mount.append(badInput, badTextarea, badSelect);
    });

    await expect.poll(() => errors.length).toBe(3);
    expect(errors.some((m) => m.includes('<peg-checkbox>'))).toBe(true);
    expect(errors.some((m) => m.includes('"rows" must be a positive integer'))).toBe(true);
    expect(errors.some((m) => m.includes('"multiple" is not supported in v1'))).toBe(true);
  });

  test('supports <peg-select> keyboard nav, repeated-letter type-ahead cycling, icons, RTL popover, and outside dismiss', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);
    const iconSelect = page.locator('#icon-select');
    const trigger = iconSelect.getByRole('combobox', { name: 'Accent' });

    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toContainText('Green');

    await trigger.focus();
    await trigger.press('ArrowDown');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');

    // Blue -> skips disabled Locked -> lands on Amber.
    await trigger.press('ArrowDown');
    await expect(trigger).toHaveAttribute('aria-activedescendant', 'opt-1');
    await trigger.press('ArrowDown');
    await expect(trigger).toHaveAttribute('aria-activedescendant', 'opt-3');
    await trigger.press('Home');
    await expect(trigger).toHaveAttribute('aria-activedescendant', 'opt-0');
    await trigger.press('End');
    await expect(trigger).toHaveAttribute('aria-activedescendant', 'opt-3');
    await trigger.press('Enter');
    expect(await readHostValue(page, 'icon-select')).toBe('amber');

    // Type-ahead jumps to Blue, and repeated key cycles matching options.
    await trigger.press('b');
    expect(await readHostValue(page, 'icon-select')).toBe('blue');

    await page.evaluate(() => {
      const opt = document.createElement('option');
      opt.value = 'bronze';
      opt.textContent = 'Bronze';
      document.getElementById('icon-select')!.append(opt);
    });
    await trigger.press('b');
    expect(await readHostValue(page, 'icon-select')).toBe('bronze');

    // Escape closes without changing value; outside click dismisses.
    await trigger.press('Enter');
    await trigger.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(await readHostValue(page, 'icon-select')).toBe('bronze');

    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await page.locator('h1').click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');

    // RTL aligns menu inline-start edge to host right edge.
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
      document.getElementById('dynamic-mount')!.append(select);
    });
    const rtlHost = page.locator('#rtl-select');
    await rtlHost.getByRole('combobox', { name: 'RTL Select' }).click();
    await expect(rtlHost.getByRole('listbox')).toBeVisible();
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
      return {
        fieldRight: root.querySelector('.field')!.getBoundingClientRect().right,
        menuRight: root.querySelector('.menu')!.getBoundingClientRect().right,
      };
    });
    expect(Math.abs(metrics.menuRight - metrics.fieldRight)).toBeLessThanOrEqual(2);
  });

  test('supports <peg-input> start/end adornments, focus separation, RTL, disabled inert, and readonly', async ({
    page,
    browserName,
  }) => {
    await page.goto(FIXTURE_URL);
    await page.evaluate(() => {
      const win = window as unknown as { __clicks: string[] };
      win.__clicks = [];
      for (const [sel, label] of [
        ['#icon-input-search svg[slot="start"]', 'start-svg'],
        ['#icon-input-search button[slot="end"]', 'end-btn'],
        ['#icon-input-disabled button[slot="end"]', 'disabled-btn'],
        ['#icon-input-readonly button[slot="end"]', 'readonly-btn'],
      ] as const) {
        document.querySelector(sel)?.addEventListener('click', () => win.__clicks.push(label));
      }
    });

    await page.locator('#icon-input-search svg[slot="start"]').click();
    expect(
      await page.evaluate(() => document.getElementById('icon-input-search')?.shadowRoot?.activeElement?.id === 'control'),
    ).toBe(true);

    const endBtn = page.locator('#icon-input-search button[slot="end"]');
    await endBtn.click();
    if (browserName !== 'webkit') {
      expect(
        await page.evaluate(() => document.getElementById('icon-input-search')?.shadowRoot?.activeElement?.id === 'control'),
      ).toBe(false);
    }

    // RTL orders start to the right of control and end to the left.
    const rtl = await page.evaluate(() => {
      const root = document.getElementById('icon-input-rtl')?.shadowRoot;
      return {
        startX: root?.querySelector('.adornment-start')?.getBoundingClientRect().x ?? 0,
        controlX: root?.querySelector('.control')?.getBoundingClientRect().x ?? 0,
        endX: root?.querySelector('.adornment-end')?.getBoundingClientRect().x ?? 0,
      };
    });
    expect(rtl.startX).toBeGreaterThan(rtl.controlX);
    expect(rtl.controlX).toBeGreaterThan(rtl.endX);

    await page.locator('#icon-input-disabled button[slot="end"]').click({ force: true });
    await page.locator('#icon-input-readonly button[slot="end"]').click();
    expect(await page.evaluate(() => (window as unknown as { __clicks: string[] }).__clicks)).toEqual([
      'start-svg',
      'end-btn',
      'readonly-btn',
    ]);
  });

  test('hydrates Declarative Shadow DOM and respects prefers-reduced-motion: reduce', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(FIXTURE_URL);
    await expect(page.getByRole('textbox', { name: 'DSD Input' })).toHaveValue('dsd');
    await expect(page.getByRole('combobox', { name: 'DSD Select' })).toContainText('Two');

    const counts = await page.evaluate(() => ({
      input: document.getElementById('dsd-input')?.shadowRoot?.querySelectorAll('[part="control"]').length ?? 0,
      iconInput: document.getElementById('dsd-input-icon')?.shadowRoot?.querySelectorAll('[part="control"]').length ?? 0,
      select: document.getElementById('dsd-select')?.shadowRoot?.querySelectorAll('[part="control"]').length ?? 0,
    }));
    expect(counts).toEqual({ input: 1, iconInput: 1, select: 1 });

    await page.locator('#username').getByRole('textbox').focus();
    expect(
      await page.evaluate(
        () => document.getElementById('username')?.shadowRoot?.querySelector('.field')?.classList.contains('is-sweeping') ?? true,
      ),
    ).toBe(false);
  });

  test('has no axe accessibility violations in light and dark modes (including open select)', async ({
    page,
    browserName,
  }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto(FIXTURE_URL);
      await expectNoAxeViolations(page, browserName, `axe violations in ${colorScheme} mode (closed)`);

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
      await expectNoAxeViolations(page, browserName, `axe violations in ${colorScheme} mode (open)`);
    }
  });
});
