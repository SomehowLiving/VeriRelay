import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'verirelay-test-'));
process.env.SQLITE_PATH = path.join(tmpDir, 'agent.db');

async function main(): Promise<void> {
  const { initDb, closeDb, db } = await import('../src/db/index');
  const { registerDeveloper } = await import('../src/db/queries/developers');
  const {
    createPayment,
    ensurePoolSize,
    expireOldPayments,
    getAddressFromPool,
    getPaymentByDeveloperOrder,
  } = await import('../src/db/queries/payments');
  const { getLedgerEvents } = await import('../src/db/queries/ledger');

  try {
    initDb();

    const deriveAddress = async (index: number) => `TTestAddress${String(index).padStart(22, '0')}`;
    await ensurePoolSize(2, deriveAddress);

    const { developer } = registerDeveloper({
      receivingAddress: 'TDeveloperReceivingAddress000000000',
      webhookUrl: 'https://example.com/webhook',
      webhookSecret: 'test-webhook-secret-with-enough-length',
    });

    const address = getAddressFromPool();
    assert.ok(address, 'expected an address from the pool');

    const payment = createPayment({
      developerId: developer.id,
      orderId: 'order-1',
      address: address.address,
      addressIndex: address.idx,
      amountDue: '10.123456',
      amountNet: '10.000000',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

    assert.equal(payment.order_id, 'order-1');
    assert.equal(payment.status, 'pending');

    const duplicateLookup = getPaymentByDeveloperOrder(developer.id, 'order-1');
    assert.equal(duplicateLookup?.id, payment.id, 'developer/order lookup should return the original payment');

    const createdEvents = getLedgerEvents({
      refType: 'payment',
      refId: payment.id,
      eventType: 'payment.created',
    });
    assert.equal(createdEvents.length, 1, 'payment creation should append one ledger event');
    assert.equal(createdEvents[0]?.amount, '10.123456');
    assert.equal(createdEvents[0]?.amount_units, '10123456');
    assert.equal(createdEvents[0]?.to_address, address.address);

    const expiredAddress = getAddressFromPool();
    assert.ok(expiredAddress, 'expected second address');

    const expiredPayment = createPayment({
      developerId: developer.id,
      orderId: 'order-expired',
      address: expiredAddress.address,
      addressIndex: expiredAddress.idx,
      amountDue: '1.000000',
      amountNet: '1.000000',
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });

    const expiredCount = expireOldPayments();
    assert.equal(expiredCount, 1, 'one stale payment should expire');

    const expiredEvents = getLedgerEvents({
      refType: 'payment',
      refId: expiredPayment.id,
      eventType: 'payment.expired',
    });
    assert.equal(expiredEvents.length, 1, 'payment expiration should append one ledger event');

    const released = db.prepare('SELECT status, payment_id FROM address_pool WHERE idx = ?')
      .get(expiredPayment.address_index) as { status: string; payment_id: string | null };
    assert.equal(released.status, 'available');
    assert.equal(released.payment_id, null);

    closeDb();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main()
  .then(() => {
    console.log('payment-ledger tests passed');
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
