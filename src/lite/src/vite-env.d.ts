/// <reference types="vite/client" />

// 构建注入的环境变量（标准 VITE_ 前缀）：接口基址缺省由 services/api.ts 回落到本机 8080
interface ImportMetaEnv {
  readonly VITE_QTPLANT_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
