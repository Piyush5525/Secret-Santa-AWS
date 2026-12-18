// `npm run seed`: creates the table (if missing), writes the product images and loads the catalog.
// Safe to run again: products are simply overwritten.
import { loadConfig, loadDbConfig } from '../services/api/src/config';
import {
  createClients,
  deleteTable,
  DynamoRepository,
  ensureTable,
} from '../services/api/src/repo';
import { loadProducts, writeProductImages } from './catalog';
import { describeDemo, seedDemo } from './demo';

async function main() {
  const demo = process.argv.includes('--demo');
  const cfg = loadDbConfig();
  const { raw, doc } = createClients(cfg);

  console.log(`[seed] table ${cfg.tableName} at ${cfg.dynamoEndpoint ?? 'AWS'}`);
  if (process.argv.includes('--reset')) {
    // Deletes ALL data in the table. Only ever allowed against DynamoDB Local.
    if (!cfg.dynamoEndpoint) {
      console.error('[seed] --reset is only allowed with DYNAMO_ENDPOINT set (DynamoDB Local).');
      process.exit(1);
    }
    await deleteTable(raw, cfg.tableName);
    console.log('[seed] deleted the old table');
  }
  try {
    const created = await ensureTable(raw, cfg.tableName);
    console.log(created ? '[seed] created the table and GSI1' : '[seed] table already exists');
  } catch (err) {
    console.error(`[seed] Could not reach DynamoDB: ${(err as Error).message}`);
    console.error('[seed] Start it first with `npm run dynamodb` (or `npm run dev`).');
    process.exit(1);
  }

  const products = loadProducts();
  console.log(`[seed] wrote ${writeProductImages(products)} images to seed/images/`);
  const repo = new DynamoRepository(doc, cfg.tableName);
  await repo.putProducts(products);
  console.log(`[seed] loaded ${products.length} products`);

  if (demo) {
    // The demo event needs TOKEN_SECRET: the members' user ids must match what the login gives them.
    const { tokenSecret } = loadConfig();
    const result = await seedDemo(repo, { tokenSecret });
    console.log(describeDemo(result));
  }
}

main().catch((err) => {
  console.error(`[seed] failed: ${(err as Error).message}`);
  process.exit(1);
});
