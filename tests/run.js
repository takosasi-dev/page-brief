// tests/run.html の中身。fixtures を拡張の中の iframe で読み、DOMParser で文書にして lib の関数を試す(D-13)。
// 結果は #summary に「PASS n / FAIL m」で出し、body の data-done・data-summary にも入れる(窓なしの確認用)。
'use strict';

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const ok = (v, msg) => {
	if (!v) throw new Error(msg || '偽でした');
};
const eq = (actual, expected, msg) => {
	const a = JSON.stringify(actual);
	const e = JSON.stringify(expected);
	if (a !== e) throw new Error(`${msg ? msg + ': ' : ''}期待 ${e} / 実際 ${a}`);
};
const $ = (id) => document.getElementById(id);
const count = (s, re) => (s.match(re) || []).length;
const parse = (html) => new DOMParser().parseFromString(html, 'text/html');
const serialize = (doc) => new XMLSerializer().serializeToString(doc);
const F = {};

// fixtures を iframe で開いて文字列にする(fetch は使わない。AC-2)
const loadFixture = (name) =>
	new Promise((resolve, reject) => {
		const f = document.createElement('iframe');
		f.hidden = true;
		f.onload = () => {
			resolve(serialize(f.contentDocument));
			f.remove();
		};
		f.onerror = reject;
		f.src = `fixtures/${name}.html`;
		document.body.append(f);
	});

// ---- 取り出し(FR-3〜FR-5・INV-4〜INV-6) ----
const MARKERS = ['SCRIPT-', 'STYLE-', 'NOSCRIPT-', 'TEMPLATE-', 'SVG-', 'IFRAME-', 'OPTION-'];

test('FR-4・INV-5: secret.html の本文に SECRET- が 0 回(パスワード欄・textarea・contenteditable)', () => {
	const r = PB_extractPage('page', false, parse(F.secret));
	eq(r.source, 'page');
	ok(r.ok);
	eq(count(r.text, /SECRET-/g), 0);
});

test('FR-4: script・style・noscript・template・svg・iframe・option の文字が出ない', () => {
	const r = PB_extractPage('page', false, parse(F.secret));
	for (const m of MARKERS) eq(r.text.includes(m), false, m);
});

test('FR-4: 公開の段落は残り、chars は text の長さ', () => {
	const r = PB_extractPage('page', false, parse(F.secret));
	ok(r.text.includes('これは公開の本文です。'));
	ok(r.text.includes('二つ目の公開の段落です。'));
	eq(r.chars, r.text.length);
	eq(r.reason, null);
});

test('§9.6: 空白の整え方(行の前後を除く・空の行は2行まで・全体の前後を除く)', () => {
	const r = PB_extractPage('page', false, parse('<body>\n   a  \n\n\n\n\n  b \n \n\n\n\n c</body>'));
	eq(r.text, 'a\n\n\nb\n\n\nc');
});

test('§10: 本文が空なら ok=false・reason=empty', () => {
	eq(PB_extractPage('page', false, parse('<body><input value="x"></body>')), { ok: false, source: 'page', text: '', chars: 0, reason: 'empty' });
});

test('FR-5: Readability で ja-article の記事の本文を取る', () => {
	const r = PB_extractPage('page', true, parse(F.ja));
	eq(r.source, 'readability');
	ok(r.text.includes('雨水タンク'));
	ok(r.text.includes('藻とぼうふらの対策'));
	eq(r.text.includes('NAV-HOME'), false, 'nav が残った');
});

test('FR-5・INV-5: Readability でも SECRET- と除外した物の文字が出ない', () => {
	const r = PB_extractPage('page', true, parse(F.secret));
	eq(count(r.text, /SECRET-/g), 0);
	for (const m of MARKERS) eq(r.text.includes(m), false, m);
});

test('FR-5: nav-heavy では Readability の方が短く、記事の文は残る', () => {
	const a = PB_extractPage('page', false, parse(F.nav));
	const c = PB_extractPage('page', true, parse(F.nav));
	eq(c.source, 'readability');
	ok(c.chars < a.chars, `${c.chars} < ${a.chars}`);
	ok(c.text.includes('自転車置き場'));
});

