import { format, parseISO } from "date-fns";
import { defineField } from "sanity";

const order = {
  name: "order",
  title: "Order",
  type: "document",
  fields: [
    defineField({
      name: "user",
      title: "User",
      type: "reference",
      to: [{ type: "user" }],
      validation: (rule) => rule.required(),
      readOnly: true,
    }),
    defineField({
      name: "item",
      title: "Item",
      type: "reference",
      to: [{ type: "item" }],
      validation: (rule) => rule.required(),
      readOnly: true,
    }),
    defineField({
      name: "status",
      title: "Status",
      type: "string",
      options: {
        list: ["success", "failed", "duplicate"],
        layout: "radio",
        direction: "horizontal",
      },
      validation: (rule) => rule.required(),
      readOnly: true,
    }),
    defineField({
      name: "date",
      title: "Date",
      description: "The date when the order is created",
      type: "datetime",
      readOnly: true,
    }),
    defineField({
      name: "stripeSessionId",
      title: "Stripe Checkout Session ID",
      type: "string",
      readOnly: true,
    }),
    defineField({
      name: "stripePaymentIntentId",
      title: "Stripe Payment Intent ID",
      type: "string",
      readOnly: true,
    }),
    defineField({
      name: "stripePriceId",
      title: "Stripe Price ID",
      type: "string",
      readOnly: true,
    }),
    defineField({
      name: "pricePlan",
      title: "Paid Plan",
      type: "string",
      options: { list: ["pro", "sponsor"] },
      readOnly: true,
    }),
    defineField({
      name: "amountTotal",
      title: "Amount Paid (minor units)",
      type: "number",
      readOnly: true,
    }),
    defineField({
      name: "currency",
      title: "Currency",
      type: "string",
      readOnly: true,
    }),
    defineField({
      name: "duplicateOfId",
      title: "Duplicate Of Order ID",
      type: "string",
      readOnly: true,
    }),
    defineField({
      name: "notificationStatus",
      title: "Notification Status",
      type: "string",
      options: { list: ["pending", "sent", "failed"] },
      readOnly: true,
    }),
    defineField({
      name: "notificationLeaseUntil",
      title: "Notification Dispatch Lease Until",
      type: "datetime",
      readOnly: true,
    }),
    defineField({
      name: "emailSentAt",
      title: "Payment Email Sent At",
      type: "datetime",
      readOnly: true,
    }),
    defineField({
      name: "discordSentAt",
      title: "Discord Notification Sent At",
      type: "datetime",
      readOnly: true,
    }),
    defineField({
      name: "discordSkippedAt",
      title: "Discord Notification Skipped At",
      type: "datetime",
      readOnly: true,
    }),
  ],
  preview: {
    select: {
      name: "item.name",
      media: "item.image",
      date: "_createdAt",
      status: "status",
    },
    prepare({ name, media, date, status }) {
      let title: string;
      if (status === "success") {
        title = `✅ ${name}`;
      } else {
        title = `❌ ${name}`;
      }
      const subtitle = format(parseISO(date), "yyyy/MM/dd");
      return {
        title,
        media,
        subtitle,
      };
    },
  },
};

export default order;
