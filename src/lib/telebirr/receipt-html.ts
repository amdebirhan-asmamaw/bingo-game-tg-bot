import { parse, type HTMLElement } from "node-html-parser";
import type { ReceiptTable } from "@/features/wallet/domain/telebirr-receipt";

function cellText(element: HTMLElement): string {
  return element.text.replace(/\s+/g, " ").trim();
}

/** Rows that belong directly to `table` (not to a nested table). */
function directRows(table: HTMLElement): HTMLElement[] {
  return table.querySelectorAll("tr").filter((row) => row.closest("table") === table);
}

/** Converts receipt HTML into the table model used by `extractTelebirrReceipt`. */
export function parseReceiptHtml(html: string): { tables: ReceiptTable[]; bodyText: string } {
  const root = parse(html, { blockTextElements: { script: false, style: false } });
  const tables = root.querySelectorAll("table").map((table) =>
    directRows(table).map((row) =>
      row.childNodes
        .filter(
          (node): node is HTMLElement =>
            "tagName" in node &&
            typeof (node as HTMLElement).tagName === "string" &&
            ["TD", "TH"].includes((node as HTMLElement).tagName.toUpperCase()),
        )
        .map(cellText),
    ),
  );
  const body = root.querySelector("body") ?? root;
  return { tables, bodyText: body.text };
}
