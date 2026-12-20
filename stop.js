/**
 * 一键清理本项目的残留进程：
 *  - 结束占用 4000（后端）和 5173（前端 vite）的进程
 *  - 清掉 vite 的 .vite 预打包缓存和命令锁
 *
 * 什么时候用：
 *  1. 再次 npm run dev 报 command-lock / 端口被占用
 *  2. 关过终端、重启过 Trae，怀疑有孤儿进程还在后台
 *  用法：在项目根目录执行  npm run stop
 */
const { execSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const PORTS = [4000, 5173]

for (const port of PORTS) {
  let lines
  try {
    lines = execSync(`netstat -ano -p tcp | findstr LISTENING | findstr :${port}`, {
      encoding: 'utf8',
    })
  } catch {
    console.log(`端口 ${port} 当前没有监听进程`)
    continue
  }

  const pids = [
    ...new Set(
      lines
        .split(/\r?\n/)
        .map((l) => l.trim().split(/\s+/).pop())
        .filter(Boolean),
    ),
  ]

  for (const pid of pids) {
    try {
      execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' })
      console.log(`已结束端口 ${port} 上的进程 PID ${pid}`)
    } catch {
      console.log(`PID ${pid} 已退出，跳过`)
    }
  }
}

// 清掉 vite 缓存和锁文件，避免残留锁导致 command-lock 误判
const viteCache = path.join(__dirname, 'client', 'node_modules', '.vite')
fs.rmSync(viteCache, { recursive: true, force: true })
console.log('已清理 vite 缓存与锁')
console.log('清理完成，可以重新 npm run dev 了')
