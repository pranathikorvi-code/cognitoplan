/**
 * Client-side text extraction for note uploads.
 * .txt / .md via FileReader; .pdf via pdfjs-dist (runs fully in-browser).
 * Hard caps keep localStorage notes within schema limits.
 */

export const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_EXTRACTED_CHARS = 45_000; // under the 50k note limit

const TEXT_EXT = /\.(txt|md|markdown|text)$/i;
const PDF_EXT = /\.pdf$/i;

export class FileExtractError extends Error {}

export function isAcceptedFile(name: string): boolean {
  return TEXT_EXT.test(name) || PDF_EXT.test(name);
}

async function extractPdf(file: File): Promise<string> {
  // Lazy-load pdfjs only when a PDF is actually uploaded.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const workerUrl = (
    await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")
  ).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const data = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data }).promise;
  const parts: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const line = content.items
      .map((it) => ("str" in it ? it.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (line) parts.push(line);
    page.cleanup();
  }
  await doc.destroy();
  return parts.join("\n\n");
}

export async function extractText(file: File): Promise<string> {
  if (file.size === 0) throw new FileExtractError("File is empty.");
  if (file.size > MAX_FILE_BYTES)
    throw new FileExtractError("File too large — maximum is 15 MB.");
  if (!isAcceptedFile(file.name))
    throw new FileExtractError("Unsupported file — use .txt, .md, or .pdf.");

  let text: string;
  if (PDF_EXT.test(file.name)) {
    try {
      text = await extractPdf(file);
    } catch {
      throw new FileExtractError(
        "Couldn't read this PDF — it may be scanned images or corrupted. Try a text-based PDF or .txt/.md."
      );
    }
  } else {
    text = await file.text();
  }

  const trimmed = text.replace(/\0/g, "").trim();
  if (!trimmed) throw new FileExtractError("No readable text found in file.");
  return trimmed.slice(0, MAX_EXTRACTED_CHARS);
}
