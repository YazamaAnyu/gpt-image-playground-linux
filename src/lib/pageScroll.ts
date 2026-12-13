let container: HTMLElement | null = null

/**
 * 页面的滚动容器。浏览器原生是经典滚动条时（main.tsx 标记的 data-classic-scrollbar），页面在 App 的 `[data-page-scroll]` 里滚动、窗口本身不滚动，
 * 这样顶栏和客户端的标题栏能盖住滚动条那一列；悬浮滚动条下仍滚动窗口
 */
export function getPageScroller(): HTMLElement | Window {
  if (!('classicScrollbar' in document.documentElement.dataset)) return window
  if (!container?.isConnected) container = document.querySelector<HTMLElement>('[data-page-scroll]')
  return container ?? window
}

export function getPageScrollTop() {
  const scroller = getPageScroller()
  return scroller instanceof Window ? scroller.scrollY : scroller.scrollTop
}

// 画廊和 Agent 共用同一个滚动容器，各自记住离开时的位置，切回来时恢复，
// 避免画廊滚到顶部后 Agent 也在顶部、或 Agent 滚到底后画廊也在底部。
let positions: Record<'gallery' | 'agent', number | null> = { gallery: null, agent: null }

export function rememberPageScroll(mode: 'gallery' | 'agent', top: number) {
  positions = { ...positions, [mode]: Math.max(0, top) }
}

/** 取出并清除某个模式记住的位置，只在视图挂载时消费一次 */
export function takePageScroll(mode: 'gallery' | 'agent') {
  const top = positions[mode]
  positions = { ...positions, [mode]: null }
  return top
}

export function resetPageScrollMemory() {
  positions = { gallery: null, agent: null }
}
