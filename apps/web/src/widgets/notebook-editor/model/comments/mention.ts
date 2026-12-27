export function mentionAt(text: string, caret: number) {
  const match = /(?:^|\s)@([^\n@]*)$/u.exec(text.slice(0, caret));
  if (!match) return null;
  const query = match[1];
  return { start: caret - query.length - 1, query };
}

export function insertMention(
  text: string,
  start: number,
  end: number,
  name: string,
) {
  const tail = text.slice(end);
  const space = !tail || /^[\p{L}\p{N}_]/u.test(tail) ? " " : "";
  const prefix = text.slice(0, start) + "@" + name + space;
  return { text: prefix + tail, caret: prefix.length };
}
