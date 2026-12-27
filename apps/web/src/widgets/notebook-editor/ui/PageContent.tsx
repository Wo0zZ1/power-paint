import type { HocuspocusProvider } from "@hocuspocus/provider";
import {
  notebookVersionDiffText,
  parseResourceLink,
} from "@power-paint/contracts";
import { BlockMath, InlineMath } from "@tiptap/extension-mathematics";
import { EditorContent, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import { History } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Doc } from "yjs";

import type {
  CollaborationAwarenessMap,
  CollaborationUser,
} from "@/shared/lib/collaboration/types";
import { Button } from "@/shared/ui";
import { ActiveUsers } from "@/shared/ui/collaboration/ActiveUsers";

import type { PageMatch } from "@/entities/notebook-page";

import { NotebookFile, NotebookImage } from "../model/attachmentNodes";
import { createCommentAnchor } from "../model/comments/commentAnchors";
import type { RelativeAnchor } from "../model/comments/commentAnchors";
import { useComments } from "../model/comments/useComments";
import { notebookExtensions } from "../model/extensions";
import { useEditorSelection } from "../model/useEditorSelection";
import { useKeyboardInset } from "../model/useKeyboardInset";
import { useNotebookActivity } from "../model/useNotebookActivity";
import { useSearchHighlight } from "../model/useSearchHighlight";

import { BlockInsertMenu } from "./BlockInsertMenu";
import { BlockMathView } from "./BlockMathView";
import { BlockPresenceLayer } from "./BlockPresenceLayer";
import { CommentButton } from "./comments/CommentButton";
import { CommentsPanel } from "./comments/CommentsPanel";
import { FileAttachmentNodeView } from "./FileAttachmentNodeView";
import { ImageAttachmentNodeView } from "./ImageAttachmentNodeView";
import { InlineMathView } from "./InlineMathView";
import styles from "./PageContent.module.css";
import { type MobileOutlineRequest, PageOutline } from "./PageOutline";
import { Backlinks } from "./ResourceLinks";
import { SelectionToolbar } from "./SelectionToolbar";

const attachmentExtensions = [
  NotebookImage.extend({
    addNodeView: () => ReactNodeViewRenderer(ImageAttachmentNodeView),
  }),
  NotebookFile.extend({
    addNodeView: () => ReactNodeViewRenderer(FileAttachmentNodeView),
  }),
];

const mathExtensions = {
  inline: InlineMath.extend({
    addNodeView: () => ReactNodeViewRenderer(InlineMathView),
  }),
  block: BlockMath.extend({
    addNodeView: () => ReactNodeViewRenderer(BlockMathView),
  }),
};

