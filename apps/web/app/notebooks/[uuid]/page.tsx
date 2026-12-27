import { NotebookScreen } from "@/app/notebook/NotebookScreen";

export default async function NotebookPage({
  params,
}: {
  params: Promise<{ uuid: string }>;
}) {
  const { uuid } = await params;

  return <NotebookScreen notebookId={uuid} />;
}
