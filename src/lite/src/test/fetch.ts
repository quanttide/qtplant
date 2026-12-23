// 页面测试的 fetch 桩：按「方法 + 路径」回包，不碰真网络
import { vi } from 'vitest'

export interface StubReply {
  status?: number
  body?: unknown
}

export type FetchHandler = (method: string, path: string) => StubReply | undefined

/** 没命中的请求按网络不通处理（fetch 抛 TypeError），页面应该给中文提示 */
export function stubFetch(handler: FetchHandler) {
  const mock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = String(input).replace(/^https?:\/\/[^/]+/, '')
    const reply = handler(method, path)
    if (reply === undefined) {
      throw new TypeError('Failed to fetch')
    }
    const status = reply.status ?? 200
    return {
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(reply.body ?? {}),
    } as Response
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

/** 路由表形式：键是 "GET /plants" 这种，值可直接给 body，也可给 {status, body} */
export function routesFetch(routes: Record<string, unknown>) {
  return stubFetch((method, path) => {
    const key = `${method} ${path}`
    if (!(key in routes)) {
      return undefined
    }
    const value = routes[key]
    if (value && typeof value === 'object' && 'body' in value && 'status' in value) {
      return value as StubReply
    }
    return { body: value }
  })
}