export function PageContent({
  wide,
  match,
  document,
  provider,
  awareness,
  clientId,
  now,
  notebookId,
  notebookName,
  pageId,
  canEdit,
  user,
  online,
  revision,
  mobileOutline,
  onOpenHistory,
  actionsContainer,
  title,
}: {
  document: Doc;
  wide?: boolean;
  match?: PageMatch;
  provider: HocuspocusProvider;
  awareness: CollaborationAwarenessMap;
  clientId: number;
  now: number;
  notebookId: string;
  notebookName?: string;
  pageId: string;
  canEdit: boolean;
  user: CollaborationUser;
  online: boolean;
  revision: number;
  mobileOutline?: MobileOutlineRequest;
  actionsContainer?: HTMLElement | null;
  onOpenHistory?: (input: {
    currentText: string;
    revision: number;
    online: boolean;
  }) => void;
  title: string;
}) {
  const t = useTranslations("notebook");
  const [open, setOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [draftAnchor, setDraftAnchor] = useState<RelativeAnchor | null>(null);
  const [targetThread, setTargetThread] = useState("");
  useEffect(() => {
    function locate() {
      const hash = window.location.hash;
      if (hash.startsWith("#comment-")) {
        setTargetThread(hash.slice(9));
        setCommentsOpen(true);
      }
    }
    locate();
    window.addEventListener("hashchange", locate);
    return () => window.removeEventListener("hashchange", locate);
  }, [pageId]);
  const comments = useComments({ document, pageId, user, canEdit, online });
  const editor = useEditor(
    {
      immediatelyRender: false,
      editable: canEdit,
      extensions: notebookExtensions(
        document,
        mathExtensions,
        attachmentExtensions,
      ),
      editorProps: {
        attributes: {
          role: "textbox",
          "aria-multiline": "true",
          "aria-label": t("editor.content"),
          class: styles.content,
        },
        handleClick(_view, _pos, event) {
          if (!(event.target instanceof Element)) return false;
          const href = event.target.closest("a")?.getAttribute("href");
          if (!href || !parseResourceLink(href)) return false;
          event.preventDefault();
          window.open(href, "_blank", "noopener,noreferrer");
          return true;
        },
        handleKeyDown(view, event) {
          if (
            !view.editable ||
            event.key !== "/" ||
            event.isComposing ||
            !view.state.selection.empty ||
            view.state.selection.$from.parentOffset !== 0
          )
            return false;
          setOpen(true);
          return true;
        },
      },
    },
    [document],
  );
  useEffect(() => {
    editor?.setEditable(canEdit);
  }, [editor, canEdit]);
  const inset = useKeyboardInset();
  useSearchHighlight(editor, online ? match : undefined);
  useNotebookActivity({
    editor,
    provider,
    resourceId: notebookId,
    pageId,
    canEdit,
  });
  const { headings, point, tablePoint, blockTop } = useEditorSelection(editor);
  const actions = (
    <>
      <ActiveUsers
        awareness={awareness}
        className="mr-2 hidden lg:block [&_[data-slot=avatar]]:size-7 [&_[data-slot=avatar-fallback]]:text-xs"
      />
      <CommentButton onClick={() => setCommentsOpen(true)} />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-9 text-muted-foreground hover:text-foreground"
        aria-label={t("history")}
        onClick={async () => {
          if (!onOpenHistory) return;
          const currentText = await notebookVersionDiffText(
            document.getXmlFragment("content").toArray(),
          ).catch(() => editor?.getText({ blockSeparator: "\n" }) ?? "");
          onOpenHistory({
            currentText,
            revision,
            online,
          });
        }}
      >
        <History aria-hidden="true" />
      </Button>
    </>
  );
  return (
    <>
      <PageOutline
        headings={headings}
        mobileOutline={mobileOutline}
        onSelect={(pos) => {
          if (!editor || editor.isDestroyed) return;
          const dom = editor.view.nodeDOM(pos);
          if (dom instanceof HTMLElement)
            dom.scrollIntoView({ block: "center" });
        }}
      />
      {actionsContainer && createPortal(actions, actionsContainer)}
      {actionsContainer === undefined && (
        <div className="absolute top-4 right-4 z-20 flex items-center gap-1">
          {actions}
        </div>
      )}
      {editor && (
        <CommentsPanel
          key={targetThread || (draftAnchor ? "fragment" : "page")}
          open={commentsOpen}
          targetThread={targetThread}
          onOpenChange={(value) => {
            setCommentsOpen(value);
            if (!value) {
              setTargetThread("");
              if (window.location.hash.startsWith("#comment-"))
                window.history.replaceState(
                  window.history.state,
                  "",
                  window.location.pathname + window.location.search,
                );
            }
          }}
          comments={comments}
          editor={editor}
          draftAnchor={draftAnchor}
          clearDraftAnchor={() => setDraftAnchor(null)}
        />
      )}
      <article
        style={wide ? { maxWidth: "76rem" } : undefined}
        className="mx-auto w-full max-w-[48rem] px-10 pt-8 pb-20 sm:px-14 sm:pt-12 lg:pt-16"
      >
        {notebookName && (
          <p className="mb-2 break-words text-xs font-medium text-muted-foreground">
            {notebookName}
          </p>
        )}
        <h1 className="mb-8 break-words text-3xl leading-tight font-bold tracking-tight sm:mb-11 sm:text-4xl">
          {title || t("page.untitled")}
        </h1>
        <div className="group/document relative">
          <EditorContent editor={editor} />
          {editor && (
            <BlockPresenceLayer
              editor={editor}
              awareness={awareness}
              clientId={clientId}
              now={now}
              resourceId={notebookId}
              pageId={pageId}
            />
          )}
          {editor && canEdit && (
            <BlockInsertMenu
              editor={editor}
              pageId={pageId}
              open={open}
              setOpen={setOpen}
              top={blockTop}
            />
          )}
          {editor && (
            <SelectionToolbar
              editor={editor}
              editable={canEdit}
              selection={point}
              tablePoint={tablePoint}
              inset={inset}
              onComment={() => {
                const { from, to, empty } = editor.state.selection;
                if (empty) return;
                setDraftAnchor(
                  createCommentAnchor({
                    editor,
                    from,
                    to,
                    originalText: editor.state.doc.textBetween(from, to),
                  }),
                );
                setCommentsOpen(true);
              }}
            />
          )}
        </div>
        {online && <Backlinks key={pageId} pageId={pageId} />}
      </article>
    </>
  );
}
