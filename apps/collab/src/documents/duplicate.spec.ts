import * as Y from "yjs";
import { boardCopy } from "./duplicate";
test("копирует только актуальные объекты и настройки доски", () => {
  const source = new Y.Doc();
  source.getMap("elements").set("gone", { text: "secret" });
  source.getMap("elements").delete("gone");
  source.getMap("elements").set("rect", { x: 5 });
  source.getMap("globals").set("color", "#fff");
  source.getMap("comments").set("private", "secret");
  const state = boardCopy(Y.encodeStateAsUpdate(source));
  const copy = new Y.Doc();
  Y.applyUpdate(copy, state);
  expect(copy.getMap("elements").toJSON()).toEqual({ rect: { x: 5 } });
  expect(copy.getMap("globals").get("color")).toBe("#fff");
  expect(copy.getMap("comments").size).toBe(0);
  expect(Buffer.from(state).includes("secret")).toBe(false);
});
