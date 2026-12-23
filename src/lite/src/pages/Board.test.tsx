// 生产看板：三个大字、空态一句人话、出错可重试
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from '../App'
import { routesFetch } from '../test/fetch'
import { testPlants, testSummary } from '../test/fixtures'

let routes: Record<string, unknown>
let fetchMock: ReturnType<typeof routesFetch>

beforeEach(() => {
  routes = {
    'GET /orders/summary?plantId=anhui-fasteners': testSummary,
    'GET /plants': { plants: testPlants },
  }
  fetchMock = routesFetch(routes)
  window.history.pushState({}, '', '/board?plantId=anhui-fasteners')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('生产看板', () => {
  it('一屏三个数：本月下单、产量最高、下单最多', async () => {
    render(<App />)
    const list = await screen.findByRole('region', { name: '本月三个数' })
    expect(list).toHaveTextContent('本月下单')
    expect(list).toHaveTextContent('4200件')
    expect(list).toHaveTextContent('产量最高')
    expect(list).toHaveTextContent('六角螺栓')
    expect(list).toHaveTextContent('下单最多')
    expect(list).toHaveTextContent('2026-12-18')
    const urls = fetchMock.mock.calls.map(([url]) => String(url))
    expect(urls.some((url) => url.endsWith('/orders/summary?plantId=anhui-fasteners'))).toBe(true)
  })

  it('还没有订单：只写一句人话，不摆一排 0', async () => {
    routes['GET /orders/summary?plantId=anhui-fasteners'] = {
      plantId: 'anhui-fasteners',
      count: 0,
      topProduct: null,
      busiestDay: null,
    }
    render(<App />)
    expect(await screen.findByText('还没有订单')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '本月三个数' })).toBeNull()
    expect(screen.queryByText('0')).toBeNull()
  })

  it('地址里没带 plantId：先取工厂清单，默认看第一家', async () => {
    window.history.pushState({}, '', '/board')
    render(<App />)
    expect(await screen.findByText('安徽紧固件厂')).toBeInTheDocument()
    const urls = fetchMock.mock.calls.map(([url]) => String(url))
    expect(urls.some((url) => url.endsWith('/orders/summary?plantId=anhui-fasteners'))).toBe(true)
  })

  it('一家厂都没收录：说清楚，不去请求看板', async () => {
    window.history.pushState({}, '', '/board')
    routes['GET /plants'] = { plants: [] }
    render(<App />)
    expect(await screen.findByText('还没有收录工厂')).toBeInTheDocument()
    const urls = fetchMock.mock.calls.map(([url]) => String(url))
    expect(urls.some((url) => url.includes('/orders/summary'))).toBe(false)
  })

  it('连不上：中文提示 + 重试', async () => {
    delete routes['GET /orders/summary?plantId=anhui-fasteners']
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('连不上工厂服务，请检查网络后重试')
    routes['GET /orders/summary?plantId=anhui-fasteners'] = testSummary
    fireEvent.click(screen.getByRole('button', { name: '重新加载' }))
    expect(await screen.findByRole('region', { name: '本月三个数' })).toBeInTheDocument()
  })

  it('页签根页保留底部导航', async () => {
    render(<App />)
    expect(await screen.findByRole('navigation', { name: '主导航' })).toBeInTheDocument()
  })
})
