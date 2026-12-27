import { createSelectionScope, parseSelection } from "./scope.js";

export function openNukeScope(Java, scriptId, onError) {
    const references = [];
    try {
        const userId = Java.use("android.os.UserHandle").myUserId.overload()();
        const file = Java.use("java.io.File").$new(
            "/data/user/" + userId + "/com.tencent.mm/files/nuke/script-conversations.json",
        );
        references.push(file);
        const path = file.toPath.overload()();
        references.push(path);
        const charset = Java.use("java.nio.charset.StandardCharsets").UTF_8.value;
        references.push(charset);
        const Files = Java.use("java.nio.file.Files");
        const StringClass = Java.use("java.lang.String");
        const Account = Java.use("xv0.z1");
        const currentAccount = () => Account.r.overload()();

        function readSelection() {
            if (!file.exists.overload()()) return "{}";
            const lines = Files.readAllLines.overload("java.nio.file.Path", "java.nio.charset.Charset")(path, charset);
            try {
                // Bridge 可将集合展开为 JS 数组，或保留为 Java 集合引用；两种形态都必须在 finally 释放。
                if (Array.isArray(lines)) return lines.join("\n");
                return StringClass.join.overload("java.lang.CharSequence", "java.lang.Iterable")("\n", lines);
            } finally {
                if (lines && typeof lines.$dispose === "function") lines.$dispose();
            }
        }

        // 启动时实际校验读取能力及当前格式，读取失败就不安装 Hook。
        const initial = parseSelection(readSelection(), scriptId);
        const account = currentAccount();
        const allows = createSelectionScope(readSelection, currentAccount, scriptId, onError);
        let disposed = false;
        return {
            allows,
            initialCount: initial.filter(item => item.platform === "wechat" && item.accountId === account).length,
            dispose() {
                if (disposed) return;
                disposed = true;
                for (const reference of references.reverse()) reference.$dispose();
            },
        };
    } catch (cause) {
        for (const reference of references.reverse()) reference.$dispose();
        throw cause;
    }
}
