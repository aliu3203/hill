import { defineAuth } from "@aws-amplify/backend";
import { preSignUp } from "./pre-sign-up/resource";

// Cognito user pool: email + password, emailed confirmation code, UCLA addresses only.
// Emails go through Cognito's built-in sender for now (about 50 a day); the spec
// moves this to SES on the club account. See docs/decisions.md.
export const auth = defineAuth({
  loginWith: {
    email: {
      verificationEmailStyle: "CODE",
      verificationEmailSubject: "Your Hill verification code",
      verificationEmailBody: (createCode) =>
        `Welcome to Hill! Your verification code is ${createCode()}. It expires in 24 hours.`,
    },
  },
  groups: ["moderators"],
  triggers: {
    preSignUp,
  },
});
