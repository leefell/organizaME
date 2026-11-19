export const fieldInput =
  'min-h-11 w-full rounded-btn bg-surface-2 px-3 text-body text-ink outline-none placeholder:text-ink-soft focus-visible:outline-2 focus-visible:outline-accent-ink'

/** "a, b , c" → ['a','b','c'] */
export const splitWords = (s: string) =>
  s
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean)
