import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { StatementError, type StatementCell, type StatementLine } from "./statement";

const maxPages = 120;

function groupLines(items: Array<StatementCell & { y: number }>): StatementLine[] {
  const lines: Array<{ y: number; cells: StatementLine }> = [];
  for (const { text, x, width, y } of items.sort((a, b) => b.y - a.y || a.x - b.x)) {
    const previous = lines.at(-1);
    if (previous && Math.abs(previous.y - y) <= 2.2) previous.cells.push({ text, x, width });
    else lines.push({ y, cells: [{ text, x, width }] });
  }
  return lines.map(({ cells }) => cells.sort((a, b) => a.x - b.x));
}

export async function statementLines(data: Uint8Array, password?: string): Promise<StatementLine[]> {
  const task = getDocument({ data, password, useWasm: false });
  try {
    const document = await task.promise;
    if (document.numPages > maxPages) throw new StatementError(`Choose a PDF with ${maxPages} pages or fewer.`);

    const lines: StatementLine[] = [];
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number);
      const contents = await page.getTextContent();
      const items = contents.items.flatMap((item) => {
        if (!("str" in item) || !item.str.trim()) return [];
        const [x, y] = item.transform.slice(4);
        // A long gap in a single text item can be a boundary between table cells.
        return [...item.str.matchAll(/\S.*?(?= {3,}|$)/g)].map((part) => ({
          text: part[0].trim(),
          x: x + item.width * part.index / item.str.length,
          width: item.width * part[0].length / item.str.length,
          y,
        }));
      });
      lines.push(...groupLines(items));
      page.cleanup();
    }
    if (!lines.length) throw new StatementError("This PDF has no selectable text. Choose a text-based statement from your bank.");
    return lines;
  } catch (error) {
    if (error instanceof StatementError) throw error;
    if (error instanceof Error && error.name === "PasswordException") {
      throw new StatementError(password ? "The PDF password was incorrect." : "This statement needs its PDF password.");
    }
    throw new StatementError("Couldn’t read this PDF. Check that it opens as a bank statement.");
  } finally {
    await task.destroy();
  }
}
