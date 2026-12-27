import { transformMessage } from "./transform.js";

export function checkHost(Java) {
    const ActivityThread = Java.use("android.app.ActivityThread");
    if (ActivityThread.currentPackageName.overload()() !== "com.tencent.mm") {
        throw new Error("本脚本仅用于微信 com.tencent.mm。");
    }
}

// Nuke 会为 Hook 回调的 thisObject、args、result 创建 Java 对象引用；
// 回调结束后必须显式 $dispose()，否则引用表累计到 256 个后新引用会失败。
function disposeHookCall(call, ...extraReferences) {
    const disposed = new Set();
    const release = value => {
        if (value === null || typeof value !== "object" || disposed.has(value)) return;
        if (typeof value.$dispose !== "function") return;
        disposed.add(value);
        value.$dispose();
    };
    for (const value of extraReferences) release(value);
    release(call.thisObject);
    for (const arg of call.args || []) release(arg);
    release(call.result);
}

export function createBeforeBuilder(options, allows, report = () => {}) {
    return function beforeBuilder(call) {
        try {
            if (!options.enabled) return;
            const builder = call.thisObject;
            const text = builder.d.value;
            if (typeof text !== "string" || text.startsWith("#")) return;
            if (builder.e.value !== 1) return;
            if (!allows(builder.b.value)) {
                report("plain", "未处理（Nuke 未选中此聊天）");
                return;
            }
            const transformed = transformMessage(text, options);
            if (transformed === text) return;
            builder.d.value = transformed;
            report("plain", "正文已改写");
        } finally {
            disposeHookCall(call);
        }
    };
}

export function createBeforeQuote(options, allows, report = () => {}) {
    return function beforeQuote(call) {
        let message = null;
        try {
            if (!options.enabled) return;
            const bundle = call.args[0];
            message = bundle.a.value;
            // AppMsg 子类型 57 为引用消息；其他卡片、文件、链接等完全不处理。
            if (message.i.value !== 57) return;
            const text = message.f.value;
            if (typeof text !== "string" || text.startsWith("#")) return;
            if (!allows(bundle.b.value)) {
                report("quote", "未处理（Nuke 未选中此聊天）");
                return;
            }
            const transformed = transformMessage(text, options);
            if (transformed === text) return;
            // 直接改写待发送对象的标题字段。引用原文在独立的 u2 对象中，保持原值。
            message.f.value = transformed;
            report("quote", "待发送引用正文已改写");
        } finally {
            disposeHookCall(call, message);
        }
    };
}

export function verifyMessages(Java) {
    const builder = Java.use("px0.q1").$new();
    try {
        builder.b.value = "filehelper";
        builder.e.value = 1;
        builder.d.value = "Nuke自检";
        let verified = false;
        createBeforeBuilder({ enabled: true }, id => id === "filehelper", (path, outcome) => {
            if (outcome !== "正文已改写") return;
            if (builder.d.value !== "Nuke自检喵" || builder.b.value !== "filehelper" || builder.e.value !== 1) {
                throw new Error("普通文本临时对象自检失败。");
            }
            verified = true;
        })({ thisObject: builder });
        if (!verified) {
            throw new Error("普通文本临时对象自检失败。");
        }
    } finally {
        builder.$dispose();
    }

    const references = [];
    try {
        const message = Java.use("op0.q").$new();
        references.push(message);
        // 当前实际类只有 Parcel 构造器，不能假定存在无参数构造器。
        const parcel = Java.use("android.os.Parcel").obtain.overload()();
        let quote;
        try {
            parcel.writeInt.overload("int")(1);
            parcel.writeLong.overload("long")(42);
            for (const value of ["filehelper", "origin", "name", "", "原始引用", ""]) {
                parcel.writeString.overload("java.lang.String")(value);
            }
            parcel.writeInt.overload("int")(0);
            parcel.writeString.overload("java.lang.String")("");
            parcel.writeLong.overload("long")(0);
            parcel.writeString.overload("java.lang.String")("");
            parcel.setDataPosition.overload("int")(0);
            quote = Java.use("com.tencent.mm.plugin.msgquote.model.MsgQuoteItem").$new(parcel);
        } finally {
            parcel.recycle.overload()();
            parcel.$dispose();
        }
        references.push(quote);
        quote.m.value = "原始引用";
        quote.e.value = 42;
        message.i.value = 57;
        message.f.value = "引用自检";
        message.u2.value = quote;
        const bundle = Java.use("com.tencent.mm.pluginsdk.model.app.s0").$new(
            message, "filehelper", null, "", null, null, false, null,
        );
        references.push(bundle);
        let verified = false;
        createBeforeQuote({ enabled: true }, id => id === "filehelper", (path, outcome) => {
            if (outcome !== "待发送引用正文已改写") return;
            if (message.f.value !== "引用自检喵" || quote.m.value !== "原始引用" || quote.e.value !== 42) {
                throw new Error("引用正文或引用原文自检失败。");
            }
            verified = true;
        })({ args: [bundle] });
        if (!verified) {
            throw new Error("引用正文或引用原文自检失败。");
        }
    } finally {
        for (const reference of [...new Set(references)].reverse()) reference.$dispose();
    }
}

export function installHooks(Java, targets, options, allows, report = () => {}) {
    const handles = [];
    try {
        for (const [name, parameterTypes] of [["a", []], ["c", ["qp5.l"]]]) {
            handles.push(Java.hook(targets.builder, name, {
                parameterTypes,
                before: createBeforeBuilder(options, allows, report),
            }));
        }
        // R 在 AppMsg 的普通 CGI/PPC 分流前执行。M 会先调用 R，再走旧路径或返回。
        handles.push(Java.hook(targets.appMessage, "R", {
            parameterTypes: ["com.tencent.mm.pluginsdk.model.app.s0"],
            before: createBeforeQuote(options, allows, report),
        }));
    } catch (cause) {
        for (const handle of handles) handle.dispose();
        throw cause;
    }
    return handles;
}
