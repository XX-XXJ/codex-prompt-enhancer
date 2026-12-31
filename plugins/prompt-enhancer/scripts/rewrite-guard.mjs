const variable = /\{\{\{[^{}\r\n]+\}\}\}|\{\{[^{}\r\n]+\}\}/gu;
const pathPatterns = [
  /(?<![\w./\\:@-])(?:[a-z]:[\\/]|\.{1,2}[\\/]|~[\\/]|[\\/]{1,2})[\w.-]+(?:[\\/][\w.-]+)*/giu,
  /(?<![\w./\\:@-])(?:[\w.-]+[\\/])+[\w.-]*\.[\w.-]+/gu,
];
const option = /(?<![\w-])--[a-z][\w-]*(?:=(?:"[^"\r\n]*"|'[^'\r\n]*'|[\w.:/\\~+-]+))?/giu;
const inlineCode = /(?<!`)(`+)(?!`)([^\r\n]+?)(?<!`)\1(?!`)/gu;

export const changedLiteral = '优化稿未完整保留原稿中的变量、路径、命令选项或反引号内的文字。请重试。';

function containsInlineCode(text, code) {
  const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Allow the same code without Markdown delimiters, but reject partial identifiers.
  return new RegExp('(?<![\\w$/\\\\-]|\\w\\.)'+escaped+'(?![\\w$/\\\\-]|\\.\\w)', 'u').test(text);
}

export function* missingLiterals(draft, result) {
  for (const pattern of [variable, ...pathPatterns, option]) {
    const output = new Set(Array.from(result.matchAll(pattern), ([value]) => value.replace(/\.+$/u, '')));
    for (const [value] of draft.matchAll(pattern)) {
      const literal = value.replace(/\.+$/u, '');
      if (!output.has(literal)) yield literal;
    }
  }

  const markedCode = new Set(Array.from(draft.matchAll(inlineCode), match => match[2].trim()).filter(Boolean));
  for (const code of markedCode) {
    if (!containsInlineCode(result, code)) yield code;
  }
}

export function validateRewrite(draft, result) {
  if (!missingLiterals(draft, result).next().done) throw Error(changedLiteral);
}
