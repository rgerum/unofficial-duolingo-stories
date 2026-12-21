import type { Token } from "./HintTextTokens";

// Preserve native reading and navigation when nothing is masked.
export function challengeLabel(tokens: Token[]): string | undefined {
  if (!tokens.some((token) => token.hidden)) return undefined;

  let label = "";
  let inBlank = false;
  for (const token of tokens) {
    if (!token.hidden) label += token.text;
    else if (!inBlank) label += " blank ";
    inBlank = token.hidden;
  }
  return label.replace(/\s+/g, " ").trim();
}
