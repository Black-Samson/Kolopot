// A strict checker for Telegram's HTML parse mode, so tests catch messages Telegram would
// reject ("can't parse entities") or show with raw symbols.
// Rules: https://core.telegram.org/bots/api#html-style
const ALLOWED = new Set(["b", "strong", "i", "em", "u", "ins", "s", "strike", "del", "code", "pre", "a", "blockquote", "tg-spoiler"]);

export function telegramHtmlProblems(text: string): string[] {
  const problems: string[] = [];
  const stack: string[] = [];
  const re = /<(\/?)([a-z-]+)((?:\s+[a-z-]+="[^"<>]*")*)\s*>|<|&(?!(?:amp|lt|gt|quot|#\d+|#x[0-9a-f]+);)/gi;
  for (const m of text.matchAll(re)) {
    if (m[0] === "<") {
      problems.push(`bare "<" at ${m.index}`);
      continue;
    }
    if (m[0] === "&") {
      problems.push(`unescaped "&" at ${m.index}`);
      continue;
    }
    const [, closing, tag = "", attrs = ""] = m;
    const name = tag.toLowerCase();
    if (!ALLOWED.has(name)) {
      problems.push(`tag <${name}> isn't supported`);
      continue;
    }
    if (closing) {
      if (stack.pop() !== name) problems.push(`</${name}> doesn't close the last open tag`);
    } else {
      if (name === "a" && !/\shref="[^"]+"/.test(attrs)) problems.push("<a> without href");
      stack.push(name);
    }
  }
  if (stack.length) problems.push(`unclosed: ${stack.join(", ")}`);
  return problems;
}
