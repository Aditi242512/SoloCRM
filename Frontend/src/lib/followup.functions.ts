import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const MAKE_WEBHOOK_URL =
  "https://hook.eu1.make.com/wg7n4or134mq6jvk4vskhsdbhyr2pc2q";

export const generateFollowupEmail = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      senderName: z.string().default(""),
      clientName: z.string().default(""),
      business: z.string().nullable().optional(),
      notes: z.string().nullable().optional(),
      tags: z.array(z.string()).optional(),
      lastContact: z.string().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    let res: Response;
    try {
      res = await fetch(MAKE_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    } catch (e: any) {
      return { ok: false as const, error: `Network error: ${e?.message || "fetch failed"}` };
    }
    const text = await res.text();
    if (!res.ok) {
      return { ok: false as const, error: `Webhook error ${res.status}: ${text.slice(0, 200)}` };
    }
    let subject = "";
    let body = "";
    try {
      const parsed = JSON.parse(text);
      subject = parsed.subject ?? "";
      body = parsed.body ?? "";
    } catch {
      body = text;
    }
    return { ok: true as const, subject, body };
  });
