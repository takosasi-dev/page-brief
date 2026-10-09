// PageBrief の画面の動き: タブ・選んだ部分の文字数・モデルの状態を出し、ボタンで取り出し → 要約 → 整形 → コピーする。
// 要約は Summarizer API だけ(INV-2)。読んだ文字と要約はこの画面の変数にだけ置き、保存しない(INV-7)。
// side panel(FR-17)で開いたときは「このタブを読み直す」を出し、タブが変わったら読み直すまで要約を止める。
'use strict';

const $ = (id) => document.getElementById(id);
const MSG = {
	cantRead: 'このページは Chrome の決まりで読めません',
	panelCantRead: 'このタブは読めません。Chrome の決まりで読めないページか、まだアイコンを押していないタブです(アイコンを押してから「このタブを読み直す」)',
	pageChanged: 'ページが変わりました。アイコンを押し直してください',
	panelStale: 'タブが変わりました。「このタブを読み直す」を押してください',
	input: '入力欄の中は読みません',
	iframe: 'iframe の中の選択は読めません',
	empty: '本文が見つかりません',
	headTooBig: '先頭の 1 段落だけで上限を超えます。分けて要約を使ってください',
	tooLong: '長すぎます。先頭だけ要約を使ってください',
	failed: '要約できませんでした',
	download: 'モデルを取り込めませんでした',
	status: 'モデルの状態を読めませんでした',
	copied: 'コピーしました',
	copyFailed: 'Ctrl+C で写してください',
};
// popup として開いたか(それ以外は side panel。拡張のページをタブで開いたときも side panel と同じ扱い)
const inPanel = !chrome.extension.getViews({ type: 'popup' }).includes(window);

let settings = { ...PB.settings.DEFAULTS };
let tab = null; // 読む対象のタブ
let readable = false; // 開いたときに注入できたか
let model = 'none'; // availability の値か 'none'(Summarizer が無い)
let busy = false;
let session = null;
let sessionKey = '';
let picked = null; // 最後に取り出した { text, source }(「もう一度」用。保存しない)
let lastMode = 'whole';
let extractSec = '0.0';

const show = (id, text) => ($(id).textContent = text);
const sec = (t0) => ((performance.now() - t0) / 1000).toFixed(1);
const options = (o) => ({
	type: o.type,
	length: o.length,
	format: 'markdown',
	expectedInputLanguages: ['ja', 'en'],
	outputLanguage: o.outputLanguage,
});

function note(text) {
	$('pageNote').hidden = !text;
	show('pageNote', text || '');
}

function showError(text, e) {
	$('error').hidden = false;
	show('errorText', text);
	$('errorBox').hidden = !e;
	show('errorDetail', e ? `${e.name}: ${e.message}` : '');
}

function updateButtons() {
	$('summarize').disabled = busy || !readable || !PB.statusView(model).summarize;
	for (const id of ['download', 'head', 'split', 'retry', 'reread']) $(id).disabled = busy;
}

// ボタンの処理を包む: 実行中はボタンを止め、例外は name と message を折りたたみで出す(FR-16)
async function run(fn, failText = MSG.failed) {
	busy = true;
	$('error').hidden = true;
	$('retry').hidden = true;
	show('progress', '');
	show('copyNote', '');
	updateButtons();
	try {
		await fn();
	} catch (e) {
		showError(failText, e);
		$('retry').hidden = !picked;
	} finally {
		show('progress', '');
		busy = false;
		updateButtons();
	}
}

async function extract(mode, useReadability) {
	const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: PB_extractPage, args: [mode, useReadability] });
	if (!res || !res.result) throw new Error('取り出しの結果が空でした');
	return res.result;
}

// FR-1・FR-2: タブのタイトル・URL と、選んだ部分の文字数(数だけ。INV-4)
async function readTab() {
	note('');
	readable = false;
	let r = { chars: 0, reason: null };
	try {
		[tab] = await chrome.tabs.query({ active: true, currentWindow: true });
		show('title', tab.title || '(タイトルなし)');
		show('url', tab.url || '');
		r = await extract('count', false);
		readable = true;
	} catch (e) {
		note(inPanel ? MSG.panelCantRead : MSG.cantRead);
	}
	show('selChars', String(r.chars));
	show('selNote', { input: MSG.input, iframe: MSG.iframe }[r.reason] || '');
	$('rangeSel').disabled = r.chars === 0;
	(r.chars > 0 ? $('rangeSel') : $('rangePage')).checked = true;
	updateButtons();
}

// FR-1・FR-8: モデルの状態。availability() が言語の options を受けない版なら options なしで聞き直す(Q-8)
async function refreshStatus() {
	try {
		if (typeof Summarizer === 'undefined') model = 'none';
		else model = await Summarizer.availability(options(settings)).catch(() => Summarizer.availability());
	} catch (e) {
		model = 'unavailable';
		showError(MSG.status, e);
	}
	const v = PB.statusView(model);
	show('status', v.text);
	$('dlRow').hidden = !v.download;
	updateButtons();
}

