/**
 * Send a purchase notification to Discord.
 *
 * Returns "skipped" when the optional integration is not configured. Network
 * and HTTP failures are thrown so the caller can retain a pending state and
 * allow the signed Stripe webhook to retry.
 */
export async function sendMessageToDiscord(
  sessionId: string,
  customerId: string,
  userName: string,
  amount: number,
  notificationType: "purchase" | "duplicate-payment" = "purchase",
): Promise<"sent" | "skipped"> {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) {
    console.info("DISCORD_WEBHOOK_URL is not set; Discord notification skipped");
    return "skipped";
  }

  const message = {
    username: "MkDirs Bot",
    avatar_url: "https://mkdirs.com/logo.png",
    embeds: [
      {
        title: notificationType === "duplicate-payment"
          ? "Duplicate Payment — Manual Review Required"
          : "New Purchase",
        color: notificationType === "duplicate-payment" ? 0xff9800 : 0x4caf50,
        fields: [
          { name: "Username", value: userName, inline: true },
          { name: "Amount", value: `$${amount.toFixed(2)}`, inline: true },
          { name: "Customer ID", value: `\`${customerId}\``, inline: false },
          { name: "Session ID", value: `\`${sessionId}\``, inline: false },
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  };

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message),
  });

  if (!response.ok) {
    throw new Error(`Discord webhook returned HTTP ${response.status}`);
  }

  return "sent";
}
