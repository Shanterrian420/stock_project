const {
    DynamoDBClient,
    CreateTableCommand,
    waitUntilTableExists,
  } = require("@aws-sdk/client-dynamodb");
  const {
    DynamoDBDocumentClient,
    PutCommand,
    ScanCommand,
  } = require("@aws-sdk/lib-dynamodb");
  
  const tableName = "StockFavorites";
  const client = new DynamoDBClient({
    endpoint: "http://127.0.0.1:8002",
    region: "us-east-1",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });
  const db = DynamoDBDocumentClient.from(client);
  
  async function ensureFavoritesTable() {
    console.log("Creating or checking StockFavorites...");
    try {
        console.log("Waiting for StockFavorites to become active...");  
      await client.send(new CreateTableCommand({
        TableName: tableName,
        AttributeDefinitions: [{ AttributeName: "ticker", AttributeType: "S" }],
        KeySchema: [{ AttributeName: "ticker", KeyType: "HASH" }],
        BillingMode: "PAY_PER_REQUEST",
      }));
    } catch (error) {
      if (error.name !== "ResourceInUseException") throw error;
    }
  
    await waitUntilTableExists(
      { client, maxWaitTime: 30 },
      { TableName: tableName },
    );
  }
  
  async function saveFavorite(stock) {
    await db.send(new PutCommand({ TableName: tableName, Item: stock }));
  }
  
  async function listFavorites() {
    const favorites = [];
    let nextKey;
  
    do {
      const page = await db.send(new ScanCommand({
        TableName: tableName,
        ConsistentRead: true,
        ExclusiveStartKey: nextKey,
      }));
      favorites.push(...(page.Items ?? []));
      nextKey = page.LastEvaluatedKey;
    } while (nextKey);
  
    return favorites;
  }
  
  module.exports = { ensureFavoritesTable, saveFavorite, listFavorites };