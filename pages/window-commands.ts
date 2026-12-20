import { useEffect, useRef } from "react";
import { z } from "zod";
import { SHEET_COLUMNS, SHEET_ROWS, cellValueSchema } from "../db/sheet-content";

const WINDOW_MESSAGE_SOURCE = "mextend";

const pageIdSchema = z.number().int().positive();
const rowSchema = z.number().int().min(0).max(SHEET_ROWS - 1);
const columnSchema = z.number().int().min(0).max(SHEET_COLUMNS - 1);

export const windowCommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("page.change"), id: pageIdSchema }),
  z.object({ type: z.literal("page.create") }),
  z.object({ type: z.literal("page.rename"), id: pageIdSchema, title: z.string().trim().min(1) }),
  z.object({ type: z.literal("page.save") }),
  z.object({ type: z.literal("cell.focus"), row: rowSchema, column: columnSchema }),
  z.object({
    type: z.literal("cell.setValue"),
    row: rowSchema,
    column: columnSchema,
    value: cellValueSchema,
  }),
]);

export type WindowCommand = z.infer<typeof windowCommandSchema>;

export type WindowCommandHandlers = {
  changePage: (id: number) => void;
  createPage: () => void;
  renamePage: (id: number, title: string) => void;
  savePage: () => void;
  focusCell: (row: number, column: number) => void;
  setCellValue: (row: number, column: number, value: z.infer<typeof cellValueSchema>) => void;
};

const windowMessageSchema = z.object({
  source: z.literal(WINDOW_MESSAGE_SOURCE),
  command: windowCommandSchema,
});

export function postWindowCommand(target: Window, command: WindowCommand) {
  target.postMessage({ source: WINDOW_MESSAGE_SOURCE, command }, window.location.origin);
}

function dispatchWindowCommand(handlers: WindowCommandHandlers, command: WindowCommand) {
  switch (command.type) {
    case "page.change":
      return handlers.changePage(command.id);
    case "page.create":
      return handlers.createPage();
    case "page.rename":
      return handlers.renamePage(command.id, command.title);
    case "page.save":
      return handlers.savePage();
    case "cell.focus":
      return handlers.focusCell(command.row, command.column);
    case "cell.setValue":
      return handlers.setCellValue(command.row, command.column, command.value);
  }
}

export function useWindowCommands(handlers: WindowCommandHandlers) {
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) {
        return;
      }
      const message = windowMessageSchema.safeParse(event.data);
      if (message.success) {
        dispatchWindowCommand(handlersRef.current, message.data.command);
      } else if (event.data?.source === WINDOW_MESSAGE_SOURCE) {
        console.error("Invalid window command", message.error);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
}
