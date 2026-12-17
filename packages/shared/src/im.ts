import { z } from 'zod';
import { IMProviderTypeSchema, IMTriggerEventTypeSchema } from './domain';

export const FeishuCardColorSchema = z.enum([
  'blue',
  'wathet',
  'turquoise',
  'green',
  'yellow',
  'orange',
  'red',
  'carmine',
  'purple',
  'indigo',
  'grey',
]);
export type FeishuCardColor = z.infer<typeof FeishuCardColorSchema>;

export const FeishuCardFieldSchema = z.object({
  label: z.string(),
  value: z.string(),
});
export type FeishuCardField = z.infer<typeof FeishuCardFieldSchema>;

export const FeishuInteractiveCardSchema = z.object({
  headerTitle: z.string(),
  headerTemplate: FeishuCardColorSchema,
  subtitle: z.string().optional(),
  markdownContent: z.string(),
  fields: z.array(FeishuCardFieldSchema).default([]),
  footerNote: z.string(),
});
export type FeishuInteractiveCard = z.infer<typeof FeishuInteractiveCardSchema>;

export const IMMessagePayloadSchema = z.object({
  businessId: z.string(),
  businessName: z.string(),
  provider: IMProviderTypeSchema,
  targetName: z.string(),
  webhookUrl: z.string().optional(),
  triggerEvent: IMTriggerEventTypeSchema,
  requirementKeys: z.array(z.string()).default([]),
  releaseVersion: z.string().nullable().default(null),
  card: FeishuInteractiveCardSchema,
});
export type IMMessagePayload = z.infer<typeof IMMessagePayloadSchema>;

export const IMNotificationRecordSchema = IMMessagePayloadSchema.extend({
  id: z.string(),
  deliveryMode: z.enum(['DRY_RUN_RECORDED', 'LIVE_SENT']).default('DRY_RUN_RECORDED'),
  sentAt: z.string(),
});
export type IMNotificationRecord = z.infer<typeof IMNotificationRecordSchema>;

/**
 * Abstract IM Message Sender Interface (Requirement #2:
 * "任选一个 im 形式，定义一个发送消息的接口，可以不具体实现")
 */
export interface IIMNotificationSender {
  readonly provider: z.infer<typeof IMProviderTypeSchema>;
  send(payload: IMMessagePayload): Promise<IMNotificationRecord>;
}
