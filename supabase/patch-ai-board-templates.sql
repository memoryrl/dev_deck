-- AI 글쓰기 양식 캐시. 게시판×템플릿당 한 건. 재실행해도 안전하다.

CREATE TABLE IF NOT EXISTS devdeck.ai_board_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id UUID NOT NULL REFERENCES devdeck.boards(id) ON DELETE CASCADE,
  template_id TEXT NOT NULL,
  html TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ai_board_templates_template_id_format CHECK (template_id ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT ai_board_templates_board_template_unique UNIQUE (board_id, template_id)
);

ALTER TABLE devdeck.ai_board_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_board_templates_select ON devdeck.ai_board_templates;
CREATE POLICY ai_board_templates_select ON devdeck.ai_board_templates
  FOR SELECT TO authenticated
  USING (true);

-- 쓰기는 서버(서비스 롤)만 한다. 회원에게 INSERT/UPDATE 를 열어 두면 anon key + 자기 토큰으로
-- REST 를 직접 불러 아무 게시판의 양식이나 덮어쓸 수 있다(글쓰기 권한 검사를 건너뛴다).
DROP POLICY IF EXISTS ai_board_templates_insert ON devdeck.ai_board_templates;
DROP POLICY IF EXISTS ai_board_templates_update ON devdeck.ai_board_templates;

REVOKE ALL ON TABLE devdeck.ai_board_templates FROM anon, authenticated, PUBLIC;
GRANT SELECT ON TABLE devdeck.ai_board_templates TO authenticated;
GRANT ALL ON TABLE devdeck.ai_board_templates TO service_role;
