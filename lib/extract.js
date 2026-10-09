// PB_extractPage: ページの中で動かす取り出しの関数(popup から executeScript の func で注入する。§9.6)。
// 直列化して注入されるので、外の関数・変数を使わずこの関数の中だけで完結させる(D-5)。
// 入力欄の中身は読まず、除外も Readability もクローンにだけ行う(INV-5・INV-6)。
function PB_extractPage(mode, useReadability, doc) {
	doc = doc || document;
	const SKIP = 'input,textarea,select,option,[contenteditable],script,style,noscript,template,svg,iframe';
	// 行ごとに前後の空白を除き、空の行が3行以上続けば2行にし、全体の前後を除く
	const tidy = (s) =>
		s
			.split('\n')
			.map((l) => l.trim())
			.join('\n')
			.replace(/\n{4,}/g, '\n\n\n')
			.trim();
	const result = (source, text, reason) => ({
		ok: text.length > 0,
		source,
		text: mode === 'count' ? '' : text,
		chars: text.length,
		reason: text.length > 0 ? null : reason,
	});

	if (mode === 'count' || mode === 'selection') {
		const isField = (el) => !!el && el.nodeType === 1 && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || !!el.closest('[contenteditable]'));
		const elOf = (n) => n && (n.nodeType === 1 ? n : n.parentElement);
		const ae = doc.activeElement;
		const sel = doc.getSelection ? doc.getSelection() : null;
		if (isField(ae) || (sel && (isField(elOf(sel.anchorNode)) || isField(elOf(sel.focusNode))))) return result('selection', '', 'input');
		const text = tidy(sel ? String(sel) : '');
		if (!text && ae && /^I?FRAME$/.test(ae.tagName)) return result('selection', '', 'iframe');
		return result('selection', text, 'empty');
	}

	const strip = (root) => {
		for (const el of root.querySelectorAll(SKIP)) el.remove();
		return root;
	};
	if (useReadability && typeof Readability === 'function') {
		try {
			const article = new Readability(strip(doc.cloneNode(true))).parse();
			const text = tidy((article && article.textContent) || '');
			if (text) return result('readability', text, null);
		} catch (e) {
			// Readability が取れなければ下の FR-4 に落ちる(FR-5)
		}
	}
	const body = strip(doc.documentElement.cloneNode(true)).querySelector('body');
	return result('page', tidy(body ? body.textContent : ''), 'empty');
}
