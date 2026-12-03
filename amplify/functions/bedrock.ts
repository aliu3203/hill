import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ContentBlock,
  type ToolInputSchema,
} from "@aws-sdk/client-bedrock-runtime";

const client = new BedrockRuntimeClient({ maxAttempts: 3 });

export interface StructuredCall {
  system: string;
  content: ContentBlock[];
  toolName: string;
  toolDescription: string;
  schema: Record<string, unknown>;
  maxTokens: number;
}

// One model call that must answer by "calling" a tool whose input matches the
// JSON schema. Forcing the tool gives structured output that always parses.
// Throws on refusals, truncation and missing output, so callers can degrade.
export async function structuredCall<T>(call: StructuredCall): Promise<T> {
  const modelId = process.env.HILL_MODEL_ID;
  if (!modelId) throw new Error("HILL_MODEL_ID is not set");

  const response = await client.send(
    new ConverseCommand({
      modelId,
      system: [{ text: call.system }],
      messages: [{ role: "user", content: call.content }],
      inferenceConfig: { maxTokens: call.maxTokens, temperature: 0 },
      toolConfig: {
        tools: [
          {
            toolSpec: {
              name: call.toolName,
              description: call.toolDescription,
              inputSchema: { json: call.schema } as ToolInputSchema,
            },
          },
        ],
        toolChoice: { tool: { name: call.toolName } },
      },
    }),
  );

  if (response.stopReason !== "tool_use" && response.stopReason !== "end_turn") {
    throw new Error(`Model stopped with ${response.stopReason}`);
  }
  const toolUse = response.output?.message?.content?.find((block) => block.toolUse)?.toolUse;
  if (!toolUse?.input) throw new Error("Model returned no structured output");
  console.log(JSON.stringify({ msg: "bedrock usage", tool: call.toolName, usage: response.usage }));
  return toolUse.input as T;
}

// User-written text goes into prompts as clearly delimited data (docs/ai-features.md#prompt-injection).
export function asData(tag: string, value: string): string {
  const safe = value.replaceAll(`</${tag}>`, "");
  return `<${tag}>\n${safe}\n</${tag}>`;
}
