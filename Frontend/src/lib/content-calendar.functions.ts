import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Same webhook as email draft generation — not the Gmail send webhook. */
const MAKE_WEBHOOK_URL =
  "https://hook.eu1.make.com/wg7n4or134mq6jvk4vskhsdbhyr2pc2q";

const contentItemSchema = z.object({
  date: z.string(),
  platform: z.string(),
  title: z.string(),
  content: z.string(),
});

export type ContentCalendarItem = z.infer<typeof contentItemSchema>;

export const generateContentCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        business: z.string().min(1).max(200),
        industry: z.string().min(1).max(200),
        audience: z.string().min(1).max(500),
        goal: z.string().min(1).max(500),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const payload = {
      type: "content_calendar",
      business: data.business,
      industry: data.industry,
      audience: data.audience,
      goal: data.goal,
    };

    let res: Response;
    try {
      res = await fetch(MAKE_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.error("[generateContentCalendar] webhook fetch failed", err);
      throw new Error("Failed to generate content calendar");
    }

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error(
        `[generateContentCalendar] webhook returned ${res.status}: ${text.slice(0, 300)}`,
      );
      throw new Error("Failed to generate content calendar");
    }

    const raw = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("Invalid response from content calendar generator");
    }

    let items: ContentCalendarItem[];
    if (Array.isArray(parsed)) {
      items = z.array(contentItemSchema).parse(parsed);
    } else if (
      parsed &&
      typeof parsed === "object" &&
      "items" in parsed &&
      Array.isArray((parsed as { items: unknown }).items)
    ) {
      items = z.array(contentItemSchema).parse((parsed as { items: unknown }).items);
    } else {
      throw new Error("Unexpected response format from content calendar generator");
    }

    if (items.length === 0) {
      throw new Error("No content items returned");
    }

    return { items };
  });
