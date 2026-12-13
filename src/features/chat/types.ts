import { z } from "zod";

export const chatRoleSchema = z.enum(["user", "assistant"]);
export type ChatRole = z.infer<typeof chatRoleSchema>;

export const chatSourceReferenceSchema = z.object({
  title: z.string().trim().min(1),
  url: z.string().url(),
  snippet: z.string().trim().min(1).optional(),
});

export type ChatSourceReference = z.infer<typeof chatSourceReferenceSchema>;

export const flightResultStatusSchema = z.enum([
  "scheduled",
  "delayed",
  "cancelled",
  "boarding",
  "departed",
  "arrived",
  "unknown",
]);

export type FlightResultStatus = z.infer<typeof flightResultStatusSchema>;

export const flightResultSchema = z.object({
  id: z.string().trim().min(1),
  flightNumber: z.string().trim().min(1),
  origin: z.string().trim().min(1),
  destination: z.string().trim().min(1),
  departureTime: z.string().trim().min(1),
  arrivalTime: z.string().trim().min(1),
  duration: z.string().trim().min(1),
  status: flightResultStatusSchema,
  priceLabel: z.string().trim().min(1).optional(),
  isMockData: z.literal(true),
});

export type FlightResult = z.infer<typeof flightResultSchema>;

export const chatMessageMetadataSchema = z
  .object({
    sources: z.array(chatSourceReferenceSchema).max(20).optional(),
    flightResults: z.array(flightResultSchema).max(20).optional(),
  })
  .strict();

export type ChatMessageMetadata = z.infer<typeof chatMessageMetadataSchema>;

export const chatMessageSchema = z.object({
  id: z.string().trim().min(1),
  role: chatRoleSchema,
  content: z.string().trim().min(1),
  createdAt: z.string().datetime(),
  truncated: z.boolean().optional(),
  metadata: chatMessageMetadataSchema.optional(),
});

export type ChatMessage = z.infer<typeof chatMessageSchema>;

export type ChatTranscript = ChatMessage[];

/**
 * Wire message shape shared by client/server request payloads.
 *
 * Metadata is included (bounded and Zod-validated) so structured flight
 * results from earlier assistant turns can travel with the transcript for
 * follow-up resolution (TD-013); privileged/system fields stay excluded.
 */
export const chatRequestMessageSchema = chatMessageSchema
  .pick({
    id: true,
    role: true,
    content: true,
    createdAt: true,
  })
  .extend({
    metadata: chatMessageMetadataSchema.optional(),
  });

export type ChatRequestMessage = z.infer<typeof chatRequestMessageSchema>;

export const chatRequestSchema = z
  .object({
    messages: z.array(chatRequestMessageSchema),
    currentMessage: chatRequestMessageSchema.extend({
      role: z.literal("user"),
    }),
  })
  .strict();

export type ChatRequest = z.infer<typeof chatRequestSchema>;
