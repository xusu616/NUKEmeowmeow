// Nuke 584 的脚本会话选择格式；空选择绝不能解释成全局开启。
export function parseSelection(text, scriptId) {
    const document = JSON.parse(text);
    if (document === null || typeof document !== "object" || Array.isArray(document)) {
        throw new Error("Nuke 聊天选择文件的根结构无效。");
    }
    const selected = Object.hasOwn(document, scriptId) ? document[scriptId] : [];
    if (!Array.isArray(selected) || selected.some(item => item === null
        || typeof item !== "object" || typeof item.platform !== "string"
        || typeof item.accountId !== "string" || typeof item.conversationId !== "string")) {
        throw new Error("Nuke 聊天选择条目无效。");
    }
    return selected;
}

export function createSelectionScope(readSelection, currentAccount, scriptId, onError) {
    let failed = false;
    return function allows(recipient) {
        let selected;
        let account;
        try {
            // 每次发送都读取，选择、取消选择和账号切换在下一条消息生效。
            selected = parseSelection(readSelection(), scriptId);
            account = currentAccount();
            failed = false;
        } catch (cause) {
            // 文件尚未创建、写入失败或格式损坏属于 I/O 边界；保留原消息，不扩大范围。
            if (!failed) onError(cause);
            failed = true;
            return false;
        }
        if (typeof account !== "string" || account.length === 0) return false;
        return selected.some(item => item.platform === "wechat" && item.accountId === account
            && item.conversationId === recipient);
    };
}
