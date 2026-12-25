# NUKEmeowmeow

面向 Nuke API v2 的微信自动加喵脚本，当前版本 1.3.1。适配连接手机的微信 8.0.69（3040）及 Nuke 1.1.2（584）。

直接跟随 Nuke 的“选择开启的聊天”，只对当前账号的已选会话生效；不再填写会话 ID。普通文本、@ 和引用回复共用这一范围，首字符 `#` 时整条原样发送。

使用说明见 [script/README.md](script/README.md)。脚本源码全部位于 `script/`，包内没有 Android/JVM 新代码，因此使用 Nuke 所要求的 JavaScript，无需 Kotlin 或 Gradle。

```powershell
npm test
npm run build
```

无需安装 npm 依赖。构建需要 Python 3；产物为 `outputs/wechat-meow-1.3.1.nsz`。

2026-12-26 01:21:52（北京时间）的真机日志确认：1.3.1 已启动，读取当前账号选中的 7 个聊天，普通及引用临时对象自检通过。自检使用实际 Parcel 构造签名，验证引用原文保持原值，不执行发送。随后用户测试确认：引用回复可加喵，未选中的聊天不加喵；对应日志记录了引用正文改写和未选聊天过滤。

`work/` 为本机分析资料（含用户提供的参考脚本、设备 APK、临时工具依赖），已排除版本控制，不应随脚本分发。`outputs/` 只存放分发文件。

本项目采用 [MITNC-1.1](LICENSE)（MIT + No Capture），上游许可文本来自 [the-shop/mitnc v1.1](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)。原参考脚本作者署名继续保留。
