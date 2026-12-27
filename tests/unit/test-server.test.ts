import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parsePort, resolveCliPort } from '../../scripts/test-server.ts';

describe('parsePort', () => {
  it('returns undefined when absent or whitespace-only', () => {
    assert.equal(parsePort(undefined, 'PORT'), undefined);
    assert.equal(parsePort('', 'PORT'), undefined);
    assert.equal(parsePort('   ', 'PORT'), undefined);
  });

  it('accepts valid integer ports in 0-65535', () => {
    assert.equal(parsePort('0', 'PORT'), 0);
    assert.equal(parsePort('4173', 'PORT'), 4173);
    assert.equal(parsePort('65535', 'PORT'), 65535);
    assert.equal(parsePort(' 4300 ', '--port'), 4300);
  });

  it('throws on invalid port values', () => {
    for (const bad of ['-1', 'abc', '4173.5', '4173abc', '65536', '99999']) {
      assert.throws(() => parsePort(bad, 'PORT'), /Invalid port from PORT/);
    }
  });
});

describe('resolveCliPort', () => {
  it('returns undefined when neither argv nor env is set', () => {
    assert.equal(resolveCliPort([]), undefined);
    assert.equal(resolveCliPort(['--other'], undefined), undefined);
    assert.equal(resolveCliPort([], ''), undefined);
  });

  it('parses --port <value> and --port=<value>', () => {
    assert.equal(resolveCliPort(['--port', '4300']), 4300);
    assert.equal(resolveCliPort(['--port=4301']), 4301);
  });

  it('falls back to envPort when --port is omitted', () => {
    assert.equal(resolveCliPort([], '4400'), 4400);
  });

  it('prefers --port over envPort', () => {
    assert.equal(resolveCliPort(['--port', '4302'], '4400'), 4302);
    assert.equal(resolveCliPort(['--port=4303'], '4400'), 4303);
  });

  it('throws when --port is missing its value or followed by another flag', () => {
    assert.throws(() => resolveCliPort(['--port']), /Missing value for --port/);
    assert.throws(() => resolveCliPort(['--port', '--help']), /Missing value for --port/);
    assert.throws(() => resolveCliPort(['--port=']), /Missing value for --port/);
  });
});
