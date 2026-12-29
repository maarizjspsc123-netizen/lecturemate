// Run with:  node tests/test-core.js
// Tests the "Note it" command detection and text handling (no browser needed).
'use strict';
const assert = require('assert');
const core = require('../js/core.js');

let passed = 0;
function t(name, fn) { fn(); passed++; console.log('  ok  -', name); }

const cmds = (s) => core.splitAtCommands(s).filter(p => p.type === 'command').map(p => p.text);
const texts = (s) => core.splitAtCommands(s).filter(p => p.type === 'text').map(p => p.text);

t('English "note it" is detected and split', () => {
  const parts = core.splitAtCommands('Photosynthesis happens in chloroplasts note it');
  assert.deepStrictEqual(parts.map(p => p.type), ['text', 'command']);
  assert.strictEqual(core.clean(parts[0].text), 'Photosynthesis happens in chloroplasts');
});

t('"Note it" in the middle keeps text on both sides', () => {
  const parts = core.splitAtCommands('Ye pehla point hai note it aur ye doosra point');
  assert.deepStrictEqual(parts.map(p => p.type), ['text', 'command', 'text']);
  assert.strictEqual(core.clean(parts[2].text), 'aur ye doosra point');
});

t('Roman Urdu variants: note kro / note karo / note kar do', () => {
  assert.deepStrictEqual(cmds('abc note kro'), ['note kro']);
  assert.deepStrictEqual(cmds('abc note karo'), ['note karo']);
  assert.deepStrictEqual(cmds('abc note kar do'), ['note kar do']);
});

t('Urdu script commands are detected', () => {
  assert.strictEqual(cmds('yeh important hai نوٹ کرو').length, 1);
  assert.strictEqual(cmds('yeh important hai نوٹ کر دو').length, 1);
  assert.strictEqual(cmds('yeh important hai نوٹ کریں').length, 1);
  assert.strictEqual(cmds('yeh important hai نوٹ اِٹ').length, 1);
  assert.strictEqual(cmds('yeh important hai نوٹ it').length, 1);
});

t('Words that merely contain the phrase are NOT commands', () => {
  assert.deepStrictEqual(cmds('we will denote it later'), []);
  assert.deepStrictEqual(cmds('note items on the board'), []);
  assert.deepStrictEqual(cmds('notice it carefully'), []);
});

t('Text is never altered (only whitespace collapsed)', () => {
  const src = 'Ohm\'s law: V = IR, English technical terms stay.';
  assert.strictEqual(core.clean('  ' + src + '   \n'), src);
  assert.strictEqual(texts(src + ' note it')[0], src + ' ');
});

t('Multiple commands in one utterance', () => {
  const parts = core.splitAtCommands('first note it second note it');
  assert.deepStrictEqual(parts.map(p => p.type), ['text', 'command', 'text', 'command']);
});

t('join() and clean() behave', () => {
  assert.strictEqual(core.join('', ' hello '), 'hello');
  assert.strictEqual(core.join('a', 'b'), 'a b');
  assert.strictEqual(core.clean(null), '');
});

t('buildTxt contains notes grouped by section and the transcript', () => {
  const lec = {
    title: 'Physics L1', createdAt: 0, transcript: 'full verbatim text',
    sections: [{ id: 's1', title: 'Intro' }, { id: 's2', title: 'Laws' }],
    notes: [
      { id: 'n1', sectionId: 's1', text: 'note one' },
      { id: 'n2', sectionId: 's2', text: 'note two' },
      { id: 'n3', sectionId: 'gone', text: 'orphan' }
    ]
  };
  const out = core.buildTxt(lec);
  assert.ok(out.includes('## Intro\n1. note one\n2. orphan'));   // orphan falls back to first section
  assert.ok(out.includes('## Laws\n1. note two'));
  assert.ok(out.includes('--- Full verbatim transcript ---\nfull verbatim text'));
});

t('buildPrintHtml escapes HTML in user text', () => {
  const lec = { title: '<b>x</b>', createdAt: 0, transcript: '<script>', sections: [{ id: 's', title: 'S' }],
                notes: [{ id: 'n', sectionId: 's', text: 'a & b <i>' }] };
  const html = core.buildPrintHtml(lec);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('a &amp; b &lt;i&gt;'));
});

console.log('\n' + passed + ' tests passed.');
