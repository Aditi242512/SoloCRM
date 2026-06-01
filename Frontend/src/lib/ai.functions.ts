import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const MAKE_WEBHOOK_URL =
  "https://hook.eu1.make.com/wg7n4or134mq6jvk4vskhsdbhyr2pc2q";

export const generateOutreachEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      clientName: z.string().min(1).max(200),
      business: z.string().max(200).optional().nullable(),
      notes: z.string().max(4000).optional().nullable(),
      tags: z.array(z.string().max(60)).max(20).optional(),
      lastContact: z.string().optional().nullable(),
      instructions: z.string().max(5000).optional().nullable(),
      goal: z.string().max(500).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const claims = context.claims as Record<string, any>;
    const senderName =
      claims?.user_metadata?.full_name ||
      claims?.user_metadata?.name ||
      claims?.email ||
      "";

    const payload = {
      type: "outreach",
      senderName,
      clientName: data.clientName,
      business: data.business ?? null,
      notes: data.notes ?? null,
      tags: data.tags ?? [],
      lastContact: data.lastContact ?? null,
      instructions: data.instructions ?? null,
    };

    let res: Response;
    try {
      res = await fetch(MAKE_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.error("[generateOutreachEmail] webhook fetch failed", err);
      throw new Error("Failed to generate follow-up email");
    }

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error(
        `[generateOutreachEmail] webhook returned ${res.status}: ${text.slice(0, 300)}`,
      );
      throw new Error("Failed to generate follow-up email");
    }

    const raw = await res.text();
    let parsed: { subject?: string; body?: string } = {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = { subject: "", body: raw };
    }

    return {
      subject: parsed.subject ?? "",
      body: parsed.body ?? "",
    };
  });
