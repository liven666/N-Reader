# N-Reader

N-Reader 是一个面向移动端体验重构的 NGA 阅读器，目标是把常用的浏览、关注、消息、签到和回复流程做成更顺手的安装版 App，同时保留本地 Web 预览能力，方便快速调试。

当前支持两种运行形态：

- Web 本地预览：通过 `server.ts` 的本地代理访问 NGA，用于开发和桌面调试。
- Android 安装版：通过 Capacitor 打包，App 内原生网络层直连 NGA，不依赖自建业务服务器。

## 下载

当前版本：**v1.0.25 · Build 26**。

- [下载 Android APK](https://github.com/liven666/N-Reader/releases/download/v1.0.25/N-Reader-v1.0.25-build26-debug.apk)
- [版本更新记录](https://github.com/liven666/N-Reader/releases)

支持 Android 7.0 及以上。当前安装包沿用既有调试签名，可覆盖升级此前同签名的安装版；无需卸载或清除本地凭证。

## 功能

- Android 支持 App 内 NGA 官网登录，自动获取并验证 UID/CID；手动导入保留为备用。
- Android 登录凭证使用系统 Keystore 加密保存，旧版凭证自动迁移；取消或验证失败不替换原账号，退出时清理 NGA 登录 Cookie 与对应网页存储。
- 长帖支持连续阅读、跳转页码和返回时恢复阅读位置。帖子图片可点击放大。
- NGA 官方板块图标、完整板块名称、板头阅读与子板块勾选。
- 论坛首页整合“收藏/热门”和 NGA 官方一级分类 Tab；分类内使用列表和可折叠子分组，支持名称与 ID 搜索、刷新、收藏及添加首页热门板块。
- 子板块入口支持折叠主列表原有的带出帖子，保留顺序并去重。
- 正文字号、帖子列表标题字号独立设置，支持仅看楼主。
- “我的 → 阅读设置”可单独设置外观和界面语言。外观支持浅色（NGA 黄）、深色和跟随系统。
- 界面语言支持简体中文、英文和跟随系统。跟随系统时，简繁中文均显示简体中文，其他语言显示英文。论坛内容保留原文。
- 点击搜索按钮或按键盘搜索键才查询帖子。点击历史记录只回填关键词，支持删除记录和从帖子返回原搜索结果。
- 关注、消息、签到和回复。短消息单独加载历史会话，回复草稿按账号、帖子和楼层临时保存。
- 翻页失败时保留已有内容，可在出错页重试。发送回复失败时不自动重发。
- NGA BBCode 与 AC 娘表情解析展示，回复时可插入常用表情。
- 正文和帖子标题中的转义字符自动还原，兼容多重转义与特殊字体项目符号。
- 支持标题、字体、嵌套引用、列表、折叠内容和表格。宽表格可单独横向滚动，代码示例保留原文。
- App 内部浏览器打开 NGA 链接，减少跳出外部浏览器的打断。
- Android 状态栏与导航栏安全区域适配，统一页面滚动容器。

## 架构

论坛接口由 `src/services/ngaApi.ts` 封装，`src/services/ngaTransport.ts` 根据运行环境选择网络通道：

- 浏览器环境：调用 `/api/nga`，由本地 Express 代理处理 Cookie、GBK、跳转和 NGA 输出解析。
- Android App：通过 Capacitor 原生 HTTP 直接请求 NGA，处理 Cookie 和 GBK/UTF-8；官网登录使用独立 WebView，校验身份后再保存凭证。

这样保留了网页开发效率，同时让安装版 App 可以纯客户端运行。

## 本地开发

本项目使用 pnpm。

```bash
pnpm install
pnpm run dev
```

打开：

```text
http://localhost:3000
```

网页预览仍需要本地代理服务，不能直接静态打开。

网页预览受浏览器跨站隔离限制，无法读取 NGA 官网的登录 Cookie，仍需手动导入 UID/CID；App 内官网登录、验证码和加密存储需在 Android 安装版中测试。登录页只允许 HTTPS 官方域名，不向网页注入原生接口，不读取账号密码，暂不支持需要跳到 QQ、微信等外部应用的第三方登录。

## Android 安装版

同步 Android 工程：

```bash
pnpm run mobile:sync
```

用 Android Studio 打开：

```bash
pnpm run mobile:open
```

构建 debug APK：

```bash
pnpm run android:debug
```

输出位置：

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

构建 APK 需要本机安装 JDK 和 Android SDK。推荐直接安装 Android Studio，然后让它管理 JDK、SDK、模拟器和签名配置。

## 项目结构

- `src/`：前端界面、NGA 接口封装、BBCode 和表情解析。
- `server.ts`：本地 Web 预览时使用的 NGA 代理服务。
- `android/`：Capacitor Android 工程和原生网络/内部浏览器插件。
- `docs/nga-api/`：NGA 网页接口参考资料。
- `scripts/`：辅助脚本，例如从 GitHub Actions 下载 APK。

## 登录

Android 安装版可在“我的”中选择“NGA 官网登录”，在 App 内打开官方登录页，完成登录后自动读取并验证 UID/CID。账号密码和验证码由 NGA 官方页面处理，App 不读取账号密码。

网页预览或需要手动导入时，可使用以下凭证：

- `ngaPassportUid`
- `ngaPassportCid`

Android 安装版会将凭证加密保存在本机，并由 App 直连 NGA 使用，不会发送到自建服务器。网页预览使用本地存储及本地代理，请勿将开发预览服务暴露到公网。
