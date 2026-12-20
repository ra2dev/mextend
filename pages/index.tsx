import { useCallback, useEffect, useRef, useState } from "react";
import Spreadsheet from "react-spreadsheet";
import type { CellBase, Matrix, SpreadsheetRef } from "react-spreadsheet";
import { fetch } from "void/client";
import { sheetContentSchema } from "../db/sheet-content";
import type { SheetContent } from "../db/sheet-content";
import type { Props } from "./index.server";
import { useWindowCommands } from "./window-commands";
import "./style.css";

const NEW_SHEET_TITLE = "Untitled spreadsheet";
const AUTOSAVE_DELAY_MS = 800;

type SheetTab = Props["sheets"][number];
type Cell = CellBase<string | number | null>;
type Grid = Matrix<Cell>;
type SaveStatus = "saved" | "unsaved" | "saving" | "error";

function toGrid(content: SheetContent): Grid {
  return content.cells.map((row) => row.map((value) => ({ value })));
}

function toCells(grid: Grid): SheetContent["cells"] {
  return grid.map((row) => row.map((cell) => cell?.value ?? null));
}

export default function HomePage({ sheets: initialSheets }: Props) {
  const [sheets, setSheets] = useState<Array<SheetTab>>(initialSheets);
  const [activeId, setActiveId] = useState<number | null>(initialSheets[0]?.id ?? null);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [grid, setGrid] = useState<Grid>([]);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [error, setError] = useState<string | null>(null);
  const gridRef = useRef<Grid>([]);
  const spreadsheetRef = useRef<SpreadsheetRef>(null);

  const report = useCallback((task: Promise<unknown>) => {
    void task.catch((error_: unknown) => setError(String(error_)));
  }, []);

  useEffect(() => {
    gridRef.current = grid;
  }, [grid]);

  useEffect(() => {
    if (activeId === null) {
      return;
    }

    let cancelled = false;
    report(
      (async () => {
        const sheet = await fetch("/api/sheets/[id]", { params: { id: String(activeId) } });
        if (cancelled) {
          return;
        }
        const loaded = toGrid(sheetContentSchema.parse(sheet.content));
        gridRef.current = loaded;
        setGrid(loaded);
        setStatus("saved");
        setError(null);
      })(),
    );

    return () => {
      cancelled = true;
    };
  }, [activeId, report]);

  const save = useCallback(async (id: number, snapshot: Grid) => {
    setStatus("saving");
    try {
      await fetch("/api/sheets/[id]", {
        method: "PUT",
        params: { id: String(id) },
        body: { content: { cells: toCells(snapshot) } },
      });
      setError(null);
      if (gridRef.current === snapshot) {
        setStatus("saved");
      }
      return true;
    } catch (error_: unknown) {
      setStatus("error");
      setError(String(error_));
      return false;
    }
  }, []);

  useEffect(() => {
    if (status !== "unsaved" || activeId === null) {
      return;
    }
    const timer = setTimeout(() => report(save(activeId, grid)), AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [status, grid, activeId, save, report]);

  const openSheet = async (id: number) => {
    if (id === activeId) {
      return;
    }
    if (status === "unsaved" && activeId !== null && !(await save(activeId, gridRef.current))) {
      return;
    }
    setActiveId(id);
  };

  const createSheet = async () => {
    if (status === "unsaved" && activeId !== null && !(await save(activeId, gridRef.current))) {
      return;
    }
    const created = await fetch("/api/sheets", {
      method: "POST",
      body: { title: NEW_SHEET_TITLE },
    });
    setSheets((previous) => [...previous, { id: created.id, title: created.title }]);
    setActiveId(created.id);
  };

  const finishRename = async (id: number, value: string) => {
    setRenamingId(null);
    const title = value.trim();
    const current = sheets.find((sheet) => sheet.id === id);
    if (!title || !current || title === current.title) {
      return;
    }
    const updated = await fetch("/api/sheets/[id]", {
      method: "PATCH",
      params: { id: String(id) },
      body: { title },
    });
    setSheets((previous) =>
      previous.map((sheet) => (sheet.id === id ? { id, title: updated.title } : sheet)),
    );
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "s" &&
        activeId !== null
      ) {
        event.preventDefault();
        report(save(activeId, gridRef.current));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeId, save, report]);

  const setCellValue = (row: number, column: number, value: string | number | null) => {
    setGrid((previous) =>
      previous.map((cells, rowIndex) =>
        rowIndex !== row
          ? cells
          : cells.map((cell, columnIndex) => (columnIndex === column ? { ...cell, value } : cell)),
      ),
    );
    setStatus("unsaved");
  };

  useWindowCommands({
    changePage: (id) => report(openSheet(id)),
    createPage: () => report(createSheet()),
    renamePage: (id, title) => report(finishRename(id, title)),
    savePage: () => {
      if (activeId !== null) {
        report(save(activeId, gridRef.current));
      }
    },
    focusCell: (row, column) => spreadsheetRef.current?.activate({ row, column }),
    setCellValue,
  });

  const activeSheet = sheets.find((sheet) => sheet.id === activeId);

  return (
    <div className="app">
      <header className="navbar">
        <DocIcon size={20} />
        <span className="doc-title">{activeSheet?.title ?? "Spreadsheets"}</span>
        <span className={`status status-${status}`} role="status">
          {statusText(status)}
        </span>
        {error && (
          <span className="error" role="alert">
            {error}
          </span>
        )}
      </header>

      <aside className="sidebar">
        <div className="sidebar-header">
          <span>Pages</span>
          <button
            type="button"
            className="icon-button"
            aria-label="New spreadsheet"
            title="New spreadsheet"
            onClick={() => report(createSheet())}
          >
            <PlusIcon />
          </button>
        </div>
        <nav className="page-list" aria-label="Pages">
          {sheets.map((sheet) =>
            renamingId === sheet.id ? (
              <input
                key={sheet.id}
                className="rename-input"
                aria-label="Page name"
                defaultValue={sheet.title}
                autoFocus
                onBlur={(event) => report(finishRename(sheet.id, event.currentTarget.value))}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                  if (event.key === "Escape") {
                    event.currentTarget.value = sheet.title;
                    event.currentTarget.blur();
                  }
                }}
              />
            ) : (
              <button
                key={sheet.id}
                type="button"
                className="page-link"
                aria-current={sheet.id === activeId ? "page" : undefined}
                onClick={() => report(openSheet(sheet.id))}
                onDoubleClick={() => setRenamingId(sheet.id)}
              >
                <DocIcon />
                {sheet.title}
              </button>
            ),
          )}
        </nav>
      </aside>

      <main className="grid-area">
        {activeId === null ? (
          <div className="empty-state">
            <p>No spreadsheets yet.</p>
            <button type="button" className="primary-button" onClick={() => report(createSheet())}>
              Create a spreadsheet
            </button>
          </div>
        ) : (
          <Spreadsheet
            ref={spreadsheetRef}
            data={grid}
            onChange={(next) => {
              setGrid(next);
              setStatus("unsaved");
            }}
          />
        )}
      </main>
    </div>
  );
}

function statusText(status: SaveStatus) {
  switch (status) {
    case "saved":
      return "All changes saved";
    case "unsaved":
      return "Unsaved changes";
    case "saving":
      return "Saving…";
    case "error":
      return "Not saved — press Ctrl+S to retry";
  }
}

function DocIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

