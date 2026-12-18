import { TransactWriteCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { TransactWriteCommandInput } from '@aws-sdk/lib-dynamodb';
import { RepoConflict, type ConflictReason } from '../ports/repository';

export type TxItem = NonNullable<TransactWriteCommandInput['TransactItems']>[number];

/** One write in a transaction, with the conflict to report if its condition check fails. */
export interface TxOp {
  item: TxItem;
  conflict?: ConflictReason;
}

/** DynamoDB allows at most 100 items per transaction. */
export const MAX_TX_ITEMS = 100;

/**
 * Runs the writes in transactions of up to 100 items. Within one chunk everything is atomic.
 * Callers that need all-or-nothing keep their writes under 100 items (the draw does this for
 * groups up to 49 people; larger groups are written in chunks, condition first).
 */
export async function transact(doc: DynamoDBDocumentClient, ops: TxOp[]): Promise<void> {
  for (let i = 0; i < ops.length; i += MAX_TX_ITEMS) {
    const chunk = ops.slice(i, i + MAX_TX_ITEMS);
    try {
      await doc.send(new TransactWriteCommand({ TransactItems: chunk.map((op) => op.item) }));
    } catch (err) {
      throw translate(err, chunk);
    }
  }
}

function translate(err: unknown, chunk: TxOp[]): unknown {
  const e = err as { name?: string; CancellationReasons?: Array<{ Code?: string } | undefined> };
  if (e?.name === 'TransactionCanceledException' && Array.isArray(e.CancellationReasons)) {
    for (let i = 0; i < e.CancellationReasons.length; i++) {
      const reason = e.CancellationReasons[i];
      const conflict = chunk[i]?.conflict;
      if (reason?.Code === 'ConditionalCheckFailed' && conflict) return new RepoConflict(conflict);
    }
  }
  return err;
}
