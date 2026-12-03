import { defineFunction } from "@aws-amplify/backend";
import { HILL_MODEL_ID } from "../model";

// Answers a plain-English question with a short reply and matching event IDs.
export const askHill = defineFunction({
  name: "ask-hill",
  entry: "./handler.ts",
  runtime: 22,
  timeoutSeconds: 30,
  memoryMB: 512,
  environment: {
    HILL_MODEL_ID,
  },
  resourceGroupName: "data",
});
