import { useEffect, useState } from "react";
import { fetchAuthSession } from "aws-amplify/auth";

// Moderators are members of the Cognito "moderators" group (add them in the
// Cognito console). The group arrives in the access token.
export function useIsModerator(): boolean {
  const [isModerator, setIsModerator] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetchAuthSession()
      .then((s) => {
        const groups = s.tokens?.accessToken.payload["cognito:groups"];
        if (!cancelled) setIsModerator(Array.isArray(groups) && groups.includes("moderators"));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  return isModerator;
}
