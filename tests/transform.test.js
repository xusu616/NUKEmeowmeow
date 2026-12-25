import test from "node:test";
import assert from "node:assert/strict";
import { transformMessage } from "../script/transform.js";

const cases = [
    ["你好", "你好喵"],
    ["你好！", "你好喵！"],
    ["你好？！", "你好喵？！"],
    ["你好，世界。", "你好喵，世界喵。"],
    ["你好喵！", "你好喵！"],
    ["嗯...", "嗯喵..."],
    ["嗯……", "嗯喵……"],
    ["3.14", "3.14喵"],
    ["./gradle", "./gradle喵"],
    ["你好\n世界\n", "你好喵\n世界喵\n"],
    ["你好\r\n世界\r\n", "你好喵\r\n世界喵\r\n"],
    ["你好  ", "你好喵  "],
    ["你好😀🤣", "你好喵😀🤣"],
    ["你好👨‍👩‍👧‍👦", "你好喵👨‍👩‍👧‍👦"],
    ["你好👍🏽", "你好喵👍🏽"],
    ["你好🇨🇳", "你好喵🇨🇳"],
    ["你好1️⃣", "你好喵1️⃣"],
    ["1️⃣", "1️⃣"],
    ["😀🤣", "😀🤣"],
    ["？！", "？！"],
    ["", ""],
    [" \n ", " \n "],
    ["https://example.com/我?x=1.2#你", "https://example.com/我?x=1.2#你"],
    ["  HTTPS://example.com", "  HTTPS://example.com"],
    ["#标题我你", "#标题我你"],
    ["#在吗？\n我喜欢你！", "#在吗？\n我喜欢你！"],
    [" #你好", " #你好喵"],
    ["你好\n#世界", "你好喵\n#世界喵"],
    ["看 https://example.com/a?x=1.2", "看 https://example.com/a?x=1.2"],
    ["链接 https://example.com/a，好看", "链接 https://example.com/a喵，好看喵"],
    ["我[微笑]你好", "我[微笑]你好喵"],
    ["`hello.world()`", "`hello.world()`"],
    ["```js\nconst 我 = 3.14;\n```\n你好", "```js\nconst 我 = 3.14;\n```\n你好喵"],
    ["在吗？不要啊！他妈 tm", "在嘛喵？不要呀喵！他喵 他喵"],
    ["@张三\u2005你好", "@张三\u2005你好喵"],
    ["@张三\u2005", "@张三\u2005喵"],
    ["@张三", "@张三 喵"],
    ["[微笑]", "[微笑]"],
];

for (const [input, expected] of cases) {
    test(JSON.stringify(input), () => {
        assert.equal(transformMessage(input), expected);
        assert.equal(transformMessage(expected), expected, "重复进入也不能叠加喵");
    });
}

test("可选设置", () => {
    assert.equal(transformMessage("我喜欢你", { replaceSelf: true, replaceYou: true }), "咱喜欢泥喵");
    assert.equal(transformMessage("我", { replaceSelf: true, selfReplacement: "$&" }), "$&喵");
    assert.equal(transformMessage("你好", { wave: true }), "你好喵~");
    assert.equal(transformMessage("你好喵~", { wave: true }), "你好喵~");
    assert.equal(transformMessage("你好", { paws: true }), "🐾你好喵🐾");
    assert.equal(transformMessage("🐾你好喵~🐾", { paws: true, wave: true }), "🐾你好喵~🐾");
    assert.equal(transformMessage("你好", { enabled: false }), "你好");
    assert.equal(transformMessage("#在吗？\n我喜欢你！", {
        replaceSelf: true, replaceYou: true, wave: true, paws: true,
    }), "#在吗？\n我喜欢你！");
    assert.equal(transformMessage("@我 你\u2005你好", { replaceSelf: true, replaceYou: true }), "@我 你\u2005泥好喵");
    assert.equal(transformMessage("在吗", { softenWords: false }), "在吗喵");
    assert.equal(transformMessage("https://example.com/我", { replaceSelf: true, wave: true, paws: true }), "https://example.com/我");
});

test("外部空值保留", () => {
    assert.equal(transformMessage(null), null);
    assert.equal(transformMessage(undefined), undefined);
});
