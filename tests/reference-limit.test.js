import test from "node:test";
import assert from "node:assert/strict";
import { createBeforeBuilder, createBeforeQuote, verifyMessages } from "../script/adapter.js";
import { openNukeScope } from "../script/host-scope.js";

const scriptId = "local.wechat.meow";
const selectionText = JSON.stringify({
    [scriptId]: [{ platform: "wechat", accountId: "account_a", conversationId: "chosen" }],
});

class HostReferenceQuotaError extends Error {
    constructor() {
        super("NukeError: The Java object reference limit (256) has been reached; release unused objects with $dispose().");
        this.code = "JAVA_REFERENCE_LIMIT";
    }
}

// 模拟 Nuke 584 的 HostObjectStore：同一个 Java 对象复用一个引用槽，最多 256 个。
class FakeHostObjects {
    constructor(limit = 256) {
        this.limit = limit;
        this.entries = new Map();
        this.identity = new Map();
        this.cache = new Map();
        this.nextId = 1;
        this.maxLive = 0;
    }

    get live() {
        return this.entries.size;
    }

    wrap(value) {
        if (value === null || typeof value !== "object") return value;
        if (value instanceof FakeJavaObject) return value;
        if (value instanceof Uint8Array) return value;
        let id = this.identity.get(value);
        if (id === undefined) {
            if (this.entries.size >= this.limit) throw new HostReferenceQuotaError();
            id = String(this.nextId++);
            this.entries.set(id, { value, className: value.constructor?.name || "Object" });
            this.identity.set(value, id);
        }
        this.maxLive = Math.max(this.maxLive, this.entries.size);
        let object = this.cache.get(id);
        if (object === undefined) {
            object = new FakeJavaObject(this, id, value);
            this.cache.set(id, object);
        }
        return object;
    }

    release(id) {
        const entry = this.entries.get(id);
        if (entry === undefined) return false;
        this.entries.delete(id);
        this.identity.delete(entry.value);
        this.cache.delete(id);
        return true;
    }
}

class FakeJavaObject {
    constructor(store, id, raw) {
        this._store = store;
        this._id = id;
        this._raw = raw;
        this.$className = raw.constructor?.name || "Object";
        return new Proxy(this, {
            get(target, property, receiver) {
                if (typeof property === "string" && !(property in target)) {
                    return target._member(property);
                }
                return Reflect.get(target, property, receiver);
            },
        });
    }

    _ensureAlive() {
        if (!this._store.entries.has(this._id)) {
            throw new Error("HOST_OBJECT_RELEASED");
        }
    }

    _member(name) {
        const store = this._store;
        const raw = this._raw;
        const ensureAlive = () => this._ensureAlive();
        const invoke = (...args) => {
            ensureAlive();
            if (typeof raw[name] !== "function") {
                throw new Error("No such method: " + name);
            }
            const rawArgs = args.map(argument => argument instanceof FakeJavaObject ? argument._raw : argument);
            return store.wrap(raw[name](...rawArgs));
        };
        invoke.overload = () => invoke;
        Object.defineProperty(invoke, "value", {
            get() {
                ensureAlive();
                return store.wrap(raw[name]);
            },
            set(value) {
                ensureAlive();
                raw[name] = value instanceof FakeJavaObject ? value._raw : value;
            },
        });
        return invoke;
    }

    $dispose() {
        return this._store.release(this._id);
    }
}

class FakeJavaClass {
    constructor(store, name, definition) {
        this._store = store;
        this.name = name;
        this._definition = definition;
        return new Proxy(this, {
            get(target, property, receiver) {
                if (typeof property === "string" && !(property in target)) {
                    return target._member(property);
                }
                return Reflect.get(target, property, receiver);
            },
        });
    }

    $new(...args) {
        const rawArgs = args.map(argument => argument instanceof FakeJavaObject ? argument._raw : argument);
        return this._store.wrap(this._definition.construct(...rawArgs));
    }

    _member(name) {
        const store = this._store;
        const definition = this._definition;
        const invoke = (...args) => {
            const fn = definition.static && definition.static[name];
            if (typeof fn !== "function") {
                throw new Error("No such static method: " + name);
            }
            const rawArgs = args.map(argument => argument instanceof FakeJavaObject ? argument._raw : argument);
            return store.wrap(fn(...rawArgs));
        };
        invoke.overload = () => invoke;
        Object.defineProperty(invoke, "value", {
            get() {
                return store.wrap(definition.static ? definition.static[name] : undefined);
            },
        });
        return invoke;
    }
}

