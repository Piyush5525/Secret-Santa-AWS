import type { DbConfig } from '../config';
import type { Repository } from '../ports/repository';
import { createClients } from './client';
import { DynamoRepository } from './dynamoRepository';

export { ensureTable, deleteTable } from './table';
export { createClients } from './client';
export { DynamoRepository } from './dynamoRepository';

export function createDynamoRepository(cfg: DbConfig): Repository {
  return new DynamoRepository(createClients(cfg).doc, cfg.tableName);
}
