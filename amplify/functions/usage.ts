import { ConditionalCheckFailedException, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { laDateKey } from "../shared/hill";

// Per-user daily counters (docs/ai-features.md#cost-controls). The table is not
// part of the app's API, so a student cannot reset their own count. Each row
// deletes itself (DynamoDB TTL) two days after it is created.
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const KEEP_SECONDS = 2 * 24 * 60 * 60;

export interface Quota {
  allowed: boolean;
  used: number;
  remaining: number;
}

function key(feature: string, userId: string, now: Date) {
  return { pk: `${feature}#${userId}#${laDateKey(now)}` };
}

function tableName(): string {
  const name = process.env.USAGE_TABLE_NAME;
  if (!name) throw new Error("USAGE_TABLE_NAME is not set");
  return name;
}

// Counts one use if the user is under the limit. The check and the increment
// are one conditional update, so simultaneous requests cannot go over.
export async function takeQuota(feature: string, userId: string, limit: number, now = new Date()): Promise<Quota> {
  try {
    const res = await db.send(
      new UpdateCommand({
        TableName: tableName(),
        Key: key(feature, userId, now),
        UpdateExpression: "ADD #c :one SET expiresAt = if_not_exists(expiresAt, :ttl)",
        ConditionExpression: "attribute_not_exists(#c) OR #c < :limit",
        ExpressionAttributeNames: { "#c": "count" },
        ExpressionAttributeValues: { ":one": 1, ":limit": limit, ":ttl": Math.floor(now.getTime() / 1000) + KEEP_SECONDS },
        ReturnValues: "UPDATED_NEW",
      }),
    );
    const used = Number(res.Attributes?.count ?? 1);
    return { allowed: true, used, remaining: Math.max(0, limit - used) };
  } catch (err) {
    if (err instanceof ConditionalCheckFailedException) return { allowed: false, used: limit, remaining: 0 };
    throw err;
  }
}

// Gives back a use that did not happen (for example, the model call failed).
export async function refundQuota(feature: string, userId: string, now = new Date()): Promise<void> {
  try {
    await db.send(
      new UpdateCommand({
        TableName: tableName(),
        Key: key(feature, userId, now),
        UpdateExpression: "ADD #c :minus",
        ConditionExpression: "#c > :zero",
        ExpressionAttributeNames: { "#c": "count" },
        ExpressionAttributeValues: { ":minus": -1, ":zero": 0 },
      }),
    );
  } catch (err) {
    console.warn("quota refund failed", err);
  }
}
