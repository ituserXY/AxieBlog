export interface Readiness {
  status: 'ready' | 'unavailable'
  checks: { database: boolean; storage: boolean }
}

export type ArticleNode = {
  type: string
  text?: string
  marks?: string[]
  src?: string
  level?: number
  checked?: boolean
  content?: ArticleNode[]
}
export type PostInfo = {
  slug: string
  title: string
  summary: string
  category: string
  tags: string[]
  pinned: boolean
  publishedAt: string
  updatedAt: string
}
export type Publication = PostInfo & {
  id: string
  live: boolean
  sourceRevision: number
  generation: number
}
export type Article = PostInfo & {
  body: ArticleNode
  previous: Pick<PostInfo, 'title' | 'slug'> | null
  next: Pick<PostInfo, 'title' | 'slug'> | null
}
