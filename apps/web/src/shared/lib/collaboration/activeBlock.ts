export interface ActiveBlockInput {
  focused?: string | null;
  hovered?: string | null;
  hoverExpiresAt?: number | null;
  scrolled?: string | null;
  now: number;
}

export interface VisibleBlock {
  id: string;
  top: number;
  bottom: number;
  hidden?: boolean;
  service?: boolean;
}

const blockDistance = (block: VisibleBlock, line: number) => {
  if (line < block.top) return block.top - line;
  if (line > block.bottom) return line - block.bottom;
  return 0;
};

export const resolveScrolledBlock = ({
  blocks,
  scrollLine,
}: {
  blocks: VisibleBlock[];
  scrollLine: number;
}) => {
  let selected: VisibleBlock | null = null;
  let distance = Number.POSITIVE_INFINITY;

  for (const block of blocks) {
    if (block.hidden || block.service) continue;
    const nextDistance = blockDistance(block, scrollLine);
    if (nextDistance >= distance) continue;
    selected = block;
    distance = nextDistance;
  }

  return selected?.id ?? null;
};

export const resolveActiveBlock = ({
  focused,
  hovered,
  hoverExpiresAt,
  scrolled,
  now,
}: ActiveBlockInput) => {
  if (focused) return focused;
  if (
    hovered &&
    hoverExpiresAt !== null &&
    hoverExpiresAt !== undefined &&
    hoverExpiresAt > now
  )
    return hovered;
  return scrolled ?? null;
};
