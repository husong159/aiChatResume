export type Role = 'user' | 'assistant'

export interface Message {
  id: string
  role: Role
  content: string
  createdAt: number
}

export interface Session {
  id: string
  title: string
  /** 是否手动编辑过标题：为 true 时不再被「第一条消息自动生成标题」覆盖 */
  customTitle?: boolean
  messages: Message[]
  createdAt: number
  updatedAt: number
}