class FakeJavaBridge {
    constructor(store) {
        this.store = store;
        this.definitions = new Map();
        this.classes = new Map();
    }

    define(name, definition) {
        this.definitions.set(name, definition);
        return this;
    }

    use(name) {
        if (!this.classes.has(name)) {
            const definition = this.definitions.get(name);
            if (definition === undefined) throw new Error("Class not found: " + name);
            this.classes.set(name, new FakeJavaClass(this.store, name, definition));
        }
        return this.classes.get(name);
    }
}

function createScopeBridge(store) {
    const charset = { name: "UTF-8" };
    const path = { value: "/data/user/0/com.tencent.mm/files/nuke/script-conversations.json" };
    return new FakeJavaBridge(store)
        .define("android.os.UserHandle", { static: { myUserId: () => 0 } })
        .define("java.io.File", {
            construct: () => ({
                exists: () => true,
                toPath: () => path,
            }),
        })
        .define("java.nio.charset.StandardCharsets", { static: { UTF_8: charset } })
        .define("java.nio.file.Files", {
            static: {
                readAllLines: () => ({ lines: selectionText.split("\n") }),
            },
        })
        .define("java.lang.String", {
            static: {
                join: (delimiter, lines) => lines.lines.join(delimiter),
            },
        })
        .define("xv0.z1", { static: { r: () => "account_a" } });
}

function createHookBridge(store) {
    return new FakeJavaBridge(store)
        .define("px0.q1", { construct: () => ({ b: "", d: "", e: 0 }) })
        .define("op0.q", { construct: () => ({ i: 0, f: "", u2: null }) })
        .define("android.os.Parcel", {
            static: {
                obtain: () => ({
                    writeInt() {},
                    writeLong() {},
                    writeString() {},
                    setDataPosition() {},
                    recycle() {},
                }),
            },
        })
        .define("com.tencent.mm.plugin.msgquote.model.MsgQuoteItem", {
            construct: () => ({ m: "", e: 0 }),
        })
        .define("com.tencent.mm.pluginsdk.model.app.s0", {
            construct: (message, recipient) => ({ a: message, b: recipient }),
        });
}

test("普通 Hook 回调持续释放 thisObject 和对象参数，不会耗尽 256 个引用", () => {
    const store = new FakeHostObjects();
    const allows = id => id === "chosen";
    let rewritten = 0;
    const beforeBuilder = createBeforeBuilder({ enabled: true }, allows, (path, outcome) => {
        if (path === "plain" && outcome === "正文已改写") rewritten++;
    });

    for (let index = 0; index < 400; index++) {
        const rawBuilder = { b: "chosen", d: "你好", e: 1 };
        const builder = store.wrap(rawBuilder);
        // c(qp5.l) 路径带一个对象参数；每次发送都按 Hook 事件创建新的包装引用。
        const callbackArg = store.wrap({ callback: index });
        beforeBuilder({
            thisObject: builder,
            args: [callbackArg],
            result: undefined,
            throwable: null,
        });
        assert.equal(rawBuilder.d, "你好喵");
        assert.equal(store.live, 0);
    }
    assert.equal(rewritten, 400);
    assert.equal(store.maxLive, 2);
});

test("关闭功能时 Hook 回调仍释放本次事件引用", () => {
    const store = new FakeHostObjects();
    const beforeBuilder = createBeforeBuilder({ enabled: false }, () => true);
    for (let index = 0; index < 400; index++) {
        const rawBuilder = { b: "chosen", d: "你好", e: 1 };
        const builder = store.wrap(rawBuilder);
        const callbackArg = store.wrap({ callback: index });
        beforeBuilder({ thisObject: builder, args: [callbackArg], result: undefined, throwable: null });
        assert.equal(rawBuilder.d, "你好");
        assert.equal(store.live, 0);
    }
});

test("引用 Hook 回调释放 bundle 与 message 引用，并保持引用原文不变", () => {
    const store = new FakeHostObjects();
    const allows = id => id === "chosen";
    let rewritten = 0;
    const beforeQuote = createBeforeQuote({ enabled: true }, allows, (path, outcome) => {
        if (path === "quote" && outcome === "待发送引用正文已改写") rewritten++;
    });

    for (let index = 0; index < 400; index++) {
        const rawQuote = { m: "原始引用", e: 42 };
        const rawMessage = { i: 57, f: "你好", u2: rawQuote };
        const rawBundle = { a: rawMessage, b: "chosen" };
        beforeQuote({
            thisObject: null,
            args: [store.wrap(rawBundle)],
            result: undefined,
            throwable: null,
        });
        assert.equal(rawMessage.f, "你好喵");
        assert.equal(rawQuote.m, "原始引用");
        assert.equal(rawQuote.e, 42);
        assert.equal(store.live, 0);
    }
    assert.equal(rewritten, 400);
    assert.ok(store.maxLive <= 2);
});

