import type { NotebookPage } from "@power-paint/contracts";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";


import { NotebookPagesApi } from "@/entities/notebook-page";

import { hasPendingPageContent, readRecoveryContent, acknowledgeRecovery } from "@/widgets/notebook-editor";

import { RecoverMissingPages } from "./RecoverMissingPages";

jest.mock("next-intl", () => ({useTranslations: () => (key: string) => key}));
jest.mock("@/entities/notebook-page", () => ({NotebookPagesApi:{recoverCopy:jest.fn()}}));
jest.mock("@/widgets/notebook-editor", () => ({hasPendingPageContent:jest.fn(),readRecoveryContent:jest.fn(),acknowledgeRecovery:jest.fn()}));
test("После ошибки оставляет локальные правки и подтверждает копию после успешного повтора", async () => {
  const source = {id:"source",title:"Draft"} as NotebookPage;
  (hasPendingPageContent as jest.Mock).mockResolvedValue(true);
  (readRecoveryContent as jest.Mock).mockResolvedValue({operationId:"op",clientPageId:"new",state:"data",keys:["pending"]});
  (NotebookPagesApi.recoverCopy as jest.Mock).mockRejectedValueOnce(new Error()).mockResolvedValueOnce({id:"new"});
  const onRecovered = jest.fn();
  render(<RecoverMissingPages pages={[source]} actorId="actor" onRecovered={onRecovered}/>);
  const recover=await screen.findByRole("button",{name:"recoverPageCopy"});
  fireEvent.click(recover);
  await screen.findByRole("alert");
  expect(acknowledgeRecovery).not.toHaveBeenCalled();
  fireEvent.click(recover);
  await waitFor(()=>expect(onRecovered).toHaveBeenCalledWith({id:"new"}));
  expect(acknowledgeRecovery).toHaveBeenCalledWith("source","actor","op");
});
