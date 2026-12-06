import test from 'node:test';
import assert from 'node:assert/strict';
import { computeOrderTotal, buildUpiUri, formatRupees } from '../pricing';
import {
  hashSecret,
  verifySecret,
  createSignedToken,
  verifySignedToken,
  encryptSecret,
  decryptSecret,
} from '../crypto';

process.env.SESSION_SECRET = 'test_secret_key_for_unit_tests_only_1234';

test('computeOrderTotal uses authoritative server prices and rejects sold-out items', () => {
  const catalog = [
    { id: 'coffee-1', name: 'Cold Coffee', pricePaise: 14000, isAvailable: true },
    { id: 'sand-1', name: 'Paneer Sandwich', pricePaise: 20000, isAvailable: true },
    { id: 'wrap-1', name: 'Chicken Wrap', pricePaise: 22000, isAvailable: false },
  ];

  const result = computeOrderTotal(catalog, [
    { menuItemId: 'coffee-1', quantity: 2 },
    { menuItemId: 'sand-1', quantity: 1 },
  ]);

  assert.equal(result.subtotalPaise, 48000);
  assert.equal(result.lines.length, 2);
  assert.equal(result.lines[0].lineTotalPaise, 28000);

  assert.throws(
    () => computeOrderTotal(catalog, [{ menuItemId: 'wrap-1', quantity: 1 }]),
    /sold out/i
  );

  assert.throws(
    () => computeOrderTotal(catalog, [{ menuItemId: 'coffee-1', quantity: 0 }]),
    /integer between 1 and 50/i
  );
});

test('hashSecret & verifySecret validate PINs and passwords via scrypt', () => {
  const hashed = hashSecret('1234');
  assert.equal(verifySecret('1234', hashed), true);
  assert.equal(verifySecret('9999', hashed), false);
});

test('signed session tokens verify payload and reject tampering or expiry', () => {
  const token = createSignedToken({ role: 'staff', tenantId: 't-1' }, 60_000);
  const decoded = verifySignedToken(token);
  assert.ok(decoded);
  assert.equal(decoded.role, 'staff');

  const tampered = token.slice(0, -2) + 'aa';
  assert.equal(verifySignedToken(tampered), null);

  const expired = createSignedToken({ role: 'staff' }, -1000);
  assert.equal(verifySignedToken(expired), null);
});

test('buildUpiUri formats exact INR amount and order reference', () => {
  const uri = buildUpiUri({
    vpa: 'mykonos@okhdfcbank',
    merchantName: 'The Mykonos Cafe',
    amountPaise: 34000,
    orderNumber: 101,
  });
  assert.ok(uri.startsWith('upi://pay?'));
  assert.ok(uri.includes('pa=mykonos%40okhdfcbank'));
  assert.ok(uri.includes('am=340.00'));
  assert.ok(uri.includes('tr=ORD-101'));
  assert.equal(formatRupees(34000), '₹340');
});

test('encryptSecret & decryptSecret round-trip Meta tokens safely via AES-256-GCM', () => {
  const raw = 'EAAG_test_whatsapp_token_123456';
  const encrypted = encryptSecret(raw);
  assert.notEqual(encrypted, raw);
  assert.equal(decryptSecret(encrypted), raw);
});
