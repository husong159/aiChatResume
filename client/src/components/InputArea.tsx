import { useEffect, useRef, useState } from 'react'

interface Props {
  loading: boolean
  onSend: (text: string) => void
  onStop: () => void
}

export default function InputArea({ loading, onSend, onStop }: Props) {
  const [value, setValue] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  // 移动端（窄屏或触屏）：Enter 保留换行，靠「发送」按钮提交；占位提示精简为「请输入」
  const [isMobile, setIsMobile] = useState(
    () => window.matchMedia('(pointer: coarse), (max-width: 768px)').matches,
  )

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse), (max-width: 768px)')
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // 输入框跟着内容长高，最多长到 160px
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [value])

  const submit = () => {
    const text = value.trim()
    if (!text || loading) return
    onSend(text)
    setValue('')
  }

  return (
    <div className="composer">
      <textarea
        ref={textareaRef}
        rows={1}
        value={value}
        placeholder={isMobile ? '请输入' : '输入消息，Enter 发送，Shift + Enter 换行'}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          // isComposing：中文输入法选词时按 Enter 不算发送
          if (isMobile) return
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
      />

      {loading ? (
        <button type="button" className="btn stop" onClick={onStop}>
          停止
        </button>
      ) : (
        <button type="button" className="btn send" onClick={submit} disabled={!value.trim()}>
          发送
        </button>
      )}
    </div>
  )
}
