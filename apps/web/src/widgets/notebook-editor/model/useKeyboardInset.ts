import { useEffect, useState } from "react";

export function useKeyboardInset() {
  const [inset, setInset] = useState<number | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const pointer = window.matchMedia("(pointer: coarse)");
    const update = () => {
      const height = Math.round(
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      setInset(pointer.matches && height > 0 ? height : null);
    };
    update();
    pointer.addEventListener("change", update);
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      pointer.removeEventListener("change", update);
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);
  return inset;
}
