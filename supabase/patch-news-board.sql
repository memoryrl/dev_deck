-- 뉴스 게시판 + 헤더/푸터 메뉴. 재실행해도 안전하다.
-- 글쓰기는 관리자만. 외부 등록 API는 ingest_key로 같은 글을 두 번 넣지 않는다.
-- 회원·익명은 뉴스 글을 INSERT/UPDATE/DELETE 할 수 없다(관리자만).

ALTER TABLE devdeck.board_posts
  ADD COLUMN IF NOT EXISTS ingest_key TEXT;

COMMENT ON COLUMN devdeck.board_posts.ingest_key IS
  'External ingest idempotency key. Unique per board when set. Muse news API uses this.';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'board_posts_ingest_key_format'
  ) THEN
    ALTER TABLE devdeck.board_posts
      ADD CONSTRAINT board_posts_ingest_key_format
      CHECK (
        ingest_key IS NULL
        OR ingest_key ~ '^[a-zA-Z0-9._:-]{1,80}$'
      );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS board_posts_ingest_key_uidx
  ON devdeck.board_posts (board_id, ingest_key)
  WHERE ingest_key IS NOT NULL;

INSERT INTO devdeck.boards (slug, name, description, kind, view_role, write_role, comment_role, is_active, sort_order)
VALUES
  ('news', '뉴스', 'DevDeck 소식과 외부에서 등록한 뉴스', 'generic', 'visitor', 'owner', 'member', true, 35)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  kind = 'generic',
  is_active = true,
  view_role = 'visitor',
  write_role = 'owner',
  comment_role = EXCLUDED.comment_role,
  sort_order = EXCLUDED.sort_order;

CREATE OR REPLACE FUNCTION devdeck.is_news_board(p_board_id UUID)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = devdeck
AS $$
  SELECT EXISTS (
    SELECT 1 FROM devdeck.boards b
    WHERE b.id = p_board_id AND b.slug = 'news'
  );
$$;

REVOKE ALL ON FUNCTION devdeck.is_news_board(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION devdeck.is_news_board(UUID) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION devdeck.protect_news_board()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = devdeck
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.slug = 'news' THEN
      RAISE EXCEPTION 'news board cannot be deleted';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.slug = 'news' THEN
    NEW.slug := 'news';
    NEW.kind := 'generic';
    NEW.write_role := 'owner';
    NEW.view_role := COALESCE(NEW.view_role, 'visitor');
  END IF;

  IF NEW.slug = 'news' AND OLD.slug IS DISTINCT FROM 'news' THEN
    RAISE EXCEPTION 'slug news is reserved';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_news_board ON devdeck.boards;
CREATE TRIGGER protect_news_board
  BEFORE UPDATE OR DELETE ON devdeck.boards
  FOR EACH ROW EXECUTE FUNCTION devdeck.protect_news_board();

DROP POLICY IF EXISTS board_posts_insert ON devdeck.board_posts;
CREATE POLICY board_posts_insert ON devdeck.board_posts
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (
      devdeck.is_owner()
      OR (
        NOT devdeck.is_news_board(board_id)
        AND EXISTS (
          SELECT 1 FROM devdeck.boards b
          WHERE b.id = board_id
            AND b.is_active
            AND devdeck.role_at_least(b.write_role)
        )
      )
    )
  );

DROP POLICY IF EXISTS board_posts_update ON devdeck.board_posts;
CREATE POLICY board_posts_update ON devdeck.board_posts
  FOR UPDATE TO authenticated
  USING (
    devdeck.is_owner()
    OR (
      user_id = auth.uid()
      AND NOT devdeck.is_news_board(board_id)
      AND EXISTS (
        SELECT 1 FROM devdeck.boards b
        WHERE b.id = board_id
          AND b.is_active
          AND devdeck.role_at_least(b.write_role)
      )
    )
  )
  WITH CHECK (
    devdeck.is_owner()
    OR (
      user_id = auth.uid()
      AND NOT devdeck.is_news_board(board_id)
      AND EXISTS (
        SELECT 1 FROM devdeck.boards b
        WHERE b.id = board_id
          AND b.is_active
          AND devdeck.role_at_least(b.write_role)
      )
    )
  );

DROP POLICY IF EXISTS board_posts_delete ON devdeck.board_posts;
CREATE POLICY board_posts_delete ON devdeck.board_posts
  FOR DELETE TO authenticated
  USING (
    devdeck.is_owner()
    OR (
      user_id = auth.uid()
      AND NOT devdeck.is_news_board(board_id)
      AND EXISTS (
        SELECT 1 FROM devdeck.boards b
        WHERE b.id = board_id
          AND b.is_active
          AND devdeck.role_at_least(b.write_role)
      )
    )
  );

DO $$
DECLARE
  news_id UUID;
  header_id UUID;
  footer_id UUID;
BEGIN
  SELECT id INTO news_id FROM devdeck.boards WHERE slug = 'news';

  SELECT id INTO header_id
  FROM devdeck.menus
  WHERE location = 'header' AND parent_id IS NULL AND label = '커뮤니티'
  LIMIT 1;

  IF header_id IS NOT NULL THEN
    INSERT INTO devdeck.menus (parent_id, board_id, label, label_key, labels, href, location, view_role, is_active, sort_order)
    SELECT header_id, news_id, '뉴스', 'mega.community.news', '{"ko":"뉴스","en":"News"}'::jsonb, NULL, 'header', 'visitor', true, 5
    WHERE NOT EXISTS (
      SELECT 1 FROM devdeck.menus WHERE parent_id = header_id AND (label = '뉴스' OR label_key = 'mega.community.news')
    );

    UPDATE devdeck.menus
    SET board_id = news_id,
        href = NULL,
        label_key = 'mega.community.news',
        labels = COALESCE(labels, '{}'::jsonb) || '{"ko":"뉴스","en":"News"}'::jsonb,
        is_active = true,
        view_role = 'visitor',
        sort_order = 5
    WHERE parent_id = header_id AND (label = '뉴스' OR label_key = 'mega.community.news');
  END IF;

  SELECT id INTO footer_id
  FROM devdeck.menus
  WHERE location = 'footer' AND parent_id IS NULL AND label = '커뮤니티'
  LIMIT 1;

  IF footer_id IS NOT NULL THEN
    INSERT INTO devdeck.menus (parent_id, board_id, label, label_key, labels, href, location, view_role, is_active, sort_order)
    SELECT footer_id, news_id, '뉴스', 'mega.community.news', '{"ko":"뉴스","en":"News"}'::jsonb, NULL, 'footer', 'visitor', true, 5
    WHERE NOT EXISTS (
      SELECT 1 FROM devdeck.menus WHERE parent_id = footer_id AND (label = '뉴스' OR label_key = 'mega.community.news')
    );

    UPDATE devdeck.menus
    SET board_id = news_id,
        href = NULL,
        label_key = 'mega.community.news',
        labels = COALESCE(labels, '{}'::jsonb) || '{"ko":"뉴스","en":"News"}'::jsonb,
        is_active = true,
        view_role = 'visitor',
        sort_order = 5
    WHERE parent_id = footer_id AND (label = '뉴스' OR label_key = 'mega.community.news');
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
