# 饭比比 · 外卖比价

对比美团外卖、京东外卖和淘宝闪购的同款商品到手价，查看最低价、价差和预计送达时间。可以直接录价，也可以一次选取三张结算截图，在本机识别金额。

[打开网页版](https://impulseeee.github.io/waimai/) · [下载 Android APK](https://impulseeee.github.io/waimai/downloads/v1.0.0/fanbibi-1.0.0.apk) · [查看发布说明](https://github.com/impulseeee/waimai/releases/latest) · [报价接口文档](FEED.md)

> 首页提供 16 件示例商品，尚未接入三家平台的实时个人结算价。实际选购时，请在「手动比价」中使用自己账号的结算页。

![饭比比首页](docs/desktop.png)

## 安装

- **Android 8.0 及以上**。在 [Releases](https://github.com/impulseeee/waimai/releases) 下载 APK，通过系统安装器打开。建议使用最新版 Android System WebView。应用无须网络或相册的长期访问权限。
- **iPhone 和 iPad**。用 Safari 打开[网页版](https://impulseeee.github.io/waimai/)，选择「分享」→「添加到主屏幕」。
- **电脑**。在浏览器打开在线版。支持安装网页应用的浏览器可通过地址栏的安装按钮添加到桌面。

## 如何比价

1. 在同一收货地址下，选择同一门店、规格和数量，确认可以使用的优惠。
2. 点「手动比价」，或在示例商品的详情中点「比我的到手价」。输入商品名，填写至少两家平台的最终实付金额。可以在价格栏粘贴包含“实付”的文字。
3. 使用截图时，选择一至三张图片。每张建议只包含一家平台的一笔结算和清晰的实付金额，大小不超过 16 MB。请核对平台和金额后再填入。
4. 送达时间选填。点「开始比价」，查看建议。平台报价不全时，未提供报价的平台不参与计算。优惠、配送和库存以对应平台的结算页为准。

<p>
  <img src="docs/mobile.png" alt="手机首页" width="30%">
  <img src="docs/manual.png" alt="手动比价" width="30%">
  <img src="docs/detail.png" alt="费用明细" width="30%">
</p>

## 数据和隐私

- 静态网页版和 Android 安装包不查询报价接口。商品、城市、收藏和最多 100 条记录保存在本机。清除站点数据或卸载应用可能删除记录。
- 识别由本地 Tesseract 完成。应用不上传截图，不保存图片和识别出的整段文字。报价录入后，商品名、金额和可选的配送时间会写入本地记录。
- 网页首次加载时会下载静态资源，包括约 4.6 MiB 的离线识别文件。使用支持 Service Worker 的浏览器，资源缓存成功后可离线使用。外部平台链接需要联网，打开的是官网或首页入口。
- 可选的 Node 服务版会发送城市和搜索词给本应用服务。接入经授权的聚合数据后，由服务端查询报价，见 [FEED.md](FEED.md)。切勿将令牌、签名密钥或用户截图提交到仓库。

## 本地启动

使用 Node.js 24.2 或更高版本。

```sh
npm ci
npm test
npm run build
npm start
```

浏览器访问 http://localhost:3000/ 。服务默认监听 0.0.0.0，部署到公网前需要自行配置访问控制。开发时可在另一个终端执行 npm run dev，Vite 会把 /api 代理到本机 3000 端口。

| 目标 | 命令 | 产物 |
| --- | --- | --- |
| Node 服务版 | `npm run build` | dist 目录，配合 server.mjs 启动 |
| 静态网站 | `npm run build:static` | dist 目录，部署到 HTTPS 静态主机，支持子目录 |
| Android 本地网页 | `npm run build:android` | dist-android 目录，用于生成 APK |

安装包和校验文件存放在 gh-pages 分支的 downloads 目录。更新网页时请保留该目录。APK 构建及签名步骤见 [Android 构建说明](android/README.md)。GitHub Pages 从 gh-pages 分支根目录提供静态网站。更新网页后需重新生成并部署静态文件。

网页使用 React、TypeScript 和 Vite。比价算法在 src/model.ts，示例商品在 src/catalog.ts，截图识别在 src/ocr。测试使用本地模拟报价，不访问真实平台。

商品图片是示意图。饭比比为独立工具，与所列平台没有隶属关系。品牌及商标归相应权利人所有。第三方识别资源声明见 [NOTICE.txt](public/ocr/NOTICE.txt)。
