import { sheets } from "@schema";
import { defineHandler } from "void";
import { db, eq } from "void/db";
import { z } from "zod";
import { sheetContentSchema } from "../../../db/sheet-content";

const params = z.object({ id: z.coerce.number().int().positive() });

export const GET = defineHandler.withValidator({ params })(async (c, { params }) => {
  const [sheet] = await db.select().from(sheets).where(eq(sheets.id, params.id));
  if (!sheet) {
    return c.json({ error: "Sheet not found" }, 404);
  }
  return sheet;
});

export const PUT = defineHandler.withValidator({
  params,
  body: z.object({ content: sheetContentSchema }),
})(async (c, { params, body }) => {
  const [sheet] = await db
    .update(sheets)
    .set({ content: body.content, updatedAt: new Date() })
    .where(eq(sheets.id, params.id))
    .returning();
  if (!sheet) {
    return c.json({ error: "Sheet not found" }, 404);
  }
  return sheet;
});

export const PATCH = defineHandler.withValidator({
  params,
  body: z.object({ title: z.string().trim().min(1).max(200) }),
})(async (c, { params, body }) => {
  const [sheet] = await db
    .update(sheets)
    .set({ title: body.title, updatedAt: new Date() })
    .where(eq(sheets.id, params.id))
    .returning();
  if (!sheet) {
    return c.json({ error: "Sheet not found" }, 404);
  }
  return sheet;
});
