/**
 * Offline extractive summarizer + flashcard maker.
 * Pure functions — no React, no network. Works on any plain text.
 */

const STOPWORDS = new Set(
  (
    "the,a,an,and,or,but,of,to,in,on,for,with,by,at,from,as,is,are,was,were," +
    "be,been,it,its,this,that,these,those,you,your,we,our,they,their,can," +
    "will,would,should,could,not,no,do,does,did,have,has,had,if,then,than," +
    "so,such,into,about,over,after,before,between,each,other,more,most," +
    "some,any,all,both,very,just,also,when,what,which,who,how,why,there," +
    "their,them,his,her,she,him,been,being,may,might,must,shall"
  ).split(",")
);

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 25 && /[a-zA-Z]{3,}/.test(s));
}

function terms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOPWORDS.has(w));
}

/** Term-frequency map for a sentence. */
function termFreq(sentence: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of terms(sentence)) m.set(t, (m.get(t) ?? 0) + 1);
  return m;
}

/** Corpus-wide document frequency for IDF-ish weighting in summarizer. */
function sentenceScores(sentences: string[]): number[] {
  const docFreq = new Map<string, number>();
  const tfList = sentences.map(termFreq);
  for (const tf of tfList) {
    for (const term of tf.keys()) {
      docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
    }
  }
  const N = Math.max(sentences.length, 1);
  return sentences.map((s, i) => {
    const tf = tfList[i];
    let score = 0;
    for (const [term, count] of tf) {
      const idf = Math.log(1 + N / (1 + (docFreq.get(term) ?? 0)));
      score += count * idf;
    }
    // Length normalization — avoid tiny/high-scoring fragments dominating.
    score /= Math.sqrt(Math.max(terms(s).length, 4));
    // Position bonus: opening context and conclusions matter.
    if (i < 2) score *= 1.3;
    if (i >= sentences.length - 2) score *= 1.15;
    return score;
  });
}

/** Extractive summary → bullet points (original sentence order preserved). */
export function summarize(text: string, maxBullets = 5): string[] {
  const sentences = splitSentences(text);
  if (sentences.length === 0) {
    const flat = text.trim();
    return flat ? [flat.slice(0, 300)] : [];
  }
  if (sentences.length <= maxBullets) return sentences;

  const scores = sentenceScores(sentences);
  const ranked = sentences
    .map((s, i) => ({ s, i, score: scores[i] }))
    .sort((a, b) => b.score - a.score)
    .slice(0, maxBullets)
    .sort((a, b) => a.i - b.i);

  return ranked.map((r) => r.s.replace(/[.!?]+$/, ""));
}

export interface GeneratedCard {
  front: string;
  back: string;
}

/** Flashcard maker: keyword/first-clause front, full sentence back. */
export function makeFlashcards(text: string, count = 3): GeneratedCard[] {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return [];

  const scores = sentenceScores(sentences);
  const ranked = sentences
    .map((s, i) => ({ s, score: scores[i] }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count);

  return ranked.map(({ s }) => {
    const back = s.replace(/[.!?]+$/, "");
    // Front: text up to first comma/colon/dash, else first ~8 words.
    const clause = s.split(/[,;:—–-]/)[0].trim();
    const words = clause.split(/\s+/);
    const front =
      clause.length <= 80 && words.length <= 10
        ? clause
        : words.slice(0, 8).join(" ") + "…";
    return { front: front.replace(/[.!?]+$/, ""), back };
  });
}
