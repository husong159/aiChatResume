import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  initialTitle: string
  onCancel: () => void
  onConfirm: (title: string) => void
}

export default function EditTitleModal({ initialTitle, onCancel, onConfirm }: Props) {
  const [value, setValue] = useState(initialTitle)
  const inputRef = useRef<HTMLInputElement>(null)

  // 打开弹窗自动聚焦并全选，方便直接改名
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.focus()
    el.select()
  }, [])

  // Esc 关闭
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onCancel])

  const submit = () => {
    const text = value.trim()
    if (!text) return
    onConfirm(text)
  }

  // 挂到 body 下：移动端侧边栏是带 transform 的抽屉，fixed 弹窗若留在里面会被抽屉定位/裁剪
  return createPortal(
    <div className="modal-mask" onMouseDown={onCancel}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="编辑对话名称"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h3 className="modal-title">编辑对话名称</h3>
        <input
          ref={inputRef}
          className="modal-input"
          type="text"
          value={value}
          maxLength={40}
          placeholder="请输入对话名称"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            // 中文输入法选词时按 Enter 不算提交
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
        />
        <div className="modal-actions">
          <button type="button" className="modal-btn cancel" onClick={onCancel}>
            取消
          </button>
          <button
            type="button"
            className="modal-btn confirm"
            onClick={submit}
            disabled={!value.trim()}
          >
            保存
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
