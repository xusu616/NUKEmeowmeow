import { Java } from "nuke:java";
import { settings } from "nuke:config";
import { script } from "nuke:runtime";
import { info, error } from "nuke:log";
import { checkHost, installHooks, verifyMessages } from "./adapter.js";
import { openNukeScope } from "./host-scope.js";

let handles = [];
let scope = null;

export function activate() {
    checkHost(Java);
    const targets = {
        builder: Java.use("px0.q1"),
        appMessage: Java.use("com.tencent.mm.pluginsdk.model.app.k0"),
    };
    verifyMessages(Java);
    info("[1.3.1] 普通文本与引用临时对象自检通过，引用原文保持原值；未发送任何消息。");
    scope = openNukeScope(Java, script.id, cause => {
        error("[1.3.1] 读取 Nuke 聊天选择失败，本条消息保持原样。", cause);
    });
    let sequence = 0;
    const report = (path, outcome) => {
        if (settings.diagnostics) info("[1.3.1] #" + (++sequence) + " " + path + "：" + outcome);
    };
    try {
        handles = installHooks(Java, targets, settings, scope.allows, report);
    } catch (cause) {
        scope.dispose();
        scope = null;
        throw cause;
    }
    info("[1.3.1] 已启动，当前账号选中 " + scope.initialCount + " 个聊天；仅跟随 Nuke 选择，首字符 # 整条跳过。");
}

export function deactivate() {
    const active = handles;
    handles = [];
    try {
        for (const handle of active) handle.dispose();
    } finally {
        if (scope !== null) scope.dispose();
        scope = null;
    }
}
