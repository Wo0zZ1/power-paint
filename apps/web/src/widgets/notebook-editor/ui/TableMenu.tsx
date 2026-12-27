import type { Editor } from "@tiptap/core";
import { Table2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";

import { runTableAction, tableActions } from "../model/tableActions";

export function TableMenu({ editor }: { editor: Editor }) {
  const t = useTranslations("notebook.editor");
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={t("tableMenu")}>
          <Table2 />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="data-[state=closed]:animate-none"
        side="top"
        align="start"
        collisionPadding={8}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (!editor.isDestroyed && document.activeElement === document.body)
            editor.view.focus();
        }}
      >
        {tableActions.map((action) => (
          <DropdownMenuItem
            key={action}
            disabled={!editor.can()[action]()}
            onSelect={() => runTableAction(editor, action)}
          >
            {t(action)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
