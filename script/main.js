import { Java } from "nuke:java";
import { settings } from "nuke:config";
import { info } from "nuke:log";
import { checkHost, installHooks, verifyBuilder } from "./adapter.js";

let handles = [];

export function activate() {
    checkHost(Java);
    // 以已从设备 APK 核实的类和完整参数签名检查适配；不再调用有继承歧义的 Context 方法。
    const targets = {
        builder: Java.use("px0.q1"),
        quote: Java.use("com.tencent.mm.pluginsdk.ui.chat.ChatFooter"),
    };
    verifyBuilder(Java);
    info("[1.2.0] 发送构建器字段读写自检通过（仅临时对象，未发送消息）。");
    let sequence = 0;
    const report = (path, outcome) => {
        if (settings.diagnostics) info("[1.2.0] #" + (++sequence) + " " + path + "：" + outcome);
    };
    handles = installHooks(Java, targets, settings, report);
    info("[1.2.0] 微信加喵已启动：普通CGI/PPC及引用入口；首字符 # 整条跳过。");
}

export function deactivate() {
    const active = handles;
    handles = [];
    for (const handle of active) handle.dispose();
}
