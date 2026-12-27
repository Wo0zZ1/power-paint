export type VersionDiffLine = {
  type: "added" | "removed" | "unchanged";
  text: string;
};

export const diffVersionText = (current: string, previous: string) => {
  const currentLines = current.split("\n");
  const previousLines = previous.split("\n");
  const result: VersionDiffLine[] = [];
  const count = Math.max(currentLines.length, previousLines.length);

  for (let index = 0; index < count; index++) {
    const currentLine = currentLines[index];
    const previousLine = previousLines[index];
    if (currentLine === previousLine) {
      if (currentLine !== undefined)
        result.push({ type: "unchanged", text: currentLine });
      continue;
    }
    if (previousLine !== undefined && !currentLines.includes(previousLine))
      result.push({ type: "removed", text: previousLine });
    if (currentLine !== undefined && !previousLines.includes(currentLine))
      result.push({ type: "added", text: currentLine });
  }

  return result;
};
