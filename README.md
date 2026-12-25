# NUKEmeowmeow

面向 Nuke API v2 的微信自动加喵脚本。当前针对连接手机上的微信 8.0.69（3040）适配。

使用说明见 [script/README.md](script/README.md)。脚本源码全部位于 `script/`，包内没有 Android/JVM 新代码，因此使用 Nuke 所要求的 JavaScript，无需 Kotlin 或 Gradle。

```powershell
npm test
npm run build
```

无需安装 npm 依赖。构建需要 Python 3；产物为 `outputs/wechat-meow-1.2.0.nsz`。

`work/` 为本机分析资料（含用户提供的参考脚本、设备 APK、临时工具依赖），已排除版本控制，不应随脚本分发。`outputs/` 只存放分发文件。
