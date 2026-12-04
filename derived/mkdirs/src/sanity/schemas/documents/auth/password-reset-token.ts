import { defineField } from "sanity";

const passwordResetToken = {
  name: "passwordResetToken",
  title: "PasswordReset Token",
  type: "document",
  fields: [
    defineField({
      name: "identifier",
      title: "Identifier",
      type: "string",
      readOnly: true,
    }),
    defineField({
      name: "token",
      title: "Legacy Plaintext Token (migration only)",
      description: "Deprecated. New one-time tokens store only tokenHash. Remove legacy values with the token migration script.",
      type: "string",
      readOnly: true,
      hidden: true,
    }),
    defineField({
      name: "tokenHash",
      title: "One-Time Token Hash",
      type: "string",
      validation: (rule) => rule.required(),
      readOnly: true,
      hidden: true,
    }),
    defineField({
      name: "expires",
      title: "Token Expiry",
      type: "datetime",
      validation: (rule) => rule.required(),
      readOnly: true,
    }),
    defineField({
      name: "consumedAt",
      title: "Consumed At",
      type: "datetime",
      readOnly: true,
      hidden: true,
    }),
  ],
  preview: {
    select: {
      title: "token",
    },
  },
};

export default passwordResetToken;
