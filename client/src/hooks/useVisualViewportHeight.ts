import { useEffect } from 'react'

/**
 * 移动端软键盘弹起时：
 * - Android Chrome 配合 viewport 的 interactive-widget=resizes-content 会缩小布局视口；
 * - iOS Safari 不会改变 100vh，但 visualViewport 会缩小。
 * 把可视高度写入 CSS 变量 --app-height，.app 跟着收缩，输入框就不会被键盘挡住。
 */
export function useVisualViewportHeight() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return

    const root = document.documentElement
    const update = () => {
      root.style.setProperty('--app-height', `${Math.round(vv.height)}px`)
    }

    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    window.addEventListener('resize', update)

    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      root.style.removeProperty('--app-height')
    }
  }, [])
}
