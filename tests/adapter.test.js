import test from "node:test";
import assert from "node:assert/strict";
import { checkHost, createBeforeBuilder, createBeforeQuote, quoteRecipient, installHooks, verifyBuilder } from "../script/adapter.js";
const allowAll = () => true;
const settings = { enabled: true, recipients: "", excludedRecipients: "" };
function builder(text = "你好", recipient = "filehelper", type = 1) {
    return { b: { value: recipient }, d: { value: text }, e: { value: type }, metadata: { atuserlist: "wxid_demo" } };
}
test("CGI/PPC 分流前修改正文，保留收件人、类型和 @ 元数据", () => {
    const message = builder();
    const metadata = message.metadata;
    createBeforeBuilder(settings, allowAll)({ thisObject: message });
    assert.equal(message.d.value, "你好喵");
    assert.equal(message.b.value, "filehelper");
    assert.equal(message.e.value, 1);
    assert.equal(message.metadata, metadata);
});
test("非文本类型和 # 整条跳过", () => {
    for (const type of [3, 34, 42, 49, 10000]) {
        const message = builder("<xml>你好</xml>", "filehelper", type);
        createBeforeBuilder(settings, allowAll)({ thisObject: message });
        assert.equal(message.d.value, "<xml>你好</xml>");
    }
    const message = builder("#我在吗？\n你好");
    createBeforeBuilder({ ...settings, replaceSelf: true, wave: true, paws: true }, allowAll)({ thisObject: message });
    assert.equal(message.d.value, "#我在吗？\n你好");
});
test("会话白名单及排除规则", () => {
    const before = createBeforeBuilder(settings, id => ["filehelper", "group@chatroom"].includes(id));
    for (const id of ["wxid_a", "wxid_other", "filehelper", "group@chatroom"]) {
        const message = builder("你好", id);
        before({ thisObject: message });
        assert.equal(message.d.value, id === "filehelper" || id === "group@chatroom" ? "你好喵" : "你好");
    }
});
test("拦截 CGI、PPC 和引用入口，不再依赖旧构造器", () => {
    const installed = [];
    const Java = { hook(target, method, options) { installed.push({ target, method, options }); return { dispose() {} }; } };
    const targets = { builder: { name: "px0.q1" }, quote: { name: "com.tencent.mm.pluginsdk.ui.chat.ChatFooter" } };
    assert.equal(installHooks(Java, targets, settings, allowAll).length, 3);
    assert.deepEqual(installed.map(h => [h.target.name, h.method, h.options.parameterTypes]), [
        ["px0.q1", "a", []], ["px0.q1", "c", ["qp5.l"]],
        ["com.tencent.mm.pluginsdk.ui.chat.ChatFooter", "f", ["com.tencent.mm.pluginsdk.ui.chat.ChatFooter", "java.lang.String"]],
    ]);
    for (const hook of installed.slice(0, 2)) {
        const message = builder();
        hook.options.before({ thisObject: message });
        assert.equal(message.d.value, "你好喵");
    }
});
test("第三个 Hook 安装失败时撤销两个已装 Hook", () => {
    let installs = 0;
    let disposals = 0;
    const failure = new Error("signature missing");
    const Java = { hook() {
        if (++installs === 3) throw failure;
        return { dispose() { disposals++; } };
    } };
    assert.throws(() => installHooks(Java, { builder: {}, quote: {} }, settings, allowAll), error => error === failure);
    assert.equal(disposals, 2);
});
test("启动不调用有继承歧义的 Context 方法", () => {
    const Java = {
        get context() { throw new Error("AMBIGUOUS_OVERLOAD"); },
        use(name) {
            assert.equal(name, "android.app.ActivityThread");
            return { currentPackageName: { overload: () => () => "com.tencent.mm" } };
        },
    };
    checkHost(Java);
    assert.throws(() => checkHost({ use: () => ({ currentPackageName: { overload: () => () => "com.tencent.mobileqq" } }) }), /仅用于微信/);
});
test("引用回复只改新正文，保留引用对象和 @", () => {
    const quoted = Object.freeze({ content: "原始引用内容", id: "123" });
    const footer = { quoted };
    const result = createBeforeQuote(settings, () => "group@chatroom", allowAll)({ args: [footer, "@张三\u2005你好！"] });
    assert.equal(result.args[0], footer);
    assert.equal(result.args[0].quoted, quoted);
    assert.equal(result.args[1], "@张三\u2005你好喵！");
});
test("引用回复 # 总开关早于宿主调用", () => {
    const before = createBeforeQuote({ ...settings, replaceSelf: true, wave: true, paws: true }, () => { throw new Error("不应读取宿主对象"); });
    assert.equal(before({ args: [{}, "#我在吗？\n你好"] }), undefined);
});
test("引用回复遵循会话过滤", () => {
    const before = createBeforeQuote(settings, () => "other", id => id === "filehelper");
    assert.equal(before({ args: [{}, "你好"] }), undefined);
});
test("引用会话按字段链读取，禁止调用有歧义的 provider.c()", () => {
    const disposed = [];
    const context = { w: { overload: () => () => "group@chatroom" }, $dispose() { disposed.push("context"); } };
    const component = { d: { value: context }, $dispose() { disposed.push("component"); } };
    const provider = {
        a: { value: component }, get c() { throw new Error("AMBIGUOUS_OVERLOAD: m4#c(), r9#c()"); },
        $dispose() { disposed.push("provider"); },
    };
    assert.equal(quoteRecipient({ H2: { value: provider } }), "group@chatroom");
    assert.deepEqual(disposed, ["context", "component", "provider"]);
});
test("自检只操作临时构建器，不调用发送入口", () => {
    const temporary = builder();
    let disposed = false;
    temporary.$dispose = () => { disposed = true; };
    temporary.a = temporary.c = () => { throw new Error("不允许发送消息"); };
    verifyBuilder({ use(name) {
        assert.equal(name, "px0.q1");
        return { $new: () => temporary };
    } });
    assert.equal(temporary.d.value, "Nuke自检喵");
    assert.equal(disposed, true);
});
test("诊断不记录正文和会话 ID", () => {
    const logs = [];
    createBeforeBuilder(settings, allowAll, (...args) => logs.push(args))({ thisObject: builder("敏感正文", "private_id") });
    assert.deepEqual(logs, [["plain", "正文已改写"]]);
});
