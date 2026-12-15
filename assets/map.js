(function () {
	'use strict';

	const ymConfig = window.ymConfig || {
		restUrl: '/wp-json/yorimichi/v1/',
		nonce: '',
		siteTitle: 'アピクラ 寄り道お助け隊',
		hashtag: '#アピクラ寄り道お助け隊',
		mainBlogUrl: '/',
		snapshotUrl: '',
		cacheDirUrl: '',
		isAdmin: false
	};

	const CATEGORIES = {
		ramen: { label: 'ラーメン・麺類', shortLabel: 'ラーメン', icon: '🍜' },
		local_food: { label: '名物・ご当地', shortLabel: 'ご当地', icon: '🍱' },
		cafe: { label: '喫茶・カフェ', shortLabel: 'カフェ', icon: '☕' },
		dining: { label: 'ご飯・居酒屋', shortLabel: 'ご飯・酒', icon: '🍽️' },
		sightseeing: { label: '観光・暇つぶし', shortLabel: '観光', icon: '⛩️' },
		other: { label: 'その他', shortLabel: 'その他', icon: '✨' }
	};

	const TIME_SLOTS = {
		before_live: { label: '開演前（昼〜夕方）', shortLabel: '開演前' },
		just_before: { label: '開場直前・サクッと', shortLabel: '開場直前' },
		after_live: { label: '終演後・打ち上げ', shortLabel: '終演後' },
		anytime: { label: 'いつでもOK', shortLabel: 'いつでも' }
	};

	const PARTY_LABELS = {
		solo: 'おひとり様',
		pair: '2〜3人',
		group: '4人以上'
	};

	const TRANSPORT_LABELS = {
		walk: '徒歩・公共交通',
		car: '車・レンタカー'
	};

	const TAG_LABELS = {
		reserve: '予約推奨',
		early_close: '早じまい注意',
		cash_only: '現金のみ',
		wifi_power: '電源・Wi-Fi',
		near_venue: '徒歩圏'
	};

	const HOURS_LIST = [
		'08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00',
		'16:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00'
	];

	const STORAGE_KEYS = {
		auth: 'ym_auth_v1',
		activeShioriCode: 'ym_active_shiori_code_v1'
	};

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
		sortBy: {
			questions: 'recommended',
			spots: 'newest',
			plans: 'newest'
		},
		auth: loadSavedAuth(),
		activeShiori: null,
		activeShioriDay: 1,
		pendingCandidateSpotId: 0,
		selectedCandidateIndex: null,
		dragPayload: null,
		mainMap: null,
		mainMarkers: [],
		infoWindow: null,
		helperMap: null,
		helperMarkers: [],
		helperSelectionMarker: null,
		helperSelectedPlace: null,
		helperQuestionId: 0,
		spotSelectedPlace: null,
		placesSessionToken: null
	};

	function loadSavedAuth() {
		try {
			const raw = localStorage.getItem(STORAGE_KEYS.auth);
			return raw ? JSON.parse(raw) : null;
		} catch (e) {
			return null;
		}
	}

	function saveAuth(authObj) {
		state.auth = authObj;
		try {
			if (authObj) {
				localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify(authObj));
			} else {
				localStorage.removeItem(STORAGE_KEYS.auth);
			}
		} catch (e) {}
	}

	function escapeHtml(str) {
		return String(str || '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	function formatDatesDots(dateStr) {
		return String(dateStr || '').replace(/-/g, '・');
	}

	function getVenueById(id) {
		return state.venues.find(v => Number(v.id) === Number(id)) || null;
	}

	function getSpotById(id) {
		return state.spots.find(s => Number(s.id) === Number(id)) || null;
	}

	function getQuestionById(id) {
		return state.questions.find(q => Number(q.id) === Number(id)) || null;
	}

	function canManageQuestion(q) {
		if (!q) return false;
		if (Boolean(ymConfig.isAdmin)) return true;
		if (state.auth && state.auth.username) {
			if (state.auth.is_official) return true;
			if (q.nickname && q.nickname !== '名無しの遠征民' && state.auth.username === q.nickname) {
				return true;
			}
		}
		return false;
	}

	function isShioriOwner(plan) {
		if (!plan) return false;
		if (Boolean(ymConfig.isAdmin)) return true;
		if (plan.is_guest) return true;
		if (state.auth && state.auth.username && state.auth.username === plan.owner_username) {
			return true;
		}
		return false;
	}

	function updateUrlParam(key, val, push = false) {
		const url = new URL(window.location.href);
		if (val === null || val === undefined || val === '') {
			url.searchParams.delete(key);
		} else {
			url.searchParams.set(key, String(val));
		}
		if (push) {
			window.history.pushState({}, '', url.toString());
		} else {
			window.history.replaceState({}, '', url.toString());
		}
	}

	async function apiFetch(endpoint, options = {}) {
		const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
		if (ymConfig.nonce) {
			headers['X-WP-Nonce'] = ymConfig.nonce;
		}
		const res = await fetch(ymConfig.restUrl.replace(/\/$/, '') + endpoint, Object.assign({}, options, { headers }));
		const data = await res.json();
		if (!res.ok) {
			throw new Error(data.message || '通信エラーが発生しました');
		}
		return data;
	}

	function applyPayload(payload) {
		if (!payload) return;
		state.venues = payload.venues || [];
		state.spots = payload.spots || [];
		state.questions = payload.questions || [];
		state.publicPlans = payload.public_plans || [];
		state.blogs = payload.blogs || [];
	}

	function detectDefaultVenueId() {
		const urlParams = new URLSearchParams(window.location.search);
		const qVenue = Number(urlParams.get('venue') || 0);
		if (qVenue && getVenueById(qVenue)) return qVenue;

		if (!state.venues.length) return 0;
		const today = new Date();
		const todayStr = today.toISOString().slice(0, 10);
		const yesterday = new Date(today.getTime() - 86400000).toISOString().slice(0, 10);

		for (const v of state.venues) {
			if ((v.event_dates || []).includes(todayStr)) return v.id;
		}
		for (const v of state.venues) {
			if ((v.event_dates || []).includes(yesterday)) return v.id;
		}
		let upcoming = null;
		let minDate = '9999-12-31';
		for (const v of state.venues) {
			for (const d of (v.event_dates || [])) {
				if (d >= todayStr && d < minDate) {
					minDate = d;
					upcoming = v.id;
				}
			}
		}
		return upcoming || state.venues[0].id;
	}

	/**
	 * loading=async で読み込まれる Google Maps JS API の準備完了を安全に待機
	 */
	function waitForGoogleMaps(timeoutMs = 10000) {
		return new Promise(resolve => {
			if (window.google && window.google.maps && typeof window.google.maps.importLibrary === 'function') {
				resolve(true);
				return;
			}
			const start = Date.now();
			const timer = setInterval(() => {
				if (window.google && window.google.maps && typeof window.google.maps.importLibrary === 'function') {
					clearInterval(timer);
					resolve(true);
				} else if (Date.now() - start >= timeoutMs) {
					clearInterval(timer);
					resolve(false);
				}
			}, 100);
		});
	}

	function createAdvMarkerBadge(text, variant = '') {
		const el = document.createElement('div');
		el.className = 'ym-adv-marker' + (variant ? ' ' + variant : '');
		el.textContent = text;
		return el;
	}

	document.addEventListener('DOMContentLoaded', async () => {
		const root = document.getElementById('ym-app') || document.getElementById('ym-app-root') || document.body;
		renderAppShell(root);
		bindGlobalEvents();

		try {
			let payload = null;
			if (ymConfig.snapshotUrl) {
				const res = await fetch(ymConfig.snapshotUrl);
				if (res.ok) payload = await res.json();
			}
			if (!payload) {
				payload = await apiFetch('/data', { method: 'GET' });
			}
			applyPayload(payload);
		} catch (err) {
			console.error(err);
		}

		populateVenueSelects();
		state.selectedVenueId = detectDefaultVenueId();
		const venueSelect = document.getElementById('ym-venue-select');
		if (venueSelect) venueSelect.value = String(state.selectedVenueId);

		await initMainGoogleMap();
		renderActivePanel();
		handleInitialDeepLinks();
	});

	async function handleInitialDeepLinks() {
		const params = new URLSearchParams(window.location.search);
		const qId = Number(params.get('q') || 0);
		const shioriCode = params.get('shiori') || localStorage.getItem(STORAGE_KEYS.activeShioriCode) || '';

		if (shioriCode) {
			try {
				const res = await apiFetch(`/shiori/${encodeURIComponent(shioriCode)}`, { method: 'GET' });
				if (res && res.plan) {
					state.activeShiori = res.plan;
					state.activeShioriDay = 1;
					if (params.get('shiori')) {
						state.activeTab = 'plans';
						syncTabButtons();
					}
					renderActivePanel();
					renderActiveShioriDock();
				}
			} catch (e) {
				localStorage.removeItem(STORAGE_KEYS.activeShioriCode);
			}
		}

		if (qId > 0) {
			const q = getQuestionById(qId);
			if (q) {
				openQuestionDetailModal(qId, false);
			}
		}
	}

	function renderAppShell(container) {
		const catChips = Object.entries(CATEGORIES)
			.map(([k, v]) => `<button type="button" class="ym-filter-chip" data-filter-cat="${k}">${v.icon} ${v.shortLabel}</button>`)
			.join('');

		const timeChips = Object.entries(TIME_SLOTS)
			.map(([k, v]) => `<button type="button" class="ym-filter-chip" data-filter-time="${k}">${v.shortLabel}</button>`)
			.join('');

		const authLabel = state.auth ? `${escapeHtml(state.auth.username)}` : 'ログイン';

		container.innerHTML = `
			<div class="ym-app-shell">
				<div class="ym-scroll-body">
					<header class="ym-brand-header">
						<div class="ym-brand-title-group">
							<h1 class="ym-title">⚡ ${escapeHtml(ymConfig.siteTitle)}</h1>
							<p class="ym-unofficial-sub">※ファンによる非公式・個人運営の共有マップです</p>
						</div>
						<div class="ym-header-actions">
							<button type="button" id="ym-open-auth-btn" class="ym-auth-header-btn ${state.auth ? 'logged-in' : ''}">${authLabel}</button>
							<button type="button" id="ym-open-help-btn" class="ym-help-btn">？ 使い方</button>
						</div>
					</header>

					<div class="ym-sticky-dock">
						<div class="ym-filter-area">
							<div class="ym-venue-row">
								<select id="ym-venue-select" class="ym-select">
									<option value="0">全会場表示</option>
								</select>
							</div>
							<div class="ym-chip-row-wrap">
								<div id="ym-cat-filter-row" class="ym-chip-scroll-row">
									<span class="ym-row-tag">種類:</span>
									<button type="button" class="ym-filter-chip active" data-filter-cat="all">すべて</button>
									${catChips}
								</div>
							</div>
							<div class="ym-chip-row-wrap">
								<div id="ym-time-filter-row" class="ym-chip-scroll-row">
									<span class="ym-row-tag">時間:</span>
									<button type="button" class="ym-filter-chip active" data-filter-time="all">すべて</button>
									${timeChips}
								</div>
							</div>
						</div>

						<div class="ym-map-wrap">
							<div id="ym-google-map"></div>
							<button type="button" id="ym-gps-btn" class="ym-gps-float-btn">📍 現在地</button>
						</div>

						<nav class="ym-tabs">
							<button type="button" class="ym-tab-btn active" data-tab="questions">お助け募集</button>
							<button type="button" class="ym-tab-btn" data-tab="spots">みんなの寄り道</button>
							<button type="button" class="ym-tab-btn" data-tab="plans">旅のしおり</button>
						</nav>
					</div>

					<main id="ym-panel-content" class="ym-panel"></main>

					<footer class="ym-footer-note">
						※本サイトは『ずっと真夜中でいいのに。』を応援するファンによる非公式・個人運営の共有ツールです。<br>
						※混雑表示はしおり登録組数をもとにした目安であり、実際の営業・混雑状況を保証するものではありません。
					</footer>
				</div>
			</div>

			<div id="ym-active-shiori-dock-wrap"></div>

			<div id="ym-fab-stack" class="ym-fab-stack">
				<button type="button" id="ym-fab-question" class="ym-fab-primary">＋ お助け募集</button>
				<button type="button" id="ym-fab-spot" class="ym-fab-secondary">＋ おすすめ地点登録</button>
			</div>

			<!-- 1. お助け募集 詳細＆回答一覧モーダル（?q=ID連動） -->
			<div id="ym-q-detail-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">お助け募集の詳細・回答一覧</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-q-detail-modal">×</button>
					</div>
					<div id="ym-q-detail-body"></div>
				</div>
			</div>

			<!-- 2. 「助っ人としてお店を教える」Googleマップ主役化モーダル（Places API New対応） -->
			<div id="ym-helper-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">助っ人としてお店を教える</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-helper-modal">×</button>
					</div>
					<div id="ym-helper-q-summary" class="ym-helper-q-summary"></div>

					<div class="ym-helper-map-hero">
						<div id="ym-helper-google-map"></div>
					</div>
					<div style="font-size:11px; color:#64748b; margin-bottom:4px;">地図上のスポット・ピンをタップするか、下の検索窓・候補からお店を選択</div>
					<div id="ym-helper-pin-strip" class="ym-helper-pin-strip"></div>

					<form id="ym-helper-form">
						<div class="ym-form-group ym-search-wrap">
							<input type="text" id="ym-helper-place-search" class="ym-input" autocomplete="off" placeholder="店名を入力して検索（例：ラーメン 〇〇）" required>
							<div id="ym-helper-autocomplete-list" class="ym-autocomplete-dropdown"></div>
							<div id="ym-helper-selected-badge" style="margin-top:5px; font-size:12px; font-weight:700; color:#047857;"></div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">カテゴリー</label>
							<div id="ym-helper-cat-grid" class="ym-push-grid-3">
								${Object.entries(CATEGORIES).map(([k, v]) => `<button type="button" class="ym-push-btn ${k === 'ramen' ? 'selected' : ''}" data-val="${k}">${v.icon} ${v.shortLabel}</button>`).join('')}
							</div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">おすすめ一言メモ（必須・140字以内）</label>
							<textarea id="ym-helper-comment" class="ym-textarea" rows="2" maxlength="140" placeholder="例：会場から徒歩5分、16時頃でもすぐ入れました！" required></textarea>
						</div>

						<details class="ym-helper-details">
							<summary>＋ 予算・設備・ニックネームなどの補足を入力（任意）</summary>
							<div style="margin-top:10px;">
								<div class="ym-form-group">
									<label class="ym-label">予算目安</label>
									<select id="ym-helper-budget" class="ym-select">
										<option value="">指定なし</option>
										<option value="〜1,000円">〜1,000円</option>
										<option value="1,000〜2,000円">1,000〜2,000円</option>
										<option value="2,000〜4,000円">2,000〜4,000円</option>
										<option value="4,000円〜">4,000円〜</option>
									</select>
								</div>
								<div class="ym-form-group">
									<label class="ym-label">設備・特徴タグ</label>
									<div id="ym-helper-tags-grid" class="ym-push-grid-3">
										${Object.entries(TAG_LABELS).map(([k, label]) => `<button type="button" class="ym-push-btn" data-tag="${k}">${label}</button>`).join('')}
									</div>
								</div>
								<div class="ym-form-group">
									<label class="ym-label">営業時間メモ</label>
									<input type="text" id="ym-helper-hours" class="ym-input" placeholder="例：11:00〜22:00（水曜定休）">
								</div>
								<div class="ym-form-group" style="margin-bottom:0;">
									<label class="ym-label">ニックネーム</label>
									<input type="text" id="ym-helper-nickname" class="ym-input" maxlength="30" placeholder="未入力時は「名無しの遠征民」">
								</div>
							</div>
						</details>

						<button type="submit" class="ym-submit-btn">このお店を回答として投稿する</button>
					</form>
				</div>
			</div>

			<!-- 3. 新規お助け募集モーダル -->
			<div id="ym-question-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">お助け募集を投稿する</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-question-modal">×</button>
					</div>
					<form id="ym-question-form">
						<div class="ym-form-group">
							<label class="ym-label">対象会場</label>
							<select id="ym-q-venue" class="ym-select" required></select>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">ジャンル</label>
							<div id="ym-q-cat-grid" class="ym-push-grid-3">
								${Object.entries(CATEGORIES).map(([k, v]) => `<button type="button" class="ym-push-btn ${k === 'ramen' ? 'selected' : ''}" data-val="${k}">${v.icon} ${v.shortLabel}</button>`).join('')}
							</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">時間帯</label>
							<div id="ym-q-time-grid" class="ym-push-grid-2">
								${Object.entries(TIME_SLOTS).map(([k, v]) => `<button type="button" class="ym-push-btn ${k === 'before_live' ? 'selected' : ''}" data-val="${k}">${v.shortLabel}</button>`).join('')}
							</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">人数・移動手段</label>
							<div class="ym-push-grid-2">
								<select id="ym-q-party" class="ym-select">
									${Object.entries(PARTY_LABELS).map(([k, label]) => `<option value="${k}">${label}</option>`).join('')}
								</select>
								<select id="ym-q-transport" class="ym-select">
									${Object.entries(TRANSPORT_LABELS).map(([k, label]) => `<option value="${k}">${label}</option>`).join('')}
								</select>
							</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">タイトル（60字以内）</label>
							<input type="text" id="ym-q-title" class="ym-input" maxlength="60" placeholder="例：開演前に1人でサクッと入れるラーメン屋教えて！" required>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">希望内容（140字以内）</label>
							<textarea id="ym-q-body" class="ym-textarea" rows="3" maxlength="140" placeholder="例：16時頃に会場近くで食べられるお店を探しています。" required></textarea>
						</div>
						<div class="ym-form-group">
							<label style="display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:700; cursor:pointer;">
								<input type="checkbox" id="ym-q-urgent"> 当日急募として優先表示する
							</label>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">ニックネーム（ログイン中は自動反映）</label>
							<input type="text" id="ym-q-nickname" class="ym-input" maxlength="30" placeholder="未入力時は「名無しの遠征民」">
						</div>
						<button type="submit" class="ym-submit-btn">募集を投稿する</button>
					</form>
				</div>
			</div>

			<!-- 4. 旅のしおり 初回作成モーダル -->
			<div id="ym-create-shiori-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">旅のしおりを作成する</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-create-shiori-modal">×</button>
					</div>
					<form id="ym-create-shiori-form">
						<div class="ym-form-group">
							<label class="ym-label">しおりタイトル（必須）</label>
							<input type="text" id="ym-shiori-title" class="ym-input" maxlength="80" placeholder="例：アピクラ広島 遠征しおり" required>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">会場（必須）</label>
							<select id="ym-shiori-venue" class="ym-select" required></select>
						</div>
						<div id="ym-shiori-single-date-wrap" class="ym-form-group">
							<label class="ym-label">訪問日（ライブ開催日を自動セット）</label>
							<input type="date" id="ym-shiori-visit-date" class="ym-input" required>
						</div>
						<div class="ym-form-group">
							<label style="display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:700; cursor:pointer;">
								<input type="checkbox" id="ym-shiori-multiday-toggle"> 前泊・後泊・複数日程を入れる
							</label>
						</div>
						<div id="ym-shiori-multiday-wrap" class="ym-form-group" style="display:none; background:#f8fafc; padding:10px; border-radius:8px; border:1px solid #e2e8f0;">
							<div class="ym-push-grid-2">
								<div>
									<label class="ym-label">出発日</label>
									<input type="date" id="ym-shiori-start-date" class="ym-input">
								</div>
								<div>
									<label class="ym-label">帰宅日</label>
									<input type="date" id="ym-shiori-end-date" class="ym-input">
								</div>
							</div>
							<div id="ym-shiori-days-preview" style="font-size:11.5px; color:#475569; margin-top:6px; font-weight:700;"></div>
						</div>
						<button type="submit" class="ym-submit-btn">しおりを作成して開く</button>
					</form>
				</div>
			</div>

			<!-- 5. 地点・予定追加モーダル（しおり用＆スポット登録） -->
			<div id="ym-spot-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 id="ym-spot-modal-title" class="ym-modal-title">予定・地点を追加する</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-spot-modal">×</button>
					</div>
					<form id="ym-spot-form">
						<input type="hidden" id="ym-spot-mode" value="public_spot">
						<input type="hidden" id="ym-spot-target-hour" value="">
						<div class="ym-form-group">
							<label class="ym-label">会場</label>
							<select id="ym-spot-venue" class="ym-select" required></select>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">カテゴリー</label>
							<div id="ym-spot-cat-grid" class="ym-push-grid-3">
								${Object.entries(CATEGORIES).map(([k, v]) => `<button type="button" class="ym-push-btn ${k === 'ramen' ? 'selected' : ''}" data-val="${k}">${v.icon} ${v.shortLabel}</button>`).join('')}
							</div>
						</div>
						<div class="ym-form-group ym-search-wrap">
							<label class="ym-label">店名・スポット名（必須）</label>
							<input type="text" id="ym-spot-name" class="ym-input" autocomplete="off" maxlength="120" placeholder="例：駅前ホテル / 〇〇ラーメン" required>
							<div id="ym-spot-autocomplete-list" class="ym-autocomplete-dropdown"></div>
							<div id="ym-spot-selected-badge" style="margin-top:4px; font-size:11.5px; font-weight:700; color:#047857;"></div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">一言メモ（140字以内）</label>
							<textarea id="ym-spot-comment" class="ym-textarea" rows="2" maxlength="140" placeholder="例：チェックイン後に徒歩で会場へ移動"></textarea>
						</div>
						<button type="submit" class="ym-submit-btn">登録する</button>
					</form>
				</div>
			</div>

			<!-- 6. ログイン・マイページモーダル -->
			<div id="ym-auth-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">ユーザーログイン / 新規登録</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-auth-modal">×</button>
					</div>
					<form id="ym-auth-form">
						<p style="font-size:12px; color:#475569; margin-top:0;">ユーザー名と合言葉（4〜16文字）でログインすると、お助け募集のステータス変更やマイしおり管理ができます。</p>
						<div class="ym-form-group">
							<label class="ym-label">ユーザー名（一意）</label>
							<input type="text" id="ym-auth-username" class="ym-input" maxlength="30" required>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">合言葉（4〜16文字）</label>
							<input type="password" id="ym-auth-password" class="ym-input" minlength="4" maxlength="16" required>
						</div>
						<button type="submit" class="ym-submit-btn">ログイン / 登録する</button>
						${state.auth ? `<button type="button" id="ym-logout-btn" class="ym-btn-secondary" style="width:100%; margin-top:8px;">ログアウト</button>` : ''}
					</form>
				</div>
			</div>

			<!-- 7. 使い方モーダル -->
			<div id="ym-help-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">このツールの使い方</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-help-modal">×</button>
					</div>
					<ul style="padding-left:18px; font-size:13px; line-height:1.7; color:#334155;">
						<li><strong>お助け募集：</strong>カードをタップすると詳細と回答店舗一覧が開きます。助っ人ボタンから地図をタップまたは検索してすぐにおすすめ店を回答できます。</li>
						<li><strong>旅のしおり：</strong>タイトル・会場・訪問日だけで専用URL付きのしおりを発行。候補店舗をドラッグ＆ドロップ（スマホではタップ配置）で1日の時間カレンダーに組めます。</li>
					</ul>
				</div>
			</div>
		`;
	}

	function populateVenueSelects() {
		const selects = ['ym-venue-select', 'ym-q-venue', 'ym-shiori-venue', 'ym-spot-venue'];
		selects.forEach(id => {
			const el = document.getElementById(id);
			if (!el) return;
			const isFilter = id === 'ym-venue-select';
			const opts = isFilter ? ['<option value="0">全会場表示</option>'] : [];
			state.venues.forEach(v => {
				const cnt = state.spots.filter(s => Number(s.venue_id) === Number(v.id)).length;
				const dateLabel = v.dates ? ` (${formatDatesDots(v.dates)})` : '';
				opts.push(`<option value="${v.id}">${escapeHtml(v.name)}${escapeHtml(dateLabel)} [${cnt}件]</option>`);
			});
			el.innerHTML = opts.join('');
		});
	}

	async function initMainGoogleMap() {
		const mapEl = document.getElementById('ym-google-map');
		if (!mapEl) return;
		const ready = await waitForGoogleMaps();
		if (!ready) {
			mapEl.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:12px;color:#64748b;">地図を読み込めませんでした（APIキー設定をご確認ください）</div>';
			return;
		}

		const { Map } = await google.maps.importLibrary('maps');
		const v = getVenueById(state.selectedVenueId) || state.venues[0];
		const center = v && v.lat ? { lat: Number(v.lat), lng: Number(v.lng) } : { lat: 35.6812, lng: 139.7671 };

		state.mainMap = new Map(mapEl, {
			center,
			zoom: v ? 14 : 6,
			mapId: 'DEMO_MAP_ID',
			mapTypeControl: false,
			streetViewControl: false,
			fullscreenControl: false,
			clickableIcons: false
		});
		state.infoWindow = new google.maps.InfoWindow();
		await refreshMainMapPins();
	}

	async function refreshMainMapPins() {
		if (!state.mainMap) return;
		const ready = await waitForGoogleMaps();
		if (!ready) return;

		const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
		state.mainMarkers.forEach(m => {
			m.map = null;
		});
		state.mainMarkers = [];

		const venue = getVenueById(state.selectedVenueId);
		if (venue && venue.lat) {
			const vMarker = new AdvancedMarkerElement({
				position: { lat: Number(venue.lat), lng: Number(venue.lng) },
				map: state.mainMap,
				title: venue.name,
				content: createAdvMarkerBadge('⚡ 会場', 'is-venue')
			});
			state.mainMarkers.push(vMarker);
		}

		const filtered = getFilteredSpots();
		filtered.forEach(s => {
			if (!s.lat || !s.lng) return;
			const cat = CATEGORIES[s.category] || CATEGORIES.other;
			const marker = new AdvancedMarkerElement({
				position: { lat: Number(s.lat), lng: Number(s.lng) },
				map: state.mainMap,
				title: s.place_name,
				content: createAdvMarkerBadge(cat.icon)
			});
			marker.addListener('gmp-click', () => {
				const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(s.place_name)}&destination_place_id=${encodeURIComponent(s.google_place_id || '')}&travelmode=walking`;
				state.infoWindow.setContent(`
					<div style="max-width:220px; font-family:sans-serif;">
						<div style="font-weight:800; font-size:13px; margin-bottom:4px;">${escapeHtml(s.place_name)}</div>
						<div style="font-size:11.5px; color:#334155; margin-bottom:8px;">${escapeHtml(s.comment)}</div>
						<a href="${dirUrl}" target="_blank" rel="noopener" style="display:block; text-align:center; background:#1a1a1a; color:#fff; text-decoration:none; padding:7px 10px; border-radius:6px; font-size:11.5px; font-weight:700;">Googleマップで経路を見る ↗</a>
					</div>
				`);
				state.infoWindow.open({ anchor: marker, map: state.mainMap });
			});
			state.mainMarkers.push(marker);
		});
	}

	function getFilteredSpots() {
		return state.spots.filter(s => {
			if (state.selectedVenueId > 0 && Number(s.venue_id) !== Number(state.selectedVenueId)) return false;
			if (state.selectedCategory !== 'all' && s.category !== state.selectedCategory) return false;
			if (state.selectedTimeSlot !== 'all' && s.time_slot !== state.selectedTimeSlot && s.time_slot !== 'anytime') return false;
			return true;
		});
	}

	function getFilteredQuestions() {
		return state.questions.filter(q => {
			if (state.selectedVenueId > 0 && Number(q.venue_id) !== Number(state.selectedVenueId)) return false;
			if (state.selectedCategory !== 'all' && q.category !== state.selectedCategory) return false;
			if (state.selectedTimeSlot !== 'all' && q.time_slot !== state.selectedTimeSlot && q.time_slot !== 'anytime') return false;
			return true;
		});
	}

	function getAnswersForQuestion(questionId) {
		const results = [];
		state.spots.forEach(spot => {
			(spot.reports || []).forEach(rep => {
				if (Number(rep.question_id) === Number(questionId)) {
					results.push({ spot, report: rep });
				}
			});
		});
		return results;
	}

	function syncTabButtons() {
		document.querySelectorAll('.ym-tab-btn').forEach(btn => {
			btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
		});
	}

	function renderActivePanel() {
		const panel = document.getElementById('ym-panel-content');
		if (!panel) return;

		if (state.activeTab === 'questions') {
			renderQuestionsTab(panel);
		} else if (state.activeTab === 'spots') {
			renderSpotsTab(panel);
		} else {
			renderPlansTab(panel);
		}
	}

	function renderQuestionsTab(panel) {
		const list = getFilteredQuestions().slice().sort((a, b) => {
			const mode = state.sortBy.questions;
			const ansA = getAnswersForQuestion(a.id).length;
			const ansB = getAnswersForQuestion(b.id).length;
			if (mode === 'few_answers') return ansA - ansB;
			if (mode === 'many_answers') return ansB - ansA;
			if (mode === 'newest') return b.id - a.id;
			if (a.is_closed !== b.is_closed) return a.is_closed - b.is_closed;
			if (a.is_urgent !== b.is_urgent) return b.is_urgent - a.is_urgent;
			return b.id - a.id;
		});

		const cardsHtml = list.length
			? list.map(q => {
				const v = getVenueById(q.venue_id);
				const cat = CATEGORIES[q.category] || CATEGORIES.other;
				const timeObj = TIME_SLOTS[q.time_slot] || TIME_SLOTS.anytime;
				const answers = getAnswersForQuestion(q.id);
				const statusBadge = q.is_closed
					? '<span class="ym-status-badge ym-status-closed">解決済み</span>'
					: (q.is_urgent
						? '<span class="ym-status-badge ym-status-urgent">当日急募</span>'
						: '<span class="ym-status-badge ym-status-open">回答募集中</span>');

				const staticTags = [
					`${cat.icon} ${cat.shortLabel}`,
					timeObj.shortLabel,
					PARTY_LABELS[q.party_size] || '',
					TRANSPORT_LABELS[q.transport] || '',
					...(q.extra && Array.isArray(q.extra.tags) ? q.extra.tags.map(t => TAG_LABELS[t] || t) : [])
				].filter(Boolean);

				return `
					<article class="ym-card ym-question-card" data-open-question="${q.id}">
						<div class="ym-card-top">
							<div class="ym-badge-row">
								${statusBadge}
								${v ? `<span class="ym-venue-badge">${escapeHtml(v.name)}</span>` : ''}
							</div>
							<span style="font-size:11.5px; font-weight:800; color:#1a1a1a;">回答 ${answers.length}件 ›</span>
						</div>
						<h3 class="ym-card-title">${escapeHtml(q.title)}</h3>
						<p class="ym-card-body">${escapeHtml(q.body)}</p>
						<div class="ym-static-tags-wrap">
							${staticTags.map(t => `<span class="ym-static-tag">${escapeHtml(t)}</span>`).join('')}
						</div>
						<div class="ym-card-meta">
							<span>投稿者: ${escapeHtml(q.nickname || '名無しの遠征民')}</span>
							<span>タップで詳細・回答を見る</span>
						</div>
						<div class="ym-card-actions">
							<button type="button" class="ym-btn-add-unified" data-answer-question="${q.id}">助っ人としてお店を教える</button>
							<button type="button" class="ym-btn-secondary" data-share-question="${q.id}">𝕏 で共有</button>
						</div>
					</article>
				`;
			}).join('')
			: '<div class="ym-card" style="text-align:center; color:#64748b;">条件に一致するお助け募集はまだありません。</div>';

		panel.innerHTML = `
			<div class="ym-toolbar-row">
				<span class="ym-count-label">お助け募集 ${list.length}件</span>
				<select id="ym-sort-questions" class="ym-sort-select">
					<option value="recommended" ${state.sortBy.questions === 'recommended' ? 'selected' : ''}>おすすめ順（急募優先）</option>
					<option value="few_answers" ${state.sortBy.questions === 'few_answers' ? 'selected' : ''}>回答が少ない順</option>
					<option value="many_answers" ${state.sortBy.questions === 'many_answers' ? 'selected' : ''}>回答が多い順</option>
					<option value="newest" ${state.sortBy.questions === 'newest' ? 'selected' : ''}>新着順</option>
				</select>
			</div>
			${cardsHtml}
		`;
	}

	function openQuestionDetailModal(questionId, pushHistory = true) {
		const q = getQuestionById(questionId);
		if (!q) return;
		updateUrlParam('q', q.id, pushHistory);

		const v = getVenueById(q.venue_id);
		const cat = CATEGORIES[q.category] || CATEGORIES.other;
		const timeObj = TIME_SLOTS[q.time_slot] || TIME_SLOTS.anytime;
		const answers = getAnswersForQuestion(q.id);
		const canManage = canManageQuestion(q);

		const staticTags = [
			`${cat.icon} ${cat.label}`,
			timeObj.label,
			PARTY_LABELS[q.party_size] || '',
			TRANSPORT_LABELS[q.transport] || '',
			...(q.extra && Array.isArray(q.extra.tags) ? q.extra.tags.map(t => TAG_LABELS[t] || t) : [])
		].filter(Boolean);

		const statusBtnHtml = canManage
			? (q.is_closed
				? `<button type="button" class="ym-btn-secondary" data-toggle-close-q="${q.id}" data-reopen="1">募集を再開する</button>`
				: `<button type="button" class="ym-btn-secondary" data-toggle-close-q="${q.id}" data-reopen="0">解決済みにする</button>`)
			: '';

		const answersHtml = answers.length
			? answers.map(({ spot, report }) => {
				const sCat = CATEGORIES[spot.category] || CATEGORIES.other;
				const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(spot.place_name)}&destination_place_id=${encodeURIComponent(spot.google_place_id || '')}&travelmode=walking`;
				return `
					<div class="ym-answer-item">
						<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
							<strong style="font-size:13.5px;">${sCat.icon} ${escapeHtml(spot.place_name)}</strong>
							<span style="font-size:11px; color:#64748b;">助っ人: ${escapeHtml(report.nickname || '名無しの遠征民')}</span>
						</div>
						${spot.address ? `<div style="font-size:11px; color:#64748b; margin-bottom:4px;">${escapeHtml(spot.address)}</div>` : ''}
						<p style="margin:0 0 8px; font-size:12.5px; color:#1a1a1a;">${escapeHtml(report.comment)}</p>
						<div style="display:flex; gap:6px; flex-wrap:wrap;">
							<button type="button" class="ym-btn-secondary" data-focus-spot="${spot.id}">地図で見る</button>
							<a href="${dirUrl}" target="_blank" rel="noopener" class="ym-btn-secondary">経路 ↗</a>
							<button type="button" class="ym-btn-add-unified" style="padding:6px 10px; font-size:11.5px;" data-add-candidate-spot="${spot.id}">＋ しおり候補へ</button>
						</div>
					</div>
				`;
			}).join('')
			: '<p style="font-size:12.5px; color:#64748b;">まだ回答店舗はありません。最初の助っ人になりませんか？</p>';

		const bodyEl = document.getElementById('ym-q-detail-body');
		bodyEl.innerHTML = `
			<div class="ym-badge-row" style="margin-bottom:6px;">
				<span class="ym-status-badge ${q.is_closed ? 'ym-status-closed' : (q.is_urgent ? 'ym-status-urgent' : 'ym-status-open')}">
					${q.is_closed ? '解決済み' : (q.is_urgent ? '当日急募' : '回答募集中')}
				</span>
				${v ? `<span class="ym-venue-badge">${escapeHtml(v.name)}</span>` : ''}
			</div>
			<h3 style="margin:0 0 6px; font-size:16px; font-weight:800;">${escapeHtml(q.title)}</h3>
			<p style="margin:0 0 8px; font-size:13.5px; line-height:1.6; color:#334155; white-space:pre-wrap;">${escapeHtml(q.body)}</p>
			<div class="ym-static-tags-wrap">
				${staticTags.map(t => `<span class="ym-static-tag">${escapeHtml(t)}</span>`).join('')}
			</div>
			<div style="font-size:11.5px; color:#64748b; margin-bottom:10px;">
				質問者: ${escapeHtml(q.nickname || '名無しの遠征民')}
			</div>
			<div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
				<button type="button" class="ym-btn-add-unified" data-answer-question="${q.id}">助っ人としてお店を教える</button>
				<button type="button" class="ym-btn-secondary" data-share-question="${q.id}">𝕏 で共有</button>
				${statusBtnHtml}
			</div>
			<div class="ym-q-detail-answers">
				<h4 style="margin:0 0 8px; font-size:13.5px; font-weight:800;">寄せられた回答店舗（${answers.length}件）</h4>
				${answersHtml}
			</div>
		`;

		document.getElementById('ym-q-detail-modal').classList.add('open');
	}

	/**
	 * 「助っ人としてお店を教える」モーダル（Places API New + AdvancedMarkerElement 対応）
	 */
	function openHelperAnswerModal(questionId) {
		const q = getQuestionById(questionId);
		if (!q) return;
		state.helperQuestionId = q.id;
		state.helperSelectedPlace = null;

		const v = getVenueById(q.venue_id) || getVenueById(state.selectedVenueId) || state.venues[0];
		const summaryEl = document.getElementById('ym-helper-q-summary');
		summaryEl.innerHTML = `
			<p class="ym-helper-q-summary-title">募集：${escapeHtml(q.title)}</p>
			<p class="ym-helper-q-summary-body">${escapeHtml(q.body)}</p>
		`;

		document.getElementById('ym-helper-form').reset();
		document.getElementById('ym-helper-selected-badge').textContent = '';
		const acList = document.getElementById('ym-helper-autocomplete-list');
		if (acList) {
			acList.innerHTML = '';
			acList.classList.remove('open');
		}
		if (state.auth && state.auth.username) {
			document.getElementById('ym-helper-nickname').value = state.auth.username;
		}

		const existingAnswerIds = new Set(getAnswersForQuestion(q.id).map(a => Number(a.spot.id)));
		const venueSpots = state.spots.filter(s => v && Number(s.venue_id) === Number(v.id));
		const existingAnswers = getAnswersForQuestion(q.id).map(a => a.spot);
		const candidateMap = new Map();
		existingAnswers.forEach(s => candidateMap.set(s.id, s));
		venueSpots.forEach(s => candidateMap.set(s.id, s));
		const pinCandidates = Array.from(candidateMap.values()).slice(0, 15);

		const stripEl = document.getElementById('ym-helper-pin-strip');
		stripEl.innerHTML = pinCandidates.length
			? pinCandidates.map(s => {
				const isAns = existingAnswerIds.has(Number(s.id));
				return `<button type="button" class="ym-helper-pin-chip ${isAns ? 'is-existing-answer' : ''}" data-pick-existing-spot="${s.id}">${isAns ? '★回答済: ' : ''}${escapeHtml(s.place_name)}</button>`;
			}).join('')
			: '<span style="font-size:11px; color:#64748b;">周辺の登録済みピンはまだありません。地図タップまたは下の検索窓から選択できます。</span>';

		document.getElementById('ym-helper-modal').classList.add('open');

		setTimeout(() => initHelperGoogleMap(v, pinCandidates, existingAnswerIds), 60);
	}

	async function setHelperSelectionMarker(lat, lng, title) {
		if (!state.helperMap || !lat || !lng) return;
		const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
		if (state.helperSelectionMarker) {
			state.helperSelectionMarker.map = null;
		}
		state.helperSelectionMarker = new AdvancedMarkerElement({
			position: { lat: Number(lat), lng: Number(lng) },
			map: state.helperMap,
			title: title || '選択中の地点',
			content: createAdvMarkerBadge('選択中', 'is-selected')
		});
		state.helperMap.panTo({ lat: Number(lat), lng: Number(lng) });
	}

	async function initHelperGoogleMap(venue, pinCandidates, existingAnswerIds) {
		const mapEl = document.getElementById('ym-helper-google-map');
		if (!mapEl) return;
		const ready = await waitForGoogleMaps();
		if (!ready) {
			mapEl.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:12px;color:#64748b;padding:12px;text-align:center;">Googleマップ未接続のため、下の検索・店名入力欄からお店を登録してください。</div>';
			return;
		}

		const { Map } = await google.maps.importLibrary('maps');
		const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
		const { Place } = await google.maps.importLibrary('places');

		const center = venue && venue.lat ? { lat: Number(venue.lat), lng: Number(venue.lng) } : { lat: 35.6812, lng: 139.7671 };
		state.helperMap = new Map(mapEl, {
			center,
			zoom: 15,
			mapId: 'DEMO_MAP_ID',
			mapTypeControl: false,
			streetViewControl: false,
			fullscreenControl: false,
			clickableIcons: true
		});

		state.helperMarkers.forEach(m => {
			m.map = null;
		});
		state.helperMarkers = [];
		if (state.helperSelectionMarker) {
			state.helperSelectionMarker.map = null;
			state.helperSelectionMarker = null;
		}

		if (venue && venue.lat) {
			state.helperMarkers.push(new AdvancedMarkerElement({
				position: center,
				map: state.helperMap,
				title: venue.name,
				content: createAdvMarkerBadge('⚡ 会場', 'is-venue')
			}));
		}

		pinCandidates.forEach(s => {
			if (!s.lat || !s.lng) return;
			const isAns = existingAnswerIds.has(Number(s.id));
			const marker = new AdvancedMarkerElement({
				position: { lat: Number(s.lat), lng: Number(s.lng) },
				map: state.helperMap,
				title: s.place_name,
				content: createAdvMarkerBadge(isAns ? '★ 回答済' : '📍 登録済', isAns ? 'is-answered' : '')
			});
			marker.addListener('gmp-click', () => selectExistingSpotForHelper(s));
			state.helperMarkers.push(marker);
		});

		// 地図上のスポット（POI）および任意地点タップに対応（Places API New の Place クラス使用）
		state.helperMap.addListener('click', async ev => {
			if (ev.placeId) {
				ev.stop();
				const badgeEl = document.getElementById('ym-helper-selected-badge');
				badgeEl.textContent = '店舗情報を取得中...';
				try {
					const place = new Place({ id: ev.placeId, requestedLanguage: 'ja' });
					await place.fetchFields({ fields: ['id', 'displayName', 'formattedAddress', 'location'] });
					const lat = place.location ? place.location.lat() : (ev.latLng ? ev.latLng.lat() : 0);
					const lng = place.location ? place.location.lng() : (ev.latLng ? ev.latLng.lng() : 0);
					const name = place.displayName || '';
					state.helperSelectedPlace = {
						existing_spot_id: 0,
						place_name: name,
						address: place.formattedAddress || '',
						google_place_id: place.id || ev.placeId,
						lat,
						lng
					};
					document.getElementById('ym-helper-place-search').value = name;
					badgeEl.textContent = `地図から選択中：${name}`;
					document.querySelectorAll('.ym-helper-pin-chip').forEach(c => c.classList.remove('active'));
					await setHelperSelectionMarker(lat, lng, name);
				} catch (err) {
					console.error(err);
					badgeEl.textContent = '※店舗詳細を取得できませんでした。検索窓から店名を入力してください。';
				}
			} else if (ev.latLng) {
				// POIアイコンがない場所をタップした場合でも座標を保持して選択可能にする
				const lat = ev.latLng.lat();
				const lng = ev.latLng.lng();
				const currentName = document.getElementById('ym-helper-place-search').value.trim();
				state.helperSelectedPlace = {
					existing_spot_id: 0,
					place_name: currentName,
					address: '',
					google_place_id: '',
					lat,
					lng
				};
				document.getElementById('ym-helper-selected-badge').textContent = '地図の指定地点を選択中（上の欄に店名を入力してください）';
				document.querySelectorAll('.ym-helper-pin-chip').forEach(c => c.classList.remove('active'));
				await setHelperSelectionMarker(lat, lng, currentName || '指定地点');
			}
		});
	}

	/**
	 * Places API (New) の AutocompleteSuggestion を使った検索バー候補表示のセットアップ
	 */
	function bindPlacesAutocompleteInput(inputId, listId, getBiasVenueFn, onSelectPlaceFn) {
		const inputEl = document.getElementById(inputId);
		const listEl = document.getElementById(listId);
		if (!inputEl || !listEl || inputEl.dataset.newAcBound) return;
		inputEl.dataset.newAcBound = '1';

		let debounceTimer = null;
		let isComposing = false;

		inputEl.addEventListener('compositionstart', () => {
			isComposing = true;
		});
		inputEl.addEventListener('compositionend', () => {
			isComposing = false;
			triggerSearch();
		});

		inputEl.addEventListener('input', () => {
			if (isComposing) return;
			triggerSearch();
		});

		function triggerSearch() {
			clearTimeout(debounceTimer);
			const query = inputEl.value.trim();
			if (query.length < 1) {
				listEl.innerHTML = '';
				listEl.classList.remove('open');
				return;
			}
			debounceTimer = setTimeout(() => fetchSuggestions(query), 260);
		}

		async function fetchSuggestions(query) {
			const ready = await waitForGoogleMaps(2000);
			if (!ready) return;

			try {
				const { AutocompleteSuggestion, AutocompleteSessionToken } = await google.maps.importLibrary('places');
				if (!state.placesSessionToken) {
					state.placesSessionToken = new AutocompleteSessionToken();
				}

				const venue = getBiasVenueFn();
				const request = {
					input: query,
					sessionToken: state.placesSessionToken,
					includedRegionCodes: ['jp'],
					requestedLanguage: 'ja'
				};
				if (venue && venue.lat && venue.lng) {
					request.locationBias = {
						center: { lat: Number(venue.lat), lng: Number(venue.lng) },
						radius: 5000
					};
				}

				const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
				if (!suggestions || !suggestions.length) {
					listEl.innerHTML = '';
					listEl.classList.remove('open');
					return;
				}

				listEl.innerHTML = suggestions
					.filter(s => s.placePrediction)
					.slice(0, 6)
					.map((s, idx) => {
						const pred = s.placePrediction;
						const mainText = pred.mainText ? pred.mainText.toString() : (pred.text ? pred.text.toString() : '');
						const subText = pred.secondaryText ? pred.secondaryText.toString() : '';
						return `
							<button type="button" class="ym-autocomplete-item" data-ac-idx="${idx}">
								<span class="ym-autocomplete-main">${escapeHtml(mainText)}</span>
								${subText ? `<span class="ym-autocomplete-sub">${escapeHtml(subText)}</span>` : ''}
							</button>
						`;
					})
					.join('');

				listEl._suggestions = suggestions.filter(s => s.placePrediction).slice(0, 6);
				listEl.classList.add('open');
			} catch (err) {
				console.error('AutocompleteSuggestion error:', err);
			}
		}

		listEl.addEventListener('click', async e => {
			const itemBtn = e.target.closest('[data-ac-idx]');
			if (!itemBtn || !listEl._suggestions) return;
			const idx = Number(itemBtn.dataset.acIdx);
			const chosen = listEl._suggestions[idx];
			if (!chosen || !chosen.placePrediction) return;

			listEl.classList.remove('open');
			try {
				const place = chosen.placePrediction.toPlace();
				await place.fetchFields({ fields: ['id', 'displayName', 'formattedAddress', 'location'] });
				state.placesSessionToken = null; // セッション完了

				const placeData = {
					existing_spot_id: 0,
					place_name: place.displayName || inputEl.value.trim(),
					address: place.formattedAddress || '',
					google_place_id: place.id || '',
					lat: place.location ? place.location.lat() : 0,
					lng: place.location ? place.location.lng() : 0
				};
				inputEl.value = placeData.place_name;
				await onSelectPlaceFn(placeData);
			} catch (err) {
				console.error('Place fetchFields error:', err);
			}
		});
	}

	async function selectExistingSpotForHelper(spot) {
		state.helperSelectedPlace = {
			existing_spot_id: spot.id,
			place_name: spot.place_name,
			address: spot.address || '',
			google_place_id: spot.google_place_id || '',
			lat: Number(spot.lat || 0),
			lng: Number(spot.lng || 0)
		};
		document.getElementById('ym-helper-place-search').value = spot.place_name;
		document.getElementById('ym-helper-selected-badge').textContent = `登録済み店舗を選択中：${spot.place_name}`;
		const acList = document.getElementById('ym-helper-autocomplete-list');
		if (acList) acList.classList.remove('open');

		document.querySelectorAll('.ym-helper-pin-chip').forEach(c => {
			c.classList.toggle('active', Number(c.dataset.pickExistingSpot) === Number(spot.id));
		});
		if (spot.lat && spot.lng) {
			await setHelperSelectionMarker(spot.lat, spot.lng, spot.place_name);
		}
	}

	function renderSpotsTab(panel) {
		const list = getFilteredSpots().slice().sort((a, b) => {
			const mode = state.sortBy.spots;
			if (mode === 'likes') return (b.likes_count || 0) - (a.likes_count || 0);
			if (mode === 'quiet') return ((a.crowd_stats && a.crowd_stats.total_groups) || 0) - ((b.crowd_stats && b.crowd_stats.total_groups) || 0);
			return b.id - a.id;
		});

		const cardsHtml = list.length
			? list.map(s => {
				const cat = CATEGORIES[s.category] || CATEGORIES.other;
				const v = getVenueById(s.venue_id);
				const groups = (s.crowd_stats && s.crowd_stats.total_groups) || 0;
				const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(s.place_name)}&destination_place_id=${encodeURIComponent(s.google_place_id || '')}&travelmode=walking`;
				return `
					<article class="ym-card">
						<div class="ym-card-top">
							<div class="ym-badge-row">
								<span class="ym-venue-badge">${cat.icon} ${cat.shortLabel}</span>
								${v ? `<span class="ym-venue-badge">${escapeHtml(v.name)}</span>` : ''}
							</div>
							<span style="font-size:11px; color:#64748b;">予定 ${groups}組</span>
						</div>
						<h3 class="ym-card-title">${escapeHtml(s.place_name)}</h3>
						<p class="ym-card-body">${escapeHtml(s.comment)}</p>
						<div class="ym-card-actions">
							<button type="button" class="ym-btn-secondary" data-focus-spot="${s.id}">地図で見る</button>
							<a href="${dirUrl}" target="_blank" rel="noopener" class="ym-btn-secondary">経路 ↗</a>
							<button type="button" class="ym-btn-add-unified" data-add-candidate-spot="${s.id}">＋ しおり候補へ</button>
							<button type="button" class="ym-btn-secondary" data-like-spot="${s.id}">👍 ${s.likes_count || 0}</button>
						</div>
					</article>
				`;
			}).join('')
			: '<div class="ym-card" style="text-align:center; color:#64748b;">登録されている寄り道スポットはまだありません。</div>';

		panel.innerHTML = `
			<div class="ym-toolbar-row">
				<span class="ym-count-label">スポット ${list.length}件</span>
				<select id="ym-sort-spots" class="ym-sort-select">
					<option value="newest" ${state.sortBy.spots === 'newest' ? 'selected' : ''}>新着順</option>
					<option value="likes" ${state.sortBy.spots === 'likes' ? 'selected' : ''}>助かった順</option>
					<option value="quiet" ${state.sortBy.spots === 'quiet' ? 'selected' : ''}>穴場順（予定組数少）</option>
				</select>
			</div>
			${cardsHtml}
		`;
	}

	function renderPlansTab(panel) {
		if (state.activeShiori) {
			renderShioriWorkspace(panel, state.activeShiori);
			return;
		}

		const plans = state.publicPlans.slice().sort((a, b) => {
			if (state.sortBy.plans === 'likes') return (b.likes_count || 0) - (a.likes_count || 0);
			return b.id - a.id;
		});

		const listHtml = plans.length
			? plans.map(pl => {
				const v = getVenueById(pl.venue_id);
				return `
					<article class="ym-card">
						<div class="ym-card-top">
							<div class="ym-badge-row">
								${v ? `<span class="ym-venue-badge">${escapeHtml(v.name)}</span>` : ''}
								<span class="ym-venue-badge">${pl.days_count}日間</span>
							</div>
							<span style="font-size:11px; color:#64748b;">作成: ${escapeHtml(pl.owner_username)}</span>
						</div>
						<h3 class="ym-card-title">${escapeHtml(pl.title)}</h3>
						<div class="ym-card-actions">
							<button type="button" class="ym-btn-secondary" data-open-shiori-code="${escapeHtml(pl.share_code)}">しおりを開く</button>
						</div>
					</article>
				`;
			}).join('')
			: '<div class="ym-card" style="text-align:center; color:#64748b;">公開されているしおりはまだありません。</div>';

		panel.innerHTML = `
			<div class="ym-toolbar-row">
				<span class="ym-count-label">みんなの旅のしおり</span>
				<button type="button" id="ym-open-create-shiori-btn" class="ym-btn-add-unified">＋ 新しくしおりを作る</button>
			</div>
			${listHtml}
		`;
	}

	function renderShioriWorkspace(panel, plan) {
		const v = getVenueById(plan.venue_id);
		const owner = isShioriOwner(plan);
		const daysCount = Math.max(1, Number(plan.days_count || 1));
		if (state.activeShioriDay > daysCount) state.activeShioriDay = 1;

		let currentDayDate = '';
		const dayTabsHtml = Array.from({ length: daysCount }, (_, i) => {
			const dayNum = i + 1;
			let dateText = '';
			if (plan.start_date) {
				const d = new Date(plan.start_date + 'T00:00:00');
				if (!isNaN(d.getTime())) {
					d.setDate(d.getDate() + i);
					const yyyy = d.getFullYear();
					const mm = String(d.getMonth() + 1).padStart(2, '0');
					const dd = String(d.getDate()).padStart(2, '0');
					if (dayNum === state.activeShioriDay) {
						currentDayDate = `${yyyy}-${mm}-${dd}`;
					}
					dateText = ` (${d.getMonth() + 1}/${d.getDate()})`;
				}
			}
			return `<button type="button" class="ym-day-tab ${state.activeShioriDay === dayNum ? 'active' : ''}" data-shiori-day="${dayNum}">${dayNum}日目${dateText}</button>`;
		}).join('');

		const isLiveDay = Boolean(v && v.event_dates && currentDayDate && v.event_dates.includes(currentDayDate));
		const openHourPrefix = (v && v.open_time) ? v.open_time.slice(0, 2) : '';
		const startHourPrefix = (v && v.start_time) ? v.start_time.slice(0, 2) : '';

		const allItems = plan.items || [];
		const candidates = allItems
			.map((it, idx) => ({ it, idx }))
			.filter(({ it }) => it.item_type === 'candidate' || !it.custom_time);

		const dayScheduled = allItems
			.map((it, idx) => ({ it, idx }))
			.filter(({ it }) => it.item_type !== 'candidate' && Number(it.day_number || 1) === state.activeShioriDay && it.custom_time);

		const candidatesHtml = candidates.length
			? candidates.map(({ it, idx }) => {
				const spot = it.spot_id ? getSpotById(it.spot_id) : null;
				const label = spot ? spot.place_name : (it.custom_title || '候補地点');
				const isTapSelected = state.selectedCandidateIndex === idx;
				return `
					<div class="ym-candidate-chip ${isTapSelected ? 'selected-for-tap' : ''}" draggable="${owner ? 'true' : 'false'}" data-drag-item-idx="${idx}">
						<span>${escapeHtml(label)}</span>
						${owner ? `<button type="button" class="ym-btn-secondary" style="padding:2px 6px; font-size:10.5px;" data-tap-select-candidate="${idx}">${isTapSelected ? '時間枠をタップ' : '配置'}</button>` : ''}
						${owner ? `<button type="button" style="border:none; background:none; color:#64748b; cursor:pointer; font-weight:700;" data-remove-shiori-item="${idx}">×</button>` : ''}
					</div>
				`;
			}).join('')
			: '<span style="font-size:11.5px; color:#64748b;">候補ストックは空です。「マップ・一覧から店舗を探す」または「予定・地点を追加する」から追加できます。</span>';

		const calendarRowsHtml = HOURS_LIST.map(hour => {
			const hourPrefix = hour.slice(0, 2);
			const slotEvents = dayScheduled.filter(({ it }) => String(it.custom_time || '').startsWith(hourPrefix));
			const eventsHtml = slotEvents.map(({ it, idx }) => {
				const spot = it.spot_id ? getSpotById(it.spot_id) : null;
				const title = spot ? spot.place_name : (it.custom_title || '予定');
				return `
					<div class="ym-cal-event-card" draggable="${owner ? 'true' : 'false'}" data-drag-item-idx="${idx}">
						<div class="ym-cal-event-head">
							<span>${escapeHtml(it.custom_time)} ${escapeHtml(title)}</span>
							${owner ? `<button type="button" style="border:none; background:none; color:#64748b; cursor:pointer;" data-remove-shiori-item="${idx}">削除</button>` : ''}
						</div>
						${it.memo ? `<div style="font-size:11.5px; color:#475569; margin-top:2px;">${escapeHtml(it.memo)}</div>` : ''}
					</div>
				`;
			}).join('');

			let liveBadge = '';
			if (isLiveDay && hourPrefix === openHourPrefix) {
				liveBadge = `<span class="ym-cal-live-badge">開場 ${escapeHtml(v.open_time)}</span>`;
			} else if (isLiveDay && hourPrefix === startHourPrefix) {
				liveBadge = `<span class="ym-cal-live-badge">開演 ${escapeHtml(v.start_time)}</span>`;
			}

			const tapReadyClass = (owner && state.selectedCandidateIndex !== null) ? 'tap-target-ready' : '';
			return `
				<div class="ym-cal-row ${tapReadyClass}" data-cal-hour="${hour}">
					<div class="ym-cal-hour">
						<span>${hour}</span>
						${liveBadge}
					</div>
					<div class="ym-cal-slot-body">
						${eventsHtml || `<span class="ym-cal-empty-hint">${owner ? (state.selectedCandidateIndex !== null ? 'タップしてここに配置' : 'ドラッグまたはタップで追加') : ''}</span>`}
					</div>
				</div>
			`;
		}).join('');

		panel.innerHTML = `
			<div class="ym-shiori-workspace">
				<div class="ym-shiori-top-nav">
					<button type="button" id="ym-back-to-browse-btn" class="ym-btn-secondary">← マップ・一覧から店舗を探す</button>
					<div style="display:flex; gap:6px; flex-wrap:wrap;">
						<button type="button" id="ym-copy-shiori-url-btn" class="ym-btn-secondary">共有URLコピー</button>
						${owner ? `<button type="button" id="ym-shiori-add-point-btn" class="ym-btn-add-unified">＋ 予定・地点を追加する</button>` : ''}
					</div>
				</div>

				<div style="margin-bottom:10px;">
					<div style="font-size:11px; color:#64748b;">${v ? escapeHtml(v.name) : ''} / 作成: ${escapeHtml(plan.owner_username)}</div>
					<h2 style="margin:2px 0 0; font-size:16px; font-weight:800;">${escapeHtml(plan.title)}</h2>
				</div>

				<div class="ym-day-tabs">${dayTabsHtml}</div>

				<div class="ym-candidate-box">
					<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
						<strong style="font-size:12px;">候補ストック（カレンダーへドラッグまたはタップ配置）</strong>
						${owner ? `<button type="button" id="ym-shiori-add-candidate-btn" class="ym-btn-add-unified">＋ 予定・地点を追加する</button>` : ''}
					</div>
					<div class="ym-candidate-list">${candidatesHtml}</div>
				</div>

				<div class="ym-time-calendar" id="ym-time-calendar">
					${calendarRowsHtml}
				</div>
			</div>
		`;
	}

	function renderActiveShioriDock() {
		const wrap = document.getElementById('ym-active-shiori-dock-wrap');
		if (!wrap) return;
		if (!state.activeShiori || state.activeTab === 'plans') {
			wrap.innerHTML = '';
			return;
		}
		wrap.innerHTML = `
			<div class="ym-active-shiori-dock">
				<span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">編集中: ${escapeHtml(state.activeShiori.title)}</span>
				<button type="button" id="ym-return-shiori-btn" style="background:#fff; color:#1a1a1a; border:none; border-radius:4px; padding:4px 8px; font-size:11px; font-weight:800; cursor:pointer; flex-shrink:0;">しおりへ戻る</button>
			</div>
		`;
	}

	function openCreateShioriModal() {
		const vSelect = document.getElementById('ym-shiori-venue');
		if (state.selectedVenueId > 0) {
			vSelect.value = String(state.selectedVenueId);
		}
		syncShioriDefaultDateFromVenue();
		document.getElementById('ym-shiori-multiday-toggle').checked = false;
		document.getElementById('ym-shiori-multiday-wrap').style.display = 'none';
		document.getElementById('ym-shiori-single-date-wrap').style.display = 'block';
		document.getElementById('ym-create-shiori-modal').classList.add('open');
	}

	function syncShioriDefaultDateFromVenue() {
		const vid = Number(document.getElementById('ym-shiori-venue').value || 0);
		const v = getVenueById(vid);
		const dates = (v && v.event_dates && v.event_dates.length) ? v.event_dates : [new Date().toISOString().slice(0, 10)];
		const defaultDate = dates[0];
		const lastEventDate = dates[dates.length - 1];

		document.getElementById('ym-shiori-visit-date').value = defaultDate;
		document.getElementById('ym-shiori-start-date').value = defaultDate;
		document.getElementById('ym-shiori-end-date').value = lastEventDate;

		const titleInput = document.getElementById('ym-shiori-title');
		if ((!titleInput.value || titleInput.dataset.autoTitle === '1') && v) {
			titleInput.value = `${v.name} 遠征しおり`;
			titleInput.dataset.autoTitle = '1';
		}
		updateMultiDayPreview();
	}

	async function persistActiveShiori() {
		if (!state.activeShiori) return;
		const p = state.activeShiori;
		const res = await apiFetch('/shiori', {
			method: 'POST',
			body: JSON.stringify({
				share_code: p.share_code,
				is_guest: state.auth ? 0 : 1,
				username: state.auth ? state.auth.username : '',
				password: state.auth ? state.auth.password : '',
				title: p.title,
				venue_id: p.venue_id,
				start_date: p.start_date,
				days_count: p.days_count,
				is_public: p.is_public,
				items: p.items || []
			})
		});
		if (res && res.plan) {
			state.activeShiori = res.plan;
			applyPayload(res.payload);
			renderActivePanel();
		}
	}

	function bindGlobalEvents() {
		// Places API (New) オートコンプリートのバインド（助っ人モーダル & スポット登録モーダル）
		bindPlacesAutocompleteInput(
			'ym-helper-place-search',
			'ym-helper-autocomplete-list',
			() => {
				const q = getQuestionById(state.helperQuestionId);
				return q ? getVenueById(q.venue_id) : getVenueById(state.selectedVenueId);
			},
			async placeData => {
				state.helperSelectedPlace = placeData;
				document.getElementById('ym-helper-selected-badge').textContent = `選択中：${placeData.place_name}`;
				document.querySelectorAll('.ym-helper-pin-chip').forEach(c => c.classList.remove('active'));
				if (placeData.lat && placeData.lng) {
					await setHelperSelectionMarker(placeData.lat, placeData.lng, placeData.place_name);
					if (state.helperMap) state.helperMap.setZoom(16);
				}
			}
		);

		bindPlacesAutocompleteInput(
			'ym-spot-name',
			'ym-spot-autocomplete-list',
			() => {
				const vid = Number(document.getElementById('ym-spot-venue').value || 0);
				return getVenueById(vid) || getVenueById(state.selectedVenueId);
			},
			async placeData => {
				state.spotSelectedPlace = placeData;
				document.getElementById('ym-spot-selected-badge').textContent = `地図データ取得済み：${placeData.place_name}`;
			}
		);

		// ブラウザの戻る／進む操作とURLパラメータ（?q= / ?shiori=）同期
		window.addEventListener('popstate', () => {
			const params = new URLSearchParams(window.location.search);
			const qId = Number(params.get('q') || 0);
			if (qId > 0) {
				openQuestionDetailModal(qId, false);
			} else {
				document.getElementById('ym-q-detail-modal').classList.remove('open');
			}
		});

		// 会場変更
		document.getElementById('ym-venue-select').addEventListener('change', async e => {
			state.selectedVenueId = Number(e.target.value || 0);
			const v = getVenueById(state.selectedVenueId);
			if (state.mainMap && v && v.lat) {
				state.mainMap.panTo({ lat: Number(v.lat), lng: Number(v.lng) });
				state.mainMap.setZoom(14);
			}
			await refreshMainMapPins();
			renderActivePanel();
		});

		// 種類・時間チップ
		document.getElementById('ym-cat-filter-row').addEventListener('click', async e => {
			const btn = e.target.closest('[data-filter-cat]');
			if (!btn) return;
			state.selectedCategory = btn.dataset.filterCat;
			document.querySelectorAll('#ym-cat-filter-row .ym-filter-chip').forEach(c => c.classList.remove('active'));
			btn.classList.add('active');
			await refreshMainMapPins();
			renderActivePanel();
		});

		document.getElementById('ym-time-filter-row').addEventListener('click', async e => {
			const btn = e.target.closest('[data-filter-time]');
			if (!btn) return;
			state.selectedTimeSlot = btn.dataset.filterTime;
			document.querySelectorAll('#ym-time-filter-row .ym-filter-chip').forEach(c => c.classList.remove('active'));
			btn.classList.add('active');
			await refreshMainMapPins();
			renderActivePanel();
		});

		// 3タブ切り替え
		document.querySelector('.ym-tabs').addEventListener('click', e => {
			const btn = e.target.closest('.ym-tab-btn');
			if (!btn) return;
			state.activeTab = btn.dataset.tab;
			syncTabButtons();
			renderActivePanel();
			renderActiveShioriDock();
		});

		// GPS現在地
		document.getElementById('ym-gps-btn').addEventListener('click', () => {
			if (!navigator.geolocation || !state.mainMap) return;
			navigator.geolocation.getCurrentPosition(pos => {
				state.mainMap.panTo({ lat: pos.coords.latitude, lng: pos.coords.longitude });
				state.mainMap.setZoom(15);
			});
		});

		// ヘッダーボタン
		document.getElementById('ym-open-help-btn').addEventListener('click', () => {
			document.getElementById('ym-help-modal').classList.add('open');
		});
		document.getElementById('ym-open-auth-btn').addEventListener('click', () => {
			document.getElementById('ym-auth-modal').classList.add('open');
		});

		// 右下FAB
		document.getElementById('ym-fab-question').addEventListener('click', () => {
			if (state.selectedVenueId > 0) {
				document.getElementById('ym-q-venue').value = String(state.selectedVenueId);
			}
			if (state.auth && state.auth.username) {
				document.getElementById('ym-q-nickname').value = state.auth.username;
			}
			document.getElementById('ym-question-modal').classList.add('open');
		});
		document.getElementById('ym-fab-spot').addEventListener('click', () => {
			state.spotSelectedPlace = null;
			document.getElementById('ym-spot-mode').value = 'public_spot';
			document.getElementById('ym-spot-modal-title').textContent = 'おすすめ地点を登録する';
			document.getElementById('ym-spot-selected-badge').textContent = '';
			const acList = document.getElementById('ym-spot-autocomplete-list');
			if (acList) acList.classList.remove('open');
			if (state.selectedVenueId > 0) {
				document.getElementById('ym-spot-venue').value = String(state.selectedVenueId);
			}
			document.getElementById('ym-spot-modal').classList.add('open');
		});

		// モーダル閉じる
		document.body.addEventListener('click', e => {
			const closeBtn = e.target.closest('[data-close-modal]');
			if (closeBtn) {
				const modalId = closeBtn.dataset.closeModal;
				document.getElementById(modalId).classList.remove('open');
				if (modalId === 'ym-q-detail-modal') {
					updateUrlParam('q', null);
				}
			}
		});

		// プッシュボタングループ選択共通
		['ym-helper-cat-grid', 'ym-q-cat-grid', 'ym-q-time-grid', 'ym-spot-cat-grid'].forEach(gridId => {
			const el = document.getElementById(gridId);
			if (!el) return;
			el.addEventListener('click', e => {
				const btn = e.target.closest('.ym-push-btn');
				if (!btn) return;
				el.querySelectorAll('.ym-push-btn').forEach(b => b.classList.remove('selected'));
				btn.classList.add('selected');
			});
		});

		document.getElementById('ym-helper-tags-grid').addEventListener('click', e => {
			const btn = e.target.closest('.ym-push-btn');
			if (btn) btn.classList.toggle('selected');
		});

		// パネル内の動的イベント委譲
		document.getElementById('ym-panel-content').addEventListener('click', async e => {
			if (e.target.id === 'ym-sort-questions' || e.target.id === 'ym-sort-spots') return;

			const answerBtn = e.target.closest('[data-answer-question]');
			if (answerBtn) {
				e.stopPropagation();
				openHelperAnswerModal(Number(answerBtn.dataset.answerQuestion));
				return;
			}

			const shareQBtn = e.target.closest('[data-share-question]');
			if (shareQBtn) {
				e.stopPropagation();
				const q = getQuestionById(Number(shareQBtn.dataset.shareQuestion));
				if (q) {
					const shareUrl = `${window.location.origin}${window.location.pathname}?q=${q.id}`;
					const text = `【お助け募集】${q.title}\n${shareUrl}\n${ymConfig.hashtag}`;
					window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
				}
				return;
			}

			const qCard = e.target.closest('[data-open-question]');
			if (qCard) {
				openQuestionDetailModal(Number(qCard.dataset.openQuestion), true);
				return;
			}

			const focusBtn = e.target.closest('[data-focus-spot]');
			if (focusBtn) {
				const s = getSpotById(Number(focusBtn.dataset.focusSpot));
				if (s && state.mainMap && s.lat && s.lng) {
					state.mainMap.panTo({ lat: Number(s.lat), lng: Number(s.lng) });
					state.mainMap.setZoom(16);
				}
				return;
			}

			const addCandBtn = e.target.closest('[data-add-candidate-spot]');
			if (addCandBtn) {
				const sid = Number(addCandBtn.dataset.addCandidateSpot);
				if (!state.activeShiori) {
					state.pendingCandidateSpotId = sid;
					openCreateShioriModal();
					return;
				}
				state.activeShiori.items = state.activeShiori.items || [];
				state.activeShiori.items.push({
					item_type: 'candidate',
					spot_id: sid,
					day_number: state.activeShioriDay,
					custom_time: '',
					custom_title: '',
					memo: ''
				});
				await persistActiveShiori();
				renderActiveShioriDock();
				alert('しおりの候補ストックに追加しました！');
				return;
			}

			const likeBtn = e.target.closest('[data-like-spot]');
			if (likeBtn) {
				const sid = Number(likeBtn.dataset.likeSpot);
				const res = await apiFetch(`/spots/${sid}/like`, { method: 'POST' });
				const sp = getSpotById(sid);
				if (sp && res) sp.likes_count = res.likes_count;
				renderActivePanel();
				return;
			}

			if (e.target.id === 'ym-open-create-shiori-btn') {
				state.pendingCandidateSpotId = 0;
				openCreateShioriModal();
				return;
			}

			const openShioriBtn = e.target.closest('[data-open-shiori-code]');
			if (openShioriBtn) {
				const code = openShioriBtn.dataset.openShioriCode;
				const res = await apiFetch(`/shiori/${encodeURIComponent(code)}`, { method: 'GET' });
				if (res && res.plan) {
					state.activeShiori = res.plan;
					state.activeShioriDay = 1;
					updateUrlParam('shiori', code, true);
					localStorage.setItem(STORAGE_KEYS.activeShioriCode, code);
					renderActivePanel();
				}
				return;
			}

			if (e.target.id === 'ym-back-to-browse-btn') {
				state.activeTab = 'spots';
				syncTabButtons();
				renderActivePanel();
				renderActiveShioriDock();
				return;
			}

			if (e.target.id === 'ym-copy-shiori-url-btn' && state.activeShiori) {
				const url = `${window.location.origin}${window.location.pathname}?shiori=${state.activeShiori.share_code}`;
				await navigator.clipboard.writeText(url);
				alert('しおりの共有URLをコピーしました！');
				return;
			}

			if (e.target.id === 'ym-shiori-add-point-btn' || e.target.id === 'ym-shiori-add-candidate-btn') {
				state.spotSelectedPlace = null;
				document.getElementById('ym-spot-mode').value = 'shiori_candidate';
				document.getElementById('ym-spot-target-hour').value = '';
				document.getElementById('ym-spot-modal-title').textContent = '予定・地点を追加する';
				document.getElementById('ym-spot-selected-badge').textContent = '';
				if (state.activeShiori && state.activeShiori.venue_id) {
					document.getElementById('ym-spot-venue').value = String(state.activeShiori.venue_id);
				}
				document.getElementById('ym-spot-modal').classList.add('open');
				return;
			}

			const dayBtn = e.target.closest('[data-shiori-day]');
			if (dayBtn) {
				state.activeShioriDay = Number(dayBtn.dataset.shioriDay);
				state.selectedCandidateIndex = null;
				renderActivePanel();
				return;
			}

			const tapCandBtn = e.target.closest('[data-tap-select-candidate]');
			if (tapCandBtn) {
				const idx = Number(tapCandBtn.dataset.tapSelectCandidate);
				state.selectedCandidateIndex = (state.selectedCandidateIndex === idx) ? null : idx;
				renderActivePanel();
				return;
			}

			const rmItemBtn = e.target.closest('[data-remove-shiori-item]');
			if (rmItemBtn && state.activeShiori) {
				const idx = Number(rmItemBtn.dataset.removeShioriItem);
				state.activeShiori.items.splice(idx, 1);
				await persistActiveShiori();
				return;
			}

			const calRow = e.target.closest('[data-cal-hour]');
			if (calRow && state.activeShiori && isShioriOwner(state.activeShiori)) {
				const hour = calRow.dataset.calHour;
				if (state.selectedCandidateIndex !== null) {
					const item = state.activeShiori.items[state.selectedCandidateIndex];
					if (item) {
						item.item_type = item.spot_id ? 'spot' : 'custom';
						item.day_number = state.activeShioriDay;
						item.custom_time = hour;
					}
					state.selectedCandidateIndex = null;
					await persistActiveShiori();
				} else if (!e.target.closest('.ym-cal-event-card')) {
					state.spotSelectedPlace = null;
					document.getElementById('ym-spot-mode').value = 'shiori_scheduled';
					document.getElementById('ym-spot-target-hour').value = hour;
					document.getElementById('ym-spot-modal-title').textContent = `${hour} に予定・地点を追加する`;
					document.getElementById('ym-spot-selected-badge').textContent = '';
					document.getElementById('ym-spot-modal').classList.add('open');
				}
			}
		});

		document.getElementById('ym-panel-content').addEventListener('change', e => {
			if (e.target.id === 'ym-sort-questions') {
				state.sortBy.questions = e.target.value;
				renderActivePanel();
			} else if (e.target.id === 'ym-sort-spots') {
				state.sortBy.spots = e.target.value;
				renderActivePanel();
			}
		});

		const panelEl = document.getElementById('ym-panel-content');
		panelEl.addEventListener('dragstart', e => {
			const dragEl = e.target.closest('[data-drag-item-idx]');
			if (!dragEl) return;
			state.dragPayload = Number(dragEl.dataset.dragItemIdx);
			if (e.dataTransfer) {
				e.dataTransfer.effectAllowed = 'move';
				e.dataTransfer.setData('text/plain', String(state.dragPayload));
			}
		});
		panelEl.addEventListener('dragover', e => {
			const calRow = e.target.closest('[data-cal-hour]');
			if (!calRow) return;
			e.preventDefault();
			calRow.classList.add('drag-over');
		});
		panelEl.addEventListener('dragleave', e => {
			const calRow = e.target.closest('[data-cal-hour]');
			if (calRow) calRow.classList.remove('drag-over');
		});
		panelEl.addEventListener('drop', async e => {
			const calRow = e.target.closest('[data-cal-hour]');
			if (!calRow || !state.activeShiori) return;
			e.preventDefault();
			calRow.classList.remove('drag-over');
			const hour = calRow.dataset.calHour;
			const idx = state.dragPayload;
			state.dragPayload = null;
			if (idx !== null && state.activeShiori.items[idx]) {
				const item = state.activeShiori.items[idx];
				item.item_type = item.spot_id ? 'spot' : 'custom';
				item.day_number = state.activeShioriDay;
				item.custom_time = hour;
				await persistActiveShiori();
			}
		});

		document.getElementById('ym-active-shiori-dock-wrap').addEventListener('click', e => {
			if (e.target.id === 'ym-return-shiori-btn') {
				state.activeTab = 'plans';
				syncTabButtons();
				renderActivePanel();
				renderActiveShioriDock();
			}
		});

		document.getElementById('ym-q-detail-body').addEventListener('click', async e => {
			const ansBtn = e.target.closest('[data-answer-question]');
			if (ansBtn) {
				openHelperAnswerModal(Number(ansBtn.dataset.answerQuestion));
				return;
			}
			const shareQBtn = e.target.closest('[data-share-question]');
			if (shareQBtn) {
				const q = getQuestionById(Number(shareQBtn.dataset.shareQuestion));
				if (q) {
					const shareUrl = `${window.location.origin}${window.location.pathname}?q=${q.id}`;
					const text = `【お助け募集】${q.title}\n${shareUrl}\n${ymConfig.hashtag}`;
					window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
				}
				return;
			}
			const toggleBtn = e.target.closest('[data-toggle-close-q]');
			if (toggleBtn) {
				const qid = Number(toggleBtn.dataset.toggleCloseQ);
				const reopen = Number(toggleBtn.dataset.reopen || 0);
				try {
					const res = await apiFetch(`/questions/${qid}/close`, {
						method: 'POST',
						body: JSON.stringify({
							reopen,
							auth_username: state.auth ? state.auth.username : '',
							auth_password: state.auth ? state.auth.password : ''
						})
					});
					applyPayload(res.payload);
					openQuestionDetailModal(qid, false);
					renderActivePanel();
				} catch (err) {
					alert(err.message);
				}
				return;
			}
			const addCandBtn = e.target.closest('[data-add-candidate-spot]');
			if (addCandBtn) {
				const sid = Number(addCandBtn.dataset.addCandidateSpot);
				document.getElementById('ym-q-detail-modal').classList.remove('open');
				updateUrlParam('q', null);
				if (!state.activeShiori) {
					state.pendingCandidateSpotId = sid;
					openCreateShioriModal();
					return;
				}
				state.activeShiori.items = state.activeShiori.items || [];
				state.activeShiori.items.push({
					item_type: 'candidate',
					spot_id: sid,
					day_number: state.activeShioriDay,
					custom_time: '',
					custom_title: '',
					memo: ''
				});
				await persistActiveShiori();
				renderActiveShioriDock();
				alert('しおりの候補ストックに追加しました！');
				return;
			}
			const focusBtn = e.target.closest('[data-focus-spot]');
			if (focusBtn) {
				const s = getSpotById(Number(focusBtn.dataset.focusSpot));
				document.getElementById('ym-q-detail-modal').classList.remove('open');
				updateUrlParam('q', null);
				if (s && state.mainMap && s.lat && s.lng) {
					state.mainMap.panTo({ lat: Number(s.lat), lng: Number(s.lng) });
					state.mainMap.setZoom(16);
				}
			}
		});

		document.getElementById('ym-helper-pin-strip').addEventListener('click', e => {
			const chip = e.target.closest('[data-pick-existing-spot]');
			if (!chip) return;
			const sp = getSpotById(Number(chip.dataset.pickExistingSpot));
			if (sp) selectExistingSpotForHelper(sp);
		});

		document.getElementById('ym-helper-form').addEventListener('submit', async e => {
			e.preventDefault();
			const q = getQuestionById(state.helperQuestionId);
			if (!q) return;
			const catBtn = document.querySelector('#ym-helper-cat-grid .ym-push-btn.selected');
			const tags = Array.from(document.querySelectorAll('#ym-helper-tags-grid .ym-push-btn.selected')).map(b => b.dataset.tag);
			const budget = document.getElementById('ym-helper-budget').value;
			const typedName = document.getElementById('ym-helper-place-search').value.trim();
			const placeName = (state.helperSelectedPlace && state.helperSelectedPlace.place_name) ? state.helperSelectedPlace.place_name : typedName;

			try {
				const res = await apiFetch('/spots', {
					method: 'POST',
					body: JSON.stringify({
						existing_spot_id: state.helperSelectedPlace ? state.helperSelectedPlace.existing_spot_id : 0,
						venue_id: q.venue_id,
						question_id: q.id,
						spot_type: 'local_rec',
						category: catBtn ? catBtn.dataset.val : 'ramen',
						time_slot: q.time_slot || 'anytime',
						place_name: placeName,
						address: state.helperSelectedPlace ? state.helperSelectedPlace.address : '',
						business_hours: document.getElementById('ym-helper-hours').value.trim(),
						google_place_id: state.helperSelectedPlace ? state.helperSelectedPlace.google_place_id : '',
						lat: state.helperSelectedPlace ? state.helperSelectedPlace.lat : 0,
						lng: state.helperSelectedPlace ? state.helperSelectedPlace.lng : 0,
						comment: document.getElementById('ym-helper-comment').value.trim(),
						nickname: document.getElementById('ym-helper-nickname').value.trim(),
						tags,
						extra: budget ? { budget } : {},
						auth_username: state.auth ? state.auth.username : '',
						auth_password: state.auth ? state.auth.password : ''
					})
				});
				applyPayload(res.payload);
				document.getElementById('ym-helper-modal').classList.remove('open');
				await refreshMainMapPins();
				renderActivePanel();
				if (document.getElementById('ym-q-detail-modal').classList.contains('open')) {
					openQuestionDetailModal(q.id, false);
				}
			} catch (err) {
				alert(err.message);
			}
		});

		document.getElementById('ym-question-form').addEventListener('submit', async e => {
			e.preventDefault();
			const catBtn = document.querySelector('#ym-q-cat-grid .ym-push-btn.selected');
			const timeBtn = document.querySelector('#ym-q-time-grid .ym-push-btn.selected');
			try {
				const res = await apiFetch('/questions', {
					method: 'POST',
					body: JSON.stringify({
						venue_id: Number(document.getElementById('ym-q-venue').value || 0),
						category: catBtn ? catBtn.dataset.val : 'ramen',
						time_slot: timeBtn ? timeBtn.dataset.val : 'before_live',
						party_size: document.getElementById('ym-q-party').value,
						transport: document.getElementById('ym-q-transport').value,
						title: document.getElementById('ym-q-title').value.trim(),
						body: document.getElementById('ym-q-body').value.trim(),
						is_urgent: document.getElementById('ym-q-urgent').checked ? 1 : 0,
						nickname: document.getElementById('ym-q-nickname').value.trim(),
						auth_username: state.auth ? state.auth.username : '',
						auth_password: state.auth ? state.auth.password : ''
					})
				});
				applyPayload(res.payload);
				document.getElementById('ym-question-modal').classList.remove('open');
				e.target.reset();
				renderActivePanel();
			} catch (err) {
				alert(err.message);
			}
		});

		document.getElementById('ym-shiori-title').addEventListener('input', e => {
			e.target.dataset.autoTitle = '0';
		});
		document.getElementById('ym-shiori-venue').addEventListener('change', syncShioriDefaultDateFromVenue);
		document.getElementById('ym-shiori-multiday-toggle').addEventListener('change', e => {
			const isMulti = e.target.checked;
			document.getElementById('ym-shiori-multiday-wrap').style.display = isMulti ? 'block' : 'none';
			document.getElementById('ym-shiori-single-date-wrap').style.display = isMulti ? 'none' : 'block';
			updateMultiDayPreview();
		});
		['ym-shiori-start-date', 'ym-shiori-end-date'].forEach(id => {
			document.getElementById(id).addEventListener('change', updateMultiDayPreview);
		});

		document.getElementById('ym-create-shiori-form').addEventListener('submit', async e => {
			e.preventDefault();
			const title = document.getElementById('ym-shiori-title').value.trim();
			const venueId = Number(document.getElementById('ym-shiori-venue').value || 0);
			const isMulti = document.getElementById('ym-shiori-multiday-toggle').checked;

			let startDate = document.getElementById('ym-shiori-visit-date').value;
			let daysCount = 1;
			if (isMulti) {
				startDate = document.getElementById('ym-shiori-start-date').value;
				const endDate = document.getElementById('ym-shiori-end-date').value;
				const d1 = new Date(startDate + 'T00:00:00');
				const d2 = new Date(endDate + 'T00:00:00');
				if (!isNaN(d1.getTime()) && !isNaN(d2.getTime()) && d2 >= d1) {
					daysCount = Math.min(7, Math.floor((d2 - d1) / 86400000) + 1);
				}
			}

			const initialItems = [];
			if (state.pendingCandidateSpotId > 0) {
				initialItems.push({
					item_type: 'candidate',
					spot_id: state.pendingCandidateSpotId,
					day_number: 1,
					custom_time: '',
					custom_title: '',
					memo: ''
				});
				state.pendingCandidateSpotId = 0;
			}

			try {
				const res = await apiFetch('/shiori', {
					method: 'POST',
					body: JSON.stringify({
						is_guest: state.auth ? 0 : 1,
						username: state.auth ? state.auth.username : '',
						password: state.auth ? state.auth.password : '',
						title,
						venue_id: venueId,
						start_date: startDate,
						days_count: daysCount,
						is_public: state.auth ? 1 : 0,
						items: initialItems
					})
				});
				if (res && res.plan) {
					applyPayload(res.payload);
					state.activeShiori = res.plan;
					state.activeShioriDay = 1;
					state.activeTab = 'plans';
					updateUrlParam('shiori', res.plan.share_code, true);
					localStorage.setItem(STORAGE_KEYS.activeShioriCode, res.plan.share_code);
					document.getElementById('ym-create-shiori-modal').classList.remove('open');
					syncTabButtons();
					renderActivePanel();
					renderActiveShioriDock();
				}
			} catch (err) {
				alert(err.message);
			}
		});

		document.getElementById('ym-spot-form').addEventListener('submit', async e => {
			e.preventDefault();
			const mode = document.getElementById('ym-spot-mode').value;
			const targetHour = document.getElementById('ym-spot-target-hour').value;
			const venueId = Number(document.getElementById('ym-spot-venue').value || 0);
			const catBtn = document.querySelector('#ym-spot-cat-grid .ym-push-btn.selected');
			const name = document.getElementById('ym-spot-name').value.trim();
			const comment = document.getElementById('ym-spot-comment').value.trim();

			if ((mode === 'shiori_candidate' || mode === 'shiori_scheduled') && state.activeShiori) {
				state.activeShiori.items = state.activeShiori.items || [];
				state.activeShiori.items.push({
					item_type: targetHour ? 'custom' : 'candidate',
					spot_id: 0,
					day_number: state.activeShioriDay,
					custom_time: targetHour || '',
					custom_title: name,
					memo: comment
				});
				await persistActiveShiori();
				document.getElementById('ym-spot-modal').classList.remove('open');
				e.target.reset();
				return;
			}

			try {
				const res = await apiFetch('/spots', {
					method: 'POST',
					body: JSON.stringify({
						venue_id: venueId,
						category: catBtn ? catBtn.dataset.val : 'ramen',
						place_name: state.spotSelectedPlace ? state.spotSelectedPlace.place_name : name,
						address: state.spotSelectedPlace ? state.spotSelectedPlace.address : '',
						google_place_id: state.spotSelectedPlace ? state.spotSelectedPlace.google_place_id : '',
						lat: state.spotSelectedPlace ? state.spotSelectedPlace.lat : 0,
						lng: state.spotSelectedPlace ? state.spotSelectedPlace.lng : 0,
						comment: comment || 'おすすめスポット',
						auth_username: state.auth ? state.auth.username : '',
						auth_password: state.auth ? state.auth.password : ''
					})
				});
				applyPayload(res.payload);
				state.spotSelectedPlace = null;
				document.getElementById('ym-spot-modal').classList.remove('open');
				e.target.reset();
				await refreshMainMapPins();
				renderActivePanel();
			} catch (err) {
				alert(err.message);
			}
		});

		document.getElementById('ym-auth-form').addEventListener('submit', async e => {
			e.preventDefault();
			const username = document.getElementById('ym-auth-username').value.trim();
			const password = document.getElementById('ym-auth-password').value;
			try {
				const res = await apiFetch('/shiori/auth', {
					method: 'POST',
					body: JSON.stringify({ username, password })
				});
				saveAuth({ username: res.username, password, is_official: res.is_official });
				document.getElementById('ym-open-auth-btn').textContent = res.username;
				document.getElementById('ym-open-auth-btn').classList.add('logged-in');
				document.getElementById('ym-auth-modal').classList.remove('open');
				renderActivePanel();
			} catch (err) {
				alert(err.message);
			}
		});

		const logoutBtn = document.getElementById('ym-logout-btn');
		if (logoutBtn) {
			logoutBtn.addEventListener('click', () => {
				saveAuth(null);
				document.getElementById('ym-open-auth-btn').textContent = 'ログイン';
				document.getElementById('ym-open-auth-btn').classList.remove('logged-in');
				document.getElementById('ym-auth-modal').classList.remove('open');
				renderActivePanel();
			});
		}
	}

	function updateMultiDayPreview() {
		const s = document.getElementById('ym-shiori-start-date').value;
		const e = document.getElementById('ym-shiori-end-date').value;
		const preview = document.getElementById('ym-shiori-days-preview');
		if (!s || !e || !preview) return;
		const d1 = new Date(s + 'T00:00:00');
		const d2 = new Date(e + 'T00:00:00');
		if (d2 < d1) {
			preview.textContent = '※帰宅日は出発日以降の日付を選択してください';
			return;
		}
		const days = Math.min(7, Math.floor((d2 - d1) / 86400000) + 1);
		preview.textContent = `合計 ${days}日間のしおりを作成します`;
	}
})();