// 接口基址：构建/运行时由 VITE_QTPLANT_API_BASE_URL 提供，缺省连本机 provider（8080）。
export const API_BASE_URL: string = (
  import.meta.env.VITE_QTPLANT_API_BASE_URL || 'http://localhost:8080'
).replace(/\/+$/, '')

/** 手机网络下 8 秒足够出结果；卡住就让用户重试，不要一直转圈 */
export const DEFAULT_TIMEOUT_MS = 8000

export type ApiErrorKind = 'network' | 'timeout' | 'http' | 'parse' | 'payload'

/**
 * 服务层唯一的错误类型。message 一律是能直接给用户看的中文，
 * 不把浏览器的 `Failed to fetch` 或原始堆栈漏到界面。
 */
export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status?: number

  constructor(message: string, kind: ApiErrorKind, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
}

/** 给页面用的兜底文案：认得的错误照原话显示，认不得的也别把异常抖出去 */
export function errorMessage(error: unknown, fallback = '服务暂时不可用，请稍后重试'): string {
  if (error instanceof ApiError) {
    return error.message
  }
  return fallback
}

function statusMessage(status: number): string {
  if (status === 404) {
    return '没找到要的数据，可能已下架'
  }
  if (status === 400 || status === 422) {
    return '提交的内容不合格，请检查后重试'
  }
  if (status >= 500) {
    return '工厂服务暂时不可用，请稍后重试'
  }
  return `请求失败（${status}）`
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json()
    if (body && typeof body === 'object' && 'error' in body) {
      const message = (body as { error?: unknown }).error
      if (typeof message === 'string' && message.trim() !== '') {
        return message
      }
    }
  } catch {
    // 错误体不是 JSON：退回状态码口径
  }
  return statusMessage(response.status)
}

export interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: unknown
  timeoutMs?: number
}

/** 所有请求的唯一出口：拼基址、带超时、把失败收敛成 ApiError */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, timeoutMs = DEFAULT_TIMEOUT_MS } = options
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers:
        body === undefined
          ? { Accept: 'application/json' }
          : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (error) {
    // 主动 abort 才是超时；其余都按网络不可达处理（两者给的话术不同）
    if (controller.signal.aborted) {
      throw new ApiError('请求超时了，请稍后重试', 'timeout')
    }
    if (error instanceof ApiError) {
      throw error
    }
    throw new ApiError('连不上工厂服务，请检查网络后重试', 'network')
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    throw new ApiError(await readErrorMessage(response), 'http', response.status)
  }

  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError('服务返回的内容看不懂，请稍后重试', 'parse')
  }
}

/** 健康检查：GET /healthz，任何非 2xx 都按 ApiError 抛出 */
export async function checkHealth(): Promise<void> {
  await apiRequest<unknown>('/healthz')
}

/** 取对象：载荷形状不对就当协议错误，不在页面里 undefined 满天飞 */
export function asObject(value: unknown, what: string): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  throw new ApiError(`${what}的数据格式不对`, 'payload')
}

export function asText(value: unknown, what: string): string {
  if (typeof value === 'string' && value.trim() !== '') {
    return value
  }
  throw new ApiError(`${what}的数据格式不对`, 'payload')
}

export function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}
