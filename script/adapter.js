import { transformMessage } from "./transform.js";

function parseIds(value) {
    return new Set(value.split(/[\r\n,，]+/u).map(id => id.trim()).filter(Boolean));
}

export function checkHost(Java) {
    // Nuke 584 将继承覆盖方法按“声明类+签名”分别入选；即使 overload() 也无法消歧。
    // ActivityThread 的静态入口没有 Context/ContextWrapper 的覆盖关系。
    const ActivityThread = Java.use("android.app.ActivityThread");
    const packageName = ActivityThread.currentPackageName.overload()();
    if (packageName !== "com.tencent.mm") throw new Error("本脚本仅用于微信 com.tencent.mm。");
}

export function createBeforeQuote(options, getRecipient, report = () => {}) {
    const included = parseIds(options.recipients);
    const excluded = parseIds(options.excludedRecipients);
    return function beforeQuote(call) {
        const text = call.args[1];
        if (!options.enabled || typeof text !== "string" || text.startsWith("#")) return;
        const recipient = getRecipient(call.args[0]);
        if (excluded.has(recipient) || (included.size > 0 && !included.has(recipient))) return;
        const transformed = transformMessage(text, options);
        if (transformed === text) return;
        const args = call.args.slice();
        args[1] = transformed;
        report("quote", "引用入口正文已处理");
        return { args };
    };
}

export function quoteRecipient(footer) {
    const references = [];
    try {
        // 与 r9.c() 的实际实现相同，但不通过 Bridge 调用有继承歧义的 c()。
        const provider = footer.H2.value;
        references.push(provider);
        const component = provider.a.value;
        references.push(component);
        const context = component.d.value;
        references.push(context);
        // k45.c 直接继承 Object；w() 只在该类声明一次。
        return context.w.overload()();
    } finally {
        for (const reference of references.reverse()) reference.$dispose();
    }
}

export function createBeforeBuilder(options, report = () => {}) {
    const included = parseIds(options.recipients);
    const excluded = parseIds(options.excludedRecipients);
    return function beforeBuilder(call) {
        if (!options.enabled) return;
        const builder = call.thisObject;
        const text = builder.d.value;
        if (typeof text !== "string" || text.startsWith("#")) {
            report("plain", "原样保留（# 或非文本）");
            return;
        }
        if (builder.e.value !== 1) return;
        const recipient = builder.b.value;
        if (excluded.has(recipient) || (included.size > 0 && !included.has(recipient))) {
            report("plain", "未处理（会话过滤）");
            return;
        }
        const transformed = transformMessage(text, options);
        if (transformed === text) {
            report("plain", "无需改写");
            return;
        }
        // 在普通 CGI / PPC 分流前更新新消息的正文，原消息元数据保持原值。
        builder.d.value = transformed;
        report("plain", "正文已改写");
    };
}

export function verifyBuilder(Java) {
    // 创建独立临时对象验证 Bridge 的字段读写，不调用 a()/c()，绝不提交发送。
    const builder = Java.use("px0.q1").$new();
    try {
        builder.b.value = "filehelper";
        builder.e.value = 1;
        builder.d.value = "Nuke自检";
        createBeforeBuilder({ enabled: true, recipients: "filehelper", excludedRecipients: "" })({ thisObject: builder });
        if (builder.d.value !== "Nuke自检喵" || builder.b.value !== "filehelper" || builder.e.value !== 1) {
            throw new Error("发送构建器自检失败：正文或元数据与预期不符。");
        }
    } finally {
        builder.$dispose();
    }
}

export function installHooks(Java, targets, options, report = () => {}) {
    const handles = [];
    try {
        // a() 为普通 CGI 路径；c(callback) 为 PPC 路径。二者各自消费同一个构建器。
        for (const [methodName, parameterTypes] of [["a", []], ["c", ["qp5.l"]]]) {
            handles.push(Java.hook(targets.builder, methodName, {
                parameterTypes,
                before: createBeforeBuilder(options, report),
            }));
        }
        handles.push(Java.hook(targets.quote, "f", {
            parameterTypes: ["com.tencent.mm.pluginsdk.ui.chat.ChatFooter", "java.lang.String"],
            before: createBeforeQuote(options, quoteRecipient, report),
        }));
    } catch (error) {
        // 任一签名安装失败时撤销已有 Hook，避免“启动失败却仍修改消息”的半安装状态。
        for (const handle of handles) handle.dispose();
        throw error;
    }
    return handles;
}
