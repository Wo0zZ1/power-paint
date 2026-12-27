import { render, screen } from "@testing-library/react";
import { Doc, encodeStateAsUpdate, XmlElement, XmlText } from "yjs";

import { NotebookSnapshotPreview } from "./NotebookSnapshotPreview";

test("Показывает отдельный read-only снимок с формулой и названием вложения", async () => {
  const doc = new Doc();
  const paragraph = new XmlElement("paragraph");
  paragraph.push([new XmlText("Version text")]);
  const math = new XmlElement("blockMath");
  math.setAttribute("latex", "x^2");
  const file = new XmlElement("notebookFile");
  file.setAttribute("name", "Notes <draft>.pdf");
  doc.getXmlFragment("content").push([paragraph, math, file]);
  const state = Buffer.from(encodeStateAsUpdate(doc)).toString("base64");
  doc.destroy();

  render(<NotebookSnapshotPreview state={state} label="Version preview" />);
  const preview = await screen.findByRole("document", { name: "Version preview" });
  expect(preview).toHaveAttribute("contenteditable", "false");
  expect(preview).toHaveTextContent("Version text");
  expect(preview).toHaveTextContent("Notes <draft>.pdf");
  expect(preview.querySelector(".katex")).toBeInTheDocument();
});
