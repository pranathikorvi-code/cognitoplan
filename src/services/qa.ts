/**
 * Offline Q&A over the notes vault: TF-IDF-style retrieval returns the
 * most relevant note sentences as a cited answer. No LLM required.
 */
import type { StudyNote, Topic } from "./schema";
import { splitSentences, summarize } from "./summarizer";

export interface Citation {
  noteId: string;
  topicTitle: string;
  snippet: string;
}

export interface QAResult {
  text: string;
  citations: Citation[];
}

const STOP = new Set(
  "the,a,an,and,or,but,of,to,in,on,for,with,by,at,from,as,is,are,was,were," +
    "be,been,it,its,this,that,these,those,you,your,we,our,they,their,can," +
    "will,would,should,could,not,no,do,does,did,have,has,had,if,then,than"
    .split(",")
);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

export function answerQuestion(
  question: string,
  notes: StudyNote[],
  topics: Topic[]
): QAResult {
  if (notes.length === 0) {
    return {
      text: "Your notes vault is empty. Add notes to a topic first — I can only answer from what you've saved.",
      citations: [],
    };
  }

  const topicTitle = new Map(topics.map((t) => [t.id, t.title]));
  const qTerms = [...new Set(tokenize(question))];
  if (qTerms.length === 0) {
    return {
      text: "Could you rephrase? I couldn't extract any meaningful terms from that question.",
      citations: [],
    };
  }

  // Corpus: every sentence of every note, with document frequency for IDF.
  interface Sent {
    note: StudyNote;
    text: string;
    terms: Set<string>;
  }
  const sentences: Sent[] = [];
  const df = new Map<string, number>();
  for (const n of notes) {
    for (const s of splitSentences(n.text)) {
      const terms = new Set(tokenize(s));
      sentences.push({ note: n, text: s, terms });
      for (const t of terms) df.set(t, (df.get(t) ?? 0) + 1);
    }
  }
  if (sentences.length === 0) {
    return {
      text: "Your notes don't contain enough sentence structure to search yet — try adding more detail.",
      citations: [],
    };
  }

  const N = sentences.length;
  const scored = sentences
    .map((s) => {
      let score = 0;
      for (const qt of qTerms) {
        if (s.terms.has(qt)) {
          score += Math.log(1 + N / (1 + (df.get(qt) ?? 0)));
        }
      }
      return { ...s, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (scored.length === 0) {
    // No term overlap — fall back to the most recent note's summary.
    const latest = [...notes].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    )[0];
    const bullets = summarize(latest.text, 3);
    return {
      text: `I couldn't find a direct match in your notes. Most recent note on "${
        topicTitle.get(latest.topicId) ?? "this topic"
      }" says:\n${bullets.map((b) => `• ${b}`).join("\n")}`,
      citations: [
        {
          noteId: latest.id,
          topicTitle: topicTitle.get(latest.topicId) ?? "Note",
          snippet: bullets[0] ?? latest.text.slice(0, 120),
        },
      ],
    };
  }

  const text = scored
    .map(
      (s, i) =>
        `${i + 1}. ${s.text.replace(/[.!?]+$/, "")} — *${
          topicTitle.get(s.note.topicId) ?? "notes"
        }*`
    )
    .join("\n");

  return {
    text: `From your notes:\n${text}`,
    citations: scored.map((s) => ({
      noteId: s.note.id,
      topicTitle: topicTitle.get(s.note.topicId) ?? "Note",
      snippet: s.text.slice(0, 140),
    })),
  };
}
