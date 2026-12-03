import type { PreSignUpTriggerHandler } from "aws-lambda";
import { isAllowedEmail, rejectionMessage } from "./email-rule";

// Cognito runs this before creating any account. Throwing stops the sign-up,
// so no account is created and no verification email is sent.
export const handler: PreSignUpTriggerHandler = async (event) => {
  const email = event.request?.userAttributes?.email;
  if (!isAllowedEmail(email)) {
    // The app receives this as "PreSignUp failed with error <message>".
    throw new Error(rejectionMessage());
  }
  // autoConfirmUser stays false so Cognito still emails a verification code.
  return event;
};
