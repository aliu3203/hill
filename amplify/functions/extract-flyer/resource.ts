import { defineFunction } from "@aws-amplify/backend";
import { HILL_MODEL_ID } from "../model";

// Reads a flyer photo from S3 with Claude and returns a pre-filled event form.
// Synchronous for the one-day build (docs/decisions.md); the spec's SQS pipeline comes later.
export const extractFlyer = defineFunction({
  name: "extract-flyer",
  entry: "./handler.ts",
  runtime: 22,
  timeoutSeconds: 30,
  memoryMB: 512,
  environment: {
    HILL_MODEL_ID,
  },
  // Same stack as the API that calls it, which avoids a circular stack dependency.
  resourceGroupName: "data",
});