test('FR-5: Readability が無ければ FR-4 に落ちる', () => {
	const keep = window.Readability;
	window.Readability = undefined;
	try {
		eq(PB_extractPage('page', true, parse(F.ja)).source, 'page');
	} finally {
		window.Readability = keep;
	}
});

test('FR-5: Readability が何も取れなければ FR-4 に落ちる', () => {
	eq(PB_extractPage('page', true, parse('<body></body>')).source, 'page');
});

test('INV-6: 取り出しは渡した文書を変えない(FR-4・FR-5)', () => {
	const doc = parse(F.secret);
	const before = serialize(doc);
	PB_extractPage('page', false, doc);
	PB_extractPage('page', true, doc);
	eq(serialize(doc) === before, true);
});

const sel = document.getSelection();
const LIVE = '選択の試験の文です。ここを選びます。';

test('FR-3: 選んだ部分を文字列で読む', () => {
	document.activeElement.blur();
	sel.selectAllChildren($('livePara'));
	eq(PB_extractPage('selection', false), { ok: true, source: 'selection', text: LIVE, chars: LIVE.length, reason: null });
});

test('INV-4: count は文字列を返さず数だけ返す', () => {
	sel.selectAllChildren($('livePara'));
	eq(PB_extractPage('count', false), { ok: true, source: 'selection', text: '', chars: LIVE.length, reason: null });
});

test('FR-3・INV-5: textarea にフォーカスがあれば 0 文字・input', () => {
	$('liveTa').focus();
	$('liveTa').select();
	eq(PB_extractPage('selection', false), { ok: false, source: 'selection', text: '', chars: 0, reason: 'input' });
	eq(PB_extractPage('count', false).reason, 'input');
	$('liveTa').blur();
});

test('FR-3・INV-5: contenteditable の中は 0 文字・input', () => {
	$('liveCe').focus();
	sel.selectAllChildren($('liveCe'));
	eq(PB_extractPage('selection', false).chars, 0);
	eq(PB_extractPage('selection', false).reason, 'input');
	$('liveCe').blur();
});

test('§10: 選択が無ければ 0 文字・empty', () => {
	sel.removeAllRanges();
	eq(PB_extractPage('selection', false), { ok: false, source: 'selection', text: '', chars: 0, reason: 'empty' });
});

test('§10: フォーカスが iframe の中なら 0 文字・iframe', () => {
	sel.removeAllRanges();
	$('liveFrame').focus();
	eq(PB_extractPage('count', false).reason, 'iframe');
	$('liveFrame').blur();
});

// ---- 出力の形(FR-12・§9.4・INV-10) ----
const base = {
	title: 'ページのタイトル',
	url: 'https://example.com/page',
	type: 'key-points',
	length: 'medium',
	scope: { source: 'page' },
	summary: '- 要点1\n- 要点2',
	date: new Date(2026, 8, 26),
};

test('FR-12: §9.4 の形そのまま', () => {
	eq(
		PB.format(base),
		'- [ページのタイトル](https://example.com/page)\n\n> 機械要約(PageBrief・Chrome 端末内 AI・key-points/medium・ページ本文・2026-09-26)。原文で確かめてから使うこと。\n\n- 要点1\n- 要点2\n',
	);
});

test('§9.4: タイトルが空ならリンクの文字に URL を使う', () => {
	for (const title of ['', undefined, '  ']) eq(PB.format({ ...base, title }).split('\n')[0], '- [https://example.com/page](https://example.com/page)', String(title));
});

test('§9.4: タイトルの [ ] は全角の ［ ］ にする', () => {
	eq(PB.format({ ...base, title: 'a[b]c' }).split('\n')[0], '- [a［b］c](https://example.com/page)');
});

test('§9.4: URL の空白・( ) は %20・%28・%29 にする', () => {
	eq(PB.format({ ...base, url: 'https://example.com/a b(c)' }).split('\n')[0], '- [ページのタイトル](https://example.com/a%20b%28c%29)');
});

