import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const FIXTURE_URL = '/tests/e2e/fixtures/forms.html';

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
    await page.getByRole('combobox', { name: 'Country' }).selectOption('ca');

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
    await expect(page.getByRole('combobox', { name: 'Country' })).toHaveValue('');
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
    await page.getByRole('combobox', { name: 'Country' }).selectOption('jp');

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
    const select = page.getByRole('combobox', { name: 'Country' });

    await page.evaluate(() => {
      const host = document.getElementById('country')!;
      const opt = document.createElement('option');
      opt.value = 'de';
      opt.textContent = 'Germany';
      host.appendChild(opt);
    });
    await select.selectOption('de');
    await expect(select).toHaveValue('de');

    await page.evaluate(() => {
      document.querySelector('#country option[value="de"]')?.remove();
    });
    await expect(select.locator('option[value="de"]')).toHaveCount(0);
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
    }, '/dist/input.js');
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
    });
    const afterInvalid = await page.evaluate(() => {
      const field = document.getElementById('username')?.shadowRoot?.querySelector('.field');
      return {
        isInvalid: field?.classList.contains('is-invalid') ?? false,
        isBumping: field?.classList.contains('is-bumping') ?? true,
      };
    });
    expect(afterInvalid).toEqual({ isInvalid: true, isBumping: false });
  });

  test('hydrates Declarative Shadow DOM <peg-input> into .field without duplicating control', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await expect(page.getByRole('textbox', { name: 'DSD Input' })).toHaveValue('dsd');

    const state = await page.evaluate(() => {
      const root = document.getElementById('dsd-input')?.shadowRoot;
      const control = root?.querySelector('[part="control"]');
      return {
        controlCount: root?.querySelectorAll('[part="control"]').length ?? 0,
        hasField: Boolean(control?.closest('.field')),
        hasRing: Boolean(root?.querySelector('.ring .ring-fill')),
        hasInner: Boolean(root?.querySelector('.inner')),
      };
    });
    expect(state).toEqual({ controlCount: 1, hasField: true, hasRing: true, hasInner: true });
  });

  test('has no axe accessibility violations in light and dark modes', async ({ page }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto(FIXTURE_URL);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations, `axe violations in ${colorScheme} mode`).toEqual([]);
    }
  });
});
