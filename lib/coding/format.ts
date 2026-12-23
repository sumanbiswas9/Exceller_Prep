/**
 * Deterministic lightweight formatter for Java, C, and C++ function bodies.
 * Ensures AI-generated code (which models sometimes emit on a single JSON line)
 * is always inserted into CodeMirror with clean newlines and 4-space indentation.
 */
export function formatCLikeCode(raw: string, indentSize = 4, force = false): string {
  const input = raw.replace(/\r\n/g, "\n").trim();
  if (!input) return "";

  const existingLines = input.split("\n");
  const maxLen = existingLines.reduce((m, l) => Math.max(m, l.length), 0);
  // Already cleanly multi-line — preserve structure unless force re-indent is requested
  if (!force && existingLines.length >= 4 && maxLen <= 140) {
    return existingLines.map((l) => l.replace(/[ \t]+$/g, "")).join("\n").trim();
  }

  // Collapse existing line breaks into single spaces outside strings/comments
  const src = input;
  const n = src.length;
  const pad = (level: number) => " ".repeat(Math.max(0, level) * indentSize);

  // Precompute whether each '{' is a short inline initializer (e.g. new int[]{a, i})
  const inlineBraces = new Set<number>();
  const stack: Array<{ idx: number; hasSemi: boolean }> = [];
  {
    let inStr: '"' | "'" | null = null;
    let esc = false;
    let inLineC = false;
    let inBlockC = false;
    for (let i = 0; i < n; i++) {
      const ch = src[i]!;
      const next = src[i + 1] ?? "";
      if (inLineC) {
        if (ch === "\n") inLineC = false;
        continue;
      }
      if (inBlockC) {
        if (ch === "*" && next === "/") {
          inBlockC = false;
          i++;
        }
        continue;
      }
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === "/" && next === "/") {
        inLineC = true;
        i++;
        continue;
      }
      if (ch === "/" && next === "*") {
        inBlockC = true;
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = ch;
        continue;
      }
      if (ch === ";") {
        if (stack.length > 0) stack[stack.length - 1]!.hasSemi = true;
      } else if (ch === "{") {
        stack.push({ idx: i, hasSemi: false });
      } else if (ch === "}") {
        const open = stack.pop();
        if (open && !open.hasSemi && i - open.idx <= 48) {
          // Check text before '{' to catch array initializers like `new int[]{...}` or `= {...}`
          let prev = open.idx - 1;
          while (prev >= 0 && /\s/.test(src[prev]!)) prev--;
          const prevChar = prev >= 0 ? src[prev]! : "";
          if (prevChar === "]" || prevChar === "=" || prevChar === "(" || prevChar === ",") {
            inlineBraces.add(open.idx);
            inlineBraces.add(i);
          }
        }
      }
    }
  }

  let out = "";
  let indent = 0;
  let parenDepth = 0;
  let inStr: '"' | "'" | null = null;
  let esc = false;
  let inLineC = false;
  let inBlockC = false;
  let inPreproc = false;

  const trimTrailingSpaces = () => {
    out = out.replace(/[ \t]+$/g, "");
  };

  const newline = (level: number) => {
    trimTrailingSpaces();
    if (!out.endsWith("\n")) out += "\n";
    out += pad(level);
  };

  const peekNonWs = (from: number): string => {
    let j = from;
    while (j < n && /\s/.test(src[j]!)) j++;
    return src.slice(j, j + 10);
  };

  for (let i = 0; i < n; i++) {
    const ch = src[i]!;
    const next = src[i + 1] ?? "";

    if (inLineC) {
      out += ch;
      if (ch === "\n") {
        inLineC = false;
        out += pad(indent);
      }
      continue;
    }

    if (inBlockC) {
      out += ch;
      if (ch === "*" && next === "/") {
        out += "/";
        inBlockC = false;
        i++;
      }
      continue;
    }

    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === inStr) inStr = null;
      continue;
    }

    if (ch === "/" && next === "/") {
      inLineC = true;
      out += "//";
      i++;
      continue;
    }

    if (ch === "/" && next === "*") {
      inBlockC = true;
      out += "/*";
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inStr = ch;
      out += ch;
      continue;
    }

    if (ch === "\n") {
      if (inPreproc) {
        inPreproc = false;
        newline(indent);
        continue;
      }
      if (out.length > 0 && !out.endsWith("\n") && !out.endsWith(" ")) {
        out += " ";
      }
      continue;
    }

    if (ch === "#" && (out.length === 0 || out.endsWith("\n") || /^[ \t]+$/.test(out.slice(out.lastIndexOf("\n") + 1)))) {
      inPreproc = true;
      trimTrailingSpaces();
      out += "#";
      continue;
    }

    if (inPreproc) {
      out += ch;
      continue;
    }

    if (/\s/.test(ch)) {
      if (out.length > 0 && !out.endsWith("\n") && !out.endsWith(" ")) {
        out += " ";
      }
      continue;
    }

    if (ch === "(") {
      parenDepth++;
      out += ch;
      continue;
    }

    if (ch === ")") {
      parenDepth = Math.max(0, parenDepth - 1);
      out += ch;
      continue;
    }

    if (ch === "{") {
      if (inlineBraces.has(i)) {
        out += ch;
        continue;
      }
      if (out.length > 0 && !out.endsWith(" ") && !out.endsWith("\n")) {
        out += " ";
      }
      out += "{";
      indent++;
      const ahead = peekNonWs(i + 1);
      if (!ahead.startsWith("}")) {
        newline(indent);
      }
      continue;
    }

    if (ch === "}") {
      if (inlineBraces.has(i)) {
        out += ch;
        continue;
      }
      indent = Math.max(0, indent - 1);
      trimTrailingSpaces();
      if (out.length > 0 && !out.endsWith("\n")) {
        out += "\n";
      }
      out += pad(indent) + "}";

      const ahead = peekNonWs(i + 1);
      if (
        ahead.startsWith("else") ||
        ahead.startsWith("catch") ||
        ahead.startsWith("finally") ||
        ahead.startsWith("while")
      ) {
        out += " ";
      } else if (ahead.startsWith(";") || ahead.startsWith(",") || ahead.startsWith(")")) {
        // Keep trailing punctuation attached
      } else if (ahead.length > 0) {
        newline(indent);
      }
      continue;
    }

    if (ch === ";") {
      out += ";";
      if (parenDepth === 0) {
        const ahead = peekNonWs(i + 1);
        if (ahead.length > 0 && !ahead.startsWith("}")) {
          newline(indent);
        }
      }
      continue;
    }

    out += ch;
  }

  return out
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
