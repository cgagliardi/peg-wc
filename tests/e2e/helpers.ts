import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

/** Opens a `<peg-select>` host and picks an option by exact label. */
export async function chooseSelectOption(host: Locator, optionName: string): Promise<void> {
  await host.getByRole('combobox').click();
  await host.getByRole('option', { name: optionName, exact: true }).click();
}

/** Reads the JS `value` property from a host element by ID. */
export async function readHostValue(page: Page, id: string): Promise<string> {
  return page.evaluate(
    (elId) => (document.getElementById(elId) as (HTMLElement & { value: string }) | null)?.value ?? '',
    id,
  );
}

/** Records `FormData` snapshots from submit events on `#<formId>` (preventing navigation). */
export async function captureFormSubmissions(page: Page, formId: string): Promise<void> {
  await page.evaluate((id) => {
    const form = document.getElementById(id) as HTMLFormElement;
    const win = window as unknown as { __submissions: Array<Record<string, string>> };
    win.__submissions = [];
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      win.__submissions.push(Object.fromEntries(new FormData(form).entries()) as Record<string, string>);
    });
  }, formId);
}

/** Reads recorded form submissions from `captureFormSubmissions()`. */
export async function readFormSubmissions(page: Page): Promise<Array<Record<string, string>>> {
  return page.evaluate(
    () => (window as unknown as { __submissions: Array<Record<string, string>> }).__submissions,
  );
}

/** Collects uncaught `pageerror` messages emitted during a test. */
export function capturePageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

/**
 * Runs an `axe-core` accessibility audit on Chromium only.
 * Contrast is mathematically verified for all 31 themes × light/dark in unit tests,
 * and cross-browser roles/names are asserted via Playwright's `getByRole()` across all engines.
 */
export async function expectNoAxeViolations(
  page: Page,
  browserName: string,
  label: string,
): Promise<void> {
  if (browserName !== 'chromium') {
    return;
  }
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, label).toEqual([]);
}