test('§9.4: 範囲の5種', () => {
	const cases = [
		[{ source: 'selection' }, '選んだ部分'],
		[{ source: 'page' }, 'ページ本文'],
		[{ source: 'readability' }, 'ページ本文(Readability)'],
		[{ source: 'page', headPercent: 37 }, 'ページ本文の先頭の約 37%'],
		[{ source: 'page', chunks: 4 }, 'ページ本文を 4 分割'],
	];
	for (const [scope, label] of cases) {
		eq(PB.scopeLabel(scope), label);
		ok(PB.format({ ...base, scope }).includes(`・key-points/medium・${label}・2026-09-26)`), label);
	}
});

test('§9.4: 末尾は改行1つ(要約の前後の空白は除く)', () => {
	const s = PB.format({ ...base, summary: '\n- x\n\n\n' });
	ok(s.endsWith('\n\n- x\n'));
	ok(!s.endsWith('\n\n'));
});

test('§9.4: 日付は現地時刻の YYYY-MM-DD', () => {
	ok(PB.format({ ...base, date: new Date(2027, 0, 5, 23, 59) }).includes('・2027-01-05)'));
});

test('INV-10: 1行目が出典行、3行目が印', () => {
	const lines = PB.format({ ...base, summary: 'x' }).split('\n');
	ok(lines[0].startsWith('- ['));
	ok(lines[2].startsWith('> 機械要約(PageBrief'));
});

// ---- 分ける・先頭を取る(FR-10・FR-11・§9.6) ----
test('PB.split: 段落の境目で詰める', () => {
	eq(PB.split('aaa\n\nbbb\n\nccc', 5), ['aaa\n\n', 'bbb\n\n', 'ccc']);
	eq(PB.split('aaa\n\nbbb\n\nccc', 10), ['aaa\n\nbbb\n\n', 'ccc']);
	eq(PB.split('aaa\n\n\nbbb', 6), ['aaa\n\n\n', 'bbb']);
});

test('PB.split: maxChars を超える段落は 。.!? の後で切る', () => {
	eq(PB.split('一文目。二文目。三文目。', 8), ['一文目。二文目。', '三文目。']);
	eq(PB.split('One. Two! Three?', 7), ['One.', ' Two!', ' Three?']);
});

test('PB.split: 文でも超えれば maxChars で切る', () => {
	eq(PB.split('x'.repeat(25), 10), ['x'.repeat(10), 'x'.repeat(10), 'x'.repeat(5)]);
});

test('PB.split: long.html の片は全部 maxChars 以下で、つなぐと元に戻る', () => {
	const text = PB_extractPage('page', false, parse(F.long)).text;
	ok(text.length > 40000, `long.html の本文 ${text.length} 文字`);
	for (const max of [PB.CHUNK_CHARS, 500, 37, 1]) {
		const parts = PB.split(text, max);
		ok(parts.every((p) => p.length > 0 && p.length <= max), `max ${max}`);
		eq(parts.join('') === text, true, `max ${max}`);
	}
});

test('PB.split: 空の文字列は空の配列、maxChars が 1 未満は例外', () => {
	eq(PB.split('', 10), []);
	let threw = false;
	try {
		PB.split('abc', 0);
	} catch (e) {
		threw = e instanceof RangeError;
	}
	ok(threw);
});

const len = async (t) => t.length;

test('PB.fitHead: 偽の measure で上限以下の一番長い先頭を返す', async () => {
	const paras = ['aaaa\n\n', 'bbbb\n\n', 'cccc'];
	eq(await PB.fitHead(paras, len, 12), 'aaaa\n\nbbbb\n\n');
	eq(await PB.fitHead(paras, len, 11), 'aaaa\n\n');
	eq(await PB.fitHead(paras, len, 16), 'aaaa\n\nbbbb\n\ncccc');
	eq(await PB.fitHead(paras, len, 5), '');
	eq(await PB.fitHead([], len, 5), '');
});

