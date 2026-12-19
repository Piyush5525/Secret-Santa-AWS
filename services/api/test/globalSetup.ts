import { startDynamoLocal } from '../../../scripts/dynamodb-local.mjs';

/** Makes sure DynamoDB Local is running for the whole test run, and stops it afterwards if we started it. */
export default async function setup() {
  const stop = await startDynamoLocal();
  return () => stop();
}
