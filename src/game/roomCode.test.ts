import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRoomCode, isValidRoomCode, sanitizeRoomCode } from './roomCode';

test('generateRoomCode produces unambiguous 6-char codes', () => {
  for (let i = 0; i < 40; i++) {
    const code = generateRoomCode();
    assert.equal(code.length, 6);
    assert.equal(isValidRoomCode(code), true);
    assert.equal(/[0O1I]/.test(code), false);
  }
});

test('sanitizeRoomCode uppercases and strips invalid/ambiguous characters', () => {
  assert.equal(sanitizeRoomCode(' k8m0o1i4x2 '), 'K8M4X2');
  assert.equal(isValidRoomCode('K8M4X2'), true);
  assert.equal(isValidRoomCode('K8M0X2'), false);
  assert.equal(isValidRoomCode('K8M'), false);
});
