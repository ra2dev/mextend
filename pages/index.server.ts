import { defineHandler } from "void";
import type { InferProps } from "void";
import { db, asc } from "void/db";
import { sheets } from "@schema";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(async () => {
  const rows = await db
    .select({ id: sheets.id, title: sheets.title })
    .from(sheets)
    .orderBy(asc(sheets.id));
  return { sheets: rows };
});