// create() は利用者の操作が要るので、ボタンの処理の最初(注入より前)に呼ぶ(§4・§10)。同じ設定なら作り直さない
async function getSession(o) {
	const key = JSON.stringify(options(o));
	if (session && sessionKey === key) return session;
	session?.destroy();
	session = null;
	const s = await Summarizer.create({
		...options(o),
		monitor(m) {
			m.addEventListener('downloadprogress', (e) => show('dlProgress', `${Math.round(e.loaded * 100)}%`));
		},
	});
	session = s;
	sessionKey = key;
	return s;
}

// 取り出した文字列を要約して結果欄に出す。mode: whole(1回)・head(FR-10)・split(FR-11)
async function summarize(s, o, mode) {
	lastMode = mode;
	const { text, source } = picked;
	const scope = { source };
	const t0 = performance.now();
	let input = text;
	if (mode === 'head') {
		input = await PB.fitHead(PB.units(text, PB.CHUNK_CHARS), (t) => s.measureInputUsage(t), s.inputQuota);
		if (!input) return showError(MSG.headTooBig);
		scope.headPercent = Math.floor((input.length / text.length) * 100);
	} else if (mode === 'split') {
		const chunks = PB.split(text, PB.CHUNK_CHARS);
		const parts = [];
		for (const [i, chunk] of chunks.entries()) {
			show('progress', `分けて要約中 ${i + 1}/${chunks.length}`);
			parts.push(await s.summarize(chunk));
		}
		input = parts.join('\n\n');
		if ((await s.measureInputUsage(input)) > s.inputQuota) return showError(MSG.tooLong);
		show('progress', 'まとめの要約中');
		scope.chunks = chunks.length;
	}
	const summary = await s.summarize(input);
	show('timing', `取り出し ${extractSec} 秒・要約 ${sec(t0)} 秒`);
	$('result').value = PB.format({ title: tab.title, url: tab.url, type: o.type, length: o.length, scope, summary });
	$('copy').disabled = false;
}

$('summarize').onclick = () =>
	run(async () => {
		const o = { ...settings };
		const s = await getSession(o);
		$('over').hidden = true;
		picked = null;
		const range = $('rangeSel').checked ? 'selection' : 'page';
		const t0 = performance.now();
		let r;
		try {
			if (range === 'page' && o.useReadability) {
				await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['vendor/readability/Readability.js'] });
			}
			r = await extract(range, o.useReadability);
		} catch (e) {
			return showError(MSG.pageChanged, e);
		}
		extractSec = sec(t0);
		show('timing', `取り出し ${extractSec} 秒`);
		if (!r.ok) return showError(MSG[r.reason] || MSG.empty);
		picked = { text: r.text, source: r.source };
		// FR-9: 上限を超えたら黙って切らず、先頭だけ・分けて要約を選ばせる
		const usage = await s.measureInputUsage(r.text);
		if (usage > s.inputQuota) {
			show('overText', `使用量 ${usage} / 上限 ${s.inputQuota}。このままでは要約できません。`);
			$('over').hidden = false;
			return;
		}
		await summarize(s, o, 'whole');
	});

const again = (mode) => () =>
	run(async () => {
		const o = { ...settings };
		await summarize(await getSession(o), o, mode);
	});
$('head').onclick = again('head');
$('split').onclick = again('split');
$('retry').onclick = () => again(lastMode)();

$('download').onclick = () =>
	run(async () => {
		show('dlProgress', '');
		await getSession({ ...settings });
		await refreshStatus();
	}, MSG.download);

// FR-13: 失敗したら全選択して手で写してもらう
$('copy').onclick = async () => {
	try {
		await navigator.clipboard.writeText($('result').value);
		$('error').hidden = true;
		show('copyNote', MSG.copied);
	} catch (e) {
		$('result').focus();
		$('result').select();
		show('copyNote', '');
		showError(MSG.copyFailed, e);
	}
};

// FR-14: 設定は変えたときだけ保存する
for (const id of ['type', 'length', 'outputLanguage', 'useReadability']) {
	$(id).onchange = async () => {
		settings[id] = id === 'useReadability' ? $(id).checked : $(id).value;
		await PB.settings.save(settings);
		await refreshStatus();
	};
}

// FR-17: side panel。外すときは manifest の sidePanel と side_panel を消すだけで、ボタンは出なくなる(NOTES.md)
if (inPanel) {
	$('reread').hidden = false;
	$('reread').onclick = () => run(readTab);
	const stale = () => {
		readable = false;
		note(MSG.panelStale);
		updateButtons();
	};
	chrome.tabs.onActivated.addListener((info) => tab && info.windowId === tab.windowId && stale());
	chrome.tabs.onUpdated.addListener((id, info) => tab && id === tab.id && info.status === 'loading' && stale());
} else if (chrome.sidePanel) {
	$('openPanel').hidden = false;
	$('openPanel').onclick = () =>
		chrome.sidePanel.open({ windowId: tab.windowId }).then(
			() => window.close(),
			(e) => showError('サイドパネルを開けませんでした', e),
		);
}

(async () => {
	settings = await PB.settings.load();
	for (const id of ['type', 'length', 'outputLanguage']) $(id).value = settings[id];
	$('useReadability').checked = settings.useReadability;
	await readTab();
	await refreshStatus();
})();
