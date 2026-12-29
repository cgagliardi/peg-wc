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

    const durations = await page.evaluate(() => {
      const root = document.getElementById('standalone')?.shadowRoot;
      const read = (sel: string) => {
        const el = root?.querySelector(sel);
        return el ? getComputedStyle(el).transitionDuration : null;
      };
      return {
        control: read('.control'),
        surface: read('.surface'),
        content: read('.content'),
      };
    });

    for (const value of Object.values(durations)) {
      expect(value?.split(',').every((part) => part.trim() === '0s')).toBe(true);
    }

    const box = await page.getByRole('button', { name: 'Standalone' }).boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width - 4, box!.y + 4);
    await page.mouse.down();
    const isPressed = await page.evaluate(
      () => document.getElementById('standalone')?.shadowRoot?.querySelector('.control')?.classList.contains('is-pressed') ?? false,
    );
    await page.mouse.up();
    expect(isPressed).toBe(false);
  });

  test('renders pill shape and distinct styles across primary, secondary, outline, and ghost variants', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    const styles = await page.evaluate(() => {
      const read = (id: string) => {
        const root = document.getElementById(id)?.shadowRoot;
        const control = root?.querySelector('.control');
        const surface = root?.querySelector('.surface');
        if (!control || !surface) return null;
        const controlCs = getComputedStyle(control);
        const surfaceCs = getComputedStyle(surface);
        return {
          backgroundColor: surfaceCs.backgroundColor,
          borderTopColor: surfaceCs.borderTopColor,
          borderTopWidth: surfaceCs.borderTopWidth,
          surfaceBorderRadius: surfaceCs.borderRadius,
          borderRadius: controlCs.borderRadius,
          color: controlCs.color,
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
    expect(styles.primary?.surfaceBorderRadius).toBe('9999px');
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

  test('applies layered pin-pivot 3D tilt on pointer press and center shrink on keyboard', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    const btn = page.getByRole('button', { name: 'Standalone' });
    const box = await btn.boundingBox();
    expect(box).not.toBeNull();

    // Pointer-down near top-right corner tilts both axes positively with distinct shell/content transforms.
    await page.mouse.move(box!.x + box!.width - 4, box!.y + 4);
    await page.mouse.down();

    const pressed = await page.evaluate(() => {
      const root = document.getElementById('standalone')?.shadowRoot;
      const control = root?.querySelector('.control') as HTMLElement | null;
      return {
        isPressed: control?.classList.contains('is-pressed') ?? false,
        rx: parseFloat(control?.style.getPropertyValue('--_rx') ?? '0'),
        ry: parseFloat(control?.style.getPropertyValue('--_ry') ?? '0'),
      };
    });
    expect(pressed.isPressed).toBe(true);
    expect(pressed.rx).toBeGreaterThan(0);
    expect(pressed.ry).toBeGreaterThan(0);

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const root = document.getElementById('standalone')?.shadowRoot;
          const surface = root?.querySelector('.surface');
          const content = root?.querySelector('.content');
          const surfaceTransform = surface ? getComputedStyle(surface).transform : 'none';
          const contentTransform = content ? getComputedStyle(content).transform : 'none';
          return (
            surfaceTransform !== 'none' &&
            contentTransform !== 'none' &&
            surfaceTransform !== contentTransform
          );
        }),
      )
      .toBe(true);

    await page.mouse.up();
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const root = document.getElementById('standalone')?.shadowRoot;
          const control = root?.querySelector('.control');
          const surface = root?.querySelector('.surface');
          const content = root?.querySelector('.content');
          return {
            isPressed: control?.classList.contains('is-pressed') ?? false,
            surface: surface ? getComputedStyle(surface).transform : 'none',
            content: content ? getComputedStyle(content).transform : 'none',
          };
        }),
      )
      .toEqual({ isPressed: false, surface: 'none', content: 'none' });

    // Keyboard Space press triggers straight center compression without tilt.
    await btn.focus();
    await page.keyboard.down('Space');
    const kbPressed = await page.evaluate(() => {
      const control = document.getElementById('standalone')?.shadowRoot?.querySelector('.control') as HTMLElement | null;
      return {
        isPressed: control?.classList.contains('is-pressed') ?? false,
        rx: parseFloat(control?.style.getPropertyValue('--_rx') ?? 'NaN'),
        ry: parseFloat(control?.style.getPropertyValue('--_ry') ?? 'NaN'),
        scale: control?.style.getPropertyValue('--_scale'),
        contentScale: control?.style.getPropertyValue('--_content-scale'),
      };
    });
    expect(kbPressed).toEqual({
      isPressed: true,
      rx: 0,
      ry: 0,
      scale: '0.958',
      contentScale: '0.982',
    });

    await page.keyboard.up('Space');
    await expect
      .poll(async () =>
        page.evaluate(
          () => document.getElementById('standalone')?.shadowRoot?.querySelector('.control')?.classList.contains('is-pressed') ?? false,
        ),
      )
      .toBe(false);

    // Disabled button ignores pointer press effect.
    const disabledBox = await page.getByRole('button', { name: 'Disabled', exact: true }).boundingBox();
    expect(disabledBox).not.toBeNull();
    await page.mouse.move(disabledBox!.x + disabledBox!.width / 2, disabledBox!.y + disabledBox!.height / 2);
    await page.mouse.down();
    const disabledPressed = await page.evaluate(
      () => document.getElementById('disabled-btn')?.shadowRoot?.querySelector('.control')?.classList.contains('is-pressed') ?? false,
    );
    await page.mouse.up();
    expect(disabledPressed).toBe(false);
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

  test('supports pegboard shuffle loading state without resizing or forcing disabled', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(FIXTURE_URL);

    // Toggling loading on #standalone and #icon-only-btn preserves dimensions and lazily renders .loader.
    for (const id of ['standalone', 'icon-only-btn']) {
      const before = await page.evaluate((elId) => {
        const control = document.getElementById(elId)?.shadowRoot?.querySelector('.control') as HTMLElement;
        const rect = control.getBoundingClientRect();
        return {
          width: rect.width,
          height: rect.height,
          hasLoader: Boolean(control.querySelector('.loader')),
          ariaBusy: control.getAttribute('aria-busy'),
        };
      }, id);
      expect(before.hasLoader).toBe(false);
      expect(before.ariaBusy).toBeNull();

      await page.evaluate((elId) => {
        document.getElementById(elId)?.setAttribute('loading', '');
      }, id);

      const during = await page.evaluate((elId) => {
        const root = document.getElementById(elId)?.shadowRoot;
        const control = root?.querySelector('.control') as HTMLElement;
        const rect = control.getBoundingClientRect();
        return {
          width: rect.width,
          height: rect.height,
          ariaBusy: control.getAttribute('aria-busy'),
          dotCount: control.querySelectorAll('.loader .loader-dots > span').length,
          loaderVisible: control.querySelector('.loader')?.classList.contains('is-visible') ?? false,
        };
      }, id);
      expect(Math.abs(during.width - before.width)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(during.height - before.height)).toBeLessThanOrEqual(0.5);
      expect(during.ariaBusy).toBe('true');
      expect(during.dotCount).toBe(3);
      expect(during.loaderVisible).toBe(true);

      await expect
        .poll(() =>
          page.evaluate((elId) => {
            const root = document.getElementById(elId)?.shadowRoot;
            const content = root?.querySelector('.content');
            const loader = root?.querySelector('.loader');
            return {
              content: content ? getComputedStyle(content).opacity : '',
              loader: loader ? getComputedStyle(loader).opacity : '',
            };
          }, id),
        )
        .toEqual({ content: '0', loader: '1' });

      await page.evaluate((elId) => {
        document.getElementById(elId)?.removeAttribute('loading');
      }, id);

      const exiting = await page.evaluate((elId) => {
        const control = document.getElementById(elId)?.shadowRoot?.querySelector('.control') as HTMLElement;
        return {
          ariaBusy: control.getAttribute('aria-busy'),
          loaderVisible: control.querySelector('.loader')?.classList.contains('is-visible') ?? false,
        };
      }, id);
      expect(exiting.ariaBusy).toBeNull();
      expect(exiting.loaderVisible).toBe(false);

      await expect
        .poll(() =>
          page.evaluate((elId) => {
            const root = document.getElementById(elId)?.shadowRoot;
            const control = root?.querySelector('.control') as HTMLElement;
            const content = root?.querySelector('.content');
            return {
              hasLoader: Boolean(control.querySelector('.loader')),
              contentOpacity: content ? getComputedStyle(content).opacity : '',
            };
          }, id),
        )
        .toEqual({ hasLoader: false, contentOpacity: '1' });
    }

    // Toggling loading off and immediately back on mid-exit cancels removal.
    await page.evaluate(() => {
      const btn = document.getElementById('standalone')!;
      btn.setAttribute('loading', '');
    });
    await expect
      .poll(() =>
        page.evaluate(
          () => document.getElementById('standalone')?.shadowRoot?.querySelector('.loader')?.classList.contains('is-visible') ?? false,
        ),
      )
      .toBe(true);
    await page.evaluate(() => {
      const btn = document.getElementById('standalone')!;
      btn.removeAttribute('loading');
      btn.setAttribute('loading', '');
    });
    await page.waitForTimeout(380);
    const survived = await page.evaluate(() => {
      const control = document.getElementById('standalone')?.shadowRoot?.querySelector('.control');
      const loader = control?.querySelector('.loader');
      return {
        ariaBusy: control?.getAttribute('aria-busy') ?? null,
        loaderVisible: loader?.classList.contains('is-visible') ?? false,
      };
    });
    expect(survived).toEqual({ ariaBusy: 'true', loaderVisible: true });
    await page.evaluate(() => {
      document.getElementById('standalone')?.removeAttribute('loading');
    });

    // Loading button retains its accessible name, stays enabled, fires clicks, and tilts .loader.
    const loadingBtn = page.getByRole('button', { name: 'Saving' });
    await expect(loadingBtn).toBeEnabled();
    await page.evaluate(() => {
      (window as unknown as { __loadingClicks: number }).__loadingClicks = 0;
      document.getElementById('loading-btn')?.addEventListener('click', () => {
        (window as unknown as { __loadingClicks: number }).__loadingClicks += 1;
      });
    });
    const loadingBox = await loadingBtn.boundingBox();
    expect(loadingBox).not.toBeNull();
    await page.mouse.move(loadingBox!.x + loadingBox!.width - 4, loadingBox!.y + 4);
    await page.mouse.down();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const loader = document.getElementById('loading-btn')?.shadowRoot?.querySelector('.loader');
          return loader ? getComputedStyle(loader).transform : 'none';
        }),
      )
      .not.toBe('none');
    await page.mouse.up();
    const loadingClicks = await page.evaluate(
      () => (window as unknown as { __loadingClicks: number }).__loadingClicks,
    );
    expect(loadingClicks).toBe(1);

    // Loading + disabled button stays disabled and ignores press tilt.
    const loadingDisabledBtn = page.getByRole('button', { name: 'Submitting' });
    await expect(loadingDisabledBtn).toBeDisabled();
    const disabledBox = await loadingDisabledBtn.boundingBox();
    expect(disabledBox).not.toBeNull();
    await page.mouse.move(disabledBox!.x + disabledBox!.width / 2, disabledBox!.y + disabledBox!.height / 2);
    await page.mouse.down();
    const disabledPressed = await page.evaluate(
      () => document.getElementById('loading-disabled-btn')?.shadowRoot?.querySelector('.control')?.classList.contains('is-pressed') ?? false,
    );
    await page.mouse.up();
    expect(disabledPressed).toBe(false);

    // Loading works cleanly on href link buttons without throwing.
    const loadingLink = page.getByRole('link', { name: 'Navigating' });
    await expect(loadingLink).toHaveAttribute('aria-busy', 'true');
    const linkLoaderDots = await page.evaluate(
      () => document.getElementById('loading-link-btn')?.shadowRoot?.querySelectorAll('.loader .loader-dots > span').length ?? 0,
    );
    expect(linkLoaderDots).toBe(3);
    expect(errors).toEqual([]);
  });

  test('switches loading indicator to pulse under prefers-reduced-motion and stops under data-peg-reduced-motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(FIXTURE_URL);

    const mediaAnimName = await page.evaluate(() => {
      const dot = document.getElementById('loading-btn')?.shadowRoot?.querySelector('.loader-dots > span');
      return dot ? getComputedStyle(dot).animationName : null;
    });
    expect(mediaAnimName).toBe('loader-pulse');

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-peg-reduced-motion', '');
    });

    const attrAnimDuration = await page.evaluate(() => {
      const dot = document.getElementById('loading-btn')?.shadowRoot?.querySelector('.loader-dots > span');
      return dot ? getComputedStyle(dot).animationDuration : null;
    });
    expect(attrAnimDuration).toBe('0s');
  });

  test('supports peg-toggle-button variants, aria-pressed, keyboard, dual icons, disabled, DSD, and form reset', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    // Outline (default) and ghost toggle aria-pressed, emit input/change, and keep stable labels.
    const outline = page.locator('#tb-outline');
    const outlineBtn = outline.getByRole('button', { name: 'Outline Toggle' });
    await expect(outlineBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(outlineBtn).toHaveAttribute('type', 'button');

    const eventLog = await page.evaluate(() => {
      const events: string[] = [];
      const el = document.getElementById('tb-outline')!;
      el.addEventListener('input', () => events.push('input'));
      el.addEventListener('change', () => events.push('change'));
      (window as unknown as { __tbEvents: string[] }).__tbEvents = events;
      return events;
    });
    expect(eventLog).toEqual([]);

    await outlineBtn.click();
    await expect(outlineBtn).toHaveAttribute('aria-pressed', 'true');
    expect(await outline.evaluate((el) => (el as HTMLElement & { pressed: boolean }).pressed)).toBe(true);
    expect(await page.evaluate(() => (window as unknown as { __tbEvents: string[] }).__tbEvents)).toEqual([
      'input',
      'change',
    ]);

    // Keyboard Space/Enter toggle without submitting forms.
    await outlineBtn.focus();
    await page.keyboard.press('Space');
    await expect(outlineBtn).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Enter');
    await expect(outlineBtn).toHaveAttribute('aria-pressed', 'true');

    // Dual-icon icon-only button is circular and exposes has-pressed-icon + icon-only.
    const dual = page.locator('#tb-dual');
    const dualBtn = dual.getByRole('button', { name: 'Dark mode' });
    const dualBox = await dualBtn.boundingBox();
    expect(dualBox).not.toBeNull();
    expect(Math.abs(dualBox!.width - dualBox!.height)).toBeLessThanOrEqual(1);
    const dualClasses = await dual.evaluate((el) => {
      const ctrl = el.shadowRoot?.querySelector('.control');
      return {
        iconOnly: ctrl?.classList.contains('icon-only') ?? false,
        hasPressedIcon: ctrl?.classList.contains('has-pressed-icon') ?? false,
      };
    });
    expect(dualClasses).toEqual({ iconOnly: true, hasPressedIcon: true });

    // Disabled and fieldset-disabled toggle buttons block clicks and stay false.
    await expect(page.locator('#tb-disabled').getByRole('button')).toBeDisabled();
    await expect(page.locator('#tb-fieldset').getByRole('button')).toBeDisabled();

    // Form participation & reset restore defaultPressed.
    const readForm = () =>
      page.evaluate(() => {
        const form = document.getElementById('tb-form') as HTMLFormElement;
        return Object.fromEntries(new FormData(form).entries());
      });
    expect(await readForm()).toEqual({ italic: 'yes' });

    await page.locator('#tb-form-default').getByRole('button', { name: 'Bold' }).click();
    await page.locator('#tb-form-pressed').getByRole('button', { name: 'Italic' }).click();
    expect(await readForm()).toEqual({ bold: 'yes' });

    await page.locator('#tb-form-reset').click();
    expect(await readForm()).toEqual({ italic: 'yes' });
    await expect(page.locator('#tb-form-default').getByRole('button')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#tb-form-pressed').getByRole('button')).toHaveAttribute('aria-pressed', 'true');

    // DSD upgrade reuses existing [part="control"] cleanly without duplicating controls.
    const dsdInfo = await page.evaluate(() => {
      const root = document.getElementById('tb-dsd')?.shadowRoot;
      return {
        controlCount: root?.querySelectorAll('[part="control"]').length ?? 0,
        hasSurface: Boolean(root?.querySelector('.surface')),
        hasContent: Boolean(root?.querySelector('.content')),
      };
    });
    expect(dsdInfo).toEqual({ controlCount: 1, hasSurface: true, hasContent: true });
    await page.locator('#tb-dsd').getByRole('button', { name: 'DSD Toggle' }).click();
    await expect(page.locator('#tb-dsd').getByRole('button')).toHaveAttribute('aria-pressed', 'true');

    // Invalid variant throws during connectedCallback (reported as pageerror).
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.evaluate(() => {
      const el = document.createElement('peg-toggle-button');
      el.setAttribute('variant', 'primary');
      document.getElementById('dynamic-mount')!.append(el);
    });
    await expect.poll(() => errors.length).toBe(1);
    expect(errors[0]).toMatch(/invalid "variant" value "primary"/);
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
