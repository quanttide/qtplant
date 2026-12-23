import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 工厂中心 Lite：手机端优先。
// 接口基址走标准 VITE_ 前缀（import.meta.env.VITE_QTPLANT_API_BASE_URL），缺省在 services/api.ts 里回落到本机 8080。
export default defineConfig({
  plugins: [react()],
  build: {
    // 手机多在微信内置浏览器打开：压到 es2017，让 esbuild 把 `?.`、`??` 这类 ES2020 语法降级，
    // 否则老 X5 内核解析即抛、整包不执行，表现为白屏。
    target: 'es2017',
  },
})
