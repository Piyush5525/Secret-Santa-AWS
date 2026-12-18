import {
  CreateTableCommand,
  DeleteTableCommand,
  DescribeTableCommand,
  ResourceNotFoundException,
  waitUntilTableExists,
  type DynamoDBClient,
} from '@aws-sdk/client-dynamodb';

/**
 * Attributes copied into GSI1. Union of the three item types that use the index:
 * products (catalog), events (event list) and orders (order list, without shipTo).
 */
export const GSI1_ATTRIBUTES = [
  // product
  'productId',
  'title',
  'category',
  'priceInr',
  'imagePath',
  'tags',
  // event
  'eventId',
  'name',
  'budgetInr',
  'giftDay',
  'drawDate',
  'orderBy',
  'status',
  'inviteCode',
  'organizerMemberId',
  'createdAt',
  // order
  'orderId',
  'giverId',
  'receiverId',
];

/** Creates the single table and GSI1 if they do not exist yet. Safe to call repeatedly. */
export async function ensureTable(client: DynamoDBClient, tableName: string): Promise<boolean> {
  try {
    await client.send(new DescribeTableCommand({ TableName: tableName }));
    return false;
  } catch (err) {
    if (!(err instanceof ResourceNotFoundException)) throw err;
  }
  await client.send(
    new CreateTableCommand({
      TableName: tableName,
      BillingMode: 'PAY_PER_REQUEST',
      AttributeDefinitions: [
        { AttributeName: 'PK', AttributeType: 'S' },
        { AttributeName: 'SK', AttributeType: 'S' },
        { AttributeName: 'GSI1PK', AttributeType: 'S' },
        { AttributeName: 'GSI1SK', AttributeType: 'S' },
      ],
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: 'GSI1',
          KeySchema: [
            { AttributeName: 'GSI1PK', KeyType: 'HASH' },
            { AttributeName: 'GSI1SK', KeyType: 'RANGE' },
          ],
          // Only what the catalog, event and order lists need. Private data (the order's shipTo
          // address, member info) is never copied into the index.
          Projection: { ProjectionType: 'INCLUDE', NonKeyAttributes: GSI1_ATTRIBUTES },
        },
      ],
    }),
  );
  await waitUntilTableExists({ client, maxWaitTime: 30 }, { TableName: tableName });
  return true;
}

export async function deleteTable(client: DynamoDBClient, tableName: string): Promise<void> {
  try {
    await client.send(new DeleteTableCommand({ TableName: tableName }));
  } catch (err) {
    if (!(err instanceof ResourceNotFoundException)) throw err;
  }
}
