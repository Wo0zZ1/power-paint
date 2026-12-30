CREATE INDEX board_trash_deleted_at_resource_id_idx ON boards.board_trash(deleted_at, resource_id);
CREATE INDEX notebook_trash_deleted_at_resource_id_idx ON notebooks.notebook_trash(deleted_at, resource_id);
CREATE INDEX attachment_provider_file_key_idx ON notebooks.attachment(provider_file_key);

CREATE TABLE boards.board_cleanup (
    id TEXT PRIMARY KEY,
    available_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE notebooks.page_cleanup (
    id TEXT PRIMARY KEY,
    available_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE notebooks.file_cleanup (
    key TEXT PRIMARY KEY,
    deleting BOOLEAN NOT NULL DEFAULT false,
    available_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX board_cleanup_available_at_idx ON boards.board_cleanup(available_at);
CREATE INDEX page_cleanup_available_at_idx ON notebooks.page_cleanup(available_at);
CREATE INDEX file_cleanup_available_at_idx ON notebooks.file_cleanup(available_at);

-- Задания фиксируются в транзакции удаления, включая каскадные удаления страниц.
CREATE FUNCTION boards.queue_board_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO boards.board_cleanup(id) VALUES (OLD.id) ON CONFLICT DO NOTHING;
    RETURN OLD;
END $$;
CREATE TRIGGER board_cleanup_after_delete AFTER DELETE ON boards.board
    FOR EACH ROW EXECUTE FUNCTION boards.queue_board_cleanup();

CREATE FUNCTION notebooks.queue_page_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO notebooks.page_cleanup(id) VALUES (OLD.id) ON CONFLICT DO NOTHING;
    RETURN OLD;
END $$;
CREATE TRIGGER page_cleanup_after_delete AFTER DELETE ON notebooks.notebook_page
    FOR EACH ROW EXECUTE FUNCTION notebooks.queue_page_cleanup();

-- Офлайн-клиент сам задаёт UUID. Старый идентификатор не должен открыть чужую комнату.
CREATE FUNCTION notebooks.guard_retired_page() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM notebooks.page_cleanup WHERE id = NEW.id) THEN
        RAISE EXCEPTION 'Page identifier has been retired' USING ERRCODE = '23505';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER guard_retired_page AFTER INSERT ON notebooks.notebook_page
    FOR EACH ROW EXECUTE FUNCTION notebooks.guard_retired_page();

CREATE FUNCTION notebooks.queue_file_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO notebooks.file_cleanup(key) VALUES (OLD.provider_file_key)
        ON CONFLICT (key) DO UPDATE SET available_at = CURRENT_TIMESTAMP;
    RETURN OLD;
END $$;
CREATE TRIGGER file_cleanup_after_delete AFTER DELETE ON notebooks.attachment
    FOR EACH ROW WHEN (OLD.verified) EXECUTE FUNCTION notebooks.queue_file_cleanup();

-- Захват того же ключа сериализует новую копию и проверку последней ссылки.
CREATE FUNCTION notebooks.guard_file_copy() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.provider_file_key, 0));
    IF EXISTS (
        SELECT 1 FROM notebooks.file_cleanup
        WHERE deleting AND key IN (
            NEW.provider_file_key,
            'retired:' || encode(sha256(convert_to(NEW.provider_file_key, 'UTF8')), 'hex')
        )
    ) THEN
        RAISE EXCEPTION 'Attachment is being deleted' USING ERRCODE = '23503';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER guard_file_copy BEFORE INSERT OR UPDATE OF provider_file_key ON notebooks.attachment
    FOR EACH ROW EXECUTE FUNCTION notebooks.guard_file_copy();
