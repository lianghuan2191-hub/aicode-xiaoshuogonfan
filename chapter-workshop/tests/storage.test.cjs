'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const {mergeProjectPatch,utf8ByteLength} = require('../src/core.cjs');
const MAX_TEXT_BYTES = 500 * 1024;

function validateReadableText(value) {
  if (utf8ByteLength(value) > MAX_TEXT_BYTES) throw new Error('超过读取上限');
  return value;
}

test('project patch merging preserves ledgers omitted by a concurrent save', () => {
  const base={title:'A',chapterLedger:[{chapter:'第 1 章'}],reviewLedger:[{chapter:'第 1 章'}],sealLedger:[],batchReviewLedger:[]};
  const result=mergeProjectPatch(base,{title:'B'});
  assert.equal(result.title,'B');
  assert.deepEqual(result.chapterLedger,base.chapterLedger);
  assert.deepEqual(result.reviewLedger,base.reviewLedger);
  assert.deepEqual(result.sealLedger,[]);
  assert.throws(()=>mergeProjectPatch(base,{reviewLedger:{}}),/必须是数组/);
});

test('text storage limit is measured in UTF-8 bytes, not JavaScript characters', () => {
  assert.equal(utf8ByteLength('汉'),3);
  assert.doesNotThrow(() => validateReadableText('a'.repeat(MAX_TEXT_BYTES)));
  assert.throws(() => validateReadableText('a'.repeat(MAX_TEXT_BYTES + 1)),/超过读取上限/);
  const charsUnderLimit = '汉'.repeat(180000);
  assert.ok(charsUnderLimit.length < MAX_TEXT_BYTES);
  assert.ok(utf8ByteLength(charsUnderLimit) > MAX_TEXT_BYTES);
  assert.throws(() => validateReadableText(charsUnderLimit),/超过读取上限/);
});
