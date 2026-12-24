/**
 * Sambungan ke layanan AI concierge. Hanya dipakai untuk pertanyaan yang tidak
 * terjawab oleh data galeri; bila layanan tidak aktif atau gagal, jawaban lokal yang tampil.
 */
export type Turn = { role: "user" | "assistant"; content: string };

export const AI_TIMEOUT_MS = 12_000;
const MAX_TURNS = 6;
const MAX_TURN_LENGTH = 400;
const MAX_LINES = 6;
const MAX_LINE_LENGTH = 700;

type Spoken = { from: "user"; text: string } | { from: "bot"; reply: { text: string[] } };

/** Beberapa giliran terakhir percakapan, ditutup dengan pertanyaan yang baru. */
export function turnsOf(log: Spoken[], question: string): Turn[] {
  const turns: Turn[] = log.map((item) =>
    item.from === "user" ? { role: "user", content: item.text } : { role: "assistant", content: item.reply.text.join(" ").replaceAll("**", "") },
  );
  turns.push({ role: "user", content: question });
  return turns.slice(-MAX_TURNS).map((turn) => ({ role: turn.role, content: turn.content.slice(0, MAX_TURN_LENGTH) }));
}

/** Merapikan jawaban model menjadi paragraf polos; hanya tanda tebal yang dipertahankan. */
export function tidy(reply: unknown): string[] | null {
  if (typeof reply !== "string") return null;
  const lines = reply
    .split(/\n+/)
    .map((line) =>
      line
        .replace(/^\s{0,3}#{1,6}\s+/, "")
        .replace(/^\s*[-*•]\s+/, "· ")
        .replace(/`/g, "")
        .trim(),
    )
    .filter((line) => line.length > 0 && !/^\|?[-:| ]+\|?$/.test(line))
    .slice(0, MAX_LINES)
    .map((line) => {
      const cut = line.length > MAX_LINE_LENGTH ? `${line.slice(0, MAX_LINE_LENGTH - 1).trimEnd()}…` : line;
      // Tanda tebal yang tidak berpasangan dibuang supaya tidak menebalkan sisa kalimat.
      return (cut.match(/\*\*/g) ?? []).length % 2 === 0 ? cut : cut.replaceAll("**", "");
    });
  return lines.length > 0 ? lines : null;
}

/** Bertanya ke layanan AI. Mengembalikan null bila tidak ada jawaban yang bisa dipakai. */
export async function askAi(url: string, lang: "id" | "en", turns: Turn[], signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<string[] | null> {
  const control = new AbortController();
  const stop = () => control.abort();
  const timeout = setTimeout(stop, AI_TIMEOUT_MS);
  signal?.addEventListener("abort", stop, { once: true });
  try {
    if (signal?.aborted) return null;
    const response = await fetcher(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang, messages: turns }),
      signal: control.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { reply?: unknown };
    return tidy(data.reply);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", stop);
  }
}
