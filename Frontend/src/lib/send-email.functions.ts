import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GMAIL_WEBHOOK_URL =
  "https://hook.eu1.make.com/z0iji4t4jjzy84phuy21ry346f8a2lrl";

export const sendOutreachEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      recipientEmail: z.string().email(),
      subject: z.string().min(1).max(500),
      body: z.string().min(1).max(50000),
    }).parse(input),
  )
  .handler(async ({ data }) => {
    let res: Response;
    try {
      res = await fetch(GMAIL_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientEmail: data.recipientEmail,
          subject: data.subject,
          body: data.body,
        }),
      });
    } catch (err) {
      console.error("[sendOutreachEmail] webhook fetch failed", err);
      throw new Error("Failed to send email");
    }

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error(
        `[sendOutreachEmail] webhook returned ${res.status}: ${text.slice(0, 300)}`,
      );
      throw new Error("Failed to send email");
    }

    return { ok: true };
  });
