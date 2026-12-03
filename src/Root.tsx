import { Authenticator, useAuthenticator } from "@aws-amplify/ui-react";
import type { ComponentProps } from "react";
import { signUp, type SignUpInput } from "aws-amplify/auth";
import { isAllowedEmail, rejectionMessage } from "../amplify/auth/pre-sign-up/email-rule";
import { App } from "./App";

// Sign-in, sign-up with an emailed code, and password reset come from the
// Amplify Authenticator. Only @ucla.edu and @g.ucla.edu addresses can sign up:
// checked here for a quick message, and enforced by the preSignUp Lambda.
const formFields = {
  signIn: { username: { label: "UCLA email", placeholder: "joebruin@g.ucla.edu" } },
  signUp: {
    email: { label: "UCLA email", placeholder: "joebruin@g.ucla.edu", order: 1 },
    password: { order: 2 },
    confirm_password: { order: 3 },
  },
  forgotPassword: { username: { label: "UCLA email", placeholder: "joebruin@g.ucla.edu" } },
};

type AuthenticatorServices = ComponentProps<typeof Authenticator>["services"];

const services = {
  async validateCustomSignUp(formData: Record<string, string>) {
    if (formData.email && !isAllowedEmail(formData.email)) {
      return { email: rejectionMessage() };
    }
    return undefined;
  },
  // Newer Authenticator versions pass (context, input); older ones pass (input).
  async handleSignUp(...args: unknown[]) {
    const input = args[args.length - 1] as SignUpInput;
    try {
      return await signUp(input);
    } catch (err) {
      // Cognito wraps the Lambda's message as "PreSignUp failed with error ...".
      if (err instanceof Error) err.message = err.message.replace(/^PreSignUp failed with error /, "");
      throw err;
    }
  },
};

const components = {
  Header() {
    return (
      <div className="auth-header">
        <div className="brand big">
          Hill<span className="brand-dot">.</span>
        </div>
        <p>Everything happening on the Hill, in one app.</p>
        <span className="pill">UCLA students only</span>
      </div>
    );
  },
};

function Gate() {
  const { authStatus } = useAuthenticator((ctx) => [ctx.authStatus]);
  if (authStatus === "configuring") return <div className="splash">Hill.</div>;
  if (authStatus !== "authenticated") {
    return (
      <div className="auth-page">
        <Authenticator formFields={formFields} services={services as AuthenticatorServices} components={components} />
      </div>
    );
  }
  return <App />;
}

export function Root() {
  return (
    <Authenticator.Provider>
      <Gate />
    </Authenticator.Provider>
  );
}
