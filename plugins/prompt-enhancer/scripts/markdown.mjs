function backticks(text, minimum) {
  let length = minimum;
  for (const [run] of text.matchAll(/`+/gu)) length = Math.max(length, run.length + 1);
  return '`'.repeat(length);
}

export function codeBlock(text) {
  const fence = backticks(text, 3);
  return fence + '\n' + text + '\n' + fence;
}

export function codeSpan(text) {
  const singleLine = /[\r\n]/u.test(text) ? JSON.stringify(text) : text;
  const fence = backticks(singleLine, 1);
  return fence + ' ' + singleLine + ' ' + fence;
}
