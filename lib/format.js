// PB.format: 出典行・機械要約の印・要約をつないで、コピーする Markdown を作る純関数(§9.4・FR-12)。
// 出典行の書式は SourceStamp が決めるまでの仮の形(D-16・Q-2)。印は必ず付ける(INV-10)。
var PB = globalThis.PB || {};

// 印の <範囲>。source は PB_extractPage の source。headPercent か chunks があれば「先頭の約 n%」「m 分割」を付ける
PB.scopeLabel = ({ source, headPercent, chunks }) => {
	const base = source === 'selection' ? '選んだ部分' : source === 'readability' ? 'ページ本文(Readability)' : 'ページ本文';
	if (headPercent != null) return `${base}の先頭の約 ${headPercent}%`;
	if (chunks) return `${base}を ${chunks} 分割`;
	return base;
};

PB.format = ({ title, url, type, length, scope, summary, date = new Date() }) => {
	const link = String(url).replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
	const name = String(title || '').trim().replace(/\[/g, '［').replace(/\]/g, '］') || link;
	const pad = (n) => String(n).padStart(2, '0');
	const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	return (
		`- [${name}](${link})\n\n` +
		`> 機械要約(PageBrief・Chrome 端末内 AI・${type}/${length}・${PB.scopeLabel(scope)}・${day})。原文で確かめてから使うこと。\n\n` +
		`${String(summary).trim()}\n`
	);
};
