# 微信变成猫娘喵 1.3.1

适配当前手机的微信 8.0.69（3040）和 Nuke 1.1.2（584）。参考奶茶小义的 QStory《变成真正的猫娘》，使用 Nuke API v2 JavaScript 实现。

## 使用

导入 wechat-meow-1.3.1.nsz 更新原脚本，授予 Java、Hook 权限并启用。直接用 Nuke 的“选择开启的聊天”勾选会话，不再填写会话 ID。

- 只处理当前微信账号选中的聊天；未选中、全部取消选择和其他账号的选择均不生效。
- 修改选择后下一条消息立即生效，无需重启脚本。
- 普通文本、@ 和引用回复遵循同一范围。
- 首字符为 # 时整条消息原样发送，多行也全部跳过，保留 #。
- 其他文本规则选项修改后需重新启用脚本。

## 在手机上修改猫爪、波浪等开关

当前 Nuke 1.1.2（584）的脚本管理页面没有显示这些选项，不能通过齿轮页面切换。已核实当前手机安装位置为：

```text
/storage/emulated/0/Android/data/com.tencent.mm/files/nuke/scripts/local.wechat.meow/config.schema.json
```

先停用脚本，用可访问 Android/data 的文件管理器编辑该文件；当前手机可使用 Root 文件管理器或带 su 的 ADB。找到 `properties` 内对应选项，将 `default` 设为 `true` 或 `false`，保存后重新启用脚本。例如，`paws.default` 为 `true` 时打开猫爪，`wave.default` 为 `true` 时打开波浪。不要替换整个文件，也不要将布尔值写成字符串。

`replaceSelf` / `replaceYou` 控制替换“我”/“你”，替换文字由 `selfReplacement` / `youReplacement` 的 `default` 指定；`softenWords` 控制语气替换，`diagnostics` 控制日志。聊天范围仍在 Nuke 中选择，无需填写会话 ID。

重新导入或更新脚本会覆盖包内文件，手动改过的默认值需要重新设置。

## 原理和权限

通过 Java 只读访问微信自身数据目录中的 files/nuke/script-conversations.json，这是 Nuke 584 管理界面保存的实际聊天选择。每次发送都读取，并同时匹配脚本、平台、账号与会话。文件缺失按无选择处理；读取失败或格式损坏时保持本条原文，绝不改为全局生效。本脚本不写入或清空选择文件。该内部格式依赖 Nuke 584，未来版本改变格式时需适配。

普通文本继续拦截 px0.q1.a() / px0.q1.c(qp5.l)，覆盖普通 CGI 和 PPC。引用改为拦截 AppMsg 实际发送分流 com.tencent.mm.pluginsdk.model.app.k0.R(s0)，只处理子类型 57，直接更新 op0.q.f 中的新正文，保留 op0.q.u2 中的引用原文及消息 ID。移除 1.2.0 的 ChatFooter 参数 Hook，避免将“入口执行”误判成最终引用改写成功。

只声明 Java 和 Hook，不访问网络，不记录正文、账号或会话 ID。诊断只记录路径和处理状态，可关闭。停用会解除 Hook 和释放引用。

## 文本规则

你好 → 你好喵；在吗？ → 在嘛喵？；你好？！ → 你好喵？！。

按行处理，保留换行和空白。保护 @ 标签、组合 emoji、链接、行内代码和微信表情代码。纯表情、纯标点、链接开头的行和围栏代码不改写。语气替换默认开启；改我/你字、波浪和 Unicode 猫爪可选，默认关闭。未移植随机撒娇重写。

## 自检和验证

日志以 [1.3.1] 区分旧版，Z 时间是 UTC ~~最地理的一集~~ 启动时读取当前账号的选择数量，并通过独立临时对象验证普通文本、引用正文和引用原文。自检不调用发送方法，不写入聊天记录。

自动测试覆盖选择与取消选择、账号隔离、读失败保持原文、普通/@/引用及元数据保持。真机验证记录见项目 README。

1.3.1 修正引用自检的构造方式：当前 MsgQuoteItem 只有 Parcel 构造器，自检按实际字段顺序创建独立 Parcel 并及时回收。真实发送回调不构造 MsgQuoteItem，只修改微信已经创建的待发送正文。

文档：https://docs.guang233.com/reference/java

许可：MITNC-1.1（MIT + No Capture），完整条文随脚本包附在 LICENSE。规则参考奶茶小义的署名保留；原始用户提供脚本未随包分发。
