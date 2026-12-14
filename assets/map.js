(function () {
	'use strict';

	const CATEGORIES = {
		ramen: { label: 'ラーメン・麺類', shortLabel: 'ラーメン' },
		meibutsu: { label: '名物・ご当地', shortLabel: '名物・ご当地' },
		cafe: { label: '喫茶店・カフェ', shortLabel: 'カフェ' },
		food: { label: 'ご飯・居酒屋', shortLabel: 'ご飯・居酒屋' },
		sightseeing: { label: '観光・暇つぶし', shortLabel: '観光・暇つぶし' },
		other: { label: 'その他', shortLabel: 'その他' },
	};

	const TIME_SLOTS = {
		before_live: { label: '開演前（昼〜夕方）', shortLabel: '開演前' },
		right_before: { label: '開場直前（サクッと）', shortLabel: '開場直前' },
		after_live: { label: '終演後（夜）', shortLabel: '終演後' },
		anytime: { label: 'いつでもOK', shortLabel: 'いつでも' },
	};

	const PARTY_SIZES = {
		solo: 'おひとり様',
		small: '2〜3人',
		group: '4人以上',
	};

	const TRANSPORTS = {
		walk: '徒歩・公共交通',
		car: '車・レンタカー',
	};

	const TAG_LABELS = {
		reservation: '予約推奨・必須',
		early_close: '早じまい・スープ切れ注意',
		cash_only: '現金のみ',
		cashless_ok: 'キャッシュレスOK',
		power: '電源・Wi-Fiあり',
		station: '駅・会場から徒歩圏',
		budget_1000: '〜1,000円（サクッと）',
		budget_2000: '1,000〜2,000円',
		budget_3000: '3,000円〜（しっかり）',
	};

	const QUESTION_BUDGET_CHIPS = [
		'〜1,000円希望',
		'1,000〜2,000円',
		'3,000円〜でもOK',
	];

	const QUESTION_EXTRA_CHIPS = [
		'キャッシュレス希望',
		'現金のみでもOK',
		'電源・Wi-Fiほしい',
		'駅・会場から徒歩圏',
		'キャリー・荷物多め',
		'長居・ゆっくりしたい',
	];

	const ANSWER_BUDGET_CHIPS = [
		{ tag: 'budget_1000', label: '〜1,000円' },
		{ tag: 'budget_2000', label: '1,000〜2,000円' },
		{ tag: 'budget_3000', label: '3,000円〜' },
	];

	const ANSWER_EXTRA_CHIPS = [
		{ tag: 'cash_only', label: '現金のみ' },
		{ tag: 'cashless_ok', label: 'キャッシュレスOK' },
		{ tag: 'power', label: '電源・Wi-Fiあり' },
		{ tag: 'station', label: '駅・会場から徒歩圏' },
		{ tag: 'reservation', label: '予約推奨・必須' },
		{ tag: 'early_close', label: '早じまい・売り切れ注意' },
	];

	const SORT_OPTIONS = {
		questions: [
			{ value: 'recommended', label: 'おすすめ順（急募・未解決優先）' },
			{ value: 'few_answers', label: '回答が少ない順（0件優先）' },
			{ value: 'many_answers', label: '回答が多い順' },
			{ value: 'newest', label: '新着順（投稿が新しい順）' },
			{ value: 'upcoming_venue', label: '開催日が近い会場順' },
		],
		spots: [
			{ value: 'newest', label: '新着順（登録が新しい順）' },
			{ value: 'near_venue', label: '会場から近い順（徒歩分数）' },
			{ value: 'near_gps', label: '現在地から近い順（GPS）' },
			{ value: 'most_liked', label: '助かった（いいね）が多い順' },
			{ value: 'least_crowded', label: '穴場順（予定組数が少ない順）' },
			{ value: 'most_reports', label: 'コメント・レポが多い順' },
		],
		plans: [
			{ value: 'newest', label: '新着順（作成が新しい順）' },
			{ value: 'most_liked', label: '参考になった（いいね）が多い順' },
			{ value: 'upcoming_date', label: '訪問日（開催日）が近い順' },
			{ value: 'most_items', label: 'スポット数が多い順' },
			{ value: 'fewest_items', label: 'スポット数が少ない順' },
		],
	};

	const RANDOM_HELPER_NAMES = [
		'名無しのタラバガニ',
		'通りすがりのタカアシガニ',
		'地元の毛ガニ',
		'しゃもじ持参の地元民',
		'おせっかい焼き焼きヤンキー',
	];

	const RANDOM_HELPER_MESSAGES = [
		'助っ人回答を登録しました！ナイス蟹助け🦀',
		'地元情報の共有ありがとうございます！「おせっかい焼き焼きヤンキー」に認定されました',
		'遠征民の参考書に刻まれました！助っ人登録ありがとうございます',
	];

	const savedDraft = loadLocalJson('ym_draft_plan_v1', {
		share_code: '',
		guest_id: '',
		is_guest: 1,
		venue_id: 0,
		title: '',
		start_date: '',
		days_count: 1,
		is_public: 0,
		note: '',
		items: [],
		candidates: [],
		private_spots: [],
	});

	if (!Array.isArray(savedDraft.candidates)) savedDraft.candidates = [];
	if (!Array.isArray(savedDraft.private_spots)) savedDraft.private_spots = [];

	const state = {
		venues: [],
		spots: [],
		questions: [],
		publicPlans: [],
		blogs: [],
		selectedVenueId: 0,
		selectedCategory: 'all',
		selectedTimeSlot: 'all',
		activeTab: 'questions',
		onlyOpenNow: false,
		questionSearchQuery: '',
		sortBy: {
			questions: 'recommended',
			spots: 'newest',
			plans: 'newest',
		},
		userGps: null,
		highlightQuestionId: 0,
		previewPlan: null,
		previewSnapshotHash: '',
		pollTimerId: null,
		isEditingShiori: Boolean((savedDraft.items && savedDraft.items.length > 0) || savedDraft.share_code),
		auth: loadLocalJson('ym_auth_v1', null),
		localQuestionIds: loadLocalJson('ym_my_qids_v1', []),
		draftPlan: savedDraft,
		map: null,
		markers: [],
	};

	function loadLocalJson(key, fallback) {
		try {
			const raw = localStorage.getItem(key);
			return raw ? JSON.parse(raw) : fallback;
		} catch (e) {
			return fallback;
		}
	}

	function saveLocalJson(key, val) {
		try {
			localStorage.setItem(key, JSON.stringify(val));
		} catch (e) {
			// ignore storage quota errors
		}
	}

	function escapeHtml(str) {
		return String(str ?? '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	function getVenueById(id) {
		return state.venues.find((v) => Number(v.id) === Number(id)) || null;
	}

	function getSpotById(id, planContext = null) {
		const pub = state.spots.find((s) => Number(s.id) === Number(id));
		if (pub) return pub;
		const pSpots = planContext?.private_spots || state.draftPlan.private_spots || [];
		return pSpots.find((ps) => Number(ps.id) === Number(id)) || null;
	}

	function showSyncToast(msg) {
		let toast = document.getElementById('ym-sync-toast');
		if (!toast) {
			toast = document.createElement('div');
			toast.id = 'ym-sync-toast';
			toast.className = 'ym-sync-toast';
			document.body.appendChild(toast);
		}
		toast.textContent = msg;
		toast.classList.add('is-visible');
		clearTimeout(toast._hideTimer);
		toast._hideTimer = setTimeout(() => {
			toast.classList.remove('is-visible');
		}, 2600);
	}

	/**
	 * DBのextraオブジェクトから表示用付帯条件リストを抽出
	 */
	function getQuestionExtraBadges(q) {
		const extra = q?.extra && typeof q.extra === 'object' ? q.extra : {};
		const list = [];
		if (extra.budget) list.push(String(extra.budget));
		if (Array.isArray(extra.conditions)) {
			extra.conditions.forEach((c) => {
				if (c) list.push(String(c));
			});
		}
		return list;
	}

	function getReportExtraBadges(r) {
		const extra = r?.extra && typeof r.extra === 'object' ? r.extra : {};
		const list = [];
		if (extra.budget) list.push(String(extra.budget));
		if (Array.isArray(extra.supplements)) {
			extra.supplements.forEach((s) => {
				if (s) list.push(String(s));
			});
		}
		return list;
	}

	/**
	 * X共有ペイロード生成：
	 * 回答ハードルを下げるため、細かい付帯条件は載せず「核となる情報＋シンプルURL(?q=ID)」だけを出力
	 */
	function buildQuestionXSharePayload(q) {
		const venue = getVenueById(q.venue_id);
		const venueName = venue ? venue.name : 'ライブ会場';
		const venueTag = venueName.replace(/[\s・（）()]/g, '');
		const timeLabel = TIME_SLOTS[q.time_slot]?.shortLabel || '';
		const catLabel = CATEGORIES[q.category]?.shortLabel || '';
		const partyLabel = PARTY_SIZES[q.party_size] || '';
		const shareUrl = `${ymConfig.pageUrl}${ymConfig.pageUrl.includes('?') ? '&' : '?'}q=${q.id}`;

		const textLines = [
			`【${venueName} 寄り道お助け募集】`,
			`「${q.title}」`,
			`（${[timeLabel, catLabel, partyLabel].filter(Boolean).join(' / ')}）`,
			`地元民・詳しい方、こちらからお店を教えてください🙏`,
			`#ずとまよ #寄り道お助け隊 #${venueTag}`,
		];

		const text = textLines.join('\n');
		const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`;
		return { text, shareUrl, intentUrl };
	}

	function openQuestionPostedShareModal(questionObj) {
		const { text, shareUrl, intentUrl } = buildQuestionXSharePayload(questionObj);
		const body = `
			<div class="ym-suggest-box">
				お助け募集を投稿しました！<br>
				回答ハードルを下げるため、Xには<strong>核となる募集内容とシンプルなURLだけ</strong>を共有し、細かい希望条件はリンクを開いた画面に表示されます。
			</div>

			<div class="ym-field">
				<label class="ym-label">X投稿プレビュー（そのまま投稿画面へ引き継がれます）</label>
				<div style="background:var(--ym-surface-alt); border:1px solid var(--ym-border-strong); border-radius:6px; padding:10px; font-size:12px; line-height:1.5; white-space:pre-wrap; color:var(--ym-text);">${escapeHtml(
					text + '\n' + shareUrl
				)}</div>
			</div>

			<div style="display:flex; flex-direction:column; gap:8px; margin-top:12px;">
				<a href="${intentUrl}" target="_blank" rel="noopener" id="ym-posted-x-btn" class="ym-btn-x">
					𝕏（旧Twitter）で地元民に助っ人を呼びかける ↗
				</a>
				<button type="button" id="ym-posted-copy-btn" class="ym-btn-secondary">募集文面とURLをコピーする</button>
				<button type="button" id="ym-posted-close-btn" class="ym-mini-btn" style="text-align:center;">共有せずに一覧へ戻る</button>
			</div>
		`;

		openModal('投稿完了！Xで地元民に共有しよう', body);

		document.getElementById('ym-posted-copy-btn').addEventListener('click', () => {
			navigator.clipboard?.writeText(`${text}\n${shareUrl}`);
			showSyncToast('X共有用の文章とURLをコピーしました');
		});
		document.getElementById('ym-posted-close-btn').addEventListener('click', closeModal);
	}

	function formatVenueDateLabel(eventDates) {
		if (!Array.isArray(eventDates) || eventDates.length === 0) return '';
		const days = ['日', '月', '火', '水', '木', '金', '土'];
		let prevMonth = null;
		return eventDates
			.map((dStr) => {
				const parts = dStr.split('-');
				if (parts.length !== 3) return dStr;
				const y = Number(parts[0]);
				const m = Number(parts[1]);
				const d = Number(parts[2]);
				const dt = new Date(y, m - 1, d);
				const w = days[dt.getDay()];
				const label = prevMonth === m ? `${d}(${w})` : `${m}/${d}(${w})`;
				prevMonth = m;
				return label;
			})
			.join('・');
	}

	function getNextVenueEventDate(venue) {
		if (!venue || !Array.isArray(venue.event_dates) || venue.event_dates.length === 0) {
			return '9999-12-31';
		}
		const today = ymConfig.serverToday || new Date().toISOString().slice(0, 10);
		const upcoming = venue.event_dates.filter((d) => d >= today).sort();
		return upcoming.length > 0 ? upcoming[0] : venue.event_dates[0];
	}

	function detectDefaultVenueId(venues) {
		const today = ymConfig.serverToday || new Date().toISOString().slice(0, 10);
		const tomorrowDt = new Date(today + 'T00:00:00');
		tomorrowDt.setDate(tomorrowDt.getDate() + 1);
		const tomorrow = tomorrowDt.toISOString().slice(0, 10);

		for (const v of venues) {
			if ((v.event_dates || []).includes(today)) return Number(v.id);
		}
		for (const v of venues) {
			if ((v.event_dates || []).includes(tomorrow)) return Number(v.id);
		}
		let nearest = null;
		for (const v of venues) {
			for (const d of v.event_dates || []) {
				if (d >= today && (!nearest || d < nearest.date)) {
					nearest = { id: Number(v.id), date: d };
				}
			}
		}
		return nearest ? nearest.id : 0;
	}

	function calcDistanceMeters(lat1, lng1, lat2, lng2) {
		if (!lat1 || !lng1 || !lat2 || !lng2) return null;
		const R = 6371000;
		const toRad = (deg) => (deg * Math.PI) / 180;
		const dLat = toRad(lat2 - lat1);
		const dLng = toRad(lng2 - lng1);
		const a =
			Math.sin(dLat / 2) * Math.sin(dLat / 2) +
			Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
		return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
	}

	function formatWalkLabel(meters) {
		if (meters === null || meters === undefined) return '';
		const mins = Math.max(1, Math.round(meters / 80));
		const distText = meters >= 1000 ? `${(meters / 1000).toFixed(1)}km` : `${meters}m`;
		return `約${distText}（徒歩約${mins}分）`;
	}

	function evaluateBusinessHours(spot, targetDateStr, targetTimeStr) {
		if (!spot) return { status: 'unknown', label: '' };
		if (spot.is_private) {
			return { status: 'info', label: spot.business_hours ? `メモ: ${spot.business_hours}` : 'プライベート登録地点' };
		}
		const checkDate = targetDateStr ? new Date(targetDateStr + 'T00:00:00') : new Date();
		const jsDay = checkDate.getDay();
		const dayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
		const jaDayNames = ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'];

		let hoursText = spot.business_hours || '';
		if (spot.weekday_hours && typeof spot.weekday_hours === 'object') {
			const dayVal = spot.weekday_hours[dayKeys[jsDay]] || spot.weekday_hours[jaDayNames[jsDay]];
			if (dayVal) {
				hoursText = dayVal;
			}
		}

		if (!hoursText) {
			return { status: 'unknown', label: '営業時間未登録（現地・公式要確認）' };
		}

		if (/定休日|休業/.test(hoursText)) {
			return { status: 'closed', label: `🚫 定休日・営業時間外です（${hoursText}）` };
		}

		if (!targetTimeStr || !/^\d{1,2}:\d{2}$/.test(targetTimeStr)) {
			return { status: 'info', label: `営業時間: ${hoursText}` };
		}

		const [th, tm] = targetTimeStr.split(':').map(Number);
		const targetMins = th * 60 + tm;

		const ranges = [];
		const regex = /(\d{1,2}):(\d{2})\s*[〜~\-–]\s*(\d{1,2}):(\d{2})/g;
		let match;
		while ((match = regex.exec(hoursText)) !== null) {
			const startM = Number(match[1]) * 60 + Number(match[2]);
			let endM = Number(match[3]) * 60 + Number(match[4]);
			if (endM <= startM) endM += 24 * 60;
			ranges.push({ startM, endM, endLabel: `${match[3]}:${match[4]}` });
		}

		if (ranges.length === 0) {
			return { status: 'info', label: `営業時間: ${hoursText}` };
		}

		const adjustedTarget = targetMins < 5 * 60 ? targetMins + 24 * 60 : targetMins;
		for (const r of ranges) {
			if (adjustedTarget >= r.startM && adjustedTarget < r.endM) {
				if (r.endM - adjustedTarget <= 60) {
					return {
						status: 'closing_soon',
						label: `⏳ まもなく営業終了（${r.endLabel}閉店・終了1時間前）`,
					};
				}
				return { status: 'open', label: `営業中（${hoursText}）` };
			}
		}

		return {
			status: 'closed',
			label: `🚫 営業時間外です（${hoursText}）`,
		};
	}

	/**
	 * 初回読み込みは静的JSONファイル（snapshot.json）を直接取得し、DB負荷ゼロ・数ミリ秒で表示
	 */
	async function fetchInitialSnapshot() {
		if (ymConfig.snapshotUrl) {
			try {
				const res = await fetch(ymConfig.snapshotUrl, { cache: 'no-store' });
				if (res.ok) {
					const json = await res.json();
					if (json && Array.isArray(json.venues) && json.venues.length === 23) {
						return json;
					}
				}
			} catch (e) {
				// fallback to REST API
			}
		}
		return apiRequest('data');
	}

	/**
	 * 共有しおりの読み込みも個別JSONファイル優先で爆速化
	 */
	async function fetchShioriFast(code) {
		const safeCode = String(code || '').replace(/[^a-zA-Z0-9\-]/g, '');
		if (ymConfig.cacheDirUrl && safeCode) {
			try {
				const res = await fetch(`${ymConfig.cacheDirUrl}/shiori-${safeCode}.json?t=${Date.now()}`, {
					cache: 'no-store',
				});
				if (res.ok) {
					const plan = await res.json();
					if (plan && plan.share_code) {
						return { plan };
					}
				}
			} catch (e) {
				// fallback to REST API
			}
		}
		return apiRequest(`shiori/${encodeURIComponent(code)}`);
	}

	async function apiRequest(path, options = {}) {
		const res = await fetch(ymConfig.restUrl + path.replace(/^\//, ''), {
			headers: {
				'Content-Type': 'application/json',
				'X-WP-Nonce': ymConfig.nonce,
			},
			...options,
		});
		const data = await res.json();
		if (!res.ok) {
			throw new Error(data.message || '通信エラーが発生しました。');
		}
		return data;
	}

	function applyPayload(payload) {
		if (!payload) return;
		const rawVenues = Array.isArray(payload.venues) ? payload.venues.slice() : [];
		rawVenues.sort((a, b) => {
			const dA = (a.event_dates && a.event_dates[0]) || '9999-12-31';
			const dB = (b.event_dates && b.event_dates[0]) || '9999-12-31';
			if (dA !== dB) return dA.localeCompare(dB);
			return Number(a.id) - Number(b.id);
		});
		state.venues = rawVenues;
		state.spots = payload.spots || [];
		state.questions = payload.questions || [];
		state.publicPlans = payload.public_plans || [];
		state.blogs = payload.blogs || [];
	}

	function hydratePlanExtras(plan) {
		if (!plan) return plan;
		const code = plan.share_code || 'local';
		const dbExtra = plan.extra && typeof plan.extra === 'object' ? plan.extra : {};
		const localExtra = loadLocalJson(`ym_plan_extras_${code}`, { candidates: [], private_spots: [] });

		const mergedCandidates =
			Array.isArray(dbExtra.candidates) && dbExtra.candidates.length > 0
				? dbExtra.candidates
				: Array.isArray(plan.candidates) && plan.candidates.length > 0
				? plan.candidates
				: localExtra.candidates || [];

		const mergedPrivate =
			Array.isArray(dbExtra.private_spots) && dbExtra.private_spots.length > 0
				? dbExtra.private_spots
				: Array.isArray(plan.private_spots) && plan.private_spots.length > 0
				? plan.private_spots
				: localExtra.private_spots || [];

		return {
			...plan,
			candidates: mergedCandidates,
			private_spots: mergedPrivate,
		};
	}

	function savePlanExtras(plan) {
		if (!plan) return;
		const code = plan.share_code || 'local';
		saveLocalJson(`ym_plan_extras_${code}`, {
			candidates: plan.candidates || [],
			private_spots: plan.private_spots || [],
		});
	}

	function computePlanHash(plan) {
		if (!plan) return '';
		return JSON.stringify({
			title: plan.title,
			start_date: plan.start_date,
			items: plan.items || [],
			candidates: plan.candidates || [],
			private_spots: plan.private_spots || [],
		});
	}

	function startDifferentialSyncLoop() {
		if (state.pollTimerId) {
			clearInterval(state.pollTimerId);
		}
		state.pollTimerId = setInterval(async () => {
			if (document.hidden) return;
			const targetCode = state.previewPlan?.share_code;
			if (!targetCode) return;

			try {
				const res = await fetchShioriFast(targetCode);
				if (!res || !res.plan) return;
				const latest = hydratePlanExtras(res.plan);
				const newHash = computePlanHash(latest);

				if (state.previewSnapshotHash && newHash !== state.previewSnapshotHash) {
					state.previewPlan = latest;
					state.previewSnapshotHash = newHash;

					updateMapPins();
					patchPreviewViewerDomIfOpen();
					showSyncToast('✨ しおりが最新状態に自動更新されました');
				}
			} catch (e) {
				// skip silently
			}
		}, 6000);
	}

	async function initApp() {
		const root = document.getElementById('ym-app');
		if (!root) return;

		try {
			const payload = await fetchInitialSnapshot();
			applyPayload(payload);
			state.selectedVenueId = detectDefaultVenueId(state.venues);

			const urlParams = new URLSearchParams(window.location.search);
			const shioriCode = urlParams.get('shiori');
			const targetQid = Number(urlParams.get('q') || 0);

			if (shioriCode) {
				try {
					const shioriRes = await fetchShioriFast(shioriCode);
					if (shioriRes.plan) {
						const hydrated = hydratePlanExtras(shioriRes.plan);
						state.previewPlan = hydrated;
						state.previewSnapshotHash = computePlanHash(hydrated);
						state.activeTab = 'plans';
						if (hydrated.venue_id) {
							state.selectedVenueId = Number(hydrated.venue_id);
						}
					}
				} catch (e) {
					// ignore missing code
				}
			} else if (targetQid > 0) {
				const foundQ = state.questions.find((q) => Number(q.id) === targetQid);
				if (foundQ) {
					state.activeTab = 'questions';
					state.selectedVenueId = Number(foundQ.venue_id) || 0;
					state.selectedCategory = 'all';
					state.selectedTimeSlot = 'all';
					state.highlightQuestionId = targetQid;
				}
			}

			renderShell();
			initGoogleMap();
			refreshAllViews();
			startDifferentialSyncLoop();

			if (state.previewPlan) {
				openShioriViewerModal(state.previewPlan);
			} else if (targetQid > 0) {
				const targetCard = document.getElementById(`ym-q-card-${targetQid}`);
				if (targetCard) {
					setTimeout(() => {
						targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
					}, 250);
				}
			} else if (!localStorage.getItem('ym_hide_welcome_v1')) {
				setTimeout(() => {
					openHelpModal(true);
				}, 350);
			}
		} catch (err) {
			root.innerHTML = `<div style="padding:24px; color:#b91c1c;">データの読み込みに失敗しました: ${escapeHtml(err.message)}</div>`;
		}
	}

	function updateAccountButtonLabel() {
		const btn = document.getElementById('ym-mypage-btn');
		if (!btn) return;
		btn.textContent = state.auth && state.auth.username ? 'マイページ' : 'ログイン';
	}

	function renderShell() {
		const root = document.getElementById('ym-app');

		const catChipsHtml = Object.entries(CATEGORIES)
			.map(([k, obj]) => `<button type="button" class="ym-filter-chip" data-filter-cat="${keyOr(k)}">${escapeHtml(obj.shortLabel)}</button>`)
			.join('');

		const timeChipsHtml = Object.entries(TIME_SLOTS)
			.map(([k, obj]) => `<button type="button" class="ym-filter-chip" data-filter-time="${keyOr(k)}">${escapeHtml(obj.shortLabel)}</button>`)
			.join('');

		const accountLabel = state.auth && state.auth.username ? 'マイページ' : 'ログイン';

		root.innerHTML = `
			<header class="ym-brand-header">
				<div class="ym-brand-title-group">
					<h1 class="ym-title">${escapeHtml(ymConfig.siteTitle)}</h1>
					<p class="ym-unofficial-sub">※ファンによる非公式・個人運営の共有マップです</p>
				</div>
				<div class="ym-header-actions">
					<button type="button" id="ym-mypage-btn" class="ym-btn-sm ym-btn-login">${escapeHtml(accountLabel)}</button>
					<button type="button" id="ym-help-btn" class="ym-btn-sm ym-btn-help">？ 使い方</button>
				</div>
			</header>

			<div class="ym-sticky-dock">
				<div class="ym-filter-area">
					<div class="ym-venue-row">
						<select id="ym-venue-select" class="ym-select"></select>
					</div>
					<div class="ym-chip-row-wrap">
						<div id="ym-cat-filter-row" class="ym-chip-scroll-row">
							<span class="ym-row-tag">種類:</span>
							<button type="button" class="ym-filter-chip active" data-filter-cat="all">すべて</button>
							${catChipsHtml}
						</div>
					</div>
					<div class="ym-chip-row-wrap">
						<div id="ym-time-filter-row" class="ym-chip-scroll-row">
							<span class="ym-row-tag">時間:</span>
							<button type="button" class="ym-filter-chip active" data-filter-time="all">すべて</button>
							${timeChipsHtml}
						</div>
					</div>
				</div>

				<div class="ym-map-wrap">
					<div id="ym-map-canvas"></div>
					<button type="button" id="ym-gps-btn" class="ym-gps-float">現在地</button>
				</div>
				<div id="ym-map-banner" class="ym-map-banner" style="display:none;"></div>
			</div>

			<nav class="ym-tabs">
				<button type="button" class="ym-tab is-active" data-tab="questions">お助け募集</button>
				<button type="button" class="ym-tab" data-tab="spots">みんなの寄り道</button>
				<button type="button" class="ym-tab" data-tab="plans">公開しおり一覧</button>
			</nav>

			<main id="ym-main-content" class="ym-main"></main>

			<!-- 右下常駐フローティング投稿ボタン（上：お助け募集／下：おすすめ地点登録） -->
			<div id="ym-fab-dock" class="ym-fab-dock" title="長押しすると好きな場所へ移動できます">
				<button type="button" id="ym-fab-question-btn" class="ym-fab-btn ym-fab-primary">＋ お助け募集</button>
				<button type="button" id="ym-fab-spot-btn" class="ym-fab-btn ym-fab-secondary">＋ おすすめ地点登録</button>
			</div>

			<div id="ym-shiori-bar" class="ym-shiori-bar"></div>
			<div id="ym-modal-root"></div>

			<footer class="ym-footer">
				※『ずっと真夜中でいいのに。』ファンによる非公式・個人運営の共有ツールです。<br>
				営業時間・定休日は変更される場合があるため、訪問前に公式情報もご確認ください。
				${ymConfig.mainBlogUrl ? `<br><a href="${escapeHtml(ymConfig.mainBlogUrl)}" target="_blank" rel="noopener">本館ブログ「寄り道遠征隊」へ</a>` : ''}
			</footer>
		`;

		populateVenueSelect();
		bindShellEvents();
		setupDraggableFab();
	}

	function keyOr(k) {
		return escapeHtml(k);
	}

	function setupDraggableFab() {
		const dock = document.getElementById('ym-fab-dock');
		const spotBtn = document.getElementById('ym-fab-spot-btn');
		const qBtn = document.getElementById('ym-fab-question-btn');
		if (!dock || !spotBtn || !qBtn) return;

		const savedPos = loadLocalJson('ym_fab_pos_v1', null);
		if (savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number') {
			const maxL = Math.max(8, window.innerWidth - 180);
			const maxT = Math.max(8, window.innerHeight - 110);
			dock.style.left = Math.min(Math.max(8, savedPos.left), maxL) + 'px';
			dock.style.top = Math.min(Math.max(8, savedPos.top), maxT) + 'px';
			dock.style.right = 'auto';
			dock.style.bottom = 'auto';
			dock.dataset.customPos = '1';
		}

		let pressTimer = null;
		let isDragging = false;
		let dragCompleted = false;
		let startX = 0;
		let startY = 0;
		let origLeft = 0;
		let origTop = 0;

		const beginDrag = () => {
			isDragging = true;
			dragCompleted = true;
			const rect = dock.getBoundingClientRect();
			origLeft = rect.left;
			origTop = rect.top;
			dock.style.left = origLeft + 'px';
			dock.style.top = origTop + 'px';
			dock.style.right = 'auto';
			dock.style.bottom = 'auto';
			dock.dataset.customPos = '1';
			dock.classList.add('is-dragging');
			if (navigator.vibrate) {
				navigator.vibrate(25);
			}
		};

		dock.addEventListener('pointerdown', (e) => {
			if (e.button !== undefined && e.button !== 0) return;
			isDragging = false;
			dragCompleted = false;
			startX = e.clientX;
			startY = e.clientY;
			pressTimer = setTimeout(beginDrag, 350);
		});

		window.addEventListener('pointermove', (e) => {
			if (!isDragging) {
				if (pressTimer && (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10)) {
					clearTimeout(pressTimer);
					pressTimer = null;
				}
				return;
			}
			const dx = e.clientX - startX;
			const dy = e.clientY - startY;
			const rect = dock.getBoundingClientRect();
			const maxL = Math.max(8, window.innerWidth - rect.width - 8);
			const maxT = Math.max(8, window.innerHeight - rect.height - 8);
			const nextL = Math.min(Math.max(8, origLeft + dx), maxL);
			const nextT = Math.min(Math.max(8, origTop + dy), maxT);
			dock.style.left = nextL + 'px';
			dock.style.top = nextT + 'px';
		});

		const finishDrag = () => {
			if (pressTimer) {
				clearTimeout(pressTimer);
				pressTimer = null;
			}
			if (isDragging) {
				isDragging = false;
				dock.classList.remove('is-dragging');
				const rect = dock.getBoundingClientRect();
				saveLocalJson('ym_fab_pos_v1', { left: Math.round(rect.left), top: Math.round(rect.top) });
			}
		};

		window.addEventListener('pointerup', finishDrag);
		window.addEventListener('pointercancel', finishDrag);

		qBtn.addEventListener('click', (e) => {
			if (dragCompleted) {
				e.preventDefault();
				dragCompleted = false;
				return;
			}
			openNewQuestionModal();
		});

		spotBtn.addEventListener('click', (e) => {
			if (dragCompleted) {
				e.preventDefault();
				dragCompleted = false;
				return;
			}
			openSpotFormModal(0);
		});
	}

	function populateVenueSelect() {
		const sel = document.getElementById('ym-venue-select');
		if (!sel) return;
		const totalSpots = state.spots.length;
		let html = `<option value="0">全${state.venues.length}会場表示 (${totalSpots}件)</option>`;
		for (const v of state.venues) {
			const cnt = state.spots.filter((s) => Number(s.venue_id) === Number(v.id)).length;
			const dateStr = formatVenueDateLabel(v.event_dates);
			const selected = Number(v.id) === Number(state.selectedVenueId) ? 'selected' : '';
			html += `<option value="${v.id}" ${selected}>${escapeHtml(dateStr)} ${escapeHtml(v.name)} (${cnt}件)</option>`;
		}
		sel.innerHTML = html;
	}

	function syncChipActiveState() {
		document.querySelectorAll('#ym-cat-filter-row .ym-filter-chip').forEach((btn) => {
			btn.classList.toggle('active', btn.dataset.filterCat === state.selectedCategory);
		});
		document.querySelectorAll('#ym-time-filter-row .ym-filter-chip').forEach((btn) => {
			btn.classList.toggle('active', btn.dataset.filterTime === state.selectedTimeSlot);
		});
	}

	function bindShellEvents() {
		document.getElementById('ym-venue-select').addEventListener('change', (e) => {
			state.selectedVenueId = Number(e.target.value);
			state.previewPlan = null;
			state.previewSnapshotHash = '';
			focusMapToSelectedVenue();
			refreshAllViews();
		});

		document.querySelectorAll('#ym-cat-filter-row .ym-filter-chip').forEach((btn) => {
			btn.addEventListener('click', () => {
				state.selectedCategory = btn.dataset.filterCat;
				syncChipActiveState();
				refreshAllViews();
			});
		});

		document.querySelectorAll('#ym-time-filter-row .ym-filter-chip').forEach((btn) => {
			btn.addEventListener('click', () => {
				state.selectedTimeSlot = btn.dataset.filterTime;
				syncChipActiveState();
				refreshAllViews();
			});
		});

		document.querySelectorAll('.ym-tab').forEach((btn) => {
			btn.addEventListener('click', () => {
				state.activeTab = btn.dataset.tab;
				if (state.activeTab !== 'plans') {
					state.previewPlan = null;
					state.previewSnapshotHash = '';
				}
				document.querySelectorAll('.ym-tab').forEach((b) => b.classList.remove('is-active'));
				btn.classList.add('is-active');
				refreshAllViews();
			});
		});

		document.getElementById('ym-gps-btn').addEventListener('click', () => moveToCurrentGps(true));
		document.getElementById('ym-help-btn').addEventListener('click', () => openHelpModal(false));
		document.getElementById('ym-mypage-btn').addEventListener('click', openMyPageModal);
	}

	function initGoogleMap() {
		const canvas = document.getElementById('ym-map-canvas');
		if (!canvas) return;
		if (!ymConfig.hasApiKey || typeof google === 'undefined' || !google.maps) {
			canvas.innerHTML = `
				<div class="ym-map-placeholder">
					<strong>地図プレビュー待機中（APIキー未設定）</strong>
					Google Maps APIキー未設定の状態でも、お助け募集・キーワード検索・軽量X共有・店舗登録・しおり作成のすべてをお試しいただけます。
				</div>
			`;
			return;
		}
		const venue = getVenueById(state.selectedVenueId);
		const center = venue ? { lat: venue.lat, lng: venue.lng } : { lat: 35.6812, lng: 139.7671 };
		state.map = new google.maps.Map(canvas, {
			center,
			zoom: venue ? 14 : 5,
			mapTypeControl: false,
			streetViewControl: false,
			fullscreenControl: false,
		});
	}

	function focusMapToSelectedVenue() {
		if (!state.map) return;
		const venue = getVenueById(state.selectedVenueId);
		if (venue && venue.lat && venue.lng) {
			state.map.setCenter({ lat: venue.lat, lng: venue.lng });
			state.map.setZoom(14);
		} else {
			state.map.setCenter({ lat: 36.2048, lng: 138.2529 });
			state.map.setZoom(5);
		}
	}

	function moveToCurrentGps(showAlert = true, onLocatedCallback = null) {
		if (!navigator.geolocation) {
			if (showAlert) alert('お使いのブラウザでは現在地取得に対応していません。');
			return;
		}
		navigator.geolocation.getCurrentPosition(
			(pos) => {
				const lat = pos.coords.latitude;
				const lng = pos.coords.longitude;
				state.userGps = { lat, lng };

				if (state.map) {
					state.map.setCenter({ lat, lng });
					state.map.setZoom(15);
				}
				if (typeof onLocatedCallback === 'function') {
					onLocatedCallback(state.userGps);
				}
				if (showAlert) {
					const nearby = state.spots
						.map((s) => ({ spot: s, dist: calcDistanceMeters(lat, lng, s.lat, s.lng) }))
						.filter((x) => x.dist !== null && x.dist <= 2000)
						.sort((a, b) => a.dist - b.dist);

					if (nearby.length > 0) {
						const top = nearby[0];
						alert(`現在地から${formatWalkLabel(top.dist)}に「${top.spot.place_name}」があります。`);
					} else {
						alert('現在地へ移動しました（半径2km以内の登録スポットは0件です）。');
					}
				}
			},
			() => {
				if (showAlert) alert('位置情報の取得が許可されませんでした。');
			}
		);
	}

	function clearMarkers() {
		for (const m of state.markers) {
			m.setMap(null);
		}
		state.markers = [];
	}

	function updateMapPins() {
		const banner = document.getElementById('ym-map-banner');
		if (!state.map) {
			if (banner) {
				if (state.activeTab === 'plans' && state.previewPlan) {
					banner.style.display = 'flex';
					banner.innerHTML = `
						<span>閲覧中のしおり：<strong>${escapeHtml(state.previewPlan.title)}</strong>（自動同期中）</span>
						<div style="display:flex; gap:6px;">
							<button type="button" id="ym-open-viewer-from-banner" class="ym-mini-btn is-accent">詳細・候補を見る</button>
							<button type="button" id="ym-clear-preview-btn" class="ym-mini-btn">解除</button>
						</div>
					`;
					document.getElementById('ym-open-viewer-from-banner').addEventListener('click', () => openShioriViewerModal(state.previewPlan));
					document.getElementById('ym-clear-preview-btn').addEventListener('click', () => {
						state.previewPlan = null;
						state.previewSnapshotHash = '';
						refreshAllViews();
					});
				} else {
					banner.style.display = 'none';
				}
			}
			return;
		}
		clearMarkers();

		const venue = getVenueById(state.selectedVenueId);
		if (venue && venue.lat && venue.lng) {
			const vm = new google.maps.Marker({
				position: { lat: venue.lat, lng: venue.lng },
				map: state.map,
				title: venue.name,
				label: { text: '会', color: '#fff', fontWeight: 'bold' },
			});
			state.markers.push(vm);
		}

		let targetSpots = [];
		let numbered = false;

		if (state.activeTab === 'plans' && state.previewPlan) {
			const spotItems = (state.previewPlan.items || []).filter((it) => it.item_type === 'spot' && it.spot_id !== 0);
			targetSpots = spotItems.map((it) => getSpotById(it.spot_id, state.previewPlan)).filter(Boolean);
			numbered = true;
			banner.style.display = 'flex';
			banner.innerHTML = `
				<span>閲覧中のしおり：<strong>${escapeHtml(state.previewPlan.title)}</strong>（${targetSpots.length}件・自動同期中）</span>
				<div style="display:flex; gap:6px;">
					<button type="button" id="ym-open-viewer-from-banner" class="ym-mini-btn is-accent">詳細・候補を見る</button>
					<button type="button" id="ym-clear-preview-btn" class="ym-mini-btn">解除</button>
				</div>
			`;
			document.getElementById('ym-open-viewer-from-banner').addEventListener('click', () => openShioriViewerModal(state.previewPlan));
			document.getElementById('ym-clear-preview-btn').addEventListener('click', () => {
				state.previewPlan = null;
				state.previewSnapshotHash = '';
				refreshAllViews();
			});
		} else if (state.activeTab === 'questions') {
			banner.style.display = 'none';
			const filteredQs = getFilteredQuestions();
			const qIds = new Set(filteredQs.map((q) => Number(q.id)));
			const answeredSpotIds = new Set();
			for (const s of state.spots) {
				for (const r of s.reports || []) {
					if (qIds.has(Number(r.question_id))) {
						answeredSpotIds.add(Number(s.id));
					}
				}
			}
			targetSpots = state.spots.filter((s) => answeredSpotIds.has(Number(s.id)));
		} else {
			banner.style.display = 'none';
			targetSpots = getFilteredSpots();
		}

		const bounds = new google.maps.LatLngBounds();
		let hasBounds = false;

		targetSpots.forEach((spot, idx) => {
			if (!spot.lat || !spot.lng) return;
			const pos = { lat: Number(spot.lat), lng: Number(spot.lng) };
			const marker = new google.maps.Marker({
				position: pos,
				map: state.map,
				title: spot.place_name,
				label: numbered ? { text: String(idx + 1), color: '#fff', fontWeight: 'bold' } : null,
			});
			if (!spot.is_private) {
				marker.addListener('click', () => openSpotDetailModal(spot.id));
			}
			state.markers.push(marker);
			bounds.extend(pos);
			hasBounds = true;
		});

		if (numbered && hasBounds) {
			state.map.fitBounds(bounds);
		}
	}

	function refreshAllViews() {
		updateAccountButtonLabel();
		populateVenueSelect();
		syncChipActiveState();
		updateMapPins();
		renderShioriBar();

		document.querySelectorAll('.ym-tab').forEach((b) => {
			b.classList.toggle('is-active', b.dataset.tab === state.activeTab);
		});

		if (state.activeTab === 'questions') {
			renderQuestionsTab();
		} else if (state.activeTab === 'spots') {
			renderSpotsTab();
		} else {
			renderPlansTab();
		}
	}

	function getShioriCreateButtonLabel() {
		return state.isEditingShiori ? '編集中のしおりを開く' : '＋ 新しく旅のしおりを作る';
	}

	function openShioriCreatorFromTab() {
		state.isEditingShiori = true;
		if (!state.draftPlan.venue_id && state.selectedVenueId > 0) {
			state.draftPlan.venue_id = Number(state.selectedVenueId);
			const v = getVenueById(state.selectedVenueId);
			if (v && !state.draftPlan.start_date && (v.event_dates || []).length > 0) {
				state.draftPlan.start_date = v.event_dates[0];
			}
			if (v && !state.draftPlan.title) {
				state.draftPlan.title = `${v.name} 遠征しおり`;
			}
			saveLocalJson('ym_draft_plan_v1', state.draftPlan);
		}
		renderShioriBar();
		openShioriDrawerModal();
	}

	function buildSortSelectHtml(tabKey) {
		const options = SORT_OPTIONS[tabKey] || [];
		const currentVal = state.sortBy[tabKey] || '';
		return `
			<select id="ym-sort-select-${tabKey}" class="ym-sort-select" aria-label="並び替え">
				${options
					.map((opt) => `<option value="${opt.value}" ${opt.value === currentVal ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`)
					.join('')}
			</select>
		`;
	}

	function getFilteredQuestions() {
		const today = ymConfig.serverToday || new Date().toISOString().slice(0, 10);
		const mode = state.sortBy.questions || 'recommended';
		const rawKw = (state.questionSearchQuery || '').trim().toLowerCase();
		const keywords = rawKw ? rawKw.split(/[\s ]+/).filter(Boolean) : [];

		return state.questions
			.filter((q) => {
				if (state.selectedVenueId > 0 && Number(q.venue_id) !== Number(state.selectedVenueId)) return false;
				if (state.selectedCategory !== 'all' && q.category !== state.selectedCategory) return false;
				if (state.selectedTimeSlot !== 'all' && q.time_slot !== state.selectedTimeSlot) return false;

				if (keywords.length > 0) {
					const venue = getVenueById(q.venue_id);
					const extras = getQuestionExtraBadges(q);
					const answers = getAnswersForQuestion(q.id);
					const answerText = answers
						.map((a) => `${a.spot.place_name} ${a.spot.comment} ${(a.reports || []).map((r) => r.comment).join(' ')}`)
						.join(' ');
					const haystack = [
						q.title,
						q.body,
						q.nickname,
						venue ? `${venue.name} ${venue.prefecture}` : '',
						CATEGORIES[q.category]?.label || '',
						TIME_SLOTS[q.time_slot]?.label || '',
						extras.join(' '),
						answerText,
					]
						.join(' ')
						.toLowerCase();

					for (const kw of keywords) {
						if (!haystack.includes(kw)) return false;
					}
				}
				return true;
			})
			.sort((a, b) => {
				if (state.highlightQuestionId > 0) {
					if (Number(a.id) === state.highlightQuestionId) return -1;
					if (Number(b.id) === state.highlightQuestionId) return 1;
				}

				const ansA = getAnswersForQuestion(a.id).length;
				const ansB = getAnswersForQuestion(b.id).length;

				if (mode === 'newest') {
					return Number(b.id) - Number(a.id);
				}
				if (mode === 'few_answers') {
					if (Number(a.is_closed) !== Number(b.is_closed)) return Number(a.is_closed) - Number(b.is_closed);
					if (ansA !== ansB) return ansA - ansB;
					return Number(b.id) - Number(a.id);
				}
				if (mode === 'many_answers') {
					if (ansB !== ansA) return ansB - ansA;
					return Number(b.id) - Number(a.id);
				}
				if (mode === 'upcoming_venue') {
					const dA = getNextVenueEventDate(getVenueById(a.venue_id));
					const dB = getNextVenueEventDate(getVenueById(b.venue_id));
					if (dA !== dB) return dA.localeCompare(dB);
					return Number(b.id) - Number(a.id);
				}

				if (Number(a.is_closed) !== Number(b.is_closed)) {
					return Number(a.is_closed) - Number(b.is_closed);
				}
				const vA = getVenueById(a.venue_id);
				const vB = getVenueById(b.venue_id);
				const urgentTodayA = Number(a.is_urgent) === 1 && vA && (vA.event_dates || []).includes(today) ? 1 : 0;
				const urgentTodayB = Number(b.is_urgent) === 1 && vB && (vB.event_dates || []).includes(today) ? 1 : 0;
				if (urgentTodayA !== urgentTodayB) {
					return urgentTodayB - urgentTodayA;
				}
				if (ansA !== ansB) {
					return ansA - ansB;
				}
				return Number(b.id) - Number(a.id);
			});
	}

	function getAnswersForQuestion(questionId) {
		const list = [];
		for (const s of state.spots) {
			const matchingReports = (s.reports || []).filter((r) => Number(r.question_id) === Number(questionId));
			if (matchingReports.length > 0) {
				list.push({ spot: s, reports: matchingReports });
			}
		}
		return list;
	}

	function renderQuestionsTab() {
		const main = document.getElementById('ym-main-content');
		const createBtnLabel = getShioriCreateButtonLabel();

		main.innerHTML = `
			<div style="display:flex; gap:6px; align-items:center; margin-bottom:8px;">
				<input type="search" id="ym-q-search-input" class="ym-input" value="${escapeHtml(state.questionSearchQuery)}" placeholder="同じ悩み・キーワードを検索（例：終演後 ラーメン、充電、1人）">
				<button type="button" id="ym-q-search-clear" class="ym-mini-btn" style="display:${state.questionSearchQuery ? 'inline-block' : 'none'}; flex-shrink:0;">クリア</button>
			</div>

			<div class="ym-toolbar" style="flex-wrap:wrap; gap:6px;">
				<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
					<button type="button" id="ym-open-editor-btn-questions" class="ym-btn-primary">${createBtnLabel}</button>
					<span id="ym-q-count-label" style="font-size:12px; color:var(--ym-muted);"></span>
				</div>
				<div class="ym-toolbar-right">
					${buildSortSelectHtml('questions')}
				</div>
			</div>

			<div id="ym-q-list-container"></div>
		`;

		const searchInput = document.getElementById('ym-q-search-input');
		const clearBtn = document.getElementById('ym-q-search-clear');

		searchInput.addEventListener('input', (e) => {
			state.questionSearchQuery = e.target.value;
			clearBtn.style.display = state.questionSearchQuery ? 'inline-block' : 'none';
			renderQuestionsListContent();
			updateMapPins();
		});

		clearBtn.addEventListener('click', () => {
			state.questionSearchQuery = '';
			searchInput.value = '';
			clearBtn.style.display = 'none';
			renderQuestionsListContent();
			updateMapPins();
			searchInput.focus();
		});

		document.getElementById('ym-open-editor-btn-questions').addEventListener('click', openShioriCreatorFromTab);

		const sortSel = document.getElementById('ym-sort-select-questions');
		if (sortSel) {
			sortSel.addEventListener('change', (e) => {
				state.sortBy.questions = e.target.value;
				renderQuestionsListContent();
			});
		}

		renderQuestionsListContent();
	}

	function renderQuestionsListContent() {
		const container = document.getElementById('ym-q-list-container');
		const countLabel = document.getElementById('ym-q-count-label');
		if (!container) return;

		const list = getFilteredQuestions();
		const trimmedKw = (state.questionSearchQuery || '').trim();

		if (countLabel) {
			countLabel.textContent = `${list.length}件のお助け募集`;
		}

		let html = '';

		if (list.length === 0) {
			if (trimmedKw) {
				html += `
					<div class="ym-card" style="text-align:center; padding:18px 14px;">
						<div style="font-size:13.5px; font-weight:800; color:var(--ym-ink); margin-bottom:6px;">
							「${escapeHtml(trimmedKw)}」に一致するお助け募集は見つかりませんでした
						</div>
						<p class="ym-card-body" style="margin-bottom:12px;">
							まだ同じ悩みの投稿はないようです。このまま地元民や遠征仲間に聞いてみませんか？
						</p>
						<button type="button" id="ym-q-create-from-search" class="ym-btn-primary" style="width:100%;">
							＋ 「${escapeHtml(trimmedKw)}」でお助け募集をする
						</button>
					</div>
				`;
			} else {
				html += `<div class="ym-card"><p class="ym-card-body">条件に一致するお助け募集はまだありません。右下の「＋ お助け募集」から最初の募集を出してみましょう。</p></div>`;
			}
		} else {
			for (const q of list) {
				const venue = getVenueById(q.venue_id);
				const answers = getAnswersForQuestion(q.id);
				const ansCount = answers.length;
				const isClosed = Number(q.is_closed) === 1;
				const isHighlighted = Number(q.id) === Number(state.highlightQuestionId);
				const xPayload = buildQuestionXSharePayload(q);
				const extras = getQuestionExtraBadges(q);

				let cardClass = 'q-zero';
				let statusBadge = `<span class="ym-badge ym-badge-zero">回答募集中（0件）</span>`;
				if (isClosed) {
					cardClass = 'q-closed';
					statusBadge = `<span class="ym-badge ym-badge-closed">解決済み（締切）</span>`;
				} else if (ansCount >= 3) {
					cardClass = 'q-many';
					statusBadge = `<span class="ym-badge ym-badge-ok">回答 ${ansCount}件</span>`;
				} else if (ansCount >= 1) {
					cardClass = 'q-few';
					statusBadge = `<span class="ym-badge ym-badge-few">回答 ${ansCount}件（さらに募集中）</span>`;
				}

				const canClose =
					state.localQuestionIds.includes(Number(q.id)) ||
					(state.auth && state.auth.username === q.nickname);

				let answersHtml = '';
				if (ansCount > 0) {
					answersHtml = `<div class="ym-answer-list">`;
					for (const ans of answers) {
						const sp = ans.spot;
						const inDraft = isSpotInDraft(sp.id);
						const crowdGroups = sp.crowd_stats ? Number(sp.crowd_stats.total_groups || 0) : 0;
						answersHtml += `
							<div class="ym-answer-item">
								<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
									<strong style="font-size:13px; color:var(--ym-ink); text-decoration:underline; cursor:pointer;" data-open-spot="${sp.id}">${escapeHtml(sp.place_name)}</strong>
									<span class="ym-badge ym-badge-crowd">${crowdGroups}組が予定中</span>
								</div>
								<div style="font-size:11px; color:var(--ym-muted); margin:2px 0;">
									${escapeHtml(sp.business_hours || '営業時間未登録')}
								</div>
								${ans.reports
									.map((r) => {
										const repExtras = getReportExtraBadges(r);
										return `
											<div style="font-size:12px; margin-top:4px; color:var(--ym-text);">
												「${escapeHtml(r.comment)}」
												<span style="color:var(--ym-muted); font-size:11px;">- ${escapeHtml(r.nickname)}</span>
												${
													repExtras.length > 0
														? `<div style="margin-top:3px; display:flex; flex-wrap:wrap; gap:4px;">
															${repExtras
																.map((ex) => `<span class="ym-badge ym-badge-extra">※補足: ${escapeHtml(ex)}</span>`)
																.join('')}
														   </div>`
														: ''
												}
											</div>`;
									})
									.join('')}
								<div style="display:flex; gap:6px; margin-top:6px; flex-wrap:wrap;">
									<button type="button" class="ym-mini-btn ${inDraft ? 'is-added' : 'is-accent'}" data-add-shiori="${sp.id}">
										${inDraft ? 'しおり追加済' : '＋ しおりへ追加'}
									</button>
									<button type="button" class="ym-mini-btn" data-add-candidate="${sp.id}">候補へキープ</button>
									<button type="button" class="ym-mini-btn" data-open-spot="${sp.id}">詳細・追記</button>
									<button type="button" class="ym-mini-btn" data-like-spot="${sp.id}">助かった (${sp.likes_count})</button>
								</div>
							</div>
						`;
					}
					answersHtml += `</div>`;
				}

				html += `
					<article id="ym-q-card-${q.id}" class="ym-card ${cardClass} ${isHighlighted ? 'is-highlighted' : ''}">
						<div class="ym-badges">
							${isHighlighted ? '<span class="ym-badge ym-badge-ok">Xリンクから表示中</span>' : ''}
							${Number(q.is_urgent) === 1 ? '<span class="ym-badge ym-badge-urgent">🚨 当日急募</span>' : ''}
							${statusBadge}
							${venue ? `<span class="ym-badge">${escapeHtml(venue.name)}</span>` : ''}
							<span class="ym-badge">${escapeHtml(CATEGORIES[q.category]?.label || q.category)}</span>
							<span class="ym-badge">${escapeHtml(TIME_SLOTS[q.time_slot]?.label || q.time_slot)}</span>
							<span class="ym-badge">${escapeHtml(PARTY_SIZES[q.party_size] || q.party_size)}</span>
							<span class="ym-badge">${escapeHtml(TRANSPORTS[q.transport] || q.transport)}</span>
						</div>
						${
							extras.length > 0
								? `<div class="ym-badges">
									${extras.map((ex) => `<span class="ym-badge ym-badge-extra">希望: ${escapeHtml(ex)}</span>`).join('')}
								   </div>`
								: ''
						}
						<h2 class="ym-card-title">${escapeHtml(q.title)}</h2>
						<p class="ym-card-body">${escapeHtml(q.body)}</p>
						<div class="ym-meta">
							投稿者: ${escapeHtml(q.nickname)}
							${Number(q.is_official) === 1 ? '<span class="ym-badge ym-badge-official">公式認証</span>' : ''}
							${q.deadline_date ? ` / 受付期限: ${escapeHtml(q.deadline_date)}まで` : ''}
						</div>
						${answersHtml}
						<div class="ym-card-actions">
							${
								!isClosed
									? `<button type="button" class="ym-mini-btn is-accent" data-answer-qid="${q.id}">＋ 助っ人としてお店を教える</button>`
									: ''
							}
							<a href="${xPayload.intentUrl}" target="_blank" rel="noopener" class="ym-mini-btn is-x">𝕏 で共有</a>
							${
								canClose
									? `<button type="button" class="ym-mini-btn" data-toggle-close="${q.id}" data-closed="${isClosed ? 1 : 0}">
										${isClosed ? '募集を再開する' : '解決済みにする'}
									   </button>`
									: ''
							}
							<button type="button" class="ym-report-link" data-report-type="question" data-report-id="${q.id}">通報</button>
						</div>
					</article>
				`;
			}

			if (trimmedKw) {
				html += `
					<div class="ym-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
						<span style="font-size:12px; color:var(--ym-muted);">求めている条件と少し違う場合は、新しく募集を出せます。</span>
						<button type="button" id="ym-q-create-from-search" class="ym-mini-btn is-accent">＋ 「${escapeHtml(trimmedKw)}」でお助け募集をする</button>
					</div>
				`;
			}
		}

		container.innerHTML = html;

		const createFromSearchBtn = document.getElementById('ym-q-create-from-search');
		if (createFromSearchBtn) {
			createFromSearchBtn.addEventListener('click', () => {
				openNewQuestionModal(trimmedKw);
			});
		}

		container.querySelectorAll('[data-answer-qid]').forEach((btn) => {
			btn.addEventListener('click', () => openSpotFormModal(Number(btn.dataset.answerQid)));
		});
		container.querySelectorAll('[data-toggle-close]').forEach((btn) => {
			btn.addEventListener('click', () => toggleQuestionClose(Number(btn.dataset.toggleClose), btn.dataset.closed === '1'));
		});
		bindCommonCardEvents(container);
	}

	function getFilteredSpots() {
		const nowTime = new Date().toTimeString().slice(0, 5);
		const today = ymConfig.serverToday || new Date().toISOString().slice(0, 10);
		const mode = state.sortBy.spots || 'newest';
		const selectedVenue = getVenueById(state.selectedVenueId);

		return state.spots
			.filter((s) => {
				if (state.selectedVenueId > 0 && Number(s.venue_id) !== Number(state.selectedVenueId)) return false;
				if (state.selectedCategory !== 'all' && s.category !== state.selectedCategory) return false;
				if (state.selectedTimeSlot !== 'all' && s.time_slot !== 'anytime' && s.time_slot !== state.selectedTimeSlot) {
					return false;
				}
				if (state.onlyOpenNow) {
					const evalRes = evaluateBusinessHours(s, today, nowTime);
					if (evalRes.status === 'closed') return false;
				}
				return true;
			})
			.sort((a, b) => {
				if (mode === 'near_venue') {
					const vA = selectedVenue || getVenueById(a.venue_id);
					const vB = selectedVenue || getVenueById(b.venue_id);
					const dA = vA ? calcDistanceMeters(vA.lat, vA.lng, a.lat, a.lng) ?? 999999 : 999999;
					const dB = vB ? calcDistanceMeters(vB.lat, vB.lng, b.lat, b.lng) ?? 999999 : 999999;
					if (dA !== dB) return dA - dB;
				} else if (mode === 'near_gps' && state.userGps) {
					const dA = calcDistanceMeters(state.userGps.lat, state.userGps.lng, a.lat, a.lng) ?? 999999;
					const dB = calcDistanceMeters(state.userGps.lat, state.userGps.lng, b.lat, b.lng) ?? 999999;
					if (dA !== dB) return dA - dB;
				} else if (mode === 'most_liked') {
					const diff = Number(b.likes_count || 0) - Number(a.likes_count || 0);
					if (diff !== 0) return diff;
				} else if (mode === 'least_crowded') {
					const gA = a.crowd_stats ? Number(a.crowd_stats.total_groups || 0) : 0;
					const gB = b.crowd_stats ? Number(b.crowd_stats.total_groups || 0) : 0;
					if (gA !== gB) return gA - gB;
				} else if (mode === 'most_reports') {
					const rA = (a.reports || []).length;
					const rB = (b.reports || []).length;
					if (rB !== rA) return rB - rA;
				}
				return Number(b.id) - Number(a.id);
			});
	}

	function renderSpotsTab() {
		const main = document.getElementById('ym-main-content');
		const list = getFilteredSpots();
		const selectedVenue = getVenueById(state.selectedVenueId);
		const isGpsSort = state.sortBy.spots === 'near_gps' && state.userGps;
		const createBtnLabel = getShioriCreateButtonLabel();

		let html = `
			<div class="ym-toolbar" style="flex-wrap:wrap; gap:6px;">
				<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
					<button type="button" id="ym-open-editor-btn-spots" class="ym-btn-primary">${createBtnLabel}</button>
					<button type="button" id="ym-open-now-toggle" class="ym-chip-toggle ${state.onlyOpenNow ? 'is-on' : ''}">
						${state.onlyOpenNow ? '営業中のみ ✓' : '営業中のみ'}
					</button>
				</div>
				<div class="ym-toolbar-right">
					${buildSortSelectHtml('spots')}
				</div>
			</div>
		`;

		if (list.length === 0) {
			html += `<div class="ym-card"><p class="ym-card-body">該当する寄り道スポットはまだありません。右下の「＋ おすすめ地点登録」から1件登録してみましょう。</p></div>`;
		} else {
			for (const s of list) {
				const venue = getVenueById(s.venue_id);
				const baseVenue = selectedVenue || venue;
				const distVenue = baseVenue ? calcDistanceMeters(baseVenue.lat, baseVenue.lng, s.lat, s.lng) : null;
				const distGps = isGpsSort ? calcDistanceMeters(state.userGps.lat, state.userGps.lng, s.lat, s.lng) : null;
				const inDraft = isSpotInDraft(s.id);
				const crowdGroups = s.crowd_stats ? Number(s.crowd_stats.total_groups || 0) : 0;
				const repCount = (s.reports || []).length;

				html += `
					<article class="ym-card">
						<div class="ym-badges">
							${venue ? `<span class="ym-badge">${escapeHtml(venue.name)}</span>` : ''}
							<span class="ym-badge">${escapeHtml(CATEGORIES[s.category]?.label || s.category)}</span>
							<span class="ym-badge">${escapeHtml(TIME_SLOTS[s.time_slot]?.label || s.time_slot)}</span>
							<span class="ym-badge ym-badge-crowd">${crowdGroups}組が予定中</span>
							${Number(s.crowd_today_count) > 0 ? `<span class="ym-badge ym-badge-urgent">本日混雑・休業報告 ${s.crowd_today_count}件</span>` : ''}
						</div>
						<h2 class="ym-card-title" style="cursor:pointer; text-decoration:underline;" data-open-spot="${s.id}">
							${escapeHtml(s.place_name)}
						</h2>
						<div class="ym-meta">
							${distGps !== null ? `<strong>現在地から${escapeHtml(formatWalkLabel(distGps))}</strong> / ` : ''}
							${distVenue !== null ? `会場から${escapeHtml(formatWalkLabel(distVenue))} / ` : ''}
							${escapeHtml(s.business_hours || '営業時間未登録')}
						</div>
						${
							(s.tags || []).length > 0
								? `<div class="ym-badges">${s.tags
										.map((t) => `<span class="ym-badge">${escapeHtml(TAG_LABELS[t] || t)}</span>`)
										.join('')}</div>`
								: ''
						}
						<p class="ym-card-body">
							${escapeHtml(s.comment)}
							<span style="font-size:11px; color:var(--ym-muted);">（${escapeHtml(s.nickname)}）</span>
						</p>
						${
							repCount > 0
								? `<div style="font-size:12px; color:var(--ym-ink); font-weight:700; margin-bottom:8px;">他 ${repCount}件のコメント・現地レポあり</div>`
								: ''
						}
						<div class="ym-card-actions">
							<button type="button" class="ym-mini-btn ${inDraft ? 'is-added' : 'is-accent'}" data-add-shiori="${s.id}">
								${inDraft ? 'しおり追加済' : '＋ しおりへ追加'}
							</button>
							<button type="button" class="ym-mini-btn" data-add-candidate="${s.id}">候補へキープ</button>
							<button type="button" class="ym-mini-btn" data-open-spot="${s.id}">詳細・追記</button>
							<button type="button" class="ym-mini-btn" data-like-spot="${s.id}">助かった (${s.likes_count})</button>
							<button type="button" class="ym-report-link" data-report-type="spot" data-report-id="${s.id}">通報</button>
						</div>
					</article>
				`;
			}
		}

		main.innerHTML = html;

		document.getElementById('ym-open-editor-btn-spots').addEventListener('click', openShioriCreatorFromTab);

		document.getElementById('ym-open-now-toggle').addEventListener('click', () => {
			state.onlyOpenNow = !state.onlyOpenNow;
			refreshAllViews();
		});

		const sortSel = document.getElementById('ym-sort-select-spots');
		if (sortSel) {
			sortSel.addEventListener('change', (e) => {
				const val = e.target.value;
				state.sortBy.spots = val;
				if (val === 'near_gps') {
					if (state.userGps) {
						refreshAllViews();
					} else {
						moveToCurrentGps(false, () => {
							showSyncToast('現在地から近い順に並び替えました');
							refreshAllViews();
						});
					}
					return;
				}
				refreshAllViews();
			});
		}

		bindCommonCardEvents(main);
	}

	function renderPlansTab() {
		const main = document.getElementById('ym-main-content');
		const mode = state.sortBy.plans || 'newest';
		const today = ymConfig.serverToday || new Date().toISOString().slice(0, 10);

		const filtered = state.publicPlans
			.filter((p) => {
				if (state.selectedVenueId > 0 && Number(p.venue_id) !== Number(state.selectedVenueId)) return false;
				return true;
			})
			.sort((a, b) => {
				if (mode === 'most_liked') {
					const diff = Number(b.likes_count || 0) - Number(a.likes_count || 0);
					if (diff !== 0) return diff;
				} else if (mode === 'upcoming_date') {
					const dA = a.start_date && a.start_date >= today ? a.start_date : '9999-12-31';
					const dB = b.start_date && b.start_date >= today ? b.start_date : '9999-12-31';
					if (dA !== dB) return dA.localeCompare(dB);
				} else if (mode === 'most_items') {
					const diff = Number(b.item_count || 0) - Number(a.item_count || 0);
					if (diff !== 0) return diff;
				} else if (mode === 'fewest_items') {
					const diff = Number(a.item_count || 0) - Number(b.item_count || 0);
					if (diff !== 0) return diff;
				}
				return Number(b.id) - Number(a.id);
			});

		const createBtnLabel = getShioriCreateButtonLabel();

		let html = `
			<div class="ym-toolbar" style="flex-wrap:wrap; gap:6px;">
				<button type="button" id="ym-open-editor-btn" class="ym-btn-primary">${createBtnLabel}</button>
				<div class="ym-toolbar-right">
					${buildSortSelectHtml('plans')}
				</div>
			</div>
		`;

		if (filtered.length === 0) {
			html += `<div class="ym-card"><p class="ym-card-body">この会場の公開しおりはまだありません。上のボタンから自分の遠征しおりを作成できます。</p></div>`;
		} else {
			for (const pl of filtered) {
				const venue = getVenueById(pl.venue_id);
				const isMine = state.auth && state.auth.username === pl.owner_username;
				html += `
					<article class="ym-card">
						<div class="ym-badges">
							${venue ? `<span class="ym-badge">${escapeHtml(venue.name)}</span>` : ''}
							<span class="ym-badge">${pl.days_count}日間 / ${pl.item_count}スポット</span>
							${Number(pl.is_official) === 1 ? '<span class="ym-badge ym-badge-official">公式認証</span>' : ''}
						</div>
						<h2 class="ym-card-title">${escapeHtml(pl.title)}</h2>
						${pl.note ? `<p class="ym-card-body">${escapeHtml(pl.note)}</p>` : ''}
						<div class="ym-meta">作成者: ${escapeHtml(pl.owner_username)} / 訪問開始日: ${escapeHtml(pl.start_date || '未設定')}</div>
						<div class="ym-card-actions">
							<button type="button" class="ym-mini-btn is-accent" data-preview-plan="${escapeHtml(pl.share_code)}">しおり閲覧・候補提案</button>
							${
								isMine
									? `<button type="button" class="ym-mini-btn" data-edit-plan-direct="${escapeHtml(pl.share_code)}">編集</button>`
									: ''
							}
							<button type="button" class="ym-mini-btn" data-like-plan="${escapeHtml(pl.share_code)}">参考になった (${pl.likes_count})</button>
							<button type="button" class="ym-report-link" data-report-type="plan" data-report-id="${pl.id}">通報</button>
						</div>
					</article>
				`;
			}
		}

		main.innerHTML = html;

		const sortSel = document.getElementById('ym-sort-select-plans');
		if (sortSel) {
			sortSel.addEventListener('change', (e) => {
				state.sortBy.plans = e.target.value;
				renderPlansTab();
			});
		}

		document.getElementById('ym-open-editor-btn').addEventListener('click', openShioriCreatorFromTab);
		main.querySelectorAll('[data-preview-plan]').forEach((btn) => {
			btn.addEventListener('click', () => previewPlanByCode(btn.dataset.previewPlan, true));
		});
		main.querySelectorAll('[data-edit-plan-direct]').forEach((btn) => {
			btn.addEventListener('click', () => loadPlanIntoEditorByCode(btn.dataset.editPlanDirect));
		});
		main.querySelectorAll('[data-like-plan]').forEach((btn) => {
			btn.addEventListener('click', async () => {
				try {
					const res = await apiRequest(`shiori/${encodeURIComponent(btn.dataset.likePlan)}/like`, { method: 'POST' });
					btn.textContent = `参考になった (${res.likes_count})`;
				} catch (e) {
					alert(e.message);
				}
			});
		});
		bindCommonCardEvents(main);
	}

	async function previewPlanByCode(shareCode, openModalAfter = true) {
		try {
			const res = await fetchShioriFast(shareCode);
			const hydrated = hydratePlanExtras(res.plan);
			state.previewPlan = hydrated;
			state.previewSnapshotHash = computePlanHash(hydrated);
			state.activeTab = 'plans';
			refreshAllViews();
			if (openModalAfter) {
				openShioriViewerModal(hydrated);
			}
		} catch (e) {
			alert(e.message);
		}
	}

	async function loadPlanIntoEditorByCode(shareCode) {
		try {
			const res = await fetchShioriFast(shareCode);
			state.draftPlan = hydratePlanExtras(res.plan);
			state.isEditingShiori = true;
			saveLocalJson('ym_draft_plan_v1', state.draftPlan);
			refreshAllViews();
			openShioriDrawerModal();
		} catch (e) {
			alert(e.message);
		}
	}

	function bindCommonCardEvents(container) {
		container.querySelectorAll('[data-open-spot]').forEach((el) => {
			el.addEventListener('click', () => openSpotDetailModal(Number(el.dataset.openSpot)));
		});
		container.querySelectorAll('[data-add-shiori]').forEach((btn) => {
			btn.addEventListener('click', () => addSpotToDraftPlan(Number(btn.dataset.addShiori)));
		});
		container.querySelectorAll('[data-add-candidate]').forEach((btn) => {
			btn.addEventListener('click', () => addSpotToCandidateStock(Number(btn.dataset.addCandidate)));
		});
		container.querySelectorAll('[data-like-spot]').forEach((btn) => {
			btn.addEventListener('click', async () => {
				try {
					const res = await apiRequest(`spots/${Number(btn.dataset.likeSpot)}/like`, { method: 'POST' });
					btn.textContent = `助かった (${res.likes_count})`;
				} catch (e) {
					alert(e.message);
				}
			});
		});
		container.querySelectorAll('[data-report-type]').forEach((btn) => {
			btn.addEventListener('click', () => submitAbuseReport(btn.dataset.reportType, Number(btn.dataset.reportId)));
		});
	}

	function isSpotInDraft(spotId) {
		return (state.draftPlan.items || []).some((it) => it.item_type === 'spot' && Number(it.spot_id) === Number(spotId));
	}

	function addSpotToDraftPlan(spotId, customSlot = null) {
		const spot = getSpotById(spotId);
		if (!spot) return;
		state.isEditingShiori = true;

		if (!state.draftPlan.venue_id && spot.venue_id) {
			state.draftPlan.venue_id = Number(spot.venue_id);
			const v = getVenueById(spot.venue_id);
			if (v && !state.draftPlan.start_date && (v.event_dates || []).length > 0) {
				state.draftPlan.start_date = v.event_dates[0];
			}
			if (v && !state.draftPlan.title) {
				state.draftPlan.title = `${v.name} 遠征しおり`;
			}
		}
		state.draftPlan.items.push({
			item_type: 'spot',
			spot_id: Number(spot.id),
			day_number: 1,
			target_date: state.draftPlan.start_date || '',
			time_slot: customSlot || spot.time_slot || 'anytime',
			custom_time: '',
			custom_title: '',
			memo: '',
		});
		saveLocalJson('ym_draft_plan_v1', state.draftPlan);
		savePlanExtras(state.draftPlan);
		refreshAllViews();
		showSyncToast(`「${spot.place_name}」をタイムラインに追加しました`);
	}

	function addSpotToCandidateStock(spotId) {
		const spot = getSpotById(spotId);
		if (!spot) return;

		if (state.previewPlan) {
			const cList = state.previewPlan.candidates || [];
			if (!cList.some((c) => Number(c.spot_id) === Number(spot.id))) {
				cList.push({
					spot_id: Number(spot.id),
					place_name: spot.place_name,
					category: spot.category,
					is_private: Boolean(spot.is_private),
					added_by: state.auth?.username || '同行者',
				});
				state.previewPlan.candidates = cList;
				savePlanExtras(state.previewPlan);
				state.previewSnapshotHash = computePlanHash(state.previewPlan);
				patchPreviewViewerDomIfOpen();
				showSyncToast(`閲覧中のしおり候補へ「${spot.place_name}」を追加しました`);
			} else {
				showSyncToast('すでに候補一覧に入っています');
			}
			return;
		}

		state.isEditingShiori = true;
		if (!state.draftPlan.venue_id && spot.venue_id) {
			state.draftPlan.venue_id = Number(spot.venue_id);
			const v = getVenueById(spot.venue_id);
			if (v && !state.draftPlan.title) {
				state.draftPlan.title = `${v.name} 遠征しおり`;
			}
		}
		const cList = state.draftPlan.candidates || [];
		if (!cList.some((c) => Number(c.spot_id) === Number(spot.id))) {
			cList.push({
				spot_id: Number(spot.id),
				place_name: spot.place_name,
				category: spot.category,
				is_private: Boolean(spot.is_private),
				added_by: state.auth?.username || '自分',
			});
			state.draftPlan.candidates = cList;
			saveLocalJson('ym_draft_plan_v1', state.draftPlan);
			savePlanExtras(state.draftPlan);
		}
		refreshAllViews();
		showSyncToast(`「${spot.place_name}」を候補一覧へキープしました`);
	}

	function openPrivateSpotModal(targetPlan, onSavedCallback) {
		const body = `
			<div class="ym-suggest-box">
				※ここで登録した地点は<strong>「みんなの寄り道」全体マップには公開されず、このしおり内だけ</strong>で使えます（宿泊ホテル・駅・コインロッカー・集合場所などに便利です）。
			</div>
			<div class="ym-field">
				<label class="ym-label">1. 地点名（必須）</label>
				<input type="text" id="ym-priv-name" class="ym-input" placeholder="例：〇〇ホテル駅前 / 駅構内コインロッカー">
			</div>
			<div class="ym-field">
				<label class="ym-label">2. メモ・用途（任意）</label>
				<input type="text" id="ym-priv-memo" class="ym-input" placeholder="例：15:00チェックイン / 荷物預け先">
			</div>
			<div class="ym-field">
				<label class="ym-label">3. 追加先を選択</label>
				<div class="ym-push-grid-2">
					<button type="button" id="ym-priv-save-cand" class="ym-btn-secondary">候補一覧へ追加</button>
					<button type="button" id="ym-priv-save-tl" class="ym-btn-primary">タイムラインへ直接追加</button>
				</div>
			</div>
		`;

		openModal('しおり専用プライベート地点を登録', body);

		const nameInput = document.getElementById('ym-priv-name');
		if (ymConfig.hasApiKey && typeof google !== 'undefined' && google.maps?.places) {
			const ac = new google.maps.places.Autocomplete(nameInput, {
				fields: ['name', 'formatted_address', 'geometry'],
			});
			ac.addListener('place_changed', () => {
				const place = ac.getPlace();
				if (!place || !place.geometry) return;
				nameInput.dataset.lat = place.geometry.location.lat();
				nameInput.dataset.lng = place.geometry.location.lng();
			});
		}

		const handleSave = (toTimeline) => {
			const pName = (nameInput.value || '').trim();
			if (!pName) {
				alert('地点名を入力してください。');
				return;
			}
			const pMemo = (document.getElementById('ym-priv-memo').value || '').trim();
			const venue = getVenueById(targetPlan.venue_id || state.selectedVenueId);
			const privId = -Math.floor(100000 + Math.random() * 899999);

			const privObj = {
				id: privId,
				place_name: pName,
				business_hours: pMemo,
				category: 'other',
				is_private: true,
				lat: nameInput.dataset.lat ? Number(nameInput.dataset.lat) : venue ? Number(venue.lat) + 0.002 : 35.6812,
				lng: nameInput.dataset.lng ? Number(nameInput.dataset.lng) : venue ? Number(venue.lng) + 0.002 : 139.7671,
			};

			if (!Array.isArray(targetPlan.private_spots)) targetPlan.private_spots = [];
			targetPlan.private_spots.push(privObj);

			if (toTimeline) {
				if (!Array.isArray(targetPlan.items)) targetPlan.items = [];
				targetPlan.items.push({
					item_type: 'spot',
					spot_id: privId,
					day_number: 1,
					target_date: targetPlan.start_date || '',
					time_slot: 'anytime',
					custom_time: '',
					custom_title: pName,
					memo: pMemo,
				});
			} else {
				if (!Array.isArray(targetPlan.candidates)) targetPlan.candidates = [];
				targetPlan.candidates.push({
					spot_id: privId,
					place_name: pName,
					category: 'other',
					is_private: true,
					added_by: state.auth?.username || 'メンバー',
				});
			}

			savePlanExtras(targetPlan);
			if (targetPlan === state.draftPlan) {
				saveLocalJson('ym_draft_plan_v1', state.draftPlan);
			}
			if (typeof onSavedCallback === 'function') {
				onSavedCallback();
			}
		};

		document.getElementById('ym-priv-save-cand').addEventListener('click', () => handleSave(false));
		document.getElementById('ym-priv-save-tl').addEventListener('click', () => handleSave(true));
	}

	function openShioriViewerModal(plan) {
		const isOwner = state.auth && state.auth.username === plan.owner_username;

		const body = `
			<div id="ym-viewer-live-meta" class="ym-meta" style="display:flex; justify-content:space-between; align-items:center;">
				<span>作成者: ${escapeHtml(plan.owner_username)} / 訪問日: ${escapeHtml(plan.start_date || '未設定')}</span>
				<span class="ym-badge ym-badge-ok">自動同期ON</span>
			</div>

			<div class="ym-candidate-box">
				<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
					<strong style="font-size:12.5px; color:var(--ym-ink);">候補ストック一覧（閲覧者も追加提案OK）</strong>
					<button type="button" id="ym-viewer-add-priv" class="ym-mini-btn">＋ 専用地点を候補へ</button>
				</div>
				<div id="ym-viewer-candidates-body"></div>
			</div>

			<div style="font-size:12.5px; font-weight:800; margin:10px 0 6px; color:var(--ym-ink);">確定タイムライン（閲覧専用）</div>
			<div id="ym-viewer-timeline-body"></div>

			<div class="ym-no-print" style="display:flex; gap:8px; margin-top:14px; padding-top:10px; border-top:1px solid var(--ym-border); flex-wrap:wrap;">
				${
					isOwner
						? `<button type="button" id="ym-viewer-switch-edit" class="ym-btn-primary">編集モードへ切り替える</button>`
						: ''
				}
				<button type="button" id="ym-viewer-copy-url" class="ym-btn-secondary">閲覧共有URLをコピー</button>
			</div>
		`;

		openModal(`しおり閲覧：${plan.title}`, body);
		patchPreviewViewerDomIfOpen();

		document.getElementById('ym-viewer-add-priv').addEventListener('click', () => {
			openPrivateSpotModal(state.previewPlan, () => {
				state.previewSnapshotHash = computePlanHash(state.previewPlan);
				updateMapPins();
				openShioriViewerModal(state.previewPlan);
				showSyncToast('専用プライベート地点を候補へ追加しました');
			});
		});

		const editSwitchBtn = document.getElementById('ym-viewer-switch-edit');
		if (editSwitchBtn) {
			editSwitchBtn.addEventListener('click', () => {
				loadPlanIntoEditorByCode(plan.share_code);
			});
		}

		document.getElementById('ym-viewer-copy-url').addEventListener('click', () => {
			const url = `${ymConfig.pageUrl}?shiori=${plan.share_code}`;
			navigator.clipboard?.writeText(url);
			alert(`閲覧専用URLをコピーしました：\n${url}`);
		});
	}

	function patchPreviewViewerDomIfOpen() {
		const candEl = document.getElementById('ym-viewer-candidates-body');
		const tlEl = document.getElementById('ym-viewer-timeline-body');
		const plan = state.previewPlan;
		if (!candEl || !tlEl || !plan) return;

		const cands = plan.candidates || [];
		if (cands.length === 0) {
			candEl.innerHTML = `<div style="font-size:11.5px; color:var(--ym-muted); margin-top:6px;">まだ候補はありません。お店カードの「候補へキープ」や右上のボタンから追加できます。</div>`;
		} else {
			candEl.innerHTML = cands
				.map(
					(c) => `
					<div class="ym-candidate-item">
						<div>
							<strong style="font-size:12.5px;">${escapeHtml(c.place_name)}</strong>
							${c.is_private ? '<span class="ym-badge ym-badge-private" style="margin-left:4px;">専用地点</span>' : ''}
							<div style="font-size:10.5px; color:var(--ym-muted);">提案: ${escapeHtml(c.added_by || 'メンバー')}</div>
						</div>
					</div>`
				)
				.join('');
		}

		const items = plan.items || [];
		if (items.length === 0) {
			tlEl.innerHTML = `<div style="font-size:12px; color:var(--ym-muted);">タイムラインはまだ登録されていません。</div>`;
		} else {
			let prevSpot = null;
			let html = '';
			items.forEach((it, idx) => {
				const isSpot = it.item_type === 'spot';
				const spot = isSpot ? getSpotById(it.spot_id, plan) : null;
				if (isSpot && spot && prevSpot) {
					const dist = calcDistanceMeters(prevSpot.lat, prevSpot.lng, spot.lat, spot.lng);
					if (dist !== null) {
						html += `<div class="ym-tl-distance">↓ 前のスポットから ${escapeHtml(formatWalkLabel(dist))}</div>`;
					}
				}
				if (isSpot && spot) prevSpot = spot;

				html += `
					<div class="ym-tl-item">
						<div style="display:flex; justify-content:space-between; align-items:center;">
							<strong style="font-size:13px;">${idx + 1}. ${escapeHtml(isSpot ? (spot ? spot.place_name : it.custom_title || 'スポット') : it.custom_title)}</strong>
							<span class="ym-badge">${escapeHtml(it.custom_time || TIME_SLOTS[it.time_slot]?.shortLabel || '')}</span>
						</div>
						${spot?.is_private ? '<div style="margin-top:4px;"><span class="ym-badge ym-badge-private">しおり専用プライベート地点</span></div>' : ''}
					</div>
				`;
			});
			tlEl.innerHTML = html;
		}
	}

	function renderShioriBar() {
		const bar = document.getElementById('ym-shiori-bar');
		const container = document.getElementById('ym-app');
		const fabDock = document.getElementById('ym-fab-dock');
		if (!bar || !container) return;

		if (!state.isEditingShiori) {
			bar.style.display = 'none';
			container.classList.remove('has-shiori-bar');
			if (fabDock && !fabDock.dataset.customPos) {
				fabDock.classList.remove('is-shifted-up');
			}
			return;
		}

		bar.style.display = 'block';
		container.classList.add('has-shiori-bar');
		if (fabDock && !fabDock.dataset.customPos) {
			fabDock.classList.add('is-shifted-up');
		}

		const items = state.draftPlan.items || [];
		const cands = state.draftPlan.candidates || [];
		const spotCount = items.filter((i) => i.item_type === 'spot').length;

		bar.innerHTML = `
			<div class="ym-shiori-bar-inner">
				<div>
					<div class="ym-shiori-bar-info">
						編集中しおり：${escapeHtml(state.draftPlan.title || '新規しおり')}（確定 ${spotCount}件 / 候補 ${cands.length}件）
					</div>
					<div class="ym-shiori-bar-sub">
						${state.draftPlan.guest_id ? `ID: ${escapeHtml(state.draftPlan.guest_id)}` : '下書き自動記憶中'}
					</div>
				</div>
				<div class="ym-shiori-bar-actions">
					<button type="button" id="ym-open-shiori-drawer" class="ym-btn-primary">しおりを開く</button>
					<button type="button" id="ym-hide-shiori-bar" class="ym-shiori-bar-close" title="編集バーを閉じる">×</button>
				</div>
			</div>
		`;
		document.getElementById('ym-open-shiori-drawer').addEventListener('click', () => openShioriDrawerModal());
		document.getElementById('ym-hide-shiori-bar').addEventListener('click', () => {
			if (confirm('しおり編集バーを閉じますか？（「＋ 新しく旅のしおりを作る」または「＋ しおりへ追加」からいつでも再開できます）')) {
				state.isEditingShiori = false;
				renderShioriBar();
				refreshAllViews();
			}
		});
	}

	function closeModal() {
		const root = document.getElementById('ym-modal-root');
		if (root) root.innerHTML = '';
	}

	function openModal(title, bodyHtml) {
		const root = document.getElementById('ym-modal-root');
		root.innerHTML = `
			<div class="ym-modal-backdrop" id="ym-modal-backdrop">
				<div class="ym-modal-sheet">
					<div class="ym-modal-head">
						<h3 class="ym-modal-title">${escapeHtml(title)}</h3>
						<button type="button" id="ym-modal-close" class="ym-close-btn">×</button>
					</div>
					<div id="ym-modal-body">${bodyHtml}</div>
				</div>
			</div>
		`;
		document.getElementById('ym-modal-close').addEventListener('click', closeModal);
		document.getElementById('ym-modal-backdrop').addEventListener('click', (e) => {
			if (e.target.id === 'ym-modal-backdrop') closeModal();
		});
	}

	function openShioriDrawerModal() {
		state.isEditingShiori = true;
		renderShioriBar();

		const venueOpts = state.venues
			.map(
				(v) =>
					`<option value="${v.id}" ${Number(v.id) === Number(state.draftPlan.venue_id) ? 'selected' : ''}>${escapeHtml(
						v.name
					)}</option>`
			)
			.join('');

		const body = `
			<div class="ym-no-print">
				<div class="ym-field">
					<label class="ym-label">しおりタイトル</label>
					<input type="text" id="ym-shiori-title" class="ym-input" value="${escapeHtml(state.draftPlan.title)}" placeholder="例：広島初日 遠征しおり">
				</div>
				<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;" class="ym-field">
					<div>
						<label class="ym-label">対象会場</label>
						<select id="ym-shiori-venue" class="ym-select">
							<option value="0">会場を選択</option>
							${venueOpts}
						</select>
					</div>
					<div>
						<label class="ym-label">訪問日（曜日判定用）</label>
						<input type="date" id="ym-shiori-date" class="ym-input" value="${escapeHtml(state.draftPlan.start_date)}">
					</div>
				</div>

				<div class="ym-field">
					<label class="ym-label">予定・地点を追加する</label>
					<div class="ym-tag-grid">
						<button type="button" id="ym-add-private-spot-btn" class="ym-mini-btn is-accent">＋ 専用地点登録（ホテル・駅等）</button>
						<button type="button" id="ym-add-memo-item" class="ym-mini-btn">＋ 自由メモ枠（物販・移動等）</button>
						<button type="button" data-slot-search="before_live" class="ym-mini-btn">開演前の店を探す</button>
						<button type="button" data-slot-search="after_live" class="ym-mini-btn">終演後の店を探す</button>
					</div>
				</div>

				<!-- 候補ストック一覧（キープ枠） -->
				<div class="ym-candidate-box">
					<div style="font-size:12px; font-weight:800; color:var(--ym-ink);">候補ストック一覧（ワンタップでタイムラインへ採用）</div>
					<div id="ym-shiori-candidates-list"></div>
				</div>
			</div>

			<div style="font-size:12px; font-weight:800; color:var(--ym-ink); margin-bottom:6px;">確定タイムライン</div>
			<div id="ym-shiori-timeline"></div>

			<div class="ym-no-print" style="margin-top:14px; padding-top:12px; border-top:1px solid var(--ym-border);">
				<div class="ym-field">
					<label class="ym-label">保存方法を選択</label>
					<div style="display:flex; gap:8px; margin-bottom:8px;">
						<button type="button" id="ym-save-guest-btn" class="ym-btn-secondary" style="flex:1;">仮IDで一時保存（ログイン不要）</button>
						<button type="button" id="ym-toggle-reg-box" class="ym-btn-primary" style="flex:1;">本登録・更新保存する</button>
					</div>
				</div>

				<div id="ym-reg-box" style="display:${state.auth ? 'block' : 'none'}; background:var(--ym-surface-alt); padding:10px; border-radius:6px; border:1px solid var(--ym-border-strong); margin-bottom:10px;">
					<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;" class="ym-field">
						<div>
							<label class="ym-label">ユーザー名（一意）</label>
							<input type="text" id="ym-reg-user" class="ym-input" value="${escapeHtml(state.auth ? state.auth.username : '')}" placeholder="例：えんせい民01">
						</div>
						<div>
							<label class="ym-label">合言葉（4〜16文字）</label>
							<input type="password" id="ym-reg-pass" class="ym-input" value="${escapeHtml(state.auth ? state.auth.password : '')}" placeholder="4〜16文字">
						</div>
					</div>
					<div class="ym-field">
						<label style="font-size:12px; display:flex; align-items:center; gap:6px;">
							<input type="checkbox" id="ym-reg-public" ${Number(state.draftPlan.is_public) === 1 ? 'checked' : ''}>
							公開しおり一覧に載せる（チェックを外すと限定公開・混雑組数集計にのみ匿名反映）
						</label>
					</div>
					<button type="button" id="ym-save-account-btn" class="ym-btn-primary" style="width:100%;">アカウント紐付けして保存</button>
				</div>

				<div style="display:flex; gap:8px; margin-top:10px; flex-wrap:wrap;">
					<button type="button" id="ym-print-pdf-btn" class="ym-mini-btn">印刷・PDF保存</button>
					<button type="button" id="ym-gcal-btn" class="ym-mini-btn">Googleカレンダーに追加</button>
					${
						state.draftPlan.share_code
							? `<button type="button" id="ym-copy-shiori-url" class="ym-mini-btn is-accent">閲覧専用URL・仮IDコピー</button>`
							: ''
					}
					<button type="button" id="ym-reset-draft-btn" class="ym-report-link">新規しおりにリセット</button>
				</div>
			</div>
		`;

		openModal('旅のしおりタイムライン', body);
		renderShioriCandidates();
		renderShioriTimeline();

		document.getElementById('ym-shiori-title').addEventListener('input', (e) => {
			state.draftPlan.title = e.target.value;
			saveLocalJson('ym_draft_plan_v1', state.draftPlan);
			renderShioriBar();
		});
		document.getElementById('ym-shiori-venue').addEventListener('change', (e) => {
			state.draftPlan.venue_id = Number(e.target.value);
			const v = getVenueById(state.draftPlan.venue_id);
			if (v && !state.draftPlan.start_date && (v.event_dates || []).length > 0) {
				state.draftPlan.start_date = v.event_dates[0];
				document.getElementById('ym-shiori-date').value = state.draftPlan.start_date;
			}
			saveLocalJson('ym_draft_plan_v1', state.draftPlan);
			renderShioriTimeline();
		});
		document.getElementById('ym-shiori-date').addEventListener('change', (e) => {
			state.draftPlan.start_date = e.target.value;
			saveLocalJson('ym_draft_plan_v1', state.draftPlan);
			renderShioriTimeline();
		});

		document.getElementById('ym-add-private-spot-btn').addEventListener('click', () => {
			openPrivateSpotModal(state.draftPlan, () => {
				renderShioriBar();
				openShioriDrawerModal();
			});
		});

		document.querySelectorAll('[data-slot-search]').forEach((btn) => {
			btn.addEventListener('click', () => {
				state.selectedTimeSlot = btn.dataset.slotSearch;
				if (state.draftPlan.venue_id > 0) {
					state.selectedVenueId = Number(state.draftPlan.venue_id);
				}
				state.activeTab = 'spots';
				syncChipActiveState();
				closeModal();
				refreshAllViews();
			});
		});

		document.getElementById('ym-add-memo-item').addEventListener('click', () => {
			const memoTitle = prompt('行動メモを入力してください（例：15:00 グッズ列 / 16:30 ホテルチェックイン）');
			if (!memoTitle) return;
			state.draftPlan.items.push({
				item_type: 'memo',
				spot_id: 0,
				day_number: 1,
				target_date: state.draftPlan.start_date || '',
				time_slot: 'anytime',
				custom_time: '',
				custom_title: memoTitle.trim(),
				memo: '',
			});
			saveLocalJson('ym_draft_plan_v1', state.draftPlan);
			renderShioriTimeline();
			renderShioriBar();
		});

		document.getElementById('ym-toggle-reg-box').addEventListener('click', () => {
			const box = document.getElementById('ym-reg-box');
			box.style.display = box.style.display === 'none' ? 'block' : 'none';
		});

		document.getElementById('ym-save-guest-btn').addEventListener('click', () => persistShiori(true));
		document.getElementById('ym-save-account-btn').addEventListener('click', () => persistShiori(false));
		document.getElementById('ym-print-pdf-btn').addEventListener('click', () => window.print());
		document.getElementById('ym-gcal-btn').addEventListener('click', openGoogleCalendarForShiori);

		const copyBtn = document.getElementById('ym-copy-shiori-url');
		if (copyBtn) {
			copyBtn.addEventListener('click', () => {
				const url = `${ymConfig.pageUrl}?shiori=${state.draftPlan.share_code}`;
				const text = `【旅のしおり閲覧URL（リアルタイム同期）】\n${url}${
					state.draftPlan.guest_id ? `\n仮ID: ${state.draftPlan.guest_id}` : ''
				}`;
				navigator.clipboard?.writeText(text);
				alert(`閲覧専用URLをコピーしました！仲間に送ると自動で最新変更が同期されます：\n\n${text}`);
			});
		}

		document.getElementById('ym-reset-draft-btn').addEventListener('click', () => {
			if (!confirm('現在の編集内容をクリアして新しいしおりにしますか？')) return;
			state.draftPlan = {
				share_code: '',
				guest_id: '',
				is_guest: 1,
				venue_id: 0,
				title: '',
				start_date: '',
				days_count: 1,
				is_public: 0,
				note: '',
				items: [],
				candidates: [],
				private_spots: [],
			};
			saveLocalJson('ym_draft_plan_v1', state.draftPlan);
			closeModal();
			refreshAllViews();
		});
	}

	function renderShioriCandidates() {
		const box = document.getElementById('ym-shiori-candidates-list');
		if (!box) return;
		const cands = state.draftPlan.candidates || [];
		if (cands.length === 0) {
			box.innerHTML = `<div style="font-size:11.5px; color:var(--ym-muted); margin-top:6px;">候補はまだありません。一覧の「候補へキープ」や上の「＋ 専用地点登録」から追加できます。</div>`;
			return;
		}
		box.innerHTML = cands
			.map(
				(c, idx) => `
				<div class="ym-candidate-item">
					<div>
						<strong style="font-size:12.5px;">${escapeHtml(c.place_name)}</strong>
						${c.is_private ? '<span class="ym-badge ym-badge-private" style="margin-left:4px;">専用地点</span>' : ''}
						<div style="font-size:10.5px; color:var(--ym-muted);">追加: ${escapeHtml(c.added_by || 'メンバー')}</div>
					</div>
					<div style="display:flex; gap:4px; flex-shrink:0;">
						<button type="button" class="ym-mini-btn is-accent" data-promote-cand="${idx}">タイムラインへ</button>
						<button type="button" class="ym-mini-btn" data-remove-cand="${idx}">外す</button>
					</div>
				</div>`
			)
			.join('');

		box.querySelectorAll('[data-promote-cand]').forEach((btn) => {
			btn.addEventListener('click', () => {
				const i = Number(btn.dataset.promoteCand);
				const picked = state.draftPlan.candidates[i];
				if (!picked) return;
				const spot = getSpotById(picked.spot_id, state.draftPlan);
				state.draftPlan.items.push({
					item_type: 'spot',
					spot_id: Number(picked.spot_id),
					day_number: 1,
					target_date: state.draftPlan.start_date || '',
					time_slot: spot?.time_slot || 'anytime',
					custom_time: '',
					custom_title: picked.place_name,
					memo: '',
				});
				state.draftPlan.candidates.splice(i, 1);
				saveLocalJson('ym_draft_plan_v1', state.draftPlan);
				savePlanExtras(state.draftPlan);
				renderShioriCandidates();
				renderShioriTimeline();
				renderShioriBar();
			});
		});

		box.querySelectorAll('[data-remove-cand]').forEach((btn) => {
			btn.addEventListener('click', () => {
				state.draftPlan.candidates.splice(Number(btn.dataset.removeCand), 1);
				saveLocalJson('ym_draft_plan_v1', state.draftPlan);
				savePlanExtras(state.draftPlan);
				renderShioriCandidates();
				renderShioriBar();
			});
		});
	}

	function renderShioriTimeline() {
		const container = document.getElementById('ym-shiori-timeline');
		if (!container) return;
		const venue = getVenueById(state.draftPlan.venue_id);
		const items = state.draftPlan.items || [];

		let html = '';
		if (venue) {
			html += `
				<div class="ym-tl-live-block">
					ライブ基準時間：${escapeHtml(venue.name)}（開場 ${escapeHtml(venue.open_time || '17:00')} / 開演 ${escapeHtml(
				venue.start_time || '18:00'
			)} / 終演目安 ${escapeHtml(venue.end_time || '20:30')}）
				</div>
			`;
		}

		if (items.length === 0) {
			html += `<div style="font-size:12px; color:var(--ym-muted); padding:12px 0;">まだ予定が入っていません。一覧から「＋ しおりへ追加」または候補ストックから採用してください。</div>`;
		} else {
			let prevSpot = null;
			items.forEach((it, idx) => {
				const isSpot = it.item_type === 'spot';
				const spot = isSpot ? getSpotById(it.spot_id, state.draftPlan) : null;

				if (isSpot && spot && prevSpot) {
					const dist = calcDistanceMeters(prevSpot.lat, prevSpot.lng, spot.lat, spot.lng);
					if (dist !== null) {
						html += `<div class="ym-tl-distance">↓ 前のスポットから ${escapeHtml(formatWalkLabel(dist))}</div>`;
					}
				}
				if (isSpot && spot) {
					prevSpot = spot;
				}

				const hoursEval = isSpot && spot ? evaluateBusinessHours(spot, state.draftPlan.start_date, it.custom_time) : null;
				let alertHtml = '';
				if (hoursEval) {
					if (hoursEval.status === 'closed') {
						alertHtml = `<div class="ym-alert-closed" style="margin-top:4px;">${escapeHtml(hoursEval.label)}</div>`;
					} else if (hoursEval.status === 'closing_soon') {
						alertHtml = `<div class="ym-alert-soon" style="margin-top:4px;">${escapeHtml(hoursEval.label)}</div>`;
					}
				}

				let crowdHtml = '';
				if (isSpot && spot && !spot.is_private && spot.crowd_stats && Array.isArray(spot.crowd_stats.slots)) {
					const matched = spot.crowd_stats.slots.find(
						(sl) => sl.date === state.draftPlan.start_date && sl.time_slot === it.time_slot
					);
					const groups = matched ? Number(matched.groups) : Number(spot.crowd_stats.total_groups || 0);
					crowdHtml = `<span class="ym-badge ym-badge-crowd">同日・同時間帯 ${groups}組が予定中</span>`;
				}

				html += `
					<div class="ym-tl-item">
						<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
							<strong style="font-size:13px; color:var(--ym-ink);">
								${idx + 1}. ${escapeHtml(isSpot ? (spot ? spot.place_name : it.custom_title || '削除済みスポット') : it.custom_title)}
								${spot?.is_private ? '<span class="ym-badge ym-badge-private" style="margin-left:4px;">専用地点</span>' : ''}
							</strong>
							<div class="ym-no-print" style="display:flex; gap:4px;">
								<button type="button" class="ym-mini-btn" data-move-up="${idx}">↑</button>
								<button type="button" class="ym-mini-btn" data-move-down="${idx}">↓</button>
								<button type="button" class="ym-mini-btn" data-del-item="${idx}">削除</button>
							</div>
						</div>
						<div style="display:flex; gap:6px; align-items:center; margin-top:6px; flex-wrap:wrap;" class="ym-no-print">
							<input type="time" class="ym-input" style="width:110px; padding:4px 6px;" value="${escapeHtml(it.custom_time || '')}" data-item-time="${idx}">
							<select class="ym-select" style="width:155px; height:30px; font-size:12px;" data-item-slot="${idx}">
								${Object.entries(TIME_SLOTS)
									.map(([k, obj]) => `<option value="${k}" ${it.time_slot === k ? 'selected' : ''}>${escapeHtml(obj.label)}</option>`)
									.join('')}
							</select>
							${crowdHtml}
						</div>
						${alertHtml}
					</div>
				`;
			});
		}

		container.innerHTML = html;

		container.querySelectorAll('[data-move-up]').forEach((btn) => {
			btn.addEventListener('click', () => {
				const i = Number(btn.dataset.moveUp);
				if (i <= 0) return;
				const arr = state.draftPlan.items;
				[arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
				saveLocalJson('ym_draft_plan_v1', state.draftPlan);
				renderShioriTimeline();
			});
		});
		container.querySelectorAll('[data-move-down]').forEach((btn) => {
			btn.addEventListener('click', () => {
				const i = Number(btn.dataset.moveDown);
				const arr = state.draftPlan.items;
				if (i >= arr.length - 1) return;
				[arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
				saveLocalJson('ym_draft_plan_v1', state.draftPlan);
				renderShioriTimeline();
			});
		});
		container.querySelectorAll('[data-del-item]').forEach((btn) => {
			btn.addEventListener('click', () => {
				state.draftPlan.items.splice(Number(btn.dataset.delItem), 1);
				saveLocalJson('ym_draft_plan_v1', state.draftPlan);
				renderShioriTimeline();
				renderShioriBar();
			});
		});
		container.querySelectorAll('[data-item-time]').forEach((inp) => {
			inp.addEventListener('change', (e) => {
				state.draftPlan.items[Number(inp.dataset.itemTime)].custom_time = e.target.value;
				saveLocalJson('ym_draft_plan_v1', state.draftPlan);
				renderShioriTimeline();
			});
		});
		container.querySelectorAll('[data-item-slot]').forEach((sel) => {
			sel.addEventListener('change', (e) => {
				state.draftPlan.items[Number(sel.dataset.itemSlot)].time_slot = e.target.value;
				saveLocalJson('ym_draft_plan_v1', state.draftPlan);
				renderShioriTimeline();
				renderShioriBar();
			});
		});
	}

	async function persistShiori(isGuest) {
		const title = (document.getElementById('ym-shiori-title').value || '').trim() || '遠征しおり';
		const venueId = Number(document.getElementById('ym-shiori-venue').value || 0);
		const startDate = document.getElementById('ym-shiori-date').value || '';
		const username = (document.getElementById('ym-reg-user')?.value || '').trim();
		const password = (document.getElementById('ym-reg-pass')?.value || '').trim();
		const isPublic = document.getElementById('ym-reg-public')?.checked ? 1 : 0;

		const items = (state.draftPlan.items || []).map((it) => {
			const sp = it.item_type === 'spot' ? getSpotById(it.spot_id, state.draftPlan) : null;
			return {
				...it,
				target_date: startDate,
				custom_title: it.custom_title || (sp ? sp.place_name : ''),
			};
		});

		try {
			const res = await apiRequest('shiori', {
				method: 'POST',
				body: JSON.stringify({
					share_code: state.draftPlan.share_code || '',
					is_guest: isGuest ? 1 : 0,
					username,
					password,
					title,
					venue_id: venueId,
					start_date: startDate,
					days_count: 1,
					is_public: isPublic,
					items,
					extra: {
						candidates: state.draftPlan.candidates || [],
						private_spots: state.draftPlan.private_spots || [],
					},
				}),
			});

			if (res.payload) applyPayload(res.payload);
			if (res.plan) {
				state.draftPlan = hydratePlanExtras(res.plan);
				state.isEditingShiori = true;
				saveLocalJson('ym_draft_plan_v1', state.draftPlan);
				savePlanExtras(state.draftPlan);
			}
			if (!isGuest && username && password) {
				state.auth = { username, password };
				saveLocalJson('ym_auth_v1', state.auth);
			}

			refreshAllViews();
			openShioriDrawerModal();

			if (isGuest && res.plan) {
				alert(
					`仮保存しました！\n仮ID: ${res.plan.guest_id}\n\nこのブラウザでは自動記憶されますが、別端末や万が一に備えて画面のスクショ保存をおすすめします。`
				);
			} else {
				alert('しおりを保存しました！');
			}
		} catch (e) {
			alert(e.message);
		}
	}

	function openGoogleCalendarForShiori() {
		const title = encodeURIComponent(state.draftPlan.title || 'ずとまよ遠征しおり');
		const dateRaw = (state.draftPlan.start_date || ymConfig.serverToday || '2027-01-15').replace(/-/g, '');
		const lines = (state.draftPlan.items || []).map((it, idx) => {
			const name = it.item_type === 'spot' ? getSpotById(it.spot_id, state.draftPlan)?.place_name || it.custom_title || '店舗' : it.custom_title;
			return `${idx + 1}. ${it.custom_time ? it.custom_time + ' ' : ''}${name}`;
		});
		const details = encodeURIComponent(lines.join('\n') + `\n\nしおりURL: ${ymConfig.pageUrl}?shiori=${state.draftPlan.share_code || ''}`);
		const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dateRaw}/${dateRaw}&details=${details}`;
		window.open(url, '_blank', 'noopener');
	}

	/**
	 * お助け募集モーダル（基本入力＋任意の折りたたみ付帯条件をDB extra_jsonへ構造化保存）
	 */
	function openNewQuestionModal(prefillTitle = '') {
		const defaultVenueId = Number(state.selectedVenueId) || Number(state.venues[0]?.id || 0);
		const venueOpts = state.venues
			.map(
				(v) =>
					`<option value="${v.id}" ${Number(v.id) === defaultVenueId ? 'selected' : ''}>${escapeHtml(
						v.name
					)}</option>`
			)
			.join('');

		const catBtns = Object.entries(CATEGORIES)
			.map(([k, obj], idx) => `<button type="button" class="ym-push-btn ${idx === 0 ? 'selected' : ''}" data-q-cat="${k}">${escapeHtml(obj.shortLabel)}</button>`)
			.join('');

		const timeBtns = Object.entries(TIME_SLOTS)
			.map(([k, obj], idx) => `<button type="button" class="ym-push-btn ${idx === 0 ? 'selected' : ''}" data-q-time="${k}">${escapeHtml(obj.shortLabel)}</button>`)
			.join('');

		const partyBtns = Object.entries(PARTY_SIZES)
			.map(([k, v], idx) => `<button type="button" class="ym-push-btn ${idx === 0 ? 'selected' : ''}" data-q-party="${k}">${escapeHtml(v)}</button>`)
			.join('');

		const transportBtns = Object.entries(TRANSPORTS)
			.map(([k, v], idx) => `<button type="button" class="ym-push-btn ${idx === 0 ? 'selected' : ''}" data-q-transport="${k}">${escapeHtml(v)}</button>`)
			.join('');

		const body = `
			<div id="ym-q-similar-box" class="ym-suggest-box" style="display:none;"></div>
			<div class="ym-field">
				<label class="ym-label">1. 対象会場</label>
				<select id="ym-q-venue" class="ym-select">${venueOpts}</select>
			</div>
			<div class="ym-field">
				<label class="ym-label">2. ジャンル（タップで選択）</label>
				<div class="ym-push-grid-3" id="ym-q-cat-group">${catBtns}</div>
			</div>
			<div class="ym-field">
				<label class="ym-label">3. 希望時間帯（タップで選択）</label>
				<div class="ym-push-grid-2" id="ym-q-time-group">${timeBtns}</div>
			</div>
			<div class="ym-field">
				<label class="ym-label">4. 同行人数・移動手段</label>
				<div class="ym-push-grid-3" id="ym-q-party-group" style="margin-bottom:6px;">${partyBtns}</div>
				<div class="ym-push-grid-2" id="ym-q-transport-group">${transportBtns}</div>
			</div>
			<div class="ym-field">
				<label style="font-size:12px; display:flex; align-items:center; gap:6px; color:#b91c1c; font-weight:700;">
					<input type="checkbox" id="ym-q-urgent"> 🚨 当日急募（現地で今すぐ探している場合）
				</label>
			</div>
			<div class="ym-field">
				<label class="ym-label">5. 募集タイトル（必須・60字以内）</label>
				<input type="text" id="ym-q-title" class="ym-input" maxlength="60" value="${escapeHtml(prefillTitle)}" placeholder="例：終演後に1人で入れるあっさり系ラーメンありますか？">
			</div>
			<div class="ym-field">
				<label class="ym-label">6. 詳しい希望・条件（必須・140字以内）</label>
				<textarea id="ym-q-body" class="ym-textarea" rows="3" maxlength="140" placeholder="例：21時過ぎに入店できて、駅まで徒歩で戻れるお店だと助かります！"></textarea>
			</div>

			<!-- 折りたたみ式：任意の付帯条件（X共有テキストには入れず、URLを踏んだサイト内に表示） -->
			<div class="ym-field">
				<button type="button" id="ym-q-extra-toggle" class="ym-collapsible-trigger">
					<span>＋ 予算・支払い方法・こだわり条件を追加（任意）</span>
					<span id="ym-q-extra-arrow">▼</span>
				</button>
				<div id="ym-q-extra-panel" class="ym-collapsible-panel" style="display:none;">
					<div style="font-size:11px; color:var(--ym-muted); margin-bottom:8px;">
						※ここで選んだ条件はX共有文には載せず、URLを開いたページ内にバッジ表示されます（回答のハードルを下げつつ希望を伝えられます）。
					</div>
					<div class="ym-label">予算の目安（任意・1つ選択）</div>
					<div class="ym-tag-grid" id="ym-q-budget-chips" style="margin-bottom:8px;">
						${QUESTION_BUDGET_CHIPS.map((b) => `<span class="ym-tag-check" data-q-budget="${escapeHtml(b)}">${escapeHtml(b)}</span>`).join('')}
					</div>
					<div class="ym-label">支払い・設備・過ごし方（複数選択可）</div>
					<div class="ym-tag-grid" id="ym-q-extra-chips">
						${QUESTION_EXTRA_CHIPS.map((c) => `<span class="ym-tag-check" data-q-extra="${escapeHtml(c)}">${escapeHtml(c)}</span>`).join('')}
					</div>
				</div>
			</div>

			<div class="ym-field">
				<label class="ym-label">7. ニックネーム（任意）</label>
				<input type="text" id="ym-q-nick" class="ym-input" value="${escapeHtml(state.auth ? state.auth.username : '')}" placeholder="未入力時は「名無しの遠征民」">
			</div>
			<button type="button" id="ym-q-submit" class="ym-btn-primary" style="width:100%;">お助け募集を投稿する</button>
		`;

		openModal('お助け募集を出す', body);

		let selCat = 'ramen';
		let selTime = 'before_live';
		let selParty = 'solo';
		let selTransport = 'walk';
		let selBudget = '';
		const selExtras = new Set();

		const bindPushGroup = (groupId, attr, setter) => {
			document.querySelectorAll(`#${groupId} .ym-push-btn`).forEach((btn) => {
				btn.addEventListener('click', () => {
					document.querySelectorAll(`#${groupId} .ym-push-btn`).forEach((b) => b.classList.remove('selected'));
					btn.classList.add('selected');
					setter(btn.dataset[attr]);
				});
			});
		};

		bindPushGroup('ym-q-cat-group', 'qCat', (v) => (selCat = v));
		bindPushGroup('ym-q-time-group', 'qTime', (v) => (selTime = v));
		bindPushGroup('ym-q-party-group', 'qParty', (v) => (selParty = v));
		bindPushGroup('ym-q-transport-group', 'qTransport', (v) => (selTransport = v));

		const extraToggle = document.getElementById('ym-q-extra-toggle');
		const extraPanel = document.getElementById('ym-q-extra-panel');
		const extraArrow = document.getElementById('ym-q-extra-arrow');
		extraToggle.addEventListener('click', () => {
			const isOpen = extraPanel.style.display !== 'none';
			extraPanel.style.display = isOpen ? 'none' : 'block';
			extraArrow.textContent = isOpen ? '▼' : '▲';
		});

		document.querySelectorAll('#ym-q-budget-chips .ym-tag-check').forEach((el) => {
			el.addEventListener('click', () => {
				const val = el.dataset.qBudget;
				if (selBudget === val) {
					selBudget = '';
					el.classList.remove('is-selected');
				} else {
					selBudget = val;
					document.querySelectorAll('#ym-q-budget-chips .ym-tag-check').forEach((x) => x.classList.remove('is-selected'));
					el.classList.add('is-selected');
				}
			});
		});

		document.querySelectorAll('#ym-q-extra-chips .ym-tag-check').forEach((el) => {
			el.addEventListener('click', () => {
				const val = el.dataset.qExtra;
				if (selExtras.has(val)) {
					selExtras.delete(val);
					el.classList.remove('is-selected');
				} else {
					selExtras.add(val);
					el.classList.add('is-selected');
				}
			});
		});

		const checkSimilar = () => {
			const vid = Number(document.getElementById('ym-q-venue').value);
			const kw = (document.getElementById('ym-q-title').value || '').trim();
			const box = document.getElementById('ym-q-similar-box');
			if (!kw || kw.length < 2) {
				box.style.display = 'none';
				return;
			}
			const matches = state.questions.filter(
				(q) => Number(q.venue_id) === vid && (q.title.includes(kw) || q.body.includes(kw))
			);
			if (matches.length > 0) {
				box.style.display = 'block';
				box.innerHTML = `<strong>もしかして同じ質問がありますか？</strong><br>${matches
					.slice(0, 2)
					.map((m) => `・${escapeHtml(m.title)}（回答 ${getAnswersForQuestion(m.id).length}件）`)
					.join('<br>')}`;
			} else {
				box.style.display = 'none';
			}
		};

		document.getElementById('ym-q-title').addEventListener('input', checkSimilar);
		document.getElementById('ym-q-venue').addEventListener('change', checkSimilar);
		if (prefillTitle) {
			checkSimilar();
		}

		document.getElementById('ym-q-submit').addEventListener('click', async () => {
			const extraPayload = {};
			if (selBudget) extraPayload.budget = selBudget;
			if (selExtras.size > 0) extraPayload.conditions = Array.from(selExtras);

			const postData = {
				venue_id: Number(document.getElementById('ym-q-venue').value),
				category: selCat,
				time_slot: selTime,
				party_size: selParty,
				transport: selTransport,
				is_urgent: document.getElementById('ym-q-urgent').checked ? 1 : 0,
				title: document.getElementById('ym-q-title').value,
				body: document.getElementById('ym-q-body').value,
				extra: extraPayload,
				nickname: document.getElementById('ym-q-nick').value,
				auth_username: state.auth?.username || '',
				auth_password: state.auth?.password || '',
			};

			try {
				const res = await apiRequest('questions', {
					method: 'POST',
					body: JSON.stringify(postData),
				});
				if (res.question_id) {
					state.localQuestionIds.push(Number(res.question_id));
					saveLocalJson('ym_my_qids_v1', state.localQuestionIds);
					state.highlightQuestionId = Number(res.question_id);
				}
				applyPayload(res.payload);
				state.activeTab = 'questions';
				refreshAllViews();

				const createdQ =
					state.questions.find((q) => Number(q.id) === Number(res.question_id)) || {
						id: res.question_id || 0,
						...postData,
					};
				openQuestionPostedShareModal(createdQ);
			} catch (e) {
				alert(e.message);
			}
		});
	}

	async function toggleQuestionClose(questionId, isCurrentlyClosed) {
		try {
			const res = await apiRequest(`questions/${questionId}/close`, {
				method: 'POST',
				body: JSON.stringify({
					reopen: isCurrentlyClosed ? 1 : 0,
					is_creator_local: state.localQuestionIds.includes(questionId) ? 1 : 0,
					auth_username: state.auth?.username || '',
					auth_password: state.auth?.password || '',
				}),
			});
			applyPayload(res.payload);
			refreshAllViews();
		} catch (e) {
			alert(e.message);
		}
	}

	/**
	 * 助っ人回答＆おすすめ地点登録モーダル：
	 * 助っ人回答時は「店名・おすすめ理由・ニックネーム」の最短3入力を初期表示し、
	 * 細かい補足は折りたたみ式で任意追加。tagsとextra_jsonへ構造化保存して店舗側にも自動統合。
	 */
	function openSpotFormModal(questionId = 0) {
		const isAnswer = questionId > 0;
		const question = isAnswer ? state.questions.find((q) => Number(q.id) === questionId) : null;
		const defaultVenueId = question ? Number(question.venue_id) : Number(state.selectedVenueId) || Number(state.venues[0]?.id || 0);
		let selCat = question ? question.category : 'ramen';
		let selTime = question ? question.time_slot : 'before_live';

		const venueOpts = state.venues
			.map((v) => `<option value="${v.id}" ${Number(v.id) === defaultVenueId ? 'selected' : ''}>${escapeHtml(v.name)}</option>`)
			.join('');

		const catBtns = Object.entries(CATEGORIES)
			.map(
				([k, obj]) =>
					`<button type="button" class="ym-push-btn ${selCat === k ? 'selected' : ''}" data-s-cat="${k}">${escapeHtml(
						obj.shortLabel
					)}</button>`
			)
			.join('');

		const timeBtns = Object.entries(TIME_SLOTS)
			.map(
				([k, obj]) =>
					`<button type="button" class="ym-push-btn ${selTime === k ? 'selected' : ''}" data-s-time="${k}">${escapeHtml(
						obj.shortLabel
					)}</button>`
			)
			.join('');

		const questionPreviewHtml = question
			? (() => {
					const qExtras = getQuestionExtraBadges(question);
					return `
						<div class="ym-suggest-box">
							<div style="font-weight:800; color:var(--ym-ink); margin-bottom:4px;">回答対象の募集：「${escapeHtml(question.title)}」</div>
							<div style="font-size:12px;">${escapeHtml(question.body)}</div>
							${
								qExtras.length > 0
									? `<div style="margin-top:6px; display:flex; flex-wrap:wrap; gap:4px;">
										${qExtras.map((ex) => `<span class="ym-badge ym-badge-extra">質問者の希望: ${escapeHtml(ex)}</span>`).join('')}
									   </div>`
									: ''
							}
						</div>
					`;
			  })()
			: '';

		const body = `
			${questionPreviewHtml}

			<div class="ym-field">
				<label class="ym-label">登録済みのお店から選んで${isAnswer ? '回答' : '追記'}（キーワード検索可・任意）</label>
				<input type="text" id="ym-existing-search" class="ym-input" placeholder="店名や「あっさり」「電源」などで候補を検索...">
				<div id="ym-existing-candidates" style="margin-top:6px; display:flex; flex-wrap:wrap; gap:6px;"></div>
			</div>

			<input type="hidden" id="ym-selected-existing-id" value="0">

			<div id="ym-s-base-classification" style="display:${isAnswer ? 'none' : 'block'};">
				<div class="ym-field">
					<label class="ym-label">最寄り会場</label>
					<select id="ym-s-venue" class="ym-select">${venueOpts}</select>
				</div>
				<div class="ym-field">
					<label class="ym-label">カテゴリー（タップで選択）</label>
					<div class="ym-push-grid-3" id="ym-s-cat-group">${catBtns}</div>
				</div>
				<div class="ym-field">
					<label class="ym-label">おすすめ時間帯（タップで選択）</label>
					<div class="ym-push-grid-2" id="ym-s-time-group">${timeBtns}</div>
				</div>
			</div>

			<div class="ym-field">
				<label class="ym-label">1. お店の名前（必須）</label>
				<input type="text" id="ym-s-name" class="ym-input" placeholder="例：〇〇ラーメン 駅前店">
			</div>
			<div class="ym-field">
				<label class="ym-label">2. おすすめ理由・一言メモ（必須・140字以内）</label>
				<textarea id="ym-s-comment" class="ym-textarea" rows="3" maxlength="140" placeholder="例：終演後でも22時半ラストオーダーで入れます！"></textarea>
			</div>
			<div class="ym-field">
				<label class="ym-label">3. ニックネーム（任意）</label>
				<input type="text" id="ym-s-nick" class="ym-input" value="${escapeHtml(state.auth ? state.auth.username : '')}" placeholder="未入力時はランダム仮名が付きます">
			</div>

			<!-- 折りたたみ式：回答者・登録者向けの任意リッチ補足 -->
			<div class="ym-field">
				<button type="button" id="ym-s-extra-toggle" class="ym-collapsible-trigger">
					<span>＋ 予算・支払い・営業時間など細かい補足を追加する（任意）</span>
					<span id="ym-s-extra-arrow">▼</span>
				</button>
				<div id="ym-s-extra-panel" class="ym-collapsible-panel" style="display:none;">
					<div style="font-size:11px; color:var(--ym-muted); margin-bottom:8px;">
						※入力いただいた補足は、回答欄に表示されると同時にお店の基本情報としても自動蓄積されます。
					</div>
					<div class="ym-field">
						<label class="ym-label">価格帯・予算の目安（任意・1つ選択）</label>
						<div class="ym-tag-grid" id="ym-s-budget-tags">
							${ANSWER_BUDGET_CHIPS.map(
								(b) => `<span class="ym-tag-check" data-s-budget-tag="${b.tag}" data-s-budget-label="${escapeHtml(b.label)}">${escapeHtml(b.label)}</span>`
							).join('')}
						</div>
					</div>
					<div class="ym-field">
						<label class="ym-label">支払い方法・特徴タグ（複数選択可）</label>
						<div class="ym-tag-grid" id="ym-s-tags">
							${ANSWER_EXTRA_CHIPS.map(
								(t) => `<span class="ym-tag-check" data-tag="${t.tag}" data-tag-label="${escapeHtml(t.label)}">${escapeHtml(t.label)}</span>`
							).join('')}
						</div>
					</div>
					<div class="ym-field" style="margin-bottom:0;">
						<label class="ym-label">営業時間・定休日メモ（任意）</label>
						<input type="text" id="ym-s-hours" class="ym-input" placeholder="例：11:30〜14:30 / 17:30〜22:00（水曜定休）">
					</div>
				</div>
			</div>

			<button type="button" id="ym-s-submit" class="ym-btn-primary" style="width:100%;">
				${isAnswer ? '助っ人回答を投稿する' : 'おすすめ地点を登録する'}
			</button>
		`;

		openModal(isAnswer ? '助っ人としてお店を教える' : 'おすすめ地点を登録する', body);

		const sExtraToggle = document.getElementById('ym-s-extra-toggle');
		const sExtraPanel = document.getElementById('ym-s-extra-panel');
		const sExtraArrow = document.getElementById('ym-s-extra-arrow');
		sExtraToggle.addEventListener('click', () => {
			const isOpen = sExtraPanel.style.display !== 'none';
			sExtraPanel.style.display = isOpen ? 'none' : 'block';
			sExtraArrow.textContent = isOpen ? '▼' : '▲';
		});

		document.querySelectorAll('#ym-s-cat-group .ym-push-btn').forEach((btn) => {
			btn.addEventListener('click', () => {
				document.querySelectorAll('#ym-s-cat-group .ym-push-btn').forEach((b) => b.classList.remove('selected'));
				btn.classList.add('selected');
				selCat = btn.dataset.sCat;
			});
		});

		document.querySelectorAll('#ym-s-time-group .ym-push-btn').forEach((btn) => {
			btn.addEventListener('click', () => {
				document.querySelectorAll('#ym-s-time-group .ym-push-btn').forEach((b) => b.classList.remove('selected'));
				btn.classList.add('selected');
				selTime = btn.dataset.sTime;
			});
		});

		let selectedBudgetTag = '';
		let selectedBudgetLabel = '';
		document.querySelectorAll('#ym-s-budget-tags .ym-tag-check').forEach((el) => {
			el.addEventListener('click', () => {
				const t = el.dataset.sBudgetTag;
				if (selectedBudgetTag === t) {
					selectedBudgetTag = '';
					selectedBudgetLabel = '';
					el.classList.remove('is-selected');
				} else {
					selectedBudgetTag = t;
					selectedBudgetLabel = el.dataset.sBudgetLabel;
					document.querySelectorAll('#ym-s-budget-tags .ym-tag-check').forEach((x) => x.classList.remove('is-selected'));
					el.classList.add('is-selected');
				}
			});
		});

		const selectedTags = new Map();
		document.querySelectorAll('#ym-s-tags .ym-tag-check').forEach((el) => {
			el.addEventListener('click', () => {
				const t = el.dataset.tag;
				const lbl = el.dataset.tagLabel;
				if (selectedTags.has(t)) {
					selectedTags.delete(t);
					el.classList.remove('is-selected');
				} else {
					selectedTags.set(t, lbl);
					el.classList.add('is-selected');
				}
			});
		});

		const renderCandidates = () => {
			const vid = Number(document.getElementById('ym-s-venue').value);
			const kw = (document.getElementById('ym-existing-search').value || '').trim().toLowerCase();
			const box = document.getElementById('ym-existing-candidates');
			const matches = state.spots
				.filter((s) => Number(s.venue_id) === vid)
				.filter((s) => {
					if (!kw) return true;
					const repText = (s.reports || []).map((r) => r.comment).join(' ');
					return `${s.place_name} ${s.comment} ${repText}`.toLowerCase().includes(kw);
				})
				.slice(0, 6);

			if (matches.length === 0) {
				box.innerHTML = `<span style="font-size:11px; color:var(--ym-muted);">該当する登録済み店舗はありません（新規登録できます）</span>`;
				return;
			}
			box.innerHTML = matches
				.map(
					(m) =>
						`<button type="button" class="ym-mini-btn is-accent" data-pick-existing="${m.id}">${escapeHtml(m.place_name)}</button>`
				)
				.join('');

			box.querySelectorAll('[data-pick-existing]').forEach((btn) => {
				btn.addEventListener('click', () => {
					const picked = getSpotById(Number(btn.dataset.pickExisting));
					if (!picked) return;
					document.getElementById('ym-selected-existing-id').value = picked.id;
					document.getElementById('ym-s-name').value = picked.place_name;
					document.getElementById('ym-s-hours').value = picked.business_hours || '';
					selCat = picked.category;
					document.querySelectorAll('#ym-s-cat-group .ym-push-btn').forEach((b) => {
						b.classList.toggle('selected', b.dataset.sCat === selCat);
					});
				});
			});
		};

		renderCandidates();
		document.getElementById('ym-existing-search').addEventListener('input', renderCandidates);
		document.getElementById('ym-s-venue').addEventListener('change', renderCandidates);

		if (ymConfig.hasApiKey && typeof google !== 'undefined' && google.maps?.places) {
			const nameInput = document.getElementById('ym-s-name');
			const ac = new google.maps.places.Autocomplete(nameInput, {
				fields: ['place_id', 'name', 'formatted_address', 'geometry', 'opening_hours'],
			});
			ac.addListener('place_changed', () => {
				const place = ac.getPlace();
				if (!place || !place.geometry) return;
				nameInput.dataset.placeId = place.place_id || '';
				nameInput.dataset.address = place.formatted_address || '';
				nameInput.dataset.lat = place.geometry.location.lat();
				nameInput.dataset.lng = place.geometry.location.lng();
				if (place.opening_hours && Array.isArray(place.opening_hours.weekday_text)) {
					document.getElementById('ym-s-hours').value = place.opening_hours.weekday_text.join(' / ');
				}
			});
		}

		document.getElementById('ym-s-submit').addEventListener('click', async () => {
			const venueId = Number(document.getElementById('ym-s-venue').value);
			const venue = getVenueById(venueId);
			const nameInput = document.getElementById('ym-s-name');
			const rawNick = (document.getElementById('ym-s-nick').value || '').trim();
			const fallbackNick = isAnswer
				? RANDOM_HELPER_NAMES[Math.floor(Math.random() * RANDOM_HELPER_NAMES.length)]
				: '名無しの遠征民';

			const finalTags = Array.from(selectedTags.keys());
			if (selectedBudgetTag) finalTags.push(selectedBudgetTag);

			const extraPayload = {};
			if (selectedBudgetLabel) extraPayload.budget = selectedBudgetLabel;
			if (selectedTags.size > 0) extraPayload.supplements = Array.from(selectedTags.values());

			const lat = nameInput.dataset.lat
				? Number(nameInput.dataset.lat)
				: venue
				? Number(venue.lat) + (Math.random() - 0.5) * 0.008
				: 35.6812;
			const lng = nameInput.dataset.lng
				? Number(nameInput.dataset.lng)
				: venue
				? Number(venue.lng) + (Math.random() - 0.5) * 0.008
				: 139.7671;

			try {
				const res = await apiRequest('spots', {
					method: 'POST',
					body: JSON.stringify({
						existing_spot_id: Number(document.getElementById('ym-selected-existing-id').value || 0),
						venue_id: venueId,
						question_id: questionId,
						spot_type: isAnswer ? 'local_rec' : 'yorimichi',
						category: selCat,
						time_slot: selTime,
						tags: finalTags,
						extra: extraPayload,
						place_name: nameInput.value,
						address: nameInput.dataset.address || '',
						business_hours: document.getElementById('ym-s-hours').value,
						google_place_id: nameInput.dataset.placeId || '',
						lat,
						lng,
						comment: document.getElementById('ym-s-comment').value,
						nickname: rawNick || fallbackNick,
						auth_username: state.auth?.username || '',
						auth_password: state.auth?.password || '',
					}),
				});

				applyPayload(res.payload);
				closeModal();
				refreshAllViews();

				if (isAnswer) {
					const msg = RANDOM_HELPER_MESSAGES[Math.floor(Math.random() * RANDOM_HELPER_MESSAGES.length)];
					alert(msg);
				} else if (res.merged) {
					alert('すでに登録されているお店だったため、既存ページにコメントを統合しました！');
				}
			} catch (e) {
				alert(e.message);
			}
		});
	}

	function openSpotDetailModal(spotId) {
		const spot = getSpotById(spotId);
		if (!spot) return;
		const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(spot.place_name)}`;
		const reports = spot.reports || [];

		const body = `
			<div class="ym-badges">
				<span class="ym-badge">${escapeHtml(CATEGORIES[spot.category]?.label || spot.category)}</span>
				<span class="ym-badge">${escapeHtml(TIME_SLOTS[spot.time_slot]?.label || spot.time_slot)}</span>
				${(spot.tags || []).map((t) => `<span class="ym-badge">${escapeHtml(TAG_LABELS[t] || t)}</span>`).join('')}
			</div>
			<div class="ym-meta">${escapeHtml(spot.business_hours || '営業時間未登録')}</div>
			<div style="display:flex; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
				<a href="${gmapsUrl}" target="_blank" rel="noopener" class="ym-mini-btn is-accent">Googleマップで開く ↗</a>
				<button type="button" id="ym-detail-add-shiori" class="ym-mini-btn">＋ しおりへ追加</button>
				<button type="button" id="ym-detail-add-cand" class="ym-mini-btn">候補へキープ</button>
				<button type="button" id="ym-detail-crowd-btn" class="ym-mini-btn">今日混雑・休業かも (${spot.crowd_today_count})</button>
			</div>

			<div style="font-size:12px; font-weight:700; margin-bottom:6px;">みんなのコメント・現地レポ（計 ${reports.length + 1}件）</div>
			<div class="ym-answer-list" style="margin-bottom:12px;">
				<div class="ym-answer-item">
					<div style="font-size:13px;">${escapeHtml(spot.comment)}</div>
					<div style="font-size:11px; color:var(--ym-muted); margin-top:2px;">初回登録: ${escapeHtml(spot.nickname)}</div>
				</div>
				${reports
					.map((r) => {
						const repExtras = getReportExtraBadges(r);
						return `
							<div class="ym-answer-item">
								<div style="font-size:13px;">${escapeHtml(r.comment)}</div>
								${
									repExtras.length > 0
										? `<div style="margin-top:3px; display:flex; flex-wrap:wrap; gap:4px;">
											${repExtras.map((ex) => `<span class="ym-badge ym-badge-extra">補足: ${escapeHtml(ex)}</span>`).join('')}
										   </div>`
										: ''
								}
								<div style="font-size:11px; color:var(--ym-muted); margin-top:2px; display:flex; justify-content:space-between;">
									<span>${escapeHtml(r.nickname)}</span>
									<button type="button" class="ym-report-link" data-report-type="report" data-report-id="${r.id}">通報</button>
								</div>
							</div>`;
					})
					.join('')}
			</div>

			<div class="ym-field">
				<label class="ym-label">このお店にコメント・行った感想を追記する</label>
				<textarea id="ym-rep-comment" class="ym-textarea" rows="2" maxlength="140" placeholder="例：16時時点で待ちなしでした！電源席あり"></textarea>
			</div>
			<div class="ym-field">
				<input type="text" id="ym-rep-nick" class="ym-input" value="${escapeHtml(state.auth ? state.auth.username : '')}" placeholder="ニックネーム（任意）">
			</div>
			<button type="button" id="ym-rep-submit" class="ym-btn-primary" style="width:100%;">コメントを追記する</button>
		`;

		openModal(spot.place_name, body);

		document.getElementById('ym-detail-add-shiori').addEventListener('click', () => {
			addSpotToDraftPlan(spot.id);
		});

		document.getElementById('ym-detail-add-cand').addEventListener('click', () => {
			addSpotToCandidateStock(spot.id);
		});

		document.getElementById('ym-detail-crowd-btn').addEventListener('click', async (e) => {
			try {
				const res = await apiRequest(`spots/${spot.id}/crowd`, { method: 'POST' });
				e.target.textContent = `今日混雑・休業かも (${res.crowd_today_count})`;
			} catch (err) {
				alert(err.message);
			}
		});

		document.querySelectorAll('#ym-modal-body [data-report-type]').forEach((btn) => {
			btn.addEventListener('click', () => submitAbuseReport(btn.dataset.reportType, Number(btn.dataset.reportId)));
		});

		document.getElementById('ym-rep-submit').addEventListener('click', async () => {
			try {
				const res = await apiRequest(`spots/${spot.id}/reports`, {
					method: 'POST',
					body: JSON.stringify({
						comment: document.getElementById('ym-rep-comment').value,
						nickname: document.getElementById('ym-rep-nick').value,
						auth_username: state.auth?.username || '',
						auth_password: state.auth?.password || '',
					}),
				});
				applyPayload(res.payload);
				refreshAllViews();
				openSpotDetailModal(spot.id);
			} catch (err) {
				alert(err.message);
			}
		});
	}

	async function openMyPageModal() {
		const guestHint = state.draftPlan.guest_id
			? `<div class="ym-suggest-box">このブラウザに仮しおり（<strong>${escapeHtml(state.draftPlan.guest_id)}</strong>）が記憶されています。<button type="button" id="ym-restore-local-guest" class="ym-mini-btn is-accent" style="margin-left:6px;">開く</button></div>`
			: '';

		const body = `
			${guestHint}
			<div class="ym-field">
				<label class="ym-label">仮IDまたは共有コードでしおりを呼び出す</label>
				<div style="display:flex; gap:6px;">
					<input type="text" id="ym-load-code-inp" class="ym-input" placeholder="例：KARI-4829">
					<button type="button" id="ym-load-code-btn" class="ym-btn-secondary">呼び出す</button>
				</div>
			</div>

			<div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--ym-border);">
				<div style="font-size:13px; font-weight:800; margin-bottom:8px;">ログイン / 新規登録（マイしおり・限定記念称号）</div>
				<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;" class="ym-field">
					<input type="text" id="ym-auth-user" class="ym-input" value="${escapeHtml(state.auth ? state.auth.username : '')}" placeholder="ユーザー名">
					<input type="password" id="ym-auth-pass" class="ym-input" value="${escapeHtml(state.auth ? state.auth.password : '')}" placeholder="合言葉（4〜16文字）">
				</div>
				<button type="button" id="ym-auth-btn" class="ym-btn-primary" style="width:100%;">ログインしてマイしおり・称号を見る</button>
			</div>

			<div id="ym-dashboard-area" style="margin-top:14px;"></div>
		`;

		openModal(state.auth ? 'マイページ（しおり・称号）' : 'ログイン・しおり呼び出し', body);

		const restoreBtn = document.getElementById('ym-restore-local-guest');
		if (restoreBtn) {
			restoreBtn.addEventListener('click', () => {
				state.isEditingShiori = true;
				refreshAllViews();
				openShioriDrawerModal();
			});
		}

		document.getElementById('ym-load-code-btn').addEventListener('click', async () => {
			const code = (document.getElementById('ym-load-code-inp').value || '').trim();
			if (!code) return;
			await loadPlanIntoEditorByCode(code);
		});

		const loadDashboard = async (u, p) => {
			const area = document.getElementById('ym-dashboard-area');
			area.innerHTML = `<div style="font-size:12px; color:var(--ym-muted);">読み込み中...</div>`;
			try {
				const data = await apiRequest('shiori/auth', {
					method: 'POST',
					body: JSON.stringify({ username: u, password: p }),
				});
				state.auth = { username: u, password: p };
				saveLocalJson('ym_auth_v1', state.auth);
				updateAccountButtonLabel();

				const unlockedSet = new Set(data.unlocked_venue_ids || []);
				const venueBadgesHtml = state.venues
					.map((v) => {
						const ok = unlockedSet.has(Number(v.id));
						return `<div class="ym-venue-badge-card ${ok ? 'is-unlocked' : ''}">
							${ok ? '★ ' : ''}${escapeHtml(v.badge_title || v.name)}
						</div>`;
					})
					.join('');

				const plansHtml = (data.plans || [])
					.map(
						(pl) => `
						<div class="ym-tl-item" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
							<div style="flex:1; cursor:pointer;" data-preview-my-plan="${escapeHtml(pl.share_code)}" title="タップすると閲覧モードで開きます">
								<strong style="font-size:13px; text-decoration:underline;">${escapeHtml(pl.title)}</strong>
								<div style="font-size:11px; color:var(--ym-muted);">${escapeHtml(pl.start_date || '日付未設定')} / ${pl.item_count}件（タップで閲覧）</div>
							</div>
							<div style="display:flex; gap:5px; flex-shrink:0;">
								<button type="button" class="ym-mini-btn" data-preview-my-plan="${escapeHtml(pl.share_code)}">閲覧</button>
								<button type="button" class="ym-mini-btn is-accent" data-edit-my-plan="${escapeHtml(pl.share_code)}">編集</button>
							</div>
						</div>`
					)
					.join('');

				area.innerHTML = `
					<div style="font-size:13px; font-weight:800; margin:6px 0;">保存済みのマイしおり（タップで閲覧／右ボタンで即編集）</div>
					${plansHtml || '<div style="font-size:12px; color:var(--ym-muted); margin-bottom:10px;">保存済みのしおりはありません。</div>'}

					<div class="ym-card" style="margin-top:12px;">
						<div style="font-size:13px; font-weight:800; margin-bottom:6px;">
							${escapeHtml(data.username)} さんの限定記念称号
							${Number(data.is_official) === 1 ? '<span class="ym-badge ym-badge-official">公式認証</span>' : ''}
						</div>
						<div class="ym-badges" style="margin-bottom:8px;">
							${(data.legacy_badges || []).map((b) => `<span class="ym-badge ym-badge-official">${escapeHtml(b)}</span>`).join('')}
						</div>
						<div style="font-size:12px; color:var(--ym-text); margin-bottom:10px;">
							あなたの紹介店が採用されたしおり：<strong>${data.total_adopted_groups}組</strong> / 貢献店舗：${data.spots_contributed}件
						</div>
						<div style="font-size:12px; font-weight:700; margin-bottom:6px;">全${state.venues.length}会場 ご当地記念バッジ（${unlockedSet.size} / ${state.venues.length}）</div>
						<div class="ym-venue-badge-grid">${venueBadgesHtml}</div>
					</div>
				`;

				area.querySelectorAll('[data-preview-my-plan]').forEach((el) => {
					el.addEventListener('click', () => previewPlanByCode(el.dataset.previewMyPlan, true));
				});

				area.querySelectorAll('[data-edit-my-plan]').forEach((btn) => {
					btn.addEventListener('click', () => loadPlanIntoEditorByCode(btn.dataset.editMyPlan));
				});
			} catch (e) {
				area.innerHTML = `<div style="font-size:12px; color:#b91c1c;">${escapeHtml(e.message)}</div>`;
			}
		};

		document.getElementById('ym-auth-btn').addEventListener('click', () => {
			const u = document.getElementById('ym-auth-user').value.trim();
			const p = document.getElementById('ym-auth-pass').value.trim();
			if (u && p) loadDashboard(u, p);
		});

		if (state.auth && state.auth.username && state.auth.password) {
			loadDashboard(state.auth.username, state.auth.password);
		}
	}

	function openHelpModal(isFirstVisitPopup = false) {
		const body = `
			<div class="ym-card">
				<h4 style="margin:0 0 6px; font-size:14px;">1. ライブ前（キーワード検索＆お助け募集・しおり作成）</h4>
				<p class="ym-card-body">「お助け募集」で同じ悩みがないかキーワード検索し、見つからなければそのまま募集を投稿してX（旧Twitter）へ共有できます。各タブの「＋ 新しく旅のしおりを作る」から遠征スケジュールも組めます。</p>
			</div>
			<div class="ym-card">
				<h4 style="margin:0 0 6px; font-size:14px;">2. ライブ当日（現在地ナビ＆営業時間アラート）</h4>
				<p class="ym-card-body">行ったお店が満席・臨時休業のときは「現在地」や「営業中のみ」、並び替えの「現在地から近い順」から代替店をすぐ探せます。しおり内では曜日別の営業時間・終了1時間前アラートが自動表示されます。</p>
			</div>
			<div class="ym-card">
				<h4 style="margin:0 0 6px; font-size:14px;">3. 閲覧専用共有＆専用地点登録（同行者との計画立て）</h4>
				<p class="ym-card-body">しおりは閲覧専用URLで安全にシェアでき、最新の変更はリロードなしで自動同期されます。また「専用地点登録」からホテルやコインロッカーなど自分たちだけの地点も追加できます。</p>
			</div>
			<div style="display:flex; gap:8px; margin-top:12px;">
				<button type="button" id="ym-help-dont-show" class="ym-btn-primary" style="flex:1;">次回以降表示しない（はじめる）</button>
				${
					isFirstVisitPopup
						? `<button type="button" id="ym-help-close-once" class="ym-btn-secondary">今回は閉じる</button>`
						: ''
				}
			</div>
		`;
		openModal(isFirstVisitPopup ? 'ようこそ！アピクラ 寄り道お助け隊へ' : 'アピクラ 寄り道お助け隊 使い方', body);

		document.getElementById('ym-help-dont-show').addEventListener('click', () => {
			try {
				localStorage.setItem('ym_hide_welcome_v1', '1');
			} catch (e) {
				// ignore
			}
			closeModal();
		});

		const closeOnceBtn = document.getElementById('ym-help-close-once');
		if (closeOnceBtn) {
			closeOnceBtn.addEventListener('click', closeModal);
		}
	}

	async function submitAbuseReport(targetType, targetId) {
		if (!confirm('この投稿を運営に通報しますか？')) return;
		try {
			const res = await apiRequest('report', {
				method: 'POST',
				body: JSON.stringify({ target_type: targetType, target_id: targetId }),
			});
			alert(res.hidden ? '通報を受け付け、規定数に達したため一時非表示にしました。' : '通報を受け付けました。ご協力ありがとうございます。');
			if (res.hidden) {
				const payload = await apiRequest('data');
				applyPayload(payload);
				closeModal();
				refreshAllViews();
			}
		} catch (e) {
			alert(e.message);
		}
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', initApp);
	} else {
		initApp();
	}
})();