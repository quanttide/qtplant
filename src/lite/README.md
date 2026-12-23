# qtplant-lite

量潮工厂中心的手机端：看工厂、给工厂下单、看生产看板。制造业教学仓的示范端，业务只有这三件事。

## 这端是什么

厂长与采购在手机上打开的一屏应用（React 19 + Vite + TypeScript）：

- **工厂清单** —— 收录了哪些厂，每张卡说清厂名、一句话介绍、产能；点卡进详情；
- **工厂详情 + 下单** —— 看厂的事实与产品，填产品 / 数量 / 单价（可增删行），选要货日期，提交拿单号；
- **生产看板** —— 一屏三个数：本月下单件数、产量最高的产品、下单最多的一天，不画图；
- **我的** —— 占位页，明说「登录与个人设置还没做」，不做假登录。

界面上只守一条：手机竖屏一屏看完当前页的主要动作，**一个屏幕只有一个主要按钮**。
底部三个页签（工厂 / 看板 / 我的），工厂详情是压入页（带返回、隐藏页签）。

## 怎么起

```bash
cd src/lite
npm install
npm run dev        # http://localhost:5173
npm run build      # tsc -b && vite build，产物在 dist/
npm run preview    # 预览产物
npm test           # vitest run
npm run lint       # eslint（flat config）
```

接口基址取环境变量 `VITE_QTPLANT_API_BASE_URL`，缺省 `http://localhost:8080`：

```bash
VITE_QTPLANT_API_BASE_URL=https://api.example.com/qtplant npm run build
```

产物按 `es2017` 编译：手机多在微信内置浏览器打开，老内核解析不了 `?.`、`??` 这类语法，整包不执行就是白屏。

## 依赖哪个接口

qtplant-provider（并行实现中），契约如下，错误体统一 `{"error":"…"}`：

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/healthz` | 健康检查 |
| GET | `/plants` | `{"plants":[{…}]}`，工厂清单 |
| GET | `/plants/{id}` | 单厂；直接给字段或包一层 `{"plant":{…}}` 都认 |
| POST | `/orders` | body `{plantId,items:[{product,qty,unitPrice}],dueDate}`，201 回 `{"order":{…}}` |
| GET | `/orders?plantId=` | `{"orders":[…]}` |
| GET | `/orders/summary?plantId=` | `{plantId,count,topProduct,busiestDay}`，看板三数 |

工厂字段：`id,name,category,city,address,capacity,products:[{name,unit,price}],contact,notes`。缺字段按规范显示「待确认」，不编值。
看板不带 `plantId` 时先拉工厂清单、默认看第一家，不做多厂切换。

## 三个页面

| 路由 | 页面 | 主要动作 |
|------|------|---------|
| `/` | `pages/Plants.tsx` | 看工厂卡片，点卡进详情 |
| `/plant/:id` | `pages/PlantDetail.tsx` | 填产品 / 数量 / 单价 + 要货日期，提交；成功当场显示「已下单 · 单号 ord-x」 |
| `/board` | `pages/Board.tsx` | 一眼看完本月三个数；没有订单就写「还没有订单」 |
| `/mine` | `pages/Mine.tsx` | 占位：登录与个人设置还没做 |

## 工程结构

```
src/lite/
├── index.html               # 手机 viewport，无 JS 时也有「正在加载工厂…」兜底
├── vite.config.ts           # React 插件 + es2017 产物
├── vitest.config.ts         # jsdom + jest-dom 断言
├── eslint.config.js         # eslint 9 flat config
├── src/
│   ├── App.tsx              # 壳：内容区 + 底部页签
│   ├── routes.ts            # 路由与页签的唯一来源
│   ├── main.tsx
│   ├── index.css / App.css  # 设计令牌 + 移动端版式
│   ├── pages/               # Plants / PlantDetail / Board / Mine
│   ├── components/TabBar.tsx
│   ├── services/
│   │   ├── api.ts           # fetch 封装：基址、8 秒超时、错误映射成人话
│   │   ├── plants.ts        # GET /plants、GET /plants/{id}
│   │   └── orders.ts        # POST /orders、GET /orders、GET /orders/summary
│   ├── models/              # 工厂与订单的类型、金额、表单行校验
│   └── test/                # 夹具与 fetch 桩
```

## 出错时说什么

服务层只有一种错误：`ApiError`，`message` 一律是能直接给用户看的中文。

| 情况 | 界面上的话 |
|------|-----------|
| 网络不通 | 连不上工厂服务，请检查网络后重试 |
| 8 秒没回 | 请求超时了，请稍后重试 |
| 4xx / 5xx 带 `{"error"}` | 原样用服务端那句 |
| 5xx 没有错误体 | 工厂服务暂时不可用，请稍后重试 |
| 载荷不是 JSON | 服务返回的内容看不懂，请稍后重试 |
| 形状不对（缺 plants 等） | …的数据格式不对 |

## 测试

- 服务层：请求地址与载荷、超时、网络断开、错误体映射、载荷校验（`services/*.test.ts`）；
- 模型：表单行校验、要货日期、金额、工厂展示口径（`models/*.test.ts`）；
- 页面：清单渲染与跳转、下单成功显示单号、增删行、日期校验、看板空态与出错重试（`pages/*.test.tsx`）；
- 壳：三个页签、未知路径回工厂、我的占位（`App.test.tsx`）。

`npm test` 里 fetch 全部 mock，不发真请求。

## 约定

- 不 commit、不发版由仓的流水线管；本目录只负责源码。
- 文案与错误一律中文，不用「加载失败」这种没有下文的词。
- 数字大字、不做图表；空数据写一句人话（「还没有订单」）。
