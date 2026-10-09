// PB.settings: storage.local の settings(§9.3)の既定値・読み込み・保存。壊れた値・知らない値は既定で動く。
// 読み込みでは書き戻さない(上書きは利用者が設定を変えたときだけ)。置くのは設定だけ(INV-7)。
// useReadability の既定は §8.4 の判定の仮決め(NOTES.md の仮決め一覧)。
var PB = globalThis.PB || {};

PB.settings = {
	DEFAULTS: { v: 1, type: 'key-points', length: 'medium', outputLanguage: 'ja', useReadability: true },
	CHOICES: { type: ['key-points', 'tldr', 'headline'], length: ['short', 'medium', 'long'], outputLanguage: ['ja', 'en'] },

	clean(raw) {
		const d = PB.settings.DEFAULTS;
		if (!raw || typeof raw !== 'object' || raw.v !== 1) return { ...d };
		const pick = (k) => (PB.settings.CHOICES[k].includes(raw[k]) ? raw[k] : d[k]);
		return {
			v: 1,
			type: pick('type'),
			length: pick('length'),
			outputLanguage: pick('outputLanguage'),
			useReadability: typeof raw.useReadability === 'boolean' ? raw.useReadability : d.useReadability,
		};
	},

	async load(area = chrome.storage.local) {
		return PB.settings.clean((await area.get('settings')).settings);
	},

	save(s, area = chrome.storage.local) {
		return area.set({ settings: PB.settings.clean(s) });
	},
};
