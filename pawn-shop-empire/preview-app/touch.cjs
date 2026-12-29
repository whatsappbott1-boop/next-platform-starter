/** Where to touch the element with this name, in page units, or null while something covers it. */
exports.find = (page, name) => page.evaluate(n => {
  for (const e of [...document.querySelectorAll(`[data-name="${n}"]`)].reverse()) {
    if (e.classList.contains('blocked')) continue
    e.scrollIntoViewIfNeeded?.()
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
    if (r.width && top && e.contains(top)) return [x, y]
  }
  return null
}, name)
