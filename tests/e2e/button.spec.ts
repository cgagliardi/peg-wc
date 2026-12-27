import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const FIXTURE_URL = '/tests/e2e/fixtures/button.html';

test.describe('<peg-button>', () => {
  test('renders native button semantics and handles click/keyboard activation', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    const btn = page.getByRole('button', { name: 'Standalone' });
    await expect(btn).toBeVisible();

    await page.evaluate(() => {
      (window as unknown as { __clicks: number }).__clicks = 0;
      document.getElementById('standalone')?.addEventListener('click', () => {
        (window as unknown as { __clicks: number }).__clicks += 1;
      });
    });

    await btn.click();
    await btn.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');

    const total = await page.evaluate(() => (window as unknown as { __clicks: number }).__clicks);
    expect(total).toBe(3);
  });

  test('forwards aria-label to the internal control', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    const iconBtn = page.getByRole('button', { name: 'Close dialog' });
    await expect(iconBtn).toBeVisible();
  });

  test('defaults to type="submit" inside a form and acts as a no-op outside a form', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(FIXTURE_URL);
    await page.evaluate(() => {
      const form = document.getElementById('demo-form') as HTMLFormElement;
      const win = window as unknown as { __submissions: Array<Record<string, string>> };
      win.__submissions = [];
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const data = new FormData(form);
        win.__submissions.push(Object.fromEntries(data.entries()) as Record<string, string>);
      });
    });

    await page.getByRole('button', { name: 'Standalone' }).click();
    await page.getByRole('button', { name: 'Plain Action' }).click();
    let submissions = await page.evaluate(
      () => (window as unknown as { __submissions: Array<Record<string, string>> }).__submissions,
    );
    expect(submissions).toHaveLength(0);

    await page.getByRole('button', { name: 'Default Submit' }).click();
    submissions = await page.evaluate(
      () => (window as unknown as { __submissions: Array<Record<string, string>> }).__submissions,
    );
    expect(submissions).toEqual([{ username: 'alice' }]);

    await page.getByRole('button', { name: 'Publish' }).click();
    submissions = await page.evaluate(
      () => (window as unknown as { __submissions: Array<Record<string, string>> }).__submissions,
    );
    expect(submissions).toEqual([
      { username: 'alice' },
      { username: 'alice', intent: 'publish' },
    ]);

    await page.getByLabel('Username').fill('bob');
    await page.getByRole('button', { name: 'Reset Form' }).click();
    await expect(page.getByLabel('Username')).toHaveValue('alice');

    expect(errors).toEqual([]);
  });

  test('respects disabled and <fieldset disabled> without permanently setting host disabled', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await expect(page.getByRole('button', { name: 'Disabled' })).toBeDisabled();

    const fsBtn = page.getByRole('button', { name: 'In Fieldset' });
    await expect(fsBtn).toBeDisabled();

    await page.evaluate(() => {
      (document.getElementById('fs') as HTMLFieldSetElement).disabled = false;
    });

    await expect(fsBtn).toBeEnabled();
    const hasHostDisabled = await page.evaluate(
      () => document.getElementById('fieldset-btn')?.hasAttribute('disabled') ?? true,
    );
    expect(hasHostDisabled).toBe(false);
  });

  test('renders anchor semantics for href and auto-sets rel for target="_blank"', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    const link = page.getByRole('link', { name: 'Go to Section' });
    await expect(link).toHaveAttribute('href', '#destination');

    const blankLink = page.getByRole('link', { name: 'Open External' });
    await expect(blankLink).toHaveAttribute('target', '_blank');
    await expect(blankLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  test('validates synchronously on connect and via microtask on attribute mutations', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(FIXTURE_URL);

    // Invalid initial combos on connect report an error naming the conflicting attributes.
    await page.evaluate(() => {
      const mount = document.getElementById('dynamic-mount')!;
      const invalidSubmit = document.createElement('peg-button');
      invalidSubmit.setAttribute('href', '/home');
      invalidSubmit.setAttribute('type', 'submit');
      invalidSubmit.textContent = 'Bad Submit Link';
      mount.appendChild(invalidSubmit);

      const invalidDisabled = document.createElement('peg-button');
      invalidDisabled.setAttribute('href', '/home');
      invalidDisabled.setAttribute('disabled', '');
      invalidDisabled.textContent = 'Bad Disabled Link';
      mount.appendChild(invalidDisabled);
    });

    await expect.poll(() => errors.length).toBe(2);
    expect(errors.some((msg) => msg.includes('href') && msg.includes('submit'))).toBe(true);
    expect(errors.some((msg) => msg.includes('href') && msg.includes('disabled'))).toBe(true);

    // Sequential valid mutation settles in the same microtask without throwing.
    errors.length = 0;
    await page.evaluate(async () => {
      const btn = document.getElementById('link-btn')!;
      btn.setAttribute('type', 'submit');
      btn.removeAttribute('href');
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(errors).toEqual([]);

    // Leaving an invalid combination triggers a microtask error.
    await page.evaluate(() => {
      const btn = document.getElementById('link-btn')!;
      btn.setAttribute('href', '#back');
    });
    await expect.poll(() => errors.length).toBe(1);
    expect(errors[0]).toContain('cannot combine "href" with type="submit"');
  });

  test('hydrates Declarative Shadow DOM without duplicating the root', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    const dsdBtn = page.getByRole('button', { name: 'DSD Button' });
    await expect(dsdBtn).toBeVisible();

    const state = await page.evaluate(() => {
      const host = document.getElementById('dsd-btn')!;
      return {
        controlCount: host.shadowRoot?.querySelectorAll('[part="control"]').length ?? 0,
        clicked: false,
      };
    });
    expect(state.controlCount).toBe(1);

    await page.evaluate(() => {
      (window as unknown as { __dsdClicked: boolean }).__dsdClicked = false;
      document.getElementById('dsd-btn')?.addEventListener('click', () => {
        (window as unknown as { __dsdClicked: boolean }).__dsdClicked = true;
      });
    });
    await dsdBtn.click();
    const clicked = await page.evaluate(
      () => (window as unknown as { __dsdClicked: boolean }).__dsdClicked,
    );
    expect(clicked).toBe(true);
  });

  test('respects prefers-reduced-motion: reduce', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(FIXTURE_URL);

    const transitionDuration = await page.evaluate(() => {
      const control = document.getElementById('standalone')?.shadowRoot?.querySelector('.control');
      return control ? getComputedStyle(control).transitionDuration : null;
    });
    expect(transitionDuration?.split(',').every((part) => part.trim() === '0s')).toBe(true);
  });

  test('renders pill shape and distinct styles across primary, secondary, outline, and ghost variants', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    const styles = await page.evaluate(() => {
      const read = (id: string) => {
        const control = document.getElementById(id)?.shadowRoot?.querySelector('.control');
        if (!control) return null;
        const cs = getComputedStyle(control);
        return {
          backgroundColor: cs.backgroundColor,
          borderTopColor: cs.borderTopColor,
          borderTopWidth: cs.borderTopWidth,
          borderRadius: cs.borderRadius,
          color: cs.color,
        };
      };
      return {
        defaultBtn: read('standalone'),
        primary: read('variant-primary'),
        secondary: read('variant-secondary'),
        outline: read('variant-outline'),
        ghost: read('variant-ghost'),
      };
    });

    expect(styles.defaultBtn).toEqual(styles.primary);
    expect(styles.primary?.borderRadius).toBe('9999px');
    expect(styles.secondary?.borderRadius).toBe('9999px');
    expect(styles.outline?.borderRadius).toBe('9999px');
    expect(styles.ghost?.borderRadius).toBe('9999px');

    expect(styles.secondary?.backgroundColor).not.toBe(styles.primary?.backgroundColor);
    expect(styles.outline?.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(styles.outline?.borderTopColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(styles.ghost?.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(styles.ghost?.borderTopColor).toBe('rgba(0, 0, 0, 0)');
    expect(styles.secondary?.color).toBe(styles.outline?.color);
    expect(styles.ghost?.color).toBe(styles.outline?.color);
  });

  test('validates variant on connect and microtask mutation', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(FIXTURE_URL);

    await page.evaluate(() => {
      const mount = document.getElementById('dynamic-mount')!;
      const invalid = document.createElement('peg-button');
      invalid.setAttribute('variant', 'blank');
      invalid.textContent = 'Invalid';
      mount.appendChild(invalid);
    });

    await expect.poll(() => errors.length).toBe(1);
    expect(errors[0]).toContain('invalid "variant" value "blank"');

    errors.length = 0;
    await page.evaluate(() => {
      document.getElementById('standalone')?.setAttribute('variant', 'neon');
    });

    await expect.poll(() => errors.length).toBe(1);
    expect(errors[0]).toContain('invalid "variant" value "neon"');
  });

  test('sizes leading icon buttons as pills and icon-only buttons as circles dynamically', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    const metrics = await page.evaluate(() => {
      const measure = (id: string) => {
        const control = document.getElementById(id)?.shadowRoot?.querySelector('.control') as HTMLElement | null;
        if (!control) return null;
        const rect = control.getBoundingClientRect();
        return {
          width: rect.width,
          height: rect.height,
          borderRadius: getComputedStyle(control).borderRadius,
          isIconOnly: control.classList.contains('icon-only'),
        };
      };
      return {
        leading: measure('leading-icon-btn'),
        iconOnly: measure('icon-only-btn'),
      };
    });

    expect(metrics.leading?.isIconOnly).toBe(false);
    expect((metrics.leading?.width ?? 0) > (metrics.leading?.height ?? 0)).toBe(true);

    expect(metrics.iconOnly?.isIconOnly).toBe(true);
    expect(metrics.iconOnly?.borderRadius).toBe('9999px');
    expect(Math.abs((metrics.iconOnly?.width ?? 0) - (metrics.iconOnly?.height ?? 0))).toBeLessThanOrEqual(1);

    // Dynamically adding text removes icon-only circular mode.
    await page.evaluate(() => {
      const btn = document.getElementById('icon-only-btn')!;
      btn.append(document.createTextNode('Night'));
    });

    await expect
      .poll(async () =>
        page.evaluate(() =>
          document.getElementById('icon-only-btn')?.shadowRoot?.querySelector('.control')?.classList.contains('icon-only'),
        ),
      )
      .toBe(false);

    // Removing text restores icon-only circular mode.
    await page.evaluate(() => {
      const btn = document.getElementById('icon-only-btn')!;
      for (const node of [...btn.childNodes]) {
        if (node.nodeType === Node.TEXT_NODE) {
          node.remove();
        }
      }
    });

    await expect
      .poll(async () =>
        page.evaluate(() =>
          document.getElementById('icon-only-btn')?.shadowRoot?.querySelector('.control')?.classList.contains('icon-only'),
        ),
      )
      .toBe(true);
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
