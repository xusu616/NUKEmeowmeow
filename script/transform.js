// 规则参考奶茶小义《变成真正的猫娘》；按 Unicode 码点处理，避免拆开 emoji。
const punctuation = new Set(Array.from("嗷呜？！?!。，,～~;；()（）：:.”…"));
const protectedToken = /https?:\/\/[^\s<>"，。！？；、（）]+|`[^`\r\n]*`|\[[^\]\r\n]+\]|@[^\r\n\u2005\u2006\u2009\u00a0]*[\u2005\u2006\u2009\u00a0]|@\S+(?=\s|$)/gu;

export const defaultOptions = Object.freeze({
    enabled: true,
    softenWords: true,
    replaceSelf: false,
    selfReplacement: "咱",
    replaceYou: false,
    youReplacement: "泥",
    wave: false,
    paws: false,
});

function isEmoji(cp) {
    return (cp >= 0x2300 && cp <= 0x27bf)
        || (cp >= 0x2900 && cp <= 0x297f)
        || (cp >= 0x1f000 && cp <= 0x1ffff)
        || (cp >= 0xfe00 && cp <= 0xfe0f)
        || cp === 0x200d || cp === 0x20e3
        || (cp >= 0xe0020 && cp <= 0xe007f);
}

function isSymbol(char) {
    return punctuation.has(char) || isEmoji(char.codePointAt(0))
        || /^[0-9#*]\ufe0f?\u20e3$/u.test(char);
}

function replaceWords(text, options) {
    let result = text;
    if (options.softenWords) {
        result = result.replace(/他妈|踏马|他么|他马|\btm\b/gi, "他喵")
            .replace(/在吗/g, "在嘛").replace(/不要啊/g, "不要呀");
    }
    if (options.replaceSelf) result = result.split("我").join(options.selfReplacement);
    if (options.replaceYou) result = result.split("你").join(options.youReplacement);
    return result;
}

function lineTokens(line, options) {
    const tokens = [];
    function appendText(text) {
        // 键帽 emoji 的首字符是普通数字，必须作为整体处理，不能在数字与变体符之间加喵。
        for (const match of replaceWords(text, options).matchAll(/[0-9#*]\ufe0f?\u20e3|[\s\S]/gu)) {
            tokens.push({ text: match[0], protected: false });
        }
    }
    let offset = 0;
    for (const match of line.matchAll(protectedToken)) {
        appendText(line.slice(offset, match.index));
        tokens.push({ text: match[0], protected: true, mention: match[0].startsWith("@") });
        offset = match.index + match[0].length;
    }
    appendText(line.slice(offset));
    return tokens;
}

function transformLine(line, options) {
    // 链接、标题、代码块由调用方按整行跳过，所有可选替换也不进入这些行。
    const tokens = lineTokens(line, options);
    let result = "";
    let symbolRun = false;
    let hasBody = false;
    let lastIsProtected = false;
    let lastIsMention = false;
    for (let index = 0; index < tokens.length; index++) {
        const token = tokens[index];
        if (token.protected) {
            result += token.text;
            symbolRun = false;
            hasBody = true;
            lastIsProtected = true;
            lastIsMention = token.mention;
            continue;
        }
        let text = token.text;
        let special = isSymbol(text);
        if (text === ".") {
            while (index + 1 < tokens.length && tokens[index + 1].text === "."
                && !tokens[index + 1].protected) {
                text += ".";
                index++;
            }
            special = text.length >= 3;
        }
        if (special && !symbolRun && hasBody && !result.trimEnd().endsWith("喵")) {
            // 插入到尾随空白之前，保留空格、换行和微信 @ 分隔符。
            result = result.replace(/\s*$/u, tail => "喵" + tail);
        }
        result += text;
        if (!/\s/u.test(text)) {
            symbolRun = special;
            lastIsProtected = false;
            lastIsMention = false;
            if (!special) hasBody = true;
        }
    }
    const trimmed = result.trimEnd();
    if (!hasBody) return line; // 空白、纯标点、纯 emoji 原样发送。
    if (lastIsMention) {
        // @ 本身也能触发：喵放在 @ 标签的分隔符之后，不插进昵称中。
        result += /\s$/u.test(result) ? "喵" : " 喵";
    } else if (!symbolRun && !lastIsProtected && !trimmed.endsWith("喵")) {
        result = result.replace(/\s*$/u, tail => "喵" + tail);
    }
    if (options.wave && !/[~～]$/u.test(result.trimEnd())) {
        result = result.replace(/\s*$/u, tail => "~" + tail);
    }
    return result;
}

export function transformMessage(text, overrides = {}) {
    const options = { ...defaultOptions, ...overrides };
    // 输入来自微信发送方法；空消息、非字符串属于外部边界，直接保留。
    if (typeof text !== "string" || text.startsWith("#") || !text.trim() || !options.enabled) return text;
    const hasPaws = options.paws && text.startsWith("🐾") && text.endsWith("🐾") && text.length > 4;
    const body = hasPaws ? text.slice(2, -2) : text;
    let fence = null;
    const result = body.split(/(\r?\n)/u).map((line, index) => {
        if (index % 2 === 1) return line;
        const trimmed = line.trimStart();
        const fenceMatch = /^(\x60{3,}|~{3,})/u.exec(trimmed);
        if (fenceMatch) {
            if (fence === null) fence = fenceMatch[1][0];
            else if (fence === fenceMatch[1][0]) fence = null;
            return line;
        }
        if (fence !== null || /^https?:\/\//iu.test(trimmed)) return line;
        return transformLine(line, options);
    }).join("");
    // 只装饰确实被处理过的消息，不改动整条链接、代码或纯表情。
    if (options.paws && (hasPaws || result !== body)) return "🐾" + result + "🐾";
    return result;
}