test('PB.fitHead: 先頭から1つずつ足す方法と同じ答え(long.html・いろいろな上限)', async () => {
	const units = PB.units(PB_extractPage('page', false, parse(F.long)).text, 200);
	const measure = async (t) => Math.ceil(t.length / 3);
	for (const quota of [0, 1, 50, 333, 1000, 5000, 1e9]) {
		let best = '';
		for (let i = 1; i <= units.length; i++) {
			const t = units.slice(0, i).join('');
			if ((await measure(t)) > quota) break;
			best = t;
		}
		eq((await PB.fitHead(units, measure, quota)) === best, true, `quota ${quota}`);
	}
});

// ---- 設定(FR-14・§9.3・INV-7) ----
const D = PB.settings.DEFAULTS;

test('§9.3: 壊れた値・知らない版は既定', () => {
	for (const raw of [undefined, null, 'x', 1, [], { v: 2, type: 'tldr' }]) eq(PB.settings.clean(raw), D, JSON.stringify(raw));
});

test('§9.3: 知らない値の欄だけ既定にし、知っている値は残す', () => {
	eq(PB.settings.clean({ v: 1, type: 'teaser', length: 'long', outputLanguage: 'fr', useReadability: 'yes' }), {
		v: 1,
		type: 'key-points',
		length: 'long',
		outputLanguage: 'ja',
		useReadability: true,
	});
	eq(PB.settings.clean({ v: 1, type: 'headline', length: 'short', outputLanguage: 'en', useReadability: false }), {
		v: 1,
		type: 'headline',
		length: 'short',
		outputLanguage: 'en',
		useReadability: false,
	});
});

test('INV-7: 保存するキーは settings だけで 300 文字未満、読み込みでは書き戻さない', async () => {
	const store = {};
	let sets = 0;
	const area = {
		get: async (k) => (k in store ? { [k]: store[k] } : {}),
		set: async (o) => {
			sets++;
			Object.assign(store, JSON.parse(JSON.stringify(o)));
		},
	};
	eq(await PB.settings.load(area), D);
	await PB.settings.save({ ...D, type: 'tldr', extra: 'ページの中身' }, area);
	eq(Object.keys(store), ['settings']);
	ok(JSON.stringify(store).length < 300);
	eq((await PB.settings.load(area)).type, 'tldr');
	store.settings = { v: 1, type: 'bad' };
	sets = 0;
	eq((await PB.settings.load(area)).type, 'key-points');
	eq(sets, 0);
});

// ---- モデルの状態(AC-17・§9.5) ----
const EXPECT = [
	['none', 'この Chrome には組み込みの要約がありません。Chrome の版を確かめてください(149 以上が前提)', false, false],
	[
		'unavailable',
		'この PC か設定では組み込みの要約が使えません。空き容量・GPU かメモリの条件を満たしていない可能性があります。状態は chrome://on-device-internals で見られます',
		false,
		false,
	],
	['downloadable', '初回はモデルの取り込みが要ります(空き 22 GB 以上が要る・公式の条件)', false, true],
	['downloading', 'モデルを取り込み中です', false, true],
	['available', '使えます', true, false],
];
for (const [state, text, summarize, download] of EXPECT) {
	test(`AC-17: ${state} → §9.5 の文とボタン`, () => eq(PB.statusView(state), { text, summarize, download }));
}

test('§9.5: 知らない状態は unavailable と同じ(押せない側)', () => {
	eq(PB.statusView('something-new'), PB.statusView('unavailable'));
	eq(PB.statusView('toString'), PB.statusView('unavailable'));
});

(async () => {
	[F.secret, F.ja, F.long, F.nav] = await Promise.all(['secret', 'ja-article', 'long', 'nav-heavy'].map(loadFixture));
	let pass = 0;
	let fail = 0;
	for (const t of tests) {
		const li = document.createElement('li');
		try {
			await t.fn();
			pass++;
			li.textContent = `PASS ${t.name}`;
		} catch (e) {
			fail++;
			li.className = 'fail';
			li.textContent = `FAIL ${t.name} — ${e.message}`;
		}
		$('list').append(li);
	}
	sel.removeAllRanges();
	const summary = `PASS ${pass} / FAIL ${fail}`;
	$('summary').textContent = summary;
	document.body.dataset.summary = summary;
	document.body.dataset.done = '1';
})();
