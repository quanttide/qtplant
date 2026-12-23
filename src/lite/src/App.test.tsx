// 壳的冒烟测试：三个页签、未知路径回工厂、我的页把「没做」说清楚
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import App from './App'
import { routesFetch } from './test/fetch'
import { testPlants } from './test/fixtures'

beforeEach(() => {
  routesFetch({
    'GET /plants': { plants: testPlants },
    'GET /orders/summary?plantId=anhui-fasteners': {
      plantId: 'anhui-fasteners',
      count: 0,
      topProduct: null,
      busiestDay: null,
    },
  })
  window.history.pushState({}, '', '/')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('应用外壳', () => {
  it('底部三个页签：工厂 → 看板 → 我的', () => {
    render(<App />)
    const nav = screen.getByRole('navigation', { name: '主导航' })
    expect(nav.querySelectorAll('.tabItem')).toHaveLength(3)
    for (const label of ['工厂', '看板', '我的']) {
      expect(within(nav).getByText(label)).toBeInTheDocument()
    }
  })

  it('我的：占位说明，不做假登录', () => {
    window.history.pushState({}, '', '/mine')
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: '我的' })).toBeInTheDocument()
    expect(screen.getByText('登录与个人设置还没做')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('未知路径回工厂清单', async () => {
    window.history.pushState({}, '', '/whatever')
    render(<App />)
    expect(await screen.findByText('安徽紧固件厂')).toBeInTheDocument()
  })
})
