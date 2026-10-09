// PB.statusView: モデルの状態(availability の4値と、Summarizer が無い 'none')から、画面の文とボタンを決める(§9.5)。
// summarize は要約ボタンを押せるか、download は「モデルを取り込む」を出すか(FR-7・FR-8)。
var PB = globalThis.PB || {};

PB.STATUS = {
	none: { text: 'この Chrome には組み込みの要約がありません。Chrome の版を確かめてください(149 以上が前提)', summarize: false, download: false },
	unavailable: {
		text: 'この PC か設定では組み込みの要約が使えません。空き容量・GPU かメモリの条件を満たしていない可能性があります。状態は chrome://on-device-internals で見られます',
		summarize: false,
		download: false,
	},
	downloadable: { text: '初回はモデルの取り込みが要ります(空き 22 GB 以上が要る・公式の条件)', summarize: false, download: true },
	downloading: { text: 'モデルを取り込み中です', summarize: false, download: true },
	available: { text: '使えます', summarize: true, download: false },
};

// 知らない値は unavailable と同じ扱い(押せない側に倒す)
PB.statusView = (state) => (Object.hasOwn(PB.STATUS, state) ? PB.STATUS[state] : PB.STATUS.unavailable);
