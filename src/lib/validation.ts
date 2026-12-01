/**
 * SmartSupport AI - server-side request validation (Zod).
 * Every API route validates its input through these schemas before
 * touching the database.
 */

import { z } from "zod";

const optionalEmail = z
  .string()
  .trim()
  .email("Enter a valid email address")
  .max(120)
  .optional()
  .or(z.literal(""));

export const adminLoginSchema = z.object({
  password: z.string().min(1, "Password is required").max(200),
});

export const createConversationSchema = z.object({
  customerName: z.string().trim().max(80).optional().or(z.literal("")),
  customerEmail: optionalEmail,
});

export const sendMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Message cannot be empty")
    .max(2000, "Message is too long (2000 characters max)"),
});

export const handoffSchema = z.object({
  customerName: z.string().trim().max(80).optional().or(z.literal("")),
  customerEmail: optionalEmail,
  reason: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const conversationStatusSchema = z.object({
  status: z.enum(["open", "pending", "resolved"], {
    message: "Status must be open, pending, or resolved",
  }),
});

export const supportRequestStatusSchema = z.object({
  status: z.enum(["pending", "acknowledged", "resolved"], {
    message: "Status must be pending, acknowledged, or resolved",
  }),
});

export const faqSchema = z.object({
  question: z.string().trim().min(3, "Question is too short").max(300),
  answer: z.string().trim().min(1, "Answer cannot be empty").max(4000),
  category: z.string().trim().max(60).optional().or(z.literal("")),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

export const knowledgeArticleSchema = z.object({
  title: z.string().trim().min(3, "Title is too short").max(200),
  content: z.string().trim().min(1, "Content cannot be empty").max(20000),
  category: z.string().trim().max(60).optional().or(z.literal("")),
});

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal(""));

export const businessUpdateSchema = z.object({
  name: z.string().trim().min(2, "Business name is too short").max(120),
  description: optionalText(2000),
  email: optionalEmail,
  phone: optionalText(40),
  address: optionalText(300),
  timezone: optionalText(60),
  settings: z
    .object({
      welcomeMessage: optionalText(1000),
      businessHours: optionalText(4000), // JSON schedule, validated separately
      shippingPolicy: optionalText(8000),
      returnPolicy: optionalText(8000),
      pricingInfo: optionalText(8000),
      customInstructions: optionalText(8000),
    })
    .optional(),
});
