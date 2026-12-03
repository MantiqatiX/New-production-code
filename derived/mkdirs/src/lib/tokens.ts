import { getPasswordResetTokenByEmail } from "@/data/password-reset-token";
import { getVerificationTokenByEmail } from "@/data/verification-token";
import { hashOneTimeToken } from "@/lib/token-security";
import { normalizeAccountEmail } from "@/lib/identity-security";
import { sanityClient } from "@/sanity/lib/client";
import { uuid } from "@sanity/uuid";

export const generateVerificationToken = async (email: string) => {
  email = normalizeAccountEmail(email);
  const token = `token.${uuid()}`;

  // expires in 1 hour
  const expires = new Date(new Date().getTime() + 3600 * 1000).toISOString();

  const existingToken = await getVerificationTokenByEmail(email);
  if (existingToken) {
    await sanityClient.delete(existingToken._id);
  }

  const verificationToken = await sanityClient.create({
    _type: "verificationToken",
    identifier: email,
    tokenHash: hashOneTimeToken(token),
    expires,
  });

  // Expose the clear token only to the calling email sender; it is never
  // persisted in the Sanity document.
  return { ...verificationToken, token };
};

export const generatePasswordResetToken = async (email: string) => {
  email = normalizeAccountEmail(email);
  const token = `token.${uuid()}`;

  // expires in 1 hour
  const expires = new Date(new Date().getTime() + 3600 * 1000).toISOString();

  const existingToken = await getPasswordResetTokenByEmail(email);
  if (existingToken) {
    await sanityClient.delete(existingToken._id);
  }

  const passwordResetToken = await sanityClient.create({
    _type: "passwordResetToken",
    identifier: email,
    tokenHash: hashOneTimeToken(token),
    expires,
  });

  // Expose the clear token only to the calling email sender; it is never
  // persisted in the Sanity document.
  return { ...passwordResetToken, token };
};
