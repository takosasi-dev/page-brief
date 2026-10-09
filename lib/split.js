// PB.split / PB.fitHead: 長い本文を段落の境目で分ける・上限に収まる先頭を取る(§9.6・FR-10・FR-11)。
// PB.CHUNK_CHARS は §8.3 {{CHUNK_CHARS}} の仮決め(NOTES.md の仮決め一覧)。実測が出たらここだけ差し替える。
var PB = globalThis.PB || {};

PB.CHUNK_CHARS = 1500;

// 空の行(段落)の後で切り、maxChars を超える段落は 。.!? の後で、それでも超えれば maxChars で切る。片をつなぐと元に戻る
PB.units = (text, maxChars) => {
	if (!(maxChars >= 1)) throw new RangeError('maxChars は 1 以上');
	const out = [];
	for (const para of text.split(/(?<=\n\n)(?=[^\n])/)) {
		if (para.length <= maxChars) {
			if (para) out.push(para);
			continue;
		}
		for (const s of para.split(/(?<=[。.!?])/)) {
			for (let i = 0; i < s.length; i += maxChars) out.push(s.slice(i, i + maxChars));
		}
	}
	return out;
};

// units を先頭から maxChars 以下に詰めた片の配列。つなぐと元の文字列に戻る
PB.split = (text, maxChars) => {
	const chunks = [];
	let cur = '';
	for (const u of PB.units(text, maxChars)) {
		if (cur && cur.length + u.length > maxChars) {
			chunks.push(cur);
			cur = '';
		}
		cur += u;
	}
	if (cur) chunks.push(cur);
	return chunks;
};

// 段落を先頭から足し、await measure(text) <= quota を満たす一番長い先頭を返す(1つも収まらなければ '')
// ponytail: 長いほど使用量が増える前提の二分探索(measure の呼び出しは log n 回)。前提が崩れる実物が出たら先頭から1つずつ足す形に戻す
PB.fitHead = async (paragraphs, measure, quota) => {
	let lo = 0;
	let hi = paragraphs.length;
	while (lo < hi) {
		const mid = Math.ceil((lo + hi) / 2);
		if ((await measure(paragraphs.slice(0, mid).join(''))) <= quota) lo = mid;
		else hi = mid - 1;
	}
	return paragraphs.slice(0, lo).join('');
};