test("引用 Hook 提前返回（非57/#/未选中）也释放 bundle 和 message", () => {
    const cases = [
        { message: { i: 49, f: "卡片", u2: null }, recipient: "chosen", allows: () => true },
        { message: { i: 57, f: "#原样", u2: null }, recipient: "chosen", allows: () => true },
        { message: { i: 57, f: "未选中", u2: null }, recipient: "other", allows: id => id === "chosen" },
    ];
    for (const scenario of cases) {
        const store = new FakeHostObjects();
        const beforeQuote = createBeforeQuote({ enabled: true }, scenario.allows);
        for (let index = 0; index < 400; index++) {
            const rawMessage = { ...scenario.message };
            const rawBundle = { a: rawMessage, b: scenario.recipient };
            beforeQuote({
                thisObject: null,
                args: [store.wrap(rawBundle)],
                result: undefined,
                throwable: null,
            });
            assert.equal(rawMessage.f, scenario.message.f);
            assert.equal(store.live, 0);
        }
    }
});

test("openNukeScope 反复读取选择文件不会泄漏 List 引用", () => {
    const store = new FakeHostObjects();
    const bridge = createScopeBridge(store);
    let errors = 0;
    const scope = openNukeScope(bridge, scriptId, () => errors++);
    assert.equal(scope.initialCount, 1);
    assert.equal(store.live, 3);

    for (let index = 0; index < 400; index++) {
        assert.equal(scope.allows("chosen"), true);
        assert.equal(scope.allows("other"), false);
        assert.equal(store.live, 3);
    }
    assert.equal(errors, 0);
    assert.ok(store.maxLive <= 4);

    scope.dispose();
    assert.equal(store.live, 0);
    scope.dispose();
    assert.equal(store.live, 0);
});

function createArrayScopeJava(readAllLines) {
    let readCount = 0;
    let disposedLines = 0;
    const Java = {
        use(name) {
            if (name === "android.os.UserHandle") return { myUserId: { overload: () => () => 0 } };
            if (name === "java.io.File") {
                return {
                    $new: () => ({
                        exists: { overload: () => () => true },
                        toPath: { overload: () => () => ({ $dispose() {} }) },
                        $dispose() {},
                    }),
                };
            }
            if (name === "java.nio.charset.StandardCharsets") {
                return { UTF_8: { value: { $dispose() {} } } };
            }
            if (name === "java.nio.file.Files") {
                return {
                    readAllLines: {
                        overload: () => () => {
                            readCount++;
                            return readAllLines(() => disposedLines++);
                        },
                    },
                };
            }
            if (name === "java.lang.String") {
                return { join: { overload: () => () => { throw new Error("不应走 Java String.join"); } } };
            }
            if (name === "xv0.z1") return { r: { overload: () => () => "account_a" } };
            throw new Error("未知类: " + name);
        },
    };
    return { Java, reads: () => readCount, disposedLines: () => disposedLines };
}

test("openNukeScope 对带 $dispose 的数组形态返回值也执行 finally 释放", () => {
    const arrayCalls = [];
    const host = createArrayScopeJava(dispose => {
        const lines = [selectionText];
        lines.$dispose = dispose;
        arrayCalls.push(lines);
        return lines;
    });
    const scope = openNukeScope(host.Java, scriptId, assert.fail);
    for (let index = 0; index < 300; index++) {
        assert.equal(scope.allows("chosen"), true);
    }
    scope.dispose();
    assert.equal(host.reads(), 301);
    assert.equal(host.disposedLines(), 301);
    assert.ok(arrayCalls.every(lines => typeof lines.$dispose === "function"));
});

test("openNukeScope 对没有 $dispose 的普通 JS 数组返回值不报错", () => {
    const host = createArrayScopeJava(() => Object.freeze([selectionText]));
    const scope = openNukeScope(host.Java, scriptId, assert.fail);
    for (let index = 0; index < 300; index++) {
        assert.equal(scope.allows("chosen"), true);
    }
    scope.dispose();
    assert.equal(host.disposedLines(), 0);
});

test("真实桥接自检在释放临时引用后可正常完成", () => {
    const store = new FakeHostObjects();
    const bridge = createHookBridge(store);
    verifyMessages(bridge);
    assert.equal(store.live, 0);
});
