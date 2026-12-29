CREATE TABLE boards.account_notice (
    id TEXT PRIMARY KEY,
    recipient_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP(3),
    welcome_for TEXT UNIQUE,
    workspace_id TEXT REFERENCES boards.workspace(id) ON DELETE CASCADE ON UPDATE CASCADE,
    resource_id TEXT REFERENCES boards.board(id) ON DELETE CASCADE ON UPDATE CASCADE,
    trash_id TEXT REFERENCES boards.board_trash(resource_id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX account_notice_recipient_id_created_at_id_idx ON boards.account_notice(recipient_id, created_at, id);
CREATE INDEX account_notice_resource_id_idx ON boards.account_notice(resource_id);
CREATE INDEX account_notice_trash_id_idx ON boards.account_notice(trash_id);
CREATE INDEX account_notice_workspace_id_idx ON boards.account_notice(workspace_id);

-- Восстановление удалит уведомление каскадно. Название материала не копируется.
CREATE FUNCTION boards.notice_trash() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO boards.account_notice(id, recipient_id, kind, trash_id)
    SELECT gen_random_uuid()::text, owner_id, 'board_trash', NEW.resource_id
    FROM boards.board WHERE id = NEW.resource_id;
    RETURN NEW;
END $$;
CREATE TRIGGER notice_trash AFTER INSERT ON boards.board_trash
    FOR EACH ROW EXECUTE FUNCTION boards.notice_trash();

CREATE FUNCTION boards.notice_purge() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM boards.board_trash WHERE resource_id = OLD.id) THEN
        INSERT INTO boards.account_notice(id, recipient_id, kind)
        VALUES (gen_random_uuid()::text, OLD.owner_id, 'board_deleted');
    END IF;
    RETURN OLD;
END $$;
CREATE TRIGGER notice_purge BEFORE DELETE ON boards.board
    FOR EACH ROW EXECUTE FUNCTION boards.notice_purge();

CREATE TABLE notebooks.account_notice (
    id TEXT PRIMARY KEY,
    recipient_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP(3),
    resource_id TEXT REFERENCES notebooks.notebook(id) ON DELETE CASCADE ON UPDATE CASCADE,
    trash_id TEXT REFERENCES notebooks.notebook_trash(resource_id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX account_notice_recipient_id_created_at_id_idx ON notebooks.account_notice(recipient_id, created_at, id);
CREATE INDEX account_notice_resource_id_idx ON notebooks.account_notice(resource_id);
CREATE INDEX account_notice_trash_id_idx ON notebooks.account_notice(trash_id);

-- Восстановление удалит уведомление каскадно. Название материала не копируется.
CREATE FUNCTION notebooks.notice_trash() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO notebooks.account_notice(id, recipient_id, kind, trash_id)
    SELECT gen_random_uuid()::text, owner_id, 'notebook_trash', NEW.resource_id
    FROM notebooks.notebook WHERE id = NEW.resource_id;
    RETURN NEW;
END $$;
CREATE TRIGGER notice_trash AFTER INSERT ON notebooks.notebook_trash
    FOR EACH ROW EXECUTE FUNCTION notebooks.notice_trash();

CREATE FUNCTION notebooks.notice_purge() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM notebooks.notebook_trash WHERE resource_id = OLD.id) THEN
        INSERT INTO notebooks.account_notice(id, recipient_id, kind)
        VALUES (gen_random_uuid()::text, OLD.owner_id, 'notebook_deleted');
    END IF;
    RETURN OLD;
END $$;
CREATE TRIGGER notice_purge BEFORE DELETE ON notebooks.notebook
    FOR EACH ROW EXECUTE FUNCTION notebooks.notice_purge();
