// 路由路径与链接地址的唯一来源
export const ROUTE_PATHS = {
  plants: '/',
  plant: '/plant/:id',
  board: '/board',
  mine: '/mine',
} as const

// 底部三个页签：工厂、看板、我的（顺序即导航顺序）
export const TABS = [
  { path: ROUTE_PATHS.plants, label: '工厂', icon: 'plant' },
  { path: ROUTE_PATHS.board, label: '看板', icon: 'board' },
  { path: ROUTE_PATHS.mine, label: '我的', icon: 'mine' },
] as const

export type TabIcon = (typeof TABS)[number]['icon']

// 页签根页显示底部导航；工厂详情是压入页，按微信惯例隐藏页签、留返回
const TAB_PATHS: readonly string[] = [ROUTE_PATHS.plants, ROUTE_PATHS.board, ROUTE_PATHS.mine]

export function isTabPath(pathname: string): boolean {
  return TAB_PATHS.includes(pathname)
}

/** 工厂详情地址：id 来自数据（小写字母/数字/连字符），拼之前照样转义，防注入与断链 */
export function plantPath(id: string): string {
  return `/plant/${encodeURIComponent(id)}`
}
