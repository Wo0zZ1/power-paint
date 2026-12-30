CREATE TABLE boards.comment_notification (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    board_id TEXT NOT NULL REFERENCES boards.board(id) ON DELETE CASCADE ON UPDATE CASCADE,
    thread_id TEXT NOT NULL,
    message_id TEXT NOT NULL,
    recipient_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP(3)
);

CREATE UNIQUE INDEX comment_notification_board_message_recipient_idx
    ON boards.comment_notification(board_id, message_id, recipient_id);
CREATE INDEX comment_notification_recipient_created_id_idx
    ON boards.comment_notification(recipient_id, created_at, id);
CREATE INDEX comment_notification_board_idx
    ON boards.comment_notification(board_id);

CREATE TRIGGER mail_comment AFTER INSERT OR DELETE ON boards.comment_notification
    FOR EACH ROW EXECUTE FUNCTION notifications.capture();
CREATE TRIGGER inbox_comment AFTER UPDATE OF read_at ON boards.comment_notification
    FOR EACH ROW EXECUTE FUNCTION notifications.capture_inbox();
