// 我的：占位页。先把「没做」说清楚，不做假登录、不放假按钮
export default function Mine() {
  return (
    <div className="page">
      <header className="pageHead">
        <h1>我的</h1>
      </header>
      <div className="notice">
        <p>登录与个人设置还没做</p>
        <p className="hint">现在不需要登录也能看工厂、下单、看生产看板</p>
      </div>
    </div>
  )
}
