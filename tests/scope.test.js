import test from "node:test";
import assert from "node:assert/strict";
import { createSelectionScope, parseSelection } from "../script/scope.js";

const id = "local.wechat.meow";
const entry = (conversationId, accountId = "account_a", platform = "wechat") => ({ platform, accountId, conversationId });

test("Nuke 中未选择任何聊天时全部保持原样", () => {
    for (const document of [{}, { [id]: [] }, { other_script: [entry("filehelper")] }]) {
        const allows = createSelectionScope(() => JSON.stringify(document), () => "account_a", id, assert.fail);
        assert.equal(allows("filehelper"), false);
        assert.equal(allows("other"), false);
    }
});

test("只有当前脚本、当前微信账号、wechat 平台的已选会话生效", () => {
    const document = { [id]: [entry("chosen"), entry("other_account", "account_b"), entry("qq_chat", "account_a", "qq")] };
    const allows = createSelectionScope(() => JSON.stringify(document), () => "account_a", id, assert.fail);
    assert.equal(allows("chosen"), true);
    for (const recipient of ["unselected", "other_account", "qq_chat"]) assert.equal(allows(recipient), false);
});

test("选择或取消选择下一条消息立即生效，不使用启动快照", () => {
    let selected = [entry("first")];
    const allows = createSelectionScope(() => JSON.stringify({ [id]: selected }), () => "account_a", id, assert.fail);
    assert.equal(allows("first"), true);
    selected = [entry("second")];
    assert.equal(allows("first"), false);
    assert.equal(allows("second"), true);
    selected = [];
    assert.equal(allows("second"), false);
});

test("账号切换不复用前一个账号的聊天选择", () => {
    let account = "account_a";
    const allows = createSelectionScope(() => JSON.stringify({ [id]: [entry("chosen")] }), () => account, id, assert.fail);
    assert.equal(allows("chosen"), true);
    account = "account_b";
    assert.equal(allows("chosen"), false);
    account = null;
    assert.equal(allows("chosen"), false);
});

test("读取/格式失败时不扩大范围，恢复后重新读取", () => {
    let contents = "{";
    let errors = 0;
    const allows = createSelectionScope(() => contents, () => "account_a", id, () => errors++);
    assert.equal(allows("chosen"), false);
    assert.equal(allows("chosen"), false);
    assert.equal(errors, 1);
    contents = JSON.stringify({ [id]: [entry("chosen")] });
    assert.equal(allows("chosen"), true);
    contents = "bad";
    assert.equal(allows("chosen"), false);
    assert.equal(errors, 2);
});

test("Nuke 文件 I/O 错误时保持原消息", () => {
    let cause;
    const error = new Error("file not readable");
    const allows = createSelectionScope(() => { throw error; }, () => "account_a", id, value => cause = value);
    assert.equal(allows("chosen"), false);
    assert.equal(cause, error);
});

test("不接受损坏的选择结构", () => {
    for (const value of [null, [], { [id]: true }, { [id]: [{}] }, { [id]: [null] }]) {
        assert.throws(() => parseSelection(JSON.stringify(value), id), /无效/);
    }
});
