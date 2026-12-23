// 工厂清单页：卡片信息齐、点卡进详情、空态与出错都有话说
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from '../App'
import { routesFetch } from '../test/fetch'
import { testPlants } from '../test/fixtures'

let routes: Record<string, unknown>

beforeEach(() => {
  routes = { 'GET /plants': { plants: testPlants } }
  routesFetch(routes)
  window.history.pushState({}, '', '/')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('工厂清单页', () => {
  it('每张卡给出厂名、一句介绍、产能', async () => {
    render(<App />)
    expect(await screen.findByText('安徽紧固件厂')).toBeInTheDocument()
    expect(screen.getByText('专做汽车紧固件，小批量也接')).toBeInTheDocument()
    expect(screen.getByText('产能 每月 120 万件')).toBeInTheDocument()
    expect(screen.getByText('纸箱包装 · 滁州')).toBeInTheDocument()
  })

  it('没有产能就写「产能待确认」，不留空行', async () => {
    render(<App />)
    await screen.findByText('南京齿轮厂')
    expect(screen.getByText('产能待确认')).toBeInTheDocument()
  })

  it('卡片链到工厂详情', async () => {
    render(<App />)
    const link = await screen.findByRole('link', { name: '安徽紧固件厂 工厂详情' })
    expect(link).toHaveAttribute('href', '/plant/anhui-fasteners')
  })

  it('一家厂都没收录：说清楚，不显示空白页', async () => {
    routes['GET /plants'] = { plants: [] }
    render(<App />)
    expect(await screen.findByText('还没有收录工厂')).toBeInTheDocument()
  })

  it('连不上服务：中文提示 + 一个重新加载按钮', async () => {
    delete routes['GET /plants']
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('连不上工厂服务，请检查网络后重试')
    routes['GET /plants'] = { plants: testPlants }
    fireEvent.click(screen.getByRole('button', { name: '重新加载' }))
    expect(await screen.findByText('安徽紧固件厂')).toBeInTheDocument()
  })
})
