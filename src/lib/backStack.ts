/**
 * مكدّس «الرجوع» لزر/إيماءة الرجوع بالأندرويد: كل ورقة سفلية مفتوحة تسجّل
 * دالة إغلاقها (عبر SheetHandle)، والرجوع يغلق الأعلى أولًا قبل ما يرجع صفحة.
 */
const stack: { current: () => void }[] = []

export function pushBackHandler(ref: { current: () => void }): () => void {
  stack.push(ref)
  return () => {
    const i = stack.lastIndexOf(ref)
    if (i >= 0) stack.splice(i, 1)
  }
}

/** يغلق آخر ورقة مفتوحة — يرجّع false لو ما فيه شي مفتوح. */
export function runTopBackHandler(): boolean {
  const top = stack[stack.length - 1]
  if (!top) return false
  top.current()
  return true
}
