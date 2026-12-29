import { expect, test } from '@playwright/test';
import {
  captureFormSubmissions,
  capturePageErrors,
  expectNoAxeViolations,
  readFormSubmissions,
} from './helpers.ts';

const FIXTURE_URL = '/tests/e2e/fixtures/button.html';

test.describe('<peg-button> and <peg-toggle-button>', () => {
  test('renders native button semantics, forwards aria-label/aria-describedby, and handles click/keyboard activation', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);
    const btn = page.getByRole('button', { name: 'Standalone' });
    await expect(btn).toBeVisible();
    await expect(page.getByRole('button', { name: 'Close dialog' })).toBeVisible();

    await page.evaluate(() => {
      const hint = document.createElement('p');
      hint.id = 'standalone-hint';
      hint.textContent = 'Helpful context';
      document.body.append(hint);
      document.getElementById('standalone')?.setAttribute('aria-describedby', 'standalone-hint');

      (window as unknown as { __clicks: number }).__clicks = 0;
      document.getElementById('standalone')?.addEventListener('click', () => {
        (window as unknown as { __clicks: number }).__clicks += 1;
      });
    });

    const described = await page.evaluate(() => {
      const ctrl = document.getElementById('standalone')?.shadowRoot?.querySelector('[part="control"]');
      return ctrl?.getAttribute('aria-description') ?? null;
    });
    expect(described).toBe('Helpful context');

    await btn.click();
    await btn.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');

    const total = await page.evaluate(() => (window as unknown as { __clicks: number }).__clicks);
    expect(total).toBe(3);
  });

  test('defaults to type="submit" inside a form and acts as a no-op outside a form', async ({ page }) => {
    const errors = capturePageErrors(page);
    await page.goto(FIXTURE_URL);
    await captureFormSubmissions(page, 'demo-form');

    await page.getByRole('button', { name: 'Standalone' }).click();
    await page.getByRole('button', { name: 'Plain Action' }).click();
    expect(await readFormSubmissions(page)).toHaveLength(0);

    await page.getByRole('button', { name: 'Default Submit' }).click();
    expect(await readFormSubmissions(page)).toEqual([{ username: 'alice' }]);

    await page.getByRole('button', { name: 'Publish' }).click();
    expect(await readFormSubmissions(page)).toEqual([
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
    await expect(page.getByRole('button', { name: 'Disabled', exact: true })).toBeDisabled();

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
    await expect(page.getByRole('link', { name: 'Go to Section' })).toHaveAttribute('href', '#destination');
    const blankLink = page.getByRole('link', { name: 'Open External' });
    await expect(blankLink).toHaveAttribute('target', '_blank');
    await expect(blankLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  test('validates attributes synchronously on connect and via microtask on mutations', async ({ page }) => {
    const errors = capturePageErrors(page);
    await page.goto(FIXTURE_URL);

    await page.evaluate(() => {
      const mount = document.getElementById('dynamic-mount')!;
      const invalidSubmit = document.createElement('peg-button');
      invalidSubmit.setAttribute('href', '/home');
      invalidSubmit.setAttribute('type', 'submit');
      mount.appendChild(invalidSubmit);

      const invalidDisabled = document.createElement('peg-button');
      invalidDisabled.setAttribute('href', '/home');
      invalidDisabled.setAttribute('disabled', '');
      mount.appendChild(invalidDisabled);

      const invalidVariant = document.createElement('peg-button');
      invalidVariant.setAttribute('variant', 'blank');
      mount.appendChild(invalidVariant);
    });

    await expect.poll(() => errors.length).toBe(3);
    expect(errors.some((msg) => msg.includes('href') && msg.includes('submit'))).toBe(true);
    expect(errors.some((msg) => msg.includes('href') && msg.includes('disabled'))).toBe(true);
    expect(errors.some((msg) => msg.includes('invalid "variant" value "blank"'))).toBe(true);

    // Sequential valid mutation settles cleanly in the same microtask.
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
      document.getElementById('link-btn')!.setAttribute('href', '#back');
    });
    await expect.poll(() => errors.length).toBe(1);
    expect(errors[0]).toContain('cannot combine "href" with type="submit"');
  });

  test('hydrates Declarative Shadow DOM without duplicating the root', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    const dsdBtn = page.getByRole('button', { name: 'DSD Button' });
    await expect(dsdBtn).toBeVisible();

    const controlCount = await page.evaluate(
      () => document.getElementById('dsd-btn')?.shadowRoot?.querySelectorAll('[part="control"]').length ?? 0,
    );
    expect(controlCount).toBe(1);

    await page.evaluate(() => {
      (window as unknown as { __dsdClicked: boolean }).__dsdClicked = false;
      document.getElementById('dsd-btn')?.addEventListener('click', () => {
        (window as unknown as { __dsdClicked: boolean }).__dsdClicked = true;
      });
    });
    await dsdBtn.click();
    expect(await page.evaluate(() => (window as unknown as { __dsdClicked: boolean }).__dsdClicked)).toBe(true);
  });

  test('respects prefers-reduced-motion: reduce and data-peg-reduced-motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(FIXTURE_URL);

    const mediaAnimName = await page.evaluate(() => {
      const dot = document.getElementById('loading-btn')?.shadowRoot?.querySelector('.loader-dots > span');
      return dot ? getComputedStyle(dot).animationName : null;
    });
    expect(mediaAnimName).toBe('loader-pulse');

    const box = await page.getByRole('button', { name: 'Standalone' }).boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width - 4, box!.y + 4);
    await page.mouse.down();
    const isPressed = await page.evaluate(
      () => document.getElementById('standalone')?.shadowRoot?.querySelector('.control')?.classList.contains('is-pressed') ?? false,
    );
    await page.mouse.up();
    expect(isPressed).toBe(false);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => document.documentElement.setAttribute('data-peg-reduced-motion', ''));
    const attrAnimDuration = await page.evaluate(() => {
      const dot = document.getElementById('loading-btn')?.shadowRoot?.querySelector('.loader-dots > span');
      return dot ? getComputedStyle(dot).animationDuration : null;
    });
    expect(attrAnimDuration).toBe('0s');
  });

  test('renders pill variants, applies 3D press tilt, and toggles circular icon-only mode', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    const styles = await page.evaluate(() => {
      const read = (id: string) => {
        const root = document.getElementById(id)?.shadowRoot;
        const control = root?.querySelector('.control');
        const surface = root?.querySelector('.surface');
        if (!control || !surface) return null;
        return {
          bg: getComputedStyle(surface).backgroundColor,
          border: getComputedStyle(surface).borderTopColor,
          radius: getComputedStyle(control).borderRadius,
          color: getComputedStyle(control).color,
        };
      };
      return {
        primary: read('variant-primary'),
        secondary: read('variant-secondary'),
        outline: read('variant-outline'),
        ghost: read('variant-ghost'),
      };
    });

    expect(styles.primary?.radius).toBe('9999px');
    expect(styles.secondary?.bg).not.toBe(styles.primary?.bg);
    expect(styles.outline?.bg).toBe('rgba(0, 0, 0, 0)');
    expect(styles.ghost?.border).toBe('rgba(0, 0, 0, 0)');

    // Pointer press applies tilt; disabled button ignores press.
    const btn = page.getByRole('button', { name: 'Standalone' });
    const box = await btn.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width - 4, box!.y + 4);
    await page.mouse.down();
    const pressed = await page.evaluate(() => {
      const control = document.getElementById('standalone')?.shadowRoot?.querySelector('.control') as HTMLElement | null;
      return {
        isPressed: control?.classList.contains('is-pressed') ?? false,
        rx: parseFloat(control?.style.getPropertyValue('--_rx') ?? '0'),
        ry: parseFloat(control?.style.getPropertyValue('--_ry') ?? '0'),
      };
    });
    expect(pressed.isPressed).toBe(true);
    expect(pressed.rx).toBeGreaterThan(0);
    expect(pressed.ry).toBeGreaterThan(0);
    await page.mouse.up();

    // Icon-only button is circular and updates dynamically when text is added/removed.
    const iconOnly = await page.evaluate(() => {
      const control = document.getElementById('icon-only-btn')?.shadowRoot?.querySelector('.control') as HTMLElement;
      const rect = control.getBoundingClientRect();
      return { width: rect.width, height: rect.height, isIconOnly: control.classList.contains('icon-only') };
    });
    expect(iconOnly.isIconOnly).toBe(true);
    expect(Math.abs(iconOnly.width - iconOnly.height)).toBeLessThanOrEqual(1);

    await page.evaluate(() => {
      document.getElementById('icon-only-btn')!.append(document.createTextNode('Night'));
    });
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.getElementById('icon-only-btn')?.shadowRoot?.querySelector('.control')?.classList.contains('icon-only'),
        ),
      )
      .toBe(false);
  });

  test('supports loading state without resizing or forcing disabled', async ({ page }) => {
    const errors = capturePageErrors(page);
    await page.goto(FIXTURE_URL);

    const before = await page.evaluate(() => {
      const control = document.getElementById('standalone')?.shadowRoot?.querySelector('.control') as HTMLElement;
      const rect = control.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    });

    await page.evaluate(() => document.getElementById('standalone')?.setAttribute('loading', ''));
    const during = await page.evaluate(() => {
      const control = document.getElementById('standalone')?.shadowRoot?.querySelector('.control') as HTMLElement;
      const rect = control.getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
        ariaBusy: control.getAttribute('aria-busy'),
        dots: control.querySelectorAll('.loader .loader-dots > span').length,
      };
    });
    expect(Math.abs(during.width - before.width)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(during.height - before.height)).toBeLessThanOrEqual(0.5);
    expect(during.ariaBusy).toBe('true');
    expect(during.dots).toBe(3);

    await page.evaluate(() => document.getElementById('standalone')?.removeAttribute('loading'));
    await expect
      .poll(() =>
        page.evaluate(() => {
          const control = document.getElementById('standalone')?.shadowRoot?.querySelector('.control');
          return {
            ariaBusy: control?.getAttribute('aria-busy') ?? null,
            hasLoader: Boolean(control?.querySelector('.loader')),
          };
        }),
      )
      .toEqual({ ariaBusy: null, hasLoader: false });

    await expect(page.getByRole('button', { name: 'Saving' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Submitting' })).toBeDisabled();
    await expect(page.getByRole('link', { name: 'Navigating' })).toHaveAttribute('aria-busy', 'true');
    expect(errors).toEqual([]);
  });

  test('supports peg-toggle-button variants, aria-pressed, composed change, keyboard, disabled, DSD, and form reset', async ({
    page,
  }) => {
    const errors = capturePageErrors(page);
    await page.goto(FIXTURE_URL);

    const outline = page.locator('#tb-outline');
    const outlineBtn = outline.getByRole('button', { name: 'Outline Toggle' });
    await expect(outlineBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(outlineBtn).toHaveAttribute('type', 'button');

    await page.evaluate(() => {
      const events: Array<{ type: string; composed: boolean }> = [];
      const el = document.getElementById('tb-outline')!;
      el.addEventListener('input', (e) => events.push({ type: e.type, composed: e.composed }));
      el.addEventListener('change', (e) => events.push({ type: e.type, composed: e.composed }));
      (window as unknown as { __tbEvents: typeof events }).__tbEvents = events;
    });

    await outlineBtn.click();
    await expect(outlineBtn).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => (window as unknown as { __tbEvents: Array<{ type: string; composed: boolean }> }).__tbEvents)).toEqual([
      { type: 'input', composed: true },
      { type: 'change', composed: true },
    ]);

    await outlineBtn.focus();
    await page.keyboard.press('Space');
    await expect(outlineBtn).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Enter');
    await expect(outlineBtn).toHaveAttribute('aria-pressed', 'true');

    // Dual-icon button is circular.
    const dualBox = await page.locator('#tb-dual').getByRole('button', { name: 'Dark mode' }).boundingBox();
    expect(dualBox).not.toBeNull();
    expect(Math.abs(dualBox!.width - dualBox!.height)).toBeLessThanOrEqual(1);

    await expect(page.locator('#tb-disabled').getByRole('button')).toBeDisabled();
    await expect(page.locator('#tb-fieldset').getByRole('button')).toBeDisabled();

    // Form participation & reset.
    const readForm = () =>
      page.evaluate(() => Object.fromEntries(new FormData(document.getElementById('tb-form') as HTMLFormElement).entries()));
    expect(await readForm()).toEqual({ italic: 'yes' });
    await page.locator('#tb-form-default').getByRole('button', { name: 'Bold' }).click();
    await page.locator('#tb-form-pressed').getByRole('button', { name: 'Italic' }).click();
    expect(await readForm()).toEqual({ bold: 'yes' });
    await page.locator('#tb-form-reset').click();
    expect(await readForm()).toEqual({ italic: 'yes' });

    // DSD upgrade reuses existing [part="control"].
    const dsdControls = await page.evaluate(
      () => document.getElementById('tb-dsd')?.shadowRoot?.querySelectorAll('[part="control"]').length ?? 0,
    );
    expect(dsdControls).toBe(1);

    // Invalid variant throws on connect.
    await page.evaluate(() => {
      const el = document.createElement('peg-toggle-button');
      el.setAttribute('variant', 'primary');
      document.getElementById('dynamic-mount')!.append(el);
    });
    await expect.poll(() => errors.length).toBe(1);
    expect(errors[0]).toMatch(/invalid "variant" value "primary"/);
  });

  test('has no axe accessibility violations in light and dark modes', async ({ page, browserName }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto(FIXTURE_URL);
      await expectNoAxeViolations(page, browserName, `axe violations in ${colorScheme} mode`);
    }
  });
});
