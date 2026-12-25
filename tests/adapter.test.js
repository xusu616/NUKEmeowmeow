import test from "node:test";
import assert from "node:assert/strict";
import { checkHost, createBeforeBuilder, createBeforeQuote, installHooks, verifyMessages } from "../script/adapter.js";
const settings = { enabled: true };
const allows = id => id === "filehelper";
function builder(text = "你好", recipient = "filehelper", type = 1) {
    return { b: { value: recipient }, d: { value: text }, e: { value: type }, metadata: { atuserlist: "original" }, $dispose() {} };
}
function quoteBundle(text = "你好", recipient = "filehelper", type = 57) {
    const original = Object.freeze({ content: "引用原文", id: "123" });
    const message = { i: { value: type }, f: { value: text }, u2: { value: original }, $dispose() {} };
    return { a: { value: message }, b: { value: recipient }, original };
}
test("普通文本在 CGI/PPC 分流前改写，保留元数据", () => {
    const message = builder();
    const metadata = message.metadata;
    createBeforeBuilder(settings, allows)({ thisObject: message });
    assert.equal(message.d.value, "你好喵");
    assert.equal(message.b.value, "filehelper");
    assert.equal(message.e.value, 1);
    assert.equal(message.metadata, metadata);
});
test("未被 Nuke 选中的普通文本原样发送", () => {
    const message = builder("你好", "unselected");
    createBeforeBuilder(settings, allows)({ thisObject: message });
    assert.equal(message.d.value, "你好");
});
test("普通入口不处理图片、语音、卡片等非文本类型", () => {
    for (const type of [3, 34, 42, 49, 10000]) {
        const message = builder("原始内容", "filehelper", type);
        createBeforeBuilder(settings, () => { throw new Error("非文本不应读取聊天选择"); })({ thisObject: message });
        assert.equal(message.d.value, "原始内容");
    }
});
test("引用直接改写待发送对象的正文，保留引用原文和ID", () => {
    const bundle = quoteBundle("@张三\u2005你好！");
    const args = Object.freeze([bundle]);
    createBeforeQuote(settings, allows)({ args });
    assert.equal(bundle.a.value.f.value, "@张三\u2005你好喵！");
    assert.equal(bundle.a.value.u2.value, bundle.original);
    assert.equal(bundle.original.content, "引用原文");
    assert.equal(bundle.original.id, "123");
});
test("未被 Nuke 选中的引用消息不改写", () => {
    const bundle = quoteBundle("你好", "unselected");
    createBeforeQuote(settings, allows)({ args: [bundle] });
    assert.equal(bundle.a.value.f.value, "你好");
});
test("普通和引用的 # 开关早于选择文件读取", () => {
    const forbidden = () => { throw new Error("不应读取选择"); };
    const text = "#我在吗？\n你好";
    const message = builder(text);
    const bundle = quoteBundle(text);
    const options = { ...settings, wave: true, paws: true, replaceSelf: true };
    createBeforeBuilder(options, forbidden)({ thisObject: message });
    createBeforeQuote(options, forbidden)({ args: [bundle] });
    assert.equal(message.d.value, text);
    assert.equal(bundle.a.value.f.value, text);
});
test("引用分流只处理子类型57，不修改其他卡片", () => {
    for (const type of [3, 5, 6, 49, 51, 68]) {
        const bundle = quoteBundle("你好", "filehelper", type);
        createBeforeQuote(settings, allows)({ args: [bundle] });
        assert.equal(bundle.a.value.f.value, "你好");
    }
});
test("安装普通CGI/PPC和AppMsg实际分流入口，移除误导性的ChatFooter Hook", () => {
    const hooks = [];
    const Java = { hook(target, name, options) { hooks.push([target.name, name, options]); return { dispose() {} }; } };
    const targets = { builder: { name: "px0.q1" }, appMessage: { name: "com.tencent.mm.pluginsdk.model.app.k0" } };
    assert.equal(installHooks(Java, targets, settings, allows).length, 3);
    assert.deepEqual(hooks.map(([cls, name, options]) => [cls, name, options.parameterTypes]), [
        ["px0.q1", "a", []], ["px0.q1", "c", ["qp5.l"]],
        ["com.tencent.mm.pluginsdk.model.app.k0", "R", ["com.tencent.mm.pluginsdk.model.app.s0"]],
    ]);
});
test("部分安装失败撤销全部已装Hook", () => {
    let calls = 0, disposed = 0;
    const failure = new Error("missing signature");
    const Java = { hook() { if (++calls === 3) throw failure; return { dispose() { disposed++; } }; } };
    assert.throws(() => installHooks(Java, { builder: {}, appMessage: {} }, settings, allows), error => error === failure);
    assert.equal(disposed, 2);
});
test("启动不调用有继承歧义的Context方法", () => {
    checkHost({ use: name => { assert.equal(name, "android.app.ActivityThread"); return { currentPackageName: { overload: () => () => "com.tencent.mm" } }; } });
});
test("普通和引用自检只操作临时对象，不调用发送入口", () => {
    const temporary = builder();
    const quote = { m: { value: "" }, e: { value: 0 }, $dispose() {} };
    const message = { i: { value: 0 }, f: { value: "" }, u2: { value: null }, $dispose() {} };
    const Java = { use(name) {
        if (name === "android.os.Parcel") {
            const parcel = { $dispose() {} };
            for (const method of ["writeInt", "writeLong", "writeString", "setDataPosition", "recycle"]) {
                parcel[method] = { overload: () => () => {} };
            }
            return { obtain: { overload: () => () => parcel } };
        }
        if (name === "px0.q1") return { $new: () => temporary };
        if (name === "op0.q") return { $new: () => message };
        if (name.endsWith("MsgQuoteItem")) return { $new: (...args) => {
            assert.equal(args.length, 1, "实际类只有 Parcel 构造器，不能使用空参数");
            return quote;
        } };
        if (name.endsWith("s0")) return { $new: (value, recipient) => ({ a: { value }, b: { value: recipient }, $dispose() {} }) };
        throw new Error("不允许其他调用");
    } };
    verifyMessages(Java);
    assert.equal(temporary.d.value, "Nuke自检喵");
    assert.equal(message.f.value, "引用自检喵");
    assert.equal(quote.m.value, "原始引用");
    assert.equal(quote.e.value, 42);
});
