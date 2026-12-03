import { type ClientSchema, a, defineData } from "@aws-amplify/backend";
import { extractFlyer } from "../functions/extract-flyer/resource";
import { askHill } from "../functions/ask-hill/resource";

// Data models from docs/data-and-api.md. Amplify creates one DynamoDB table per
// model and a GraphQL API with create, read, update, delete, list and subscribe.
//
// Differences from the spec in the one-day build (docs/decisions.md):
// - Places are a fixed list in amplify/shared/hill.ts, not a table.
// - "I'm in" counts are computed from Rsvp records instead of a stored rsvpCount.
// - Signed-in users can read whole profiles and attendee lists (no field-level rules yet).
// - FlyerScan and Notification are not built yet.
const schema = a.schema({
  ProfileStatus: a.enum(["ACTIVE", "SUSPENDED"]),
  EventKind: a.enum(["EVENT", "HANGOUT"]),
  EventStatus: a.enum(["DRAFT", "PUBLISHED", "HELD", "REMOVED"]),
  EventVisibility: a.enum(["PUBLIC", "BUILDING"]),
  ReportReason: a.enum(["SPAM", "INAPPROPRIATE", "UNSAFE", "OTHER"]),

  UserProfile: a
    .model({
      userId: a.id().required(), // the Cognito user ID (sub)
      displayName: a.string().required(),
      homePlaceId: a.string().required(),
      interests: a.string().array().required(),
      emailAlerts: a.boolean().default(false),
      status: a.ref("ProfileStatus"),
    })
    .identifier(["userId"])
    .authorization((allow) => [
      allow.owner(),
      allow.authenticated().to(["read"]),
      allow.group("moderators").to(["read", "update"]),
    ]),

  Event: a
    .model({
      kind: a.ref("EventKind").required(),
      status: a.ref("EventStatus").required(),
      title: a.string().required(),
      description: a.string(),
      placeId: a.string().required(),
      placeDetail: a.string(),
      startsAt: a.datetime().required(),
      endsAt: a.datetime().required(),
      tags: a.string().array().required(),
      hostName: a.string().required(),
      // Optional so events posted before these fields existed stay valid;
      // the post form always sets both. Missing visibility means PUBLIC.
      hostPlaceId: a.string(), // host's homePlaceId at post time
      visibility: a.ref("EventVisibility"), // PUBLIC or BUILDING
      flyerKey: a.string(),
      dedupeKey: a.string(),
      expiresAt: a.timestamp(), // DynamoDB TTL, enabled in backend.ts
    })
    .secondaryIndexes((index) => [index("status").sortKeys(["startsAt"]).queryField("listEventsByStatus")])
    .authorization((allow) => [
      allow.owner(),
      allow.authenticated().to(["read"]),
      allow.group("moderators").to(["read", "update"]),
    ]),

  Rsvp: a
    .model({
      eventId: a.id().required(),
      userId: a.id().required(),
      displayName: a.string().required(),
    })
    .identifier(["eventId", "userId"])
    .secondaryIndexes((index) => [index("userId").queryField("listRsvpsByUser")])
    .authorization((allow) => [allow.owner(), allow.authenticated().to(["read"])]),

  Report: a
    .model({
      eventId: a.id().required(),
      reporterId: a.id().required(),
      reason: a.ref("ReportReason").required(),
      note: a.string(),
      resolved: a.boolean().default(false),
    })
    .authorization((allow) => [
      allow.authenticated().to(["create"]),
      allow.group("moderators").to(["read", "update", "delete"]),
    ]),

  FlyerDraft: a.customType({
    isFlyer: a.boolean().required(),
    safe: a.boolean(),
    title: a.string(),
    description: a.string(),
    startsAt: a.datetime(),
    endsAt: a.datetime(),
    placeId: a.string(),
    placeDetail: a.string(),
    tags: a.string().array(),
    uncertainFields: a.string().array(),
    duplicateOfEventId: a.id(),
    error: a.string(),
  }),

  extractFlyer: a
    .query()
    .arguments({ s3Key: a.string().required() })
    .returns(a.ref("FlyerDraft"))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(extractFlyer)),

  AskHillReply: a.customType({
    reply: a.string().required(),
    eventIds: a.id().array(),
    degraded: a.boolean(), // true when the model call failed and the reply is a fallback
    remaining: a.integer(), // questions left today (ASK_HILL_DAILY_LIMIT per Los Angeles day)
    limitReached: a.boolean(), // true when today's limit was already used up
  }),

  askHill: a
    .query()
    .arguments({
      question: a.string().required(),
      homePlaceId: a.string(),
      interests: a.string().array(),
    })
    .returns(a.ref("AskHillReply"))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(askHill)),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "userPool",
  },
});
