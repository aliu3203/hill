import { defineFunction } from "@aws-amplify/backend";

export const preSignUp = defineFunction({
  name: "pre-sign-up",
  entry: "./handler.ts",
  runtime: 22,
  // Lives in the auth stack, because Cognito invokes it.
  resourceGroupName: "auth",
});
