# 工厂中心站点

量潮工厂中心（qtplant）的 site 端：一页讲清「工厂中心做什么、给谁用、已收录哪几家」，配一份工厂数据和一套收录规范。线上地址预留 <https://plant.quanttide.com>。

纯静态页面，样式内联在 HTML 里，不引 npm、不搭构建链。改文案直接改 HTML，改工厂信息只改 `data/plants.json`。

## 目录

```
src/site/
├── index.html      # 宣传页：中心做什么、给谁用、已收录的工厂
├── 404.html        # 404 页
├── README.md
└── data/
    ├── plants.json # 工厂数据（唯一事实源）
    └── schema.md   # 收录一家新厂要填什么
```

## 本地看

在 `src/site/` 目录起一个静态服务：

```bash
cd src/site
python3 -m http.server 8000
```

打开 <http://localhost:8000/>。首页的「已收录」用 `fetch` 读 `data/plants.json`，所以不能直接双击 HTML 用 `file://` 打开，必须走 http。

## 数据唯一事实源

工厂信息只活在 `data/plants.json`。首页不写死名单，而是直接渲染这份文件，所以：

- 加厂、改厂、删厂，只动 `data/plants.json`；
- 不要在 `index.html` 里再抄一份厂名、产能、价格，抄了就会两处不一致。

目前文件里是两家虚构样例（id 以 `demo-` 开头，首页标「示例」），等第一家真实工厂收录时替换。**不要**把样例里的厂名、电话、地址当成真实企业信息。

## 加一家厂

1. 按 `data/schema.md` 的字段表，在 `data/plants.json` 的数组里追加一个对象；真实工厂的 `id` 不用 `demo-` 前缀，并删掉对应的样例对象。
2. 校验 JSON（在 `src/site/` 下）：

   ```bash
   python3 -c "import json;json.load(open('data/plants.json'))"
   ```

3. 刷新首页，确认新厂出现在「已收录」里。
4. 没核实过的产能、价格、电话不要写；宁可先不收录，也不填猜的数。
