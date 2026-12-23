import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { TABS, isTabPath, type TabIcon } from '../routes'

// 线性图标：工厂=带烟囱的厂房、看板=三根柱子、我的=人形；当前页着色
const ICONS: Record<TabIcon, ReactNode> = {
  plant: (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        d="M4 20V10l5 3v-3l5 3v-3l6 3.5V20H4z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M14 7V4h3v6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  ),
  board: (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M5 20V11M12 20V5M19 20v-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M3.5 20h17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  ),
  mine: (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  ),
}

// 底部导航：图标在上、文字在下；压入页隐藏，把一屏让给内容
function TabBar() {
  const { pathname } = useLocation()
  if (!isTabPath(pathname)) {
    return null
  }

  return (
    <nav className="tabBar" aria-label="主导航">
      {TABS.map((tab) => (
        <NavLink
          key={tab.path}
          to={tab.path}
          end={tab.path === '/'}
          className={({ isActive }) => `tabItem${isActive ? ' active' : ''}`}
        >
          <span className="tabIcon">{ICONS[tab.icon]}</span>
          <span className="tabLabel">{tab.label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

export default TabBar
