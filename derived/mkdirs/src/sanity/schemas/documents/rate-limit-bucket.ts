import { defineField, defineType } from "sanity";

export default defineType({
  name: "rateLimitBucket",
  title: "Rate Limit Bucket",
  type: "document",
  description: "Internal hashed rate-limit counters. Managed only by server actions.",
  fields: [
    defineField({
      name: "scope",
      type: "string",
      readOnly: true,
      hidden: true,
    }),
    defineField({
      name: "subjectHash",
      type: "string",
      readOnly: true,
      hidden: true,
    }),
    defineField({
      name: "windowStart",
      type: "datetime",
      readOnly: true,
      hidden: true,
    }),
    defineField({
      name: "expiresAt",
      type: "datetime",
      readOnly: true,
      hidden: true,
    }),
    defineField({
      name: "count",
      type: "number",
      readOnly: true,
      hidden: true,
      validation: (rule) => rule.integer().min(0).required(),
    }),
  ],
});
