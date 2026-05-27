/**
 * Append-only financial/operational ledger.
 *
 * This is the first layer of verifiability: every important state transition
 * should leave an immutable row that can later be reconciled against chain
 * state, webhook delivery state, and agent decisions.
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../index';
import type { LedgerEvent, LedgerEventType } from '../schema';

export interface AppendLedgerEventParams {
  eventType: LedgerEventType;
  actor: LedgerEvent['actor'];
  refType: LedgerEvent['ref_type'];
  refId?: string | null;
  chain?: string | null;
  asset?: string | null;
  amount?: string | null;
  amountUnits?: string | null;
  fromAddress?: string | null;
  toAddress?: string | null;
  txHash?: string | null;
  metadata?: Record<string, unknown> | null;
}

export function appendLedgerEvent(params: AppendLedgerEventParams): LedgerEvent {
  const event: LedgerEvent = {
    id: uuidv4(),
    created_at: new Date().toISOString(),
    event_type: params.eventType,
    actor: params.actor,
    ref_type: params.refType,
    ref_id: params.refId ?? null,
    chain: params.chain ?? null,
    asset: params.asset ?? null,
    amount: params.amount ?? null,
    amount_units: params.amountUnits ?? null,
    from_address: params.fromAddress ?? null,
    to_address: params.toAddress ?? null,
    tx_hash: params.txHash ?? null,
    metadata: params.metadata ? JSON.stringify(params.metadata) : null,
  };

  db.prepare(`
    INSERT INTO ledger_events
      (id, created_at, event_type, actor, ref_type, ref_id, chain, asset,
       amount, amount_units, from_address, to_address, tx_hash, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    event.id,
    event.created_at,
    event.event_type,
    event.actor,
    event.ref_type,
    event.ref_id,
    event.chain,
    event.asset,
    event.amount,
    event.amount_units,
    event.from_address,
    event.to_address,
    event.tx_hash,
    event.metadata,
  );

  return event;
}

export function getLedgerEvents(opts: {
  refType?: LedgerEvent['ref_type'];
  refId?: string;
  eventType?: LedgerEventType;
  since?: string;
  limit?: number;
} = {}): LedgerEvent[] {
  const { refType, refId, eventType, since, limit = 100 } = opts;
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (refType) {
    conditions.push('ref_type = ?');
    params.push(refType);
  }
  if (refId) {
    conditions.push('ref_id = ?');
    params.push(refId);
  }
  if (eventType) {
    conditions.push('event_type = ?');
    params.push(eventType);
  }
  if (since) {
    conditions.push('created_at > ?');
    params.push(since);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  return db.prepare(`
    SELECT * FROM ledger_events
    ${where}
    ORDER BY created_at DESC
    LIMIT ?
  `).all(...params, limit) as LedgerEvent[];
}
