import { defineBackend } from "@aws-amplify/backend";
import { Stack } from "aws-cdk-lib";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { storage } from "./storage/resource";
import { extractFlyer } from "./functions/extract-flyer/resource";
import { askHill } from "./functions/ask-hill/resource";
import { HILL_FOUNDATION_MODEL, HILL_MODEL_ID } from "./functions/model";

const backend = defineBackend({
  auth,
  data,
  storage,
  extractFlyer,
  askHill,
});

const eventTable = backend.data.resources.tables["Event"];
const flyerBucket = backend.storage.resources.bucket;
const { account } = Stack.of(backend.data);

// Each AI function may invoke only the one configured model, through its
// cross-region inference profile (docs/architecture.md#security).
const invokeModel = new PolicyStatement({
  actions: ["bedrock:InvokeModel"],
  resources: [
    `arn:aws:bedrock:*:${account}:inference-profile/${HILL_MODEL_ID}`,
    `arn:aws:bedrock:*::foundation-model/${HILL_FOUNDATION_MODEL}`,
  ],
});

for (const fn of [backend.extractFlyer, backend.askHill]) {
  const lambda = fn.resources.lambda;
  lambda.addToRolePolicy(invokeModel);
  eventTable.grantReadData(lambda);
  fn.addEnvironment("EVENT_TABLE_NAME", eventTable.tableName);
}

flyerBucket.grantRead(backend.extractFlyer.resources.lambda, "flyers/*");
backend.extractFlyer.addEnvironment("FLYER_BUCKET_NAME", flyerBucket.bucketName);

// Hangouts and old events delete themselves (Event.expiresAt, epoch seconds).
backend.data.resources.cfnResources.amplifyDynamoDbTables["Event"].timeToLiveAttribute = {
  attributeName: "expiresAt",
  enabled: true,
};

// Flyer photos are only needed while the form is reviewed: delete after seven days.
backend.storage.resources.cfnResources.cfnBucket.lifecycleConfiguration = {
  rules: [{ id: "expire-flyer-photos", status: "Enabled", prefix: "flyers/", expirationInDays: 7 }],
};
