(function (global) {
	'use strict';

	function createExportTools(deps) {
		const {
			state,
			ymConfig,
			STORAGE_KEYS,
			loadSavedJson,
			saveJson,
			escapeHtml,
			getVenueById,
			getVenueTitle,
			resolveShioriItemSpot,
			resolveShioriItemCoords,
			buildGoogleMapsDirectionsUrl,
			buildGoogleMapsPlaceUrl,
			buildVenueGoogleMapsQuery,
			calcStraightDistanceMeters,
			formatStraightDistanceLabel,
			buildShioriNumberedPinEntries,
			getShioriItemKey,
			isShioriItemCandidate,
			isShioriOwner,
			formatDateShortWithWeekday,
			formatDatesDots,
			timeToMinutes,
			computeEndTime,
			showToast,
			EXT_LINK_SVG,
			ARROW_DOWN_SVG,
			PRINT_DOC_SVG,
			isVenueLocationShioriItem,
			getShioriItemGenreLabel,
			isProtectedLiveScheduleItem,
			latLngToWorldPixel,
			buildGoogleMapsSearchUrl,
			buildGoogleMapsFullRouteUrl,
			WEEKDAY_JA,
			getTodayJstIso,
			getPlanDayIso,
			flushActiveShioriEdits
		} = deps;

	const CLIENT_OS_ORDER = ['ios', 'android', 'windows', 'macos'];

	const CLIENT_OS_LABELS = {
		ios: 'iPhone / iPad',
		android: 'Android',
		windows: 'Windows',
		macos: 'Mac',
		other: 'お使いの端末'
	};

	function detectClientOs() {
		try {
			const nav = typeof navigator !== 'undefined' ? navigator : null;
			if (!nav) return 'other';
			const uaDataPlatform = (nav.userAgentData && typeof nav.userAgentData.platform === 'string')
				? nav.userAgentData.platform.toLowerCase()
				: '';
			const ua = String(nav.userAgent || '');
			const platform = String(nav.platform || '').toLowerCase();
			const maxTouchPoints = Number(nav.maxTouchPoints || 0);

			if (/iphone|ipad|ipod/i.test(ua) || uaDataPlatform === 'ios') {
				return 'ios';
			}
			// iPadOS のデスクトップ表示は Macintosh を名乗るためタッチ点数で iOS と判定
			if ((/macintosh/i.test(ua) || platform.includes('mac') || uaDataPlatform === 'macos') && maxTouchPoints > 1) {
				return 'ios';
			}
			if (/android/i.test(ua) || uaDataPlatform === 'android') {
				return 'android';
			}
			if (/windows|win32|win64/i.test(ua) || platform.includes('win') || uaDataPlatform === 'windows') {
				return 'windows';
			}
			if (/macintosh|mac os x/i.test(ua) || platform.includes('mac') || uaDataPlatform === 'macos') {
				return 'macos';
			}
		} catch (e) {
			return 'other';
		}
		return 'other';
	}

	function getClientOsLabel(os) {
		return CLIENT_OS_LABELS[os] || CLIENT_OS_LABELS.other;
	}

	function buildOsAdaptiveGuideHtml(guideMap, commonItemsHtml = '') {
		const os = detectClientOs();
		if (os === 'other' || !guideMap[os]) {
			const allItems = CLIENT_OS_ORDER
				.filter(key => Boolean(guideMap[key]))
				.map(key => `<li><strong>${escapeHtml(getClientOsLabel(key))}：</strong>${guideMap[key]}</li>`)
				.join('');
			return `
				<div class="ym-gcal-guide-box">
					<ul class="ym-gcal-guide-list">
						${allItems}
						${commonItemsHtml}
					</ul>
				</div>
			`;
		}

		const otherItems = CLIENT_OS_ORDER
			.filter(key => key !== os && Boolean(guideMap[key]))
			.map(key => `<li><strong>${escapeHtml(getClientOsLabel(key))}：</strong>${guideMap[key]}</li>`)
			.join('');

		return `
			<div class="ym-gcal-guide-box">
				<ul class="ym-gcal-guide-list">
					<li><strong>${escapeHtml(getClientOsLabel(os))}：</strong>${guideMap[os]}</li>
					${commonItemsHtml}
				</ul>
			</div>
			<details class="ym-other-os-guide">
				<summary>他の端末での手順を見る</summary>
				<ul class="ym-gcal-guide-list">
					${otherItems}
				</ul>
			</details>
		`;
	}

	const GCAL_EXPORT_OS_GUIDES = {
		ios: '.ics を開くだけで標準カレンダーへ全予定をまとめて追加できます（Googleカレンダー利用時は各予定の「Googleカレンダーへ追加」も利用可）。',
		android: '各予定の詳細にある「Googleカレンダーへ追加」から1タップ登録、または .ics に対応したカレンダーアプリで開いて取り込めます。',
		windows: '.ics をPC版Googleカレンダー（設定 ＞ インポート）や Outlook 等から一括取り込みできます。',
		macos: '.ics を開くだけで標準カレンダーへ全予定をまとめて追加できます（Googleカレンダーは「設定 ＞ インポート」から一括取り込み）。'
	};

	const PDF_EXPORT_OS_MAIN = {
		windows: {
			lead: '送信先で<strong>「PDFに保存」</strong>を選ぶと、PDF内のGoogleマップのリンクが有効なまま保存されます。',
			note: '※「Microsoft Print to PDF」ではリンクが無効になります。'
		},
		macos: {
			lead: '送信先で<strong>「PDFに保存」</strong>（Safariは「PDFとして保存」）を選ぶと、PDF内のGoogleマップのリンクが有効なまま保存されます。',
			note: ''
		},
		ios: {
			lead: '印刷プレビューを<strong>2本指で拡大</strong> → 共有から<strong>「ファイルに保存」</strong>すると、PDF内のGoogleマップのリンクが有効なまま保存されます。',
			note: ''
		},
		android: {
			lead: 'プリンタ選択で<strong>「PDFとして保存」</strong>を選ぶと、PDF内のGoogleマップのリンクが有効なまま保存されます。',
			note: ''
		}
	};

	const PDF_EXPORT_OS_GUIDES = {
		windows: '送信先で<strong>「PDFに保存」</strong>を選択（※「Microsoft Print to PDF」ではリンク無効）',
		macos: '送信先で<strong>「PDFに保存」</strong>（Safariは「PDFとして保存」）を選択',
		ios: '印刷プレビューを<strong>2本指で拡大</strong> → 共有から<strong>「ファイルに保存」</strong>',
		android: 'プリンタ選択で<strong>「PDFとして保存」</strong>を選択'
	};

	function getPdfPrintFooterHint(os) {
		if (os === 'windows') {
			return '※Chrome / Edge の印刷先は「PDFに保存」を選ぶとリンクが有効になります（Microsoft Print to PDF ではリンクが無効化されます）。';
		}
		if (os === 'macos') {
			return '※印刷先は「PDFに保存」（Safariは「PDFとして保存」）を選ぶとリンクが有効になります。';
		}
		if (os === 'ios') {
			return '※印刷プレビューを2本指で拡大し、共有から「ファイルに保存」を選ぶとリンク付きPDFとして保存できます。';
		}
		if (os === 'android') {
			return '※プリンタ選択で「PDFとして保存」を選ぶとリンク付きPDFとして保存できます。';
		}
		return '※印刷先で「PDFに保存」を選ぶとPDF内のGoogleマップリンクが有効になります。';
	}

	function getPdfPrintToastMessage(os) {
		if (os === 'windows') {
			return '印刷画面で「PDFに保存」を選ぶとリンク付きでオフライン保存できます';
		}
		if (os === 'macos') {
			return '印刷画面で「PDFに保存」（Safariは「PDFとして保存」）を選ぶとオフライン保存できます';
		}
		if (os === 'ios') {
			return '印刷プレビューを2本指で拡大し、共有から「ファイルに保存」でオフライン保存できます';
		}
		if (os === 'android') {
			return 'プリンタ選択で「PDFとして保存」を選ぶとオフライン保存できます';
		}
		return '印刷画面で「PDFに保存」を選ぶとオフライン保存できます';
	}

	function formatIcsDateTimeLocal(isoDate, hhmm) {
		const dMatch = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
		const tMatch = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
		if (!dMatch || !tMatch) return '';
		const d = new Date(Number(dMatch[1]), Number(dMatch[2]) - 1, Number(dMatch[3]), Number(tMatch[1]), Number(tMatch[2]), 0);
		if (Number.isNaN(d.getTime())) return '';
		const pad = n => String(n).padStart(2, '0');
		return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
	}

	function escapeIcsText(str) {
		return String(str || '')
			.replace(/\\/g, '\\\\')
			.replace(/\r\n|\r|\n/g, '\\n')
			.replace(/,/g, '\\,')
			.replace(/;/g, '\\;');
	}

	function resolveShioriItemCalendarData(plan, it, spotOverride = null) {
		const spot = spotOverride || resolveShioriItemSpot(it);
		const dayNum = Number(it.day_number || 1);
		const dateIso = getPlanDayIso(plan, dayNum) || getTodayJstIso();
		const startHm = String(it.custom_time || '').trim();
		const isGoods = it.item_type === 'goods' || String(it.custom_title || '').trim() === 'グッズ受け取り';
		const defaultDur = isGoods ? 15 : 60;
		const endHm = (it.end_time && /^\d{1,2}:\d{2}$/.test(String(it.end_time).trim()))
			? String(it.end_time).trim()
			: computeEndTime(startHm, Number(it.duration_minutes || 0) > 0 ? Number(it.duration_minutes) : defaultDur);
		const title = String(it.custom_title || '').trim() || (spot ? spot.place_name : '予定');
		const isProtected = isProtectedLiveScheduleItem(it);
		const sid = Number(it.spot_id || 0);
		const hasPrivatePlace = sid === 0 && Boolean(it.place && it.place.place_name);
		let location = '';
		if (spot && spot.place_name) {
			location = spot.address ? `${spot.place_name} ${spot.address}` : spot.place_name;
		} else if (hasPrivatePlace) {
			location = String(it.place.place_name || '').trim();
		} else if (isProtected) {
			const v = getVenueById(plan.venue_id);
			if (v) location = getVenueTitle(v);
		}
		const detailsParts = [];
		if (it.memo && String(it.memo).trim()) detailsParts.push(String(it.memo).trim());
		if (spot && spot.business_hours && String(spot.business_hours).trim()) {
			detailsParts.push(`営業時間: ${String(spot.business_hours).trim()}`);
		}
		const details = detailsParts.join('\n');
		const stableKey = String(getShioriItemKey(it) || `${dayNum}_${startHm}_${title}`).replace(/[^A-Za-z0-9_-]/g, '_');
		return {
			stableKey,
			dayNum,
			dateIso,
			startHm,
			endHm,
			title,
			location,
			details,
			hash: JSON.stringify({ title, dateIso, startHm, endHm, location, details })
		};
	}

	function buildGoogleCalendarTemplateUrl(plan, it, spotOverride = null) {
		if (!plan || !it || !it.custom_time) return '';
		const ev = resolveShioriItemCalendarData(plan, it, spotOverride);
		const dtStart = formatIcsDateTimeLocal(ev.dateIso, ev.startHm);
		const dtEnd = formatIcsDateTimeLocal(ev.dateIso, ev.endHm);
		if (!dtStart || !dtEnd) return '';
		const q = new URLSearchParams();
		q.set('action', 'TEMPLATE');
		q.set('text', ev.title);
		q.set('dates', `${dtStart}/${dtEnd}`);
		q.set('ctz', 'Asia/Tokyo');
		if (ev.location) q.set('location', ev.location);
		if (ev.details) q.set('details', ev.details);
		return `https://calendar.google.com/calendar/render?${q.toString()}`;
	}

	function collectScheduledPlanEvents(plan) {
		if (!plan || !Array.isArray(plan.items)) return [];
		return plan.items
			.filter(it => it && !isShioriItemCandidate(it) && String(it.custom_time || '').trim() !== '')
			.map(it => resolveShioriItemCalendarData(plan, it))
			.sort((a, b) => (a.dateIso + a.startHm).localeCompare(b.dateIso + b.startHm));
	}

	function buildIcsContent(plan, events, sequence) {
		const shareCode = String(plan.share_code || plan.id || 'plan').replace(/[^A-Za-z0-9_-]/g, '_');
		const now = new Date();
		const pad = n => String(n).padStart(2, '0');
		const dtstamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
		const lines = [
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'PRODID:-//YorimichiMap//Shiori//JP',
			'CALSCALE:GREGORIAN',
			'METHOD:PUBLISH',
			`X-WR-CALNAME:${escapeIcsText(plan.title || '旅のしおり')}`,
			'X-WR-TIMEZONE:Asia/Tokyo',
			'BEGIN:VTIMEZONE',
			'TZID:Asia/Tokyo',
			'BEGIN:STANDARD',
			'DTSTART:19700101T000000',
			'TZOFFSETFROM:+0900',
			'TZOFFSETTO:+0900',
			'TZNAME:JST',
			'END:STANDARD',
			'END:VTIMEZONE'
		];
		events.forEach(ev => {
			const dtStart = formatIcsDateTimeLocal(ev.dateIso, ev.startHm);
			const dtEnd = formatIcsDateTimeLocal(ev.dateIso, ev.endHm);
			if (!dtStart || !dtEnd) return;
			lines.push('BEGIN:VEVENT');
			lines.push(`UID:ym-${shareCode}-${ev.stableKey}@yorimichi-map`);
			lines.push(`DTSTAMP:${dtstamp}`);
			lines.push(`SEQUENCE:${Number(sequence || 0)}`);
			lines.push(`DTSTART;TZID=Asia/Tokyo:${dtStart}`);
			lines.push(`DTEND;TZID=Asia/Tokyo:${dtEnd}`);
			lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
			if (ev.location) lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
			if (ev.details) lines.push(`DESCRIPTION:${escapeIcsText(ev.details)}`);
			lines.push('END:VEVENT');
		});
		lines.push('END:VCALENDAR');
		return lines.join('\r\n') + '\r\n';
	}

	function downloadIcsFile(filename, icsText) {
		const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	function loadGcalExportHistory(shareCode) {
		const store = loadSavedJson(STORAGE_KEYS.gcalExported, {});
		return (store && typeof store === 'object' && store[shareCode]) ? store[shareCode] : null;
	}

	const CAL_CHECK_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M9 16l2 2 4-4"/></svg>';
	const CAL_UPDATE_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="12" y1="14" x2="12" y2="17"/><circle cx="12" cy="19" r="0.6" fill="currentColor"/></svg>';

	function loadGcalItemAddedMap(shareCode) {
		const store = loadSavedJson(STORAGE_KEYS.gcalItemAdded, {});
		return (store && typeof store === 'object' && store[shareCode] && typeof store[shareCode] === 'object') ? store[shareCode] : {};
	}

	function markGcalItemAdded(shareCode, stableKey, hash) {
		if (!shareCode || !stableKey) return;
		const store = loadSavedJson(STORAGE_KEYS.gcalItemAdded, {});
		const nextStore = (store && typeof store === 'object') ? store : {};
		if (!nextStore[shareCode] || typeof nextStore[shareCode] !== 'object') nextStore[shareCode] = {};
		nextStore[shareCode][stableKey] = { hash: String(hash || ''), addedAt: Date.now() };
		saveJson(STORAGE_KEYS.gcalItemAdded, nextStore);
	}

	function markGcalItemsAddedBulk(shareCode, events) {
		if (!shareCode || !Array.isArray(events) || !events.length) return;
		const store = loadSavedJson(STORAGE_KEYS.gcalItemAdded, {});
		const nextStore = (store && typeof store === 'object') ? store : {};
		if (!nextStore[shareCode] || typeof nextStore[shareCode] !== 'object') nextStore[shareCode] = {};
		const now = Date.now();
		events.forEach(ev => {
			if (ev && ev.stableKey) {
				nextStore[shareCode][ev.stableKey] = { hash: String(ev.hash || ''), addedAt: now };
			}
		});
		saveJson(STORAGE_KEYS.gcalItemAdded, nextStore);
	}

	function getShioriItemGcalStatus(plan, it, spotOverride = null) {
		if (!plan || !it || !it.custom_time) return 'none';
		const shareCode = String(plan.share_code || plan.id || 'plan');
		const ev = resolveShioriItemCalendarData(plan, it, spotOverride);
		const map = loadGcalItemAddedMap(shareCode);
		const rec = map[ev.stableKey];
		if (!rec) return 'none';
		return rec.hash === ev.hash ? 'added' : 'changed';
	}

	function buildGcalStatusBadgeHtml(status) {
		if (status === 'added') {
			return `<span class="ym-gcal-status-icon is-added" title="Googleカレンダー追加済み" aria-label="Googleカレンダー追加済み">${CAL_CHECK_SVG}</span>`;
		}
		if (status === 'changed') {
			return `<span class="ym-gcal-status-icon is-changed" title="予定変更あり・カレンダー再追加推奨" aria-label="予定変更あり・カレンダー再追加推奨">${CAL_UPDATE_SVG}</span>`;
		}
		return '';
	}

	function buildGcalItemLinkHtml(plan, it, spotOverride = null, isCompact = false) {
		const gcalUrl = buildGoogleCalendarTemplateUrl(plan, it, spotOverride);
		if (!gcalUrl) return '';
		const shareCode = String(plan.share_code || plan.id || 'plan');
		const ev = resolveShioriItemCalendarData(plan, it, spotOverride);
		const status = getShioriItemGcalStatus(plan, it, spotOverride);
		const labelHtml = status === 'added'
			? `${CAL_CHECK_SVG}<span>カレンダー追加済</span>`
			: (status === 'changed'
				? `${CAL_UPDATE_SVG}<span>カレンダー再追加（変更あり）</span>`
				: '<span>Googleカレンダーへ追加 ↗</span>');
		const padStyle = isCompact ? 'padding:3px 8px; font-size:11px;' : 'padding:5px 10px; font-size:11.5px;';
		return `<a href="${gcalUrl}" target="_blank" rel="noopener noreferrer" class="ym-btn-secondary ym-gcal-item-link is-${status}" data-gcal-add-share="${escapeHtml(shareCode)}" data-gcal-add-key="${escapeHtml(ev.stableKey)}" data-gcal-add-hash="${escapeHtml(ev.hash)}" style="${padStyle}">${labelHtml}</a>`;
	}

	function saveGcalExportHistory(shareCode, events, sequence) {
		const store = loadSavedJson(STORAGE_KEYS.gcalExported, {});
		const nextStore = (store && typeof store === 'object') ? store : {};
		const now = new Date();
		const pad = n => String(n).padStart(2, '0');
		const lastExportedAt = `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
		const itemsMap = {};
		events.forEach(ev => {
			itemsMap[ev.stableKey] = {
				title: ev.title,
				date: ev.dateIso,
				start: ev.startHm,
				end: ev.endHm,
				location: ev.location,
				memo: ev.details,
				hash: ev.hash
			};
		});
		nextStore[shareCode] = { lastExportedAt, sequence, items: itemsMap };
		saveJson(STORAGE_KEYS.gcalExported, nextStore);
		markGcalItemsAddedBulk(shareCode, events);
	}

	async function openGcalExportModal(plan) {
		if (!plan) return;
		if (state.shioriMode === 'edit') {
			const rootEl = state.viewMode === 'mypage'
				? document.getElementById('ym-mypage-view')
				: document.getElementById('ym-tab-panel');
			if (rootEl) await flushActiveShioriEdits(rootEl);
		}
		const events = collectScheduledPlanEvents(plan);
		if (!events.length) {
			showToast('配置済みの予定がありません', true);
			return;
		}
		const shareCode = String(plan.share_code || plan.id || 'plan');
		const prev = loadGcalExportHistory(shareCode);
		const modal = document.getElementById('ym-gcal-export-modal');
		const bodyEl = document.getElementById('ym-gcal-export-body');
		if (!modal || !bodyEl) return;

		let added = [];
		let updated = [];
		let removed = [];
		if (prev && prev.items && typeof prev.items === 'object') {
			const currentMap = new Map(events.map(ev => [ev.stableKey, ev]));
			events.forEach(ev => {
				const old = prev.items[ev.stableKey];
				if (!old) added.push(ev);
				else if (old.hash !== ev.hash) updated.push(ev);
			});
			Object.entries(prev.items).forEach(([k, old]) => {
				if (!currentMap.has(k)) removed.push(old);
			});
		}

		const guideHtml = buildOsAdaptiveGuideHtml(
			GCAL_EXPORT_OS_GUIDES,
			'<li><strong>2回目以降の更新：</strong>変更・追加分だけを書き出して上書きできます（削除した予定はカレンダー側で手動削除）。</li>'
		);

		const removedHtml = removed.length
			? `
				<div class="ym-gcal-removed-box">
					<strong>削除された予定（${removed.length}件）</strong>
					<ul class="ym-gcal-removed-list">
						${removed.map(r => `<li>${escapeHtml(r.date || '')} ${escapeHtml(r.start || '')} ${escapeHtml(r.title || '予定')}</li>`).join('')}
					</ul>
					<p class="ym-gcal-removed-note">※カレンダーアプリ側からの自動削除はできないため、不要な予定はカレンダー上で手動削除してください。</p>
				</div>
			`
			: '';

		let summaryHtml = '';
		let actionsHtml = '';
		if (!prev) {
			summaryHtml = `<p class="ym-gcal-summary">配置済み予定 <strong>${events.length}件</strong> をカレンダーファイル（.ics）として保存します。</p>`;
			actionsHtml = `
				<div class="ym-gcal-actions">
					<button type="button" class="ym-btn-primary" data-exec-gcal-export="all" style="width:100%;">カレンダー保存 (.ics)（${events.length}件）</button>
					<button type="button" class="ym-btn-secondary" data-close-modal="ym-gcal-export-modal" style="width:100%;">閉じる</button>
				</div>
			`;
		} else {
			const diffCount = added.length + updated.length;
			summaryHtml = `
				<div class="ym-gcal-summary-box">
					<div style="font-size:12px; color:#666666;">前回書き出し：${escapeHtml(prev.lastExportedAt || '')}</div>
					<div style="font-size:13px; font-weight:700; margin-top:4px;">新規追加 ${added.length}件・変更 ${updated.length}件・削除 ${removed.length}件</div>
				</div>
			`;
			if (diffCount > 0) {
				actionsHtml = `
					<div class="ym-gcal-actions">
						<button type="button" class="ym-btn-primary" data-exec-gcal-export="diff" style="width:100%;">差分のみ保存 (.ics)（${diffCount}件）</button>
						<button type="button" class="ym-btn-secondary" data-exec-gcal-export="all" style="width:100%;">全件まとめて保存 (.ics)（${events.length}件）</button>
						<button type="button" class="ym-btn-secondary" data-close-modal="ym-gcal-export-modal" style="width:100%;">閉じる</button>
					</div>
				`;
			} else {
				summaryHtml += '<p class="ym-gcal-summary" style="margin-top:8px;">前回から予定の変更はありません。</p>';
				actionsHtml = `
					<div class="ym-gcal-actions">
						<button type="button" class="ym-btn-secondary" data-exec-gcal-export="all" style="width:100%;">全件もう一度保存 (.ics)（${events.length}件）</button>
						<button type="button" class="ym-btn-secondary" data-close-modal="ym-gcal-export-modal" style="width:100%;">閉じる</button>
					</div>
				`;
			}
		}

		bodyEl.innerHTML = summaryHtml + removedHtml + guideHtml + actionsHtml;
		state._gcalExportCtx = { plan, shareCode, events, diffEvents: [...added, ...updated], nextSeq: prev ? (Number(prev.sequence || 0) + 1) : 0 };
		modal.classList.add('open');
	}

	function openPdfExportModal(plan) {
		if (!plan) return;
		const modal = document.getElementById('ym-pdf-export-modal');
		const bodyEl = document.getElementById('ym-pdf-export-body');
		if (!modal || !bodyEl) {
			triggerShioriPrint(plan);
			return;
		}
		const os = detectClientOs();
		let guideHtml = '';
		if (os !== 'other' && PDF_EXPORT_OS_MAIN[os]) {
			const main = PDF_EXPORT_OS_MAIN[os];
			const otherItems = CLIENT_OS_ORDER
				.filter(key => key !== os && Boolean(PDF_EXPORT_OS_GUIDES[key]))
				.map(key => `<li><strong>${escapeHtml(getClientOsLabel(key))}：</strong>${PDF_EXPORT_OS_GUIDES[key]}</li>`)
				.join('');
			guideHtml = `
				<p class="ym-pdf-guide-lead">${main.lead}</p>
				${main.note ? `<p class="ym-pdf-guide-note">${escapeHtml(main.note)}</p>` : ''}
				<details class="ym-other-os-guide">
					<summary>他の端末での手順を見る</summary>
					<ul class="ym-gcal-guide-list">
						${otherItems}
					</ul>
				</details>
			`;
		} else {
			const allItems = CLIENT_OS_ORDER
				.filter(key => Boolean(PDF_EXPORT_OS_GUIDES[key]))
				.map(key => `<li><strong>${escapeHtml(getClientOsLabel(key))}：</strong>${PDF_EXPORT_OS_GUIDES[key]}</li>`)
				.join('');
			guideHtml = `
				<p class="ym-pdf-guide-lead">印刷画面で<strong>「PDFとして保存」</strong>を選ぶと、PDF内のGoogleマップのリンクが有効なまま保存されます。</p>
				<ul class="ym-gcal-guide-list ym-pdf-guide-flat-list">
					${allItems}
				</ul>
			`;
		}

		bodyEl.innerHTML = `
			${guideHtml}
			<div class="ym-gcal-actions">
				<button type="button" class="ym-btn-primary" data-exec-pdf-export="1" style="width:100%;">PDF保存 / 印刷画面を開く</button>
				<button type="button" class="ym-btn-secondary" data-close-modal="ym-pdf-export-modal" style="width:100%;">キャンセル</button>
			</div>
		`;
		state._pdfExportPlan = plan;
		modal.classList.add('open');
	}


	const PRINT_MAP_WIDTH = 640;
	const PRINT_MAP_HEIGHT = 280;
	const PRINT_MAP_PADDING_PX = 52;
	const PRINT_MAP_MIN_ZOOM = 11;
	const PRINT_MAP_MAX_ZOOM = 16;
	const PRINT_MAP_SINGLE_ZOOM = 15;
	const PRINT_MAP_MAX_TILES = 16;
	const PRINT_TILE_SIZE = 256;
	const PRINT_TILE_LOAD_TIMEOUT_MS = 5000;
	const PRINT_IFRAME_CLEANUP_MS = 120000;
	const GSI_PALE_TILE_URL_BASE = 'https://cyberjapandata.gsi.go.jp/xyz/pale';

	function renderShioriOverviewSvgHtml(entries) {
		if (!Array.isArray(entries) || entries.length === 0) return '';
		const svgW = PRINT_MAP_WIDTH;
		const svgH = PRINT_MAP_HEIGHT;

		let minLat = Infinity;
		let maxLat = -Infinity;
		let minLng = Infinity;
		let maxLng = -Infinity;
		entries.forEach(e => {
			if (e.lat < minLat) minLat = e.lat;
			if (e.lat > maxLat) maxLat = e.lat;
			if (e.lng < minLng) minLng = e.lng;
			if (e.lng > maxLng) maxLng = e.lng;
		});

		const isSinglePoint = Math.abs(maxLat - minLat) < 1e-6 && Math.abs(maxLng - minLng) < 1e-6;
		let chosenZoom = isSinglePoint ? PRINT_MAP_SINGLE_ZOOM : PRINT_MAP_MIN_ZOOM;
		let originX = 0;
		let originY = 0;
		let tileRange = { minTx: 0, maxTx: 0, minTy: 0, maxTy: 0 };

		const calcViewportAtZoom = z => {
			const worldPts = entries.map(e => latLngToWorldPixel(e.lat, e.lng, z));
			let minWx = Infinity;
			let maxWx = -Infinity;
			let minWy = Infinity;
			let maxWy = -Infinity;
			worldPts.forEach(pt => {
				if (pt.x < minWx) minWx = pt.x;
				if (pt.x > maxWx) maxWx = pt.x;
				if (pt.y < minWy) minWy = pt.y;
				if (pt.y > maxWy) maxWy = pt.y;
			});
			const cx = (minWx + maxWx) / 2;
			const cy = (minWy + maxWy) / 2;
			const ox = cx - svgW / 2;
			const oy = cy - svgH / 2;
			const minTx = Math.floor(ox / PRINT_TILE_SIZE);
			const maxTx = Math.floor((ox + svgW - 1) / PRINT_TILE_SIZE);
			const minTy = Math.floor(oy / PRINT_TILE_SIZE);
			const maxTy = Math.floor((oy + svgH - 1) / PRINT_TILE_SIZE);
			const tileCount = (maxTx - minTx + 1) * (maxTy - minTy + 1);
			const fitsPins = (maxWx - minWx) <= (svgW - PRINT_MAP_PADDING_PX * 2)
				&& (maxWy - minWy) <= (svgH - PRINT_MAP_PADDING_PX * 2);
			return { worldPts, ox, oy, minTx, maxTx, minTy, maxTy, tileCount, fitsPins };
		};

		if (isSinglePoint) {
			const vp = calcViewportAtZoom(PRINT_MAP_SINGLE_ZOOM);
			chosenZoom = PRINT_MAP_SINGLE_ZOOM;
			originX = vp.ox;
			originY = vp.oy;
			tileRange = { minTx: vp.minTx, maxTx: vp.maxTx, minTy: vp.minTy, maxTy: vp.maxTy };
		} else {
			let bestVp = calcViewportAtZoom(PRINT_MAP_MIN_ZOOM);
			chosenZoom = PRINT_MAP_MIN_ZOOM;
			for (let z = PRINT_MAP_MAX_ZOOM; z >= PRINT_MAP_MIN_ZOOM; z -= 1) {
				const vp = calcViewportAtZoom(z);
				if (vp.fitsPins && vp.tileCount <= PRINT_MAP_MAX_TILES) {
					bestVp = vp;
					chosenZoom = z;
					break;
				}
			}
			originX = bestVp.ox;
			originY = bestVp.oy;
			tileRange = { minTx: bestVp.minTx, maxTx: bestVp.maxTx, minTy: bestVp.minTy, maxTy: bestVp.maxTy };
		}

		// 国土地理院タイル（淡色地図 pale）を最大16枚まで配置
		const maxTileIdx = Math.pow(2, chosenZoom) - 1;
		const tileImgs = [];
		let tileRendered = 0;
		for (let ty = tileRange.minTy; ty <= tileRange.maxTy && tileRendered < PRINT_MAP_MAX_TILES; ty += 1) {
			if (ty < 0 || ty > maxTileIdx) continue;
			for (let tx = tileRange.minTx; tx <= tileRange.maxTx && tileRendered < PRINT_MAP_MAX_TILES; tx += 1) {
				if (tx < 0 || tx > maxTileIdx) continue;
				const leftPx = Math.round(tx * PRINT_TILE_SIZE - originX);
				const topPx = Math.round(ty * PRINT_TILE_SIZE - originY);
				const tileUrl = `${GSI_PALE_TILE_URL_BASE}/${chosenZoom}/${tx}/${ty}.png`;
				tileImgs.push(`<img class="ym-print-tile" src="${tileUrl}" alt="" width="${PRINT_TILE_SIZE}" height="${PRINT_TILE_SIZE}" referrerpolicy="no-referrer" loading="eager" decoding="sync" style="left:${leftPx}px;top:${topPx}px;" onerror="this.style.visibility='hidden'">`);
				tileRendered += 1;
			}
		}

		const projected = entries.map(e => {
			const wp = latLngToWorldPixel(e.lat, e.lng, chosenZoom);
			return {
				entry: e,
				px: wp.x - originX,
				py: wp.y - originY,
				dx: wp.x - originX,
				dy: wp.y - originY,
				pinMode: 'single',
				petalAngle: 0
			};
		});

		// 近接グループを連結成分（BFS）で分類: 1個=通常、2〜3個=先端固定回転花びら、4個以上=小丸連番ピン
		const OVERLAP_PX = 26;
		const PRINT_PETAL_PAIR_DEG = 36;
		const PRINT_SMALL_DOT_RADIUS = 8.5;
		const PRINT_SAME_COORD_OFFSET_PX = 11;
		const visited = new Array(projected.length).fill(false);
		for (let i = 0; i < projected.length; i += 1) {
			if (visited[i]) continue;
			visited[i] = true;
			const queue = [i];
			const cluster = [];
			while (queue.length > 0) {
				const currIdx = queue.shift();
				cluster.push(projected[currIdx]);
				for (let j = 0; j < projected.length; j += 1) {
					if (visited[j]) continue;
					if (Math.hypot(projected[currIdx].px - projected[j].px, projected[currIdx].py - projected[j].py) <= OVERLAP_PX) {
						visited[j] = true;
						queue.push(j);
					}
				}
			}
			if (cluster.length === 1) {
				cluster[0].pinMode = 'single';
				cluster[0].dx = cluster[0].px;
				cluster[0].dy = cluster[0].py;
				cluster[0].petalAngle = 0;
			} else if (cluster.length === 2 || cluster.length === 3) {
				const anchorX = cluster.reduce((sum, pt) => sum + pt.px, 0) / cluster.length;
				const anchorY = cluster.reduce((sum, pt) => sum + pt.py, 0) / cluster.length;
				const angles = cluster.length === 2
					? [-PRINT_PETAL_PAIR_DEG, PRINT_PETAL_PAIR_DEG]
					: [0, 120, 240];
				cluster.forEach((pt, idx) => {
					pt.pinMode = 'petal';
					pt.dx = anchorX;
					pt.dy = anchorY;
					pt.petalAngle = angles[idx] || 0;
				});
			} else {
				// 4個以上: 大きなピンで潰さず実座標上の小丸連番ピンとし、完全同座標のみ最小限オフセットする
				const sameGroups = new Map();
				cluster.forEach(pt => {
					const sig = `${Math.round(pt.px)},${Math.round(pt.py)}`;
					if (!sameGroups.has(sig)) sameGroups.set(sig, []);
					sameGroups.get(sig).push(pt);
				});
				cluster.forEach(pt => {
					pt.pinMode = 'dot';
					pt.petalAngle = 0;
					const sig = `${Math.round(pt.px)},${Math.round(pt.py)}`;
					const sameList = sameGroups.get(sig) || [pt];
					if (sameList.length > 1) {
						const pos = sameList.indexOf(pt);
						const rad = -Math.PI / 2 + (pos * 2 * Math.PI) / sameList.length;
						pt.dx = pt.px + Math.cos(rad) * PRINT_SAME_COORD_OFFSET_PX;
						pt.dy = pt.py + Math.sin(rad) * PRINT_SAME_COORD_OFFSET_PX;
					} else {
						pt.dx = pt.px;
						pt.dy = pt.py;
					}
				});
			}
		}

		// Web Mercator地表解像度から概算スケールバーを算出
		const centerLat = (minLat + maxLat) / 2;
		const metersPerPx = (156543.03392 * Math.cos((centerLat * Math.PI) / 180)) / Math.pow(2, chosenZoom);
		const scaleCandidates = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
		const chosenMeters = scaleCandidates.find(m => (m / metersPerPx) >= 50 && (m / metersPerPx) <= 130)
			|| scaleCandidates[scaleCandidates.length - 1];
		const scaleBarPx = Math.max(44, Math.min(130, Math.round(chosenMeters / metersPerPx)));
		const scaleBarLabel = chosenMeters >= 1000 ? `${chosenMeters / 1000}km` : `${chosenMeters}m`;

		const routePointsAttr = projected.map(p => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(' ');
		const guideLinesSvg = projected
			.filter(p => p.pinMode === 'dot' && Math.hypot(p.dx - p.px, p.dy - p.py) > 2)
			.map(p => `<line x1="${p.px.toFixed(1)}" y1="${p.py.toFixed(1)}" x2="${p.dx.toFixed(1)}" y2="${p.dy.toFixed(1)}" stroke="#666666" stroke-width="1" stroke-dasharray="2 2"/>`)
			.join('');

		const pinsSvg = projected.map(p => {
			const e = p.entry;
			const fill = e.isVenue ? '#5cc8b2' : '#3b719f';
			const stroke = e.isVenue ? '#333333' : '#fafafa';
			const textFill = e.isVenue ? '#333333' : '#fafafa';
			const numStr = String(e.seqNum);

			if (p.pinMode === 'dot') {
				const dotFontSize = numStr.length >= 2 ? '8.5' : '9.5';
				return `<g transform="translate(${p.dx.toFixed(1)},${p.dy.toFixed(1)})"><circle cx="0" cy="0" r="${PRINT_SMALL_DOT_RADIUS}" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/><text x="0" y="0.5" text-anchor="middle" dominant-baseline="central" fill="${textFill}" font-size="${dotFontSize}" font-weight="700" font-family="sans-serif">${escapeHtml(numStr)}</text></g>`;
			}

			const fontSize = numStr.length >= 2 ? '9.5' : '11';
			const tx = (p.dx - 12).toFixed(1);
			const ty = (p.dy - 30).toFixed(1);
			if (p.pinMode === 'petal' && p.petalAngle !== 0) {
				const ang = p.petalAngle;
				return `<g transform="rotate(${ang} ${p.dx.toFixed(1)} ${p.dy.toFixed(1)}) translate(${tx},${ty})"><path d="M12 1C6.2 1 1.5 5.7 1.5 11.5C1.5 19.2 12 29.5 12 29.5C12 29.5 22.5 19.2 22.5 11.5C22.5 5.7 17.8 1 12 1Z" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/><text x="12" y="12" transform="rotate(${-ang} 12 12)" text-anchor="middle" dominant-baseline="central" fill="${textFill}" font-size="${fontSize}" font-weight="700" font-family="sans-serif">${escapeHtml(numStr)}</text></g>`;
			}
			return `<g transform="translate(${tx},${ty})"><path d="M12 1C6.2 1 1.5 5.7 1.5 11.5C1.5 19.2 12 29.5 12 29.5C12 29.5 22.5 19.2 22.5 11.5C22.5 5.7 17.8 1 12 1Z" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/><text x="12" y="12" text-anchor="middle" dominant-baseline="central" fill="${textFill}" font-size="${fontSize}" font-weight="700" font-family="sans-serif">${escapeHtml(numStr)}</text></g>`;
		}).join('');

		const routeInfo = buildGoogleMapsFullRouteUrl(entries);
		const safeRouteUrl = /^https:\/\/www\.google\.com\/maps\//.test(routeInfo.url) ? routeInfo.url : '';
		const routeLinkLabel = entries.length >= 2 ? 'Googleマップで全体ルートを開く' : 'Googleマップで場所を開く';
		const legendListHtml = entries.map(e => `<span class="ym-print-overview-item"><span class="ym-print-overview-num${e.isVenue ? ' is-venue' : ''}">${e.seqNum}</span><span class="ym-print-overview-name">${escapeHtml(e.name)}</span></span>`).join('');

		return `
			<section class="ym-print-overview">
				<div class="ym-print-overview-head">
					<h2 class="ym-print-day-title">全域ルートマップ</h2>
					<div class="ym-print-overview-legend">
						<span class="ym-print-legend-chip"><span class="ym-print-legend-dot is-venue"></span>会場</span>
						<span class="ym-print-legend-chip"><span class="ym-print-legend-dot"></span>予定</span>
					</div>
				</div>
				<div class="ym-print-overview-map">
					<div class="ym-print-tile-layer">${tileImgs.join('')}</div>
					<svg class="ym-print-svg-overlay" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="旅のしおり全域ルートマップ">
						<rect x="0.5" y="0.5" width="${svgW - 1}" height="${svgH - 1}" fill="none" stroke="#cccccc" stroke-width="1"/>
						${projected.length >= 2 ? `<polyline points="${routePointsAttr}" fill="none" stroke="#fafafa" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${routePointsAttr}" fill="none" stroke="#333333" stroke-width="2.2" stroke-dasharray="6 4" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
						${guideLinesSvg}
						${pinsSvg}
						<g transform="translate(${svgW - 34}, 10)">
							<rect x="0" y="0" width="24" height="30" rx="4" fill="#fafafa" stroke="#cccccc" stroke-width="1"/>
							<path d="M12 4L16 15L12 12.5L8 15Z" fill="#333333"/>
							<text x="12" y="25" text-anchor="middle" fill="#333333" font-size="9" font-weight="700" font-family="sans-serif">N</text>
						</g>
						<g transform="translate(10, ${svgH - 28})">
							<rect x="0" y="0" width="${scaleBarPx + 54}" height="18" rx="3" fill="#fafafa" stroke="#cccccc" stroke-width="1"/>
							<line x1="6" y1="10" x2="${6 + scaleBarPx}" y2="10" stroke="#333333" stroke-width="1.5"/>
							<line x1="6" y1="6" x2="6" y2="13" stroke="#333333" stroke-width="1.5"/>
							<line x1="${6 + scaleBarPx}" y1="6" x2="${6 + scaleBarPx}" y2="13" stroke="#333333" stroke-width="1.5"/>
							<text x="${12 + scaleBarPx}" y="12.5" fill="#333333" font-size="9.5" font-family="sans-serif">約${escapeHtml(scaleBarLabel)}</text>
						</g>
					</svg>
				</div>
				<div class="ym-print-attribution">地図データ：出典 国土地理院（地理院タイル・淡色地図）</div>
				<div class="ym-print-overview-list">${legendListHtml}</div>
				${safeRouteUrl ? `<div class="ym-print-overview-link-row"><a href="${escapeHtml(safeRouteUrl)}" target="_blank" rel="noopener noreferrer" class="ym-print-route-link">${routeLinkLabel}</a>${routeInfo.truncated ? '<span class="ym-print-overview-note">（経由地上限のため最大10地点を抽出）</span>' : ''}</div>` : ''}
			</section>
		`;
	}

	function buildShioriPrintBodyHtml(plan) {
		const v = getVenueById(plan.venue_id);
		const venueTitle = v ? getVenueTitle(v) : '';
		const daysCount = Math.max(1, Number(plan.days_count || 1));
		const startIso = getPlanDayIso(plan, 1);
		const endIso = getPlanDayIso(plan, daysCount);
		const dateRangeLabel = startIso
			? (daysCount > 1 && endIso ? `${startIso.replace(/-/g, '/')} 〜 ${endIso.replace(/-/g, '/')}` : startIso.replace(/-/g, '/'))
			: `${daysCount}日間`;
		const now = new Date();
		const printedAt = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

		const printNumbering = buildShioriNumberedPinEntries(plan, { showAllDays: true, activeDay: 1 });
		const overviewHtml = renderShioriOverviewSvgHtml(printNumbering.entries);

		const daySections = [];
		for (let d = 1; d <= daysCount; d += 1) {
			const dayItems = (plan.items || [])
				.map((it, origIdx) => ({ it, origIdx }))
				.filter(({ it }) => it && !isShioriItemCandidate(it) && Number(it.day_number || 1) === d && it.custom_time)
				.sort((a, b) => String(a.it.custom_time || '').localeCompare(String(b.it.custom_time || '')));
			const dayIso = getPlanDayIso(plan, d);
			const dayHeading = dayIso
				? `${dayIso.replace(/-/g, '/')}（${WEEKDAY_JA[new Date(`${dayIso}T00:00:00`).getDay()]}）`
				: `${d}日目`;

			let rowsHtml = '';
			if (!dayItems.length) {
				rowsHtml = '<p class="ym-print-empty">この日の予定はありません</p>';
			} else {
				let trs = '';
				let prev = null;
				dayItems.forEach(({ it, origIdx }) => {
					const spot = resolveShioriItemSpot(it);
					const info = resolveShioriItemCoords(it, spot, plan);
					if (prev) {
						const prevInfo = resolveShioriItemCoords(prev.it, prev.spot, plan);
						if (prevInfo && info) {
							const meters = calcStraightDistanceMeters(prevInfo.lat, prevInfo.lng, info.lat, info.lng);
							if (meters !== null && meters >= 10) {
								const distLabel = formatStraightDistanceLabel(meters);
								const dirUrl = buildGoogleMapsDirectionsUrl(prevInfo, info, meters);
								const safeDirUrl = /^https:\/\/www\.google\.com\/maps\//.test(dirUrl) ? dirUrl : '';
								trs += `
									<tr class="ym-print-dist-tr">
										<td colspan="3">
											<span class="ym-print-dist-label">↓ ${escapeHtml(distLabel)}</span>
											${safeDirUrl ? `<a href="${escapeHtml(safeDirUrl)}" target="_blank" rel="noopener noreferrer" class="ym-print-dir-link">経路を開く</a>` : ''}
										</td>
									</tr>
								`;
							}
						}
					}
					const dur = Number(it.duration_minutes || 15);
					const endTime = it.end_time || computeEndTime(it.custom_time, dur);
					const timeLabel = endTime ? `${it.custom_time}〜${endTime}` : it.custom_time;
					const title = String(it.custom_title || '').trim() || (spot ? spot.place_name : '予定');
					const catLabel = getShioriItemGenreLabel(it, spot);
					const seqEntry = printNumbering.byItemIndex.get(origIdx);
					const seqBadge = seqEntry ? `<span class="ym-print-overview-num${seqEntry.isVenue ? ' is-venue' : ''}">${seqEntry.seqNum}</span>` : '';
					const mapUrl = buildGoogleMapsSearchUrl(info);
					const safeMapUrl = /^https:\/\/www\.google\.com\/maps\//.test(mapUrl) ? mapUrl : '';
					const memo = String(it.memo || '').trim();
					trs += `
						<tr class="ym-print-item-tr">
							<td class="ym-print-td-time">${escapeHtml(timeLabel)}</td>
							<td class="ym-print-td-main">
								<div class="ym-print-item-title-line">${seqBadge}<strong class="ym-print-item-title">${escapeHtml(title)}</strong>${catLabel ? `<span class="ym-print-item-cat">${escapeHtml(catLabel)}</span>` : ''}</div>
								${memo ? `<div class="ym-print-item-memo">${escapeHtml(memo)}</div>` : ''}
							</td>
							<td class="ym-print-td-link">${safeMapUrl ? `<a href="${escapeHtml(safeMapUrl)}" target="_blank" rel="noopener noreferrer" class="ym-print-item-link">Googleマップを開く</a>` : ''}</td>
						</tr>
					`;
					prev = { it, spot };
				});
				rowsHtml = `<table class="ym-print-table"><tbody>${trs}</tbody></table>`;
			}
			daySections.push(`
				<section class="ym-print-day">
					<h2 class="ym-print-day-title">${escapeHtml(dayHeading)}</h2>
					${rowsHtml}
				</section>
			`);
		}

		return `
			<header class="ym-print-header">
				<h1 class="ym-print-title">${escapeHtml(plan.title || '旅のしおり')}</h1>
				<div class="ym-print-meta">
					${venueTitle ? `<span>会場: ${escapeHtml(venueTitle)}</span>` : ''}
					<span>日程: ${escapeHtml(dateRangeLabel)}</span>
					<span>出力: ${escapeHtml(printedAt)}</span>
				</div>
			</header>
			${overviewHtml}
			<div class="ym-print-body">${daySections.join('')}</div>
			<footer class="ym-print-footer">
				<p>※表示の距離は2点間の直線距離です（実際の道のり・運行状況は各リンクからGoogleマップで確認できます）</p>
				<p>${escapeHtml(getPdfPrintFooterHint(detectClientOs()))}</p>
				<p>アピクラ 寄り道お助けマップ（非公式・個人運営）</p>
			</footer>
		`;
	}

	function buildShioriPrintDocumentHtml(plan) {
		const pageTitle = escapeHtml(plan.title || '旅のしおり');
		const bodyHtml = buildShioriPrintBodyHtml(plan);
		const cssText = [
			'@page { size: A4 portrait; margin: 12mm; }',
			'html, body { margin: 0; padding: 0; background: #fafafa; color: #333333; font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Yu Gothic", sans-serif; font-size: 12px; line-height: 1.5; }',
			'a { color: #333333; text-decoration: underline; cursor: pointer; display: inline; }',
			'.ym-print-header { border-bottom: 1.5px solid #cccccc; padding-bottom: 8px; margin-bottom: 12px; }',
			'.ym-print-title { margin: 0 0 4px; font-size: 18px; font-weight: 700; color: #333333; }',
			'.ym-print-meta { font-size: 11px; color: #666666; }',
			'.ym-print-meta span { margin-right: 12px; display: inline-block; }',
			'.ym-print-day { margin-bottom: 14px; }',
			'.ym-print-day-title { margin: 0 0 6px; padding: 3px 0; border-bottom: 1px solid #dddddd; font-size: 14px; font-weight: 700; color: #333333; }',
			'.ym-print-empty { margin: 4px 0; font-size: 11.5px; color: #666666; }',
			'.ym-print-overview { margin-bottom: 14px; break-inside: avoid; page-break-inside: avoid; }',
			'.ym-print-overview-head { margin-bottom: 6px; }',
			'.ym-print-overview-head .ym-print-day-title { display: inline-block; border-bottom: none; margin: 0 12px 0 0; padding: 0; }',
			'.ym-print-overview-legend { display: inline-block; font-size: 10.5px; color: #666666; }',
			'.ym-print-legend-chip { display: inline-block; margin-right: 10px; }',
			'.ym-print-legend-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background-color: #3b719f; vertical-align: middle; margin-right: 4px; print-color-adjust: exact; -webkit-print-color-adjust: exact; }',
			'.ym-print-legend-dot.is-venue { background-color: #5cc8b2; border: 1px solid #333333; }',
			`.ym-print-overview-map { position: relative; width: ${PRINT_MAP_WIDTH}px; max-width: 100%; height: ${PRINT_MAP_HEIGHT}px; overflow: hidden; background-color: #fafafa; border: 1px solid #cccccc; margin-bottom: 4px; print-color-adjust: exact; -webkit-print-color-adjust: exact; }`,
			'.ym-print-tile-layer { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }',
			'.ym-print-tile { position: absolute; width: 256px; height: 256px; display: block; border: 0; margin: 0; padding: 0; }',
			'.ym-print-svg-overlay { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; }',
			'.ym-print-attribution { font-size: 9.5px; color: #666666; margin-bottom: 6px; }',
			'.ym-print-overview-list { margin: 0 0 6px; font-size: 11px; color: #333333; line-height: 1.7; }',
			'.ym-print-overview-item { display: inline-block; margin: 0 12px 2px 0; break-inside: avoid; page-break-inside: avoid; }',
			'.ym-print-overview-num { display: inline-block; width: 16px; height: 16px; line-height: 16px; text-align: center; border-radius: 50%; background-color: #3b719f; color: #f7f7f7; font-size: 10px; font-weight: 700; margin-right: 4px; vertical-align: middle; print-color-adjust: exact; -webkit-print-color-adjust: exact; }',
			'.ym-print-overview-num.is-venue { background-color: #5cc8b2; color: #333333; border: 1px solid #333333; }',
			'.ym-print-overview-name { vertical-align: middle; }',
			'.ym-print-overview-link-row { margin-top: 4px; font-size: 11.5px; }',
			'.ym-print-overview-note { margin-left: 6px; font-size: 10.5px; color: #666666; }',
			'.ym-print-table { width: 100%; border-collapse: collapse; table-layout: fixed; }',
			'.ym-print-item-tr { break-inside: avoid; page-break-inside: avoid; border-bottom: 1px solid #e9e9e9; }',
			'.ym-print-td-time { width: 92px; padding: 6px 6px 6px 0; vertical-align: top; font-weight: 700; color: #333333; white-space: nowrap; }',
			'.ym-print-td-main { padding: 6px 8px; vertical-align: top; word-break: break-word; }',
			'.ym-print-td-link { width: 118px; padding: 6px 0 6px 6px; vertical-align: top; text-align: right; white-space: nowrap; font-size: 11px; }',
			'.ym-print-item-title { font-size: 12.5px; font-weight: 700; color: #333333; vertical-align: middle; }',
			'.ym-print-item-cat { margin-left: 6px; font-size: 10.5px; color: #666666; vertical-align: middle; }',
			'.ym-print-item-memo { margin-top: 3px; font-size: 11px; color: #666666; white-space: pre-wrap; }',
			'.ym-print-dist-tr { break-inside: avoid; page-break-inside: avoid; }',
			'.ym-print-dist-tr td { padding: 3px 0 3px 12px; font-size: 10.5px; color: #666666; border-bottom: 1px dashed #e9e9e9; }',
			'.ym-print-dist-label { margin-right: 10px; }',
			'.ym-print-footer { margin-top: 14px; padding-top: 8px; border-top: 1px solid #cccccc; font-size: 10px; color: #666666; }',
			'.ym-print-footer p { margin: 0 0 2px; }'
		].join('\n');

		return `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>${pageTitle}</title><style>${cssText}</style></head><body>${bodyHtml}</body></html>`;
	}

	function renderShioriPrintSheet(plan) {
		if (!plan) return null;
		let sheet = document.getElementById('ym-shiori-print-sheet');
		if (!sheet) {
			sheet = document.createElement('div');
			sheet.id = 'ym-shiori-print-sheet';
			sheet.className = 'ym-shiori-print-sheet';
			document.body.appendChild(sheet);
		}
		sheet.innerHTML = buildShioriPrintBodyHtml(plan);
		return sheet;
	}

	function waitForIframeImages(iframeDoc, timeoutMs = PRINT_TILE_LOAD_TIMEOUT_MS) {
		const imgs = Array.from(iframeDoc.querySelectorAll('img.ym-print-tile'));
		if (!imgs.length) return Promise.resolve();
		const perImg = imgs.map(img => {
			if (img.complete) return Promise.resolve();
			return new Promise(resolve => {
				const done = () => resolve();
				img.addEventListener('load', done, { once: true });
				img.addEventListener('error', done, { once: true });
			});
		});
		const timeout = new Promise(resolve => setTimeout(resolve, timeoutMs));
		return Promise.race([Promise.all(perImg), timeout]);
	}

	async function triggerShioriPrint(plan) {
		if (!plan) return;
		showToast(getPdfPrintToastMessage(detectClientOs()));

		let iframe = null;
		try {
			iframe = document.createElement('iframe');
			iframe.setAttribute('aria-hidden', 'true');
			iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
			document.body.appendChild(iframe);
			const iframeWin = iframe.contentWindow;
			const iframeDoc = iframeWin && iframeWin.document;
			if (!iframeWin || !iframeDoc) {
				throw new Error('print_iframe_unavailable');
			}
			iframeDoc.open();
			iframeDoc.write(buildShioriPrintDocumentHtml(plan));
			iframeDoc.close();

			await waitForIframeImages(iframeDoc, PRINT_TILE_LOAD_TIMEOUT_MS);

			let cleaned = false;
			const cleanup = () => {
				if (cleaned) return;
				cleaned = true;
				if (iframe && iframe.parentNode) {
					iframe.parentNode.removeChild(iframe);
				}
			};
			iframeWin.addEventListener('afterprint', cleanup, { once: true });
			iframeWin.focus();
			iframeWin.print();
			setTimeout(cleanup, PRINT_IFRAME_CLEANUP_MS);
			return;
		} catch (err) {
			if (iframe && iframe.parentNode) {
				iframe.parentNode.removeChild(iframe);
			}
		}

		// iframe が利用できない環境向けフォールバック
		renderShioriPrintSheet(plan);
		document.body.classList.add('ym-printing-shiori-sheet');
		let cleaned = false;
		const cleanup = () => {
			if (cleaned) return;
			cleaned = true;
			document.body.classList.remove('ym-printing-shiori-sheet');
			const sheet = document.getElementById('ym-shiori-print-sheet');
			if (sheet) sheet.innerHTML = '';
		};
		window.addEventListener('afterprint', cleanup, { once: true });
		window.print();
		setTimeout(cleanup, 60000);
	}


		return {
			CLIENT_OS_ORDER,
			CLIENT_OS_LABELS,
			PRINT_MAP_WIDTH,
			PRINT_MAP_HEIGHT,
			PRINT_MAP_PADDING_PX,
			PRINT_MAP_MIN_ZOOM,
			PRINT_MAP_MAX_ZOOM,
			PRINT_MAP_SINGLE_ZOOM,
			PRINT_MAP_MAX_TILES,
			GSI_PALE_TILE_URL_BASE,
			CAL_CHECK_SVG,
			CAL_UPDATE_SVG,
			detectClientOs,
			getClientOsLabel,
			buildOsAdaptiveGuideHtml,
			getPdfPrintFooterHint,
			getPdfPrintToastMessage,
			formatIcsDateTimeLocal,
			escapeIcsText,
			resolveShioriItemCalendarData,
			buildGoogleCalendarTemplateUrl,
			collectScheduledPlanEvents,
			buildIcsContent,
			downloadIcsFile,
			loadGcalExportHistory,
			loadGcalItemAddedMap,
			markGcalItemAdded,
			markGcalItemsAddedBulk,
			getShioriItemGcalStatus,
			buildGcalStatusBadgeHtml,
			buildGcalItemLinkHtml,
			saveGcalExportHistory,
			openGcalExportModal,
			openPdfExportModal,
			renderShioriOverviewSvgHtml,
			buildShioriPrintBodyHtml,
			buildShioriPrintDocumentHtml,
			renderShioriPrintSheet,
			waitForIframeImages,
			triggerShioriPrint
		};
	}

	global.YM_EXPORT = {
		create: createExportTools
	};
})(window);
