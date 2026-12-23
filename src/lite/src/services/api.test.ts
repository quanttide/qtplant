// 请求封装：超时、错误映射、基址——界面只认 ApiError 的中文 message
import { afterEach, describe, expect, it, vi } from 'vitest'
import { API_BASE_URL, ApiError, apiRequest, checkHealth } from './api'

function stubJson(body: unknown, status = 200) {
  const mock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('apiRequest', () => {
  it('GET 拼上基址，带 Accept 头', async () => {
    const mock = stubJson({ plants: [] })
    await apiRequest('/plants')
    expect(mock).toHaveBeenCalledTimes(1)
    const [url, init] = mock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`${API_BASE_URL}/plants`)
    expect(init.method).toBe('GET')
    expect((init.headers as Record<string, string>).Accept).toBe('application/json')
    expect(init.body).toBeUndefined()
  })

  it('POST 把 body 序列化成 JSON 并声明 Content-Type', async () => {
    const mock = stubJson({ order: { id: 'ord-1' } })
    const payload = { plantId: 'anhui-fasteners', items: [{ product: '六角螺栓', qty: 1, unitPrice: 0.8 }], dueDate: '2026-12-30' }
    await apiRequest('/orders', { method: 'POST', body: payload })
    const [, init] = mock.mock.calls[0] as [string, RequestInit]
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify(payload))
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json')
  })

  it('业务错误体里的 error 就是给用户看的话', async () => {
    stubJson({ error: '工厂不存在' }, 404)
    await expect(apiRequest('/plants/nope')).rejects.toMatchObject({
      kind: 'http',
      status: 404,
      message: '工厂不存在',
    })
  })

  it('错误体不是 JSON 时按状态码给中文，不漏英文原文', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: () => Promise.reject(new SyntaxError('Unexpected token <')),
      }),
    )
    const error = await apiRequest('/plants').catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).message).toBe('工厂服务暂时不可用，请稍后重试')
    expect((error as ApiError).message).not.toMatch(/token|fetch|Syntax/i)
  })

  it('网络不通：翻成「连不上工厂服务」', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const error = await apiRequest('/plants').catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).kind).toBe('network')
    expect((error as ApiError).message).toBe('连不上工厂服务，请检查网络后重试')
  })

  it('超时：到点 abort，给「请求超时了」而不是浏览器原文', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'))
            })
          }),
      ),
    )
    const pending = apiRequest('/plants', { timeoutMs: 500 })
    const assertion = expect(pending).rejects.toMatchObject({ kind: 'timeout', message: '请求超时了，请稍后重试' })
    await vi.advanceTimersByTimeAsync(500)
    await assertion
  })

  it('成功但载荷不是 JSON：解析错误单独归类', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.reject(new SyntaxError('bad')) }),
    )
    await expect(apiRequest('/plants')).rejects.toMatchObject({ kind: 'parse', message: '服务返回的内容看不懂，请稍后重试' })
  })

  it('基址末尾的斜杠不会拼出双斜杠', async () => {
    expect(API_BASE_URL.endsWith('/')).toBe(false)
    const mock = stubJson({})
    await apiRequest('/healthz')
    expect((mock.mock.calls[0] as [string])[0]).toBe(`${API_BASE_URL}/healthz`)
  })

  it('checkHealth 打的就是 /healthz', async () => {
    const mock = stubJson({})
    await checkHealth()
    expect((mock.mock.calls[0] as [string])[0]).toBe(`${API_BASE_URL}/healthz`)
  })
})
