import { z } from "zod";

export const SHEET_ROWS = 100;
export const SHEET_COLUMNS = 26;

export const cellValueSchema = z.union([z.string(), z.number(), z.null()]);

export const sheetContentSchema = z.object({
  cells: z.array(z.array(cellValueSchema)),
});

export type SheetContent = z.infer<typeof sheetContentSchema>;

export function blankSheetContent(): SheetContent {
  return {
    cells: Array.from({ length: SHEET_ROWS }, () =>
      Array.from({ length: SHEET_COLUMNS }, () => null),
    ),
  };
}
