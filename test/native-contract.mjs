import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readOfficialFile, readOfficialCss, readOfficialModelClasses } from './browser-fixture.mjs';

const client = () => readOfficialFile('client-ui-model-selection');

test('installed official model selector package and menu accessibility contract are pinned', () => {
  const packageInfo = JSON.parse(readOfficialFile('client-ui-model-selection', 'package.json'));
  assert.ok(['0.2.1-rc.2', '0.2.1-rc.3', '0.2.2-rc.1', '0.3.0-rc.5', '0.4.0-rc.1'].includes(packageInfo.version), `Untested DSH menu package: ${packageInfo.version}`);
  console.log(`Native ModelSelect contract: DSH ${packageInfo.version}`);

  const source = client();
  assert.match(source, /"aria-haspopup":\s*[`"]menu[`"]/);
  assert.match(source, /"aria-expanded":\s*open/);
  assert.match(source, /"aria-controls":\s*open\s*\?\s*`\$\{id\}-menu`/);
  assert.match(source, /role:\s*pane(?:\.kind)?\s*===\s*[`"]model[`"](?:\s*\|\|\s*pane\.kind\s*===\s*[`"]detail[`"])?\s*\?\s*[`"]group[`"]\s*:\s*[`"]menu[`"]/);
  assert.equal((source.match(/role:\s*[`"]menuitem[`"]/g) ?? []).length, 2, 'root pane has model and effort menu items');
  assert.match(source, /role:\s*[`"]menuitemradio[`"]/);
  assert.match(source, /"data-provider-id":\s*provider\.id/);
  assert.match(source, /"data-model-id":\s*model\.id/);
  assert.match(source, /id:\s*`\$\{id\}-models`/);
  assert.match(source, /className:\s*clsx\(ModelSelect_module_css_default\.groups,\s*[`"]scrollable[`"]\)/);
  assert.match(source, /className:\s*clsx\(ModelSelect_module_css_default\.option,\s*ModelSelect_module_css_default\.modelOption/);
  assert.match(source, /choose\(\{\s*provider:\s*group\.id,\s*model:\s*model\.id/);
  assert.match(source, /"aria-label":\s*(?:pane\.kind===`detail`\?pane\.pane\.title:)?t\([`"]menu\.aria[`"]\)/);
  assert.ok(source.includes('session.selectModel') && source.includes('reasoningEffort'), 'selection delegates to the session and carries effort state');

  const css = readOfficialCss(source);
  const classes = readOfficialModelClasses(source);
  for (const key of ['menu', 'optionCopy', 'check']) assert.ok(css.includes(`.${classes[key]}{`), `Official CSS contains ${key}`);
  assert.ok(css.includes(`.${classes.groups}{`) || css.includes(`.${classes.groups}:not([hidden]){`), 'Native scroll group CSS is present');
  if (packageInfo.version !== '0.2.1-rc.2') {
    assert.match(source, /role:\s*[`"]searchbox[`"]/);
    assert.match(source, /"aria-controls":\s*`\$\{id\}-models`/);
  }
  if (packageInfo.version === '0.2.2-rc.1') {
    assert.match(source, /useAnchoredPosition/);
    assert.ok(css.includes('--dsh-anchored-max-width') && css.includes('--dsh-anchored-max-height'));
  }
  if (!packageInfo.version.startsWith('0.2.1-')) {
    const conversation = readOfficialFile('client-ui-conversation');
    assert.ok(conversation.includes('data-composer-card') && conversation.includes('conversation.input.right'), 'Composer retains the session-scoped mounting points');
    if (!packageInfo.version.startsWith('0.2.')) {
      for (const api of ['beginCommand', 'resolveClaim', 'slash/input-consume-token']) assert.ok(conversation.includes(api), `Missing editor command API: ${api}`);
    }
  }
});

test('native selection serializes UI availability and rejects stale directory responses', () => {
  const source = client();
  assert.match(source, /s\.status\s*=\s*[`"]selecting[`"];\s*s\.pending\s*=\s*selection/);
  assert.match(source, /this\.disposed\s*\|\|\s*generation\s*!==\s*this\.generation/);
  assert.match(source, /const busy\s*=\s*pending\s*!==\s*null/);
  assert.match(source, /disabled:\s*busy/);
});

test('DeepSeek advertises the four real effort IDs and delegates model defaults', () => {
  const source = readOfficialFile('llm-deepseek', 'lib/index.js');
  for (const [name, value] of [['OFF','off'],['LOW','low'],['HIGH','high'],['MAX','max']]) {
    assert.match(source, new RegExp(`const ${name}_REASONING_EFFORT\\s*=\\s*(?:ReasoningEffortId|brandString)\\(\\s*"${value}"\\s*\\)`));
  }
  assert.match(source, /const REASONING_EFFORTS\s*=\s*\[\s*\{\s*id:\s*OFF_REASONING_EFFORT[\s\S]*?id:\s*LOW_REASONING_EFFORT[\s\S]*?id:\s*HIGH_REASONING_EFFORT[\s\S]*?id:\s*MAX_REASONING_EFFORT/);
  assert.match(source, /defaultEffort:\s*connection\.defaults\.reasoningEffort/);
});
