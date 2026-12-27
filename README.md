# NUKEmeowmeow

面向 Nuke API v2 的微信自动加喵脚本，当前版本 1.3.2。适配连接手机的微信 8.0.69（3040）及 Nuke 1.1.2（584）。

直接跟随 Nuke 的“选择开启的聊天”，只对当前账号的已选会话生效；不再填写会话 ID。普通文本、@ 和引用回复共用这一范围，首字符 `#` 时整条原样发送。

使用说明见 [script/README.md](script/README.md)。脚本源码全部位于 `script/`，包内没有 Android/JVM 新代码，因此使用 Nuke 所要求的 JavaScript，无需 Kotlin 或 Gradle。

## 在手机上修改猫爪等开关

当前使用的 Nuke 1.1.2（584）脚本管理页面没有显示猫爪、波浪等配置表单 可以直接编辑已安装脚本的 `config.schema.json`；路径为：

```text
/storage/emulated/0/Android/data/com.tencent.mm/files/nuke/scripts/local.wechat.meow/config.schema.json
```

1. 在 Nuke 中停用本脚本。
2. 使用能访问该目录的文件管理器打开上述文件 *当前手机普通 ADB 读取会被拒绝，可使用 Root 文件管理器或带 `su` 的 ADB 访问。*
3. 在 `properties` 中找到要修改的选项，只修改它的 `default` 值。`true` 表示开启，`false` 表示关闭；布尔值不要加引号。
4. 保存合法的 JSON，再在 Nuke 中重新启用脚本。运行中的脚本不会自动重读这些默认值。

例如，打开猫爪时，将 `paws` 项改为：

```json
"paws": {
  "type": "boolean",
  "title": "前后加猫爪 🐾",
  "default": true
}
```

常用字段：

| 字段 | 功能 | 默认值 |
| --- | --- | --- |
| `paws` | 前后加猫爪 🐾 | `false` |
| `wave` | 句尾加小波浪 | `false` |
| `replaceSelf` | 替换“我” | `false` |
| `selfReplacement` | “我”的替换文字 | `"咱"` |
| `replaceYou` | 替换“你” | `false` |
| `youReplacement` | “你”的替换文字 | `"泥"` |
| `softenWords` | 语气替换 | `true` |
| `diagnostics` | 记录处理状态 | `true` |
| `enabled` | 文本处理总开关 | `true` |

这里只修改文本处理选项；生效聊天仍直接在 Nuke 的“选择开启的聊天”中勾选。重新导入或更新脚本会替换包内文件，手动修改的默认值需要重新设置。若要修改以后打包的默认值，编辑仓库中的 [script/config.schema.json](script/config.schema.json) 后重新打包。

## 构建

```powershell
npm test
npm run build
```

无需安装 npm 依赖。构建需要 Python 3；产物为 `outputs/wechat-meow-1.3.2.nsz`。

2026-12-26 01:21:52（北京时间）的真机日志确认：1.3.1 已启动，读取当前账号选中的 7 个聊天，普通及引用临时对象自检通过。自检使用实际 Parcel 构造签名，验证引用原文保持原值，不执行发送。随后用户测试确认：引用回复可加喵，未选中的聊天不加喵；对应日志记录了引用正文改写和未选聊天过滤。

1.3.2 修复长时间运行后 Nuke 的 Java 对象引用耗尽问题：普通/引用 Hook 回调结束后释放 `thisObject`、`args` 及字段读取产生的临时引用，避免累计到 256 个后 `Files.readAllLines` 等调用失败。

`work/` 为本机分析资料（含用户提供的参考脚本、设备 APK、临时工具依赖），已排除版本控制，不应随脚本分发。`outputs/` 只存放分发文件。

本项目采用 [MITNC-1.1](LICENSE)（MIT + No claude），上游许可文本来自 [the-shop/mitnc v1.1](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)。原参考脚本作者署名继续保留。
