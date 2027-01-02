export const NOTICE_BOARD_SLUG = "notice"
export const NEWS_BOARD_SLUG = "news"
export const COMMUNITY_LATEST_LIMIT = 5

export function isNewsBoard(board: { slug?: string | null } | null | undefined) {
  return board?.slug === NEWS_BOARD_SLUG
}
