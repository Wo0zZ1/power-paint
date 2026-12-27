ALTER TABLE collab.yjs_documents ADD COLUMN links TEXT[] NOT NULL DEFAULT '{}';
CREATE INDEX yjs_documents_links_idx ON collab.yjs_documents USING GIN (links);
