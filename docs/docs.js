const navDemo = document.getElementById('nav-demo');
const navApi = document.getElementById('nav-api');
const viewDemo = document.getElementById('view-demo');
const viewApi = document.getElementById('view-api');

function routeFromHash() {
  const hash = window.location.hash.replace(/^#/, '');
  const isApi = hash === 'api' || hash.startsWith('api-');

  viewDemo.hidden = isApi;
  viewApi.hidden = !isApi;

  if (isApi) {
    navApi.setAttribute('aria-current', 'page');
    navDemo.removeAttribute('aria-current');
  } else {
    navDemo.setAttribute('aria-current', 'page');
    navApi.removeAttribute('aria-current');
  }

  if (hash && hash !== 'demo' && hash !== 'api') {
    const target = document.getElementById(hash);
    if (target) {
      target.scrollIntoView({ behavior: 'auto' });
    }
  } else {
    window.scrollTo(0, 0);
  }
}

window.addEventListener('hashchange', routeFromHash);
routeFromHash();

// Global theme, color preset, and reduced-motion controls.
const globalTheme = document.getElementById('global-theme');
const globalPreset = document.getElementById('global-preset');
const globalReducedMotion = document.getElementById('global-reduced-motion');
const presetLink = document.getElementById('peg-preset-link');

globalTheme.addEventListener('change', () => {
  const mode = globalTheme.value;
  if (mode === 'light' || mode === 'dark') {
    document.documentElement.setAttribute('data-peg-theme', mode);
    document.documentElement.style.colorScheme = mode;
  } else {
    document.documentElement.removeAttribute('data-peg-theme');
    document.documentElement.style.colorScheme = '';
  }
});

globalPreset.addEventListener('change', () => {
  const preset = globalPreset.value;
  if (preset === 'default') {
    presetLink.removeAttribute('href');
  } else {
    presetLink.href = `/dist/themes/${preset}.css`;
  }
});

globalReducedMotion.addEventListener('change', () => {
  document.documentElement.toggleAttribute('data-peg-reduced-motion', globalReducedMotion.checked);
});

// Copy buttons.
for (const btn of document.querySelectorAll('.copy-btn')) {
  btn.addEventListener('click', async () => {
    const targetId = btn.getAttribute('data-copy-target');
    const code = targetId ? document.getElementById(targetId) : null;
    if (!code) {
      return;
    }
    try {
      await navigator.clipboard.writeText(code.textContent ?? '');
      const original = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(() => {
        btn.textContent = original;
      }, 1200);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  });
}

function setCode(id, snippet) {
  document.getElementById(id).textContent = snippet;
}

function formatAttrs(pairs) {
  const parts = [];
  for (const [key, value] of pairs) {
    if (value === true) {
      parts.push(key);
    } else if (typeof value === 'string' && value.length > 0) {
      parts.push(`${key}="${value}"`);
    }
  }
  return parts.length > 0 ? ` ${parts.join(' ')}` : '';
}

// <peg-button> demo.
const previewBtn = document.getElementById('preview-button');
const btnVariant = document.getElementById('btn-opt-variant');
const btnIcon = document.getElementById('btn-opt-icon');
const btnDisabled = document.getElementById('btn-opt-disabled');
const btnHref = document.getElementById('btn-opt-href');
const btnBlank = document.getElementById('btn-opt-blank');

const MOON_ICON_MARKUP =
  '<svg slot="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><use href="/docs/moon.svg#moon"></use></svg>';

function syncButtonDemo() {
  const variant = btnVariant.value;
  const iconMode = btnIcon.value;
  const asLink = btnHref.checked;
  btnDisabled.disabled = asLink;
  if (asLink && btnDisabled.checked) {
    btnDisabled.checked = false;
  }
  btnBlank.disabled = !asLink;
  if (!asLink && btnBlank.checked) {
    btnBlank.checked = false;
  }

  const disabled = !asLink && btnDisabled.checked;
  const blank = asLink && btnBlank.checked;

  if (variant === 'primary') {
    previewBtn.removeAttribute('variant');
  } else {
    previewBtn.setAttribute('variant', variant);
  }
  previewBtn.toggleAttribute('disabled', disabled);
  if (asLink) {
    previewBtn.setAttribute('href', 'https://example.com');
  } else {
    previewBtn.removeAttribute('href');
  }
  if (blank) {
    previewBtn.setAttribute('target', '_blank');
  } else {
    previewBtn.removeAttribute('target');
  }

  if (iconMode === 'only') {
    previewBtn.setAttribute('aria-label', 'Dark mode');
    previewBtn.innerHTML = MOON_ICON_MARKUP;
  } else if (iconMode === 'leading') {
    previewBtn.removeAttribute('aria-label');
    previewBtn.innerHTML = `${MOON_ICON_MARKUP}Dark mode`;
  } else {
    previewBtn.removeAttribute('aria-label');
    previewBtn.textContent = 'Save changes';
  }

  const attrs = formatAttrs([
    ['variant', variant === 'primary' ? '' : variant],
    ['href', asLink ? 'https://example.com' : ''],
    ['target', blank ? '_blank' : ''],
    ['disabled', disabled],
    ['aria-label', iconMode === 'only' ? 'Dark mode' : ''],
  ]);

  if (iconMode === 'only') {
    setCode('code-button', `<peg-button${attrs}>\n  ${MOON_ICON_MARKUP}\n</peg-button>`);
  } else if (iconMode === 'leading') {
    setCode('code-button', `<peg-button${attrs}>\n  ${MOON_ICON_MARKUP}\n  Dark mode\n</peg-button>`);
  } else {
    setCode('code-button', `<peg-button${attrs}>Save changes</peg-button>`);
  }
}

for (const el of [btnVariant, btnIcon, btnDisabled, btnHref, btnBlank]) {
  el.addEventListener('change', syncButtonDemo);
}
syncButtonDemo();

// <peg-input> demo.
const previewInput = document.getElementById('preview-input');
const inputType = document.getElementById('input-opt-type');
const inputDisabled = document.getElementById('input-opt-disabled');
const inputReadonly = document.getElementById('input-opt-readonly');
const inputRequired = document.getElementById('input-opt-required');

function syncInputDemo() {
  const type = inputType.value;
  previewInput.setAttribute('type', type);
  previewInput.toggleAttribute('disabled', inputDisabled.checked);
  previewInput.toggleAttribute('readonly', inputReadonly.checked);
  previewInput.toggleAttribute('required', inputRequired.checked);

  const attrs = formatAttrs([
    ['id', 'field'],
    ['type', type === 'text' ? '' : type],
    ['placeholder', 'Enter value...'],
    ['disabled', inputDisabled.checked],
    ['readonly', inputReadonly.checked],
    ['required', inputRequired.checked],
  ]);
  setCode('code-input', `<label for="field">Field label</label>\n<peg-input${attrs}></peg-input>`);
}

for (const el of [inputType, inputDisabled, inputReadonly, inputRequired]) {
  el.addEventListener('change', syncInputDemo);
}
syncInputDemo();

// <peg-textarea> demo.
const previewTextarea = document.getElementById('preview-textarea');
const textareaRows = document.getElementById('textarea-opt-rows');
const textareaDisabled = document.getElementById('textarea-opt-disabled');
const textareaReadonly = document.getElementById('textarea-opt-readonly');
const textareaRequired = document.getElementById('textarea-opt-required');

function syncTextareaDemo() {
  const rows = Number(textareaRows.value) || 3;
  const clampedRows = Math.min(12, Math.max(1, Math.round(rows)));
  previewTextarea.setAttribute('rows', String(clampedRows));
  previewTextarea.toggleAttribute('disabled', textareaDisabled.checked);
  previewTextarea.toggleAttribute('readonly', textareaReadonly.checked);
  previewTextarea.toggleAttribute('required', textareaRequired.checked);

  const attrs = formatAttrs([
    ['id', 'notes'],
    ['rows', String(clampedRows)],
    ['placeholder', 'Write something...'],
    ['disabled', textareaDisabled.checked],
    ['readonly', textareaReadonly.checked],
    ['required', textareaRequired.checked],
  ]);
  setCode('code-textarea', `<label for="notes">Notes</label>\n<peg-textarea${attrs}></peg-textarea>`);
}

for (const el of [textareaRows, textareaDisabled, textareaReadonly, textareaRequired]) {
  el.addEventListener('input', syncTextareaDemo);
  el.addEventListener('change', syncTextareaDemo);
}
syncTextareaDemo();

// <peg-select> demo.
const previewSelect = document.getElementById('preview-select');
const selectDisabled = document.getElementById('select-opt-disabled');
const selectRequired = document.getElementById('select-opt-required');

function syncSelectDemo() {
  previewSelect.toggleAttribute('disabled', selectDisabled.checked);
  previewSelect.toggleAttribute('required', selectRequired.checked);

  const attrs = formatAttrs([
    ['id', 'framework'],
    ['disabled', selectDisabled.checked],
    ['required', selectRequired.checked],
  ]);
  setCode(
    'code-select',
    `<label for="framework">Framework</label>\n<peg-select${attrs}>\n  <option value="">Choose one</option>\n  <optgroup label="Standard">\n    <option value="html">Vanilla HTML</option>\n    <option value="wc">Web Components</option>\n  </optgroup>\n  <option value="other">Other</option>\n</peg-select>`,
  );
}

for (const el of [selectDisabled, selectRequired]) {
  el.addEventListener('change', syncSelectDemo);
}
syncSelectDemo();

// <peg-checkbox> demo.
const previewCb = document.getElementById('preview-checkbox');
const cbChecked = document.getElementById('cb-opt-checked');
const cbIndet = document.getElementById('cb-opt-indeterminate');
const cbDisabled = document.getElementById('cb-opt-disabled');
const cbRequired = document.getElementById('cb-opt-required');

function syncCheckboxDemo() {
  previewCb.checked = cbChecked.checked;
  previewCb.indeterminate = cbIndet.checked;
  previewCb.toggleAttribute('disabled', cbDisabled.checked);
  previewCb.toggleAttribute('required', cbRequired.checked);

  const attrs = formatAttrs([
    ['checked', cbChecked.checked],
    ['disabled', cbDisabled.checked],
    ['required', cbRequired.checked],
  ]);
  const note = cbIndet.checked ? '\n// JS: el.indeterminate = true;' : '';
  setCode('code-checkbox', `<peg-checkbox${attrs}>Accept terms</peg-checkbox>${note}`);
}

for (const el of [cbChecked, cbIndet, cbDisabled, cbRequired]) {
  el.addEventListener('change', syncCheckboxDemo);
}
previewCb.addEventListener('change', () => {
  cbChecked.checked = previewCb.checked;
  cbIndet.checked = previewCb.indeterminate;
  syncCheckboxDemo();
});
syncCheckboxDemo();

// <peg-radio> demo.
const radioMid = document.getElementById('preview-radio-2');
const radioReq = document.getElementById('radio-opt-required');
const radioDisableMid = document.getElementById('radio-opt-disable-mid');
const radio1 = document.getElementById('preview-radio-1');

function syncRadioDemo() {
  radioMid.toggleAttribute('disabled', radioDisableMid.checked);
  radio1.toggleAttribute('required', radioReq.checked);

  const r1Attrs = formatAttrs([
    ['name', 'plan'],
    ['value', 'monthly'],
    ['checked', true],
    ['required', radioReq.checked],
  ]);
  const r2Attrs = formatAttrs([
    ['name', 'plan'],
    ['value', 'annual'],
    ['disabled', radioDisableMid.checked],
  ]);
  setCode(
    'code-radio',
    `<fieldset>\n  <legend>Billing cycle</legend>\n  <peg-radio${r1Attrs}>Monthly</peg-radio>\n  <peg-radio${r2Attrs}>Annual</peg-radio>\n  <peg-radio name="plan" value="team">Team</peg-radio>\n</fieldset>`,
  );
}

for (const el of [radioReq, radioDisableMid]) {
  el.addEventListener('change', syncRadioDemo);
}
syncRadioDemo();

// <peg-toggle> demo.
const previewToggle = document.getElementById('preview-toggle');
const toggleChecked = document.getElementById('toggle-opt-checked');
const toggleDisabled = document.getElementById('toggle-opt-disabled');

function syncToggleDemo() {
  previewToggle.checked = toggleChecked.checked;
  previewToggle.toggleAttribute('disabled', toggleDisabled.checked);

  const attrs = formatAttrs([
    ['checked', toggleChecked.checked],
    ['disabled', toggleDisabled.checked],
  ]);
  setCode('code-toggle', `<peg-toggle${attrs}>Email notifications</peg-toggle>`);
}

for (const el of [toggleChecked, toggleDisabled]) {
  el.addEventListener('change', syncToggleDemo);
}
previewToggle.addEventListener('change', () => {
  toggleChecked.checked = previewToggle.checked;
  syncToggleDemo();
});
syncToggleDemo();

// <peg-slider> demo.
const previewSlider = document.getElementById('preview-slider');
const sliderReadout = document.getElementById('slider-readout');
const sliderStep = document.getElementById('slider-opt-step');
const sliderDisabled = document.getElementById('slider-opt-disabled');

function syncSliderDemo() {
  const step = sliderStep.value;
  previewSlider.setAttribute('step', step);
  previewSlider.toggleAttribute('disabled', sliderDisabled.checked);
  sliderReadout.textContent = previewSlider.value;

  const attrs = formatAttrs([
    ['id', 'volume'],
    ['min', '0'],
    ['max', '100'],
    ['step', step],
    ['value', previewSlider.value],
    ['disabled', sliderDisabled.checked],
  ]);
  setCode('code-slider', `<label for="volume">Volume</label>\n<peg-slider${attrs}></peg-slider>`);
}

for (const el of [sliderStep, sliderDisabled]) {
  el.addEventListener('change', syncSliderDemo);
}
previewSlider.addEventListener('input', syncSliderDemo);
syncSliderDemo();

// Combined form demo.
const combinedForm = document.getElementById('combined-form');
const formOutput = document.getElementById('form-output');

combinedForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(combinedForm).entries());
  formOutput.textContent = JSON.stringify(data, null, 2);
});

combinedForm.addEventListener('reset', () => {
  formOutput.textContent = 'Form reset.';
});
