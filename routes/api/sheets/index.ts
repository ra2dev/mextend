import { sheets } from "@schema";
import { defineHandler } from "void";
import { asc, db } from "void/db";
import { createInsertSchema } from "void/drizzle-zod";
import { blankSheetContent } from "../../../db/sheet-content";

export const GET = defineHandler(async () => {
  return db.select({ id: sheets.id, title: sheets.title }).from(sheets).orderBy(asc(sheets.id));
});

export const POST = defineHandler.withValidator({
  body: createInsertSchema(sheets, { title: (schema) => schema.trim().min(1).max(200) }).pick({
    title: true,
  }),
})(async (_c, { body }) => {
  const [created] = await db
    .insert(sheets)
    .values({ title: body.title, content: blankSheetContent() })
    .returning();
  return created;
});
