const {
  DynamoDBClient,
  CreateTableCommand,
  waitUntilTableExists,
} = require("@aws-sdk/client-dynamodb");

const {
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand,
  QueryCommand,
} = require("@aws-sdk/lib-dynamodb");

const client = new DynamoDBClient({
  endpoint: "http://127.0.0.1:8002",
  region: "us-east-1",
  credentials: {
    accessKeyId: "local",
    secretAccessKey: "local",
  },
});

const db = DynamoDBDocumentClient.from(client);

const favoritesTable = "StockFavorites";
const usersTable = "StockUsers";
const userFavoritesTable = "UserStockFavorites";


async function createTableIfMissing(params) {
  console.log(`[DB] Starting table setup: ${params.TableName}`);

  try {
    await client.send(new CreateTableCommand(params));
    console.log(`[DB] CreateTable completed: ${params.TableName}`);
  } catch (error) {
    if (error.name !== "ResourceInUseException") {
      console.error(`[DB] CreateTable failed: ${params.TableName}`, error);
      throw error;
    }

    console.log(`[DB] Table already exists: ${params.TableName}`);
  }

  console.log(`[DB] Waiting for table: ${params.TableName}`);

  await waitUntilTableExists(
    { client, maxWaitTime: 30 },
    { TableName: params.TableName }
  );

  console.log(`[DB] Table is ready: ${params.TableName}`);
}


async function ensureFavoritesTable() {
  await createTableIfMissing({
    TableName: favoritesTable,
    AttributeDefinitions: [
      { AttributeName: "ticker", AttributeType: "S" },
    ],
    KeySchema: [
      { AttributeName: "ticker", KeyType: "HASH" },
    ],
    BillingMode: "PAY_PER_REQUEST",
  });
}

async function ensureAuthTables() {
  // User accounts
  await createTableIfMissing({
    TableName: usersTable,
    AttributeDefinitions: [
      { AttributeName: "userId", AttributeType: "S" },
      { AttributeName: "email", AttributeType: "S" },
    ],
    KeySchema: [
      { AttributeName: "userId", KeyType: "HASH" },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: "email-index",
        KeySchema: [
          { AttributeName: "email", KeyType: "HASH" },
        ],
        Projection: { ProjectionType: "ALL" },
      },
    ],
    BillingMode: "PAY_PER_REQUEST",
  });

  // Favorites belong to an individual user
  await createTableIfMissing({
    TableName: userFavoritesTable,
    AttributeDefinitions: [
      { AttributeName: "userId", AttributeType: "S" },
      { AttributeName: "ticker", AttributeType: "S" },
    ],
    KeySchema: [
      { AttributeName: "userId", KeyType: "HASH" },
      { AttributeName: "ticker", KeyType: "RANGE" },
    ],
    BillingMode: "PAY_PER_REQUEST",
  });
}

async function createUser(user) {
  await db.send(
    new PutCommand({
      TableName: usersTable,
      Item: user,
      ConditionExpression: "attribute_not_exists(userId)",
    })
  );
}

async function findUserByEmail(email) {
  const result = await db.send(
    new QueryCommand({
      TableName: usersTable,
      IndexName: "email-index",
      KeyConditionExpression: "email = :email",
      ExpressionAttributeValues: {
        ":email": email,
      },
    })
  );

  return result.Items?.[0] ?? null;
}

async function saveUserFavorite(userId, stock) {
  await db.send(
    new PutCommand({
      TableName: userFavoritesTable,
      Item: {
        userId,
        ...stock,
      },
    })
  );
}

async function listUserFavorites(userId) {
  const result = await db.send(
    new QueryCommand({
      TableName: userFavoritesTable,
      KeyConditionExpression: "userId = :userId",
      ExpressionAttributeValues: {
        ":userId": userId,
      },
    })
  );

  return result.Items ?? [];
}

// Existing shared-favorites functions are kept for now.
async function saveFavorite(stock) {
  await db.send(
    new PutCommand({
      TableName: favoritesTable,
      Item: stock,
    })
  );
}

async function listFavorites() {
  const favorites = [];
  let nextKey;

  do {
    const page = await db.send(
      new ScanCommand({
        TableName: favoritesTable,
        ConsistentRead: true,
        ExclusiveStartKey: nextKey,
      })
    );

    favorites.push(...(page.Items ?? []));
    nextKey = page.LastEvaluatedKey;
  } while (nextKey);

  return favorites;
}

module.exports = {
  ensureFavoritesTable,
  ensureAuthTables,
  createUser,
  findUserByEmail,
  saveUserFavorite,
  listUserFavorites,
  saveFavorite,
  listFavorites,
};
