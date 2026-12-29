import { expect, test } from '@playwright/test';
import {
  captureFormSubmissions,
  capturePageErrors,
  expectNoAxeViolations,
  readFormSubmissions,
} from './helpers.ts';

const FIXTURE_URL = '/tests/e2e/fixtures/controls.html';

test.describe('<peg-checkbox>, <peg-toggle>, <peg-radio>, and <peg-slider>', () => {
  test('exposes native roles, names, and aria-describedby for slotted and external labels', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);

    await expect(page.getByRole('checkbox', { name: 'I agree to terms' })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'External checkbox' })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Enable notifications' })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'External toggle' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Free' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Team' })).toBeVisible();
    await expect(page.getByRole('slider', { name: 'Volume' })).toHaveValue('25');
    await expect(page.getByRole('slider', { name: 'Brightness' })).toHaveValue('5');

    const desc = await page.evaluate(() => {
      const hint = document.createElement('span');
      hint.id = 'terms-hint';
      hint.textContent = 'Required to continue';
      document.body.append(hint);
      const cb = document.getElementById('terms')!;
      cb.setAttribute('aria-describedby', 'terms-hint');
      return cb.shadowRoot?.querySelector('[part="control"]')?.getAttribute('aria-description') ?? null;
    });
    expect(desc).toBe('Required to continue');
  });

  test('toggles checkbox/toggle and checks radio via external <label for> without double firing', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);
    await page.evaluate(() => {
      const win = window as unknown as { __changes: string[] };
      win.__changes = [];
      for (const id of ['ext-checkbox', 'ext-toggle', 'plan-team']) {
        document.getElementById(id)?.addEventListener('change', () => win.__changes.push(id));
      }
    });

    await page.locator('label[for="ext-checkbox"]').click();
    await expect(page.getByRole('checkbox', { name: 'External checkbox' })).toBeChecked();

    await page.locator('label[for="ext-toggle"]').click();
    await expect(page.getByRole('switch', { name: 'External toggle' })).not.toBeChecked();

    const teamRadio = page.getByRole('radio', { name: 'Team' });
    await page.locator('label[for="plan-team"]').click();
    await expect(teamRadio).toBeChecked();
    // Clicking an already-checked radio label must not uncheck it.
    await page.locator('label[for="plan-team"]').click();
    await expect(teamRadio).toBeChecked();

    expect(await page.evaluate(() => (window as unknown as { __changes: string[] }).__changes)).toEqual([
      'ext-checkbox',
      'ext-toggle',
      'plan-team',
    ]);
  });

  test('prioritizes checkbox indeterminate visually over checked and clears it on user activation', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);

    const readMarkOpacity = (id: string) =>
      page.evaluate((targetId) => {
        const root = document.getElementById(targetId)?.shadowRoot;
        const check = root?.querySelector('.check');
        const dash = root?.querySelector('.dash');
        return {
          check: check ? getComputedStyle(check).opacity : null,
          dash: dash ? getComputedStyle(dash).opacity : null,
        };
      }, id);

    // checked = true then indeterminate = true shows only .dash while preserving both properties.
    const state = await page.evaluate(() => {
      const el = document.getElementById('indet-checkbox') as HTMLInputElement & { indeterminate: boolean };
      el.checked = true;
      el.indeterminate = true;
      return { checked: el.checked, indeterminate: el.indeterminate };
    });
    expect(state).toEqual({ checked: true, indeterminate: true });
    await expect.poll(() => readMarkOpacity('indet-checkbox')).toEqual({ check: '0', dash: '1' });

    // Attribute changes preserve indeterminate.
    const afterToggle = await page.evaluate(() => {
      const el = document.getElementById('indet-checkbox') as HTMLInputElement & { indeterminate: boolean };
      el.toggleAttribute('disabled', true);
      el.toggleAttribute('disabled', false);
      return { checked: el.checked, indeterminate: el.indeterminate };
    });
    expect(afterToggle).toEqual({ checked: true, indeterminate: true });

    // Pre-connect indeterminate applies on connect.
    await page.evaluate(() => {
      const el = document.createElement('peg-checkbox') as HTMLElement & { indeterminate: boolean };
      el.id = 'pre-connect-indet';
      el.textContent = 'Pre-connected';
      el.indeterminate = true;
      document.getElementById('dynamic-mount')!.append(el);
    });
    await expect.poll(() => readMarkOpacity('pre-connect-indet')).toEqual({ check: '0', dash: '1' });

    // Direct click clears indeterminate and toggles checked.
    await page.getByRole('checkbox', { name: 'Select all' }).click();
    const afterClick = await page.evaluate(() => {
      const el = document.getElementById('indet-checkbox') as HTMLInputElement & { indeterminate: boolean };
      return { checked: el.checked, indeterminate: el.indeterminate };
    });
    expect(afterClick).toEqual({ checked: false, indeterminate: false });
    await expect.poll(() => readMarkOpacity('indet-checkbox')).toEqual({ check: '0', dash: '0' });

    // External <label for> activation also clears indeterminate and toggles checked.
    await page.evaluate(() => {
      const el = document.getElementById('ext-checkbox') as HTMLInputElement & { indeterminate: boolean };
      el.checked = false;
      el.indeterminate = true;
    });
    await page.locator('label[for="ext-checkbox"]').click();
    const afterExt = await page.evaluate(() => {
      const el = document.getElementById('ext-checkbox') as HTMLInputElement & { indeterminate: boolean };
      return { checked: el.checked, indeterminate: el.indeterminate };
    });
    expect(afterExt).toEqual({ checked: true, indeterminate: false });
  });

  test('coordinates radio mutual exclusion, roving tabindex, arrow-key wrapping, and group invalid state', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL);
    await captureFormSubmissions(page, 'controls-form');

    const free = page.getByRole('radio', { name: 'Free' });
    const pro = page.getByRole('radio', { name: 'Pro (unavailable)' });
    const team = page.getByRole('radio', { name: 'Team' });

    await expect(pro).toBeDisabled();
    await expect(free).toHaveAttribute('tabindex', '0');
    await expect(team).toHaveAttribute('tabindex', '-1');

    // Submitting unchecked marks required checkbox and enabled radios invalid.
    await page.getByRole('button', { name: 'Submit' }).click();
    expect(await readFormSubmissions(page)).toHaveLength(0);
    await expect(page.getByRole('checkbox', { name: 'I agree to terms' })).toHaveAttribute('aria-invalid', 'true');

    await page.getByRole('checkbox', { name: 'I agree to terms' }).click();
    await page.getByRole('button', { name: 'Submit' }).click();
    expect(await readFormSubmissions(page)).toHaveLength(0);
    await expect(free).toHaveAttribute('aria-invalid', 'true');
    await expect(pro).not.toHaveAttribute('aria-invalid');
    await expect(team).toHaveAttribute('aria-invalid', 'true');

    await free.focus();
    await page.keyboard.press('ArrowDown');
    await expect(team).toBeChecked();
    await expect(free).not.toBeChecked();
    await expect(team).toHaveAttribute('tabindex', '0');
    await expect(free).toHaveAttribute('tabindex', '-1');

    await page.keyboard.press('ArrowRight');
    await expect(free).toBeChecked();
    await page.keyboard.press('ArrowUp');
    await expect(team).toBeChecked();
  });

  test('participates in FormData submission and reset across all controls', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await captureFormSubmissions(page, 'controls-form');

    await page.getByRole('checkbox', { name: 'I agree to terms' }).click();
    await page.getByRole('radio', { name: 'Team' }).click();
    await page.getByRole('switch', { name: 'Enable notifications' }).click();
    const volume = page.getByRole('slider', { name: 'Volume' });
    await volume.focus();
    await page.keyboard.press('ArrowRight');

    await page.getByRole('button', { name: 'Submit' }).click();
    expect(await readFormSubmissions(page)).toEqual([
      { terms: 'yes', notify: 'on', beta: '1', plan: 'team', volume: '30' },
    ]);

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByRole('checkbox', { name: 'I agree to terms' })).not.toBeChecked();
    await expect(page.getByRole('switch', { name: 'Enable notifications' })).not.toBeChecked();
    await expect(page.getByRole('switch', { name: 'External toggle' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Team' })).not.toBeChecked();
    await expect(volume).toHaveValue('25');
  });

  test('respects <fieldset disabled> without mutating host disabled attributes', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    await expect(page.getByRole('checkbox', { name: 'Locked checkbox' })).toBeDisabled();
    await expect(page.getByRole('switch', { name: 'Locked toggle' })).toBeDisabled();
    await expect(page.getByRole('radio', { name: 'Locked radio' })).toBeDisabled();
    await expect(page.getByRole('slider', { name: 'Locked slider' })).toBeDisabled();

    await page.evaluate(() => {
      (document.getElementById('disabled-controls-fs') as HTMLFieldSetElement).disabled = false;
    });

    await expect(page.getByRole('checkbox', { name: 'Locked checkbox' })).toBeEnabled();
    await expect(page.getByRole('switch', { name: 'Locked toggle' })).toBeEnabled();
    await expect(page.getByRole('radio', { name: 'Locked radio' })).toBeEnabled();
    await expect(page.getByRole('slider', { name: 'Locked slider' })).toBeEnabled();

    const hostDisabled = await page.evaluate(() =>
      ['fs-cb', 'fs-tg', 'fs-rb', 'fs-sl'].map(
        (id) => document.getElementById(id)?.hasAttribute('disabled') ?? true,
      ),
    );
    expect(hostDisabled).toEqual([false, false, false, false]);
  });

  test('validates <peg-slider> bounds and manages opt-in ticks and checkbox sparks', async ({ page }) => {
    const errors = capturePageErrors(page);
    await page.goto(FIXTURE_URL);

    await page.evaluate(() => {
      const mount = document.getElementById('dynamic-mount')!;
      const gt = document.createElement('peg-slider');
      gt.setAttribute('min', '10');
      gt.setAttribute('max', '5');
      mount.appendChild(gt);

      const badStep = document.createElement('peg-slider');
      badStep.setAttribute('step', '0');
      mount.appendChild(badStep);
    });
    await expect.poll(() => errors.length).toBe(2);
    expect(errors.some((m) => m.includes('"min" (10) must be less than "max" (5)'))).toBe(true);
    expect(errors.some((m) => m.includes('"step" must be "any" or a positive number'))).toBe(true);

    // Ticks render discrete dots and auto-hide above 20 intervals or step="any".
    const tickStates = await page.evaluate(() => {
      const slider = document.createElement('peg-slider');
      slider.setAttribute('min', '0');
      slider.setAttribute('max', '100');
      slider.setAttribute('step', '25');
      slider.setAttribute('value', '50');
      slider.setAttribute('ticks', '');
      document.getElementById('dynamic-mount')!.appendChild(slider);
      const read = () => {
        const ticks = slider.shadowRoot!.querySelector<HTMLElement>('.ticks')!;
        return {
          hidden: ticks.hidden,
          total: ticks.querySelectorAll('.tick').length,
          filled: ticks.querySelectorAll('.tick.is-filled').length,
        };
      };
      const stepped = read();
      slider.setAttribute('step', '1');
      const fine = read();
      slider.setAttribute('step', 'any');
      const anyStep = read();
      return { stepped, fine, anyStep };
    });
    expect(tickStates).toEqual({
      stepped: { hidden: false, total: 5, filled: 3 },
      fine: { hidden: true, total: 0, filled: 0 },
      anyStep: { hidden: true, total: 0, filled: 0 },
    });

    // Opt-in sparks burst is created lazily only on dynamic check.
    expect(
      await page.evaluate(() => Boolean(document.getElementById('sparks-prechecked')?.shadowRoot?.querySelector('.burst'))),
    ).toBe(false);
    await page.getByRole('checkbox', { name: 'Celebrate' }).click();
    expect(
      await page.evaluate(() => Boolean(document.getElementById('sparks-cb')?.shadowRoot?.querySelector('.burst.is-bursting-check'))),
    ).toBe(true);
  });

  test('upgrades Declarative Shadow DOM controls without duplicating [part="control"]', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    const counts = await page.evaluate(() => {
      const tpl = document.createElement('template');
      tpl.innerHTML =
        '<peg-checkbox id="dsd-cb"><template shadowrootmode="open"><label class="wrapper"><input part="control" class="control" type="checkbox"><span class="label" part="label"><slot></slot></span></label></template>DSD Check</peg-checkbox>' +
        '<peg-radio id="dsd-rb" name="dsd-plan" value="a"><template shadowrootmode="open"><label class="wrapper"><input part="control" class="control" type="radio"><span class="label" part="label"><slot></slot></span></label></template>DSD Radio</peg-radio>' +
        '<peg-toggle id="dsd-tg"><template shadowrootmode="open"><label class="wrapper"><input part="control" class="control" type="checkbox" role="switch"><span class="label" part="label"><slot></slot></span></label></template>DSD Toggle</peg-toggle>' +
        '<peg-slider id="dsd-sl"><template shadowrootmode="open"><input part="control" class="control" type="range"></template></peg-slider>';
      document.getElementById('dynamic-mount')!.appendChild(tpl.content.cloneNode(true));
      return ['dsd-cb', 'dsd-rb', 'dsd-tg', 'dsd-sl'].map(
        (id) => document.getElementById(id)?.shadowRoot?.querySelectorAll('[part="control"]').length ?? 0,
      );
    });
    expect(counts).toEqual([1, 1, 1, 1]);
  });

  test('respects prefers-reduced-motion: reduce and RTL direction', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(FIXTURE_URL);

    await page.getByRole('checkbox', { name: 'Celebrate' }).click();
    expect(
      await page.evaluate(() => Boolean(document.getElementById('sparks-cb')?.shadowRoot?.querySelector('.burst'))),
    ).toBe(false);

    await page.getByRole('switch', { name: 'Enable notifications' }).click();
    expect(
      await page.evaluate(
        () => document.getElementById('notify')?.shadowRoot?.querySelector('.thumb')?.classList.contains('is-gliding') ?? false,
      ),
    ).toBe(false);

    // RTL flips slider fill alignment and radio arrow-key direction.
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    const rtlSlider = await page.evaluate(() => {
      const root = document.getElementById('volume')!.shadowRoot!;
      const track = root.querySelector('.track')!.getBoundingClientRect();
      const fill = root.querySelector('.fill')!.getBoundingClientRect();
      return { deltaRight: Math.abs(fill.right - track.right), ratio: fill.width / track.width };
    });
    expect(rtlSlider.deltaRight).toBeLessThanOrEqual(1);
    expect(rtlSlider.ratio).toBeCloseTo(0.25, 1);

    const free = page.getByRole('radio', { name: 'Free' });
    const team = page.getByRole('radio', { name: 'Team' });
    await free.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(team).toBeChecked();
    await page.keyboard.press('ArrowRight');
    await expect(free).toBeChecked();
  });

  test('has no axe accessibility violations in light and dark modes', async ({ page, browserName }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto(FIXTURE_URL);
      await expectNoAxeViolations(page, browserName, `axe violations in ${colorScheme} mode`);
    }
  });
});
