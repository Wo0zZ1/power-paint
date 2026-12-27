export function shortcut(event: KeyboardEvent) {
  return Boolean(
    (event.ctrlKey || event.metaKey) &&
    event.code === "KeyK" &&
    !event.repeat &&
    !event.defaultPrevented &&
    !event.isComposing &&
    !event.altKey &&
    !event.shiftKey,
  );
}
