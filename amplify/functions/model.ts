// The Bedrock model used by every AI feature (docs/decisions.md).
// Change it here; backend.ts grants invoke permission for whatever this names.
export const HILL_MODEL_ID = "global.anthropic.claude-haiku-4-5-20251001-v1:0";

// The foundation model behind the inference profile above, for the IAM policy.
export const HILL_FOUNDATION_MODEL = "anthropic.claude-haiku-4-5-20251001-v1:0";
