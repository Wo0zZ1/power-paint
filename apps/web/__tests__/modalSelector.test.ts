describe("селекторы модального состояния в jsdom", () => {
  test("matches(':modal') и ':popover-open' отвечают мгновенно и без рекурсии nwsapi", () => {
    document.body.innerHTML =
      '<div id="box" role="dialog">x</div><dialog id="dlg" open>y</dialog>';
    const box = document.getElementById("box")!;
    const dialog = document.getElementById("dlg") as HTMLDialogElement;

    const started = performance.now();
    for (let i = 0; i < 20; i++) {
      expect(box.matches(":modal")).toBe(false);
      expect(box.matches(":popover-open")).toBe(false);
      expect(box.matches(":popover")).toBe(false);
    }
    const elapsed = performance.now() - started;

    expect(elapsed).toBeLessThan(200);
    expect(dialog.matches(":modal")).toBe(true);
    expect(box.matches("div[role='dialog']")).toBe(true);
  });
});
