/**
 * SmartSupport AI - default business bootstrap.
 *
 * The app is multi-business-ready (every domain model carries a
 * businessId). For this local single-business deployment, the first
 * business is created on demand with editable starter content so the
 * dashboard, widget and AI context have real data to work with.
 * Everything below is stored in the database and fully editable from
 * the admin Business Settings, FAQ and Knowledge Base screens.
 */

import { db } from "@/lib/db";

export const DEFAULT_BUSINESS_SLUG = "aurora-home-goods";

const DEFAULT_HOURS = JSON.stringify([
  { day: "Monday", hours: "9:00 - 18:00" },
  { day: "Tuesday", hours: "9:00 - 18:00" },
  { day: "Wednesday", hours: "9:00 - 18:00" },
  { day: "Thursday", hours: "9:00 - 18:00" },
  { day: "Friday", hours: "9:00 - 18:00" },
  { day: "Saturday", hours: "10:00 - 16:00" },
  { day: "Sunday", hours: "Closed" },
]);

const DEFAULT_FAQS: { question: string; answer: string; category: string; sortOrder: number }[] = [
  {
    question: "What are your business hours?",
    answer:
      "We are available Monday to Friday from 9:00 to 18:00, and Saturdays from 10:00 to 16:00. We are closed on Sundays.",
    category: "General",
    sortOrder: 1,
  },
  {
    question: "How long does shipping take?",
    answer:
      "Standard delivery takes 3-5 business days. Express delivery arrives in 1-2 business days. Orders placed before 14:00 ship the same day.",
    category: "Shipping",
    sortOrder: 2,
  },
  {
    question: "What is your return policy?",
    answer:
      "You can return any item within 30 days of delivery for a full refund, as long as it is unused and in its original packaging. Sale items are final sale and cannot be returned.",
    category: "Returns",
    sortOrder: 3,
  },
  {
    question: "How can I track my order?",
    answer:
      "Once your order ships we email you a tracking number. If you have an account you can also see live order status under My Orders.",
    category: "Orders",
    sortOrder: 4,
  },
  {
    question: "Which payment methods do you accept?",
    answer:
      "We accept Visa, Mastercard, American Express, and PayPal. Payment is charged only when your order ships.",
    category: "Payments",
    sortOrder: 5,
  },
];

const DEFAULT_ARTICLES: { title: string; content: string; category: string }[] = [
  {
    title: "Shipping details",
    category: "Shipping",
    content:
      "Standard shipping is free for orders over $50 and costs $4.90 below that. Express shipping is a flat $12. We currently ship to addresses in the United States and Canada only. Standard delivery takes 3-5 business days; express delivery takes 1-2 business days.",
  },
  {
    title: "Returns and exchanges",
    category: "Returns",
    content:
      "Items can be returned within 30 days of delivery for a full refund, provided they are unused and in original packaging. To start a return, contact our team with your order number. Refunds are issued to the original payment method within 5 business days of us receiving the return. Sale items are final sale.",
  },
  {
    title: "Caring for linen products",
    category: "Products",
    content:
      "Wash linen items at 30 degrees with mild detergent, avoid bleach, and air dry or tumble dry on low. Iron on medium heat while slightly damp for the best finish.",
  },
];

/** Get the default business, creating it with starter content on first run. */
export async function getOrCreateDefaultBusiness() {
  const existing = await db.business.findFirst({
    where: { slug: DEFAULT_BUSINESS_SLUG },
    include: { settings: true },
  });
  if (existing) return existing;

  const business = await db.business.create({
    data: {
      name: "Aurora Home Goods",
      slug: DEFAULT_BUSINESS_SLUG,
      description:
        "A family-run online store for thoughtfully made home textiles, ceramics, and small-batch homeware. We focus on natural materials, honest pricing, and friendly human support.",
      email: "support@aurorahomegoods.example",
      phone: "+1 (555) 014-2040",
      address: "214 Linden Street, Portland, OR",
      timezone: "America/Los_Angeles",
      settings: {
        create: {
          welcomeMessage:
            "Hi there! I am the Aurora Home Goods assistant. Ask me about shipping, returns, our products, or anything else - I am happy to help.",
          businessHours: DEFAULT_HOURS,
          shippingPolicy:
            "Free standard shipping on orders over $50 ($4.90 below). Express shipping is a flat $12. Standard delivery 3-5 business days, express 1-2 business days. Orders placed before 14:00 ship the same day. We ship to the US and Canada only.",
          returnPolicy:
            "30-day returns on unused items in original packaging for a full refund. Refunds are processed within 5 business days of receiving the return. Sale items are final sale.",
          pricingInfo:
            "Textiles range from $18 (napkins) to $240 (queen duvet sets). Ceramics range from $24 (mugs) to $96 (serving bowls). Prices include taxes; shipping is charged separately.",
          customInstructions:
            "Keep a warm, friendly, down-to-earth tone. Prefer short answers. If a customer mentions a damaged or wrong item, apologize sincerely and recommend human support immediately.",
        },
      },
      faqs: {
        create: DEFAULT_FAQS,
      },
      articles: {
        create: DEFAULT_ARTICLES,
      },
    },
    include: { settings: true },
  });

  return business;
}
