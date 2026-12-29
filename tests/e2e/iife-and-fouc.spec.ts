import { expect, test } from '@playwright/test';

const ALL_TAGS = [
  'peg-button',
  'peg-toggle-button',
  'peg-input',
  'peg-textarea',
  'peg-select',
  'peg-date-picker',
  'peg-checkbox',
  'peg-radio',
  'peg-toggle',
  'peg-slider',
] as const;

test.describe('Classic blocking scripts and pre-JS :not(:defined) styles', () => {
  test('renders styled pre-JS shells with theme.css alone and preserves [hidden]', async ({
    page,
    baseURL,
  }) => {
    await page.setContent(`<!doctype html>
<html lang="en" data-peg-theme="light">
  <head>
    <meta charset="utf-8" />
    <link rel="stylesheet" href="${baseURL}/dist/theme.css" />
  </head>
  <body>
    <peg-button id="btn">Save</peg-button>
    <peg-button id="btn-outline" variant="outline">Cancel</peg-button>
    <peg-toggle-button id="tb-hidden" hidden>Hidden toggle</peg-toggle-button>
    <peg-toggle-button id="tb-disabled" disabled>Disabled toggle</peg-toggle-button>
    <peg-input id="inp" placeholder="Email"></peg-input>
    <peg-textarea id="ta">Notes</peg-textarea>
    <peg-select id="sel"><option value="a">Hidden option</option></peg-select>
    <peg-date-picker id="dp"></peg-date-picker>
    <peg-checkbox id="cb" checked>Accept</peg-checkbox>
    <peg-radio id="rad" name="g">Option</peg-radio>
    <peg-toggle id="tog">Notify</peg-toggle>
    <peg-toggle id="tog-hidden" hidden>Hidden</peg-toggle>
    <peg-slider id="sld"></peg-slider>
  </body>
</html>`);

    for (const id of ['btn', 'btn-outline', 'inp', 'ta', 'sel', 'dp', 'cb', 'rad', 'tog', 'sld']) {
      const box = await page.locator(`#${id}`).boundingBox();
      expect(box, `pre-JS bounding box for #${id}`).not.toBeNull();
      expect(box!.width, `pre-JS width for #${id}`).toBeGreaterThan(0);
      expect(box!.height, `pre-JS height for #${id}`).toBeGreaterThanOrEqual(16);
    }

    const btnStyle = await page.locator('#btn').evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        borderRadius: style.borderRadius,
        backgroundColor: style.backgroundColor,
      };
    });
    expect(parseFloat(btnStyle.borderRadius)).toBeGreaterThanOrEqual(16);
    expect(btnStyle.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');

    const optionDisplay = await page
      .locator('#sel option')
      .evaluate((el) => getComputedStyle(el).display);
    expect(optionDisplay).toBe('none');

    const hiddenDisplay = await page
      .locator('#tog-hidden')
      .evaluate((el) => getComputedStyle(el).display);
    expect(hiddenDisplay).toBe('none');

    const tbHiddenDisplay = await page
      .locator('#tb-hidden')
      .evaluate((el) => getComputedStyle(el).display);
    expect(tbHiddenDisplay).toBe('none');

    const tbDisabledOpacity = await page
      .locator('#tb-disabled')
      .evaluate((el) => getComputedStyle(el).opacity);
    expect(tbDisabledOpacity).toBe('0.55');

    const cbBeforeBg = await page.locator('#cb').evaluate((el) =>
      getComputedStyle(el, '::before').backgroundColor,
    );
    expect(cbBeforeBg).toBe(btnStyle.backgroundColor);
  });

  test('upgrades all 8 primitives synchronously via classic peg-wc.js in <head>', async ({
    page,
    baseURL,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setContent(`<!doctype html>
<html lang="en" data-peg-theme="light">
  <head>
    <meta charset="utf-8" />
    <link rel="stylesheet" href="${baseURL}/dist/theme.css" />
    <script src="${baseURL}/dist/peg-wc.js"></script>
  </head>
  <body>
    <peg-button>Save</peg-button>
    <peg-toggle-button>Pin</peg-toggle-button>
    <peg-input aria-label="Email"></peg-input>
    <peg-textarea aria-label="Notes"></peg-textarea>
    <peg-select aria-label="Pick"><option value="a">A</option></peg-select>
    <peg-date-picker aria-label="Date"></peg-date-picker>
    <peg-checkbox>Accept</peg-checkbox>
    <peg-radio name="g" value="1">One</peg-radio>
    <peg-toggle>Notify</peg-toggle>
    <peg-slider aria-label="Level"></peg-slider>
  </body>
</html>`);

    expect(errors).toEqual([]);
    const state = await page.evaluate((tags) => {
      return tags.map((tag) => ({
        tag,
        defined: customElements.get(tag) !== undefined,
        hasShadow: document.querySelector(tag)?.shadowRoot !== null,
      }));
    }, ALL_TAGS);
    for (const item of state) {
      expect(item.defined, `${item.tag} should be defined`).toBe(true);
      expect(item.hasShadow, `${item.tag} should have shadowRoot`).toBe(true);
    }
  });

  test('loads multiple à la carte classic script bundles without duplicate-definition errors', async ({
    page,
    baseURL,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setContent(`<!doctype html>
<html lang="en" data-peg-theme="light">
  <head>
    <meta charset="utf-8" />
    <link rel="stylesheet" href="${baseURL}/dist/theme.css" />
    <script src="${baseURL}/dist/button.js"></script>
    <script src="${baseURL}/dist/input.js"></script>
  </head>
  <body>
    <peg-button>Save</peg-button>
    <peg-toggle-button>Pin</peg-toggle-button>
    <peg-input aria-label="Name"></peg-input>
    <peg-textarea aria-label="Bio"></peg-textarea>
  </body>
</html>`);

    expect(errors).toEqual([]);
    const state = await page.evaluate(() => ({
      button: customElements.get('peg-button') !== undefined,
      input: customElements.get('peg-input') !== undefined,
      textarea: customElements.get('peg-textarea') !== undefined,
      select: customElements.get('peg-select') !== undefined,
    }));
    expect(state).toEqual({
      button: true,
      input: true,
      textarea: true,
      select: false,
    });
  });
});
