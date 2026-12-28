import { z } from 'zod'

// Only documents that round-trip through the phone editor may be replaced.
const text = z.strictObject({ type: z.literal('text'), text: z.string().min(1) })
const paragraph = z.strictObject({ type: z.literal('paragraph'), content: z.tuple([text]).optional() })
const task = z.strictObject({
  type: z.literal('taskItem'),
  attrs: z.strictObject({ checked: z.boolean() }),
  content: z.tuple([paragraph]),
})
const tasks = z.strictObject({ type: z.literal('taskList'), content: z.array(task).min(1) })
const image = z.strictObject({
  type: z.literal('image'),
  attrs: z.strictObject({
    src: z.string().regex(/^\/api\/v1\/assets\/[a-f0-9-]{36}$/),
    alt: z.null().optional(),
    title: z.null().optional(),
    width: z.null().optional(),
    height: z.null().optional(),
  }),
})
export const simpleDocument = z.strictObject({
  type: z.literal('doc'),
  content: z.array(z.union([paragraph, tasks, image])).min(1),
})
