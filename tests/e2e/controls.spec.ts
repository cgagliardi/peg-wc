import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const FIXTURE_URL = '/tests/e2e/fixtures/controls.html';

test.describe('<peg-checkbox>, <peg-toggle>, <peg-radio>, and <peg-slider>', () => {
  test('exposes native roles and names for both slotted and external labels', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    await expect(page.getByRole('checkbox', { name: 'I agree to terms' })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'External checkbox' })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Enable notifications' })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'External toggle' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Free' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Team' })).toBeVisible();
    await expect(page.getByRole('slider', { name: 'Volume' })).toHaveValue('25');
    await expect(page.getByRole('slider', { name: 'Brightness' })).toHaveValue('5');
  });

  test('toggles checkbox/toggle and checks radio via external <label for> without double firing', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await page.evaluate(() => {
      const win = window as unknown as { __changes: string[] };
      win.__changes = [];
      for (const id of ['ext-checkbox', 'ext-toggle', 'plan-team']) {
        document.getElementById(id)?.addEventListener('change', () => win.__changes.push(id));
      }
    });

    const extCb = page.getByRole('checkbox', { name: 'External checkbox' });
    await page.locator('label[for="ext-checkbox"]').click();
    await expect(extCb).toBeChecked();

    const extTg = page.getByRole('switch', { name: 'External toggle' });
    await page.locator('label[for="ext-toggle"]').click();
    await expect(extTg).not.toBeChecked();

    const teamRadio = page.getByRole('radio', { name: 'Team' });
    await page.locator('label[for="plan-team"]').click();
    await expect(teamRadio).toBeChecked();
    // Clicking an already-checked radio label must not uncheck it.
    await page.locator('label[for="plan-team"]').click();
    await expect(teamRadio).toBeChecked();

    const changes = await page.evaluate(
      () => (window as unknown as { __changes: string[] }).__changes,
    );
    expect(changes).toEqual(['ext-checkbox', 'ext-toggle', 'plan-team']);
  });

  test('clears checkbox indeterminate state on user click', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await page.evaluate(() => {
      const el = document.getElementById('indet-checkbox') as unknown as { indeterminate: boolean };
      el.indeterminate = true;
    });

    expect(
      await page.evaluate(
        () => (document.getElementById('indet-checkbox') as unknown as { indeterminate: boolean }).indeterminate,
      ),
    ).toBe(true);

    const cb = page.getByRole('checkbox', { name: 'Select all' });
    await cb.click();
    await expect(cb).toBeChecked();
    expect(
      await page.evaluate(
        () => (document.getElementById('indet-checkbox') as unknown as { indeterminate: boolean }).indeterminate,
      ),
    ).toBe(false);
  });

  test('prioritizes indeterminate visually over checked and preserves it across programmatic updates', async ({ page }) => {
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

    // 1. Visual precedence: checked = true then indeterminate = true keeps both states and shows only .dash.
    const stateAfterIndet = await page.evaluate(() => {
      const el = document.getElementById('indet-checkbox') as HTMLInputElement & { indeterminate: boolean };
      el.checked = true;
      el.indeterminate = true;
      return { checked: el.checked, indeterminate: el.indeterminate };
    });
    expect(stateAfterIndet).toEqual({ checked: true, indeterminate: true });
    await expect.poll(() => readMarkOpacity('indet-checkbox')).toEqual({ check: '0', dash: '1' });

    // Clearing indeterminate while checked = true switches cleanly back to .check.
    await page.evaluate(() => {
      const el = document.getElementById('indet-checkbox') as unknown as { indeterminate: boolean };
      el.indeterminate = false;
    });
    await expect.poll(() => readMarkOpacity('indet-checkbox')).toEqual({ check: '1', dash: '0' });

    // 2. Order independence & attribute persistence.
    const stateAfterOrderFlip = await page.evaluate(() => {
      const el = document.getElementById('indet-checkbox') as HTMLInputElement & { indeterminate: boolean };
      el.checked = false;
      el.indeterminate = true;
      el.checked = true;
      return { checked: el.checked, indeterminate: el.indeterminate };
    });
    expect(stateAfterOrderFlip).toEqual({ checked: true, indeterminate: true });
    await expect.poll(() => readMarkOpacity('indet-checkbox')).toEqual({ check: '0', dash: '1' });

    const stateAfterAttrToggle = await page.evaluate(() => {
      const el = document.getElementById('indet-checkbox') as HTMLInputElement & { indeterminate: boolean };
      el.toggleAttribute('disabled', true);
      el.toggleAttribute('disabled', false);
      el.toggleAttribute('required', true);
      el.toggleAttribute('required', false);
      return { checked: el.checked, indeterminate: el.indeterminate };
    });
    expect(stateAfterAttrToggle).toEqual({ checked: true, indeterminate: true });

    const preConnectState = await page.evaluate(() => {
      const el = document.createElement('peg-checkbox') as HTMLElement & {
        checked: boolean;
        indeterminate: boolean;
      };
      el.id = 'pre-connect-indet';
      el.textContent = 'Pre-connected';
      el.indeterminate = true;
      document.getElementById('dynamic-mount')!.append(el);
      return { indeterminate: el.indeterminate };
    });
    expect(preConnectState).toEqual({ indeterminate: true });
    await expect.poll(() => readMarkOpacity('pre-connect-indet')).toEqual({ check: '0', dash: '1' });

    // 3. User activation clears indeterminate and toggles checked.
    const indetCb = page.getByRole('checkbox', { name: 'Select all' });
    await indetCb.click();
    const afterDirectClick = await page.evaluate(() => {
      const el = document.getElementById('indet-checkbox') as HTMLInputElement & { indeterminate: boolean };
      return { checked: el.checked, indeterminate: el.indeterminate };
    });
    expect(afterDirectClick).toEqual({ checked: false, indeterminate: false });
    await expect.poll(() => readMarkOpacity('indet-checkbox')).toEqual({ check: '0', dash: '0' });

    // External <label for> activation when checked = true, indeterminate = true -> false, false.
    await page.evaluate(() => {
      const el = document.getElementById('ext-checkbox') as HTMLInputElement & { indeterminate: boolean };
      el.checked = true;
      el.indeterminate = true;
    });
    await page.locator('label[for="ext-checkbox"]').click();
    const afterExtTrue = await page.evaluate(() => {
      const el = document.getElementById('ext-checkbox') as HTMLInputElement & { indeterminate: boolean };
      return { checked: el.checked, indeterminate: el.indeterminate };
    });
    expect(afterExtTrue).toEqual({ checked: false, indeterminate: false });

    // External <label for> activation when checked = false, indeterminate = true -> true, false.
    await page.evaluate(() => {
      const el = document.getElementById('ext-checkbox') as HTMLInputElement & { indeterminate: boolean };
      el.checked = false;
      el.indeterminate = true;
    });
    await page.locator('label[for="ext-checkbox"]').click();
    const afterExtFalse = await page.evaluate(() => {
      const el = document.getElementById('ext-checkbox') as HTMLInputElement & { indeterminate: boolean };
      return { checked: el.checked, indeterminate: el.indeterminate };
    });
    expect(afterExtFalse).toEqual({ checked: true, indeterminate: false });
  });

  test('coordinates radio mutual exclusion, roving tabindex, and arrow-key wrapping', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    const free = page.getByRole('radio', { name: 'Free' });
    const pro = page.getByRole('radio', { name: 'Pro (unavailable)' });
    const team = page.getByRole('radio', { name: 'Team' });

    await expect(pro).toBeDisabled();
    await expect(free).toHaveAttribute('tabindex', '0');
    await expect(team).toHaveAttribute('tabindex', '-1');

    await free.focus();
    await page.keyboard.press('ArrowDown');
    // Skips disabled "Pro" and checks "Team".
    await expect(team).toBeChecked();
    await expect(free).not.toBeChecked();
    await expect(team).toHaveAttribute('tabindex', '0');
    await expect(free).toHaveAttribute('tabindex', '-1');

    await page.keyboard.press('ArrowRight');
    // Wraps back to "Free".
    await expect(free).toBeChecked();
    await expect(team).not.toBeChecked();

    await page.keyboard.press('ArrowUp');
    await expect(team).toBeChecked();
  });

  test('participates in FormData submission, required validation, and reset', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await page.evaluate(() => {
      const form = document.getElementById('controls-form') as HTMLFormElement;
      const win = window as unknown as { __submissions: Array<Record<string, string>> };
      win.__submissions = [];
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        win.__submissions.push(Object.fromEntries(new FormData(form).entries()) as Record<string, string>);
      });
    });

    // Unchecked required checkbox and radio group block submission.
    await page.getByRole('button', { name: 'Submit' }).click();
    let submissions = await page.evaluate(
      () => (window as unknown as { __submissions: Array<Record<string, string>> }).__submissions,
    );
    expect(submissions).toHaveLength(0);

    await page.getByRole('checkbox', { name: 'I agree to terms' }).click();
    // Still blocked until a radio in the required group is checked.
    await page.getByRole('button', { name: 'Submit' }).click();
    submissions = await page.evaluate(
      () => (window as unknown as { __submissions: Array<Record<string, string>> }).__submissions,
    );
    expect(submissions).toHaveLength(0);

    await page.getByRole('radio', { name: 'Team' }).click();
    await page.getByRole('switch', { name: 'Enable notifications' }).click();
    const volume = page.getByRole('slider', { name: 'Volume' });
    await volume.focus();
    await page.keyboard.press('ArrowRight');

    await page.getByRole('button', { name: 'Submit' }).click();
    submissions = await page.evaluate(
      () => (window as unknown as { __submissions: Array<Record<string, string>> }).__submissions,
    );
    expect(submissions).toEqual([
      {
        terms: 'yes',
        notify: 'on',
        beta: '1',
        plan: 'team',
        volume: '30',
      },
    ]);

    // Reset restores initial defaults.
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

  test('validates <peg-slider> bounds on connect and via microtask on mutations', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(FIXTURE_URL);
    await page.evaluate(() => {
      const mount = document.getElementById('dynamic-mount')!;

      const gt = document.createElement('peg-slider');
      gt.setAttribute('min', '10');
      gt.setAttribute('max', '5');
      mount.appendChild(gt);

      const eq = document.createElement('peg-slider');
      eq.setAttribute('min', '5');
      eq.setAttribute('max', '5');
      mount.appendChild(eq);

      const badStep = document.createElement('peg-slider');
      badStep.setAttribute('step', '0');
      mount.appendChild(badStep);
    });

    await expect.poll(() => errors.length).toBe(3);
    expect(errors.some((m) => m.includes('"min" (10) must be less than "max" (5)'))).toBe(true);
    expect(errors.some((m) => m.includes('"min" (5) must be less than "max" (5)'))).toBe(true);
    expect(errors.some((m) => m.includes('"step" must be "any" or a positive number'))).toBe(true);

    errors.length = 0;
    await page.evaluate(async () => {
      const slider = document.createElement('peg-slider');
      slider.setAttribute('min', '0');
      slider.setAttribute('max', '10');
      document.getElementById('dynamic-mount')!.appendChild(slider);

      slider.setAttribute('min', '20');
      slider.setAttribute('max', '50');
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(errors).toEqual([]);
  });

  test('renders seated 3D squircle checkbox layers, triggers seat-rise and opt-in lazy sparks without firing on load/uncheck/reset', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    // Default and pre-checked checkboxes have .hit/.box/.fill/.mark/.check/.dash layers, zero idle .burst, and no idle .is-rising.
    const defaultMeta = await page.evaluate(() => {
      const read = (id: string) => {
        const root = document.getElementById(id)?.shadowRoot;
        const burst = root?.querySelector('.burst');
        return {
          hasHit: Boolean(root?.querySelector('.hit')),
          hasBox: Boolean(root?.querySelector('.box[part="box"]')),
          hasFill: Boolean(root?.querySelector('.fill')),
          hasMark: Boolean(root?.querySelector('.mark')),
          hasCheck: Boolean(root?.querySelector('.check')),
          hasDash: Boolean(root?.querySelector('.dash')),
          checkRising: root?.querySelector('.check')?.classList.contains('is-rising') ?? false,
          dashRising: root?.querySelector('.dash')?.classList.contains('is-rising') ?? false,
          hasBurst: Boolean(burst),
          burstCheck: burst?.classList.contains('is-bursting-check') ?? false,
          burstIndet: burst?.classList.contains('is-bursting-indet') ?? false,
        };
      };
      return { terms: read('terms'), prechecked: read('sparks-prechecked') };
    });
    expect(defaultMeta).toEqual({
      terms: {
        hasHit: true,
        hasBox: true,
        hasFill: true,
        hasMark: true,
        hasCheck: true,
        hasDash: true,
        checkRising: false,
        dashRising: false,
        hasBurst: false,
        burstCheck: false,
        burstIndet: false,
      },
      prechecked: {
        hasHit: true,
        hasBox: true,
        hasFill: true,
        hasMark: true,
        hasCheck: true,
        hasDash: true,
        checkRising: false,
        dashRising: false,
        hasBurst: false,
        burstCheck: false,
        burstIndet: false,
      },
    });

    // Checking default checkbox triggers .check.is-rising without creating .burst.
    const termsCb = page.getByRole('checkbox', { name: 'I agree to terms' });
    await termsCb.click();
    const termsAfterCheck = await page.evaluate(() => {
      const root = document.getElementById('terms')?.shadowRoot;
      return {
        checkRising: root?.querySelector('.check')?.classList.contains('is-rising') ?? false,
        dashRising: root?.querySelector('.dash')?.classList.contains('is-rising') ?? false,
        hasBurst: Boolean(root?.querySelector('.burst')),
      };
    });
    expect(termsAfterCheck).toEqual({ checkRising: true, dashRising: false, hasBurst: false });

    // Unchecking default checkbox clears .is-rising.
    await termsCb.click();
    const termsAfterUncheck = await page.evaluate(() => {
      const root = document.getElementById('terms')?.shadowRoot;
      return {
        checkRising: root?.querySelector('.check')?.classList.contains('is-rising') ?? false,
        dashRising: root?.querySelector('.dash')?.classList.contains('is-rising') ?? false,
      };
    });
    expect(termsAfterUncheck).toEqual({ checkRising: false, dashRising: false });

    // Checking sparks checkbox lazily creates .burst and triggers both .check.is-rising and .is-bursting-check.
    const sparksCb = page.getByRole('checkbox', { name: 'Celebrate' });
    await sparksCb.click();
    const sparksAfterCheck = await page.evaluate(() => {
      const root = document.getElementById('sparks-cb')?.shadowRoot;
      const burst = root?.querySelector('.burst') as HTMLElement | null;
      return {
        checkRising: root?.querySelector('.check')?.classList.contains('is-rising') ?? false,
        dashRising: root?.querySelector('.dash')?.classList.contains('is-rising') ?? false,
        hasBurst: Boolean(burst),
        burstCheck: burst?.classList.contains('is-bursting-check') ?? false,
        burstIndet: burst?.classList.contains('is-bursting-indet') ?? false,
        rot: burst?.style.getPropertyValue('--_burst-rot') ?? '',
      };
    });
    expect(sparksAfterCheck.rot).toMatch(/^-?\d+(\.\d+)?deg$/);
    const firstRot = sparksAfterCheck.rot;
    expect(sparksAfterCheck).toEqual({
      checkRising: true,
      dashRising: false,
      hasBurst: true,
      burstCheck: true,
      burstIndet: false,
      rot: firstRot,
    });

    // Unchecking sparks checkbox clears both rise and burst classes.
    await sparksCb.click();
    const sparksAfterUncheck = await page.evaluate(() => {
      const root = document.getElementById('sparks-cb')?.shadowRoot;
      const burst = root?.querySelector('.burst');
      return {
        checkRising: root?.querySelector('.check')?.classList.contains('is-rising') ?? false,
        dashRising: root?.querySelector('.dash')?.classList.contains('is-rising') ?? false,
        burstCheck: burst?.classList.contains('is-bursting-check') ?? false,
        burstIndet: burst?.classList.contains('is-bursting-indet') ?? false,
      };
    });
    expect(sparksAfterUncheck).toEqual({
      checkRising: false,
      dashRising: false,
      burstCheck: false,
      burstIndet: false,
    });

    // Re-checking advances the randomized burst angle so it never repeats identically.
    await sparksCb.click();
    const secondRot = await page.evaluate(() => {
      const burst = document.getElementById('sparks-cb')?.shadowRoot?.querySelector('.burst') as HTMLElement | null;
      return burst?.style.getPropertyValue('--_burst-rot') ?? '';
    });
    expect(secondRot).toMatch(/^-?\d+(\.\d+)?deg$/);
    expect(secondRot).not.toBe(firstRot);
    await sparksCb.click();

    // Setting indeterminate triggers .dash.is-rising and .is-bursting-indet.
    await page.evaluate(() => {
      const el = document.getElementById('sparks-cb') as unknown as { indeterminate: boolean };
      el.indeterminate = true;
    });
    const sparksAfterIndet = await page.evaluate(() => {
      const root = document.getElementById('sparks-cb')?.shadowRoot;
      const burst = root?.querySelector('.burst');
      return {
        checkRising: root?.querySelector('.check')?.classList.contains('is-rising') ?? false,
        dashRising: root?.querySelector('.dash')?.classList.contains('is-rising') ?? false,
        burstCheck: burst?.classList.contains('is-bursting-check') ?? false,
        burstIndet: burst?.classList.contains('is-bursting-indet') ?? false,
      };
    });
    expect(sparksAfterIndet).toEqual({
      checkRising: false,
      dashRising: true,
      burstCheck: false,
      burstIndet: true,
    });

    // Form reset must not trigger rise or burst on pre-checked or unchecked checkboxes.
    await page.getByRole('button', { name: 'Reset' }).click();
    const afterReset = await page.evaluate(() => {
      const read = (id: string) => {
        const root = document.getElementById(id)?.shadowRoot;
        const burst = root?.querySelector('.burst');
        return {
          checkRising: root?.querySelector('.check')?.classList.contains('is-rising') ?? false,
          dashRising: root?.querySelector('.dash')?.classList.contains('is-rising') ?? false,
          burstCheck: burst?.classList.contains('is-bursting-check') ?? false,
          burstIndet: burst?.classList.contains('is-bursting-indet') ?? false,
        };
      };
      return { prechecked: read('sparks-prechecked'), cb: read('sparks-cb') };
    });
    expect(afterReset).toEqual({
      prechecked: { checkRising: false, dashRising: false, burstCheck: false, burstIndet: false },
      cb: { checkRising: false, dashRising: false, burstCheck: false, burstIndet: false },
    });
  });

  test('renders seated 3D peg radio layers and triggers centered/directional impulse', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    // Default radio has .hit/.circle[part="circle"]/.fill/.dot layers with no idle animation.
    const defaultMeta = await page.evaluate(() => {
      const root = document.getElementById('plan-free')?.shadowRoot;
      const dot = root?.querySelector('.dot');
      return {
        hasHit: Boolean(root?.querySelector('.hit')),
        hasCircle: Boolean(root?.querySelector('.circle[part="circle"]')),
        hasFill: Boolean(root?.querySelector('.fill')),
        hasDot: Boolean(dot),
        entering: dot?.classList.contains('is-entering') ?? false,
        enteringCenter: dot?.classList.contains('is-entering-center') ?? false,
        leaving: dot?.classList.contains('is-leaving') ?? false,
      };
    });
    expect(defaultMeta).toEqual({
      hasHit: true,
      hasCircle: true,
      hasFill: true,
      hasDot: true,
      entering: false,
      enteringCenter: false,
      leaving: false,
    });

    // Checking into an empty group triggers Option C's centered seated rise.
    await page.getByRole('radio', { name: 'Free' }).click();
    const firstCheck = await page.evaluate(() => {
      const dot = document.getElementById('plan-free')?.shadowRoot?.querySelector('.dot');
      return {
        enteringCenter: dot?.classList.contains('is-entering-center') ?? false,
        entering: dot?.classList.contains('is-entering') ?? false,
      };
    });
    expect(firstCheck).toEqual({ enteringCenter: true, entering: false });

    // Switching siblings triggers directional .is-leaving + .is-entering with vector custom properties.
    await page.getByRole('radio', { name: 'Team' }).click();
    const switchState = await page.evaluate(() => {
      const freeRoot = document.getElementById('plan-free')?.shadowRoot;
      const teamRoot = document.getElementById('plan-team')?.shadowRoot;
      const freeCircle = freeRoot?.querySelector<HTMLElement>('.circle');
      const teamCircle = teamRoot?.querySelector<HTMLElement>('.circle');
      return {
        freeLeaving: freeRoot?.querySelector('.dot')?.classList.contains('is-leaving') ?? false,
        teamEntering: teamRoot?.querySelector('.dot')?.classList.contains('is-entering') ?? false,
        ox: freeCircle?.style.getPropertyValue('--_ox') ?? '',
        oy: freeCircle?.style.getPropertyValue('--_oy') ?? '',
        ix: teamCircle?.style.getPropertyValue('--_ix') ?? '',
        iy: teamCircle?.style.getPropertyValue('--_iy') ?? '',
      };
    });
    expect(switchState.freeLeaving).toBe(true);
    expect(switchState.teamEntering).toBe(true);
    expect(switchState.ox).not.toBe('');
    expect(switchState.oy).not.toBe('');
    expect(switchState.ix).not.toBe('');
    expect(switchState.iy).not.toBe('');
  });

  test('renders toggle glide/flood layers and triggers glide only on dynamic toggle', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    // Default toggle has .hit/.track[part="track"]/.fill/.thumb[part="thumb"] and no idle animation.
    const defaultMeta = await page.evaluate(() => {
      const root = document.getElementById('notify')?.shadowRoot;
      const extThumb = document.getElementById('ext-toggle')?.shadowRoot?.querySelector('.thumb');
      return {
        hasHit: Boolean(root?.querySelector('.hit')),
        hasTrack: Boolean(root?.querySelector('.track[part="track"]')),
        hasFill: Boolean(root?.querySelector('.fill')),
        hasThumb: Boolean(root?.querySelector('.thumb[part="thumb"]')),
        idleGliding: root?.querySelector('.thumb')?.classList.contains('is-gliding') ?? false,
        extIdleGliding: extThumb?.classList.contains('is-gliding') ?? false,
      };
    });
    expect(defaultMeta).toEqual({
      hasHit: true,
      hasTrack: true,
      hasFill: true,
      hasThumb: true,
      idleGliding: false,
      extIdleGliding: false,
    });

    await page.getByRole('switch', { name: 'Enable notifications' }).click();
    const glidingAfterClick = await page.evaluate(
      () => document.getElementById('notify')?.shadowRoot?.querySelector('.thumb')?.classList.contains('is-gliding') ?? false,
    );
    expect(glidingAfterClick).toBe(true);

    // Form reset restores defaults without firing glide animations.
    await page.getByRole('button', { name: 'Reset' }).click();
    const glidingAfterReset = await page.evaluate(() => ({
      notify: document.getElementById('notify')?.shadowRoot?.querySelector('.thumb')?.classList.contains('is-gliding') ?? false,
      ext: document.getElementById('ext-toggle')?.shadowRoot?.querySelector('.thumb')?.classList.contains('is-gliding') ?? false,
    }));
    expect(glidingAfterReset).toEqual({ notify: false, ext: false });
  });

  test('upgrades Declarative Shadow DOM checkbox, radio, and toggle without duplicating control', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    const meta = await page.evaluate(() => {
      const tpl = document.createElement('template');
      tpl.innerHTML =
        '<peg-checkbox id="dsd-cb"><template shadowrootmode="open"><label class="wrapper"><input part="control" class="control" type="checkbox"><span class="label" part="label"><slot></slot></span></label></template>DSD Check</peg-checkbox>' +
        '<peg-radio id="dsd-rb" name="dsd-plan" value="a"><template shadowrootmode="open"><label class="wrapper"><input part="control" class="control" type="radio"><span class="label" part="label"><slot></slot></span></label></template>DSD Radio</peg-radio>' +
        '<peg-toggle id="dsd-tg"><template shadowrootmode="open"><label class="wrapper"><input part="control" class="control" type="checkbox" role="switch"><span class="label" part="label"><slot></slot></span></label></template>DSD Toggle</peg-toggle>';
      document.getElementById('dynamic-mount')!.appendChild(tpl.content.cloneNode(true));
      const cbRoot = document.getElementById('dsd-cb')?.shadowRoot;
      const rbRoot = document.getElementById('dsd-rb')?.shadowRoot;
      const tgRoot = document.getElementById('dsd-tg')?.shadowRoot;
      return {
        cbControls: cbRoot?.querySelectorAll('[part="control"]').length ?? 0,
        cbHasHit: Boolean(cbRoot?.querySelector('.hit')),
        cbHasBox: Boolean(cbRoot?.querySelector('.box[part="box"]')),
        cbHasMark: Boolean(cbRoot?.querySelector('.mark')),
        rbControls: rbRoot?.querySelectorAll('[part="control"]').length ?? 0,
        rbHasHit: Boolean(rbRoot?.querySelector('.hit')),
        rbHasCircle: Boolean(rbRoot?.querySelector('.circle[part="circle"]')),
        rbHasFill: Boolean(rbRoot?.querySelector('.fill')),
        rbHasDot: Boolean(rbRoot?.querySelector('.dot')),
        tgControls: tgRoot?.querySelectorAll('[part="control"]').length ?? 0,
        tgHasHit: Boolean(tgRoot?.querySelector('.hit')),
        tgHasTrack: Boolean(tgRoot?.querySelector('.track[part="track"]')),
        tgHasFill: Boolean(tgRoot?.querySelector('.fill')),
        tgHasThumb: Boolean(tgRoot?.querySelector('.thumb[part="thumb"]')),
      };
    });
    expect(meta).toEqual({
      cbControls: 1,
      cbHasHit: true,
      cbHasBox: true,
      cbHasMark: true,
      rbControls: 1,
      rbHasHit: true,
      rbHasCircle: true,
      rbHasFill: true,
      rbHasDot: true,
      tgControls: 1,
      tgHasHit: true,
      tgHasTrack: true,
      tgHasFill: true,
      tgHasThumb: true,
    });
  });

  test('marks invalid required checkbox, radio group, and toggle and triggers bump animation', async ({ page }) => {
    await page.goto(FIXTURE_URL);
    await page.getByRole('button', { name: 'Submit' }).click();

    const invalidState = await page.evaluate(() => {
      const cbRoot = document.getElementById('terms')?.shadowRoot;
      const cbControl = cbRoot?.querySelector('.control');
      const cbBox = cbRoot?.querySelector('.box');
      return {
        isInvalid: cbControl?.classList.contains('is-invalid') ?? false,
        ariaInvalid: cbControl?.getAttribute('aria-invalid') ?? null,
        isBumping: cbBox?.classList.contains('is-bumping') ?? false,
      };
    });
    expect(invalidState).toEqual({ isInvalid: true, ariaInvalid: 'true', isBumping: true });

    // Check terms so submit advances to validating the required radio group.
    await page.getByRole('checkbox', { name: 'I agree to terms' }).click();
    await page.getByRole('button', { name: 'Submit' }).click();

    const radioInvalid = await page.evaluate(() => {
      const read = (id: string) => {
        const root = document.getElementById(id)?.shadowRoot;
        const control = root?.querySelector('.control');
        const circle = root?.querySelector('.circle');
        return {
          isInvalid: control?.classList.contains('is-invalid') ?? false,
          ariaInvalid: control?.getAttribute('aria-invalid') ?? null,
          isBumping: circle?.classList.contains('is-bumping') ?? false,
        };
      };
      return {
        free: read('plan-free'),
        pro: read('plan-pro'),
        team: read('plan-team'),
      };
    });
    expect(radioInvalid).toEqual({
      free: { isInvalid: true, ariaInvalid: 'true', isBumping: true },
      pro: { isInvalid: false, ariaInvalid: null, isBumping: false },
      team: { isInvalid: true, ariaInvalid: 'true', isBumping: true },
    });

    const toggleInvalid = await page.evaluate(() => {
      const mount = document.getElementById('dynamic-mount')!;
      const form = document.createElement('form');
      const toggle = document.createElement('peg-toggle');
      toggle.setAttribute('required', '');
      toggle.textContent = 'Accept alerts';
      form.appendChild(toggle);
      mount.appendChild(form);
      form.requestSubmit();
      const root = toggle.shadowRoot;
      const control = root?.querySelector('.control');
      const track = root?.querySelector('.track');
      return {
        isInvalid: control?.classList.contains('is-invalid') ?? false,
        ariaInvalid: control?.getAttribute('aria-invalid') ?? null,
        isBumping: track?.classList.contains('is-bumping') ?? false,
      };
    });
    expect(toggleInvalid).toEqual({ isInvalid: true, ariaInvalid: 'true', isBumping: true });
  });

  test('respects prefers-reduced-motion: reduce', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(FIXTURE_URL);

    const durations = await page.evaluate(() => {
      const values: Array<string | null> = [];
      for (const id of ['terms', 'notify', 'plan-free']) {
        const control = document.getElementById(id)?.shadowRoot?.querySelector('.control');
        values.push(control ? getComputedStyle(control).transitionDuration : null);
      }
      const cbRoot = document.getElementById('terms')?.shadowRoot;
      for (const selector of ['.box', '.fill', '.check', '.dash']) {
        const el = cbRoot?.querySelector(selector);
        values.push(el ? getComputedStyle(el).transitionDuration : null);
      }
      const rbRoot = document.getElementById('plan-free')?.shadowRoot;
      for (const selector of ['.circle', '.fill', '.dot']) {
        const el = rbRoot?.querySelector(selector);
        values.push(el ? getComputedStyle(el).transitionDuration : null);
      }
      const tgRoot = document.getElementById('notify')?.shadowRoot;
      for (const selector of ['.track', '.fill', '.thumb']) {
        const el = tgRoot?.querySelector(selector);
        values.push(el ? getComputedStyle(el).transitionDuration : null);
      }
      const slRoot = document.getElementById('volume')?.shadowRoot;
      for (const selector of ['.track', '.fill', '.thumb']) {
        const el = slRoot?.querySelector(selector);
        values.push(el ? getComputedStyle(el).transitionDuration : null);
      }
      return values;
    });
    expect(
      durations.every(
        (value) => value !== null && value.split(',').every((part) => part.trim() === '0s'),
      ),
    ).toBe(true);

    await page.evaluate(() => {
      (document.getElementById('volume') as HTMLElement & { value: string }).value = '50';
    });
    const reducedSlider = await page.evaluate(
      () => document.getElementById('volume')?.shadowRoot?.querySelector('.thumb')?.classList.contains('is-gliding') ?? false,
    );
    expect(reducedSlider).toBe(false);

    await page.getByRole('switch', { name: 'Enable notifications' }).click();
    const reducedToggle = await page.evaluate(
      () => document.getElementById('notify')?.shadowRoot?.querySelector('.thumb')?.classList.contains('is-gliding') ?? false,
    );
    expect(reducedToggle).toBe(false);

    await page.getByRole('checkbox', { name: 'I agree to terms' }).click();
    const reducedRise = await page.evaluate(
      () => document.getElementById('terms')?.shadowRoot?.querySelector('.check')?.classList.contains('is-rising') ?? false,
    );
    expect(reducedRise).toBe(false);

    await page.getByRole('checkbox', { name: 'Celebrate' }).click();
    const reducedBurst = await page.evaluate(() => {
      const burst = document.getElementById('sparks-cb')?.shadowRoot?.querySelector('.burst');
      return {
        exists: Boolean(burst),
        check: burst?.classList.contains('is-bursting-check') ?? false,
      };
    });
    expect(reducedBurst).toEqual({ exists: false, check: false });

    await page.getByRole('radio', { name: 'Free' }).click();
    await page.getByRole('radio', { name: 'Team' }).click();
    const reducedRadio = await page.evaluate(() => {
      const hasAny = (id: string) => {
        const dot = document.getElementById(id)?.shadowRoot?.querySelector('.dot');
        return Boolean(
          dot?.classList.contains('is-entering') ||
            dot?.classList.contains('is-entering-center') ||
            dot?.classList.contains('is-leaving'),
        );
      };
      return { free: hasAny('plan-free'), team: hasAny('plan-team') };
    });
    expect(reducedRadio).toEqual({ free: false, team: false });
  });

  test('supports RTL track fill on slider, thumb direction on toggle, and arrow keys on radio', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    const readSliderBoxes = () =>
      page.evaluate(() => {
        const root = document.getElementById('volume')!.shadowRoot!;
        const track = root.querySelector('.track')!.getBoundingClientRect();
        const fill = root.querySelector('.fill')!.getBoundingClientRect();
        const thumb = root.querySelector('.thumb')!.getBoundingClientRect();
        return {
          trackLeft: track.left,
          trackRight: track.right,
          trackWidth: track.width,
          fillLeft: fill.left,
          fillRight: fill.right,
          fillWidth: fill.width,
          thumbCenter: thumb.left + thumb.width / 2,
        };
      });

    const ltrSlider = await readSliderBoxes();
    expect(Math.abs(ltrSlider.fillLeft - ltrSlider.trackLeft)).toBeLessThanOrEqual(1);
    expect(ltrSlider.fillWidth / ltrSlider.trackWidth).toBeCloseTo(0.25, 1);
    expect((ltrSlider.thumbCenter - ltrSlider.trackLeft) / ltrSlider.trackWidth).toBeLessThan(0.4);

    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    const rtlSlider = await readSliderBoxes();
    expect(Math.abs(rtlSlider.fillRight - rtlSlider.trackRight)).toBeLessThanOrEqual(1);
    expect(rtlSlider.fillWidth / rtlSlider.trackWidth).toBeCloseTo(0.25, 1);
    expect((rtlSlider.trackRight - rtlSlider.thumbCenter) / rtlSlider.trackWidth).toBeLessThan(0.4);

    const readToggleThumb = () =>
      page.evaluate(() => {
        const thumb = document.getElementById('notify')!.shadowRoot!.querySelector('.thumb')!;
        const style = getComputedStyle(thumb);
        return {
          left: Number.parseFloat(style.left),
          right: Number.parseFloat(style.right),
        };
      });

    const rtlUnchecked = await readToggleThumb();
    expect(rtlUnchecked.right).toBeLessThan(rtlUnchecked.left);

    await page.getByRole('switch', { name: 'Enable notifications' }).click();
    await expect
      .poll(async () => {
        const thumb = await readToggleThumb();
        return thumb.left < thumb.right;
      })
      .toBe(true);

    await page.evaluate(() => document.documentElement.removeAttribute('dir'));
    await expect
      .poll(async () => {
        const thumb = await readToggleThumb();
        return thumb.left > thumb.right;
      })
      .toBe(true);

    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    const free = page.getByRole('radio', { name: 'Free' });
    const team = page.getByRole('radio', { name: 'Team' });
    await free.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(team).toBeChecked();
    await page.keyboard.press('ArrowRight');
    await expect(free).toBeChecked();
    await page.keyboard.press('ArrowDown');
    await expect(team).toBeChecked();
  });

  test('renders framed halo pill slider layers, lean glide, ticks, and upgrades DSD cleanly', async ({ page }) => {
    await page.goto(FIXTURE_URL);

    const initialMeta = await page.evaluate(() => {
      const root = document.getElementById('volume')?.shadowRoot;
      const ticks = root?.querySelector<HTMLElement>('.ticks');
      return {
        hasWrapper: Boolean(root?.querySelector('.wrapper')),
        hasTrack: Boolean(root?.querySelector('.track[part="track"]')),
        hasFill: Boolean(root?.querySelector('.fill')),
        hasThumb: Boolean(root?.querySelector('.thumb[part="thumb"]')),
        idleGliding: root?.querySelector('.thumb')?.classList.contains('is-gliding') ?? false,
        ticksHidden: ticks?.hidden ?? false,
        tickCount: ticks?.querySelectorAll('.tick').length ?? 0,
      };
    });
    expect(initialMeta).toEqual({
      hasWrapper: true,
      hasTrack: true,
      hasFill: true,
      hasThumb: true,
      idleGliding: false,
      ticksHidden: true,
      tickCount: 0,
    });

    // Programmatic value change triggers lean glide with distance-scaled --_lean.
    const glideState = await page.evaluate(() => {
      const slider = document.getElementById('volume') as HTMLElement & { value: string };
      slider.value = '75';
      const root = slider.shadowRoot!;
      const wrapper = root.querySelector<HTMLElement>('.wrapper')!;
      const thumb = root.querySelector<HTMLElement>('.thumb')!;
      return {
        gliding: thumb.classList.contains('is-gliding'),
        lean: Number.parseFloat(wrapper.style.getPropertyValue('--_lean')),
      };
    });
    expect(glideState.gliding).toBe(true);
    expect(glideState.lean).toBeGreaterThan(5);

    // Form reset restores default without triggering glide.
    await page.getByRole('button', { name: 'Reset' }).click();
    const afterReset = await page.evaluate(() => {
      const slider = document.getElementById('volume') as HTMLElement & { value: string };
      return {
        value: slider.value,
        gliding: slider.shadowRoot?.querySelector('.thumb')?.classList.contains('is-gliding') ?? false,
      };
    });
    expect(afterReset).toEqual({ value: '25', gliding: false });

    // Ticks attribute renders discrete dots and auto-hides above 20 intervals or step="any".
    const tickStates = await page.evaluate(() => {
      const mount = document.getElementById('dynamic-mount')!;
      const slider = document.createElement('peg-slider');
      slider.setAttribute('min', '0');
      slider.setAttribute('max', '100');
      slider.setAttribute('step', '25');
      slider.setAttribute('value', '50');
      slider.setAttribute('ticks', '');
      mount.appendChild(slider);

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

    // Bare and legacy Declarative Shadow DOM sliders upgrade without duplicating [part="control"].
    const dsdMeta = await page.evaluate(() => {
      const tpl = document.createElement('template');
      tpl.innerHTML =
        '<peg-slider id="dsd-sl-bare"><template shadowrootmode="open"><input part="control" class="control" type="range"></template></peg-slider>' +
        '<peg-slider id="dsd-sl-legacy"><template shadowrootmode="open"><div class="wrapper"><input part="control" class="control" type="range"><span class="track" aria-hidden="true"><span class="fill"></span></span></div></template></peg-slider>';
      document.getElementById('dynamic-mount')!.appendChild(tpl.content.cloneNode(true));
      const read = (id: string) => {
        const root = document.getElementById(id)?.shadowRoot;
        return {
          controls: root?.querySelectorAll('[part="control"]').length ?? 0,
          hasTrack: Boolean(root?.querySelector('.track[part="track"]')),
          hasFill: Boolean(root?.querySelector('.fill')),
          hasThumb: Boolean(root?.querySelector('.thumb[part="thumb"]')),
        };
      };
      return { bare: read('dsd-sl-bare'), legacy: read('dsd-sl-legacy') };
    });
    expect(dsdMeta).toEqual({
      bare: { controls: 1, hasTrack: true, hasFill: true, hasThumb: true },
      legacy: { controls: 1, hasTrack: true, hasFill: true, hasThumb: true },
    });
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
