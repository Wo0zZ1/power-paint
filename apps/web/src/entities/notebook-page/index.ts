export { NotebookPagesApi, NotebookPageConflictError } from "./model/api";
export {
  useCreateNotebookPageMutation,
  useCreateNotebookVersionMutation,
  useDeleteNotebookPageMutation,
  useReorderNotebookPagesMutation,
  useRestoreNotebookPageMutation,
  useRestoreNotebookVersionMutation,
  useUpdateNotebookPageMutation,
} from "./model/mutations";
export {
  useAttachmentUrlQuery,
  useDeletedPagesQuery,
  usePageVersionPreviewQuery,
  usePageVersionsQuery,
  useNotebookPageQuery,
  useNotebookPagesQuery,
} from "./model/queries";
export * from "./model/schemas";
export interface PageMatch {
  pageId: string;
  title: string;
  before: string;
  match: string;
  after: string;
  anchor: string;
  related?: PageMatch[];
}
