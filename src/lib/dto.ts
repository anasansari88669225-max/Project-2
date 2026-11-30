/**
 * SmartSupport AI - DTO mapping helpers.
 * Prisma rows are never sent to the client raw; dates are serialized
 * to ISO strings and shapes are explicit.
 */

import type {
  Business,
  BusinessSettings,
  Conversation,
  FAQ,
  KnowledgeArticle,
  Message,
  SupportRequest,
} from "@prisma/client";

export interface ConversationDTO {
  id: string;
  businessId: string;
  customerName: string | null;
  customerEmail: string | null;
  status: "open" | "pending" | "resolved";
  handoffRequested: boolean;
  handoffStatus: string | null;
  createdAt: string;
  lastActivityAt: string;
  messageCount?: number;
  lastMessagePreview?: string | null;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  role: "customer" | "bot" | "system" | "agent";
  content: string;
  source: string | null;
  createdAt: string;
}

export interface FAQDTO {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ArticleDTO {
  id: string;
  title: string;
  content: string;
  category: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupportRequestDTO {
  id: string;
  conversationId: string;
  businessId: string;
  reason: string | null;
  status: "pending" | "acknowledged" | "resolved";
  createdAt: string;
  updatedAt: string;
  conversation?: {
    customerName: string | null;
    customerEmail: string | null;
    status: string;
    lastActivityAt: string;
  };
}

export interface BusinessSettingsDTO {
  welcomeMessage: string | null;
  businessHours: string | null;
  shippingPolicy: string | null;
  returnPolicy: string | null;
  pricingInfo: string | null;
  customInstructions: string | null;
}

export interface BusinessDTO {
  id: string;
  name: string;
  description: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  timezone: string;
  settings: BusinessSettingsDTO | null;
}

function conversationStatus(value: string): ConversationDTO["status"] {
  return value === "pending" || value === "resolved" ? value : "open";
}

export function toConversationDTO(
  conversation: Conversation,
  extras?: { messageCount?: number; lastMessagePreview?: string | null }
): ConversationDTO {
  return {
    id: conversation.id,
    businessId: conversation.businessId,
    customerName: conversation.customerName,
    customerEmail: conversation.customerEmail,
    status: conversationStatus(conversation.status),
    handoffRequested: conversation.handoffRequested,
    handoffStatus: conversation.handoffStatus,
    createdAt: conversation.createdAt.toISOString(),
    lastActivityAt: conversation.lastActivityAt.toISOString(),
    ...extras,
  };
}

export function toMessageDTO(message: Message): MessageDTO {
  return {
    id: message.id,
    conversationId: message.conversationId,
    role: message.role as MessageDTO["role"],
    content: message.content,
    source: message.source,
    createdAt: message.createdAt.toISOString(),
  };
}

export function toFaqDTO(faq: FAQ): FAQDTO {
  return {
    id: faq.id,
    question: faq.question,
    answer: faq.answer,
    category: faq.category,
    sortOrder: faq.sortOrder,
    createdAt: faq.createdAt.toISOString(),
    updatedAt: faq.updatedAt.toISOString(),
  };
}

export function toArticleDTO(article: KnowledgeArticle): ArticleDTO {
  return {
    id: article.id,
    title: article.title,
    content: article.content,
    category: article.category,
    createdAt: article.createdAt.toISOString(),
    updatedAt: article.updatedAt.toISOString(),
  };
}

export function toSupportRequestDTO(
  request: SupportRequest,
  conversation?: Conversation | null
): SupportRequestDTO {
  return {
    id: request.id,
    conversationId: request.conversationId,
    businessId: request.businessId,
    reason: request.reason,
    status: (request.status === "acknowledged" || request.status === "resolved"
      ? request.status
      : "pending") as SupportRequestDTO["status"],
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
    conversation: conversation
      ? {
          customerName: conversation.customerName,
          customerEmail: conversation.customerEmail,
          status: conversation.status,
          lastActivityAt: conversation.lastActivityAt.toISOString(),
        }
      : undefined,
  };
}

export function toBusinessDTO(
  business: Business & { settings: BusinessSettings | null }
): BusinessDTO {
  return {
    id: business.id,
    name: business.name,
    description: business.description,
    email: business.email,
    phone: business.phone,
    address: business.address,
    timezone: business.timezone,
    settings: business.settings
      ? {
          welcomeMessage: business.settings.welcomeMessage,
          businessHours: business.settings.businessHours,
          shippingPolicy: business.settings.shippingPolicy,
          returnPolicy: business.settings.returnPolicy,
          pricingInfo: business.settings.pricingInfo,
          customInstructions: business.settings.customInstructions,
        }
      : null,
  };
}
