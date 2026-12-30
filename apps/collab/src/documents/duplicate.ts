import * as Y from "yjs";
import { CONFIG } from "../config";
import { getPool } from "../pool";
import { resourceLinks } from "./resource-links";

export function boardCopy(state: Uint8Array | null) {
  const source = new Y.Doc();
  const target = new Y.Doc();
  try {
    if (state) Y.applyUpdate(source, state);
    for (const key of ["elements", "elementPoints", "globals"]) {
      const values = target.getMap(key);
      source
        .getMap(key)
        .forEach((value, k) =>
          values.set(
            k,
            value instanceof Y.AbstractType ? value.clone() : value,
          ),
        );
    }
    return Y.encodeStateAsUpdate(target);
  } finally {
    source.destroy();
    target.destroy();
  }
}

export async function insertCopy(name: string, state: Uint8Array) {
  const doc = new Y.Doc();
  try {
    Y.applyUpdate(doc, state);
    const links = name.startsWith("notebook-page:") ? resourceLinks(doc) : [];
    const result = await getPool().query(
      "INSERT INTO " +
        CONFIG.DOCUMENTS_TABLE +
        " (document_name,state,links,copy_check_at) VALUES ($1,$2,$3::text[],NOW() + INTERVAL '24 hours') ON CONFLICT (document_name) DO NOTHING",
      [name, Buffer.from(state), links],
    );
    return result.rowCount === 1;
  } finally {
    doc.destroy();
  }
}
