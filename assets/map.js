(function () {
	'use strict';

	const ymConfig = window.ymConfig || {
		restUrl: '/wp-json/yorimichi/v1/',
		nonce: '',
		siteTitle: '寄り道お助けマップ',
		hashtag: '#ずとまよ #寄り道お助けマップ',
		mainBlogUrl: '/',
		snapshotUrl: '',
		cacheDirUrl: '',
		isAdmin: false,
		isDebug: false,
		constants: {}
	};

	const DEFAULT_CATEGORIES = {
		ramen: { label: 'ラーメン・麺類', shortLabel: 'ラーメン' },
		local_food: { label: '名物・ご当地', shortLabel: 'ご当地' },
		cafe: { label: '喫茶・カフェ', shortLabel: 'カフェ' },
		dining: { label: 'ご飯・居酒屋', shortLabel: 'ご飯・酒' },
		sightseeing: { label: '観光・暇つぶし', shortLabel: '観光' },
		other: { label: 'その他', shortLabel: 'その他' }
	};

	const CATEGORY_ALIASES = {
		meibutsu: 'local_food',
		meal: 'dining',
		food: 'dining',
		sight: 'sightseeing'
	};

	const CATEGORIES = (() => {
		const out = Object.assign({}, DEFAULT_CATEGORIES);
		const srv = ymConfig.constants && ymConfig.constants.categories;
		if (srv && typeof srv === 'object') {
			Object.keys(out).forEach(k => {
				if (srv[k]) out[k].label = String(srv[k]);
			});
		}
		return out;
	})();

	const TIME_SLOTS = {
		before_live: { label: '開演前（昼〜夕方）', shortLabel: '開演前' },
		just_before: { label: '開場直前・サクッと', shortLabel: '開場直前' },
		after_live: { label: '終演後・打ち上げ', shortLabel: '終演後' },
		anytime: { label: 'いつでもOK', shortLabel: 'いつでも' }
	};

	const EXTRA_TIME_LABELS = {
		morning: '朝',
		lunch: '昼',
		night: '夜・宿泊'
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

	const PRIVATE_TYPE_LABELS = {
		spot: 'お店・予定',
		hotel: '宿泊先（座標ぼかし）',
		station: '駅・空港・バス',
		locker: 'ロッカー・荷物',
		other: 'その他メモ'
	};

	const ABUSE_REASONS = [
		'スパム・宣伝・無関係な投稿',
		'誹謗中傷・不適切な表現',
		'店舗情報・位置の誤り',
		'個人情報・プライバシー懸念'
	];

	const HOURS_LIST = [
		'06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00',
		'16:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00', '24:00'
	];

	const QUARTER_HOURS_OPTIONS = (() => {
		const opts = [];
		for (let h = 6; h <= 24; h++) {
			const hh = String(h).padStart(2, '0');
			for (const mm of ['00', '15', '30', '45']) {
				opts.push(`${hh}:${mm}`);
			}
		}
		return opts;
	})();

	const STORAGE_KEYS = {
		auth: 'ym_auth_v2',
		guestToken: 'ym_guest_token_v1',
		guestQuestionIds: 'ym_guest_qids_v1',
		guestShioriCodes: 'ym_guest_shiori_v1',
		guestSignupPrompted: 'ym_guest_signup_prompted_v1',
		activeShioriCode: 'ym_active_shiori_code_v1',
		fabPos: 'ym_fab_pos_v1',
		poiCache: 'ym_poi_cache_v1',
		guestWishlist: 'ym_guest_wishlist_v1',
		guestVisited: 'ym_guest_visited_v1',
		welcomeSeen: 'ym_welcome_seen',
		gcalExported: 'ym_shiori_gcal_exported_v1',
		gcalItemAdded: 'ym_shiori_gcal_item_added_v1',
		legalAgreed: 'ym_legal_agreed_v1',
		knownAccountId: 'ym_known_account_id'
	};

	function isLegalAgreed() {
		try {
			return localStorage.getItem(STORAGE_KEYS.legalAgreed) === '1';
		} catch (e) {
			return false;
		}
	}

	function markLegalAgreed() {
		try {
			localStorage.setItem(STORAGE_KEYS.legalAgreed, '1');
		} catch (e) {}
	}

	function getKnownAccountId() {
		try {
			return String(localStorage.getItem(STORAGE_KEYS.knownAccountId) || '').trim();
		} catch (e) {
			return '';
		}
	}

	function saveKnownAccountId(username) {
		const id = String(username || '').trim();
		if (!id) return;
		try {
			localStorage.setItem(STORAGE_KEYS.knownAccountId, id);
		} catch (e) {}
	}

	function clearKnownAccountId() {
		try {
			localStorage.removeItem(STORAGE_KEYS.knownAccountId);
		} catch (e) {}
	}

	function buildLegalLinkHtml(kind, label) {
		const rawUrl = kind === 'privacy'
			? String((ymConfig && ymConfig.privacyUrl) || '').trim()
			: String((ymConfig && ymConfig.termsUrl) || '').trim();
		if (rawUrl) {
			return `<a href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener noreferrer" class="ym-legal-link">${escapeHtml(label)}</a>`;
		}
		return `<button type="button" class="ym-legal-link is-modal-trigger" data-open-legal-modal="${escapeHtml(kind)}">${escapeHtml(label)}</button>`;
	}

	function buildLegalLinksRowHtml() {
		return `${buildLegalLinkHtml('terms', '利用規約・免責事項')}<span class="ym-legal-sep" aria-hidden="true">・</span>${buildLegalLinkHtml('privacy', 'プライバシーポリシー')}`;
	}

	function buildPostConsentHtml(formKey) {
		if (isLegalAgreed()) {
			return `<p class="ym-legal-consent-note">投稿することで${buildLegalLinkHtml('terms', '利用規約')}・${buildLegalLinkHtml('privacy', 'プライバシーポリシー')}に同意したものとみなします。</p>`;
		}
		return `
			<div class="ym-legal-consent-box">
				<label class="ym-legal-consent-check">
					<input type="checkbox" data-post-legal-check="${escapeHtml(formKey)}">
					<span>${buildLegalLinkHtml('terms', '利用規約・免責事項')}および${buildLegalLinkHtml('privacy', 'プライバシーポリシー')}に同意する</span>
				</label>
				<p class="ym-legal-consent-err" data-post-legal-err="${escapeHtml(formKey)}" hidden>投稿するには利用規約・プライバシーポリシーへの同意が必要です。</p>
			</div>
		`;
	}

	function syncAllPostConsentSlots() {
		document.querySelectorAll('[data-post-consent-slot]').forEach(slot => {
			slot.innerHTML = buildPostConsentHtml(slot.dataset.postConsentSlot || 'post');
		});
	}

	function validatePostLegalConsent(formEl) {
		if (isLegalAgreed()) return true;
		if (!formEl) return true;
		const chk = formEl.querySelector('[data-post-legal-check]');
		const errEl = formEl.querySelector('[data-post-legal-err]');
		if (!chk) return true;
		if (chk.checked) {
			if (errEl) errEl.hidden = true;
			markLegalAgreed();
			syncAllPostConsentSlots();
			return true;
		}
		if (errEl) errEl.hidden = false;
		chk.focus();
		return false;
	}

	function openLegalModal(kind = 'terms') {
		let backdrop = document.getElementById('ym-legal-modal');
		if (!backdrop) {
			backdrop = document.createElement('div');
			backdrop.id = 'ym-legal-modal';
			backdrop.className = 'ym-modal-backdrop';
			backdrop.innerHTML = `
				<div class="ym-modal ym-legal-modal-box" role="dialog" aria-modal="true" aria-labelledby="ym-legal-modal-title">
					<div class="ym-modal-header">
						<h2 id="ym-legal-modal-title" class="ym-modal-title"></h2>
						<button type="button" class="ym-close-btn" id="ym-legal-modal-close" aria-label="閉じる">×</button>
					</div>
					<div id="ym-legal-modal-body" class="ym-legal-modal-body"></div>
				</div>
			`;
			backdrop.addEventListener('click', e => {
				if (e.target === backdrop || e.target.closest('#ym-legal-modal-close')) {
					backdrop.classList.remove('open');
				}
			});
			document.body.appendChild(backdrop);
		}
		const titleEl = document.getElementById('ym-legal-modal-title');
		const bodyEl = document.getElementById('ym-legal-modal-body');
		if (kind === 'privacy') {
			titleEl.textContent = 'プライバシーポリシー';
			bodyEl.innerHTML = `
				<section class="ym-legal-sec">
					<h3>取得・保存する情報</h3>
					<p>本ツールはメールアドレス等の個人情報を取得しません。サービス提供のため、自動発行されるログインID（<code>yorimichi_</code>）・ニックネーム・投稿データ・投稿画像・ブラウザの <code>localStorage</code>・不正対策用のアクセス情報（IPアドレス等）のみを取り扱います。</p>
				</section>
				<section class="ym-legal-sec">
					<h3>IPアドレスの利用範囲</h3>
					<p>IPアドレスはスパム・不正アクセス対策のみに使用します。本人確認や紛失アカウントの復旧目的には使用しません。</p>
				</section>
				<section class="ym-legal-sec">
					<h3>外部サービスの利用</h3>
					<p>地図表示・場所検索・ボット対策・PDF用背景地図のため、Google Maps / Places API、Cloudflare Turnstile、国土地理院タイルを利用しています。</p>
				</section>
				<section class="ym-legal-sec">
					<h3>削除依頼・お問い合わせ</h3>
					<p>投稿の削除依頼やお問い合わせは、サイト内の通報機能または運営窓口よりご連絡ください。</p>
				</section>
			`;
		} else {
			titleEl.textContent = '利用規約・免責事項';
			bodyEl.innerHTML = `
				<section class="ym-legal-sec">
					<h3>非公式・非営利の個人運営</h3>
					<p>本ツールは『ずっと真夜中でいいのに。』を応援するファンによる非公式・完全非営利の個人運営ツールであり、公式および掲載店舗とは一切関係ありません。公式からの要請があった場合は速やかに従います。</p>
				</section>
				<section class="ym-legal-sec">
					<h3>公式ガイドライン遵守</h3>
					<p>公式ロゴ・イラスト・写真・MV等の無断転載および公式著作物を用いた生成AIコンテンツの投稿、ライブ会場内撮影・ステージセット写真・公演ネタバレの投稿、FC「ZUTOMAYO PREMIUM」限定情報や公式からの個別回答の転載を禁止します。不適切な投稿を見かけた場合は、コメントで言い争わず通報機能をご利用ください。</p>
				</section>
				<section class="ym-legal-sec">
					<h3>投稿ルール・PR／ステマ禁止</h3>
					<p>誹謗中傷・プライバシー侵害・グルメサイト等からの画像無断転載を禁止します。店舗・企業からのPR依頼は一切受け付けておらず、関係者による一般客なりすまし宣伝や営業目的の連投は削除対象とします。</p>
				</section>
				<section class="ym-legal-sec">
					<h3>技術面の禁止事項</h3>
					<p>スクレイピング・クローラー・Bot等による自動収集、ユーザー投稿・写真のAI学習利用、DDoS・過剰な連続リクエスト・不正アクセス・脆弱性の悪用等の実害行為を禁止します。</p>
				</section>
				<section class="ym-legal-sec">
					<h3>免責・運営権限・アカウント復旧</h3>
					<p>営業時間・位置情報・直線距離・Googleマップ経路の正確性は保証しません（自己責任にてご確認ください）。運営の判断により事前通知なく投稿の非表示・削除やサービス内容の変更・終了を行う場合があります。メールアドレス非収集のため、ID・パスワードを紛失しブラウザ履歴も消去された場合は原則復旧できません。</p>
				</section>
			`;
		}
		backdrop.classList.add('open');
	}

	const MY_LOCATION_SVG = `
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3A8.994 8.994 0 0 0 13 3.06V1h-2v2.06A8.994 8.994 0 0 0 3.06 11H1v2h2.06A8.994 8.994 0 0 0 11 20.94V23h2v-2.06A8.994 8.994 0 0 0 20.94 13H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z"/>
		</svg>
	`;

	const HEART_OUTLINE_SVG = `
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
		</svg>
	`;

	const HEART_FILLED_SVG = `
		<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
			<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
		</svg>
	`;

	const BOOKMARK_OUTLINE_SVG = `
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
		</svg>
	`;

	const BOOKMARK_FILLED_SVG = `
		<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
			<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
		</svg>
	`;

	const SHARE_SVG = `
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<circle cx="18" cy="5" r="3"/>
			<circle cx="6" cy="12" r="3"/>
			<circle cx="18" cy="19" r="3"/>
			<line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/>
			<line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
		</svg>
	`;

	const MAP_LINK_SVG = `
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
			<circle cx="12" cy="10" r="3"/>
		</svg>
	`;

	const EDIT_PEN_SVG = `
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path d="M12 20h9"/>
			<path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
		</svg>
	`;

	const TRASH_SVG = `
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<polyline points="3 6 5 6 21 6"/>
			<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
			<path d="M10 11v6"/>
			<path d="M14 11v6"/>
			<path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
		</svg>
	`;

	const BEE_LEGEND_SVG = `
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<ellipse cx="9.2" cy="8.2" rx="3.4" ry="2.2" transform="rotate(-24 9.2 8.2)" fill="#f7f7f7" stroke="#333333" stroke-width="1"/>
			<ellipse cx="14.8" cy="8.2" rx="3.4" ry="2.2" transform="rotate(24 14.8 8.2)" fill="#f7f7f7" stroke="#333333" stroke-width="1"/>
			<ellipse cx="12" cy="14" rx="5.5" ry="4.6" fill="#f4c542" stroke="#333333" stroke-width="1.2"/>
			<path d="M9.6 10.1v7.8M12 9.5v9M14.4 10.1v7.8" stroke="#333333" stroke-width="1.5" stroke-linecap="round"/>
			<circle cx="17.3" cy="13.8" r="2.1" fill="#333333"/>
		</svg>
	`;

	const poiMemoryCache = new Map();
	let shioriSaveTimer = null;
	let shioriSaveInFlight = false;
	let shioriSavePromise = null;
	let shioriSaveQueued = false;
	let shioriMutationVersion = 0;
	const deletedPlanCodes = new Set();
	const pendingBookmarkOps = new Map();
	const dismissedWishCandidatesByPlan = new Map();
	let refreshPinsSeq = 0;
	let clusterApplyCount = 0;
	const SHARED_SEARCH_DEBOUNCE_MS = 160;

	// 連続イベント（resize 等）を1フレーム1回へ間引き、getBoundingClientRect() の連打によるレイアウトスラッシングを防ぐ
	function createRafThrottle(fn) {
		let frameId = 0;
		return () => {
			if (frameId) return;
			frameId = requestAnimationFrame(() => {
				frameId = 0;
				fn();
			});
		};
	}
	let shioriCreateInFlight = false;
	let shioriCloneInFlight = false;
	let myPlansFetchInFlight = false;
	let toastHideTimer = null;
	let toastRemoveTimer = null;

	function markActiveShioriDirty() {
		shioriMutationVersion += 1;
	}

	function markCandidateDismissedForPlan(shareCode, spotId) {
		const code = String(shareCode || '').trim();
		const sid = Number(spotId || 0);
		if (!code || sid <= 0) return;
		if (!dismissedWishCandidatesByPlan.has(code)) {
			dismissedWishCandidatesByPlan.set(code, new Set());
		}
		dismissedWishCandidatesByPlan.get(code).add(sid);
	}

	function unmarkCandidateDismissedAll(spotId) {
		const sid = Number(spotId || 0);
		if (sid <= 0) return;
		dismissedWishCandidatesByPlan.forEach(set => set.delete(sid));
	}

	function syncWishlistCandidatesIntoPlan(plan) {
		if (!plan || !isShioriOwner(plan)) return 0;
		plan.items = Array.isArray(plan.items) ? plan.items : [];
		const code = String(plan.share_code || '').trim();
		const dismissed = code ? dismissedWishCandidatesByPlan.get(code) : null;
		const existingSpotIds = new Set(
			plan.items
				.map(it => Number(it && it.spot_id ? it.spot_id : 0))
				.filter(id => id > 0)
		);
		let addedCount = 0;
		state.wishlistSpotIds.forEach(rawId => {
			const sid = Number(rawId || 0);
			if (sid <= 0 || existingSpotIds.has(sid)) return;
			if (dismissed && dismissed.has(sid)) return;
			const sp = getSpotById(sid);
			if (!sp) return;
			if (Number(plan.venue_id) > 0 && Number(sp.venue_id) !== Number(plan.venue_id)) return;
			plan.items.push({
				item_type: 'spot',
				status: 'candidate',
				spot_id: sid,
				day_number: 1,
				custom_time: '',
				end_time: '',
				duration_minutes: 0,
				custom_title: '',
				memo: ''
			});
			existingSpotIds.add(sid);
			addedCount += 1;
		});
		return addedCount;
	}

	const state = {
		venues: [],
		spots: [],
		questions: [],
		publicPlans: [],
		blogs: [],
		selectedVenueId: 0,
		selectedCategory: 'all',
		selectedTimeSlot: 'all',
		filterOpen: false,
		mapSizeMode: Boolean(ymConfig.apiLimitNear) ? 'collapsed' : 'normal',
		mapCollapsed: Boolean(ymConfig.apiLimitNear),
		mainMapPinsDirty: false,
		mainMapClusterDirty: false,
		mapsLoadFailed: false,
		viewMode: 'map',
		mypageTab: 'plans',
		activeTab: 'questions',
		searchQuery: '',
		expandedQuestionId: 0,
		expandedSpotId: 0,
		spotDetailFocusSpotId: 0,
		spotDetailFocusVenueId: 0,
		returnToSpotContext: null,
		expandedPublicShioriCode: '',
		onlyOpenNow: false,
		onlyLiveDayOpen: false,
		onlyMyQuestions: false,
		userCoords: null,
		picksSpotIds: [],
		sortBy: {
			questions: 'recommended',
			spots: 'newest',
			plans: 'newest',
			myPlans: 'updated'
		},
		auth: loadSavedJson(STORAGE_KEYS.auth, null),
		likedSpotIds: new Set(),
		reportedSpotIds: new Set(loadSavedJson('ym_reported_spot_ids', []).map(Number).filter(n => n > 0)),
		likedPlanIds: new Set(),
		wishlistSpotIds: new Set(loadSavedJson(STORAGE_KEYS.guestWishlist, []).map(Number).filter(n => n > 0)),
		visitedSpotIds: new Set(loadSavedJson(STORAGE_KEYS.guestVisited, []).map(Number).filter(n => n > 0)),
		mypageData: null,
		authModalTab: 'signup',
		pendingCredentials: null,
		pendingCredentialsCopied: false,
		pendingCredentialsStoredKey: '',
		activeShiori: null,
		activeShioriDay: 1,
		shioriViewMode: 'matrix',
		shioriMode: 'view',
		plansSubTab: (loadSavedJson(STORAGE_KEYS.auth, null) && loadSavedJson(STORAGE_KEYS.auth, null).user) ? 'mine' : 'public',
		plansSubTabManuallyChosen: false,
		myPlansLoading: false,
		myPlansError: '',
		planPreviewTabByCode: {},
		planPreviewOpenDetailKey: '',
		myPlansCollapsedCodes: new Set(),
		myPlansExpandedCodes: new Set(),
		mypageShioriFullscreen: false,
		mypageShioriDefaultExpandAll: false,
		mypageShioriCollapsedDetailKeys: new Set(),
		mapPreviewPlanId: 0,
		shioriZoom: 60,
		selectedShioriSlot: '',
		shioriSaveState: '',
		pendingCandidateSpotId: 0,
		selectedCandidateKey: null,
		expandedCandidateKey: null,
		candidateSheetOpen: false,
		shouldReopenCandidateSheetAfterPlace: false,
		addCandidateModalOpen: false,
		addCandidateTab: 'spots',
		expandedDecidedQuestionIds: new Set(),
		mainMap: null,
		mainMarkers: [],
		mainMarkersMap: new Map(),
		mainClusterMarkers: [],
		expandedClusterId: null,
		mainMapZoomTimer: null,
		lastClusterZoom: null,
		lastPinSignature: '',
		lastPinMapInstance: null,
		mainPoiTempMarker: null,
		selectedPin: null,
		currentLocationMarker: null,
		helperMap: null,
		helperMarkers: [],
		helperSelectionMarker: null,
		helperSelectedPlace: null,
		helperQuestionId: 0,
		helperLockedCategory: '',
		helperLocalFoodSelected: false,
		spotMap: null,
		spotMarkers: [],
		spotSelectionMarker: null,
		spotSelectedPlace: null,
		spotPrivateType: 'spot',
		spotVenuePickerOpen: false,
		abuseTarget: null
	};

	function loadSavedJson(key, fallback) {
		try {
			const raw = localStorage.getItem(key);
			return raw ? JSON.parse(raw) : fallback;
		} catch (e) {
			return fallback;
		}
	}

	function saveJson(key, val) {
		try {
			if (val === null || val === undefined) {
				localStorage.removeItem(key);
			} else {
				localStorage.setItem(key, JSON.stringify(val));
			}
		} catch (e) {}
	}

	function showToast(msg, isError = false) {
		const container = document.getElementById('ym-toast-container');
		if (!container || !msg) return;
		if (toastHideTimer) {
			clearTimeout(toastHideTimer);
			toastHideTimer = null;
		}
		if (toastRemoveTimer) {
			clearTimeout(toastRemoveTimer);
			toastRemoveTimer = null;
		}
		let el = container.querySelector('.ym-toast');
		if (!el) {
			container.innerHTML = '';
			el = document.createElement('div');
			container.appendChild(el);
		} else {
			while (container.children.length > 1) {
				container.removeChild(container.firstElementChild);
			}
		}
		el.className = 'ym-toast' + (isError ? ' is-error' : '');
		el.textContent = String(msg);
		toastHideTimer = setTimeout(() => {
			toastHideTimer = null;
			if (!el.isConnected) return;
			el.classList.add('is-fading');
			toastRemoveTimer = setTimeout(() => {
				toastRemoveTimer = null;
				if (el.parentNode) el.parentNode.removeChild(el);
			}, 240);
		}, isError ? 2000 : 1800);
	}

	const submitCooldownTimers = new WeakMap();

	function clearSubmitCooldown(btnEl) {
		if (!btnEl) return;
		const timerId = submitCooldownTimers.get(btnEl);
		if (timerId) {
			clearInterval(timerId);
			submitCooldownTimers.delete(btnEl);
		}
		if (btnEl.dataset.ymCooldownActive === '1') {
			btnEl.dataset.ymCooldownActive = '0';
			btnEl.disabled = false;
			if (btnEl.dataset.ymOrigLabel && btnEl.isConnected) {
				btnEl.textContent = btnEl.dataset.ymOrigLabel;
			}
		}
	}

	function startSubmitCooldown(btnEl, seconds) {
		if (!btnEl) return;
		clearSubmitCooldown(btnEl);
		const origLabel = btnEl.dataset.ymOrigLabel || btnEl.textContent || '送信する';
		btnEl.dataset.ymOrigLabel = origLabel;
		let remaining = Math.max(1, Math.ceil(Number(seconds || 1)));
		btnEl.dataset.ymCooldownActive = '1';
		btnEl.disabled = true;
		btnEl.textContent = `あと ${remaining} 秒待ってください...`;
		const timerId = setInterval(() => {
			remaining -= 1;
			if (remaining <= 0 || !btnEl.isConnected) {
				clearSubmitCooldown(btnEl);
			} else {
				btnEl.textContent = `あと ${remaining} 秒待ってください...`;
			}
		}, 1000);
		submitCooldownTimers.set(btnEl, timerId);
	}

	function handlePostSubmitError(err, submitBtn) {
		const isRateLimited = Boolean(err && (err.status === 429 || err.code === 'ym_rate_limited' || err.code === 'rate_limited' || Number(err.retryAfter || 0) > 0));
		if (isRateLimited) {
			const waitSec = Math.max(1, Number((err && err.retryAfter) || 10));
			startSubmitCooldown(submitBtn, waitSec);
			showToast(`投稿が連続しています。あと ${waitSec} 秒ほど待ってからもう一度お試しください（入力内容はそのまま残っています）`, true);
			return;
		}
		const baseMsg = (err && err.message) ? String(err.message) : '送信に失敗しました。しばらくしてからもう一度お試しください';
		const suffix = baseMsg.includes('入力内容') ? '' : '（入力内容はそのまま残っています）';
		showToast(`${baseMsg}${suffix}`, true);
	}

	async function withSubmitLock(btnEl, asyncFn) {
		if (!btnEl) return asyncFn();
		if (btnEl.dataset.ymBusy === '1' || btnEl.dataset.ymCooldownActive === '1') return;
		const origText = btnEl.dataset.ymOrigLabel || btnEl.textContent;
		btnEl.dataset.ymOrigLabel = origText;
		btnEl.dataset.ymBusy = '1';
		btnEl.disabled = true;
		btnEl.textContent = '送信中...';
		try {
			await asyncFn();
		} finally {
			btnEl.dataset.ymBusy = '0';
			if (btnEl.dataset.ymCooldownActive !== '1') {
				btnEl.disabled = false;
				if (btnEl.isConnected) {
					btnEl.textContent = origText;
				}
			}
		}
	}

	function getGuestToken() {
		let tok = '';
		try {
			tok = localStorage.getItem(STORAGE_KEYS.guestToken) || '';
			if (!tok || tok.length < 16) {
				const bytes = new Uint8Array(16);
				if (window.crypto && window.crypto.getRandomValues) {
					window.crypto.getRandomValues(bytes);
					tok = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
				} else {
					tok = 'ymg_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
				}
				localStorage.setItem(STORAGE_KEYS.guestToken, tok);
			}
		} catch (e) {
			tok = 'ymg_' + Date.now().toString(36);
		}
		return tok;
	}

	function recordGuestQuestionId(qid) {
		const ids = loadSavedJson(STORAGE_KEYS.guestQuestionIds, []);
		if (!ids.includes(Number(qid))) {
			ids.push(Number(qid));
			saveJson(STORAGE_KEYS.guestQuestionIds, ids.slice(-50));
		}
	}

	function recordGuestShioriCode(code) {
		const normalized = String(code || '').trim();
		if (!normalized) return;
		const codes = loadSavedJson(STORAGE_KEYS.guestShioriCodes, []).map(String);
		if (!codes.includes(normalized)) {
			codes.push(normalized);
			saveJson(STORAGE_KEYS.guestShioriCodes, codes.slice(-30));
		}
	}

	function removeGuestShioriCode(code) {
		const normalized = String(code || '').trim();
		if (!normalized) return;
		const codes = loadSavedJson(STORAGE_KEYS.guestShioriCodes, []).map(String).filter(c => c !== normalized);
		saveJson(STORAGE_KEYS.guestShioriCodes, codes);
	}

	function dedupePlansList(list) {
		if (!Array.isArray(list)) return [];
		const map = new Map();
		list.forEach(pl => {
			if (!pl) return;
			const key = pl.share_code ? `code:${String(pl.share_code)}` : `id:${Number(pl.id || 0)}`;
			map.set(key, pl);
		});
		return Array.from(map.values());
	}

	function saveAuth(authObj) {
		state.auth = authObj;
		saveJson(STORAGE_KEYS.auth, authObj);
		if (!authObj) {
			state.mypageData = null;
			state.myPlansError = '';
			state.myPlansLoading = false;
			state.likedSpotIds = new Set();
			state.likedPlanIds = new Set();
			pendingBookmarkOps.clear();
			dismissedWishCandidatesByPlan.clear();
			state.wishlistSpotIds = new Set(loadSavedJson(STORAGE_KEYS.guestWishlist, []).map(Number).filter(n => n > 0));
			state.visitedSpotIds = new Set(loadSavedJson(STORAGE_KEYS.guestVisited, []).map(Number).filter(n => n > 0));
			state.myPlansCollapsedCodes.clear();
			state.myPlansExpandedCodes.clear();
			state.onlyMyQuestions = false;
			state.plansSubTab = 'public';
			state.plansSubTabManuallyChosen = false;
			if (state.activeShiori) {
				const guestCodes = loadSavedJson(STORAGE_KEYS.guestShioriCodes, []).map(String);
				const isLocalGuestPlan = Boolean(state.activeShiori.is_guest && guestCodes.includes(String(state.activeShiori.share_code || '')));
				if (!isLocalGuestPlan || state.shioriMode !== 'edit') {
					state.activeShiori = null;
					state.shioriMode = 'view';
					state.selectedShioriSlot = '';
					state.selectedCandidateKey = null;
					state.expandedCandidateKey = null;
					state.mypageShioriFullscreen = false;
					localStorage.removeItem(STORAGE_KEYS.activeShioriCode);
				}
			}
		} else if (authObj && authObj.user && !state.plansSubTabManuallyChosen) {
			state.plansSubTab = 'mine';
		}
		updateHeaderAuthButton();
	}

	function updateHeaderAuthButton() {
		const btn = document.getElementById('ym-open-auth-btn');
		if (!btn) return;
		if (state.auth && state.auth.user) {
			const label = state.auth.user.display_name || state.auth.user.username || 'マイページ';
			btn.textContent = label;
			btn.classList.add('logged-in');
		} else {
			btn.textContent = 'ログイン';
			btn.classList.remove('logged-in');
		}
	}

	function escapeHtml(str) {
		return String(str || '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	function normalizeCatKey(raw) {
		const k = String(raw || 'other');
		return CATEGORY_ALIASES[k] || (CATEGORIES[k] ? k : 'other');
	}

	function getCategoryObj(raw) {
		return CATEGORIES[normalizeCatKey(raw)] || CATEGORIES.other;
	}

	function getCategoryAccentKey(raw) {
		return normalizeCatKey(raw);
	}

	function getShioriItemAccentKey(it, spot) {
		if (spot && spot.category) return getCategoryAccentKey(spot.category);
		if (it && it.spot && it.spot.category) return getCategoryAccentKey(it.spot.category);
		if (it && it.category) return getCategoryAccentKey(it.category);
		const title = String((it && it.custom_title) || '').trim();
		if (title === 'グッズ受け取り' || title.endsWith('開場') || title.endsWith('開演')) {
			return 'live_official';
		}
		return 'other';
	}

	function getShioriItemGenreLabel(it, spot) {
		const catKey = (spot && spot.category) || (it && it.spot && it.spot.category) || (it && it.category) || '';
		if (catKey && CATEGORIES[catKey]) return CATEGORIES[catKey].label;
		const title = String((it && it.custom_title) || '').trim();
		if (title === 'グッズ受け取り') return 'グッズ';
		if (title.endsWith('開場') || title.endsWith('開演')) return 'ライブ公式';
		return '予定';
	}

	let shioriItemTmpSeq = 1;

	function getShioriItemKey(item) {
		if (!item) return '';
		const dbId = Number(item.id || 0);
		if (dbId > 0) return `id:${dbId}`;
		const sid = Number(item.spot_id || 0);
		if (sid > 0) return `spot:${sid}`;
		if (!item._clientUid) {
			item._clientUid = `u${shioriItemTmpSeq++}`;
		}
		return `tmp:${item._clientUid}`;
	}

	function isShioriItemCandidate(item) {
		if (!item) return false;
		if (item.status === 'candidate') return true;
		if (item.status === 'scheduled') return false;
		return item.item_type === 'candidate' || !item.custom_time;
	}

	function resolveShioriItemSpot(item) {
		if (!item) return null;
		const sid = Number(item.spot_id || 0);
		if (sid > 0) {
			return getSpotById(sid) || (item.spot ? item.spot : null);
		}
		if (item.place && (item.place.place_name || Number(item.place.lat) || Number(item.place.lng))) {
			return item.place;
		}
		return null;
	}

	function findShioriItemByKey(plan, key) {
		if (!plan || !Array.isArray(plan.items) || !key) return null;
		const k = String(key).trim();
		if (!k) return null;
		const idx = plan.items.findIndex(it => getShioriItemKey(it) === k);
		if (idx >= 0) return { item: plan.items[idx], idx };
		// 保存レスポンスで未保存キー (spot:123) から DB主キー (id:456) へ昇格した場合のフォールバック
		if (k.startsWith('spot:')) {
			const sid = Number(k.slice(5));
			if (sid > 0) {
				const candIdx = plan.items.findIndex(it => Number(it.spot_id) === sid && isShioriItemCandidate(it));
				if (candIdx >= 0) return { item: plan.items[candIdx], idx: candIdx };
				const anyIdx = plan.items.findIndex(it => Number(it.spot_id) === sid);
				if (anyIdx >= 0) return { item: plan.items[anyIdx], idx: anyIdx };
			}
		}
		return null;
	}

	function isOwnRegisteredSpot(spotId) {
		const sid = Number(spotId || 0);
		if (sid <= 0) return false;
		if (state.mypageData && Array.isArray(state.mypageData.spots)) {
			if (state.mypageData.spots.some(s => Number(s.id) === sid)) return true;
		}
		return false;
	}

	function hasReportedSpot(spotId) {
		const sid = Number(spotId || 0);
		if (sid <= 0) return false;
		if (state.mypageData && Array.isArray(state.mypageData.reports)) {
			if (state.mypageData.reports.some(r => Number(r.spot_id) === sid)) return true;
		}
		return state.reportedSpotIds.has(sid);
	}

	function saveReportedSpotIds() {
		try {
			localStorage.setItem('ym_reported_spot_ids', JSON.stringify(Array.from(state.reportedSpotIds)));
		} catch (e) {}
	}

	function isProtectedLiveScheduleItem(item) {
		if (!item) return false;
		const t = String(item.item_type || '').toLowerCase();
		if (t === 'live' || t === 'official') return true;
		const sid = Number(item.spot_id || 0);
		const title = String(item.custom_title || '').trim();
		if (sid === 0 && title !== 'グッズ受け取り' && (title.endsWith('開場') || title.endsWith('開演'))) {
			return true;
		}
		return false;
	}

	function getPlanDaysAccentKey(daysCount) {
		const d = Math.max(1, Number(daysCount || 1));
		if (d <= 1) return '1';
		if (d === 2) return '2';
		return '3plus';
	}

	function getTimeSlotLabel(raw) {
		if (TIME_SLOTS[raw]) return TIME_SLOTS[raw];
		if (EXTRA_TIME_LABELS[raw]) return { label: EXTRA_TIME_LABELS[raw], shortLabel: EXTRA_TIME_LABELS[raw] };
		return TIME_SLOTS.anytime;
	}

	function formatDatesDots(dateStr) {
		return String(dateStr || '').replace(/-/g, '・');
	}

	function containsUrlText(text) {
		return /(https?:\/\/|www\.|[a-z0-9\-]+\.(com|jp|net|org|info|biz|co\.jp|ne\.jp|xyz|tk|me|io)(?:\/|\b))/i.test(String(text || ''));
	}

	const recordIdIndexCache = {
		venues: { ref: null, len: -1, map: null },
		spots: { ref: null, len: -1, map: null },
		questions: { ref: null, len: -1, map: null }
	};

	function getIndexedRecordById(slotKey, list, id) {
		const numId = Number(id);
		if (!(numId > 0) || !Array.isArray(list) || list.length === 0) return null;
		const slot = recordIdIndexCache[slotKey];
		if (slot.ref !== list || slot.len !== list.length || !slot.map) {
			const map = new Map();
			for (let i = 0; i < list.length; i++) {
				const item = list[i];
				if (item && Number(item.id) > 0) {
					map.set(Number(item.id), item);
				}
			}
			slot.ref = list;
			slot.len = list.length;
			slot.map = map;
		}
		return slot.map.get(numId) || null;
	}

	function getVenueById(id) {
		return getIndexedRecordById('venues', state.venues, id);
	}

	function getVenueTitle(v) {
		return v ? (v.name || v.title || '') : '';
	}

	function getSpotById(id) {
		return getIndexedRecordById('spots', state.spots, id);
	}

	function getQuestionById(id) {
		return getIndexedRecordById('questions', state.questions, id);
	}

	function isQuestionDeadlinePassed(q) {
		if (!q) return false;
		const v = getVenueById(q.venue_id);
		if (!v || !Array.isArray(v.event_dates) || !v.event_dates.length) return false;
		const valid = v.event_dates.filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
		if (!valid.length) return false;
		const todayIso = getTodayJstIso();
		if (!todayIso) return false;
		// 当日急募は最終公演日（単日公演はその当日）の 23:59:59 まで受付可
		if (Number(q.is_urgent) === 1) {
			return todayIso > valid[valid.length - 1];
		}
		return todayIso >= valid[0];
	}

	function isQuestionHelpful(qid) {
		const id = Number(qid || 0);
		return Boolean(state.mypageData && Array.isArray(state.mypageData.helpful_question_ids) && state.mypageData.helpful_question_ids.includes(id));
	}

	function isQuestionSaved(qid) {
		const id = Number(qid || 0);
		return Boolean(state.mypageData && Array.isArray(state.mypageData.saved_question_ids) && state.mypageData.saved_question_ids.includes(id));
	}

	function isStrictQuestionOwner(q) {
		if (!q) return false;
		// 未ログイン時は回答締切・再開を一切許可しない（ゲストフォールバックも無効化）
		if (!(state.auth && state.auth.user && Number(state.auth.user.id) > 0)) {
			return false;
		}
		if (Boolean(ymConfig.isAdmin)) {
			return true;
		}
		if (Number(q.user_id) > 0 && Number(q.user_id) === Number(state.auth.user.id)) {
			return true;
		}
		if (state.mypageData && Array.isArray(state.mypageData.questions)) {
			return state.mypageData.questions.some(mq => Number(mq.id) === Number(q.id));
		}
		return false;
	}

	function isMyQuestion(q) {
		if (!q) return false;
		if (state.auth && state.auth.user) {
			if (state.mypageData && Array.isArray(state.mypageData.questions)) {
				if (state.mypageData.questions.some(mq => Number(mq.id) === Number(q.id))) return true;
			}
			if (q.user_id && state.auth.user.id && Number(q.user_id) === Number(state.auth.user.id)) {
				return true;
			}
			if (q.nickname && q.nickname !== '名無しの遠征民' && (state.auth.user.username === q.nickname || state.auth.user.display_name === q.nickname)) {
				return true;
			}
		}
		const guestQids = loadSavedJson(STORAGE_KEYS.guestQuestionIds, []).map(Number);
		return guestQids.includes(Number(q.id));
	}

	function isShioriOwner(plan) {
		if (!plan) return false;
		if (typeof plan.can_edit === 'boolean') return plan.can_edit;
		if (Boolean(ymConfig.isAdmin)) return true;
		if (state.auth && state.auth.user) {
			if (state.auth.user.is_official) return true;
			if (Number(plan.owner_user_id) > 0 && Number(plan.owner_user_id) === Number(state.auth.user.id)) {
				return true;
			}
			const myName = state.auth.user.display_name || state.auth.user.username;
			if (
				!plan.is_guest
				&& plan.owner_username
				&& plan.owner_username !== 'ゲスト遠征民'
				&& (plan.owner_username === state.auth.user.username || plan.owner_username === myName)
			) {
				return true;
			}
			if (state.mypageData && Array.isArray(state.mypageData.plans)) {
				if (state.mypageData.plans.some(mp => mp.share_code === plan.share_code)) return true;
			}
		}
		if (plan.is_guest) {
			const guestCodes = loadSavedJson(STORAGE_KEYS.guestShioriCodes, []);
			return guestCodes.includes(String(plan.share_code));
		}
		return false;
	}

	function calcDistanceKm(lat1, lng1, lat2, lng2) {
		if (!lat1 || !lng1 || !lat2 || !lng2) return 99999;
		const toRad = deg => (deg * Math.PI) / 180;
		const r = 6371;
		const dLat = toRad(lat2 - lat1);
		const dLng = toRad(lng2 - lng1);
		const a =
			Math.sin(dLat / 2) * Math.sin(dLat / 2) +
			Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
		return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
	}

	function getWeekdayDescriptions(item) {
		if (!item) return [];
		if (Array.isArray(item.weekday_descriptions) && item.weekday_descriptions.length) {
			return item.weekday_descriptions;
		}
		if (item.extra && Array.isArray(item.extra.weekday_descriptions) && item.extra.weekday_descriptions.length) {
			return item.extra.weekday_descriptions;
		}
		return [];
	}

	function getFullBusinessHoursText(item) {
		if (!item) return '';
		if (item.extra && item.extra.full_business_hours) {
			return String(item.extra.full_business_hours).trim();
		}
		return String(item.business_hours || '').trim();
	}

	function parseHoursRangesFromLine(lineText) {
		const raw = String(lineText || '').trim();
		if (!raw) return { type: 'unknown', ranges: [] };
		if (raw.includes('24 時間営業') || raw.includes('24時間営業')) {
			return { type: '24h', ranges: [[0, 1440]] };
		}
		if (raw.includes('定休日') || raw.includes('休業')) {
			return { type: 'closed', ranges: [] };
		}
		const normalized = raw
			.replace(/時/g, ':')
			.replace(/分/g, '')
			.replace(/[〜～\-–—]/g, '~');
		const ranges = [];
		const re = /(\d{1,2}):(\d{2})\s*~\s*(?:翌\s*)?(\d{1,2}):(\d{2})/g;
		let m;
		while ((m = re.exec(normalized)) !== null) {
			const sH = Number(m[1]);
			const sM = Number(m[2]);
			const eH = Number(m[3]);
			const eM = Number(m[4]);
			if (!isFinite(sH) || !isFinite(sM) || !isFinite(eH) || !isFinite(eM)) continue;
			const startMin = sH * 60 + sM;
			let endMin = eH * 60 + eM;
			if (endMin <= startMin) endMin += 1440;
			ranges.push([startMin, endMin]);
		}
		if (!ranges.length) return { type: 'unknown', ranges: [] };
		return { type: 'ranges', ranges };
	}

	function extractDayHoursLineForSpot(spot, dow) {
		const dayNames = ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'];
		const shortDayNames = ['日', '月', '火', '水', '木', '金', '土'];
		const fullLabel = dayNames[dow];
		const shortLabel = shortDayNames[dow];
		const weekdays = getWeekdayDescriptions(spot);
		if (weekdays.length) {
			return weekdays.find(l => String(l).startsWith(fullLabel)) || '';
		}
		const hoursText = getFullBusinessHoursText(spot);
		if (!hoursText) return '';
		const segments = hoursText.split(/\r?\n|\s*\/\s*/);
		for (const seg of segments) {
			const s = seg.trim();
			if (s.startsWith('定休:') || s.startsWith('定休日:')) {
				const closedPart = s.replace(/^定休日?:\s*/, '');
				if (closedPart.split(/[・,、\s]+/).includes(shortLabel)) {
					return '定休日';
				}
			} else if (s.startsWith('全日 ')) {
				return s;
			} else if (s.includes(':')) {
				const daysPart = s.split(':')[0];
				if (daysPart.split(/[・,、\s]+/).includes(shortLabel)) {
					return s;
				}
			}
		}
		return '';
	}

	/**
	 * 配置待機中の候補スポットについて、指定日付・時間枠の営業状態を返す
	 * @returns {'open'|'closed'|'unknown'}
	 */
	function getSlotOpenStatusForCandidate(spot, dateStr, slotStartMin, slotEndMin) {
		if (!spot || !dateStr || !isFinite(slotStartMin) || !isFinite(slotEndMin)) return 'unknown';
		const d = new Date(`${dateStr}T00:00:00`);
		if (isNaN(d.getTime())) return 'unknown';
		const dow = d.getDay();
		const prevDow = (dow + 6) % 7;

		const todayLine = extractDayHoursLineForSpot(spot, dow);
		const prevLine = extractDayHoursLineForSpot(spot, prevDow);
		const todayParsed = parseHoursRangesFromLine(todayLine);
		const prevParsed = parseHoursRangesFromLine(prevLine);

		if (todayParsed.type === 'unknown' && prevParsed.type === 'unknown') {
			return 'unknown';
		}
		if (todayParsed.type === '24h') {
			return 'open';
		}

		const activeRanges = [];
		if (todayParsed.type === 'ranges') {
			todayParsed.ranges.forEach(r => activeRanges.push(r));
		}
		if (prevParsed.type === 'ranges') {
			prevParsed.ranges.forEach(([s, e]) => {
				if (e > 1440) {
					activeRanges.push([0, e - 1440]);
				}
			});
		}

		if (todayParsed.type === 'closed' && !activeRanges.length) {
			return 'closed';
		}
		if (!activeRanges.length) {
			return 'unknown';
		}

		const overlaps = activeRanges.some(([s, e]) => slotStartMin < e && slotEndMin > s);
		return overlaps ? 'open' : 'closed';
	}

	function isSpotOpenNow(spot) {
		const dayNames = ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'];
		const shortDayNames = ['日', '月', '火', '水', '木', '金', '土'];
		const now = new Date();
		const todayLabel = dayNames[now.getDay()];
		const todayShort = shortDayNames[now.getDay()];
		const currentMins = now.getHours() * 60 + now.getMinutes();

		const weekdays = getWeekdayDescriptions(spot);
		let targetLine = '';

		if (weekdays.length) {
			targetLine = weekdays.find(l => String(l).startsWith(todayLabel)) || '';
		} else {
			const hoursText = getFullBusinessHoursText(spot);
			if (!hoursText) return true;
			const segments = hoursText.split(/\r?\n|\s*\/\s*/);
			for (const seg of segments) {
				if (seg.startsWith('定休:') || seg.startsWith('定休日:')) {
					const closedPart = seg.replace(/^定休日?:\s*/, '');
					if (closedPart.split(/[・,、\s]+/).includes(todayShort)) {
						return false;
					}
				} else if (seg.startsWith('全日 ')) {
					targetLine = seg;
				} else if (seg.includes(':')) {
					const daysPart = seg.split(':')[0];
					if (daysPart.split(/[・,、\s]+/).includes(todayShort)) {
						targetLine = seg;
					}
				}
			}
			if (!targetLine) targetLine = hoursText;
		}

		if (!targetLine) return true;
		if (targetLine.includes('定休日')) return false;
		if (targetLine.includes('24 時間営業') || targetLine.includes('24時間営業')) return true;

		const match = targetLine.match(/(\d{1,2}):(\d{2})\s*[〜~\-–]\s*(\d{1,2}):(\d{2})/);
		if (!match) return true;

		const openMins = Number(match[1]) * 60 + Number(match[2]);
		let closeMins = Number(match[3]) * 60 + Number(match[4]);
		if (closeMins <= openMins) closeMins += 24 * 60;
		const checkMins = currentMins < openMins ? currentMins + 24 * 60 : currentMins;
		return checkMins >= openMins && checkMins <= closeMins;
	}

	function getHelpIconSvg(size = 15) {
		const s = Number(size) > 0 ? Number(size) : 15;
		return `<svg class="ym-help-icon-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
	}

	const WEEKDAY_SHORT_SUN = ['日', '月', '火', '水', '木', '金', '土'];
	const WEEKDAY_ORDER_MON = [1, 2, 3, 4, 5, 6, 0];

	function isClosedHoursText(text) {
		const s = String(text || '').trim();
		return !s || /定休日|休業|closed/i.test(s) || s === '定休';
	}

	function normalizeHoursValue(raw) {
		let s = String(raw || '').trim();
		if (!s) return '';
		if (/定休日|休業|closed/i.test(s) || s === '定休') {
			return '定休日';
		}
		if (s.includes('24 時間営業') || s.includes('24時間営業')) {
			return '24時間営業';
		}
		return s.replace(/時/g, ':').replace(/分/g, '').replace(/\s*[～~\-–—]\s*/g, '〜').replace(/\s*,\s*/g, ', ');
	}

	function parseWeekdayHoursMap(item) {
		const map = {};
		const fullDayNames = ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'];
		const weekdays = getWeekdayDescriptions(item);
		if (weekdays.length) {
			weekdays.forEach(line => {
				const str = String(line || '').trim();
				for (let idx = 0; idx < 7; idx++) {
					if (str.startsWith(fullDayNames[idx])) {
						const val = str.slice(fullDayNames[idx].length).replace(/^[:：\s]+/, '').trim();
						map[idx] = normalizeHoursValue(val);
						break;
					}
				}
			});
			if (Object.keys(map).length >= 5) return map;
		}

		const fullText = getFullBusinessHoursText(item);
		if (!fullText) return null;
		const segments = fullText.split(/\r?\n|\s*\/\s*/).map(s => s.trim()).filter(Boolean);
		let parsedAny = false;
		const dayNameToIdx = { '日': 0, '月': 1, '火': 2, '水': 3, '木': 4, '金': 5, '土': 6 };

		for (const seg of segments) {
			if (seg.startsWith('全日')) {
				const val = normalizeHoursValue(seg.replace(/^全日[:：\s]*/, ''));
				if (val) {
					for (let i = 0; i < 7; i++) map[i] = val;
					parsedAny = true;
				}
				continue;
			}
			if (seg.startsWith('定休:') || seg.startsWith('定休日:') || seg.startsWith('定休：') || seg.startsWith('定休日：')) {
				const closedPart = seg.replace(/^定休日?[:：]\s*/, '');
				closedPart.split(/[・,、\s]+/).forEach(tok => {
					const k = tok.replace(/曜日?$/, '');
					if (Object.prototype.hasOwnProperty.call(dayNameToIdx, k)) {
						map[dayNameToIdx[k]] = '定休日';
						parsedAny = true;
					}
				});
				continue;
			}
			const colonIdx = seg.search(/[:：]/);
			if (colonIdx > 0) {
				const daysPart = seg.slice(0, colonIdx).trim();
				const timePart = normalizeHoursValue(seg.slice(colonIdx + 1).trim());
				if (!timePart) continue;
				if (daysPart === '平日') {
					[1, 2, 3, 4, 5].forEach(i => { map[i] = timePart; });
					parsedAny = true;
				} else if (daysPart === '土日') {
					[6, 0].forEach(i => { map[i] = timePart; });
					parsedAny = true;
				} else {
					const tokens = daysPart.split(/[・,、\s]+/).map(t => t.replace(/曜日?$/, '')).filter(Boolean);
					const matched = tokens.filter(t => Object.prototype.hasOwnProperty.call(dayNameToIdx, t));
					if (matched.length > 0 && matched.length === tokens.length) {
						matched.forEach(t => { map[dayNameToIdx[t]] = timePart; });
						parsedAny = true;
					}
				}
			}
		}
		return (parsedAny && Object.keys(map).length >= 3) ? map : null;
	}

	function getLiveDayIndicesForSpot(item) {
		const targetVid = Number(state.selectedVenueId) > 0
			? Number(state.selectedVenueId)
			: Number((item && item.venue_id) || 0);
		if (!targetVid) return [];
		const v = getVenueById(targetVid);
		if (!v || !Array.isArray(v.event_dates) || !v.event_dates.length) return [];
		const out = [];
		v.event_dates.forEach(iso => {
			const d = new Date(String(iso) + 'T00:00:00');
			if (!isNaN(d.getTime())) {
				const idx = d.getDay();
				if (!out.includes(idx)) out.push(idx);
			}
		});
		return out;
	}

	function getSpotLiveDayStatuses(spot) {
		const liveIndices = getLiveDayIndicesForSpot(spot);
		if (!liveIndices.length) return [];
		const hoursMap = parseWeekdayHoursMap(spot);
		return liveIndices.map(dayIdx => {
			if (!hoursMap || !Object.prototype.hasOwnProperty.call(hoursMap, dayIdx)) {
				return { dayIdx, status: 'unknown', text: '' };
			}
			const text = String(hoursMap[dayIdx] || '').trim();
			if (!text) {
				return { dayIdx, status: 'unknown', text: '' };
			}
			if (isClosedHoursText(text)) {
				return { dayIdx, status: 'closed', text };
			}
			return { dayIdx, status: 'open', text };
		});
	}

	function isSpotOpenOnLiveDay(spot) {
		const statuses = getSpotLiveDayStatuses(spot);
		if (!statuses.length) return true;
		// すべてのライブ曜日が明確に定休・休業である店舗のみ除外（1日でもopen/unknownがあれば残す）
		return !statuses.every(st => st.status === 'closed');
	}

	function formatDayIndicesGroup(indices) {
		const ordered = WEEKDAY_ORDER_MON.filter(i => indices.includes(i));
		if (!ordered.length) return '';
		if (ordered.length === 7) return '全日';
		if (ordered.length === 5 && [1, 2, 3, 4, 5].every(i => ordered.includes(i))) return '平日';
		if (ordered.length === 2 && ordered.includes(6) && ordered.includes(0)) return '土日';

		const posList = ordered.map(i => WEEKDAY_ORDER_MON.indexOf(i));
		const runs = [];
		let start = 0;
		for (let i = 1; i <= posList.length; i++) {
			if (i === posList.length || posList[i] !== posList[i - 1] + 1) {
				runs.push(ordered.slice(start, i));
				start = i;
			}
		}
		return runs.map(run => {
			if (run.length >= 3) {
				return `${WEEKDAY_SHORT_SUN[run[0]]}〜${WEEKDAY_SHORT_SUN[run[run.length - 1]]}`;
			}
			return run.map(idx => WEEKDAY_SHORT_SUN[idx]).join('・');
		}).join('・');
	}

	function renderBusinessHoursHtml(item, compact = false) {
		const fontSize = compact ? '11px' : '11.5px';
		const margin = compact ? '2px 0 4px' : '3px 0 6px';
		const hoursMap = parseWeekdayHoursMap(item);

		if (hoursMap) {
			const allKeys = WEEKDAY_ORDER_MON.filter(i => Object.prototype.hasOwnProperty.call(hoursMap, i));
			const liveIndices = getLiveDayIndicesForSpot(item).filter(i => Object.prototype.hasOwnProperty.call(hoursMap, i));
			const uniqueAllVals = Array.from(new Set(allKeys.map(i => hoursMap[i])));

			const parts = [];
			if (liveIndices.length > 0) {
				// ライブ日の営業時間を先頭に配置（同一時間ならまとめる）
				const liveGroups = [];
				liveIndices.forEach(idx => {
					const val = hoursMap[idx];
					const found = liveGroups.find(g => g.val === val);
					if (found) {
						found.days.push(idx);
					} else {
						liveGroups.push({ val, days: [idx] });
					}
				});
				liveGroups.forEach(g => {
					const dayLabel = g.days.map(i => WEEKDAY_SHORT_SUN[i]).join('・');
					const closedCls = isClosedHoursText(g.val) ? ' is-closed' : '';
					parts.push(`<span class="ym-hours-live-day${closedCls}">ライブ日(${escapeHtml(dayLabel)}) ${escapeHtml(g.val)}</span>`);
				});

				if (allKeys.length === 7 && uniqueAllVals.length === 1) {
					parts.push('<span class="ym-hours-same-note">（他 全日同時間）</span>');
				} else {
					const restKeys = allKeys.filter(i => !liveIndices.includes(i));
					const restGroups = [];
					const closedRestDays = [];
					restKeys.forEach(idx => {
						const val = hoursMap[idx];
						if (isClosedHoursText(val)) {
							closedRestDays.push(idx);
							return;
						}
						const found = restGroups.find(g => g.val === val);
						if (found) {
							found.days.push(idx);
						} else {
							restGroups.push({ val, days: [idx] });
						}
					});
					restGroups.forEach(g => {
						const label = formatDayIndicesGroup(g.days);
						parts.push(`${escapeHtml(label)} ${escapeHtml(g.val)}`);
					});
					if (closedRestDays.length) {
						const closedLabel = formatDayIndicesGroup(closedRestDays);
						parts.push(`<span class="ym-hours-closed">定休: ${escapeHtml(closedLabel)}</span>`);
					}
				}
			} else {
				const groups = [];
				const closedDays = [];
				allKeys.forEach(idx => {
					const val = hoursMap[idx];
					if (isClosedHoursText(val)) {
						closedDays.push(idx);
						return;
					}
					const found = groups.find(g => g.val === val);
					if (found) {
						found.days.push(idx);
					} else {
						groups.push({ val, days: [idx] });
					}
				});
				groups.forEach(g => {
					const label = formatDayIndicesGroup(g.days);
					parts.push(`${escapeHtml(label)} ${escapeHtml(g.val)}`);
				});
				if (closedDays.length) {
					const closedLabel = formatDayIndicesGroup(closedDays);
					parts.push(`<span class="ym-hours-closed">定休: ${escapeHtml(closedLabel)}</span>`);
				}
			}

			if (parts.length) {
				const firstIsLive = liveIndices.length > 0;
				const joined = firstIsLive && parts.length > 1 && parts[1].includes('ym-hours-same-note')
					? `${parts[0]} ${parts[1]}`
					: parts.join(' / ');
				const cleanJoined = joined.replace(/^(?:営業時間|営業)\s*[:：]\s*/, '');
				return `<div class="ym-hours-line" style="font-size:${fontSize}; color:var(--ym-color-text-muted); margin:${margin}; line-height:1.55;">営業時間: ${cleanJoined}</div>`;
			}
		}

		const fullText = getFullBusinessHoursText(item);
		if (!fullText) return '';

		const parts = fullText.split(/\s*\/\s*/).map((seg, i) => {
			let trimmed = seg.trim();
			if (!trimmed) return '';
			if (i === 0) trimmed = trimmed.replace(/^(?:営業時間|営業)\s*[:：]\s*/, '');
			if (trimmed.startsWith('定休:') || trimmed.startsWith('定休日:') || trimmed.includes('定休日')) {
				return `<span class="ym-hours-closed">${escapeHtml(trimmed)}</span>`;
			}
			return escapeHtml(trimmed);
		}).filter(Boolean);

		if (!parts.length) return '';

		return `<div class="ym-hours-line" style="font-size:${fontSize}; color:var(--ym-color-text-muted); margin:${margin}; line-height:1.5;">営業時間: ${parts.join(' / ')}</div>`;
	}

	function renderRatingHtml(item) {
		const rating = Number(item && (item.rating || (item.extra && item.extra.rating) || 0));
		if (!rating || isNaN(rating)) return '';
		const count = Number(
			item.user_rating_count ||
			item.user_ratings_total ||
			item.rating_count ||
			(item.extra && (item.extra.user_rating_count || item.extra.rating_count)) ||
			0
		);
		return `
			<span class="ym-rating-row">
				<span class="ym-rating-star">★</span>
				<span>${rating.toFixed(1)}</span>
				${count > 0 ? `<span class="ym-rating-count">(${count}件)</span>` : ''}
			</span>
		`;
	}

	const spotRandomPhotoIdxCache = new Map();

	function isGoogleLegacyPhotoUrl(url) {
		const u = String(url || '');
		return !u || u.includes('yorimichi-cache/photos/') || u.includes('places.googleapis.com');
	}

	function getSpotUserPhotos(spot) {
		if (!spot) return [];
		if (Array.isArray(spot.user_photos) && spot.user_photos.length > 0) {
			return spot.user_photos
				.map(p => (typeof p === 'string' ? { url: p } : p))
				.filter(p => p && p.url && !isGoogleLegacyPhotoUrl(p.url));
		}
		const fallback = spot.photo_url || spot.image_url || '';
		if (fallback && !isGoogleLegacyPhotoUrl(fallback)) {
			return [{ url: fallback }];
		}
		return [];
	}

	function getSpotPhotoUrl(spot) {
		const photos = getSpotUserPhotos(spot);
		if (!photos.length) return '';
		if (photos.length === 1) return photos[0].url;
		const sid = Number(spot.id || 0);
		if (!spotRandomPhotoIdxCache.has(sid)) {
			spotRandomPhotoIdxCache.set(sid, Math.floor(Math.random() * photos.length));
		}
		const idx = spotRandomPhotoIdxCache.get(sid) % photos.length;
		return photos[idx].url;
	}

	function renderSpotPhotoGalleryHtml(spot) {
		const photos = getSpotUserPhotos(spot);
		if (!photos.length) return '';
		const sid = Number(spot.id || 0);
		return `
			<div class="ym-spot-photo-strip" aria-label="ユーザー投稿写真">
				${photos.map((p, i) => `
					<button type="button" class="ym-spot-photo-strip-btn" data-open-photo-viewer-spot="${sid}" data-open-photo-viewer-idx="${i}" aria-label="写真を拡大表示">
						<img src="${escapeHtml(p.url)}" alt="${escapeHtml(spot.place_name || '店舗写真')}" class="ym-spot-photo-strip-img" loading="lazy">
					</button>
				`).join('')}
			</div>
		`;
	}

	function openPhotoViewerModal(photos, startIdx = 0) {
		if (!Array.isArray(photos) || !photos.length) return;
		let curIdx = Math.max(0, Math.min(photos.length - 1, Number(startIdx || 0)));
		let modal = document.getElementById('ym-photo-viewer-modal');
		if (!modal) {
			modal = document.createElement('div');
			modal.id = 'ym-photo-viewer-modal';
			modal.className = 'ym-modal-backdrop';
			modal.setAttribute('role', 'dialog');
			modal.setAttribute('aria-modal', 'true');
			document.body.appendChild(modal);
		}
		const render = () => {
			const cur = photos[curIdx];
			modal.innerHTML = `
				<div class="ym-modal ym-photo-viewer-dialog">
					<div class="ym-modal-header">
						<span style="font-size:12px; color:var(--ym-color-text-muted);">${curIdx + 1} / ${photos.length}</span>
						<button type="button" class="ym-close-btn" data-close-photo-viewer="1" aria-label="閉じる">×</button>
					</div>
					<div class="ym-photo-viewer-stage">
						<img src="${escapeHtml(cur.url)}" alt="投稿写真" class="ym-photo-viewer-img">
					</div>
					${photos.length > 1 ? `
						<div style="display:flex; justify-content:space-between; gap:8px; margin-top:10px;">
							<button type="button" class="ym-btn-secondary" data-photo-viewer-nav="-1">← 前へ</button>
							<button type="button" class="ym-btn-secondary" data-photo-viewer-nav="1">次へ →</button>
						</div>
					` : ''}
				</div>
			`;
		};
		const close = () => {
			modal.classList.remove('open');
			document.removeEventListener('keydown', onKeyDown);
		};
		const onKeyDown = ev => {
			if (ev.key === 'Escape') close();
			if (ev.key === 'ArrowLeft' && photos.length > 1) {
				curIdx = (curIdx - 1 + photos.length) % photos.length;
				render();
			}
			if (ev.key === 'ArrowRight' && photos.length > 1) {
				curIdx = (curIdx + 1) % photos.length;
				render();
			}
		};
		modal.onclick = ev => {
			if (ev.target === modal || (ev.target.closest && ev.target.closest('[data-close-photo-viewer]'))) {
				close();
				return;
			}
			const navBtn = ev.target.closest ? ev.target.closest('[data-photo-viewer-nav]') : null;
			if (navBtn) {
				const delta = Number(navBtn.dataset.photoViewerNav || 0);
				curIdx = (curIdx + delta + photos.length) % photos.length;
				render();
			}
		};
		render();
		modal.classList.add('open');
		document.addEventListener('keydown', onKeyDown);
	}

	function buildGoogleMapsPlaceUrl(placeOrName, placeId) {
		let queryVal = '';
		let pid = '';
		if (placeOrName && typeof placeOrName === 'object') {
			const nameStr = String(placeOrName.place_name || '').trim();
			const lat = Number(placeOrName.lat || 0);
			const lng = Number(placeOrName.lng || 0);
			queryVal = nameStr || ((lat && lng) ? `${lat},${lng}` : '');
			pid = String(placeOrName.google_place_id || placeOrName.place_id || '').trim();
		} else {
			queryVal = String(placeOrName || '').trim();
			pid = String(placeId || '').trim();
		}
		if (!queryVal) return '';
		let url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryVal)}`;
		if (pid) {
			url += `&query_place_id=${encodeURIComponent(pid)}`;
		}
		return url;
	}

	function buildGoogleMapsDirUrl(name, placeId = '', lat = 0, lng = 0, mode = 'walking') {
		const dest = (lat && lng) ? `${lat},${lng}` : encodeURIComponent(name || '');
		let url = `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=${mode}`;
		if (placeId && !(lat && lng)) {
			url += `&destination_place_id=${encodeURIComponent(placeId)}`;
		}
		return url;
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
		const headers = Object.assign({}, options.headers || {});
		const isFormData = (typeof FormData !== 'undefined' && options.body instanceof FormData);
		if (!isFormData && !headers['Content-Type']) {
			headers['Content-Type'] = 'application/json';
		}
		if (ymConfig.nonce) {
			headers['X-WP-Nonce'] = ymConfig.nonce;
		}
		if (state.auth && state.auth.token) {
			headers['X-YM-Auth-Token'] = state.auth.token;
		}
		headers['X-YM-Guest-Token'] = getGuestToken();

		const res = await fetch(ymConfig.restUrl.replace(/\/$/, '') + endpoint, Object.assign({ cache: 'no-store' }, options, { headers }));
		const data = await res.json().catch(() => ({}));
		if (!res.ok) {
			const err = new Error(data.message || '通信エラーが発生しました');
			err.status = res.status;
			err.code = data.code || '';
			err.retryAfter = Number((data && data.data && data.data.retry_after) || 0);
			throw err;
		}
		return data;
	}

	async function fetchPlaceDetailsCached(placeId) {
		const cleanId = String(placeId || '').replace(/^places\//, '');
		if (!cleanId) return null;
		if (poiMemoryCache.has(cleanId)) {
			return poiMemoryCache.get(cleanId);
		}
		try {
			const rawStore = sessionStorage.getItem(STORAGE_KEYS.poiCache);
			const parsed = rawStore ? JSON.parse(rawStore) : {};
			if (parsed[cleanId]) {
				poiMemoryCache.set(cleanId, parsed[cleanId]);
				return parsed[cleanId];
			}
		} catch (e) {}

		const detail = await apiFetch(`/places/details?place_id=${encodeURIComponent(cleanId)}`, { method: 'GET' });
		if (detail && detail.place_name) {
			poiMemoryCache.set(cleanId, detail);
			try {
				const rawStore = sessionStorage.getItem(STORAGE_KEYS.poiCache);
				const parsed = rawStore ? JSON.parse(rawStore) : {};
				parsed[cleanId] = detail;
				const keys = Object.keys(parsed);
				if (keys.length > 40) {
					delete parsed[keys[0]];
				}
				sessionStorage.setItem(STORAGE_KEYS.poiCache, JSON.stringify(parsed));
			} catch (e) {}
		}
		return detail;
	}

	async function uploadImageFile(file) {
		if (!file) return '';
		const formData = new FormData();
		formData.append('image', file);
		const res = await apiFetch('/upload', {
			method: 'POST',
			body: formData
		});
		return res && res.image_url ? res.image_url : '';
	}

	function applyPayload(payload) {
		if (!payload) return;
		state.venues = payload.venues || [];
		state.spots = payload.spots || [];
		state.questions = payload.questions || [];
		state.publicPlans = dedupePlansList(payload.public_plans || []);
		state.blogs = payload.blogs || [];
	}

	function detectDefaultVenueId() {
		const urlParams = new URLSearchParams(window.location.search);
		const qVenue = Number(urlParams.get('venue') || 0);
		if (qVenue && getVenueById(qVenue)) return qVenue;

		if (!state.venues.length) return 0;
		const todayStr = ymConfig.serverToday || new Date().toISOString().slice(0, 10);
		const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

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

	let mapsLoadPromise = null;

	function loadGoogleMapsApi(timeoutMs = 10000) {
		if (window.google && window.google.maps && typeof window.google.maps.importLibrary === 'function') {
			return Promise.resolve(true);
		}
		if (!ymConfig.hasApiKey || !ymConfig.mapsApiKey || state.mapsLoadFailed) {
			return Promise.resolve(false);
		}
		if (mapsLoadPromise) {
			return mapsLoadPromise;
		}
		mapsLoadPromise = new Promise(resolve => {
			if (!document.getElementById('ym-google-maps-sdk')) {
				const script = document.createElement('script');
				script.id = 'ym-google-maps-sdk';
				script.async = true;
				script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(ymConfig.mapsApiKey)}&libraries=places,marker&language=ja&region=JP&loading=async`;
				script.onerror = () => {
					state.mapsLoadFailed = true;
					resolve(false);
				};
				document.head.appendChild(script);
			}
			const start = Date.now();
			const timer = setInterval(() => {
				if (window.google && window.google.maps && typeof window.google.maps.importLibrary === 'function') {
					clearInterval(timer);
					resolve(true);
				} else if (Date.now() - start >= timeoutMs) {
					clearInterval(timer);
					state.mapsLoadFailed = true;
					resolve(false);
				}
			}, 100);
		});
		return mapsLoadPromise;
	}

	function waitForGoogleMaps(timeoutMs = 10000) {
		return loadGoogleMapsApi(timeoutMs);
	}

	function getMarkerCollisionBehavior() {
		return (window.google && google.maps && google.maps.CollisionBehavior && google.maps.CollisionBehavior.REQUIRED_AND_HIDES_OPTIONAL)
			|| 'REQUIRED_AND_HIDES_OPTIONAL';
	}

	function createAdvMarkerPin(variant = '', tooltipTitle = '', onClickFn = null) {
		const wrap = document.createElement('div');
		wrap.className = 'ym-map-pin-wrap' + (variant ? ' ' + variant : '');
		if (tooltipTitle) {
			wrap.title = tooltipTitle;
		}

		let fillColor = '#dc2626';
		let strokeColor = '#f7f7f7';
		let innerMark = '<circle cx="14" cy="13" r="4.5" fill="#f7f7f7"/>';

		if (variant === 'is-venue') {
			fillColor = '#5CC8B2';
			strokeColor = '#1E3A3A';
			innerMark = `
				<g transform="translate(5.5 4.8) scale(0.7)">
					<ellipse cx="9.2" cy="8.2" rx="3.4" ry="2.2" transform="rotate(-24 9.2 8.2)" fill="#f7f7f7" stroke="#333333" stroke-width="1.1"/>
					<ellipse cx="14.8" cy="8.2" rx="3.4" ry="2.2" transform="rotate(24 14.8 8.2)" fill="#f7f7f7" stroke="#333333" stroke-width="1.1"/>
					<ellipse cx="12" cy="14" rx="5.5" ry="4.6" fill="#f4c542" stroke="#333333" stroke-width="1.3"/>
					<path d="M9.6 10.1v7.8M12 9.5v9M14.4 10.1v7.8" stroke="#333333" stroke-width="1.5" stroke-linecap="round"/>
					<circle cx="17.3" cy="13.8" r="2.1" fill="#333333"/>
				</g>
			`;
		} else if (variant === 'is-spot-bookmarked') {
			fillColor = '#eff6ff';
			strokeColor = '#2563eb';
			innerMark = '<path d="M10.5 8.5h7a1 1 0 0 1 1 1v9l-4.5-3.2-4.5 3.2v-9a1 1 0 0 1 1-1z" fill="#1d4ed8"/>';
		} else if (variant === 'is-poi-temp') {
			fillColor = '#2563eb';
		}

		wrap.innerHTML = `
			<svg class="ym-map-pin-svg" viewBox="0 0 28 36" aria-hidden="true">
				<path d="M14 1C7.373 1 2 6.373 2 13c0 8.5 12 21.5 12 21.5S26 21.5 26 13c0-6.627-5.373-12-12-12z"
					  fill="${fillColor}" stroke="${strokeColor}" stroke-width="2"/>
				<g class="ym-pin-inner-upright">${innerMark}</g>
			</svg>
		`;

		if (typeof onClickFn === 'function') {
			wrap.addEventListener('click', ev => {
				ev.stopPropagation();
				onClickFn();
			});
		}
		return wrap;
	}

	function createCurrentLocationBadge() {
		const wrap = document.createElement('div');
		wrap.className = 'ym-current-location-marker';
		wrap.innerHTML = '<span class="ym-current-location-pulse"></span><span class="ym-current-location-dot"></span>';
		return wrap;
	}

	async function syncAuthSessionOnBoot() {
		if (!state.auth || !state.auth.token) return;
		try {
			const data = await apiFetch('/auth/me', { method: 'GET' });
			if (data && data.user) {
				state.auth.user = data.user;
				saveAuth(state.auth);
				applyMypageDataToState(data);
			}
		} catch (err) {
			if (err && err.status === 401) {
				saveAuth(null);
			}
		}
	}

	function applyMypageDataToState(data) {
		state.mypageData = data;
		state.likedSpotIds = new Set((data.liked_spot_ids || (data.liked_spots || []).map(s => s.id)).map(Number).filter(n => n > 0));
		state.likedPlanIds = new Set((data.liked_plan_ids || []).map(Number).filter(n => n > 0));
		const nextWishlist = new Set((data.wishlist_spot_ids || (data.wishlist_spots || []).map(s => s.id)).map(Number).filter(n => n > 0));
		pendingBookmarkOps.forEach((_, sid) => {
			if (state.wishlistSpotIds.has(sid)) {
				nextWishlist.add(sid);
			} else {
				nextWishlist.delete(sid);
			}
		});
		state.wishlistSpotIds = nextWishlist;
		state.visitedSpotIds = new Set((data.visited_spot_ids || (data.visited_spots || []).map(s => s.id)).map(Number).filter(n => n > 0));
	}

	function upsertMyPlanInState(plan) {
		if (!plan || !state.auth || !state.auth.token) return;
		if (!state.mypageData || typeof state.mypageData !== 'object') {
			state.mypageData = { plans: [], spots: [], questions: [], liked_spots: [], wishlist_spots: [], visited_spots: [] };
		}
		const prev = Array.isArray(state.mypageData.plans) ? state.mypageData.plans : [];
		const targetId = Number(plan.id || 0);
		const targetCode = String(plan.share_code || '');
		const filtered = prev.filter(p => {
			if (!p) return false;
			if (targetId > 0 && Number(p.id || 0) === targetId) return false;
			if (targetCode && String(p.share_code || '') === targetCode) return false;
			return true;
		});
		const normalizedPlan = Object.assign({}, plan, {
			item_count: Array.isArray(plan.items) ? plan.items.length : Number(plan.item_count || 0)
		});
		state.mypageData.plans = dedupePlansList([normalizedPlan, ...filtered]);
	}

	async function ensureMyPlansLoaded(force = false) {
		if (!state.auth || !state.auth.token) return;
		if (!force && state.mypageData && Array.isArray(state.mypageData.plans)) return;
		if (myPlansFetchInFlight) return;
		myPlansFetchInFlight = true;
		state.myPlansLoading = true;
		state.myPlansError = '';
		if (state.activeTab === 'plans' && state.plansSubTab === 'mine' && !state.activeShiori && state.viewMode !== 'mypage') {
			renderActivePanel();
		}
		try {
			const data = await apiFetch('/auth/me', { method: 'GET' });
			if (data && data.user) {
				state.auth.user = data.user;
				saveAuth(state.auth);
				applyMypageDataToState(data);
				state.myPlansError = '';
			} else {
				state.myPlansError = 'マイしおりデータの形式が不正でした。';
			}
		} catch (err) {
			if (err && err.status === 401) {
				saveAuth(null);
			} else {
				const st = err && err.status ? ` (HTTP ${err.status})` : '';
				state.myPlansError = `${err && err.message ? err.message : 'しおり一覧の取得に失敗しました'}${st}`;
			}
		} finally {
			state.myPlansLoading = false;
			myPlansFetchInFlight = false;
			if (state.activeTab === 'plans' && !state.activeShiori && state.viewMode !== 'mypage') {
				renderActivePanel();
			}
		}
	}

	function maybeShowGuestSignupNudge() {
		if (state.auth && state.auth.token) return;
		try {
			if (localStorage.getItem(STORAGE_KEYS.guestSignupPrompted) === '1') return;
			localStorage.setItem(STORAGE_KEYS.guestSignupPrompted, '1');
		} catch (e) {}
		const modal = document.getElementById('ym-guest-nudge-modal');
		if (modal) modal.classList.add('open');
	}

	function updateExpandedMapHeightVar() {
		const mapWrap = document.getElementById('ym-map-wrap');
		if (!mapWrap || state.mapSizeMode !== 'expanded' || state.viewMode === 'mypage') return;
		const rect = mapWrap.getBoundingClientRect();
		const offsetPx = Math.max(0, Math.round(rect.top));
		document.documentElement.style.setProperty('--ym-map-expanded-offset', `${offsetPx}px`);
	}

	async function setMapSizeMode(mode) {
		const nextMode = (mode === 'collapsed' || mode === 'expanded') ? mode : 'normal';
		state.mapSizeMode = nextMode;
		state.mapCollapsed = nextMode === 'collapsed';
		if (state.mapCollapsed) {
			closeMainSpotDrawer();
			if (state.expandedClusterId) closeExpandedCluster();
		}
		syncFilterToggleUi();
		if (!state.mapCollapsed && !state.mainMap) {
			await initMainGoogleMap();
		}
		requestAnimationFrame(() => {
			if (state.mapSizeMode === 'expanded') {
				updateExpandedMapHeightVar();
			}
			if (state.mainMap && window.google && window.google.maps && window.google.maps.event) {
				window.google.maps.event.trigger(state.mainMap, 'resize');
			}
			if (!state.mapCollapsed) {
				// サイズ変更後は必ず1回クラスタリングし直す（折りたたみ中に保留したピン同期もここで反映）
				state.mainMapClusterDirty = true;
				flushDeferredMainMapSync();
			}
			updateCandidateSheetMaxHeight();
		});
	}

	// 折りたたみ中・別ビュー表示中に保留したピン再構築・クラスタリングを、地図表示時に1回だけ反映する（表示範囲は動かさない）
	async function flushDeferredMainMapSync() {
		if (!state.mainMap || state.mapCollapsed || state.viewMode !== 'map') return;
		const needsPins = Boolean(state.mainMapPinsDirty);
		const needsCluster = Boolean(state.mainMapClusterDirty);
		state.mainMapPinsDirty = false;
		state.mainMapClusterDirty = false;
		const clusterCountBefore = clusterApplyCount;
		if (needsPins) {
			await refreshMainMapPins({ preserveViewport: true });
		}
		if (needsCluster && clusterCountBefore === clusterApplyCount && !state.mapCollapsed && state.viewMode === 'map') {
			applyMainMapPinClustering();
		}
	}

	function syncFilterToggleUi() {
		const filterBtn = document.getElementById('ym-toggle-filter-btn');
		const filterBox = document.getElementById('ym-filter-collapsible');
		const mapBtn = document.getElementById('ym-toggle-map-btn');
		const mapRestoreBtn = document.getElementById('ym-map-restore-btn');
		const mapWrap = document.getElementById('ym-map-wrap');
		const mapFallback = document.getElementById('ym-map-fallback');

		if (state.mapCollapsed && state.mapSizeMode !== 'collapsed') {
			state.mapSizeMode = 'collapsed';
		} else if (!state.mapCollapsed && state.mapSizeMode === 'collapsed') {
			state.mapSizeMode = 'normal';
		}
		const isExpanded = state.mapSizeMode === 'expanded' && state.viewMode !== 'mypage';
		document.body.classList.toggle('ym-map-expanded', isExpanded);

		const activeCount = (state.selectedCategory !== 'all' ? 1 : 0)
			+ (state.selectedTimeSlot !== 'all' ? 1 : 0)
			+ (state.searchQuery.trim() ? 1 : 0);
		if (filterBtn) {
			const arrow = state.filterOpen ? '▴' : '▾';
			filterBtn.textContent = activeCount > 0 ? `絞込(${activeCount}) ${arrow}` : `絞込 ${arrow}`;
			filterBtn.classList.toggle('has-active', activeCount > 0);
		}
		if (filterBox) {
			filterBox.classList.toggle('open', state.filterOpen);
		}
		if (mapBtn) {
			if (state.mapSizeMode === 'collapsed') {
				mapBtn.textContent = '地図 開く';
				mapBtn.setAttribute('aria-label', '地図をふつうサイズで開く');
			} else if (state.mapSizeMode === 'expanded') {
				mapBtn.textContent = '地図 たたむ';
				mapBtn.setAttribute('aria-label', '地図をたたむ');
			} else {
				mapBtn.textContent = '地図 全画面';
				mapBtn.setAttribute('aria-label', '地図を全画面表示にする');
			}
			mapBtn.classList.toggle('has-active', state.mapSizeMode !== 'normal');
		}
		if (mapRestoreBtn) {
			mapRestoreBtn.hidden = !isExpanded;
		}
		if (mapWrap) {
			mapWrap.classList.toggle('is-collapsed', state.mapCollapsed);
			mapWrap.classList.toggle('is-expanded', isExpanded);
		}
		if (mapFallback) {
			const showFallback = Boolean(state.mapCollapsed && (ymConfig.apiLimitNear || state.mapsLoadFailed));
			mapFallback.style.display = showFallback ? 'flex' : 'none';
		}
		if (isExpanded) {
			requestAnimationFrame(updateExpandedMapHeightVar);
		}
	}

	async function ensureMapVisible({ openMapIfCollapsed = false } = {}) {
		if (state.mapCollapsed) {
			if (!openMapIfCollapsed) {
				return false;
			}
			state.mapSizeMode = 'normal';
			state.mapCollapsed = false;
			syncFilterToggleUi();
		}
		if (!state.mainMap) {
			await initMainGoogleMap();
		} else {
			await flushDeferredMainMapSync();
		}
		return true;
	}

	document.addEventListener('DOMContentLoaded', async () => {
		const root = document.getElementById('ym-app') || document.getElementById('ym-app-root') || document.body;
		renderAppShell(root);
		syncAllPostConsentSlots();
		bindGlobalEvents();
		initDraggableFab();
		updateHeaderAuthButton();
		syncFilterToggleUi();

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
			if (ymConfig.isDebug) console.error(err);
		}

		await syncAuthSessionOnBoot();
		populateVenueSelects();
		state.selectedVenueId = detectDefaultVenueId();
		const venueSelect = document.getElementById('ym-venue-select');
		if (venueSelect) venueSelect.value = String(state.selectedVenueId);

		const params = new URLSearchParams(window.location.search);
		const isMypageUrl = params.get('view') === 'mypage';

		// 初見時に「お助け募集」が0件で「みんなの寄り道」に店舗がある場合は、寄り道タブを初期表示にして空画面を回避
		if (!isMypageUrl && !params.get('q') && !params.get('shiori') && !params.get('picks')) {
			if (getFilteredQuestions().length === 0 && getFilteredSpots().length > 0) {
				state.activeTab = 'spots';
				syncTabButtons();
			}
		}

		renderActivePanel();
		handleInitialDeepLinks();

		if (isMypageUrl) {
			if (state.auth && state.auth.token) {
				enterMypageView(false);
			} else {
				openAuthModal('login');
			}
		} else if (shouldShowInitialWelcome(params)) {
			enterWelcomeView(false);
		} else if (!state.mapCollapsed) {
			initMainGoogleMap();
		}
	});

	async function handleInitialDeepLinks() {
		const params = new URLSearchParams(window.location.search);
		const qId = Number(params.get('q') || 0);
		const picksParam = params.get('picks') || '';
		// URLの ?shiori= 共有リンク直アクセス時のみ個別しおりを開き、通常起動時は一覧画面をデフォルト表示する
		const shioriCode = params.get('shiori') || '';

		if (picksParam) {
			state.picksSpotIds = picksParam
				.split(',')
				.map(x => Number(x.trim()))
				.filter(n => n > 0 && getSpotById(n));
			if (state.picksSpotIds.length) {
				state.activeTab = 'spots';
				syncTabButtons();
				await refreshMainMapPins();
				renderActivePanel();
			}
		}

		if (shioriCode) {
			try {
				const res = await apiFetch(`/shiori/${encodeURIComponent(shioriCode)}`, { method: 'GET' });
				if (res && res.plan) {
					state.activeShiori = res.plan;
					const initView = resolveInitialShioriView(res.plan, 'matrix', false);
					state.activeShioriDay = initView.dayNum;
					state.shioriViewMode = initView.viewMode;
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
				state.activeTab = 'questions';
				state.expandedQuestionId = qId;
				syncTabButtons();
				await refreshMainMapPins();
				renderActivePanel();
				setTimeout(() => {
					const cardEl = document.querySelector(`[data-open-question="${qId}"]`);
					if (cardEl) cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
				}, 100);
			}
		}
	}

	function renderAppShell(container) {
		const catChips = Object.entries(CATEGORIES)
			.map(([k, v]) => `<button type="button" class="ym-filter-chip" data-filter-cat="${k}">${v.shortLabel}</button>`)
			.join('');

		const timeChips = Object.entries(TIME_SLOTS)
			.map(([k, v]) => `<button type="button" class="ym-filter-chip" data-filter-time="${k}">${v.shortLabel}</button>`)
			.join('');

		const timeSelectOptions = QUARTER_HOURS_OPTIONS
			.map(t => `<option value="${t}">${t}</option>`)
			.join('');

		container.innerHTML = `
			<div class="ym-app-shell">
				<div id="ym-welcome-view" class="ym-welcome-page" style="display:none;"></div>
				<div id="ym-mypage-view" class="ym-mypage-page" style="display:none;"></div>
				<div id="ym-map-view" class="ym-scroll-body">
					<header class="ym-brand-header">
						<div class="ym-brand-title-group">
							<h1 class="ym-title">${escapeHtml(ymConfig.siteTitle)}</h1>
						</div>
						<div class="ym-header-actions">
							<button type="button" id="ym-open-auth-btn" class="ym-auth-header-btn">ログイン</button>
							<button type="button" id="ym-open-help-btn" class="ym-help-btn">${getHelpIconSvg(15)}<span>使い方</span></button>
						</div>
					</header>

					<div class="ym-sticky-dock">
						<div class="ym-filter-area">
							<div class="ym-venue-row">
								<select id="ym-venue-select" class="ym-select" aria-label="会場を選択">
									<option value="0">全会場表示</option>
								</select>
								<button type="button" id="ym-toggle-filter-btn" class="ym-dock-toggle-btn">絞込 ▾</button>
								<button type="button" id="ym-map-restore-btn" class="ym-dock-toggle-btn" hidden aria-label="地図をふつうサイズに戻す">戻す</button>
								<button type="button" id="ym-toggle-map-btn" class="ym-dock-toggle-btn">地図 全画面</button>
							</div>
							<div id="ym-filter-collapsible" class="ym-filter-collapsible">
								<div class="ym-shared-search-row">
									<input type="search" id="ym-shared-search-input" class="ym-input" value="" placeholder="共通検索（店名・募集・条件・しおり）">
									<button type="button" id="ym-shared-search-clear-btn" class="ym-btn-secondary" style="display:none; padding:6px 9px; font-size:11.5px;">消去</button>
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
						</div>

						<div id="ym-map-fallback" class="ym-map-fallback-box" style="display:none;">
							<span>本日の地図API利用上限に接近中のため、必要なときのみ地図を読み込みます。</span>
							<button type="button" id="ym-map-fallback-open-btn" class="ym-btn-secondary">タップして地図を表示</button>
						</div>

						<div id="ym-map-wrap" class="ym-map-wrap">
							<div id="ym-google-map"></div>
							<button type="button" id="ym-gps-btn" class="ym-gps-float-btn" title="現在地を表示" aria-label="現在地を表示">
								${MY_LOCATION_SVG}
							</button>
						</div>

						<nav class="ym-tabs">
							<button type="button" class="ym-tab-btn active" data-tab="questions">お助け募集・回答</button>
							<button type="button" class="ym-tab-btn" data-tab="spots">おすすめスポット</button>
							<button type="button" class="ym-tab-btn" data-tab="plans">旅のしおり</button>
						</nav>
					</div>

					<main id="ym-panel-content" class="ym-panel"></main>

					<footer class="ym-footer-note">
						<div>※本サイトは『ずっと真夜中でいいのに。』を応援するファンによる非公式・個人運営の共有ツールです。</div>
						<div class="ym-footer-legal-links">${buildLegalLinksRowHtml()}</div>
					</footer>
				</div>
			</div>

			<div id="ym-cluster-list-panel" class="ym-cluster-list-panel" hidden></div>
			<div id="ym-selected-spot-drawer" class="ym-selected-spot-drawer"></div>
			<div id="ym-active-shiori-dock-wrap"></div>
			<div id="ym-toast-container" class="ym-toast-container" aria-live="polite"></div>

			<div id="ym-fab-stack" class="ym-fab-stack">
				<div id="ym-fab-menu" class="ym-fab-menu" role="menu" aria-label="新規作成メニュー" hidden>
					<button type="button" id="ym-fab-question" class="ym-fab-menu-item" role="menuitem">
						<span class="ym-fab-menu-title">お助け質問をする</span>
						<span class="ym-fab-menu-sub">地元民や遠征民にお店を聞く</span>
					</button>
					<button type="button" id="ym-fab-spot" class="ym-fab-menu-item" role="menuitem">
						<span class="ym-fab-menu-title">スポットを登録する</span>
						<span class="ym-fab-menu-sub">おすすめのお店・場所を地図に追加する</span>
					</button>
					<button type="button" id="ym-fab-shiori" class="ym-fab-menu-item" role="menuitem">
						<span class="ym-fab-menu-title">旅のしおりを作る</span>
						<span class="ym-fab-menu-sub">1日〜複数日の遠征予定を組み立てる</span>
					</button>
				</div>
				<button type="button" id="ym-fab-toggle" class="ym-fab-circle-btn" aria-label="作成メニューを開く" aria-expanded="false" aria-controls="ym-fab-menu">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="12" y1="5" x2="12" y2="19"/>
						<line x1="5" y1="12" x2="19" y2="12"/>
					</svg>
				</button>
			</div>

			<!-- 1. 「お店を教える」モーダル -->
			<div id="ym-helper-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">お店を教える</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-helper-modal">×</button>
					</div>
					<div id="ym-helper-q-summary" class="ym-helper-q-summary"></div>

					<form id="ym-helper-form">
						<input type="text" name="website" class="ym-honeypot-field" tabindex="-1" autocomplete="off">
						<p class="ym-required-legend"><span class="ym-required-mark" aria-hidden="true">*</span> は必須項目です</p>

						<div class="ym-helper-map-hero">
							<div id="ym-helper-google-map"></div>
						</div>
						<div style="font-size:11px; color:var(--ym-color-text-muted); margin-bottom:6px;">地図タップ・候補チップ・下の検索欄からお店を選択<span class="ym-required-mark" aria-hidden="true">*</span></div>
						<div id="ym-helper-pin-strip" class="ym-helper-pin-strip"></div>

						<div class="ym-form-group ym-search-wrap" style="margin-bottom:8px;">
							<div class="ym-helper-search-bar">
								<input type="text" id="ym-helper-place-search" class="ym-input" autocomplete="off" placeholder="店名で検索（補助）">
								<button type="button" id="ym-helper-search-exec-btn" class="ym-btn-secondary">検索</button>
							</div>
							<div id="ym-helper-autocomplete-list" class="ym-autocomplete-dropdown"></div>
						</div>

						<div id="ym-helper-place-card" class="ym-helper-place-card"></div>

						<div class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">カテゴリー<span class="ym-required-mark" aria-hidden="true">*</span></span><span class="ym-label-sub">ご当地は重複選択可</span></label>
							<div id="ym-helper-cat-grid" class="ym-push-grid-3">
								${Object.entries(CATEGORIES).map(([k, v]) => `<button type="button" class="ym-push-btn" data-val="${k}">${v.shortLabel}</button>`).join('')}
							</div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">おすすめメモ<span class="ym-required-mark" aria-hidden="true">*</span></span><span class="ym-label-sub">140字以内</span></label>
							<textarea id="ym-helper-comment" class="ym-textarea" rows="2" maxlength="140" placeholder="例：徒歩5分、16時頃でもすぐ入れました！" required></textarea>
						</div>

						<details class="ym-helper-details">
							<summary>＋ 予算・設備・名前を補足（任意）</summary>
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

						<div class="ym-post-consent-slot" data-post-consent-slot="helper"></div>
						<button type="submit" class="ym-submit-btn">回答を投稿</button>
					</form>
				</div>
			</div>

			<!-- 2. 新規お助け募集モーダル -->
			<div id="ym-question-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">お助け募集を投稿</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-question-modal">×</button>
					</div>
					<form id="ym-question-form">
						<input type="text" name="website" class="ym-honeypot-field" tabindex="-1" autocomplete="off">
						<p class="ym-required-legend"><span class="ym-required-mark" aria-hidden="true">*</span> は必須項目です</p>
						<div class="ym-form-group">
							<label class="ym-label">対象会場<span class="ym-required-mark" aria-hidden="true">*</span></label>
							<select id="ym-q-venue" class="ym-select" required></select>
						</div>
						<div class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">ジャンル</span><span class="ym-label-sub">1つ選択</span></label>
							<div id="ym-q-cat-grid" class="ym-cat-radio-grid">
								<label class="ym-cat-radio-card"><input type="radio" name="ym-q-cat" value="" checked><span>指定なし</span></label>
								<label class="ym-cat-radio-card"><input type="radio" name="ym-q-cat" value="ramen"><span>ラーメン・麺類</span></label>
								<label class="ym-cat-radio-card"><input type="radio" name="ym-q-cat" value="cafe"><span>喫茶店・カフェ</span></label>
								<label class="ym-cat-radio-card"><input type="radio" name="ym-q-cat" value="dining"><span>ご飯・居酒屋</span></label>
								<label class="ym-cat-radio-card"><input type="radio" name="ym-q-cat" value="sightseeing"><span>観光・暇つぶし</span></label>
								<label class="ym-cat-radio-card"><input type="radio" name="ym-q-cat" value="other"><span>その他</span></label>
							</div>
							<label class="ym-local-food-bar">
								<input type="checkbox" id="ym-q-local-food">
								<span><strong>名物・ご当地グルメ</strong> <span style="font-size:11px; color:var(--ym-color-text-muted);">（上のジャンルと併用できます）</span></span>
							</label>
						</div>
						<div class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">条件</span><span class="ym-label-sub">時間帯・人数・移動手段</span></label>
							<div class="ym-q-cond-grid-3">
								<select id="ym-q-time" class="ym-select" aria-label="時間帯">
									${Object.entries(TIME_SLOTS).map(([k, v]) => `<option value="${k}" ${k === 'before_live' ? 'selected' : ''}>${v.shortLabel}</option>`).join('')}
								</select>
								<select id="ym-q-party" class="ym-select" aria-label="人数">
									${Object.entries(PARTY_LABELS).map(([k, label]) => `<option value="${k}">${label}</option>`).join('')}
								</select>
								<select id="ym-q-transport" class="ym-select" aria-label="移動手段">
									${Object.entries(TRANSPORT_LABELS).map(([k, label]) => `<option value="${k}">${label}</option>`).join('')}
								</select>
							</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">タイトル<span class="ym-required-mark" aria-hidden="true">*</span></span><span class="ym-label-sub">60字以内</span></label>
							<input type="text" id="ym-q-title" class="ym-input" maxlength="60" placeholder="例：開演前に1人で入れるラーメン屋教えて！" required>
						</div>
						<div class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">希望内容</span><span class="ym-label-sub">任意・140字以内</span></label>
							<textarea id="ym-q-body" class="ym-textarea" rows="3" maxlength="140" placeholder="例：16時頃に会場近くで食べられるお店を探しています。（空欄でも投稿可）"></textarea>
						</div>
						<div class="ym-form-group">
							<label style="display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:700; cursor:pointer;">
								<input type="checkbox" id="ym-q-urgent"> 当日急募として優先表示
							</label>
						</div>
						<div class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">ニックネーム</span><span class="ym-label-sub">任意</span></label>
							<input type="text" id="ym-q-nickname" class="ym-input" maxlength="30" placeholder="未入力時は「名無しの遠征民」">
						</div>
						<div class="ym-form-group">
							<label style="display:flex; align-items:center; gap:6px; font-size:12px; cursor:pointer;">
								<input type="checkbox" id="ym-q-anonymous"> 匿名で投稿する
							</label>
						</div>
						<div class="ym-post-consent-slot" data-post-consent-slot="question"></div>
						<button type="submit" class="ym-submit-btn">募集を投稿</button>
					</form>
				</div>
			</div>

			<!-- 3. 旅のしおり 初回作成モーダル -->
			<div id="ym-create-shiori-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">旅のしおりを作成</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-create-shiori-modal">×</button>
					</div>
					<form id="ym-create-shiori-form">
						<div class="ym-form-group">
							<p class="ym-required-legend"><span class="ym-required-mark" aria-hidden="true">*</span> は必須項目です</p>
							<label class="ym-label">しおりタイトル<span class="ym-required-mark" aria-hidden="true">*</span></label>
							<input type="text" id="ym-shiori-title" class="ym-input" maxlength="80" placeholder="例：アピクラ広島 遠征しおり" required>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">会場<span class="ym-required-mark" aria-hidden="true">*</span></label>
							<select id="ym-shiori-venue" class="ym-select" required></select>
						</div>
						<div id="ym-shiori-live-dates-wrap" class="ym-form-group" style="display:none;">
							<label class="ym-label"><span class="ym-label-main">参加する公演日</span><span class="ym-label-sub">複数選択可</span></label>
							<div id="ym-shiori-live-dates-chips" class="ym-live-date-chips"></div>
							<div style="font-size:11px; color:var(--ym-color-text-muted); margin-top:4px;">※両日選択で自動的に複数日程へ連動します。前泊・後泊は下のチェックから広げられます。</div>
						</div>
						<div id="ym-shiori-single-date-wrap" class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">訪問日</span><span class="ym-label-sub">開催日を自動セット</span></label>
							<input type="date" id="ym-shiori-visit-date" class="ym-input" required>
						</div>
						<div class="ym-form-group">
							<label style="display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:700; cursor:pointer;">
								<input type="checkbox" id="ym-shiori-multiday-toggle"> 前泊・後泊・複数日程にする
							</label>
						</div>
						<div id="ym-shiori-multiday-wrap" class="ym-form-group" style="display:none; background:var(--ym-color-bg-base); padding:10px; border-radius:8px; border:1px solid var(--ym-color-border);">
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
							<div id="ym-shiori-days-preview" style="font-size:11.5px; color:var(--ym-color-text-muted); margin-top:6px; font-weight:700;"></div>
						</div>
						<p style="font-size:11.5px; color:var(--ym-color-text-muted); margin:0 0 10px;">※作成時は非公開（URLを知っている人のみ閲覧可）で作成されます。</p>
						<button type="submit" class="ym-submit-btn">作成する</button>
					</form>
				</div>
			</div>

			<!-- 4. スポット登録・予定追加モーダル（会場選択は折りたたみ式にして地図をすぐ表示） -->
			<div id="ym-spot-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 id="ym-spot-modal-title" class="ym-modal-title">スポット登録</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-spot-modal">×</button>
					</div>
					<form id="ym-spot-form">
						<input type="text" name="website" class="ym-honeypot-field" tabindex="-1" autocomplete="off">
						<input type="hidden" id="ym-spot-mode" value="public_spot">

						<div class="ym-form-group" id="ym-spot-venue-wrap">
							<div class="ym-venue-picker-bar">
								<span>会場: <strong id="ym-spot-venue-current-label">-</strong></span>
								<button type="button" id="ym-spot-venue-toggle-btn" class="ym-btn-secondary" style="padding:4px 9px; font-size:11.5px;">会場変更 ▾</button>
							</div>
							<div id="ym-spot-venue-grid" class="ym-push-grid-2" style="display:none; margin-top:8px; max-height:180px; overflow-y:auto;"></div>
							<select id="ym-spot-venue" class="ym-select" style="display:none;"></select>
						</div>

						<div class="ym-form-group" id="ym-spot-plan-title-wrap" style="display:none;">
							<label class="ym-label"><span class="ym-label-main">予定内容</span><span class="ym-label-sub">空欄で場所名</span></label>
							<input type="text" id="ym-spot-plan-title" class="ym-input" maxlength="80" placeholder="予定内容（空欄で場所名）">
						</div>

						<div class="ym-form-group" id="ym-spot-time-wrap" style="display:none;">
							<label class="ym-label"><span class="ym-label-main">時間</span><span class="ym-label-sub">15分刻み・未指定なら候補へ</span></label>
							<select id="ym-spot-target-hour" class="ym-select">
								<option value="">時間未定（候補 / 拠点メモ）</option>
								${timeSelectOptions}
							</select>
						</div>

						<div class="ym-form-group" id="ym-spot-cat-wrap">
							<label class="ym-label"><span class="ym-label-main">カテゴリー</span><span class="ym-label-sub">1つ選択</span></label>
							<div id="ym-spot-cat-grid" class="ym-cat-radio-grid">
								<label class="ym-cat-radio-card"><input type="radio" name="ym-spot-cat" value="ramen" checked><span>ラーメン・麺類</span></label>
								<label class="ym-cat-radio-card"><input type="radio" name="ym-spot-cat" value="cafe"><span>喫茶店・カフェ</span></label>
								<label class="ym-cat-radio-card"><input type="radio" name="ym-spot-cat" value="dining"><span>ご飯・居酒屋</span></label>
								<label class="ym-cat-radio-card"><input type="radio" name="ym-spot-cat" value="sightseeing"><span>観光・暇つぶし</span></label>
								<label class="ym-cat-radio-card"><input type="radio" name="ym-spot-cat" value="other"><span>その他</span></label>
							</div>
							<label class="ym-local-food-bar">
								<input type="checkbox" id="ym-spot-local-food">
								<span><strong>名物・ご当地グルメ</strong> <span style="font-size:11px; color:var(--ym-color-text-muted);">（上のジャンルと併用できます）</span></span>
							</label>
						</div>

						<div id="ym-spot-map-section">
							<div class="ym-spot-map-hero">
								<div id="ym-spot-google-map"></div>
							</div>
							<div style="font-size:11px; color:var(--ym-color-text-muted); margin-bottom:6px;">地図上の施設タップまたは下の店名検索から選択</div>
						</div>

						<div class="ym-form-group ym-search-wrap">
							<label class="ym-label">店名・スポット名<span class="ym-required-mark" aria-hidden="true">*</span></label>
							<input type="text" id="ym-spot-name" class="ym-input" autocomplete="off" maxlength="120" placeholder="検索または地図タップで選択" required>
							<div id="ym-spot-autocomplete-list" class="ym-autocomplete-dropdown"></div>
							<div id="ym-spot-selected-badge" style="margin-top:4px; font-size:11.5px; font-weight:700; color:var(--ym-color-text);"></div>
						</div>

						<div class="ym-form-group" id="ym-spot-comment-wrap">
							<label class="ym-label"><span class="ym-label-main">一言メモ</span><span class="ym-label-sub">140字以内</span></label>
							<textarea id="ym-spot-comment" class="ym-textarea" rows="2" maxlength="140" placeholder="例：開演前でも入りやすく、電源席がありました"></textarea>
						</div>

						<div class="ym-form-group" id="ym-spot-image-wrap">
							<label class="ym-label"><span class="ym-label-main">写真</span><span class="ym-label-sub">任意・位置情報EXIFは自動削除</span></label>
							<input type="file" id="ym-spot-image-file" accept="image/jpeg,image/png,image/webp" class="ym-input">
						</div>

						<div class="ym-post-consent-slot" data-post-consent-slot="spot"></div>
						<button type="submit" id="ym-spot-submit-btn" class="ym-submit-btn">登録する</button>
					</form>
				</div>
			</div>

			<!-- 5. レポ追記モーダル -->
			<div id="ym-report-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">感想・レポを追記</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-report-modal">×</button>
					</div>
					<form id="ym-report-form">
						<input type="text" name="website" class="ym-honeypot-field" tabindex="-1" autocomplete="off">
						<input type="hidden" id="ym-report-spot-id" value="0">
						<input type="hidden" id="ym-report-question-id" value="0">
						<div class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">一言レポ<span class="ym-required-mark" aria-hidden="true">*</span></span><span class="ym-label-sub">140字以内・URL不可</span></label>
							<textarea id="ym-report-comment" class="ym-textarea" rows="3" maxlength="140" placeholder="例：17時時点でも待ちなしで入れました！現金のみ注意。" required></textarea>
							<div id="ym-report-comment-count" class="ym-report-char-count">0 / 140</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">写真</span><span class="ym-label-sub">任意・1枚・位置情報EXIFは自動削除</span></label>
							<input type="file" id="ym-report-image-file" accept="image/jpeg,image/png,image/webp" class="ym-input">
							<div id="ym-report-image-preview-wrap" class="ym-report-image-preview-wrap" hidden>
								<img id="ym-report-image-preview-img" class="ym-report-image-preview-img" alt="選択した写真のプレビュー">
								<button type="button" id="ym-report-image-clear-btn" class="ym-btn-secondary ym-report-image-clear-btn">画像を解除</button>
							</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">ニックネーム</span><span class="ym-label-sub">任意</span></label>
							<input type="text" id="ym-report-nickname" class="ym-input" maxlength="30" placeholder="未入力時は「名無しの遠征民」">
						</div>
						<div class="ym-form-group">
							<label style="display:flex; align-items:center; gap:6px; font-size:12px; cursor:pointer;">
								<input type="checkbox" id="ym-report-share-x"> 投稿後に X でもシェアする
							</label>
						</div>
						<div class="ym-post-consent-slot" data-post-consent-slot="report"></div>
						<button type="submit" class="ym-submit-btn">投稿する</button>
					</form>
				</div>
			</div>

			<!-- 6. 簡易アカウント・マイページモーダル -->
			<div id="ym-auth-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 id="ym-auth-modal-title" class="ym-modal-title">アカウント</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-auth-modal">×</button>
					</div>
					<div id="ym-auth-modal-body"></div>
				</div>
			</div>

			<!-- 7. 通報モーダル（ブラウザ標準promptの代替） -->
			<div id="ym-abuse-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">投稿を通報する</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-abuse-modal">×</button>
					</div>
					<form id="ym-abuse-form">
						<div class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">理由を選択</span><span class="ym-label-sub">または下に入力</span></label>
							<div id="ym-abuse-reason-grid" class="ym-push-grid-2">
								${ABUSE_REASONS.map((r, i) => `<button type="button" class="ym-push-btn ${i === 0 ? 'selected' : ''}" data-abuse-reason="${escapeHtml(r)}">${escapeHtml(r)}</button>`).join('')}
							</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label"><span class="ym-label-main">補足メモ</span><span class="ym-label-sub">任意</span></label>
							<input type="text" id="ym-abuse-note" class="ym-input" maxlength="80" placeholder="詳細があれば入力してください">
						</div>
						<div style="display:flex; gap:8px;">
							<button type="submit" class="ym-btn-primary" style="flex:1;">通報を送信</button>
							<button type="button" class="ym-btn-secondary" data-close-modal="ym-abuse-modal">キャンセル</button>
						</div>
					</form>
				</div>
			</div>

			<!-- 8. 未ログイン投稿後の1回限り登録促進ポップアップ -->
			<div id="ym-guest-nudge-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">投稿ありがとうございます！</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-guest-nudge-modal">×</button>
					</div>
					<p style="font-size:13px; line-height:1.6; margin-top:0;">
						ニックネームだけで登録すると、投稿やしおり・「助かった」履歴を別端末でも引き継げます（あとで名前変更・匿名切替も可）。
					</p>
					<div style="display:flex; gap:8px; flex-wrap:wrap;">
						<button type="button" id="ym-nudge-open-signup-btn" class="ym-btn-primary" style="flex:1;">登録する</button>
						<button type="button" class="ym-btn-secondary" data-close-modal="ym-guest-nudge-modal">あとで</button>
					</div>
				</div>
			</div>

			<!-- 9. 使い方モーダル -->
			<div id="ym-help-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">使い方</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-help-modal">×</button>
					</div>
					<p class="ym-help-lead">ずとまよ「アピクラ電機」非公式｜基本機能は登録不要（いいね・保存・マイページ管理は10秒登録）</p>
					<div class="ym-legend-box">
						<strong style="font-size:13.5px;">3つの機能</strong>
						<ul style="padding-left:18px; font-size:13.5px; line-height:1.65; color:var(--ym-color-text); margin:6px 0 0;">
							<li><strong>お助け募集・回答：</strong>遠征中の疑問や「おすすめのお店教えて！」を質問・回答できます。地元の方・遠征経験者の方の推し店回答もお待ちしています（1行メモだけでも大歓迎です）。</li>
							<li><strong>おすすめスポット：</strong>会場周辺のおすすめスポットを探したり、レポや登録ができます。</li>
							<li><strong>旅のしおり：</strong>行きたいお店をタイムスケジュールに並べて自分用の遠征計画を作れます。</li>
						</ul>
					</div>
					<div class="ym-legend-box" style="margin-top:10px;">
						<strong style="font-size:13.5px;">ピン・カードアイコンの意味</strong>
						<ul class="ym-legend-list">
							<li class="ym-legend-item"><span class="ym-legend-pin-badge is-venue">${BEE_LEGEND_SVG}</span><span><strong>ミント＋蜂ピン：</strong>ライブ会場（タップで日程・開場時間）</span></li>
							<li class="ym-legend-item"><span class="ym-legend-dot is-spot"></span><span><strong>赤ピン：</strong>登録・回答されたおすすめスポット</span></li>
							<li class="ym-legend-item"><span class="ym-legend-pin-badge is-bookmarked">${BOOKMARK_FILLED_SVG}</span><span><strong>青枠＋しおりピン：</strong>「行きたい」保存・しおり追加済みスポット</span></li>
							<li class="ym-legend-item"><span class="ym-legend-dot is-temp"></span><span><strong>青ピン：</strong>地図タップで一時選択中の未登録施設</span></li>
							<li class="ym-legend-item"><span class="ym-card-meta-badge">${MAP_LINK_SVG}</span><span><strong>Googleマップ：</strong>お店の詳細・ルートをGoogleマップで開く</span></li>
							<li class="ym-legend-item"><span class="ym-card-meta-badge">${HEART_FILLED_SVG}</span><span><strong>♡ いいね：</strong>共感・応援（タップで解除も可能）</span></li>
							<li class="ym-legend-item"><span class="ym-card-meta-badge">${BOOKMARK_FILLED_SVG}</span><span><strong>しおり候補に追加：</strong>「行きたい」保存・しおり候補へ追加</span></li>
							<li class="ym-legend-item"><span class="ym-card-meta-badge">${SHARE_SVG}</span><span><strong>共有：</strong>お店のリンクをXやLINE等へシェア・コピー</span></li>
						</ul>
					</div>
					<p style="font-size:13px; color:var(--ym-color-text-muted); line-height:1.6; margin:10px 0 0;">
						会場横の「絞込」「地図」ボタンでフィルターや地図を開閉できます。
					</p>
				</div>
			</div>

			<!-- 10. 編集中しおり 共有・印刷プレビューモーダル -->
			<div id="ym-shiori-share-modal" class="ym-modal-backdrop">
				<div class="ym-modal ym-modal-fullscreen">
					<div class="ym-modal-header ym-share-modal-header ym-no-print">
						<h2 class="ym-modal-title">しおり共有・印刷プレビュー</h2>
						<div class="ym-share-modal-actions">
							<button type="button" id="ym-share-gcal-export-btn" class="ym-btn-secondary" data-open-gcal-export="1">カレンダー保存 (.ics)</button>
							<button type="button" id="ym-share-copy-text-btn" class="ym-btn-secondary">テキストコピー</button>
							<button type="button" id="ym-share-print-btn" class="ym-btn-secondary">印刷 / PDF保存</button>
							<button type="button" class="ym-close-btn" data-close-modal="ym-shiori-share-modal" aria-label="閉じる">×</button>
						</div>
					</div>
					<div id="ym-shiori-share-body" class="ym-share-print-area"></div>
				</div>
			</div>

			<!-- 11. 汎用カスタム確認モーダル（confirm()代替） -->
			<div id="ym-confirm-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 id="ym-confirm-modal-title" class="ym-modal-title">確認</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-confirm-modal">×</button>
					</div>
					<div id="ym-confirm-modal-body" class="ym-confirm-warn-box"></div>
					<div id="ym-confirm-check-wrap" class="ym-confirm-check-wrap" style="display:none;">
						<label class="ym-confirm-check-label" for="ym-confirm-check-input">
							<input type="checkbox" id="ym-confirm-check-input">
							<span id="ym-confirm-check-text"></span>
						</label>
					</div>
					<div style="display:flex; gap:8px;">
						<button type="button" id="ym-confirm-cancel-btn" class="ym-btn-secondary" style="flex:1;" data-close-modal="ym-confirm-modal">キャンセル</button>
						<button type="button" id="ym-confirm-ok-btn" class="ym-btn-primary" style="flex:1;">実行する</button>
					</div>
				</div>
			</div>

			<!-- 12. コンパクトミニヘルプモーダル -->
			<div id="ym-mini-help-modal" class="ym-modal-backdrop">
				<div class="ym-modal ym-mini-help-modal-box">
					<div class="ym-modal-header">
						<h2 id="ym-mini-help-title" class="ym-modal-title">ヒント</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-mini-help-modal" aria-label="閉じる">×</button>
					</div>
					<div id="ym-mini-help-body" class="ym-mini-help-body"></div>
					<div class="ym-mini-help-footer">
						<div class="ym-mini-help-footer-links">
							<button type="button" id="ym-mini-help-try-guide-btn" class="ym-btn-secondary ym-mini-help-try-btn" hidden>操作ガイドを試す</button>
							<button type="button" id="ym-mini-help-open-guide-btn" class="ym-mini-help-guide-link">詳しい使い方を見る</button>
						</div>
						<button type="button" class="ym-btn-secondary" data-close-modal="ym-mini-help-modal" style="padding:7px 14px; font-size:12.5px;">閉じる</button>
					</div>
				</div>
			</div>

			<!-- 13. カレンダー保存 (.ics) モーダル -->
			<div id="ym-gcal-export-modal" class="ym-modal-backdrop">
				<div class="ym-modal ym-gcal-modal-box">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">カレンダー保存 (.ics)</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-gcal-export-modal" aria-label="閉じる">×</button>
					</div>
					<div id="ym-gcal-export-body"></div>
				</div>
			</div>

			<!-- 14. PDF保存ガイドモーダル -->
			<div id="ym-pdf-export-modal" class="ym-modal-backdrop">
				<div class="ym-modal ym-pdf-modal-box">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">PDF保存</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-pdf-export-modal" aria-label="閉じる">×</button>
					</div>
					<div id="ym-pdf-export-body"></div>
				</div>
			</div>
		`;
	}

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

	const MINI_HELP_CONTENTS = {
		map: {
			title: '地図とスポットの見かた',
			welcomeSection: 'map',
			getItems: () => [
				{
					icon: '<span class="ym-welcome-fab-chip is-compact"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></span>',
					text: '新しいお店の共有は右下の「＋」ボタン →「スポットを登録する」から地図や検索で登録できます。'
				},
				{
					icon: '<span class="ym-mh-pill-badge">絞込 ▾</span>',
					text: '上部の会場選択・共通検索・カテゴリ・時間帯や、一覧の「営業中」「ライブ日営業」・並び替えで地図と一覧を絞り込めます。'
				},
				{
					icon: '<span class="ym-mh-pill-badge">地図 全画面</span>',
					text: '上部のサイズ切替ボタンで「たたむ／ふつう／全画面」の3段階を切り替えられます。'
				},
				{
					icon: '<span class="ym-mh-pin-dot is-detail"></span>',
					text: 'スポット詳細を開くとピンが強調され、対象会場との2点が収まるよう自動で拡大・縮小し、会場からの直線距離を表示します。'
				},
				{
					icon: '<span class="ym-mh-pair"><span class="ym-welcome-cluster-badge">4</span><span class="ym-welcome-alpha-dot">A</span></span>',
					text: '4個以上重なるとまとめピンになり、タップで A, B, C… 丸ピンと下部リストから選べます。'
				},
				{
					icon: `<span class="ym-mh-pair">${BOOKMARK_OUTLINE_SVG}${HEART_OUTLINE_SVG}</span>`,
					text: 'しおりマークで「候補へ保存」、ハートで「いいね」、メニューから追記レポを投稿できます。'
				}
			]
		},
		questions: {
			title: 'お助け募集の使い方',
			welcomeSection: 'basics',
			getItems: () => [
				{
					icon: '<span class="ym-welcome-fab-chip is-compact"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></span>',
					text: '新しい募集は右下の「＋」ボタン →「お助け質問をする」から投稿できます。'
				},
				{
					icon: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
					text: '募集カードの「回答する」から、地図や検索でお店を選び一言メモを添えておすすめできます。'
				},
				{
					icon: BOOKMARK_OUTLINE_SVG,
					text: '自分の募集や保存した募集の回答スポットは、旅のしおりの候補へ自動で連携されます。'
				},
				{
					icon: `<span class="ym-mh-danger-icon">${TRASH_SVG}</span>`,
					text: '自分が投稿した募集は、詳細メニューやマイページから削除・解決済みへ変更できます。'
				}
			]
		},
		shiori: {
			title: '旅のしおりの使い方',
			welcomeSection: 'shiori',
			getItems: () => [
				{
					icon: '<span class="ym-welcome-fab-chip is-compact"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></span>',
					text: '新しいしおりは右下の「＋」ボタン →「旅のしおりを作る」から会場・日程・タイトルを決めて作成できます。'
				},
				{
					icon: `<span class="ym-mh-pair">${MAP_PIN_SVG}${COPY_SHIORI_SVG}${HEART_OUTLINE_SVG}</span>`,
					text: '一覧・閲覧では「地図に反映」「コピーして自分のしおり化」「いいね」が使えます。'
				},
				{
					icon: `<span class="ym-mh-pair">${EDIT_PEN_SVG}<span class="ym-mh-danger-icon">${TRASH_SVG}</span></span>`,
					text: '自分のしおりは「編集」で時間枠へ連続配置、「削除」で不要な予定やしおりを消せます。'
				},
				{
					icon: '<span class="ym-mh-pair"><span class="ym-mh-hours-chip is-open">営業</span><span class="ym-mh-hours-chip is-closed">時間外</span></span>',
					text: '配置待機中は営業時間に合わせて時間枠が薄緑（営業中）／薄赤（時間外）で色分けされます。'
				},
				{
					icon: `<span class="ym-mh-pair">${EXT_LINK_SVG}${CAL_CHECK_SVG}${PRINT_DOC_SVG}</span>`,
					text: '「経路」で徒歩／電車ルート確認、「カレンダー保存 (.ics)」「PDF保存」で当日持ち歩けます。'
				}
			]
		},
		mypage: {
			title: '公開情報とアカウント設定',
			welcomeSection: 'privacy',
			getItems: () => [
				{
					icon: `<span class="ym-mh-pair"><span class="ym-welcome-eye-chip">${EYE_OPEN_SVG}</span><span class="ym-welcome-eye-chip is-private">${EYE_CLOSED_SVG}</span></span>`,
					text: '開いた目＝公開中、閉じた目＝非公開です。編集画面の手動切替でのみ変更されます。'
				},
				{
					icon: `<span class="ym-mh-danger-icon">${TRASH_SVG}</span>`,
					text: 'マイページから自分の投稿やしおりを管理・削除できます。ホテル等のプライベート地点は公開時に自動で隠れます。'
				}
			]
		}
	};

	function buildMiniHelpBtn(key) {
		return `<button type="button" class="ym-mini-help-btn" data-mini-help="${escapeHtml(key)}" aria-label="ヒントを表示" title="ヒントを表示">${getHelpIconSvg(15)}</button>`;
	}

	function openMiniHelpModal(key) {
		const item = MINI_HELP_CONTENTS[key];
		const modal = document.getElementById('ym-mini-help-modal');
		const titleEl = document.getElementById('ym-mini-help-title');
		const bodyEl = document.getElementById('ym-mini-help-body');
		const guideBtn = document.getElementById('ym-mini-help-open-guide-btn');
		const tryGuideBtn = document.getElementById('ym-mini-help-try-guide-btn');
		if (!item || !modal || !titleEl || !bodyEl) return;
		titleEl.textContent = item.title;
		const rows = typeof item.getItems === 'function' ? item.getItems() : [];
		bodyEl.innerHTML = `<ul class="ym-mini-help-list">${rows.map(row => `
			<li class="ym-mini-help-row">
				<span class="ym-mini-help-icon" aria-hidden="true">${row.icon}</span>
				<span class="ym-mini-help-text">${escapeHtml(row.text)}</span>
			</li>
		`).join('')}</ul>`;
		if (guideBtn) {
			guideBtn.dataset.welcomeSection = item.welcomeSection || 'basics';
		}
		if (tryGuideBtn) {
			let purpose = '';
			if (key === 'map') purpose = 'spots';
			else if (key === 'questions') purpose = 'questions';
			else if (key === 'shiori') purpose = isShioriEditing() ? 'shiori_edit' : 'plans';
			tryGuideBtn.hidden = !purpose;
			tryGuideBtn.dataset.guidePurpose = purpose;
		}
		modal.classList.add('open');
	}

	function populateVenueSelects() {
		const spotCountByVenue = new Map();
		state.spots.forEach(s => {
			const vid = Number(s && s.venue_id);
			if (vid > 0) {
				spotCountByVenue.set(vid, (spotCountByVenue.get(vid) || 0) + 1);
			}
		});
		const venueOptionsHtml = state.venues.map(v => {
			const cnt = spotCountByVenue.get(Number(v.id)) || 0;
			const dateLabel = v.dates ? ` (${formatDatesDots(v.dates)})` : '';
			return `<option value="${v.id}">${escapeHtml(getVenueTitle(v))}${escapeHtml(dateLabel)} (${cnt}件)</option>`;
		}).join('');

		const selects = ['ym-venue-select', 'ym-q-venue', 'ym-shiori-venue', 'ym-spot-venue'];
		selects.forEach(id => {
			const el = document.getElementById(id);
			if (!el) return;
			el.innerHTML = id === 'ym-venue-select'
				? `<option value="0">全会場表示</option>${venueOptionsHtml}`
				: venueOptionsHtml;
		});

		const venueGrid = document.getElementById('ym-spot-venue-grid');
		if (venueGrid) {
			venueGrid.innerHTML = state.venues.map(v => `
				<button type="button" class="ym-push-btn" data-spot-venue-val="${v.id}">${escapeHtml(getVenueTitle(v))}</button>
			`).join('');
		}
	}

	function syncSpotVenueGrid(venueId) {
		const effectiveId = Number(venueId || (state.venues[0] ? state.venues[0].id : 0));
		const sel = document.getElementById('ym-spot-venue');
		if (sel) sel.value = String(effectiveId);
		const vObj = getVenueById(effectiveId);
		const labelEl = document.getElementById('ym-spot-venue-current-label');
		if (labelEl) {
			labelEl.textContent = vObj ? getVenueTitle(vObj) : '未選択';
		}
		const grid = document.getElementById('ym-spot-venue-grid');
		if (grid) {
			grid.querySelectorAll('[data-spot-venue-val]').forEach(btn => {
				btn.classList.toggle('selected', Number(btn.dataset.spotVenueVal) === effectiveId);
			});
		}
	}

	const CLUSTER_PIXEL_RADIUS = 52;
	const CLUSTER_ZOOM_DEBOUNCE_MS = 130;
	const CLUSTER_MIN_COUNT = 4;
	const PETAL_PAIR_ANGLE_DEG = 36;
	const PETAL_CAND_FALLBACK_RADIUS_PX = 18;
	const CLUSTER_EXPAND_INNER_LIMIT = 8;
	const PETAL_CLUSTER_RADIAL_OFFSET_PX = 8;
	const PETAL_OUTER_RING_RADIUS_PX = 48;

	let cachedAdvancedMarkerClass = null;

	function latLngToWorldPixel(lat, lng, zoom) {
		const scale = 256 * Math.pow(2, zoom);
		const x = ((lng + 180) / 360) * scale;
		const sinLat = Math.sin((lat * Math.PI) / 180);
		const clampedSin = Math.max(-0.9999, Math.min(0.9999, sinLat));
		const y = (0.5 - Math.log((1 + clampedSin) / (1 - clampedSin)) / (4 * Math.PI)) * scale;
		return { x, y };
	}

	function groupDenseMapPins(pins, zoom, radiusPx = CLUSTER_PIXEL_RADIUS) {
		if (!Array.isArray(pins) || pins.length === 0) return [];
		const safeZoom = Number.isFinite(Number(zoom)) ? Number(zoom) : 14;
		const validPins = [];

		pins.forEach(pin => {
			if (!pin || !Number.isFinite(Number(pin.lat)) || !Number.isFinite(Number(pin.lng))) return;
			const lat = Number(pin.lat);
			const lng = Number(pin.lng);
			const pt = latLngToWorldPixel(lat, lng, safeZoom);
			validPins.push({ pin, lat, lng, x: pt.x, y: pt.y });
		});

		const n = validPins.length;
		const visited = new Array(n).fill(false);
		const groups = [];

		// 画面上で閾値以内のピン同士を連結成分（BFS）で連鎖結合し、隣接する小グループ同士の重なりを防ぐ
		for (let i = 0; i < n; i += 1) {
			if (visited[i]) continue;
			visited[i] = true;
			const queue = [i];
			const members = [];

			while (queue.length > 0) {
				const currIdx = queue.shift();
				const curr = validPins[currIdx];
				members.push(curr);
				for (let j = 0; j < n; j += 1) {
					if (visited[j]) continue;
					const cand = validPins[j];
					if (Math.hypot(curr.x - cand.x, curr.y - cand.y) <= radiusPx) {
						visited[j] = true;
						queue.push(j);
					}
				}
			}

			const sumLat = members.reduce((acc, m) => acc + m.lat, 0);
			const sumLng = members.reduce((acc, m) => acc + m.lng, 0);
			const items = members.map(m => m.pin);
			const keys = items.map(it => String(it.key || '')).sort();
			groups.push({
				id: `cluster:${keys.join(',')}`,
				anchorLat: sumLat / members.length,
				anchorLng: sumLng / members.length,
				items
			});
		}

		return groups;
	}

	function computePetalOffsets(count, isExpandedCluster = false) {
		if (count <= 1) return [{ x: 0, y: 0, angle: 0 }];
		if (count === 2) {
			return [
				{ x: 0, y: 0, angle: -PETAL_PAIR_ANGLE_DEG },
				{ x: 0, y: 0, angle: PETAL_PAIR_ANGLE_DEG }
			];
		}
		if (count === 3) {
			return [
				{ x: 0, y: 0, angle: 0 },
				{ x: 0, y: 0, angle: 120 },
				{ x: 0, y: 0, angle: 240 }
			];
		}

		const makeRadialItem = (angleDeg, radiusPx) => {
			const rad = (angleDeg * Math.PI) / 180;
			return {
				x: radiusPx > 0 ? Math.round(Math.sin(rad) * radiusPx * 10) / 10 : 0,
				y: radiusPx > 0 ? Math.round(-Math.cos(rad) * radiusPx * 10) / 10 : 0,
				angle: Math.round(angleDeg * 10) / 10
			};
		};

		if (count <= CLUSTER_EXPAND_INNER_LIMIT) {
			const r = isExpandedCluster ? PETAL_CLUSTER_RADIAL_OFFSET_PX : 0;
			return Array.from({ length: count }, (_, idx) => makeRadialItem((idx * 360) / count, r));
		}

		// 9件以上は内周8件を回転花びら、残りを外周リングへ配置して重なりを防ぐ
		const innerCount = CLUSTER_EXPAND_INNER_LIMIT;
		const outerCount = count - innerCount;
		const results = [];
		for (let i = 0; i < innerCount; i += 1) {
			results.push(makeRadialItem((i * 360) / innerCount, PETAL_CLUSTER_RADIAL_OFFSET_PX));
		}
		const outerPhase = 180 / Math.max(1, outerCount);
		for (let i = 0; i < outerCount; i += 1) {
			results.push(makeRadialItem(outerPhase + (i * 360) / outerCount, PETAL_OUTER_RING_RADIUS_PX));
		}
		return results;
	}

	function buildClusterPinLabel(members) {
		const list = Array.isArray(members) ? members : [];
		const total = list.length;
		const ariaLabel = `${total}件のピンをまとめて表示（タップで展開）`;
		const seqSet = new Set();
		list.forEach(item => {
			const num = Number(item && item.marker ? item.marker._ymBadgeNum : 0);
			if (num > 0) seqSet.add(num);
		});
		if (seqSet.size === 0) {
			return { label: `${total}件`, isShioriCluster: false, ariaLabel };
		}

		const seqNums = Array.from(seqSet).sort((a, b) => a - b);
		const isAllConsecutive = seqNums.length === total
			&& (seqNums[seqNums.length - 1] - seqNums[0] === seqNums.length - 1);
		if (isAllConsecutive && seqNums.length >= 2) {
			return {
				label: `${seqNums[0]}–${seqNums[seqNums.length - 1]}`,
				isShioriCluster: true,
				ariaLabel
			};
		}

		const shown = seqNums.slice(0, 2);
		const rest = total - shown.length;
		const label = rest > 0 ? `${shown.join(',')} 他${rest}` : shown.join(',');
		return { label, isShioriCluster: true, ariaLabel };
	}

	function createClusterPinEl(members, isExpanded, hasVenue = false) {
		const el = document.createElement('button');
		el.type = 'button';
		const info = buildClusterPinLabel(members);
		const classes = ['ym-map-cluster-pin'];
		if (isExpanded) {
			classes.push('is-expanded');
		} else if (info.isShioriCluster) {
			classes.push('is-shiori-cluster');
		}
		if (hasVenue) classes.push('has-venue');
		el.className = classes.join(' ');
		if (isExpanded) {
			el.textContent = '×';
			el.title = '閉じる';
			el.setAttribute('aria-label', '展開したピンを閉じる');
		} else {
			el.textContent = info.label;
			el.title = info.ariaLabel;
			el.setAttribute('aria-label', info.ariaLabel);
		}
		return el;
	}

	function setMarkerPetalOffset(marker, xPx, yPx, angleDeg, isPetalItem, isClusterExpanded) {
		if (!marker || !marker.content) return;
		const el = marker.content;
		let tx = xPx || 0;
		let ty = yPx || 0;
		let deg = angleDeg || 0;
		// 丸型の未確定候補ピンは先端を持たないため回転せず小さな平行移動で重なりを避ける
		if (el.classList.contains('ym-shiori-cand-pin')) {
			if (isPetalItem && tx === 0 && ty === 0 && deg !== 0) {
				const rad = (deg * Math.PI) / 180;
				tx = Math.round(Math.sin(rad) * PETAL_CAND_FALLBACK_RADIUS_PX * 10) / 10;
				ty = Math.round(-Math.cos(rad) * PETAL_CAND_FALLBACK_RADIUS_PX * 10) / 10;
			}
			deg = 0;
		}
		el.style.setProperty('--ym-petal-x', `${tx}px`);
		el.style.setProperty('--ym-petal-y', `${ty}px`);
		el.style.setProperty('--ym-petal-angle', `${deg}deg`);
		el.classList.toggle('is-petal-item', Boolean(isPetalItem));
		el.classList.toggle('is-petal-expanded', Boolean(isClusterExpanded));
	}

	function indexToAlphaLabel(index) {
		let n = Number(index || 0);
		if (!Number.isFinite(n) || n < 0) return 'A';
		let label = '';
		do {
			label = String.fromCharCode(65 + (n % 26)) + label;
			n = Math.floor(n / 26) - 1;
		} while (n >= 0);
		return label;
	}

	function isShioriClusterMapMode() {
		return Boolean(state.activeTab === 'plans' && (state.activeShiori || Number(state.mapPreviewPlanId) > 0));
	}

	function getClusterMemberToneClass(marker) {
		const variant = String((marker && marker._ymVariant) || '');
		if (variant === 'is-venue' || variant === 'is-shiori-venue-num' || (marker && marker._ymPinType === 'venue')) {
			return 'is-venue';
		}
		if (variant === 'is-shiori-num') return 'is-shiori-num';
		if (variant === 'is-shiori-cand') return 'is-shiori-cand';
		if (variant === 'is-spot-bookmarked') return 'is-spot-bookmarked';
		if (variant === 'is-poi') return 'is-poi';
		return 'is-spot';
	}

	function buildClusterMemberDisplayEntries(items, isShioriMode) {
		const list = (Array.isArray(items) ? items : []).slice();
		if (isShioriMode) {
			list.sort((a, b) => {
				const na = Number((a.marker && a.marker._ymBadgeNum) || 0);
				const nb = Number((b.marker && b.marker._ymBadgeNum) || 0);
				if (na > 0 && nb > 0) return na - nb;
				if (na > 0) return -1;
				if (nb > 0) return 1;
				return 0;
			});
		} else {
			const rank = m => {
				const tone = getClusterMemberToneClass(m);
				if (tone === 'is-venue') return 0;
				if (tone === 'is-spot-bookmarked') return 1;
				return 2;
			};
			list.sort((a, b) => rank(a.marker) - rank(b.marker));
		}

		// 完全同一座標のメンバーのみ 7px の微オフセットで視認性を確保する
		const coordGroups = new Map();
		list.forEach((it, idx) => {
			const sig = `${Number(it.lat).toFixed(5)},${Number(it.lng).toFixed(5)}`;
			if (!coordGroups.has(sig)) coordGroups.set(sig, []);
			coordGroups.get(sig).push(idx);
		});

		return list.map((it, idx) => {
			const m = it.marker;
			const toneClass = getClusterMemberToneClass(m);
			const seqNum = Number((m && m._ymBadgeNum) || 0);
			const title = String((m && (m._ymTitle || m.title)) || '地点').trim();
			const data = (m && m._ymData) || null;
			let subLabel = '';
			if (!isShioriMode && data && data.category) {
				const catObj = getCategoryObj(data.category);
				if (catObj && catObj.shortLabel) subLabel = catObj.shortLabel;
			} else if (toneClass === 'is-venue') {
				subLabel = '会場';
			} else if (toneClass === 'is-shiori-cand') {
				subLabel = '未配置候補';
			}

			const sig = `${Number(it.lat).toFixed(5)},${Number(it.lng).toFixed(5)}`;
			const sameList = coordGroups.get(sig) || [idx];
			let ox = 0;
			let oy = 0;
			if (sameList.length > 1) {
				const pos = sameList.indexOf(idx);
				const angle = (2 * Math.PI * pos) / sameList.length;
				ox = Math.round(Math.cos(angle) * 7);
				oy = Math.round(Math.sin(angle) * 7);
			}

			return {
				key: it.key,
				lat: it.lat,
				lng: it.lng,
				marker: m,
				toneClass,
				seqNum,
				alphaLabel: isShioriMode ? '' : indexToAlphaLabel(idx),
				title,
				subLabel,
				ox,
				oy
			};
		});
	}

	function createClusterMemberDotEl(entry, isShioriMode) {
		const el = document.createElement('div');
		el.className = `ym-cluster-member-dot ${entry.toneClass} ${isShioriMode ? 'is-shiori-dot' : 'is-alpha-dot'}`;
		el.style.setProperty('--ym-dot-ox', `${entry.ox || 0}px`);
		el.style.setProperty('--ym-dot-oy', `${entry.oy || 0}px`);
		if (!isShioriMode && entry.alphaLabel) {
			el.textContent = entry.alphaLabel;
		}
		el.title = entry.title || '';
		return el;
	}

	function ensureClusterListPanelEl() {
		let panelEl = document.getElementById('ym-cluster-list-panel');
		if (panelEl) return panelEl;
		const drawer = document.getElementById('ym-selected-spot-drawer');
		if (!drawer || !drawer.parentNode) return null;
		panelEl = document.createElement('div');
		panelEl.id = 'ym-cluster-list-panel';
		panelEl.className = 'ym-cluster-list-panel';
		panelEl.hidden = true;
		drawer.insertAdjacentElement('beforebegin', panelEl);
		return panelEl;
	}

	function renderClusterListPanel(entries, isShioriMode) {
		const panelEl = ensureClusterListPanelEl();
		if (!panelEl) return;
		if (!Array.isArray(entries) || entries.length === 0) {
			panelEl.hidden = true;
			panelEl.innerHTML = '';
			return;
		}
		const selectedKey = String(state.expandedClusterSelectedKey || '');
		const rowsHtml = entries.map(entry => {
			const isActive = Boolean(selectedKey && selectedKey === entry.key);
			const leftHtml = !isShioriMode
				? `<span class="ym-cluster-list-badge ${entry.toneClass}">${escapeHtml(entry.alphaLabel)}</span>`
				: (entry.seqNum > 0
					? `<span class="ym-cluster-list-badge is-shiori-seq ${entry.toneClass}">${entry.seqNum}</span>`
					: `<span class="ym-cluster-list-dot ${entry.toneClass}" aria-hidden="true"></span>`);
			return `
				<div class="ym-cluster-list-row ${isActive ? 'is-active' : ''}" data-select-cluster-member="${escapeHtml(entry.key)}" role="button" tabindex="0">
					${leftHtml}
					<span class="ym-cluster-list-name">${escapeHtml(entry.title)}</span>
					${entry.subLabel ? `<span class="ym-cluster-list-sub">${escapeHtml(entry.subLabel)}</span>` : ''}
					<button type="button" class="ym-btn-secondary ym-cluster-list-detail-btn" data-open-cluster-member-detail="${escapeHtml(entry.key)}">詳細</button>
				</div>
			`;
		}).join('');

		panelEl.innerHTML = `
			<div class="ym-cluster-list-head">
				<span class="ym-cluster-list-title">この周辺の地点（${entries.length}件）</span>
				<button type="button" class="ym-cluster-list-close" data-close-cluster-list="1" aria-label="閉じる">
					<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
				</button>
			</div>
			<div class="ym-cluster-list-body">${rowsHtml}</div>
		`;
		// 既存の詳細ドロワーと二重で重ならないよう、リスト表示時は詳細ドロワーを閉じる
		const spotDrawer = document.getElementById('ym-selected-spot-drawer');
		if (spotDrawer) spotDrawer.classList.remove('open');
		panelEl.hidden = false;
	}

	function closeExpandedCluster() {
		state.expandedClusterId = null;
		state.expandedClusterSelectedKey = '';
		state.expandedClusterMembers = [];
		renderClusterListPanel([], false);
		applyMainMapPinClustering();
	}

	function selectExpandedClusterMember(markerKey, options = {}) {
		const openDetail = Boolean(options.openDetail);
		const key = String(markerKey || '').trim();
		if (!key) return;
		state.expandedClusterSelectedKey = key;
		applyMainMapPinClustering();
		const entry = (state.expandedClusterMembers || []).find(e => e.key === key);
		if (!entry || !entry.marker) return;
		state.selectedPin = {
			type: entry.marker._ymPinType,
			id: entry.marker._ymPinId,
			markerKey: entry.marker._ymMarkerKey
		};
		syncSelectedMapPinUi();
		if (openDetail && typeof entry.marker._ymOnClick === 'function') {
			const panelEl = document.getElementById('ym-cluster-list-panel');
			if (panelEl) panelEl.hidden = true;
			entry.marker._ymOnClick();
		} else if (state.mainMap) {
			state.mainMap.panTo({ lat: entry.lat, lng: entry.lng });
		}
	}

	function clearMainClusterMarkers() {
		state.mainClusterMarkers.forEach(m => {
			m.map = null;
		});
		state.mainClusterMarkers = [];
		if (Array.isArray(state.mainClusterDotMarkers)) {
			state.mainClusterDotMarkers.forEach(m => {
				m.map = null;
			});
		}
		state.mainClusterDotMarkers = [];
	}

	function applyMainMapPinClustering() {
		if (!state.mainMap) return;
		if (state.mapCollapsed || state.viewMode !== 'map') {
			// 非表示の地図でクラスタ計算・マーカー生成を行わず、表示復帰時に flushDeferredMainMapSync() で1回だけ反映する
			state.mainMapClusterDirty = true;
			return;
		}
		clusterApplyCount += 1;
		clearMainClusterMarkers();

		const zoom = Number(state.mainMap.getZoom() || 14);
		state.lastClusterZoom = zoom;

		const clusterable = [];
		const focusSpotId = Number(state.spotDetailFocusSpotId || 0);
		const focusVenueId = Number(state.spotDetailFocusVenueId || 0);
		state.mainMarkersMap.forEach((marker, key) => {
			if (!marker) return;
			const origLat = Number(marker._ymOrigLat || 0);
			const origLng = Number(marker._ymOrigLng || 0);
			marker._ymClusterGroupId = null;
			const isSpotDetailFocus = focusSpotId > 0
				&& marker._ymPinType === 'spot'
				&& Number(marker._ymPinId) === focusSpotId;
			const isVenueDetailFocus = focusSpotId > 0
				&& focusVenueId > 0
				&& marker._ymPinType === 'venue'
				&& Number(marker._ymPinId) === focusVenueId;
			marker._ymIsSpotDetailFocus = isSpotDetailFocus;
			marker._ymIsVenueDetailFocus = isVenueDetailFocus;
			// 配置待機中の選択候補ピン・詳細表示中のスポット／対象会場ピンはまとめピンへ吸収せず独立表示する
			if (marker._ymIsPlacingTarget || isSpotDetailFocus || isVenueDetailFocus) {
				marker.position = { lat: origLat, lng: origLng };
				marker.map = state.mainMap;
				if (marker._ymIsPlacingTarget) {
					marker.zIndex = Number(marker._ymBaseZIndex || 950);
				} else if (isSpotDetailFocus) {
					marker.zIndex = SPOT_DETAIL_FOCUS_Z_INDEX;
				} else {
					marker.zIndex = Math.max(Number(marker._ymBaseZIndex || 200), 480);
				}
				marker._ymClusterExpanded = false;
				marker._ymExpandedZIndex = null;
				setMarkerPetalOffset(marker, 0, 0, 0, false, false);
				return;
			}
			clusterable.push({
				key,
				lat: origLat,
				lng: origLng,
				marker
			});
		});

		const groups = groupDenseMapPins(clusterable, zoom, CLUSTER_PIXEL_RADIUS);
		const AdvMarker = cachedAdvancedMarkerClass;
		const collisionBehavior = getMarkerCollisionBehavior();

		const renderSmallGroup = (items, anchorLat, anchorLng) => {
			const n = items.length;
			if (n === 1) {
				const item = items[0];
				item.marker.position = { lat: item.lat, lng: item.lng };
				item.marker.map = state.mainMap;
				item.marker._ymClusterExpanded = false;
				item.marker._ymExpandedZIndex = null;
				setMarkerPetalOffset(item.marker, 0, 0, 0, false, false);
				return;
			}
			const offsets = computePetalOffsets(n, false);
			items.forEach((item, idx) => {
				const offset = offsets[idx] || { x: 0, y: 0, angle: 0 };
				item.marker.position = { lat: anchorLat, lng: anchorLng };
				item.marker.map = state.mainMap;
				item.marker._ymClusterExpanded = false;
				item.marker._ymExpandedZIndex = null;
				setMarkerPetalOffset(item.marker, offset.x, offset.y, offset.angle, true, false);
			});
		};

		const isShioriMode = isShioriClusterMapMode();
		let activeExpandedEntries = null;

		groups.forEach(group => {
			const count = group.items.length;
			if (count < CLUSTER_MIN_COUNT) {
				// 1個はそのまま、2〜3個は会場ピンも含めて最初から回転花びら状に展開表示
				renderSmallGroup(group.items, group.anchorLat, group.anchorLng);
				return;
			}

			// 4個以上の密集時は会場ピン・通常ピンを問わず1つのまとめピンへ集約する
			const hasVenue = group.items.some(it => it.marker._ymPinType === 'venue');
			const isExpanded = state.expandedClusterId === group.id;

			if (isExpanded) {
				const entries = buildClusterMemberDisplayEntries(group.items, isShioriMode);
				activeExpandedEntries = entries;
				const selectedKey = String(state.expandedClusterSelectedKey || '');
				entries.forEach(entry => {
					entry.marker._ymClusterGroupId = group.id;
					if (selectedKey && selectedKey === entry.key) {
						// 選択中の1地点のみ元のしずく型ピンを実座標に立てて最前面表示する
						entry.marker.position = { lat: entry.lat, lng: entry.lng };
						entry.marker.map = state.mainMap;
						entry.marker._ymClusterExpanded = true;
						entry.marker._ymExpandedZIndex = 520;
						setMarkerPetalOffset(entry.marker, 0, 0, 0, false, false);
					} else {
						entry.marker.map = null;
						entry.marker._ymClusterExpanded = false;
						entry.marker._ymExpandedZIndex = null;
						setMarkerPetalOffset(entry.marker, 0, 0, 0, false, false);
						if (AdvMarker) {
							const dotMarker = new AdvMarker({
								position: { lat: entry.lat, lng: entry.lng },
								map: state.mainMap,
								title: entry.title,
								zIndex: 430,
								collisionBehavior,
								gmpClickable: true,
								content: createClusterMemberDotEl(entry, isShioriMode)
							});
							dotMarker.addListener('gmp-click', () => {
								selectExpandedClusterMember(entry.key, { openDetail: false });
							});
							state.mainClusterDotMarkers.push(dotMarker);
						}
					}
				});
			} else {
				if (AdvMarker) {
					const clusterMarker = new AdvMarker({
						position: { lat: group.anchorLat, lng: group.anchorLng },
						map: state.mainMap,
						title: `${count}件のピンをまとめて表示（タップで展開）`,
						zIndex: 280,
						collisionBehavior,
						gmpClickable: true,
						content: createClusterPinEl(group.items, false, hasVenue)
					});
					clusterMarker.addListener('gmp-click', () => {
						state.expandedClusterId = group.id;
						state.expandedClusterSelectedKey = '';
						applyMainMapPinClustering();
					});
					state.mainClusterMarkers.push(clusterMarker);
				}
				group.items.forEach(item => {
					item.marker.map = null;
					item.marker._ymClusterGroupId = group.id;
					item.marker._ymClusterExpanded = false;
					item.marker._ymExpandedZIndex = null;
					setMarkerPetalOffset(item.marker, 0, 0, 0, false, false);
				});
			}
		});

		if (activeExpandedEntries) {
			state.expandedClusterMembers = activeExpandedEntries;
			renderClusterListPanel(activeExpandedEntries, isShioriMode);
		} else {
			state.expandedClusterId = null;
			state.expandedClusterSelectedKey = '';
			state.expandedClusterMembers = [];
			renderClusterListPanel([], isShioriMode);
		}

		syncSelectedMapPinUi();
	}

	function scheduleMainMapClusterRefresh() {
		if (!state.mainMap) return;
		if (state.mapCollapsed || state.viewMode !== 'map') {
			state.mainMapClusterDirty = true;
			return;
		}
		if (state.mainMapZoomTimer) {
			clearTimeout(state.mainMapZoomTimer);
		}
		state.mainMapZoomTimer = setTimeout(() => {
			state.mainMapZoomTimer = null;
			if (!state.mainMap || state.mapCollapsed || state.viewMode !== 'map') {
				state.mainMapClusterDirty = true;
				return;
			}
			const nextZoom = Number(state.mainMap.getZoom() || 14);
			if (state.lastClusterZoom !== null && Math.round(nextZoom * 10) === Math.round(state.lastClusterZoom * 10)) {
				return;
			}
			state.expandedClusterId = null;
			state.expandedClusterSelectedKey = '';
			applyMainMapPinClustering();
		}, CLUSTER_ZOOM_DEBOUNCE_MS);
	}

	function syncSelectedMapPinUi() {
		const sel = state.selectedPin;
		const focusSpotId = Number(state.spotDetailFocusSpotId || 0);
		const applyToMarker = m => {
			if (!m || !m.content) return;
			let isMatch = false;
			if (sel && sel.markerKey) {
				isMatch = m._ymMarkerKey === sel.markerKey;
			} else if (sel && m._ymPinType === sel.type) {
				if (sel.type === 'poi') {
					isMatch = (sel.lat !== undefined && sel.lng !== undefined)
						? (Math.abs(Number(m._ymOrigLat || 0) - Number(sel.lat)) < 0.00005 && Math.abs(Number(m._ymOrigLng || 0) - Number(sel.lng)) < 0.00005)
						: true;
				} else {
					isMatch = Number(m._ymPinId) === Number(sel.id);
				}
			}
			const isSpotDetailFocus = focusSpotId > 0
				&& m._ymPinType === 'spot'
				&& Number(m._ymPinId) === focusSpotId;
			m.content.classList.toggle('is-selected', isMatch || isSpotDetailFocus);
			m.content.classList.toggle('is-spot-detail-focus', isSpotDetailFocus);
			if (isSpotDetailFocus) {
				m.zIndex = SPOT_DETAIL_FOCUS_Z_INDEX;
			} else if (isMatch) {
				m.zIndex = 500;
			} else if (m._ymIsVenueDetailFocus) {
				m.zIndex = Math.max(Number(m._ymBaseZIndex || 200), 480);
			} else if (m._ymClusterExpanded) {
				m.zIndex = m._ymExpandedZIndex || 450;
			} else {
				m.zIndex = m._ymBaseZIndex || 100;
			}
		};
		state.mainMarkers.forEach(applyToMarker);
		if (state.mainPoiTempMarker) {
			applyToMarker(state.mainPoiTempMarker);
		}
	}

	function focusMapOnShioriItem(plan, itemIdx) {
		if (!state.mainMap || state.mapCollapsed) return;
		if (itemIdx === null || itemIdx === undefined || itemIdx < 0 || !plan) {
			state.selectedPin = null;
			syncSelectedMapPinUi();
			return;
		}
		const it = Array.isArray(plan.items) ? plan.items[itemIdx] : null;
		if (!it) return;
		const sp = resolveShioriItemSpot(it);
		const info = resolveShioriItemCoords(it, sp, plan);
		if (!info || !Number.isFinite(info.lat) || !Number.isFinite(info.lng)) return;

		const isDetailMode = state.activeTab === 'plans' && Boolean(state.activeShiori);
		const isEditMode = isDetailMode && isShioriEditing();
		const showAllDays = !isDetailMode || (!isEditMode && state.shioriViewMode === 'matrix');
		const numbering = buildShioriNumberedPinEntries(plan, { showAllDays, activeDay: state.activeShioriDay });
		const targetMarkerKey = numbering.markerKeyByItemIndex.get(itemIdx) || '';

		const targetType = info.isVenueFallback ? 'venue' : (sp ? 'spot' : 'poi');
		const targetId = info.isVenueFallback ? Number(plan.venue_id || 0) : (sp ? Number(sp.id || 0) : 0);

		const matchedMarker = (targetMarkerKey && state.mainMarkers.find(m => m && m._ymMarkerKey === targetMarkerKey))
			|| state.mainMarkers.find(m => {
				if (!m) return false;
				if (targetType === 'venue') return m._ymPinType === 'venue' && Number(m._ymPinId) === targetId;
				if (targetType === 'spot') return m._ymPinType === 'spot' && Number(m._ymPinId) === targetId;
				return Math.abs(Number(m._ymOrigLat || 0) - info.lat) < 0.00005 && Math.abs(Number(m._ymOrigLng || 0) - info.lng) < 0.00005;
			});

		if (matchedMarker && matchedMarker._ymClusterGroupId && !matchedMarker.map) {
			state.expandedClusterId = matchedMarker._ymClusterGroupId;
			state.expandedClusterSelectedKey = matchedMarker._ymMarkerKey || '';
			applyMainMapPinClustering();
		}

		state.mainMap.panTo({ lat: info.lat, lng: info.lng });
		if (matchedMarker && matchedMarker._ymMarkerKey) {
			state.selectedPin = { type: matchedMarker._ymPinType, id: matchedMarker._ymPinId, markerKey: matchedMarker._ymMarkerKey };
		} else {
			state.selectedPin = targetType === 'poi'
				? { type: 'poi', id: 0, lat: info.lat, lng: info.lng }
				: { type: targetType, id: targetId };
		}
		syncSelectedMapPinUi();
	}

	async function setMainPoiTempMarker(lat, lng, title) {
		if (!state.mainMap || !lat || !lng) return;
		const ready = await waitForGoogleMaps(3000);
		if (!ready) return;
		const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
		clearMainPoiTempMarker();
		const collisionBehavior = getMarkerCollisionBehavior();
		const tempMarker = new AdvancedMarkerElement({
			position: { lat: Number(lat), lng: Number(lng) },
			map: state.mainMap,
			title: title || '選択中の地点',
			zIndex: 250,
			collisionBehavior,
			content: createAdvMarkerPin('is-poi-temp', title || '選択中の地点')
		});
		tempMarker._ymPinType = 'poi';
		tempMarker._ymPinId = 0;
		tempMarker._ymBaseZIndex = 250;
		state.mainPoiTempMarker = tempMarker;
		syncSelectedMapPinUi();
	}

	function clearMainPoiTempMarker() {
		if (state.mainPoiTempMarker) {
			state.mainPoiTempMarker.map = null;
			state.mainPoiTempMarker = null;
		}
	}

	function showMainVenueDrawer(venue) {
		const drawer = document.getElementById('ym-selected-spot-drawer');
		if (!drawer || !venue) return;
		clearMainPoiTempMarker();
		clearSpotDetailFocusState({ recluster: true });
		drawer.classList.remove('is-spot-drawer');

		const vName = getVenueTitle(venue);
		const spotCount = state.spots.filter(s => Number(s.venue_id) === Number(venue.id)).length;
		const mapUrl = buildGoogleMapsPlaceUrl(vName, '');
		const dirUrl = buildGoogleMapsDirUrl(vName, '', venue.lat, venue.lng, 'transit');
		const isFilteredToThis = Number(state.selectedVenueId) === Number(venue.id);

		drawer.innerHTML = `
			<div class="ym-drawer-head">
				<div style="min-width:0; flex:1;">
					<div class="ym-badge-row" style="margin-bottom:4px;">
						<span class="ym-status-badge ym-status-urgent">ライブ会場</span>
						${venue.prefecture ? `<span class="ym-venue-badge">${escapeHtml(venue.prefecture)}</span>` : ''}
						<span class="ym-venue-badge">周辺 ${spotCount}件</span>
					</div>
					<h3 class="ym-drawer-title">${escapeHtml(vName)}</h3>
				</div>
				<button type="button" class="ym-drawer-close" id="ym-close-spot-drawer">×</button>
			</div>
			<div class="ym-hours-box">
				${venue.dates ? `<div><strong>日程:</strong> ${escapeHtml(formatDatesDots(venue.dates))}</div>` : ''}
				<div><strong>時間:</strong> ${escapeHtml(venue.open_time || '17:00')} 開場 / ${escapeHtml(venue.start_time || '18:00')} 開演</div>
			</div>
			<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
				<a href="${mapUrl}" target="_blank" rel="noopener" class="ym-btn-secondary">Googleマップ ↗</a>
				<a href="${dirUrl}" target="_blank" rel="noopener" class="ym-btn-secondary">経路 ↗</a>
				${!isFilteredToThis ? `<button type="button" class="ym-btn-primary" style="padding:6px 10px; font-size:11.5px;" data-drawer-select-venue="${venue.id}">この会場を選択</button>` : ''}
			</div>
		`;
		drawer.classList.add('open');
		state.selectedPin = { type: 'venue', id: Number(venue.id) };
		syncSelectedMapPinUi();
	}

	function showMainSpotDrawer(spot) {
		const drawer = document.getElementById('ym-selected-spot-drawer');
		if (!drawer || !spot) return;
		clearMainPoiTempMarker();

		const cat = getCategoryObj(spot.category);
		const v = getVenueById(spot.venue_id);
		const photoUrl = getSpotPhotoUrl(spot);
		const mapUrl = buildGoogleMapsPlaceUrl(spot.place_name, spot.google_place_id);
		const staticTags = (spot.tags || []).map(t => TAG_LABELS[t] || t).filter(Boolean);
		const reports = spot.reports || [];
		const isLiked = state.likedSpotIds.has(Number(spot.id));
		const isBookmarked = isSpotBookmarkedOrInShiori(spot.id);
		const venueDistInfo = buildVenueDistanceInfo(spot);
		const venueDistHtml = venueDistInfo
			? `
				<div class="ym-spot-venue-dist-row" data-stop-card-click="1">
					<span class="ym-spot-venue-dist-text"><svg class="ym-spot-venue-dist-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg><span>${escapeHtml(venueDistInfo.detailLabel)}</span></span>
					${venueDistInfo.dirUrl ? `<a href="${escapeHtml(venueDistInfo.dirUrl)}" target="_blank" rel="noopener noreferrer" class="ym-spot-venue-dist-link" data-stop-card-click="1" aria-label="会場からの経路をGoogleマップで確認"><span>経路</span>${EXT_LINK_SVG}</a>` : ''}
				</div>
			`
			: '';

		const reportsHtml = reports.length
			? reports.map(r => `
				<div class="ym-drawer-report-item">
					<div>${escapeHtml(r.comment)}</div>
					<div style="font-size:10.5px; color:var(--ym-color-text-muted); margin-top:2px;">by ${escapeHtml(r.nickname || '名無しの遠征民')}</div>
				</div>
			`).join('')
			: '<div style="font-size:11.5px; color:var(--ym-color-text-muted); margin-top:4px;">まだ追記レポはありません。</div>';

		drawer.classList.add('is-spot-drawer');
		const catAccent = getCategoryAccentKey(spot.category);
		drawer.innerHTML = `
			<div class="ym-drawer-fixed-head">
				<div class="ym-badge-row">
					<span class="ym-venue-badge">${cat.shortLabel}</span>
					${(v && Number(state.selectedVenueId) === 0) ? `<span class="ym-venue-badge">${escapeHtml(getVenueTitle(v))}</span>` : ''}
				</div>
				<div class="ym-spot-top-actions ym-spot-flat-actions">
					<a href="${mapUrl}" target="_blank" rel="noopener" class="ym-flat-action-btn" data-stop-card-click="1" title="Googleマップで開く" aria-label="Googleマップで開く">${MAP_LINK_SVG}</a>
					<button type="button" class="ym-flat-action-btn ${isLiked ? 'is-active' : ''}" data-like-spot="${spot.id}" aria-label="いいね">${isLiked ? HEART_FILLED_SVG : HEART_OUTLINE_SVG} <span>${spot.likes_count || 0}</span></button>
					<button type="button" class="ym-flat-action-btn ${isBookmarked ? 'is-active' : ''}" data-toggle-bookmark-spot="${spot.id}" aria-label="しおりマーク（行きたい）">${isBookmarked ? BOOKMARK_FILLED_SVG : BOOKMARK_OUTLINE_SVG}</button>
					<button type="button" class="ym-flat-action-btn" data-share-spot="${spot.id}" aria-label="スポットを共有">${SHARE_SVG}</button>
					<button type="button" class="ym-drawer-close" id="ym-close-spot-drawer" aria-label="閉じる">×</button>
				</div>
			</div>
			<div class="ym-drawer-scroll-body">
				<div class="ym-spot-card-layout">
					<div class="ym-spot-card-main">
						<div class="ym-title-rating-row">
							<h3 class="ym-drawer-title ym-cat-accent-title" data-cat-accent="${catAccent}">${escapeHtml(spot.place_name)}</h3>
							${renderRatingHtml(spot)}
						</div>
						${venueDistHtml}
						${renderBusinessHoursHtml(spot, false)}
						${spot.comment ? `<div class="ym-comment-label">おすすめコメント${spot.nickname ? `・${escapeHtml(spot.nickname)}` : ''}</div><p class="ym-card-body">${escapeHtml(spot.comment)}</p>` : ''}
						${staticTags.length ? `<div class="ym-static-tags-wrap">${staticTags.map(t => `<span class="ym-static-tag">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
					</div>
					<div class="ym-spot-card-side${photoUrl ? '' : ' is-no-thumb'}">
						${photoUrl ? `<div class="ym-spot-thumb-wrap"><img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(spot.place_name)}" class="ym-spot-thumb-img" loading="lazy">${getSpotUserPhotos(spot).length > 1 ? `<span class="ym-spot-photo-count">${getSpotUserPhotos(spot).length}枚</span>` : ''}</div>` : ''}
			${renderSpotPhotoGalleryHtml(spot)}
						<details class="ym-more-menu" data-stop-card-click="1">
							<summary aria-label="その他の操作">⋯</summary>
							<div class="ym-more-dropdown">
								${!isOwnRegisteredSpot(spot.id) ? `<button type="button" class="ym-more-item" data-open-report-spot="${spot.id}" data-open-report-q="0">＋ レポを追記</button>` : ''}
								<button type="button" class="ym-more-item is-muted" data-abuse-type="spot" data-abuse-id="${spot.id}">通報する</button>
							</div>
						</details>
					</div>
				</div>
				<div class="ym-drawer-reports-section">
					<strong style="font-size:12px;">追記レポ（${reports.length}件）</strong>
					${reportsHtml}
				</div>
			</div>
		`;
		drawer.classList.add('open');
		state.selectedPin = { type: 'spot', id: Number(spot.id) };
		setSpotDetailFocusState(spot);
		applyMainMapPinClustering();
		syncSelectedMapPinUi();
		focusMapOnSpotWithVenue(spot);
	}

	async function showMainPoiDrawer(detail) {
		const drawer = document.getElementById('ym-selected-spot-drawer');
		if (!drawer || !detail) return;
		clearSpotDetailFocusState({ recluster: true });
		drawer.classList.remove('is-spot-drawer');
		state.selectedPin = { type: 'poi', id: 0 };
		if (detail.lat && detail.lng) {
			await setMainPoiTempMarker(detail.lat, detail.lng, detail.place_name);
		}
		const mapUrl = buildGoogleMapsPlaceUrl(detail.place_name, detail.place_id);
		drawer.innerHTML = `
			<div class="ym-drawer-head">
				<div style="min-width:0; flex:1;">
					<div class="ym-title-rating-row">
						<h3 class="ym-drawer-title">${escapeHtml(detail.place_name)}</h3>
						${renderRatingHtml(detail)}
					</div>
				</div>
				<button type="button" class="ym-drawer-close" id="ym-close-spot-drawer">×</button>
			</div>
			${renderBusinessHoursHtml(detail, false)}
			<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
				<a href="${mapUrl}" target="_blank" rel="noopener" class="ym-btn-secondary">Googleマップ ↗</a>
				${(state.activeShiori && isShioriOwner(state.activeShiori)) ? '<button type="button" class="ym-btn-secondary" style="padding:6px 10px; font-size:11.5px;" id="ym-drawer-add-poi-shiori">しおり候補に追加</button>' : ''}
				<button type="button" class="ym-btn-primary" style="padding:6px 10px; font-size:11.5px;" id="ym-drawer-register-poi">＋ スポット登録</button>
			</div>
		`;
		drawer._poiDetail = detail;
		drawer.classList.add('open');
		syncSelectedMapPinUi();
	}

	function closeMainSpotDrawer() {
		clearMainPoiTempMarker();
		state.selectedPin = null;
		const hadSpotFocus = Boolean(state.spotDetailFocusSpotId || state.spotDetailFocusVenueId);
		clearSpotDetailFocusState({ recluster: false });
		const drawer = document.getElementById('ym-selected-spot-drawer');
		if (drawer) {
			drawer.classList.remove('open');
			drawer.classList.remove('is-spot-drawer');
		}
		if (hadSpotFocus && state.mainMap) {
			applyMainMapPinClustering();
		} else {
			syncSelectedMapPinUi();
		}
	}

	async function initMainGoogleMap() {
		const mapEl = document.getElementById('ym-google-map');
		if (!mapEl) return;
		const ready = await waitForGoogleMaps();
		if (!ready) {
			mapEl.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:12px;color:var(--ym-color-text-muted);">地図を読み込めませんでした（APIキー設定をご確認ください）</div>';
			return;
		}

		const { Map } = await google.maps.importLibrary('maps');
		const v = getVenueById(state.selectedVenueId) || state.venues[0];
		const center = v && v.lat ? { lat: Number(v.lat), lng: Number(v.lng) } : { lat: 35.6812, lng: 139.7671 };

		state.mainMarkersMap.forEach(m => {
			m.map = null;
		});
		state.mainMarkersMap.clear();
		clearMainClusterMarkers();
		state.expandedClusterId = null;
		state.lastClusterZoom = null;
		state.mainMarkers = [];
		state.lastPinSignature = '';
		state.lastPinMapInstance = null;
		state.mainMapPinsDirty = false;
		state.mainMapClusterDirty = false;

		state.mainMap = new Map(mapEl, {
			center,
			zoom: v ? 14 : 6,
			mapId: ymConfig.mapId || 'DEMO_MAP_ID',
			gestureHandling: 'greedy',
			keyboardShortcuts: false,
			mapTypeControl: false,
			streetViewControl: false,
			fullscreenControl: false,
			clickableIcons: true
		});

		state.mainMap.addListener('zoom_changed', () => {
			scheduleMainMapClusterRefresh();
		});

		state.mainMap.addListener('click', async ev => {
			if (!ev.placeId) {
				if (state.expandedClusterId) {
					state.expandedClusterId = null;
					applyMainMapPinClustering();
				}
				closeMainSpotDrawer();
				return;
			}
			ev.stop();
			const existing = state.spots.find(s => s.google_place_id && s.google_place_id === ev.placeId);
			if (existing) {
				showMainSpotDrawer(existing);
				return;
			}
			const clickLat = ev.latLng ? ev.latLng.lat() : 0;
			const clickLng = ev.latLng ? ev.latLng.lng() : 0;
			if (clickLat && clickLng) {
				await setMainPoiTempMarker(clickLat, clickLng, '取得中');
			}
			try {
				const detail = await fetchPlaceDetailsCached(ev.placeId);
				if (detail && detail.place_name) {
					if (!detail.lat && clickLat) detail.lat = clickLat;
					if (!detail.lng && clickLng) detail.lng = clickLng;
					await showMainPoiDrawer(detail);
				}
			} catch (err) {
				if (ymConfig.isDebug) console.error(err);
			}
		});

		await refreshMainMapPins();
	}

	const ARROW_DOWN_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg>';
	const EXT_LINK_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
	const PRINT_DOC_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';
	const MAP_PIN_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';
	const COPY_SHIORI_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';

	function getMapPreviewPlanById(planId) {
		const pid = Number(planId || 0);
		if (pid <= 0) return null;
		const myPlans = (state.mypageData && Array.isArray(state.mypageData.plans)) ? state.mypageData.plans : [];
		return myPlans.find(p => Number(p.id) === pid)
			|| (state.publicPlans || []).find(p => Number(p.id) === pid)
			|| null;
	}

	function buildVenueGoogleMapsQuery(venue, fallbackLabel = '') {
		const venueName = String(getVenueTitle(venue) || fallbackLabel || '').trim();
		if (!venueName) return '';
		const prefecture = String((venue && venue.prefecture) || '').trim();
		if (prefecture && !venueName.includes(prefecture)) {
			return `${prefecture} ${venueName}`;
		}
		return venueName;
	}

	function buildGoogleMapsRouteEndpoint(info) {
		if (!info) return '';
		if (info.isVenueFallback || info.isVenue) {
			const venueQuery = String(info.venueQuery || buildVenueGoogleMapsQuery(info.venue, info.name) || '').trim();
			if (venueQuery) return venueQuery;
		}
		if (info.lat && info.lng) {
			return `${info.lat},${info.lng}`;
		}
		return String(info.name || '').trim();
	}

	function buildGoogleMapsSearchUrl(info) {
		if (!info) return '';
		const params = new URLSearchParams({ api: '1' });
		const isVenue = Boolean(info.isVenueFallback || info.isVenue);
		const placeId = String(info.placeId || '').trim();
		if (isVenue) {
			const venueQuery = String(info.venueQuery || buildVenueGoogleMapsQuery(info.venue, info.name) || '').trim();
			if (venueQuery) {
				params.set('query', venueQuery);
			} else if (info.lat && info.lng) {
				params.set('query', `${info.lat},${info.lng}`);
			} else {
				return '';
			}
		} else if (placeId && info.name) {
			params.set('query', String(info.name).trim());
		} else if (info.lat && info.lng) {
			params.set('query', `${info.lat},${info.lng}`);
		} else if (info.name) {
			params.set('query', String(info.name).trim());
		} else {
			return '';
		}
		if (placeId) {
			params.set('query_place_id', placeId);
		}
		return `https://www.google.com/maps/search/?${params.toString()}`;
	}

	function buildGoogleMapsFullRouteUrl(entries) {
		if (!Array.isArray(entries) || entries.length === 0) {
			return { url: '', truncated: false };
		}
		if (entries.length === 1) {
			const e = entries[0];
			const url = buildGoogleMapsSearchUrl({
				lat: e.lat,
				lng: e.lng,
				name: e.name,
				placeId: e.placeId || (e.spot ? (e.spot.google_place_id || '') : ''),
				isVenue: Boolean(e.isVenue),
				venue: e.venue || null,
				venueQuery: e.venueQuery || ''
			});
			return { url, truncated: false };
		}

		const MAX_ROUTE_POINTS = 10;
		let selected = entries;
		let truncated = false;
		if (entries.length > MAX_ROUTE_POINTS) {
			truncated = true;
			const middleCount = MAX_ROUTE_POINTS - 2;
			const middle = [];
			for (let i = 1; i <= middleCount; i += 1) {
				const idx = Math.round((i * (entries.length - 1)) / (middleCount + 1));
				middle.push(entries[idx]);
			}
			selected = [entries[0], ...middle, entries[entries.length - 1]];
		}

		const first = selected[0];
		const last = selected[selected.length - 1];
		const origin = buildGoogleMapsRouteEndpoint(first);
		const destination = buildGoogleMapsRouteEndpoint(last);
		if (!origin || !destination) {
			return { url: '', truncated };
		}
		const params = new URLSearchParams({
			api: '1',
			origin,
			destination,
			travelmode: 'transit'
		});
		const originPlaceId = String(first.placeId || (first.spot ? (first.spot.google_place_id || '') : '') || '').trim();
		const destPlaceId = String(last.placeId || (last.spot ? (last.spot.google_place_id || '') : '') || '').trim();
		if (originPlaceId) params.set('origin_place_id', originPlaceId);
		if (destPlaceId) params.set('destination_place_id', destPlaceId);
		if (selected.length > 2) {
			const waypoints = selected
				.slice(1, -1)
				.map(e => buildGoogleMapsRouteEndpoint(e))
				.filter(Boolean)
				.join('|');
			if (waypoints) params.set('waypoints', waypoints);
		}
		return {
			url: `https://www.google.com/maps/dir/?${params.toString()}`,
			truncated
		};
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
				dx: 0,
				dy: 0
			};
		});

		// 近接・同座標のピン番号が印刷時に重ならないようSVG内で放射状にずらす
		const OVERLAP_PX = 26;
		const visited = new Array(projected.length).fill(false);
		for (let i = 0; i < projected.length; i += 1) {
			if (visited[i]) continue;
			visited[i] = true;
			const cluster = [projected[i]];
			for (let j = i + 1; j < projected.length; j += 1) {
				if (visited[j]) continue;
				if (Math.hypot(projected[i].px - projected[j].px, projected[i].py - projected[j].py) <= OVERLAP_PX) {
					visited[j] = true;
					cluster.push(projected[j]);
				}
			}
			if (cluster.length === 1) {
				cluster[0].dx = cluster[0].px;
				cluster[0].dy = cluster[0].py;
			} else if (cluster.length === 2) {
				cluster[0].dx = cluster[0].px - 16;
				cluster[0].dy = cluster[0].py;
				cluster[1].dx = cluster[1].px + 16;
				cluster[1].dy = cluster[1].py;
			} else {
				const r = 20;
				cluster.forEach((pt, idx) => {
					const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / cluster.length;
					pt.dx = pt.px + Math.cos(angle) * r;
					pt.dy = pt.py + Math.sin(angle) * r;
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
			.filter(p => Math.hypot(p.dx - p.px, p.dy - p.py) > 2)
			.map(p => `<line x1="${p.px.toFixed(1)}" y1="${p.py.toFixed(1)}" x2="${p.dx.toFixed(1)}" y2="${p.dy.toFixed(1)}" stroke="#666666" stroke-width="1.2" stroke-dasharray="2 2"/>`)
			.join('');

		const pinsSvg = projected.map(p => {
			const e = p.entry;
			const fill = e.isVenue ? '#5cc8b2' : '#3b719f';
			const stroke = e.isVenue ? '#333333' : '#f7f7f7';
			const textFill = e.isVenue ? '#333333' : '#f7f7f7';
			const numStr = String(e.seqNum);
			const fontSize = numStr.length >= 2 ? '9.5' : '11';
			const tx = (p.dx - 12).toFixed(1);
			const ty = (p.dy - 30).toFixed(1);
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

	function calcStraightDistanceMeters(lat1, lng1, lat2, lng2) {
		const aLat = Number(lat1);
		const aLng = Number(lng1);
		const bLat = Number(lat2);
		const bLng = Number(lng2);
		if (!isFinite(aLat) || !isFinite(aLng) || !isFinite(bLat) || !isFinite(bLng)) return null;
		if (Math.abs(aLat) < 0.0001 || Math.abs(aLng) < 0.0001 || Math.abs(bLat) < 0.0001 || Math.abs(bLng) < 0.0001) return null;
		const toRad = d => (d * Math.PI) / 180;
		const R = 6371000;
		const dLat = toRad(bLat - aLat);
		const dLng = toRad(bLng - aLng);
		const sinLat = Math.sin(dLat / 2);
		const sinLng = Math.sin(dLng / 2);
		const h = sinLat * sinLat + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * sinLng * sinLng;
		return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
	}

	function formatStraightDistanceLabel(meters) {
		if (!isFinite(meters) || meters < 10) return '';
		if (meters < 1000) {
			const rounded = Math.max(10, Math.round(meters / 10) * 10);
			return `直線 約${rounded}m`;
		}
		return `直線 約${(meters / 1000).toFixed(1)}km`;
	}

	function isVenueLocationShioriItem(it) {
		if (!it) return false;
		const itemType = String(it.item_type || '').toLowerCase();
		if (itemType === 'live' || itemType === 'official' || itemType === 'goods' || itemType === 'venue') {
			return true;
		}
		const cat = String(it.category || '').toLowerCase();
		if (cat === 'live_official' || cat === 'goods') {
			return true;
		}
		const title = String(it.custom_title || '').trim();
		if (!title) return false;
		return /(?:会場|開場|開演|終演|ライブ|公演|グッズ|物販)/.test(title);
	}

	function resolveShioriItemCoords(it, spot, planOrVenue = null) {
		if (spot && Number(spot.lat) && Number(spot.lng)) {
			return {
				lat: Number(spot.lat),
				lng: Number(spot.lng),
				name: String(spot.place_name || (it && it.custom_title) || ''),
				placeId: String(spot.google_place_id || '')
			};
		}
		if (it && it.place && Number(it.place.lat) && Number(it.place.lng)) {
			return {
				lat: Number(it.place.lat),
				lng: Number(it.place.lng),
				name: String(it.place.place_name || it.custom_title || ''),
				placeId: String(it.place.google_place_id || '')
			};
		}
		if (isVenueLocationShioriItem(it)) {
			let venue = null;
			if (planOrVenue && Number(planOrVenue.lat) && Number(planOrVenue.lng)) {
				venue = planOrVenue;
			} else if (planOrVenue && Number(planOrVenue.venue_id)) {
				venue = getVenueById(planOrVenue.venue_id);
			} else if (state.activeShiori && Number(state.activeShiori.venue_id)) {
				venue = getVenueById(state.activeShiori.venue_id);
			} else if (Number(state.selectedVenueId) > 0) {
				venue = getVenueById(state.selectedVenueId);
			}
			if (venue && Number(venue.lat) && Number(venue.lng)) {
				return {
					lat: Number(venue.lat),
					lng: Number(venue.lng),
					name: getVenueTitle(venue),
					placeId: String(venue.google_place_id || '').trim(),
					isVenueFallback: true,
					venue,
					venueQuery: buildVenueGoogleMapsQuery(venue)
				};
			}
		}
		return null;
	}

	function buildGoogleMapsDirectionsUrl(fromInfo, toInfo, distanceMeters) {
		if (!fromInfo || !toInfo) return '';
		const origin = buildGoogleMapsRouteEndpoint(fromInfo);
		const dest = buildGoogleMapsRouteEndpoint(toInfo);
		if (!origin || !dest) return '';
		const mode = Number(distanceMeters) < 1000 ? 'walking' : 'transit';
		const params = new URLSearchParams({
			api: '1',
			origin,
			destination: dest,
			travelmode: mode
		});
		if (fromInfo.placeId) params.set('origin_place_id', fromInfo.placeId);
		if (toInfo.placeId) params.set('destination_place_id', toInfo.placeId);
		return `https://www.google.com/maps/dir/?${params.toString()}`;
	}

	function renderTimelineDistanceSegmentHtml(fromItem, fromSpot, toItem, toSpot, planOrVenue = null) {
		const fromInfo = resolveShioriItemCoords(fromItem, fromSpot, planOrVenue);
		const toInfo = resolveShioriItemCoords(toItem, toSpot, planOrVenue);
		if (!fromInfo || !toInfo) return '';
		const meters = calcStraightDistanceMeters(fromInfo.lat, fromInfo.lng, toInfo.lat, toInfo.lng);
		if (meters === null || meters < 10) return '';
		const distLabel = formatStraightDistanceLabel(meters);
		const dirUrl = buildGoogleMapsDirectionsUrl(fromInfo, toInfo, meters);
		return `
			<div class="ym-shiori-dist-row" data-stop-card-click="1">
				<span class="ym-shiori-dist-text">${ARROW_DOWN_SVG}<span>${escapeHtml(distLabel)}</span></span>
				<a href="${escapeHtml(dirUrl)}" target="_blank" rel="noopener noreferrer" class="ym-shiori-dist-link" aria-label="Googleマップで経路・運行状況を確認" data-stop-card-click="1"><span>経路</span>${EXT_LINK_SVG}</a>
			</div>
		`;
	}

	function buildShioriNumberedPinEntries(plan, options = {}) {
		const entries = [];
		const byItemIndex = new Map();
		const markerKeyByItemIndex = new Map();
		let venueEntry = null;
		if (!plan || !Array.isArray(plan.items)) {
			return { entries, byItemIndex, markerKeyByItemIndex, venueEntry };
		}
		const showAllDays = Boolean(options.showAllDays);
		const activeDay = Number(options.activeDay || 1);
		const scheduledItems = plan.items
			.map((it, idx) => ({ it, idx }))
			.filter(({ it }) => {
				if (!it || isShioriItemCandidate(it) || !it.custom_time) return false;
				return showAllDays || Number(it.day_number || 1) === activeDay;
			})
			.sort((a, b) => {
				const dayDiff = Number(a.it.day_number || 1) - Number(b.it.day_number || 1);
				if (dayDiff !== 0) return dayDiff;
				return String(a.it.custom_time || '').localeCompare(String(b.it.custom_time || ''));
			});

		const nonVenueEntryByCoord = new Map();
		let prevCoordEntry = null;
		let seqNum = 0;

		scheduledItems.forEach(({ it, idx }) => {
			const sp = resolveShioriItemSpot(it);
			const info = resolveShioriItemCoords(it, sp, plan);
			if (!info) return;

			const dayNum = Number(it.day_number || 1);
			const coordSig = `${info.lat.toFixed(5)},${info.lng.toFixed(5)}`;

			if (info.isVenueFallback) {
				// 同一日程で直前の座標付き予定が会場滞在の連続であれば既存会場ピンへ統合する
				if (prevCoordEntry && prevCoordEntry.isVenue && prevCoordEntry.dayNum === dayNum) {
					markerKeyByItemIndex.set(idx, prevCoordEntry.markerKey);
					return;
				}
				seqNum += 1;
				const markerKey = `shiori-venue-num:${seqNum}:${idx}`;
				const entry = {
					seqNum,
					idx,
					dayNum,
					item: it,
					spot: sp,
					lat: info.lat,
					lng: info.lng,
					name: info.name,
					placeId: info.placeId || '',
					isVenue: true,
					venue: info.venue || null,
					venueQuery: info.venueQuery || '',
					coordSig,
					markerKey
				};
				entries.push(entry);
				byItemIndex.set(idx, entry);
				markerKeyByItemIndex.set(idx, markerKey);
				if (!venueEntry) venueEntry = entry;
				prevCoordEntry = entry;
				return;
			}

			const existingNonVenue = nonVenueEntryByCoord.get(coordSig);
			if (existingNonVenue) {
				markerKeyByItemIndex.set(idx, existingNonVenue.markerKey);
				prevCoordEntry = existingNonVenue;
				return;
			}

			seqNum += 1;
			const markerKey = `shiori-num:${seqNum}:${idx}`;
			const entry = {
				seqNum,
				idx,
				dayNum,
				item: it,
				spot: sp,
				lat: info.lat,
				lng: info.lng,
				name: info.name,
				placeId: info.placeId || '',
				isVenue: false,
				coordSig,
				markerKey
			};
			entries.push(entry);
			byItemIndex.set(idx, entry);
			markerKeyByItemIndex.set(idx, markerKey);
			nonVenueEntryByCoord.set(coordSig, entry);
			prevCoordEntry = entry;
		});

		return { entries, byItemIndex, markerKeyByItemIndex, venueEntry };
	}

	function renderShioriSeqBadgeHtml(seqEntry) {
		if (!seqEntry || !seqEntry.seqNum) return '';
		const venueCls = seqEntry.isVenue ? ' is-venue' : '';
		return `<span class="ym-shiori-item-seq-badge${venueCls}" aria-hidden="true">${seqEntry.seqNum}</span>`;
	}

	function createShioriEditPinEl(variant, badgeNum, title) {
		const el = document.createElement('div');
		if (variant === 'is-shiori-venue-num' || variant === 'is-shiori-num') {
			const isVenueNum = variant === 'is-shiori-venue-num';
			const numStr = String(badgeNum || '');
			const fillColor = isVenueNum ? '#5cc8b2' : '#3b719f';
			const strokeColor = isVenueNum ? '#333333' : '#f7f7f7';
			const textColor = isVenueNum ? '#333333' : '#f7f7f7';
			const fontSize = numStr.length >= 2 ? '10.5' : '12.5';
			el.className = isVenueNum ? 'ym-shiori-num-pin is-venue-num' : 'ym-shiori-num-pin';
			el.innerHTML = `<svg class="ym-map-pin-svg" viewBox="0 0 28 36" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M14 1.5C7.1 1.5 1.5 7.1 1.5 14C1.5 22.8 14 34.5 14 34.5C14 34.5 26.5 22.8 26.5 14C26.5 7.1 20.9 1.5 14 1.5Z" fill="${fillColor}" stroke="${strokeColor}" stroke-width="2" stroke-linejoin="round"/><g class="ym-pin-inner-upright"><text x="14" y="14.5" text-anchor="middle" dominant-baseline="central" fill="${textColor}" font-size="${fontSize}" font-weight="700" font-family="sans-serif">${escapeHtml(numStr)}</text></g></svg>`;
		} else {
			el.className = 'ym-shiori-cand-pin';
		}
		el.title = title || '';
		return el;
	}

	function resolveSelectedCandidateTarget(plan, selectedCandidateKey) {
		if (!plan || !selectedCandidateKey) return null;
		const found = findShioriItemByKey(plan, selectedCandidateKey);
		if (!found || !found.item || !isShioriItemCandidate(found.item)) return null;
		const spot = resolveShioriItemSpot(found.item);
		const info = resolveShioriItemCoords(found.item, spot, plan);
		if (!info || !Number(info.lat) || !Number(info.lng)) return null;
		return {
			lat: Number(info.lat),
			lng: Number(info.lng),
			name: String(info.name || found.item.custom_title || '').trim(),
			placeId: String(info.placeId || '').trim(),
			isVenueFallback: Boolean(info.isVenueFallback),
			venue: info.venue || null,
			venueQuery: String(info.venueQuery || '').trim(),
			coordSig: `${Number(info.lat).toFixed(5)},${Number(info.lng).toFixed(5)}`,
			item: found.item,
			spot
		};
	}

	const PLACING_FOCUS_PADDING_PX = 52;
	const MAX_PLACING_FOCUS_ZOOM = 16;
	const SPOT_DETAIL_FOCUS_PADDING_PX = 44;
	const MAX_SPOT_DETAIL_FOCUS_ZOOM = 16;
	const SPOT_DETAIL_MIN_PAIR_DISTANCE_M = 10;
	const SPOT_DETAIL_FOCUS_Z_INDEX = 550;

	function resolveSpotTargetVenue(spot) {
		if (spot && Number(spot.venue_id) > 0) {
			return getVenueById(spot.venue_id);
		}
		if (Number(state.selectedVenueId) > 0) {
			return getVenueById(state.selectedVenueId);
		}
		return null;
	}

	function setSpotDetailFocusState(spot) {
		const sid = spot ? Number(spot.id || 0) : 0;
		if (sid > 0) {
			const venue = resolveSpotTargetVenue(spot);
			state.spotDetailFocusSpotId = sid;
			state.spotDetailFocusVenueId = venue ? Number(venue.id || 0) : 0;
			return;
		}
		state.spotDetailFocusSpotId = 0;
		state.spotDetailFocusVenueId = 0;
	}

	function clearSpotDetailFocusState(options = {}) {
		const hadFocus = Boolean(state.spotDetailFocusSpotId || state.spotDetailFocusVenueId);
		state.spotDetailFocusSpotId = 0;
		state.spotDetailFocusVenueId = 0;
		if (hadFocus && options.recluster !== false && state.mainMap) {
			applyMainMapPinClustering();
		}
	}

	function buildVenueDistanceInfo(spot) {
		if (!spot) return null;
		const venue = resolveSpotTargetVenue(spot);
		if (!venue) return null;
		const meters = calcStraightDistanceMeters(venue.lat, venue.lng, spot.lat, spot.lng);
		if (meters === null || meters < SPOT_DETAIL_MIN_PAIR_DISTANCE_M) return null;
		const rawLabel = formatStraightDistanceLabel(meters);
		if (!rawLabel) return null;
		const shortDist = rawLabel.replace(/^直線\s*/, '');
		const fromInfo = {
			lat: Number(venue.lat),
			lng: Number(venue.lng),
			name: getVenueTitle(venue),
			placeId: String(venue.google_place_id || '').trim(),
			venue,
			venueQuery: buildVenueGoogleMapsQuery(venue)
		};
		const toInfo = {
			lat: Number(spot.lat),
			lng: Number(spot.lng),
			name: String(spot.place_name || ''),
			placeId: String(spot.google_place_id || '').trim()
		};
		return {
			meters,
			listLabel: `会場から${shortDist}`,
			detailLabel: `会場から${rawLabel}`,
			dirUrl: buildGoogleMapsDirectionsUrl(fromInfo, toInfo, meters)
		};
	}

	function buildVenueDistanceLabel(spot, options = {}) {
		const info = buildVenueDistanceInfo(spot);
		if (!info) return '';
		return options.detailed ? info.detailLabel : info.listLabel;
	}

	function computeSpotDetailFitPadding() {
		const padding = {
			top: SPOT_DETAIL_FOCUS_PADDING_PX,
			right: SPOT_DETAIL_FOCUS_PADDING_PX,
			bottom: SPOT_DETAIL_FOCUS_PADDING_PX,
			left: SPOT_DETAIL_FOCUS_PADDING_PX
		};
		const drawer = document.getElementById('ym-selected-spot-drawer');
		const mapEl = document.getElementById('ym-google-map');
		if (!drawer || !drawer.classList.contains('open') || !mapEl) {
			return padding;
		}
		const drawerHeight = Math.round(drawer.getBoundingClientRect().height || 0);
		const mapHeight = Math.round(mapEl.getBoundingClientRect().height || 0);
		if (drawerHeight <= 0 || mapHeight <= 0) {
			return padding;
		}
		// 下部ドロワーでピンが隠れないよう余白を確保しつつ、地図高さを超えない範囲へクランプする
		const maxSafeBottom = Math.max(
			SPOT_DETAIL_FOCUS_PADDING_PX,
			Math.min(Math.floor(mapHeight * 0.65), mapHeight - 64)
		);
		padding.bottom = Math.min(maxSafeBottom, Math.max(SPOT_DETAIL_FOCUS_PADDING_PX, drawerHeight + 24));
		return padding;
	}

	const MERCATOR_TILE_SIZE = 256;
	const MIN_SPOT_DETAIL_FOCUS_ZOOM = 3;

	function latLngToMercatorWorld(lat, lng) {
		const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
		const sinLat = Math.sin((clampedLat * Math.PI) / 180);
		return {
			x: ((lng + 180) / 360) * MERCATOR_TILE_SIZE,
			y: (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * MERCATOR_TILE_SIZE
		};
	}

	function mercatorWorldToLatLng(x, y) {
		const lng = (x / MERCATOR_TILE_SIZE) * 360 - 180;
		const n = Math.PI - (2 * Math.PI * y) / MERCATOR_TILE_SIZE;
		const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
		return { lat, lng };
	}

	function computeMercatorOffsetCenter(worldX, worldY, zoom, padding) {
		const scale = Math.pow(2, zoom);
		const offsetX = ((padding.left - padding.right) / 2) / scale;
		const offsetY = ((padding.bottom - padding.top) / 2) / scale;
		const clampedY = Math.max(0, Math.min(MERCATOR_TILE_SIZE, worldY + offsetY));
		return mercatorWorldToLatLng(worldX + offsetX, clampedY);
	}

	function focusMapOnSpotWithVenue(spot) {
		if (!spot || !state.mainMap || state.mapCollapsed) return;
		const spotLat = Number(spot.lat);
		const spotLng = Number(spot.lng);
		if (!Number.isFinite(spotLat) || !Number.isFinite(spotLng) || Math.abs(spotLat) < 0.0001 || Math.abs(spotLng) < 0.0001) {
			return;
		}

		const padding = computeSpotDetailFitPadding();
		const venue = resolveSpotTargetVenue(spot);
		const venueLat = venue ? Number(venue.lat) : NaN;
		const venueLng = venue ? Number(venue.lng) : NaN;
		const hasValidVenue = Number.isFinite(venueLat) && Number.isFinite(venueLng)
			&& Math.abs(venueLat) >= 0.0001 && Math.abs(venueLng) >= 0.0001;
		const distMeters = hasValidVenue
			? calcStraightDistanceMeters(spotLat, spotLng, venueLat, venueLng)
			: null;

		const spotWorld = latLngToMercatorWorld(spotLat, spotLng);
		if (!hasValidVenue || distMeters === null || distMeters < SPOT_DETAIL_MIN_PAIR_DISTANCE_M) {
			const currentZoom = Number(state.mainMap.getZoom() || 15);
			const targetZoom = Math.min(currentZoom, MAX_SPOT_DETAIL_FOCUS_ZOOM);
			if (currentZoom > MAX_SPOT_DETAIL_FOCUS_ZOOM) {
				state.mainMap.setZoom(targetZoom);
			}
			const adjustedCenter = computeMercatorOffsetCenter(spotWorld.x, spotWorld.y, targetZoom, padding);
			state.mainMap.panTo(adjustedCenter);
			return;
		}

		const mapEl = document.getElementById('ym-google-map');
		const rect = mapEl ? mapEl.getBoundingClientRect() : null;
		const mapWidth = rect && rect.width > 0 ? rect.width : 360;
		const mapHeight = rect && rect.height > 0 ? rect.height : 320;
		const availW = Math.max(64, Math.round(mapWidth - padding.left - padding.right));
		const availH = Math.max(64, Math.round(mapHeight - padding.top - padding.bottom));

		const venueWorld = latLngToMercatorWorld(venueLat, venueLng);
		const dx = Math.abs(spotWorld.x - venueWorld.x);
		const dy = Math.abs(spotWorld.y - venueWorld.y);
		const zoomX = dx > 0 ? Math.log2(availW / dx) : MAX_SPOT_DETAIL_FOCUS_ZOOM;
		const zoomY = dy > 0 ? Math.log2(availH / dy) : MAX_SPOT_DETAIL_FOCUS_ZOOM;
		// fitBounds 後の idle 縮小による2段階ズームを防ぐため、事前算出した目標ズームへ上限キャップして1回で移動する
		const targetZoom = Math.max(
			MIN_SPOT_DETAIL_FOCUS_ZOOM,
			Math.min(MAX_SPOT_DETAIL_FOCUS_ZOOM, Math.floor(Math.min(zoomX, zoomY)))
		);
		const adjustedCenter = computeMercatorOffsetCenter(
			(spotWorld.x + venueWorld.x) / 2,
			(spotWorld.y + venueWorld.y) / 2,
			targetZoom,
			padding
		);

		state.mainMap.setZoom(targetZoom);
		state.mainMap.panTo(adjustedCenter);
	}
	const MIN_SINGLE_PLACING_ZOOM = 14;

	function collectPlacingFocusCoords(plan, target) {
		const coords = [];
		const seen = new Set();
		const pushCoord = (lat, lng) => {
			const nLat = Number(lat);
			const nLng = Number(lng);
			if (!Number.isFinite(nLat) || !Number.isFinite(nLng) || !nLat || !nLng) return;
			const sig = `${nLat.toFixed(5)},${nLng.toFixed(5)}`;
			if (seen.has(sig)) return;
			seen.add(sig);
			coords.push({ lat: nLat, lng: nLng });
		};

		if (target) pushCoord(target.lat, target.lng);
		if (!plan) return coords;

		const numbering = buildShioriNumberedPinEntries(plan, { showAllDays: false, activeDay: state.activeShioriDay });
		(numbering.entries || []).forEach(e => pushCoord(e.lat, e.lng));

		getUnplacedCandidatesForPlan(plan).forEach(({ it }) => {
			const info = resolveShioriItemCoords(it, resolveShioriItemSpot(it), plan);
			if (info) pushCoord(info.lat, info.lng);
		});
		getLinkedQuestionsForPlan(plan).forEach(({ answerSpots }) => {
			answerSpots.forEach(sp => {
				if (sp) pushCoord(sp.lat, sp.lng);
			});
		});

		const venue = getVenueById(plan.venue_id) || getVenueById(state.selectedVenueId);
		if (venue) pushCoord(venue.lat, venue.lng);

		return coords;
	}

	function focusMapOnSelectedCandidate(plan, selectedCandidateKey) {
		if (!state.mainMap || state.mapCollapsed) return;
		const target = resolveSelectedCandidateTarget(plan, selectedCandidateKey);
		if (!target) return;

		const centerLat = target.lat;
		const centerLng = target.lng;
		const points = collectPlacingFocusCoords(plan, target);
		const otherPoints = points.filter(
			p => Math.abs(p.lat - centerLat) > 0.00001 || Math.abs(p.lng - centerLng) > 0.00001
		);

		if (!otherPoints.length || typeof google === 'undefined' || !google.maps || !google.maps.LatLngBounds) {
			state.mainMap.setCenter({ lat: centerLat, lng: centerLng });
			if (Number(state.mainMap.getZoom() || 0) < MIN_SINGLE_PLACING_ZOOM) {
				state.mainMap.setZoom(15);
			}
			return;
		}

		// 選択中候補を中心固定したまま全地点を収めるため、点対称座標もBoundsへ含める
		const bounds = new google.maps.LatLngBounds();
		bounds.extend({ lat: centerLat, lng: centerLng });
		otherPoints.forEach(p => {
			bounds.extend({ lat: p.lat, lng: p.lng });
			const symLat = Math.max(-85, Math.min(85, 2 * centerLat - p.lat));
			const symLng = Math.max(-180, Math.min(180, 2 * centerLng - p.lng));
			bounds.extend({ lat: symLat, lng: symLng });
		});

		state.mainMap.fitBounds(bounds, PLACING_FOCUS_PADDING_PX);
		if (google.maps.event && typeof google.maps.event.addListenerOnce === 'function') {
			// fitBounds() の非同期完了後に必ず選択中ピンを中心へ固定する（ズーム上限キャップ有無にかかわらず適用）
			google.maps.event.addListenerOnce(state.mainMap, 'idle', () => {
				if (!state.mainMap) return;
				if (Number(state.mainMap.getZoom() || 0) > MAX_PLACING_FOCUS_ZOOM) {
					state.mainMap.setZoom(MAX_PLACING_FOCUS_ZOOM);
				}
				state.mainMap.setCenter({ lat: centerLat, lng: centerLng });
			});
		} else {
			state.mainMap.setCenter({ lat: centerLat, lng: centerLng });
		}
	}

	function renderPlacingDistHintHtml(item, spot, planObj, target) {
		if (!item || !target) return '';
		const itemInfo = resolveShioriItemCoords(item, spot, planObj);
		if (!itemInfo) return '';
		const meters = calcStraightDistanceMeters(itemInfo.lat, itemInfo.lng, target.lat, target.lng);
		if (meters === null || meters < 10) return '';
		const distText = formatStraightDistanceLabel(meters).replace(/^直線\s*/, '');
		const dirUrl = buildGoogleMapsDirectionsUrl(itemInfo, target, meters);
		if (!dirUrl) return '';
		return `
			<div class="ym-placing-dist-hint" data-stop-card-click="1">
				<span class="ym-placing-dist-text">選択中まで ${escapeHtml(distText)}</span>
				<a href="${escapeHtml(dirUrl)}" target="_blank" rel="noopener noreferrer" class="ym-placing-dist-link" data-stop-card-click="1" aria-label="選択中の候補までの経路をGoogleマップで確認"><span>経路</span>${EXT_LINK_SVG}</a>
			</div>
		`;
	}

	async function refreshMainMapPins(options = {}) {
		if (!state.mainMap) return;
		const preserveViewport = Boolean(options.preserveViewport);
		const seq = ++refreshPinsSeq;
		if (state.mapCollapsed || state.viewMode !== 'map') {
			// 非表示の地図ではピン差分計算・マーカー生成を保留し、表示復帰時に1回だけ同期する
			state.mainMapPinsDirty = true;
			return;
		}
		const ready = await waitForGoogleMaps();
		if (!ready || seq !== refreshPinsSeq) return;
		if (state.mapCollapsed || state.viewMode !== 'map') {
			state.mainMapPinsDirty = true;
			return;
		}

		let targetVenue = getVenueById(state.selectedVenueId);
		let spotsToPin = [];
		let isQuestionFocusMode = false;

		const isShioriDetailMapMode = state.activeTab === 'plans' && Boolean(state.activeShiori);
		const isShioriEditMapMode = isShioriDetailMapMode && isShioriEditing();
		const listPreviewPlan = (!isShioriDetailMapMode && state.activeTab === 'plans' && Number(state.mapPreviewPlanId) > 0)
			? getMapPreviewPlanById(state.mapPreviewPlanId)
			: null;
		const shioriPlanForPins = isShioriDetailMapMode ? state.activeShiori : listPreviewPlan;
		if (shioriPlanForPins) {
			isQuestionFocusMode = true;
			targetVenue = getVenueById(shioriPlanForPins.venue_id) || targetVenue;
			spotsToPin = [];
		} else if (state.activeTab === 'questions' && Number(state.expandedQuestionId) > 0) {
			const expandedQ = getQuestionById(state.expandedQuestionId);
			if (expandedQ) {
				isQuestionFocusMode = true;
				targetVenue = getVenueById(expandedQ.venue_id) || targetVenue;
				const uniqueMap = new Map();
				getAnswersForQuestion(expandedQ.id).forEach(({ spot }) => {
					uniqueMap.set(spot.id, spot);
				});
				spotsToPin = Array.from(uniqueMap.values());
			}
		} else if (state.activeTab === 'plans' && !state.activeShiori && state.expandedPublicShioriCode) {
			const myPlansAll = (state.mypageData && Array.isArray(state.mypageData.plans)) ? state.mypageData.plans : [];
			const expandedPlan = state.publicPlans.find(p => p.share_code === state.expandedPublicShioriCode)
				|| myPlansAll.find(p => p.share_code === state.expandedPublicShioriCode);
			if (expandedPlan) {
				isQuestionFocusMode = true;
				targetVenue = getVenueById(expandedPlan.venue_id) || targetVenue;
				const uniqueMap = new Map();
				(expandedPlan.items || []).forEach(it => {
					const sp = it.spot_id ? getSpotById(it.spot_id) : null;
					if (sp) uniqueMap.set(sp.id, sp);
				});
				spotsToPin = Array.from(uniqueMap.values());
			}
		}

		if (!isQuestionFocusMode) {
			spotsToPin = getFilteredSpots();
		}

		const venuesToPin = targetVenue ? [targetVenue] : state.venues;
		const desiredEntries = new Map();
		const sigParts = [];

		const shioriShowAllDays = Boolean(listPreviewPlan) || (!isShioriEditMapMode && state.shioriViewMode === 'matrix');
		const shioriNumbering = shioriPlanForPins
			? buildShioriNumberedPinEntries(shioriPlanForPins, { showAllDays: shioriShowAllDays, activeDay: state.activeShioriDay })
			: null;
		const hasNumberedVenuePin = Boolean(shioriNumbering && shioriNumbering.venueEntry);

		venuesToPin.forEach(v => {
			if (!v || !v.lat || !v.lng) return;
			// しおり連動で会場連番ピンを描画する場合は、番号なし会場ピンとの二重表示を防ぐ
			if (hasNumberedVenuePin && targetVenue && Number(v.id) === Number(targetVenue.id)) return;
			const vName = getVenueTitle(v);
			const key = `v:${v.id}`;
			const pinSig = `${Number(v.lat)}:${Number(v.lng)}:${vName}:is-venue`;
			desiredEntries.set(key, {
				type: 'venue',
				id: Number(v.id),
				lat: Number(v.lat),
				lng: Number(v.lng),
				title: vName,
				variant: 'is-venue',
				baseZ: 300,
				pinSig,
				data: v
			});
			sigParts.push(`${key}:${pinSig}`);
		});

		const shioriPinPoints = [];
		if (shioriPlanForPins && shioriNumbering) {
			const activePlan = shioriPlanForPins;
			const scheduledCoordKeys = new Set();
			shioriNumbering.entries.forEach(entry => {
				scheduledCoordKeys.add(entry.coordSig);
				shioriPinPoints.push({ lat: entry.lat, lng: entry.lng });
				const timePrefix = entry.item.custom_time ? `${entry.item.custom_time} ` : '';
				const pinTitle = `${entry.seqNum}. ${timePrefix}${entry.name}`;
				if (entry.isVenue && targetVenue) {
					const key = entry.markerKey;
					const pinSig = `${entry.lat}:${entry.lng}:${entry.seqNum}:${pinTitle}:is-shiori-venue-num`;
					desiredEntries.set(key, {
						type: 'venue',
						id: Number(targetVenue.id),
						lat: entry.lat,
						lng: entry.lng,
						title: pinTitle,
						variant: 'is-shiori-venue-num',
						badgeNum: entry.seqNum,
						baseZ: 300 + entry.seqNum,
						pinSig,
						data: targetVenue
					});
					sigParts.push(`${key}:${pinSig}`);
				} else {
					const key = entry.markerKey;
					const pinSig = `${entry.lat}:${entry.lng}:${entry.seqNum}:${pinTitle}:is-shiori-num`;
					desiredEntries.set(key, {
						type: entry.spot ? 'spot' : 'poi',
						id: entry.spot ? Number(entry.spot.id) : 0,
						lat: entry.lat,
						lng: entry.lng,
						title: pinTitle,
						variant: 'is-shiori-num',
						badgeNum: entry.seqNum,
						baseZ: 260 + entry.seqNum,
						pinSig,
						data: entry.spot || Object.assign({}, entry.item.place || {}, { place_name: entry.name })
					});
					sigParts.push(`${key}:${pinSig}`);
				}
			});
			if (isShioriEditMapMode) {
				const candCoordsSeen = new Set();
				const placingTarget = state.selectedCandidateKey
					? resolveSelectedCandidateTarget(activePlan, state.selectedCandidateKey)
					: null;
				const addCandidatePin = (sp, it) => {
					const info = resolveShioriItemCoords(it, sp, activePlan);
					if (!info) return;
					const coordSig = `${info.lat.toFixed(5)},${info.lng.toFixed(5)}`;
					const isPlacingTarget = Boolean(placingTarget && coordSig === placingTarget.coordSig);
					if ((!isPlacingTarget && scheduledCoordKeys.has(coordSig)) || candCoordsSeen.has(coordSig)) return;
					candCoordsSeen.add(coordSig);
					const key = `shiori-cand:${coordSig}`;
					const pinSig = `${info.lat}:${info.lng}:${info.name}:is-shiori-cand${isPlacingTarget ? ':placing' : ''}`;
					desiredEntries.set(key, {
						type: sp ? 'spot' : 'poi',
						id: sp ? Number(sp.id) : 0,
						lat: info.lat,
						lng: info.lng,
						title: info.name,
						variant: 'is-shiori-cand',
						baseZ: isPlacingTarget ? 950 : 190,
						isPlacingTarget,
						pinSig,
						data: sp || Object.assign({}, (it && it.place) || {}, { place_name: info.name })
					});
					sigParts.push(`${key}:${pinSig}`);
				};
				getUnplacedCandidatesForPlan(activePlan).forEach(({ it }) => addCandidatePin(resolveShioriItemSpot(it), it));
				getLinkedQuestionsForPlan(activePlan).forEach(({ answerSpots }) => {
					answerSpots.forEach(sp => addCandidatePin(sp, null));
				});
			}
		}

		const activePlanForPrivatePins = (!isShioriDetailMapMode && state.activeTab === 'plans')
			? (state.activeShiori || (state.expandedPublicShioriCode
				? (state.publicPlans.find(p => p.share_code === state.expandedPublicShioriCode)
					|| ((state.mypageData && Array.isArray(state.mypageData.plans)) ? state.mypageData.plans.find(p => p.share_code === state.expandedPublicShioriCode) : null))
				: null))
			: null;

		if (activePlanForPrivatePins && Array.isArray(activePlanForPrivatePins.items)) {
			activePlanForPrivatePins.items.forEach((it, idx) => {
				if (!it || Number(it.spot_id || 0) > 0 || !it.place) return;
				const plat = Number(it.place.lat || 0);
				const plng = Number(it.place.lng || 0);
				if (!plat || !plng) return;
				const pTitle = String(it.custom_title || '').trim() || String(it.place.place_name || 'プライベート地点');
				const key = `pp:${idx}:${plat.toFixed(5)},${plng.toFixed(5)}`;
				const pinSig = `${plat}:${plng}:${pTitle}:is-poi`;
				desiredEntries.set(key, {
					type: 'poi',
					id: 0,
					lat: plat,
					lng: plng,
					title: pTitle,
					variant: 'is-poi',
					baseZ: 180,
					pinSig,
					data: Object.assign({}, it.place, { place_name: it.place.place_name || pTitle, place_id: it.place.google_place_id || '' })
				});
				sigParts.push(`${key}:${pinSig}`);
			});
		}

		spotsToPin.forEach(s => {
			if (!s || !s.lat || !s.lng) return;
			const isBookmarked = isSpotBookmarkedOrInShiori(s.id);
			const variant = isBookmarked ? 'is-spot-bookmarked' : 'is-spot';
			const baseZ = isBookmarked ? 200 : 100;
			const key = `s:${s.id}`;
			const pinSig = `${Number(s.lat)}:${Number(s.lng)}:${s.place_name || ''}:${variant}`;
			desiredEntries.set(key, {
				type: 'spot',
				id: Number(s.id),
				lat: Number(s.lat),
				lng: Number(s.lng),
				title: s.place_name || '',
				variant,
				baseZ,
				pinSig,
				data: s
			});
			sigParts.push(`${key}:${pinSig}`);
		});

		sigParts.sort();
		const nextSignature = sigParts.join('|');

		if (state.lastPinMapInstance === state.mainMap && state.lastPinSignature === nextSignature) {
			if (!preserveViewport && targetVenue && targetVenue.lat && isQuestionFocusMode) {
				state.mainMap.panTo({ lat: Number(targetVenue.lat), lng: Number(targetVenue.lng) });
			}
			syncSelectedMapPinUi();
			return;
		}

		const AdvancedMarkerElement = cachedAdvancedMarkerClass
			|| (await google.maps.importLibrary('marker')).AdvancedMarkerElement;
		cachedAdvancedMarkerClass = AdvancedMarkerElement;
		if (seq !== refreshPinsSeq) return;
		const collisionBehavior = getMarkerCollisionBehavior();

		state.expandedClusterId = null;
		state.expandedClusterSelectedKey = '';
		state.expandedClusterMembers = [];
		renderClusterListPanel([], false);
		clearMainClusterMarkers();

		if (state.lastPinMapInstance !== state.mainMap) {
			state.mainMarkersMap.forEach(m => {
				m.map = null;
			});
			state.mainMarkersMap.clear();
		}

		state.mainMarkersMap.forEach((marker, key) => {
			const next = desiredEntries.get(key);
			if (!next || marker._ymPinSig !== next.pinSig) {
				marker.map = null;
				state.mainMarkersMap.delete(key);
			}
		});

		desiredEntries.forEach((entry, key) => {
			if (state.mainMarkersMap.has(key)) return;
			const onClick = entry.type === 'venue'
				? () => {
					const freshVenue = getVenueById(entry.id) || entry.data;
					state.mainMap.panTo({ lat: entry.lat, lng: entry.lng });
					if (state.mainMap.getZoom() < 14) {
						state.mainMap.setZoom(15);
					}
					showMainVenueDrawer(freshVenue);
				}
				: () => {
					const freshSpot = getSpotById(entry.id) || entry.data;
					showMainSpotDrawer(freshSpot);
				};

			const pinContent = (entry.variant === 'is-shiori-num' || entry.variant === 'is-shiori-venue-num' || entry.variant === 'is-shiori-cand')
				? createShioriEditPinEl(entry.variant, entry.badgeNum, entry.title)
				: createAdvMarkerPin(entry.variant, entry.title, null);
			if (entry.isPlacingTarget) {
				pinContent.classList.add('is-placing-target');
			}
			const marker = new AdvancedMarkerElement({
				position: { lat: entry.lat, lng: entry.lng },
				map: state.mainMap,
				title: entry.title,
				zIndex: entry.baseZ,
				collisionBehavior,
				gmpClickable: true,
				content: pinContent
			});
			marker._ymPinType = entry.type;
			marker._ymPinId = entry.id;
			marker._ymMarkerKey = key;
			marker._ymVariant = entry.variant;
			marker._ymTitle = entry.title;
			marker._ymData = entry.data;
			marker._ymOnClick = onClick;
			marker._ymBadgeNum = Number(entry.badgeNum || 0);
			marker._ymBaseZIndex = entry.baseZ;
			marker._ymIsPlacingTarget = Boolean(entry.isPlacingTarget);
			marker._ymPinSig = entry.pinSig;
			marker._ymOrigLat = entry.lat;
			marker._ymOrigLng = entry.lng;
			marker.addListener('gmp-click', onClick);
			state.mainMarkersMap.set(key, marker);
		});

		state.mainMarkers = Array.from(state.mainMarkersMap.values());
		state.lastPinSignature = nextSignature;
		state.lastPinMapInstance = state.mainMap;

		if (preserveViewport) {
			// 折りたたみ中に保留した分の同期時は、従来どおり表示範囲を動かさない
		} else if (isShioriEditMapMode && !state.mapCollapsed && state.selectedCandidateKey && resolveSelectedCandidateTarget(shioriPlanForPins, state.selectedCandidateKey)) {
			// 配置待機中はしおり全体 fitBounds() で上書きせず、選択中候補の中央固定＋対称ズームを最終状態として適用する
			focusMapOnSelectedCandidate(shioriPlanForPins, state.selectedCandidateKey);
		} else if (shioriPlanForPins && !state.mapCollapsed && shioriPinPoints.length > 0 && window.google && window.google.maps) {
			if (shioriPinPoints.length >= 2) {
				const bounds = new window.google.maps.LatLngBounds();
				shioriPinPoints.forEach(pt => bounds.extend(pt));
				if (targetVenue && targetVenue.lat && targetVenue.lng) {
					bounds.extend({ lat: Number(targetVenue.lat), lng: Number(targetVenue.lng) });
				}
				state.mainMap.fitBounds(bounds, 48);
			} else {
				state.mainMap.panTo(shioriPinPoints[0]);
			}
		} else if (targetVenue && targetVenue.lat && isQuestionFocusMode) {
			state.mainMap.panTo({ lat: Number(targetVenue.lat), lng: Number(targetVenue.lng) });
		}
		applyMainMapPinClustering();
	}

	function getFilteredSpots() {
		const qText = state.searchQuery.trim().toLowerCase();
		const picksIdSet = state.picksSpotIds.length > 0 ? new Set(state.picksSpotIds.map(Number)) : null;
		return state.spots.filter(s => {
			if (picksIdSet && !picksIdSet.has(Number(s.id))) return false;
			if (state.selectedVenueId > 0 && Number(s.venue_id) !== Number(state.selectedVenueId)) return false;
			if (state.selectedCategory !== 'all') {
				const cats = Array.isArray(s.categories) && s.categories.length ? s.categories.map(normalizeCatKey) : [normalizeCatKey(s.category)];
				if (!cats.includes(state.selectedCategory)) return false;
			}
			if (state.selectedTimeSlot !== 'all' && s.time_slot !== state.selectedTimeSlot && s.time_slot !== 'anytime') return false;
			if (state.onlyOpenNow && !isSpotOpenNow(s)) return false;
			if (state.onlyLiveDayOpen && !isSpotOpenOnLiveDay(s)) return false;
			if (qText) {
				const v = getVenueById(s.venue_id);
				const reportsText = (s.reports || []).map(r => `${r.comment || ''} ${r.nickname || ''}`).join(' ');
				const tagsText = (s.tags || []).map(t => TAG_LABELS[t] || t).join(' ');
				const haystack = `${s.place_name || ''} ${s.comment || ''} ${s.nickname || ''} ${getVenueTitle(v)} ${tagsText} ${reportsText}`.toLowerCase();
				if (!haystack.includes(qText)) return false;
			}
			return true;
		});
	}

	function getFilteredQuestions() {
		const qText = state.searchQuery.trim().toLowerCase();
		return state.questions.filter(q => {
			if (state.selectedVenueId > 0 && Number(q.venue_id) !== Number(state.selectedVenueId)) return false;
			if (state.onlyMyQuestions && !isMyQuestion(q)) return false;
			if (state.selectedCategory !== 'all' && normalizeCatKey(q.category) !== state.selectedCategory) return false;
			if (state.selectedTimeSlot !== 'all' && q.time_slot !== state.selectedTimeSlot && q.time_slot !== 'anytime') return false;
			if (qText) {
				const v = getVenueById(q.venue_id);
				const condTags = buildQuestionConditionTags(q).join(' ');
				const answersText = getAnswersForQuestion(q.id)
					.map(({ spot, report }) => `${spot.place_name} ${spot.comment || ''} ${report.comment || ''} ${report.nickname || ''}`)
					.join(' ');
				const haystack = `${q.title || ''} ${q.body || ''} ${q.nickname || ''} ${getVenueTitle(v)} ${condTags} ${answersText}`.toLowerCase();
				if (!haystack.includes(qText)) return false;
			}
			return true;
		});
	}

	let answersIndexCache = null;

	// 全スポット×全レポの走査を質問ごと（ソート比較関数内を含む）に繰り返さないよう、同期処理1回分だけ索引を共有する
	function getAnswersIndex() {
		if (answersIndexCache && answersIndexCache.spotsRef === state.spots && answersIndexCache.spotsLength === state.spots.length) {
			return answersIndexCache.index;
		}
		const index = new Map();
		const getBucket = qid => {
			let bucket = index.get(qid);
			if (!bucket) {
				bucket = { results: [], seenSpotIds: new Set() };
				index.set(qid, bucket);
			}
			return bucket;
		};
		state.spots.forEach(spot => {
			const reports = Array.isArray(spot.reports) ? spot.reports : [];
			const matchedQids = new Set();
			reports.forEach(rep => {
				const qid = Number(rep && rep.question_id);
				if (!(qid > 0)) return;
				matchedQids.add(qid);
				const bucket = getBucket(qid);
				bucket.seenSpotIds.add(Number(spot.id));
				bucket.results.push({ spot, report: rep });
			});
			const extraQid = spot.extra ? Number(spot.extra.question_id) : 0;
			if (extraQid > 0 && !matchedQids.has(extraQid)) {
				const bucket = getBucket(extraQid);
				if (bucket.seenSpotIds.has(Number(spot.id))) return;
				bucket.seenSpotIds.add(Number(spot.id));
				bucket.results.push({
					spot,
					report: {
						id: 0,
						spot_id: spot.id,
						question_id: extraQid,
						nickname: spot.nickname || '名無しの遠征民',
						comment: spot.comment || ''
					}
				});
			}
		});
		answersIndexCache = { spotsRef: state.spots, spotsLength: state.spots.length, index };
		// レポ追加等の状態変更は後続タスクで行われるため、現在の同期処理が終わった時点で索引を破棄する
		Promise.resolve().then(() => {
			answersIndexCache = null;
		});
		return index;
	}

	function getAnswersForQuestion(questionId) {
		const qid = Number(questionId || 0);
		if (qid <= 0) return [];
		const bucket = getAnswersIndex().get(qid);
		return bucket ? bucket.results.slice() : [];
	}

	function syncTabButtons() {
		clearLightGuide();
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

	function buildQuestionConditionTags(q) {
		const cat = getCategoryObj(q.category);
		const timeObj = getTimeSlotLabel(q.time_slot);
		return [
			cat.shortLabel,
			timeObj.shortLabel,
			PARTY_LABELS[q.party_size] || '',
			TRANSPORT_LABELS[q.transport] || '',
			...(q.extra && Array.isArray(q.extra.tags) ? q.extra.tags.map(t => TAG_LABELS[t] || t) : [])
		].filter(Boolean);
	}

	function getRelatedQuestionsForQuestion(q) {
		if (!q || !Number(q.venue_id)) return [];
		const qId = Number(q.id);
		const qVenueId = Number(q.venue_id);
		const qCat = normalizeCatKey(q.category);
		const qHasValidCat = Boolean(qCat && qCat !== 'all' && qCat !== 'other');
		const qHasLocal = qCat === 'local_food' || Boolean(q.extra && q.extra.also_local_food);
		if (!qHasValidCat && !qHasLocal) return [];

		const list = (state.questions || []).filter(other => {
			if (!other || Number(other.id) === qId) return false;
			if (Number(other.venue_id) !== qVenueId) return false;
			const oCat = normalizeCatKey(other.category);
			const oHasLocal = oCat === 'local_food' || Boolean(other.extra && other.extra.also_local_food);
			const catMatch = qHasValidCat && oCat === qCat;
			const localMatch = qHasLocal && oHasLocal;
			return catMatch || localMatch;
		});

		list.sort((a, b) => {
			const diff = getAnswersForQuestion(b.id).length - getAnswersForQuestion(a.id).length;
			if (diff !== 0) return diff;
			return Number(b.id) - Number(a.id);
		});
		return list.slice(0, 3);
	}

	function renderQuestionAccordionHtml(q, { hideCloseButton = false } = {}) {
		const answers = getAnswersForQuestion(q.id);
		const canManage = !hideCloseButton && isStrictQuestionOwner(q);
		const isClosed = Number(q.is_closed) === 1;

		const statusBtnHtml = canManage
			? (isClosed
				? `<button type="button" class="ym-btn-secondary" data-toggle-close-q="${q.id}" data-reopen="1">再開する</button>`
				: `<button type="button" class="ym-btn-secondary" data-toggle-close-q="${q.id}" data-reopen="0">解決済みに</button>`)
			: '';

		const replyArrowSvg = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>';
		const answersHtml = answers.length
			? `<div class="ym-answer-list">${answers.map(({ spot, report }) => {
				const sCat = getCategoryObj(spot.category);
				const photoUrl = getSpotPhotoUrl(spot);
				const mapUrl = buildGoogleMapsPlaceUrl(spot.place_name, spot.google_place_id);
				const isLiked = state.likedSpotIds.has(Number(spot.id));
				const isBookmarked = isSpotBookmarkedOrInShiori(spot.id);
				const catAccent = getCategoryAccentKey(spot.category);
				return `
					<div class="ym-answer-item" data-focus-spot-card="${spot.id}" data-cat-accent="${catAccent}">
						<div class="ym-answer-reply-meta">
							${replyArrowSvg}
							<span>${escapeHtml(report.nickname || '名無しの遠征民')} さんの回答</span>
							${sCat.shortLabel ? `<span>・${escapeHtml(sCat.shortLabel)}</span>` : ''}
						</div>
						<div class="ym-spot-card-layout">
							<div class="ym-spot-card-main">
								<div class="ym-title-rating-row" style="margin-bottom:3px;">
									<strong class="ym-answer-spot-name ym-cat-accent-title" data-cat-accent="${catAccent}">${escapeHtml(spot.place_name)}</strong>
									${renderRatingHtml(spot)}
								</div>
								${renderBusinessHoursHtml(spot, false)}
								${report.comment ? `<p class="ym-card-body">${escapeHtml(report.comment)}</p>` : ''}
							</div>
							${photoUrl ? `<div class="ym-spot-card-side"><div class="ym-spot-thumb-wrap"><img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(spot.place_name)}" class="ym-spot-thumb-img" loading="lazy">${getSpotUserPhotos(spot).length > 1 ? `<span class="ym-spot-photo-count">${getSpotUserPhotos(spot).length}枚</span>` : ''}</div></div>` : ''}
						</div>
						${renderSpotPhotoGalleryHtml(spot)}
						<div class="ym-spot-bottom-actions">
							<div class="ym-spot-flat-actions">
								<button type="button" class="ym-flat-action-btn" data-focus-spot="${spot.id}" title="地図で見る" aria-label="地図で見る" style="-webkit-tap-highlight-color:transparent;">${MAP_LINK_SVG}</button>
								<button type="button" class="ym-flat-action-btn ${isLiked ? 'is-active' : ''}" data-like-spot="${spot.id}" aria-label="いいね" style="-webkit-tap-highlight-color:transparent;">${isLiked ? HEART_FILLED_SVG : HEART_OUTLINE_SVG} <span>${spot.likes_count || 0}</span></button>
								<button type="button" class="ym-flat-action-btn ${isBookmarked ? 'is-active' : ''}" data-toggle-bookmark-spot="${spot.id}" aria-label="しおり保存" style="-webkit-tap-highlight-color:transparent;">${isBookmarked ? BOOKMARK_FILLED_SVG : BOOKMARK_OUTLINE_SVG}</button>
								<button type="button" class="ym-flat-action-btn" data-share-spot="${spot.id}" aria-label="スポットを共有" style="-webkit-tap-highlight-color:transparent;">${SHARE_SVG}</button>
							</div>
							<details class="ym-more-menu" data-stop-card-click="1">
								<summary aria-label="その他の操作">⋯</summary>
								<div class="ym-more-dropdown">
									<a href="${mapUrl}" target="_blank" rel="noopener noreferrer" class="ym-more-item">Googleマップで開く ↗</a>
									${!isOwnRegisteredSpot(spot.id) ? `<button type="button" class="ym-more-item" data-open-report-spot="${spot.id}" data-open-report-q="${q.id}">＋ レポを追記</button>` : ''}
									<button type="button" class="ym-more-item is-muted" data-abuse-type="spot" data-abuse-id="${spot.id}">通報する</button>
								</div>
							</details>
						</div>
					</div>
				`;
			}).join('')}</div>`
			: '<p style="font-size:12.5px; color:var(--ym-color-text-muted); margin:0 0 8px;">まだ回答店舗はありません。最初の助っ人になりませんか？</p>';

		const relatedQs = !hideCloseButton ? getRelatedQuestionsForQuestion(q) : [];
		const relatedHtml = relatedQs.length
			? `
				<div class="ym-q-related-section">
					<div class="ym-q-related-head">同じジャンルの関連募集</div>
					${relatedQs.map(other => {
						const ansCount = getAnswersForQuestion(other.id).length;
						return `
							<button type="button" class="ym-q-related-link" data-jump-related-question="${other.id}">
								<span class="ym-q-related-title">${escapeHtml(other.title)}</span>
								<span class="ym-q-related-meta">回答${ansCount}件</span>
								<span class="ym-q-related-arrow" aria-hidden="true">→</span>
							</button>
						`;
					}).join('')}
				</div>
			`
			: '';

		return `
			<div class="ym-q-accordion-panel">
				<div class="ym-q-accordion-head">
					<strong style="font-size:13px;">回答店舗（${answers.length}件）</strong>
					<div style="display:flex; gap:6px; flex-wrap:wrap;">
						${statusBtnHtml}
					</div>
				</div>
				${answersHtml}
				${relatedHtml}
			</div>
		`;
	}

	function buildQuestionsListHtml() {
		const statusFilter = state.questionStatusFilter || 'all';
		const list = getFilteredQuestions().filter(q => {
			if (statusFilter === 'all') return true;
			const isClosed = Number(q.is_closed) === 1 || isQuestionDeadlinePassed(q);
			return statusFilter === 'closed' ? isClosed : !isClosed;
		}).slice().sort((a, b) => {
			const mode = state.sortBy.questions;
			const ansA = getAnswersForQuestion(a.id).length;
			const ansB = getAnswersForQuestion(b.id).length;
			if (mode === 'few_answers') return ansA - ansB;
			if (mode === 'many_answers') return ansB - ansA;
			if (mode === 'newest') return b.id - a.id;
			if (a.is_closed !== b.is_closed) return a.is_closed - b.is_closed;
			if (a.is_urgent !== b.is_urgent) return a.is_urgent - b.is_urgent;
			return b.id - a.id;
		});

		const queryTrim = state.searchQuery.trim();

		const cardsHtml = list.length
			? list.map(q => {
				const v = getVenueById(q.venue_id);
				const answers = getAnswersForQuestion(q.id);
				const isExpanded = Number(state.expandedQuestionId) === Number(q.id);
				const isDeadlinePassed = !q.is_closed && isQuestionDeadlinePassed(q);
				const isEffectivelyClosed = Boolean(q.is_closed || isDeadlinePassed);
				const statusBadge = q.is_closed
					? '<span class="ym-q-status-flat is-closed"><span class="ym-q-status-dot" aria-hidden="true"></span>解決済</span>'
					: (isDeadlinePassed
						? '<span class="ym-q-status-flat is-closed"><span class="ym-q-status-dot" aria-hidden="true"></span>受付終了</span>'
						: (q.is_urgent
							? '<span class="ym-q-status-flat is-urgent"><span class="ym-q-status-dot" aria-hidden="true"></span>当日急募</span>'
							: '<span class="ym-q-status-flat is-open"><span class="ym-q-status-dot" aria-hidden="true"></span>募集中</span>'));

				const normQCat = normalizeCatKey(q.category);
				const qCatLabels = [];
				if (normQCat && normQCat !== 'other' && normQCat !== 'all' && CATEGORIES[normQCat]) {
					qCatLabels.push(CATEGORIES[normQCat].shortLabel || CATEGORIES[normQCat].label);
				}
				if (q.extra && q.extra.also_local_food && normQCat !== 'local_food') {
					qCatLabels.push('名物・ご当地');
				}
				const timeObj = getTimeSlotLabel(q.time_slot);
				const topMetaLabels = [
					...qCatLabels,
					timeObj ? timeObj.shortLabel : '',
					PARTY_LABELS[q.party_size] || '',
					TRANSPORT_LABELS[q.transport] || ''
				].filter(Boolean);
				const topCatHtml = topMetaLabels.map(lbl => `<span class="ym-q-top-cat">${escapeHtml(lbl)}</span>`).join('');
				const extraTags = (q.extra && Array.isArray(q.extra.tags)) ? q.extra.tags.map(t => TAG_LABELS[t] || t).filter(Boolean) : [];

				const returnBarHtml = (state.returnToSpotContext && Number(state.returnToSpotContext.questionId) === Number(q.id))
					? `<button type="button" class="ym-return-spot-bar" data-return-to-spot="${Number(state.returnToSpotContext.spotId)}">← ${escapeHtml(state.returnToSpotContext.spotName)} に戻る</button>`
					: '';

				return `
					<article class="ym-card ym-question-card ${isExpanded ? 'is-expanded' : ''}" data-open-question="${q.id}">
						${returnBarHtml}
						<div class="ym-card-top">
							<div class="ym-badge-row">
								${statusBadge}
								${topCatHtml}
								${(v && Number(state.selectedVenueId) === 0) ? `<span class="ym-venue-badge">${escapeHtml(getVenueTitle(v))}</span>` : ''}
							</div>
							<span style="font-size:11.5px; font-weight:700; color:var(--ym-color-text); flex-shrink:0;">回答 ${answers.length}件 ${isExpanded ? '▲' : '▼'}</span>
						</div>
						<h3 class="ym-card-title ym-cat-accent-title" data-cat-accent="${getCategoryAccentKey(q.category)}">${escapeHtml(q.title)}</h3>
						<div class="ym-card-meta ym-q-author-row">
							<span class="ym-comment-label">投稿・${escapeHtml(q.nickname || '名無しの遠征民')}</span>
							<span>${isExpanded ? 'タップで閉じる' : 'タップで回答＆地図'}</span>
						</div>
						${q.body ? `<p class="ym-card-body">${escapeHtml(q.body)}</p>` : ''}
						${extraTags.length ? `<div class="ym-static-tags-wrap">${extraTags.map(t => `<span class="ym-static-tag">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
						<div class="ym-card-actions">
							${!isEffectivelyClosed
								? `<button type="button" class="ym-flat-action-btn ym-answer-action-btn" data-answer-question="${q.id}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span>回答する</span></button>`
								: '<span style="font-size:11.5px; color:var(--ym-color-text-muted);">回答受付は終了しました</span>'}
							<button type="button" class="ym-flat-action-btn ${isQuestionHelpful(q.id) ? 'is-active' : ''}" style="min-width:36px; min-height:36px; justify-content:center; -webkit-tap-highlight-color:transparent;" data-helpful-question="${q.id}" aria-label="参考になった" title="参考になった" aria-pressed="${isQuestionHelpful(q.id) ? 'true' : 'false'}"><svg viewBox="0 0 24 24" width="18" height="18" fill="${isQuestionHelpful(q.id) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg> <span>${Number(q.helpful_count || 0)}</span></button>
							<button type="button" class="ym-flat-action-btn ${isQuestionSaved(q.id) ? 'is-active' : ''}" style="min-width:36px; min-height:36px; justify-content:center; -webkit-tap-highlight-color:transparent;" data-save-question="${q.id}" aria-label="${isQuestionSaved(q.id) ? '保存解除' : '募集を保存'}" title="${isQuestionSaved(q.id) ? '保存解除' : '募集を保存'}">${isQuestionSaved(q.id) ? BOOKMARK_FILLED_SVG : BOOKMARK_OUTLINE_SVG}</button>
							<details class="ym-more-menu" data-stop-card-click="1">
								<summary aria-label="その他の操作">⋯</summary>
								<div class="ym-more-dropdown">
									<button type="button" class="ym-more-item" data-share-question="${q.id}">Xで共有</button>
									<button type="button" class="ym-more-item is-muted" data-abuse-type="question" data-abuse-id="${q.id}">通報する</button>
								</div>
							</details>
						</div>
						${isExpanded ? renderQuestionAccordionHtml(q) : ''}
					</article>
				`;
			}).join('')
			: `
				<div class="ym-card" style="text-align:center; color:var(--ym-color-text-muted); padding:18px 12px;">
					<p style="margin:0 0 10px;">一致するお助け募集はまだありません。</p>
					${queryTrim ? `<button type="button" class="ym-btn-primary" data-create-q-with-query="${escapeHtml(queryTrim)}">＋「${escapeHtml(queryTrim)}」で募集する</button>` : ''}
				</div>
			`;

		const hasMyQuestions = state.questions.some(q => {
			if (state.selectedVenueId > 0 && Number(q.venue_id) !== Number(state.selectedVenueId)) return false;
			return isMyQuestion(q);
		});
		const showMyToggle = hasMyQuestions || state.onlyMyQuestions;

		return `
			<div class="ym-toolbar-row ym-q-toolbar-row">
				<span class="ym-count-label ym-count-with-help">${list.length}件 ${buildMiniHelpBtn('questions')}</span>
				<div class="ym-q-toolbar-controls">
					${showMyToggle ? `<button type="button" id="ym-toggle-my-questions-btn" class="ym-btn-secondary ym-toggle-btn ${state.onlyMyQuestions ? 'is-active' : ''}" aria-pressed="${state.onlyMyQuestions ? 'true' : 'false'}">自分の募集</button>` : ''}
					<select id="ym-filter-q-status" class="ym-sort-select" aria-label="募集状況">
						<option value="all" ${(state.questionStatusFilter || 'all') === 'all' ? 'selected' : ''}>すべて</option>
						<option value="open" ${state.questionStatusFilter === 'open' ? 'selected' : ''}>募集中</option>
						<option value="closed" ${state.questionStatusFilter === 'closed' ? 'selected' : ''}>解決済み</option>
					</select>
					<select id="ym-sort-questions" class="ym-sort-select" aria-label="並び替え">
						<option value="recommended" ${state.sortBy.questions === 'recommended' ? 'selected' : ''}>急募・おすすめ順</option>
						<option value="few_answers" ${state.sortBy.questions === 'few_answers' ? 'selected' : ''}>回答が少ない順</option>
						<option value="many_answers" ${state.sortBy.questions === 'many_answers' ? 'selected' : ''}>回答が多い順</option>
						<option value="newest" ${state.sortBy.questions === 'newest' ? 'selected' : ''}>新着順</option>
					</select>
				</div>
			</div>
			${cardsHtml}
		`;
	}

	function renderQuestionsTab(panel) {
		panel.innerHTML = `<div id="ym-q-list-container">${buildQuestionsListHtml()}</div>`;
	}

	function renderHelperSelectedPlaceCard(placeData, statusLabel = '選択中の地点') {
		const cardEl = document.getElementById('ym-helper-place-card');
		if (!cardEl) return;
		if (!placeData) {
			cardEl.classList.remove('open');
			cardEl.innerHTML = '';
			return;
		}
		cardEl.innerHTML = `
			<div style="font-size:10.5px; font-weight:700; color:var(--ym-color-text); margin-bottom:2px;">[${escapeHtml(statusLabel)}]</div>
			<div class="ym-title-rating-row" style="margin-bottom:2px;">
				<span style="font-size:13.5px; font-weight:700; color:var(--ym-color-text);">${escapeHtml(placeData.place_name || '（下の検索欄に店名を入力してください）')}</span>
				${renderRatingHtml(placeData)}
			</div>
			${renderBusinessHoursHtml(placeData, true)}
		`;
		cardEl.classList.add('open');
	}

	function filterCandidateSpotsForQuestion(spots, question, venue) {
		const list = Array.isArray(spots) ? spots : [];
		const vid = venue ? Number(venue.id || 0) : Number((question && question.venue_id) || 0);
		const normQCat = question ? normalizeCatKey(question.category) : '';
		const useCatFilter = Boolean(normQCat && normQCat !== 'all' && normQCat !== 'other');
		const qSlot = question ? String(question.time_slot || '').trim() : '';
		const useSlotFilter = Boolean(qSlot && qSlot !== 'all' && qSlot !== 'anytime');

		return list.filter(s => {
			if (!s) return false;
			if (vid > 0 && Number(s.venue_id) !== vid) return false;
			if (useCatFilter) {
				const sCat = normalizeCatKey(s.category);
				const alsoLocal = Boolean(s.extra && (s.extra.also_local_food || (Array.isArray(s.extra.categories) && s.extra.categories.includes('local_food'))));
				const catMatch = (sCat === normQCat) || (normQCat === 'local_food' && alsoLocal);
				if (!catMatch) return false;
			}
			if (useSlotFilter) {
				const sSlot = String(s.time_slot || '').trim();
				const slotMatch = (!sSlot || sSlot === 'anytime' || sSlot === qSlot);
				if (!slotMatch) return false;
			}
			return true;
		});
	}

	function syncHelperCategoryButtons() {
		const grid = document.getElementById('ym-helper-cat-grid');
		if (!grid) return;
		const locked = state.helperLockedCategory || '';
		const lockedLocal = Boolean(state.helperLockedLocalFood);
		grid.querySelectorAll('.ym-push-btn').forEach(btn => {
			const val = btn.dataset.val;
			btn.classList.remove('selected', 'is-locked');
			btn.disabled = false;
			btn.setAttribute('aria-disabled', 'false');

			if (val === 'local_food') {
				if (lockedLocal) {
					btn.classList.add('selected', 'is-locked');
					btn.disabled = true;
					btn.setAttribute('aria-disabled', 'true');
				} else if (state.helperLocalFoodSelected) {
					btn.classList.add('selected');
				}
				return;
			}

			if (locked && locked !== 'local_food') {
				// パターン1・3: 主ジャンル指定あり → 指定ジャンル固定、他ジャンルは選択不可
				if (val === locked) {
					btn.classList.add('selected', 'is-locked');
					btn.disabled = true;
					btn.setAttribute('aria-disabled', 'true');
				} else {
					btn.disabled = true;
					btn.setAttribute('aria-disabled', 'true');
				}
			} else if (locked === 'local_food') {
				// パターン2: local_food のみ固定 → 他ジャンルは単一選択可
				if (state.helperExtraCategory && val === state.helperExtraCategory) {
					btn.classList.add('selected');
				}
			} else {
				// パターン4: ロックなし → 全ジャンル選択可（初期 ramen）
				if (state.helperExtraCategory) {
					if (val === state.helperExtraCategory) btn.classList.add('selected');
				} else if (val === 'ramen') {
					btn.classList.add('selected');
				}
			}
		});
	}

	function renderHelperPinStripAndSummary(q, v) {
		const existingAnswers = getAnswersForQuestion(q.id).map(a => a.spot);
		const existingAnswerIds = new Set(existingAnswers.map(s => Number(s.id)));
		const venueSpots = state.helperFilterEnabled
			? filterCandidateSpotsForQuestion(state.spots, q, v)
			: state.spots.filter(s => !v || Number(s.venue_id) === Number(v.id));

		const candidateMap = new Map();
		existingAnswers.forEach(s => candidateMap.set(s.id, s));
		venueSpots.forEach(s => candidateMap.set(s.id, s));
		const pinCandidates = Array.from(candidateMap.values()).slice(0, 15);

		const stripEl = document.getElementById('ym-helper-pin-strip');
		if (!stripEl) return pinCandidates;

		let filterBarEl = document.getElementById('ym-helper-filter-bar');
		if (!filterBarEl && stripEl.parentNode) {
			filterBarEl = document.createElement('div');
			filterBarEl.id = 'ym-helper-filter-bar';
			filterBarEl.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px; font-size:11.5px; color:var(--ym-color-text-muted);';
			stripEl.parentNode.insertBefore(filterBarEl, stripEl);
		}
		if (filterBarEl) {
			const condParts = [];
			const normCat = normalizeCatKey(q.category);
			if (normCat && normCat !== 'all' && normCat !== 'other' && CATEGORIES[normCat]) {
				condParts.push(CATEGORIES[normCat].label || CATEGORIES[normCat].shortLabel);
			}
			const qSlot = String(q.time_slot || '').trim();
			if (qSlot && qSlot !== 'all' && qSlot !== 'anytime' && TIME_SLOTS[qSlot]) {
				condParts.push(TIME_SLOTS[qSlot].label || TIME_SLOTS[qSlot].shortLabel);
			}
			const summaryText = state.helperFilterEnabled && condParts.length
				? `募集条件（${condParts.join(' / ')}）で絞り込み中：${pinCandidates.length}件`
				: `この会場の登録済みスポット全表示：${pinCandidates.length}件`;
			const toggleLabel = state.helperFilterEnabled ? '条件を外して全表示' : '条件で絞り込む';
			filterBarEl.innerHTML = `
				<span>${escapeHtml(summaryText)}</span>
				${condParts.length ? `<button type="button" class="ym-btn-secondary" style="padding:2px 8px; font-size:11px;" id="ym-helper-filter-toggle-btn">${toggleLabel}</button>` : ''}
			`;
			const tBtn = document.getElementById('ym-helper-filter-toggle-btn');
			if (tBtn) {
				tBtn.onclick = () => {
					state.helperFilterEnabled = !state.helperFilterEnabled;
					const nextPins = renderHelperPinStripAndSummary(q, v);
					refreshHelperMapSpotPins(v, nextPins);
				};
			}
		}

		stripEl.innerHTML = pinCandidates.length
			? pinCandidates.map(s => {
				const isAns = existingAnswerIds.has(Number(s.id));
				return `<button type="button" class="ym-helper-pin-chip ${isAns ? 'is-existing-answer' : ''}" data-pick-existing-spot="${s.id}">${isAns ? '[回答済] ' : ''}${escapeHtml(s.place_name)}</button>`;
			}).join('')
			: '<span style="font-size:11px; color:var(--ym-color-text-muted);">募集条件に合う登録済みスポットはまだありません。上の検索バーまたは地図タップから選択できます。</span>';

		return pinCandidates;
	}

	async function refreshHelperMapSpotPins(venue, pinCandidates) {
		if (!state.helperMap) return;
		const ready = await waitForGoogleMaps(3000);
		if (!ready) return;
		const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
		state.helperMarkers.forEach(m => { m.map = null; });
		state.helperMarkers = [];
		if (venue && venue.lat) {
			state.helperMarkers.push(new AdvancedMarkerElement({
				position: { lat: Number(venue.lat), lng: Number(venue.lng) },
				map: state.helperMap,
				title: getVenueTitle(venue),
				zIndex: 300,
				collisionBehavior: getMarkerCollisionBehavior(),
				content: createAdvMarkerPin('is-venue', getVenueTitle(venue))
			}));
		}
		(pinCandidates || []).forEach(sp => {
			if (!sp || !sp.lat || !sp.lng) return;
			const marker = new AdvancedMarkerElement({
				position: { lat: Number(sp.lat), lng: Number(sp.lng) },
				map: state.helperMap,
				title: sp.place_name,
				zIndex: 120,
				collisionBehavior: getMarkerCollisionBehavior(),
				content: createAdvMarkerPin('is-spot', sp.place_name)
			});
			marker.addListener('click', () => selectExistingSpotForHelper(sp));
			state.helperMarkers.push(marker);
		});
	}

	function openHelperAnswerModal(questionId) {
		const q = getQuestionById(questionId);
		if (!q) return;
		state.helperQuestionId = q.id;
		state.helperSelectedPlace = null;
		state.helperFilterEnabled = true;
		const normCat = normalizeCatKey(q.category);
		const qAlsoLocal = Boolean(q.extra && q.extra.also_local_food);
		state.helperLockedCategory = (normCat && normCat !== 'all' && normCat !== 'other') ? normCat : '';
		state.helperLockedLocalFood = (normCat === 'local_food' || qAlsoLocal);
		state.helperLocalFoodSelected = state.helperLockedLocalFood;
		state.helperExtraCategory = '';

		const v = getVenueById(q.venue_id) || getVenueById(state.selectedVenueId) || state.venues[0];
		const conditionTags = [
			v ? `会場: ${getVenueTitle(v)}` : '',
			...buildQuestionConditionTags(q)
		].filter(Boolean);

		const summaryEl = document.getElementById('ym-helper-q-summary');
		const extraLocalTag = (q.extra && q.extra.also_local_food && normCat !== 'local_food') ? ['名物・ご当地'] : [];
		const allCondTags = [...conditionTags, ...extraLocalTag];
		summaryEl.innerHTML = `
			<div class="ym-helper-conditions-box" style="margin-top:0; margin-bottom:6px;">
				${allCondTags.map(t => `<span class="ym-static-tag">${escapeHtml(t)}</span>`).join('')}
			</div>
			<p class="ym-helper-q-summary-title">募集: ${escapeHtml(q.title)}</p>
			${q.body ? `<p class="ym-helper-q-summary-body">${escapeHtml(q.body)}</p>` : ''}
		`;

		document.getElementById('ym-helper-form').reset();
		syncHelperCategoryButtons();
		renderHelperSelectedPlaceCard(null);

		const acList = document.getElementById('ym-helper-autocomplete-list');
		if (acList) {
			acList.innerHTML = '';
			acList.classList.remove('open');
		}
		if (state.auth && state.auth.user) {
			document.getElementById('ym-helper-nickname').value = state.auth.user.display_name || state.auth.user.username;
		}

		const pinCandidates = renderHelperPinStripAndSummary(q, v);

		document.getElementById('ym-helper-modal').classList.add('open');
		setTimeout(() => initHelperGoogleMap(v, pinCandidates), 60);
	}

	async function setHelperSelectionMarker(lat, lng, title) {
		if (!state.helperMap || !lat || !lng) return;
		const ready = await waitForGoogleMaps(3000);
		if (!ready) return;
		const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
		if (state.helperSelectionMarker) {
			state.helperSelectionMarker.map = null;
		}
		state.helperSelectionMarker = new AdvancedMarkerElement({
			position: { lat: Number(lat), lng: Number(lng) },
			map: state.helperMap,
			title: title || '選択中の地点',
			collisionBehavior: getMarkerCollisionBehavior(),
			content: createAdvMarkerPin('is-poi-temp', title || '選択中の地点')
		});
		state.helperMap.panTo({ lat: Number(lat), lng: Number(lng) });
	}

	async function initHelperGoogleMap(venue, pinCandidates) {
		const mapEl = document.getElementById('ym-helper-google-map');
		if (!mapEl) return;
		const ready = await waitForGoogleMaps();
		if (!ready) {
			mapEl.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:12px;color:var(--ym-color-text-muted);padding:12px;text-align:center;">地図未接続のため、下の検索欄からお店を選択してください。</div>';
			return;
		}

		const { Map } = await google.maps.importLibrary('maps');
		const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');

		const center = venue && venue.lat ? { lat: Number(venue.lat), lng: Number(venue.lng) } : { lat: 35.6812, lng: 139.7671 };
		state.helperMap = new Map(mapEl, {
			center,
			zoom: 15,
			mapId: ymConfig.mapId || 'DEMO_MAP_ID',
			gestureHandling: 'greedy',
			keyboardShortcuts: false,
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
				title: getVenueTitle(venue),
				zIndex: 300,
				collisionBehavior: getMarkerCollisionBehavior(),
				content: createAdvMarkerPin('is-venue', getVenueTitle(venue))
			}));
		}

		pinCandidates.forEach(s => {
			if (!s.lat || !s.lng) return;
			const pickFn = () => selectExistingSpotForHelper(s);
			const marker = new AdvancedMarkerElement({
				position: { lat: Number(s.lat), lng: Number(s.lng) },
				map: state.helperMap,
				title: s.place_name,
				zIndex: 100,
				collisionBehavior: getMarkerCollisionBehavior(),
				gmpClickable: true,
				content: createAdvMarkerPin('is-spot', s.place_name, null)
			});
			marker.addListener('gmp-click', pickFn);
			state.helperMarkers.push(marker);
		});

		state.helperMap.addListener('click', async ev => {
			const clickLat = ev.latLng ? ev.latLng.lat() : 0;
			const clickLng = ev.latLng ? ev.latLng.lng() : 0;

			if (ev.placeId) {
				ev.stop();
				document.querySelectorAll('.ym-helper-pin-chip').forEach(c => c.classList.remove('active'));

				state.helperSelectedPlace = {
					existing_spot_id: 0,
					place_name: document.getElementById('ym-helper-place-search').value.trim(),
					address: '',
					business_hours: '',
					weekday_descriptions: [],
					google_place_id: ev.placeId,
					lat: clickLat,
					lng: clickLng
				};
				renderHelperSelectedPlaceCard({ place_name: '店舗情報を取得中...', address: '' }, '地図から選択中');
				await setHelperSelectionMarker(clickLat, clickLng, '店舗情報を取得中...');

				try {
					const detail = await fetchPlaceDetailsCached(ev.placeId);
					const lat = detail.lat || clickLat;
					const lng = detail.lng || clickLng;
					state.helperSelectedPlace = {
						existing_spot_id: 0,
						place_name: detail.place_name || '',
						address: detail.address || '',
						business_hours: detail.business_hours || '',
						weekday_descriptions: detail.weekday_descriptions || [],
						rating: detail.rating || 0,
						user_rating_count: detail.user_rating_count || 0,
						google_place_id: detail.place_id || ev.placeId,
						lat,
						lng
					};
					document.getElementById('ym-helper-place-search').value = state.helperSelectedPlace.place_name;
					if (detail.business_hours && !document.getElementById('ym-helper-hours').value) {
						document.getElementById('ym-helper-hours').value = detail.business_hours;
					}
					renderHelperSelectedPlaceCard(state.helperSelectedPlace, '地図から選択中');
					await setHelperSelectionMarker(lat, lng, state.helperSelectedPlace.place_name);
				} catch (err) {
					if (ymConfig.isDebug) console.error(err);
					renderHelperSelectedPlaceCard(
						{ place_name: '指定した場所（下の検索欄に店名を入力してください）', address: '' },
						'地図の座標を取得しました'
					);
				}
			} else if (ev.latLng) {
				const currentName = document.getElementById('ym-helper-place-search').value.trim();
				state.helperSelectedPlace = {
					existing_spot_id: 0,
					place_name: currentName,
					address: '',
					business_hours: '',
					weekday_descriptions: [],
					google_place_id: '',
					lat: clickLat,
					lng: clickLng
				};
				document.querySelectorAll('.ym-helper-pin-chip').forEach(c => c.classList.remove('active'));
				renderHelperSelectedPlaceCard(
					{ place_name: currentName || '指定した場所（下の検索欄に店名を入力してください）', address: '' },
					'地図上の位置を指定しました'
				);
				await setHelperSelectionMarker(clickLat, clickLng, currentName || '指定した場所');
			}
		});
	}

	async function initSpotMiniMap(venue) {
		const mapEl = document.getElementById('ym-spot-google-map');
		if (!mapEl) return;
		const ready = await waitForGoogleMaps();
		if (!ready) {
			mapEl.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:12px;color:var(--ym-color-text-muted);padding:12px;text-align:center;">地図未接続のため、下の店名検索候補から選択してください。</div>';
			return;
		}

		const { Map } = await google.maps.importLibrary('maps');
		const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
		const center = venue && venue.lat ? { lat: Number(venue.lat), lng: Number(venue.lng) } : { lat: 35.6812, lng: 139.7671 };

		state.spotMap = new Map(mapEl, {
			center,
			zoom: 15,
			mapId: ymConfig.mapId || 'DEMO_MAP_ID',
			gestureHandling: 'greedy',
			keyboardShortcuts: false,
			mapTypeControl: false,
			streetViewControl: false,
			fullscreenControl: false,
			clickableIcons: true
		});

		state.spotMarkers.forEach(m => {
			m.map = null;
		});
		state.spotMarkers = [];
		if (state.spotSelectionMarker) {
			state.spotSelectionMarker.map = null;
			state.spotSelectionMarker = null;
		}

		if (venue && venue.lat) {
			state.spotMarkers.push(new AdvancedMarkerElement({
				position: center,
				map: state.spotMap,
				title: getVenueTitle(venue),
				zIndex: 300,
				collisionBehavior: getMarkerCollisionBehavior(),
				content: createAdvMarkerPin('is-venue', getVenueTitle(venue))
			}));
		}

		let miniMapClickSeq = 0;
		state.spotMap.addListener('click', async ev => {
			const seq = ++miniMapClickSeq;
			const clickLat = ev.latLng ? ev.latLng.lat() : 0;
			const clickLng = ev.latLng ? ev.latLng.lng() : 0;
			const nameInput = document.getElementById('ym-spot-name');
			const badgeEl = document.getElementById('ym-spot-selected-badge');
			if (!ev.placeId) {
				const mode = document.getElementById('ym-spot-mode').value;
				if (mode !== 'public_spot' && ev.latLng) {
					const fallbackName = '指定した場所';
					state.spotSelectedPlace = {
						existing_spot_id: 0,
						place_name: fallbackName,
						address: '',
						business_hours: '',
						weekday_descriptions: [],
						google_place_id: '',
						lat: clickLat,
						lng: clickLng
					};
					if (nameInput) nameInput.value = fallbackName;
					await setSpotSelectionMarker(clickLat, clickLng, fallbackName);
					if (seq !== miniMapClickSeq) return;
					if (badgeEl) badgeEl.textContent = '地図上の位置を選択済み';
				}
				return;
			}
			ev.stop();
			if (badgeEl) badgeEl.textContent = '場所情報を取得中...';
			try {
				const detail = await fetchPlaceDetailsCached(ev.placeId);
				if (seq !== miniMapClickSeq) return;
				if (detail && detail.place_name) {
					const lat = detail.lat || clickLat;
					const lng = detail.lng || clickLng;
					state.spotSelectedPlace = {
						existing_spot_id: 0,
						place_name: detail.place_name,
						address: detail.address || '',
						business_hours: detail.business_hours || '',
						weekday_descriptions: detail.weekday_descriptions || [],
						rating: detail.rating || 0,
						user_rating_count: detail.user_rating_count || 0,
						google_place_id: detail.place_id || ev.placeId,
						lat,
						lng
					};
					if (nameInput) nameInput.value = detail.place_name;
					document.getElementById('ym-spot-selected-badge').textContent = `選択済: ${detail.place_name}`;
					await setSpotSelectionMarker(lat, lng, detail.place_name);
				}
			} catch (err) {
				if (ymConfig.isDebug) console.error(err);
			}
		});
	}

	async function setSpotSelectionMarker(lat, lng, title) {
		if (!state.spotMap || !lat || !lng) return;
		const ready = await waitForGoogleMaps(3000);
		if (!ready) return;
		const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
		if (state.spotSelectionMarker) {
			state.spotSelectionMarker.map = null;
		}
		state.spotSelectionMarker = new AdvancedMarkerElement({
			position: { lat: Number(lat), lng: Number(lng) },
			map: state.spotMap,
			title: title || '選択中の地点',
			collisionBehavior: getMarkerCollisionBehavior(),
			content: createAdvMarkerPin('is-poi-temp', title || '選択中の地点')
		});
		state.spotMap.panTo({ lat: Number(lat), lng: Number(lng) });
	}

	function bindPlacesAutocompleteInput(inputId, listId, getBiasVenueFn, onSelectPlaceFn, execBtnId = '') {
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
			if (inputId === 'ym-spot-name' && state.spotSelectedPlace && state.spotSelectedPlace.place_name !== inputEl.value.trim()) {
				state.spotSelectedPlace = null;
				const badgeEl = document.getElementById('ym-spot-selected-badge');
				if (badgeEl) badgeEl.textContent = '';
			}
			if (isComposing) return;
			triggerSearch();
		});

		if (execBtnId) {
			const btnEl = document.getElementById(execBtnId);
			if (btnEl) {
				btnEl.addEventListener('click', () => {
					const query = inputEl.value.trim();
					if (query) fetchSuggestions(query);
				});
			}
		}

		function triggerSearch() {
			clearTimeout(debounceTimer);
			const query = inputEl.value.trim();
			if (query.length < 1) {
				listEl.innerHTML = '';
				listEl.classList.remove('open');
				return;
			}
			debounceTimer = setTimeout(() => fetchSuggestions(query), 280);
		}

		async function fetchSuggestions(query) {
			try {
				const venue = getBiasVenueFn();
				const res = await apiFetch('/places/autocomplete', {
					method: 'POST',
					body: JSON.stringify({
						input: query,
						lat: venue && venue.lat ? Number(venue.lat) : 0,
						lng: venue && venue.lng ? Number(venue.lng) : 0
					})
				});
				const suggestions = (res && res.suggestions) ? res.suggestions : [];
				if (!suggestions.length) {
					listEl.innerHTML = '';
					listEl.classList.remove('open');
					return;
				}

				listEl.innerHTML = suggestions.map((s, idx) => `
					<button type="button" class="ym-autocomplete-item" data-ac-idx="${idx}">
						<span class="ym-autocomplete-main">${escapeHtml(s.main_text)}</span>
						${s.secondary_text ? `<span class="ym-autocomplete-sub">${escapeHtml(s.secondary_text)}</span>` : ''}
					</button>
				`).join('');

				listEl._suggestions = suggestions;
				listEl.classList.add('open');
			} catch (err) {
				if (ymConfig.isDebug) console.error('Places autocomplete error:', err);
			}
		}

		listEl.addEventListener('click', async e => {
			const itemBtn = e.target.closest('[data-ac-idx]');
			if (!itemBtn || !listEl._suggestions) return;
			const idx = Number(itemBtn.dataset.acIdx);
			const chosen = listEl._suggestions[idx];
			if (!chosen) return;

			listEl.classList.remove('open');
			inputEl.value = chosen.main_text;

			try {
				const detail = await fetchPlaceDetailsCached(chosen.place_id);
				const placeData = {
					existing_spot_id: 0,
					place_name: detail.place_name || chosen.main_text,
					address: detail.address || chosen.secondary_text || '',
					business_hours: detail.business_hours || '',
					weekday_descriptions: detail.weekday_descriptions || [],
					rating: detail.rating || 0,
					user_rating_count: detail.user_rating_count || 0,
					google_place_id: detail.place_id || chosen.place_id,
					lat: Number(detail.lat || 0),
					lng: Number(detail.lng || 0)
				};
				inputEl.value = placeData.place_name;
				await onSelectPlaceFn(placeData);
			} catch (err) {
				if (ymConfig.isDebug) console.error('Places details error:', err);
				await onSelectPlaceFn({
					existing_spot_id: 0,
					place_name: chosen.main_text,
					address: chosen.secondary_text || '',
					business_hours: '',
					weekday_descriptions: [],
					google_place_id: chosen.place_id,
					lat: 0,
					lng: 0
				});
			}
		});
	}

	async function selectExistingSpotForHelper(spot) {
		state.helperSelectedPlace = {
			existing_spot_id: spot.id,
			place_name: spot.place_name,
			address: spot.address || '',
			business_hours: getFullBusinessHoursText(spot),
			weekday_descriptions: getWeekdayDescriptions(spot),
			rating: spot.rating || 0,
			user_rating_count: spot.user_rating_count || 0,
			google_place_id: spot.google_place_id || '',
			lat: Number(spot.lat || 0),
			lng: Number(spot.lng || 0)
		};
		document.getElementById('ym-helper-place-search').value = spot.place_name;
		renderHelperSelectedPlaceCard(state.helperSelectedPlace, '登録済みスポットを選択中');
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
		const venue = getVenueById(state.selectedVenueId);
		const sortMode = state.sortBy.spots === 'quiet' ? 'newest' : state.sortBy.spots;
		let distanceOrigin = null;
		if (sortMode === 'near_venue' && venue && venue.lat && venue.lng) {
			distanceOrigin = { lat: venue.lat, lng: venue.lng };
		} else if (sortMode === 'near_gps' && state.userCoords) {
			distanceOrigin = { lat: state.userCoords.lat, lng: state.userCoords.lng };
		}
		// 距離順ソートは比較関数内で毎回距離計算しないよう事前計算する
		const distanceBySpot = new Map();
		const getSortDistance = s => {
			if (!distanceBySpot.has(s)) {
				distanceBySpot.set(s, calcDistanceKm(distanceOrigin.lat, distanceOrigin.lng, s.lat, s.lng));
			}
			return distanceBySpot.get(s);
		};
		const list = getFilteredSpots().slice().sort((a, b) => {
			if (sortMode === 'likes') return (b.likes_count || 0) - (a.likes_count || 0);
			if (sortMode === 'reports') return ((b.reports && b.reports.length) || 0) - ((a.reports && a.reports.length) || 0);
			if (distanceOrigin) {
				return getSortDistance(a) - getSortDistance(b);
			}
			return b.id - a.id;
		});

		const picksBannerHtml = state.picksSpotIds.length > 0
			? `
				<div class="ym-picks-banner">
					<span>共有リスト（${state.picksSpotIds.length}件）を表示中</span>
					<div style="display:flex; gap:6px; flex-wrap:wrap;">
						<button type="button" id="ym-import-picks-shiori-btn" class="ym-btn-primary" style="padding:5px 10px; font-size:11.5px;">しおりに追加</button>
						<button type="button" id="ym-clear-picks-btn" class="ym-btn-secondary" style="padding:5px 10px; font-size:11.5px;">解除</button>
					</div>
				</div>
			`
			: '';

		const cardsHtml = list.length
			? list.map(s => {
				const cat = getCategoryObj(s.category);
				const v = getVenueById(s.venue_id);
				const photoUrl = getSpotPhotoUrl(s);
				const mapUrl = buildGoogleMapsPlaceUrl(s.place_name, s.google_place_id);
				const staticTags = (s.tags || []).map(t => TAG_LABELS[t] || t).filter(Boolean);
				const isExpanded = Number(state.expandedSpotId) === Number(s.id);
				const isLiked = state.likedSpotIds.has(Number(s.id));
				const isBookmarked = isSpotBookmarkedOrInShiori(s.id);
				const reports = s.reports || [];

				const titleHtml = `<h3 class="ym-card-title ym-cat-accent-title" data-cat-accent="${getCategoryAccentKey(s.category)}">${escapeHtml(s.place_name)}</h3>`;

				const getRelatedQuestionsForSpot = (spotObj) => {
					const qIds = new Set();
					if (spotObj && Array.isArray(spotObj.reports)) {
						spotObj.reports.forEach(r => {
							const qid = Number(r && r.question_id);
							if (qid > 0) qIds.add(qid);
						});
					}
					if (spotObj && spotObj.extra && Number(spotObj.extra.question_id) > 0) {
						qIds.add(Number(spotObj.extra.question_id));
					}
					const matched = [];
					qIds.forEach(qid => {
						const qObj = getQuestionById(qid);
						if (qObj) matched.push(qObj);
					});
					matched.sort((a, b) => Number(b.id) - Number(a.id));
					return matched;
				};
				const relatedQuestions = isExpanded ? getRelatedQuestionsForSpot(s) : [];
				const shownRelated = relatedQuestions.slice(0, 2);
				const extraRelatedCount = Math.max(0, relatedQuestions.length - shownRelated.length);
				const relatedQuestionsHtml = shownRelated.length
					? `
						<div class="ym-spot-related-q">
							<div class="ym-spot-related-q-head">関連するお助け募集</div>
							${shownRelated.map(rq => `
								<button type="button" class="ym-spot-related-q-link" data-jump-question="${rq.id}" data-from-spot="${s.id}">
									<span class="ym-spot-related-q-title">${escapeHtml(rq.title)}</span>
									<span class="ym-spot-related-q-arrow" aria-hidden="true">→</span>
								</button>
							`).join('')}
							${extraRelatedCount > 0 ? `<div class="ym-spot-related-q-more">ほか${extraRelatedCount}件</div>` : ''}
						</div>
					`
					: '';

				const spotUserPhotos = isExpanded ? getSpotUserPhotos(s) : [];
				const expandedReportsHtml = isExpanded
					? `
						<div class="ym-spot-accordion-panel">
							${reports.length
								? `<div style="font-size:12px; margin-bottom:8px;">
									<strong>追記レポ（${reports.length}件）</strong>
									${reports.slice(0, 5).map(r => {
										const rImg = String(r.image_url || '').trim();
										const photoIdx = rImg ? Math.max(0, spotUserPhotos.findIndex(p => p.url === rImg)) : 0;
										return `
											<div class="ym-spot-report-item">
												<div class="ym-comment-label" style="margin-top:0;">追記レポ・${escapeHtml(r.nickname || '名無しの遠征民')}</div>
												<p class="ym-card-body" style="margin:0;">${escapeHtml(r.comment)}</p>
												${rImg ? `
													<div class="ym-report-thumb-row">
														<button type="button" class="ym-report-thumb-btn" data-open-photo-viewer-spot="${s.id}" data-open-photo-viewer-idx="${photoIdx}" data-stop-card-click="1" aria-label="追記レポの写真を拡大表示">
															<img src="${escapeHtml(rImg)}" alt="追記レポの写真" class="ym-report-thumb-img" loading="lazy">
														</button>
													</div>
												` : ''}
											</div>
										`;
									}).join('')}
								   </div>`
								: '<div style="font-size:11.5px; color:var(--ym-color-text-muted); margin-bottom:8px;">まだ追記レポはありません。</div>'}
							<div class="ym-spot-add-report-row" data-stop-card-click="1">
								<button type="button" class="ym-btn-secondary ym-spot-add-report-btn" data-open-report-spot="${s.id}" data-stop-card-click="1">追記レポを書く（コメント・写真）</button>
							</div>
							${relatedQuestionsHtml}
						</div>
					`
					: '';

				const venueDistListLabel = buildVenueDistanceLabel(s);
				return `
					<article class="ym-card ym-spot-card ${isExpanded ? 'is-expanded' : ''}" data-open-spot-card="${s.id}">
						<div class="ym-card-top">
							<div class="ym-badge-row">
								<span class="ym-venue-badge">${cat.shortLabel}</span>
								${(v && Number(state.selectedVenueId) === 0) ? `<span class="ym-venue-badge">${escapeHtml(getVenueTitle(v))}</span>` : ''}
							</div>
						</div>
						<div class="ym-spot-card-layout">
							<div class="ym-spot-card-main">
								<div class="ym-title-rating-row">
									${titleHtml}
									${renderRatingHtml(s)}
								</div>
								${venueDistListLabel ? `<div class="ym-spot-list-venue-dist">${escapeHtml(venueDistListLabel)}</div>` : ''}
								${renderBusinessHoursHtml(s, false)}
								${s.comment ? `<div class="ym-comment-label">おすすめコメント${s.nickname ? `・${escapeHtml(s.nickname)}` : ''}</div><p class="ym-card-body">${escapeHtml(s.comment)}</p>` : ''}
								${staticTags.length ? `<div class="ym-static-tags-wrap">${staticTags.map(t => `<span class="ym-static-tag">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
							</div>
							${photoUrl ? `<div class="ym-spot-card-side"><div class="ym-spot-thumb-wrap"><img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(s.place_name)}" class="ym-spot-thumb-img" loading="lazy">${getSpotUserPhotos(s).length > 1 ? `<span class="ym-spot-photo-count">${getSpotUserPhotos(s).length}枚</span>` : ''}</div></div>` : ''}
						</div>
						<div class="ym-spot-bottom-actions">
							<div class="ym-spot-flat-actions">
								<a href="${mapUrl}" target="_blank" rel="noopener" class="ym-flat-action-btn" data-stop-card-click="1" title="Googleマップで開く" aria-label="Googleマップで開く">${MAP_LINK_SVG}</a>
								<button type="button" class="ym-flat-action-btn ${isLiked ? 'is-active' : ''}" data-like-spot="${s.id}" aria-label="いいね">${isLiked ? HEART_FILLED_SVG : HEART_OUTLINE_SVG} <span>${s.likes_count || 0}</span></button>
								<button type="button" class="ym-flat-action-btn ${isBookmarked ? 'is-active' : ''}" data-toggle-bookmark-spot="${s.id}" aria-label="しおりマーク（行きたい）">${isBookmarked ? BOOKMARK_FILLED_SVG : BOOKMARK_OUTLINE_SVG}</button>
								<button type="button" class="ym-flat-action-btn" data-share-spot="${s.id}" aria-label="スポットを共有">${SHARE_SVG}</button>
							</div>
							<details class="ym-more-menu" data-stop-card-click="1">
								<summary aria-label="その他の操作">⋯</summary>
								<div class="ym-more-dropdown">
									${!isOwnRegisteredSpot(s.id) ? `<button type="button" class="ym-more-item" data-open-report-spot="${s.id}" data-open-report-q="0">＋ レポを追記</button>` : ''}
									<button type="button" class="ym-more-item is-muted" data-abuse-type="spot" data-abuse-id="${s.id}">通報する</button>
								</div>
							</details>
						</div>
						${expandedReportsHtml}
					</article>
				`;
			}).join('')
			: '<div class="ym-card" style="text-align:center; color:var(--ym-color-text-muted);">登録されているスポットはまだありません。</div>';

		panel.innerHTML = `
			${picksBannerHtml}
			<div class="ym-toolbar-row">
				<span class="ym-count-label ym-count-with-help">${list.length}件 ${buildMiniHelpBtn('map')}</span>
				<div class="ym-spots-toolbar-actions">
					<button type="button" id="ym-toggle-open-now-btn" class="ym-btn-secondary ym-toggle-btn ${state.onlyOpenNow ? 'is-active' : ''}" aria-pressed="${state.onlyOpenNow ? 'true' : 'false'}">営業中</button>
					<button type="button" id="ym-live-day-open-toggle" class="ym-btn-secondary ym-toggle-btn ${state.onlyLiveDayOpen ? 'is-active' : ''}" aria-pressed="${state.onlyLiveDayOpen ? 'true' : 'false'}">ライブ日営業</button>
					<button type="button" id="ym-copy-picks-url-btn" class="ym-btn-secondary ym-toolbar-icon-btn" aria-label="リストを共有" title="リストを共有"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg></button>
					<select id="ym-sort-spots" class="ym-sort-select" aria-label="並び替え">
						<option value="newest" ${state.sortBy.spots === 'newest' ? 'selected' : ''}>新着順</option>
						<option value="near_venue" ${state.sortBy.spots === 'near_venue' ? 'selected' : ''}>会場が近い順</option>
						<option value="near_gps" ${state.sortBy.spots === 'near_gps' ? 'selected' : ''}>現在地が近い順</option>
						<option value="likes" ${state.sortBy.spots === 'likes' ? 'selected' : ''}>いいね順</option>
						<option value="reports" ${state.sortBy.spots === 'reports' ? 'selected' : ''}>レポ多い順</option>
					</select>
				</div>
			</div>
			${cardsHtml}
		`;
	}

	const WEEKDAY_JA = ['日', '月', '火', '水', '木', '金', '土'];

	function getTodayJstIso() {
		if (ymConfig && typeof ymConfig.serverToday === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ymConfig.serverToday)) {
			return ymConfig.serverToday;
		}
		try {
			return new Intl.DateTimeFormat('en-CA', {
				timeZone: 'Asia/Tokyo',
				year: 'numeric',
				month: '2-digit',
				day: '2-digit'
			}).format(new Date());
		} catch (e) {
			const now = new Date(Date.now() + 9 * 3600000);
			return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
		}
	}

	function getPlanDayIso(plan, dayNum) {
		if (!plan || !plan.start_date) return '';
		const d = new Date(plan.start_date + 'T00:00:00');
		if (isNaN(d.getTime())) return '';
		d.setDate(d.getDate() + (Math.max(1, Number(dayNum || 1)) - 1));
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	}

	function formatDateShortWithWeekday(isoDate) {
		if (!isoDate) return '';
		const d = new Date(isoDate + 'T00:00:00');
		if (isNaN(d.getTime())) return '';
		return `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAY_JA[d.getDay()]})`;
	}

	function formatPlanDayLabel(plan, dayNum) {
		const iso = getPlanDayIso(plan, dayNum);
		const formatted = formatDateShortWithWeekday(iso);
		return formatted || `Day ${Math.max(1, Number(dayNum || 1))}`;
	}

	function getPlanLiveDates(plan) {
		if (!plan) return [];
		const saved = (plan.extra && Array.isArray(plan.extra.live_dates))
			? plan.extra.live_dates.filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
			: [];
		if (saved.length > 0) {
			return Array.from(new Set(saved)).sort();
		}
		// 後方互換フォールバック: live_dates未保存の既存しおりは会場開催日のうち期間内の日付をライブ日とみなす
		const v = getVenueById(plan.venue_id);
		if (!v || !Array.isArray(v.event_dates) || !v.event_dates.length || !plan.start_date) {
			return [];
		}
		const daysCount = Math.max(1, Number(plan.days_count || 1));
		const matched = [];
		for (let i = 1; i <= daysCount; i++) {
			const iso = getPlanDayIso(plan, i);
			if (iso && v.event_dates.includes(iso)) {
				matched.push(iso);
			}
		}
		return matched;
	}

	function isPlanDayLive(plan, dayNum) {
		const iso = getPlanDayIso(plan, dayNum);
		if (!iso) return false;
		return getPlanLiveDates(plan).includes(iso);
	}

	function resolveInitialShioriView(plan, fallbackMode = 'matrix', isEdit = false) {
		const daysCount = Math.max(1, Number((plan && plan.days_count) || 1));
		const todayIso = getTodayJstIso();
		if (plan && plan.start_date && todayIso) {
			for (let d = 1; d <= daysCount; d++) {
				if (getPlanDayIso(plan, d) === todayIso) {
					return { viewMode: 'day', dayNum: d, isToday: true };
				}
			}
		}
		if (isEdit) {
			let firstLiveDay = 1;
			for (let d = 1; d <= daysCount; d++) {
				if (isPlanDayLive(plan, d)) {
					firstLiveDay = d;
					break;
				}
			}
			return { viewMode: 'day', dayNum: firstLiveDay, isToday: false };
		}
		if (daysCount >= 2 && fallbackMode === 'matrix') {
			return { viewMode: 'matrix', dayNum: 1, isToday: false };
		}
		return { viewMode: 'day', dayNum: 1, isToday: false };
	}

	function isShioriEditing() {
		return Boolean(state.activeShiori && state.shioriMode === 'edit');
	}

	function renderShioriViewScheduleHtml(plan, options = {}) {
		const mode = options.mode || 'preview';
		const includeTabs = Boolean(options.includeTabs);
		const v = getVenueById(plan.venue_id);
		const daysCount = Math.max(1, Number(plan.days_count || 1));
		const allItems = Array.isArray(plan.items) ? plan.items : [];
		const allScheduled = allItems
			.map((it, idx) => ({ it, idx }))
			.filter(({ it }) => it && it.item_type !== 'candidate' && Boolean(it.custom_time));

		const formatDayLabel = dayNum => formatPlanDayLabel(plan, dayNum);

		let viewTab = options.viewTab;
		if (viewTab === undefined || viewTab === null || viewTab === '') {
			const initView = resolveInitialShioriView(plan, 'matrix', false);
			viewTab = initView.viewMode === 'matrix' ? 'matrix' : initView.dayNum;
		}
		if (daysCount <= 1 && (viewTab === 'matrix' || viewTab === 'all')) {
			viewTab = 1;
		}

		let tabsHtml = '';
		if (includeTabs) {
			const codeEsc = escapeHtml(plan.share_code || '');
			const dayBtns = Array.from({ length: daysCount }, (_, i) => {
				const dayNum = i + 1;
				const isActive = viewTab !== 'matrix' && viewTab !== 'all' && Number(viewTab) === dayNum;
				const isLive = isPlanDayLive(plan, dayNum);
				return `<button type="button" class="ym-day-tab ${isLive ? 'is-live-day' : ''} ${isActive ? 'active' : ''}" data-preview-plan-tab="${dayNum}" data-plan-code="${codeEsc}">${escapeHtml(formatDayLabel(dayNum))}${isLive ? '<span class="ym-live-day-badge">LIVE</span>' : ''}</button>`;
			}).join('');
			tabsHtml = `
				<div class="ym-day-tabs" style="margin-bottom:8px;">
					${daysCount >= 2 ? `<button type="button" class="ym-day-tab ${(viewTab === 'matrix' || viewTab === 'all') ? 'active' : ''}" data-preview-plan-tab="matrix" data-plan-code="${codeEsc}">全体表</button>` : ''}
					${dayBtns}
				</div>
			`;
		}

		if (allScheduled.length === 0) {
			return `${tabsHtml}<div class="ym-shiori-view-empty">配置された予定はまだありません</div>`;
		}

		const openDetailKey = String(options.openDetailKey || '');
		const defaultExpandAll = Boolean(options.defaultExpandAll);
		const collapsedDetailKeys = options.collapsedDetailKeys instanceof Set ? options.collapsedDetailKeys : null;
		const openAttr = mode === 'workspace' ? 'data-open-slot-detail' : 'data-open-preview-detail';
		const closeAttr = mode === 'workspace' ? 'data-close-slot-detail="1"' : 'data-close-preview-detail="1"';
		const keyPrefix = mode === 'workspace' ? 'view' : `prev:${plan.share_code || plan.id}`;
		const tlShowAllDays = (mode !== 'workspace') || viewTab === 'matrix' || viewTab === 'all';
		const tlActiveDay = tlShowAllDays ? 1 : Number(viewTab || 1);
		const tlNumbering = buildShioriNumberedPinEntries(plan, { showAllDays: tlShowAllDays, activeDay: tlActiveDay });

		const renderDayRows = (dayNum, sortedDay) => {
			if (!sortedDay.length) {
				return '<div class="ym-shiori-view-empty">この日の予定はまだありません</div>';
			}
			const normalizeHm = t => {
				const m = String(t || '').trim().match(/^(\d{1,2}):(\d{2})$/);
				return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '';
			};
			const toMinutes = hm => {
				const m = String(hm || '').match(/^(\d{2}):(\d{2})$/);
				return m ? (Number(m[1]) * 60 + Number(m[2])) : null;
			};
			const renderBoundaryRow = hmLabel => `
				<div class="ym-shiori-tl-boundary" aria-hidden="true">
					<div class="ym-shiori-tl-time">${escapeHtml(hmLabel)}</div>
					<div class="ym-shiori-tl-axis"><span class="ym-shiori-tl-tick"></span></div>
					<div class="ym-shiori-tl-rule"></div>
				</div>
			`;
			const renderGapRow = () => `
				<div class="ym-shiori-tl-gap" aria-hidden="true">
					<div class="ym-shiori-tl-time"></div>
					<div class="ym-shiori-tl-axis"><span class="ym-shiori-tl-dash"></span></div>
					<div class="ym-shiori-tl-main"></div>
				</div>
			`;

			const chunks = [];
			let prevBoundaryHm = '';
			let prevBoundaryMin = null;
			let prevEntryForDist = null;
			let hasAnyDistSegment = false;

			sortedDay.forEach(({ it, idx }) => {
				const spot = resolveShioriItemSpot(it);
				if (prevEntryForDist) {
					const distHtml = renderTimelineDistanceSegmentHtml(prevEntryForDist.it, prevEntryForDist.spot, it, spot, plan);
					if (distHtml) {
						hasAnyDistSegment = true;
						chunks.push(distHtml);
					}
				}
				prevEntryForDist = { it, spot };
				const isPrivatePlace = Number(it.spot_id || 0) === 0 && Boolean(it.place && (it.place.place_name || Number(it.place.lat) || Number(it.place.lng)));
				const title = String(it.custom_title || '').trim() || (spot ? spot.place_name : '予定');
				const dur = Number(it.duration_minutes || 15);
				const endStr = it.end_time || computeEndTime(it.custom_time, dur);
				const startHm = normalizeHm(it.custom_time);
				const startMin = toMinutes(startHm);
				const endHm = normalizeHm(endStr);
				const endMin = toMinutes(endHm);
				const hasRange = Boolean(endHm && endMin !== null && startMin !== null && endMin > startMin);

				const detailKey = `${keyPrefix}:d${dayNum}:${idx}`;
				const isOpen = defaultExpandAll
					? !(collapsedDetailKeys && collapsedDetailKeys.has(detailKey))
					: (openDetailKey === detailKey);
				const memoText = String(it.memo || '').trim();
				const routeUrl = resolveItemRouteLink(it, spot, v);
				const placeUrl = isPrivatePlace ? buildGoogleMapsPlaceUrl(it.place) : '';
				const hoursHtml = spot ? renderBusinessHoursHtml(spot, true) : '';
				const itemAccent = getShioriItemAccentKey(it, spot);
				const seqBadgeHtml = renderShioriSeqBadgeHtml(tlNumbering.byItemIndex.get(idx));
				const planCodeAttr = escapeHtml(plan.share_code || '');

				const detailBoxHtml = isOpen ? `
					<div class="ym-cal-inline-detail ym-shiori-tl-detail">
						${(isPrivatePlace && it.place && it.place.place_name) ? `<div style="font-size:11.5px; color:var(--ym-color-text); margin-bottom:4px;">場所: <strong>${escapeHtml(it.place.place_name)}</strong> <span style="font-size:10.5px; color:var(--ym-color-text-muted);">（しおり限定）</span></div>` : ''}
						${hoursHtml}
						${memoText ? `<div style="font-size:12px; color:var(--ym-color-text); margin:4px 0 6px; white-space:pre-wrap;">${escapeHtml(memoText)}</div>` : ''}
						<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-top:4px;">
							<div style="display:flex; gap:6px; flex-wrap:wrap;">
								${placeUrl ? `<a href="${placeUrl}" target="_blank" rel="noopener noreferrer" class="ym-btn-secondary" style="padding:5px 10px; font-size:11.5px;">Googleマップ ↗</a>` : ''}
								${routeUrl ? `<a href="${routeUrl}" target="_blank" rel="noopener noreferrer" class="ym-btn-secondary" style="padding:5px 10px; font-size:11.5px;">経路 ↗</a>` : ''}
								${buildGcalItemLinkHtml(plan, it, spot, false)}
							</div>
						</div>
					</div>
				` : '';

				if (prevBoundaryHm !== '') {
					if (startMin !== null && prevBoundaryMin !== null && startMin > prevBoundaryMin) {
						chunks.push(renderGapRow());
					}
				}

				if (hasRange) {
					const needStartBoundary = (prevBoundaryHm === '' || startHm !== prevBoundaryHm);
					if (needStartBoundary) {
						chunks.push(renderBoundaryRow(startHm || it.custom_time));
					}
					chunks.push(`
						<div class="ym-shiori-tl-segment ${isOpen ? 'is-detail-open' : ''}" data-cat-accent="${itemAccent}" ${openAttr}="${escapeHtml(detailKey)}" data-shiori-item-idx="${idx}" data-shiori-plan-code="${planCodeAttr}">
							<div class="ym-shiori-tl-time"></div>
							<div class="ym-shiori-tl-axis" aria-hidden="true"><span class="ym-shiori-tl-bar"></span></div>
							<div class="ym-shiori-tl-main">
								<div class="ym-cal-event-head">
									<span class="ym-shiori-tl-title-wrap">${seqBadgeHtml}<strong class="ym-shiori-tl-title">${escapeHtml(title)}</strong></span>
									<span class="ym-shiori-tl-head-right">${buildGcalStatusBadgeHtml(getShioriItemGcalStatus(plan, it, spot))}<span class="ym-shiori-tl-toggle">${isOpen ? '閉じる ▴' : '詳細 ▾'}</span></span>
								</div>
								${(!isOpen && memoText) ? `<div class="ym-cal-event-memo-preview">${escapeHtml(memoText)}</div>` : ''}
								${detailBoxHtml}
							</div>
						</div>
					`);
					chunks.push(renderBoundaryRow(endHm));
					prevBoundaryHm = endHm;
					prevBoundaryMin = endMin;
				} else {
					chunks.push(`
						<div class="ym-shiori-tl-point ${isOpen ? 'is-detail-open' : ''}" data-cat-accent="${itemAccent}" ${openAttr}="${escapeHtml(detailKey)}" data-shiori-item-idx="${idx}" data-shiori-plan-code="${planCodeAttr}">
							<div class="ym-shiori-tl-time">${escapeHtml(startHm || it.custom_time || '')}</div>
							<div class="ym-shiori-tl-axis" aria-hidden="true"><span class="ym-shiori-tl-dot"></span></div>
							<div class="ym-shiori-tl-main">
								<div class="ym-cal-event-head">
									<span class="ym-shiori-tl-title-wrap">${seqBadgeHtml}<strong class="ym-shiori-tl-title">${escapeHtml(title)}</strong></span>
									<span class="ym-shiori-tl-head-right">${buildGcalStatusBadgeHtml(getShioriItemGcalStatus(plan, it, spot))}<span class="ym-shiori-tl-toggle">${isOpen ? '閉じる ▴' : '詳細 ▾'}</span></span>
								</div>
								${(!isOpen && memoText) ? `<div class="ym-cal-event-memo-preview">${escapeHtml(memoText)}</div>` : ''}
								${detailBoxHtml}
							</div>
						</div>
					`);
					prevBoundaryHm = startHm;
					prevBoundaryMin = startMin;
				}
			});
			const distNoteHtml = hasAnyDistSegment
				? '<p class="ym-shiori-dist-note">※表示の距離は2点間の直線距離です（実際の道のり・運行状況は「経路」から確認できます）</p>'
				: '';
			return `${distNoteHtml}<div class="ym-shiori-view-list">${chunks.join('')}</div>`;
		};

		if (viewTab === 'matrix' || viewTab === 'all') {
			const sectionsHtml = Array.from({ length: daysCount }, (_, i) => {
				const dayNum = i + 1;
				const sortedDay = allScheduled
					.filter(({ it }) => Number(it.day_number || 1) === dayNum)
					.sort((a, b) => String(a.it.custom_time || '').localeCompare(String(b.it.custom_time || '')));
				return `
					<div class="ym-shiori-all-day-sec">
						<div class="ym-shiori-all-day-heading">${formatDayLabel(dayNum)}</div>
						${renderDayRows(dayNum, sortedDay)}
					</div>
				`;
			}).join('');
			return `${tabsHtml}${sectionsHtml}`;
		}

		const targetDay = Math.min(daysCount, Math.max(1, Number(viewTab || 1)));
		const sortedDay = allScheduled
			.filter(({ it }) => Number(it.day_number || 1) === targetDay)
			.sort((a, b) => String(a.it.custom_time || '').localeCompare(String(b.it.custom_time || '')));

		return `${tabsHtml}${renderDayRows(targetDay, sortedDay)}`;
	}

	function formatPlanDisplayTitle(pl, venueTitle) {
		const raw = String((pl && pl.title) || '').trim();
		if (!raw || !venueTitle) return raw || '遠征しおり';
		const prefixRe = new RegExp(`^${venueTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s　]+`);
		const stripped = raw.replace(prefixRe, '').trim();
		return stripped || raw;
	}

	function renderPlanCardHtml(pl, isMine = false, defaultExpanded = false) {
		const v = getVenueById(pl.venue_id);
		const venueTitle = v ? getVenueTitle(v) : '';
		const code = String(pl.share_code || '');
		const isExpanded = isMine
			? (defaultExpanded ? !state.myPlansCollapsedCodes.has(code) : state.myPlansExpandedCodes.has(code))
			: (state.expandedPublicShioriCode === code);
		const isLiked = state.likedPlanIds.has(Number(pl.id));
		const isPub = Boolean(Number(pl.is_public));
		const hasItemsArr = Array.isArray(pl.items);
		const scheduledCount = hasItemsArr
			? pl.items.filter(it => it && it.item_type !== 'candidate' && Boolean(it.custom_time)).length
			: Number(pl.item_count || 0);
		const candidateCount = hasItemsArr
			? pl.items.filter(it => it && (it.item_type === 'candidate' || !it.custom_time)).length
			: 0;
		const showVenueName = Boolean(v && (isMine || Number(state.selectedVenueId) === 0));

		const metaParts = [];
		if (isMine) metaParts.push(isPub ? '公開中' : '非公開');
		if (showVenueName) metaParts.push(venueTitle);
		if (!isMine && pl.owner_username) metaParts.push(`作成: ${pl.owner_username}`);
		metaParts.push(`${pl.days_count || 1}日間`);
		metaParts.push(`予定 ${scheduledCount}件${candidateCount > 0 ? `（候補 ${candidateCount}件）` : ''}`);

		const scheduleHtml = (!hasItemsArr && Number(pl.item_count || 0) > 0)
			? '<div class="ym-shiori-view-empty">予定を読み込み中...</div>'
			: renderShioriViewScheduleHtml(pl, {
				mode: 'preview',
				includeTabs: true,
				viewTab: state.planPreviewTabByCode[code],
				openDetailKey: state.planPreviewOpenDetailKey
			});
		const previewHtml = `<div class="ym-plan-flat-preview">${scheduleHtml}</div>`;

		const daysAccent = getPlanDaysAccentKey(pl.days_count);
		const isMapPreviewActive = Number(pl.id) > 0 && Number(state.mapPreviewPlanId) === Number(pl.id);
		const mapPreviewBtnHtml = Number(pl.id) > 0
			? `<button type="button" class="ym-plan-map-btn ${isMapPreviewActive ? 'is-active' : ''}" data-map-preview-plan-id="${pl.id}" data-map-preview-plan-code="${escapeHtml(code)}" aria-label="${isMapPreviewActive ? '地図表示を解除' : '地図に表示'}" title="${isMapPreviewActive ? '地図表示を解除' : '地図に表示'}" aria-pressed="${isMapPreviewActive ? 'true' : 'false'}">${MAP_PIN_SVG}</button>`
			: '';

		if (isMine) {
			const displayTitle = formatPlanDisplayTitle(pl, showVenueName ? venueTitle : '');
			return `
				<section class="ym-plan-flat-item ${isMapPreviewActive ? 'is-map-preview-active' : ''}">
					<div class="ym-plan-mine-title-row">
						<h3 class="ym-plan-flat-title ym-plan-flat-head" data-days-accent="${daysAccent}">${escapeHtml(displayTitle)}</h3>
						<div class="ym-plan-mine-icon-actions">
							${mapPreviewBtnHtml}
							<button type="button" class="ym-plan-mine-action-btn is-edit" data-edit-shiori-code="${escapeHtml(code)}" aria-label="編集" title="編集">${EDIT_PEN_SVG}</button>
							${Number(pl.id) > 0 ? `<button type="button" class="ym-plan-mine-action-btn is-delete ym-plan-trash-btn" data-request-delete-shiori="${pl.id}" data-delete-shiori-code="${escapeHtml(code)}" data-delete-shiori-title="${escapeHtml(pl.title)}" aria-label="削除" title="削除">${TRASH_SVG}</button>` : ''}
						</div>
					</div>
					<div class="ym-plan-mine-meta-row">
						<div class="ym-plan-flat-meta">${escapeHtml(metaParts.join(' / '))}</div>
					</div>
					${previewHtml}
				</section>
			`;
		}

		const likesCount = Number(pl.likes_count || 0);
		const actionsHtml = `
			${mapPreviewBtnHtml}
			<button type="button" class="ym-plan-flat-icon-btn ym-plan-copy-btn" data-clone-shiori-code="${escapeHtml(code)}" data-stop-card-click="1" aria-label="コピーして使う" title="コピーして使う">${COPY_SHIORI_SVG}</button>
			<button type="button" class="ym-plan-flat-icon-btn ym-plan-like-btn ${isLiked ? 'is-active' : ''}" data-like-shiori-code="${escapeHtml(code)}" data-stop-card-click="1" aria-label="${isLiked ? 'いいねを解除' : 'いいね'}" title="${isLiked ? 'いいねを解除' : 'いいね'}" aria-pressed="${isLiked ? 'true' : 'false'}">${isLiked ? HEART_FILLED_SVG : HEART_OUTLINE_SVG}${likesCount > 0 ? `<span class="ym-plan-like-count">${likesCount}</span>` : ''}</button>
			<details class="ym-more-menu" data-stop-card-click="1">
				<summary aria-label="その他の操作">⋯</summary>
				<div class="ym-more-dropdown">
					<button type="button" class="ym-more-item" data-open-shiori-code="${escapeHtml(code)}">しおり画面で開く</button>
					<button type="button" class="ym-more-item is-muted" data-abuse-type="plan" data-abuse-id="${pl.id}">通報する</button>
				</div>
			</details>
		`;

		return `
			<section class="ym-plan-flat-item ${isMapPreviewActive ? 'is-map-preview-active' : ''}">
				<div class="ym-plan-flat-head">
					<div class="ym-plan-flat-meta">${escapeHtml(metaParts.join(' / '))}</div>
					<h3 class="ym-plan-flat-title" data-days-accent="${daysAccent}">${escapeHtml(pl.title)}</h3>
				</div>
				<div class="ym-plan-flat-actions">
					${actionsHtml}
				</div>
				${previewHtml}
			</section>
		`;
	}

	function renderPlansTab(panel) {
		if (state.activeShiori) {
			renderShioriWorkspace(panel, state.activeShiori);
			return;
		}

		const isLoggedIn = Boolean(state.auth && state.auth.token);
		if (isLoggedIn && state.plansSubTab === 'mine' && !state.myPlansLoading && !state.myPlansError && (!state.mypageData || !Array.isArray(state.mypageData.plans))) {
			ensureMyPlansLoaded(false);
		}

		const qText = state.searchQuery.trim().toLowerCase();
		const matchesSearch = pl => {
			if (!pl) return false;
			if (!qText) return true;
			const v = getVenueById(pl.venue_id);
			const haystack = `${pl.title || ''} ${pl.owner_username || ''} ${getVenueTitle(v)}`.toLowerCase();
			return haystack.includes(qText);
		};
		const matchesPublicFilter = pl => {
			if (!pl) return false;
			if (state.selectedVenueId !== 0 && Number(pl.venue_id) !== Number(state.selectedVenueId)) return false;
			return matchesSearch(pl);
		};

		const allMyPlans = (isLoggedIn && state.mypageData && Array.isArray(state.mypageData.plans))
			? dedupePlansList(state.mypageData.plans)
			: [];
		const isMinePlans = state.plansSubTab === 'mine';
		const myPlansToggleBtnHtml = `<button type="button" id="ym-toggle-my-plans-btn" class="ym-btn-secondary ym-toggle-btn ${isMinePlans ? 'is-active' : ''}" aria-pressed="${isMinePlans ? 'true' : 'false'}">マイしおり</button>`;

		if (isMinePlans) {
			let bodyHtml = '';
			let countLabel = '0件';

			if (!isLoggedIn) {
				const guestCodes = loadSavedJson(STORAGE_KEYS.guestShioriCodes, []).map(String).filter(Boolean);
				countLabel = `${guestCodes.length}件`;
				const guestCardsHtml = guestCodes.length
					? guestCodes.map(code => `
						<article class="ym-card">
							<div class="ym-card-top">
								<div class="ym-badge-row">
									<span class="ym-venue-badge">このブラウザで作成（ゲスト）</span>
								</div>
							</div>
							<h3 class="ym-card-title">しおりコード: ${escapeHtml(code)}</h3>
							<div class="ym-card-actions">
								<button type="button" class="ym-btn-secondary" data-edit-shiori-code="${escapeHtml(code)}">編集する</button>
							</div>
						</article>
					`).join('')
					: '';
				bodyHtml = `
					<div class="ym-card" style="text-align:center; padding:18px 12px;">
						<p style="margin:0 0 10px; font-size:12.5px; color:var(--ym-color-text-muted);">ログインすると、作成したしおり（公開・非公開）を一覧で管理できます。</p>
						<button type="button" class="ym-btn-primary" data-open-auth-from-plans="1">ログイン / 新規登録</button>
					</div>
					${guestCardsHtml}
				`;
			} else if (state.myPlansLoading) {
				bodyHtml = '<div class="ym-card" style="text-align:center; color:var(--ym-color-text-muted); padding:18px 12px;">読み込み中...</div>';
			} else if (state.myPlansError) {
				bodyHtml = `
					<div class="ym-card" style="text-align:center; padding:18px 12px;">
						<p style="margin:0 0 10px; font-size:12.5px; color:var(--ym-color-danger);">${escapeHtml(state.myPlansError)}</p>
						<button type="button" class="ym-btn-secondary" data-reload-my-plans="1">再読み込み</button>
					</div>
				`;
			} else {
				const getScheduledCount = pl => {
					if (Array.isArray(pl.items)) {
						return pl.items.filter(it => it && it.item_type !== 'candidate' && Boolean(it.custom_time)).length;
					}
					return Number(pl.item_count || 0);
				};
				const cmpUpdatedDesc = (a, b) => {
					const ta = String(a.updated_at || a.created_at || '');
					const tb = String(b.updated_at || b.created_at || '');
					if (tb !== ta) return tb.localeCompare(ta);
					return Number(b.id || 0) - Number(a.id || 0);
				};
				const sortMode = state.sortBy.myPlans || 'updated';
				const myPlans = allMyPlans
					.filter(matchesSearch)
					.slice()
					.sort((a, b) => {
						if (state.selectedVenueId > 0) {
							const aMatch = Number(a.venue_id) === Number(state.selectedVenueId) ? 0 : 1;
							const bMatch = Number(b.venue_id) === Number(state.selectedVenueId) ? 0 : 1;
							if (aMatch !== bMatch) return aMatch - bMatch;
						}
						if (sortMode === 'created') {
							const ca = String(a.created_at || '');
							const cb = String(b.created_at || '');
							if (cb !== ca) return cb.localeCompare(ca);
							return Number(b.id || 0) - Number(a.id || 0);
						}
						if (sortMode === 'title') {
							const diff = String(a.title || '').localeCompare(String(b.title || ''), 'ja');
							if (diff !== 0) return diff;
							return cmpUpdatedDesc(a, b);
						}
						if (sortMode === 'days_desc') {
							const diff = Number(b.days_count || 1) - Number(a.days_count || 1);
							if (diff !== 0) return diff;
							return cmpUpdatedDesc(a, b);
						}
						if (sortMode === 'items_desc') {
							const diff = getScheduledCount(b) - getScheduledCount(a);
							if (diff !== 0) return diff;
							return cmpUpdatedDesc(a, b);
						}
						return cmpUpdatedDesc(a, b);
					});
				countLabel = `${myPlans.length}件`;
				bodyHtml = myPlans.length
					? `<div class="ym-plan-flat-list">${myPlans.map((pl, idx) => renderPlanCardHtml(pl, true, myPlans.length <= 3 || idx === 0)).join('')}</div>`
					: (allMyPlans.length > 0 && qText
						? `<div class="ym-card" style="text-align:center; color:var(--ym-color-text-muted); padding:18px 12px;">
								<p style="margin:0 0 10px;">検索条件に一致するマイしおりはありません（全${allMyPlans.length}件）。</p>
								<button type="button" class="ym-btn-secondary" data-clear-plan-search="1">絞り込みを解除</button>
						   </div>`
						: '<div class="ym-card" style="text-align:center; color:var(--ym-color-text-muted); padding:18px 12px;">作成したしおりはまだありません。</div>');
			}

			const mySortSelectHtml = isLoggedIn
				? `
					<select id="ym-sort-my-plans" class="ym-sort-select" aria-label="マイしおりの並び替え">
						<option value="updated" ${state.sortBy.myPlans === 'updated' ? 'selected' : ''}>更新が新しい順</option>
						<option value="created" ${state.sortBy.myPlans === 'created' ? 'selected' : ''}>作成が新しい順</option>
						<option value="title" ${state.sortBy.myPlans === 'title' ? 'selected' : ''}>タイトル順</option>
						<option value="days_desc" ${state.sortBy.myPlans === 'days_desc' ? 'selected' : ''}>日数が多い順</option>
						<option value="items_desc" ${state.sortBy.myPlans === 'items_desc' ? 'selected' : ''}>予定数が多い順</option>
					</select>
				`
				: '';

			panel.innerHTML = `
				<div class="ym-toolbar-row ym-my-plans-toolbar">
					<span class="ym-count-label ym-count-with-help">${countLabel} ${buildMiniHelpBtn('shiori')}</span>
					<div class="ym-my-plans-toolbar-actions">
						${myPlansToggleBtnHtml}
						${mySortSelectHtml}
					</div>
				</div>
				${bodyHtml}
			`;
			return;
		}

		const publicFiltered = dedupePlansList(state.publicPlans)
			.filter(matchesPublicFilter)
			.slice()
			.sort((a, b) => {
				if (state.sortBy.plans === 'likes') return (b.likes_count || 0) - (a.likes_count || 0);
				return Number(b.id || 0) - Number(a.id || 0);
			});

		const publicHtml = publicFiltered.length
			? `<div class="ym-plan-flat-list">${publicFiltered.map(pl => renderPlanCardHtml(pl, false, false)).join('')}</div>`
			: '<div class="ym-card" style="text-align:center; color:var(--ym-color-text-muted);">登録されているしおりはまだありません。</div>';

		panel.innerHTML = `
			<div class="ym-toolbar-row ym-my-plans-toolbar">
				<span class="ym-count-label ym-count-with-help">${publicFiltered.length}件 ${buildMiniHelpBtn('shiori')}</span>
				<div class="ym-my-plans-toolbar-actions">
					${myPlansToggleBtnHtml}
					<select id="ym-sort-plans" class="ym-sort-select" aria-label="並び替え">
						<option value="newest" ${state.sortBy.plans === 'newest' ? 'selected' : ''}>新着順</option>
						<option value="likes" ${state.sortBy.plans === 'likes' ? 'selected' : ''}>いいね順</option>
					</select>
				</div>
			</div>
			${publicHtml}
		`;
	}

	function timeToMinutes(timeStr) {
		const m = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})$/);
		if (!m) return -1;
		return Number(m[1]) * 60 + Number(m[2]);
	}

	function minutesToTime(totalMin) {
		const clamped = Math.min(24 * 60 + 45, Math.max(6 * 60, Math.round(totalMin)));
		const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
		const mm = String(clamped % 60).padStart(2, '0');
		return `${hh}:${mm}`;
	}

	function computeEndTime(startStr, durationMin) {
		const startM = timeToMinutes(startStr);
		if (startM < 0) return '';
		return minutesToTime(startM + Math.max(15, Number(durationMin || 60)));
	}

	function floorToZoomStep(timeStr, zoomMin) {
		const m = timeToMinutes(timeStr);
		if (m < 0) return '';
		const step = Number(zoomMin || 60);
		const floored = Math.floor(m / step) * step;
		return minutesToTime(Math.max(6 * 60, Math.min(24 * 60, floored)));
	}

	function buildZoomSlots(zoomMin) {
		const step = Number(zoomMin || 60);
		const slots = [];
		for (let mins = 6 * 60; mins <= 24 * 60; mins += step) {
			slots.push(minutesToTime(mins));
		}
		return slots;
	}

	function isSpotOutsideHoursAt(spot, dateIso, timeStr) {
		if (!spot || !timeStr || !dateIso) return false;
		const desc = getWeekdayDescriptions(spot);
		if (!desc.length) return false;
		const d = new Date(dateIso + 'T00:00:00');
		if (isNaN(d.getTime())) return false;
		const jpDays = ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'];
		const dayName = jpDays[d.getDay()];
		const line = desc.find(l => String(l).includes(dayName));
		if (!line) return false;
		if (line.includes('定休日')) return true;
		if (line.includes('24 時間営業') || line.includes('24時間営業')) return false;
		const match = line.match(/(\d{1,2}):(\d{2})\s*[〜~\-–]\s*(\d{1,2}):(\d{2})/);
		if (!match) return false;
		const openM = Number(match[1]) * 60 + Number(match[2]);
		let closeM = Number(match[3]) * 60 + Number(match[4]);
		if (closeM <= openM) closeM += 24 * 60;
		const tM = timeToMinutes(timeStr);
		if (tM < 0) return false;
		return tM < openM || tM > closeM;
	}

	function resolveItemRouteLink(it, spot, venue) {
		if (spot && ((Number(spot.lat) && Number(spot.lng)) || spot.google_place_id)) {
			return buildGoogleMapsDirUrl(spot.place_name, spot.google_place_id, spot.lat, spot.lng, 'walking');
		}
		if (venue && isVenueLocationShioriItem(it)) {
			const venueQuery = buildVenueGoogleMapsQuery(venue);
			const venuePlaceId = String(venue.google_place_id || '').trim();
			if (venueQuery) {
				return buildGoogleMapsDirUrl(venueQuery, venuePlaceId, 0, 0, 'transit');
			}
			if (Number(venue.lat) && Number(venue.lng)) {
				return buildGoogleMapsDirUrl(getVenueTitle(venue), venuePlaceId, venue.lat, venue.lng, 'transit');
			}
		}
		return '';
	}

	function renderShioriMatrixHtml(plan, daysCount, owner, readonlyPreview = false) {
		const isEditable = owner && !readonlyPreview;
		const dayHeaders = Array.from({ length: daysCount }, (_, i) => {
			const dayNum = i + 1;
			const label = formatPlanDayLabel(plan, dayNum);
			const isLive = isPlanDayLive(plan, dayNum);
			return `<th class="${isLive ? 'is-live-day' : ''}">${escapeHtml(label)}${isLive ? '<span class="ym-live-day-badge">LIVE</span>' : ''}</th>`;
		}).join('');

		const allItems = plan.items || [];
		const rowsHtml = HOURS_LIST.map(hour => {
			const hourPrefix = hour.slice(0, 2);
			const cellsHtml = Array.from({ length: daysCount }, (_, i) => {
				const dayNum = i + 1;
				const cellItems = allItems
					.map((it, idx) => ({ it, idx }))
					.filter(({ it }) => it.item_type !== 'candidate' && Number(it.day_number || 1) === dayNum && String(it.custom_time || '').slice(0, 2) === hourPrefix)
					.sort((a, b) => String(a.it.custom_time || '').localeCompare(String(b.it.custom_time || '')));

				const itemsHtml = cellItems.map(({ it, idx }) => {
					const spot = it.spot_id ? getSpotById(it.spot_id) : null;
					const title = spot ? spot.place_name : (it.custom_title || '予定');
					const timeBadge = (it.custom_time && !it.custom_time.endsWith(':00')) ? `${it.custom_time} ` : '';
					const routeUrl = readonlyPreview ? '' : resolveItemRouteLink(it, spot, getVenueById(plan.venue_id));
					const itemAccent = getShioriItemAccentKey(it, spot);
					return `
						<div class="ym-shiori-matrix-cell-item" data-cat-accent="${itemAccent}">
							<div>${escapeHtml(timeBadge + title)}</div>
							${it.memo ? `<div style="font-weight:400; font-size:10.5px; color:var(--ym-color-text-muted);">${escapeHtml(it.memo)}</div>` : ''}
							${readonlyPreview ? '' : `
								<div style="display:flex; justify-content:space-between; align-items:center; gap:4px; margin-top:2px;">
									${routeUrl ? `<a href="${routeUrl}" target="_blank" rel="noopener" class="ym-shiori-route-link">経路 ↗</a>` : '<span></span>'}
									${isEditable ? `<button type="button" style="border:none; background:none; color:var(--ym-color-text-muted); font-size:10px; cursor:pointer; padding:0;" data-remove-shiori-item="${idx}">削除</button>` : ''}
								</div>
							`}
						</div>
					`;
				}).join('');

				return `
					<td ${readonlyPreview ? '' : `data-matrix-day="${dayNum}" data-matrix-hour="${hour}"`} style="${isEditable ? 'cursor:pointer;' : ''}">
						${itemsHtml || (isEditable ? '<span style="color:var(--ym-color-text-subtle); font-size:10.5px;">＋</span>' : '')}
					</td>
				`;
			}).join('');

			return `
				<tr>
					<td class="ym-shiori-matrix-time">${hour}</td>
					${cellsHtml}
				</tr>
			`;
		}).join('');

		return `
			<div class="ym-shiori-matrix-wrap">
				<table class="ym-shiori-matrix-table">
					<thead>
						<tr>
							<th style="width:52px;">時間</th>
							${dayHeaders}
						</tr>
					</thead>
					<tbody>
						${rowsHtml}
					</tbody>
				</table>
			</div>
		`;
	}

	function getDefaultSlotDurationMinutes(item = null) {
		if (item && String(item.custom_title || '').trim() === 'グッズ受け取り') {
			return 15;
		}
		const zoom = Number(state.shioriZoom || 60);
		if (zoom === 15 || zoom === 30 || zoom === 60) return zoom;
		return 60;
	}

	function resolvePlacementDurationMinutes(item, isAlreadyScheduled = false) {
		if (!item) return getDefaultSlotDurationMinutes(null);
		if (isAlreadyScheduled) {
			return Math.max(15, Number(item.duration_minutes || getDefaultSlotDurationMinutes(item)));
		}
		if (item._manualDuration && Number(item.duration_minutes) > 0) {
			return Number(item.duration_minutes);
		}
		if (String(item.custom_title || '').trim() === 'グッズ受け取り') {
			return Number(item.duration_minutes) > 0 ? Number(item.duration_minutes) : 15;
		}
		return getDefaultSlotDurationMinutes(item);
	}

	const EYE_OPEN_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
	const EYE_CLOSED_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10c2.2 3.2 5.2 4.8 9 4.8s6.8-1.6 9-4.8"/><line x1="6" y1="13.5" x2="4.5" y2="16.5"/><line x1="12" y1="14.8" x2="12" y2="18"/><line x1="18" y1="13.5" x2="19.5" y2="16.5"/></svg>';
	const CLOSE_X_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
	const CHECK_CIRCLE_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
	const CHEVRON_DOWN_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
	const CHEVRON_UP_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>';

	function isSpotAlreadyInPlan(plan, spotId) {
		const sid = Number(spotId || 0);
		if (!plan || !Array.isArray(plan.items) || sid <= 0) return false;
		return plan.items.some(it => it && Number(it.spot_id || 0) === sid);
	}

	function isSpotScheduledInPlan(plan, spotId) {
		const sid = Number(spotId || 0);
		if (!plan || !Array.isArray(plan.items) || sid <= 0) return false;
		return plan.items.some(it => it && !isShioriItemCandidate(it) && Boolean(it.custom_time) && Number(it.spot_id || 0) === sid);
	}

	function getLinkedQuestionsForPlan(plan) {
		if (!plan) return [];
		const planVenueId = Number(plan.venue_id || 0);
		const entries = [];
		(state.questions || []).forEach(q => {
			if (!q) return;
			if (planVenueId > 0 && Number(q.venue_id || 0) !== planVenueId) return;
			if (!isMyQuestion(q) && !isQuestionSaved(q.id)) return;
			const rawAnswers = getAnswersForQuestion(q.id);
			if (!rawAnswers.length) return;
			const seen = new Set();
			const answerSpots = [];
			rawAnswers.forEach(a => {
				if (a && a.spot && !seen.has(Number(a.spot.id))) {
					seen.add(Number(a.spot.id));
					answerSpots.push(a.spot);
				}
			});
			if (!answerSpots.length) return;
			const isDecided = answerSpots.some(sp => isSpotScheduledInPlan(plan, sp.id));
			entries.push({ question: q, answerSpots, isDecided });
		});
		entries.sort((a, b) => {
			if (a.isDecided !== b.isDecided) return a.isDecided ? 1 : -1;
			return Number(b.question.id || 0) - Number(a.question.id || 0);
		});
		return entries;
	}

	function getUnplacedCandidatesForPlan(plan) {
		if (!plan || !Array.isArray(plan.items)) return [];
		const planVenueId = Number(plan.venue_id || 0);
		return plan.items
			.map((it, origIdx) => ({ it, idx: origIdx, origIdx, key: getShioriItemKey(it) }))
			.filter(({ it }) => {
				if (!isShioriItemCandidate(it)) return false;
				if (it.item_type === 'goods' || String(it.custom_title || '').trim() === 'グッズ受け取り') return true;
				const sid = Number(it.spot_id || 0);
				if (sid > 0 && planVenueId > 0) {
					const sp = resolveShioriItemSpot(it);
					if (!sp || Number(sp.venue_id) !== planVenueId) return false;
				}
				return true;
			});
	}

	function getRemainingCandidateCountForPlan(plan) {
		if (!plan) return 0;
		const unplaced = getUnplacedCandidatesForPlan(plan).length;
		const undecidedQs = getLinkedQuestionsForPlan(plan).filter(entry => !entry.isDecided).length;
		return unplaced + undecidedQs;
	}

	function hasUnplacedCandidatesForPlan(plan) {
		return getRemainingCandidateCountForPlan(plan) > 0;
	}

	function renderCandidateSectionsHtml(plan, owner, candidates, resolvedSelectedKey, { fromSheet = false } = {}) {
		const linkedQuestions = getLinkedQuestionsForPlan(plan);
		const sheetAttr = fromSheet ? ' data-from-candidate-sheet="1"' : '';
		const ownHtml = renderCandidateChipsHtml(plan, owner, candidates, resolvedSelectedKey, { fromSheet });
		if (!linkedQuestions.length) {
			return ownHtml;
		}
		const linkedHtml = linkedQuestions.map(({ question, answerSpots, isDecided }) => {
			const qid = Number(question.id);
			const isManualExpanded = state.expandedDecidedQuestionIds.has(qid);
			if (isDecided && !isManualExpanded) {
				return `
					<button type="button" class="ym-linked-q-collapsed-row" data-toggle-decided-question="${qid}" aria-expanded="false">
						<span class="ym-linked-q-check">${CHECK_CIRCLE_SVG}</span>
						<span class="ym-linked-q-collapsed-title">${escapeHtml(question.title)}</span>
						<span class="ym-linked-q-done-badge">予定に追加済</span>
						<span class="ym-linked-q-chevron">${CHEVRON_DOWN_SVG}</span>
					</button>
				`;
			}
			const rowsHtml = answerSpots.map(sp => {
				const accent = getCategoryAccentKey(sp.category);
				const genreLabel = getCategoryObj(sp.category).shortLabel || '';
				const scheduled = isSpotScheduledInPlan(plan, sp.id);
				const candFound = (plan.items || []).find(it => it && isShioriItemCandidate(it) && Number(it.spot_id || 0) === Number(sp.id));
				const candKey = candFound ? getShioriItemKey(candFound) : '';
				const isTapSelected = Boolean(resolvedSelectedKey && candKey && String(resolvedSelectedKey) === String(candKey));
				return `
					<div class="ym-candidate-chip ${isTapSelected ? 'selected-for-tap' : ''}">
						<div class="ym-candidate-chip-label">
							<span class="ym-candidate-chip-name" data-cat-accent="${accent}">${escapeHtml(sp.place_name)}</span>
							<span class="ym-candidate-chip-genre">${escapeHtml(genreLabel)}</span>
						</div>
						<div class="ym-candidate-chip-actions">
							${scheduled ? '<span class="ym-linked-q-done-badge">追加済</span>' : ''}
							${owner ? `<button type="button" class="${isTapSelected ? 'ym-btn-primary is-active' : 'ym-btn-secondary'}" style="padding:3px 8px; font-size:11px;" data-tap-select-question-spot="${sp.id}"${sheetAttr}>${isTapSelected ? '枠をタップ' : '配置'}</button>` : ''}
						</div>
					</div>
				`;
			}).join('');
			return `
				<div class="ym-linked-q-block">
					<div class="ym-linked-q-block-head">
						<span class="ym-linked-q-block-title">${escapeHtml(question.title)}</span>
						${isDecided ? `<button type="button" class="ym-linked-q-collapse-btn" data-toggle-decided-question="${qid}" aria-expanded="true" aria-label="折りたたむ">${CHEVRON_UP_SVG}</button>` : ''}
					</div>
					<div class="ym-candidate-list">${rowsHtml}</div>
				</div>
			`;
		}).join('');
		return `
			<div class="ym-cand-section">
				<div class="ym-cand-section-title">自分の候補</div>
				<div class="ym-candidate-list">${ownHtml}</div>
			</div>
			<div class="ym-cand-section ym-cand-section-linked">
				<div class="ym-cand-section-title">自分の募集・保存した募集</div>
				<div class="ym-linked-q-list">${linkedHtml}</div>
			</div>
		`;
	}

	function addSpotAsCandidateToActivePlan(spotId) {
		if (!state.activeShiori) return false;
		const spot = getSpotById(Number(spotId || 0));
		if (!spot) return false;
		if (isSpotAlreadyInPlan(state.activeShiori, spot.id)) {
			showToast('すでにしおりに追加されています');
			return false;
		}
		if (!Array.isArray(state.activeShiori.items)) state.activeShiori.items = [];
		state.activeShiori.items.push({
			item_type: 'spot',
			status: 'candidate',
			spot_id: Number(spot.id),
			day_number: state.activeShioriDay || 1,
			custom_time: '',
			duration_minutes: 60,
			custom_title: spot.place_name || '',
			memo: ''
		});
		schedulePersistActiveShiori();
		if (state.addCandidateModalOpen) renderAddCandidateModal();
		showToast(`「${spot.place_name}」を候補に追加しました`);
		return true;
	}

	function ensureAddCandidateModalEl() {
		let backdrop = document.getElementById('ym-add-candidate-modal');
		if (!backdrop) {
			backdrop = document.createElement('div');
			backdrop.id = 'ym-add-candidate-modal';
			backdrop.className = 'ym-modal-backdrop';
			backdrop.innerHTML = `
				<div class="ym-modal" role="dialog" aria-modal="true" aria-labelledby="ym-add-cand-modal-title">
					<div class="ym-modal-header">
						<h2 id="ym-add-cand-modal-title" class="ym-modal-title">候補を追加</h2>
						<button type="button" id="ym-add-cand-close-btn" class="ym-close-btn" aria-label="閉じる">×</button>
					</div>
					<div class="ym-add-cand-tabs" role="tablist">
						<button type="button" class="ym-add-cand-tab-btn" data-add-cand-tab="spots" role="tab">おすすめスポット</button>
						<button type="button" class="ym-add-cand-tab-btn" data-add-cand-tab="questions" role="tab">お助け募集</button>
						<button type="button" class="ym-add-cand-tab-btn" data-add-cand-tab="search" role="tab">地図・場所検索</button>
					</div>
					<div id="ym-add-cand-body" class="ym-add-cand-body"></div>
				</div>
			`;
			backdrop.addEventListener('click', e => {
				if (e.target === backdrop || e.target.closest('#ym-add-cand-close-btn')) {
					closeAddCandidateModal();
					return;
				}
				const tabBtn = e.target.closest('[data-add-cand-tab]');
				if (tabBtn) {
					const tab = tabBtn.dataset.addCandTab || 'spots';
					if (tab === 'search') {
						closeAddCandidateModal();
						if (state.activeShiori) {
							openSpotModal({
								mode: 'shiori_candidate',
								modalTitle: 'しおりに予定・候補を追加',
								venueId: state.activeShiori.venue_id
							});
						}
						return;
					}
					state.addCandidateTab = tab;
					renderAddCandidateModal();
					return;
				}
				const addSpotBtn = e.target.closest('[data-add-cand-spot-id]');
				if (addSpotBtn) {
					e.stopPropagation();
					addSpotAsCandidateToActivePlan(Number(addSpotBtn.dataset.addCandSpotId || 0));
				}
			});
			document.body.appendChild(backdrop);
		}
		return backdrop;
	}

	function renderAddCandidateModal() {
		const backdrop = ensureAddCandidateModalEl();
		const plan = state.activeShiori;
		if (!state.addCandidateModalOpen || !plan) {
			backdrop.classList.remove('open');
			return;
		}
		const planVenueId = Number(plan.venue_id || 0);
		backdrop.querySelectorAll('[data-add-cand-tab]').forEach(btn => {
			btn.classList.toggle('active', btn.dataset.addCandTab === state.addCandidateTab);
		});
		const bodyEl = document.getElementById('ym-add-cand-body');
		if (!bodyEl) return;

		if (state.addCandidateTab === 'questions') {
			const venueQs = (state.questions || [])
				.filter(q => q && (planVenueId === 0 || Number(q.venue_id || 0) === planVenueId))
				.map(q => ({ q, answers: getAnswersForQuestion(q.id) }))
				.filter(item => item.answers.length > 0);
			if (!venueQs.length) {
				bodyEl.innerHTML = '<p class="ym-add-cand-empty">この会場のお助け募集に寄せられた回答スポットはまだありません。</p>';
			} else {
				bodyEl.innerHTML = venueQs.map(({ q, answers }) => {
					const seen = new Set();
					const rows = answers.filter(a => a && a.spot && !seen.has(Number(a.spot.id)) && seen.add(Number(a.spot.id))).map(({ spot }) => {
						const added = isSpotAlreadyInPlan(plan, spot.id);
						const accent = getCategoryAccentKey(spot.category);
						return `
							<div class="ym-add-cand-row">
								<div class="ym-add-cand-row-main">
									<span class="ym-candidate-chip-name" data-cat-accent="${accent}">${escapeHtml(spot.place_name)}</span>
									<span class="ym-add-cand-row-meta">${escapeHtml(getCategoryObj(spot.category).shortLabel || '')}</span>
								</div>
								${added
									? '<span class="ym-add-cand-added-badge">追加済</span>'
									: `<button type="button" class="ym-btn-secondary ym-add-cand-btn" data-add-cand-spot-id="${spot.id}">候補に追加</button>`}
							</div>
						`;
					}).join('');
					return `
						<div class="ym-add-cand-q-group">
							<div class="ym-add-cand-q-title">${escapeHtml(q.title)}</div>
							${rows}
						</div>
					`;
				}).join('');
			}
		} else {
			const venueSpots = (state.spots || []).filter(sp => sp && (planVenueId === 0 || Number(sp.venue_id || 0) === planVenueId));
			if (!venueSpots.length) {
				bodyEl.innerHTML = '<p class="ym-add-cand-empty">この会場のおすすめスポットはまだ登録されていません。</p>';
			} else {
				bodyEl.innerHTML = venueSpots.map(spot => {
					const added = isSpotAlreadyInPlan(plan, spot.id);
					const accent = getCategoryAccentKey(spot.category);
					return `
						<div class="ym-add-cand-row">
							<div class="ym-add-cand-row-main">
								<span class="ym-candidate-chip-name" data-cat-accent="${accent}">${escapeHtml(spot.place_name)}</span>
								<span class="ym-add-cand-row-meta">${escapeHtml(getCategoryObj(spot.category).shortLabel || '')}</span>
							</div>
							${added
								? '<span class="ym-add-cand-added-badge">追加済</span>'
								: `<button type="button" class="ym-btn-secondary ym-add-cand-btn" data-add-cand-spot-id="${spot.id}">候補に追加</button>`}
						</div>
					`;
				}).join('');
			}
		}
		backdrop.classList.add('open');
	}

	function openAddCandidateModal(initialTab = 'spots') {
		if (!state.activeShiori) return;
		state.addCandidateTab = initialTab;
		state.addCandidateModalOpen = true;
		renderAddCandidateModal();
	}

	function closeAddCandidateModal() {
		state.addCandidateModalOpen = false;
		const backdrop = document.getElementById('ym-add-candidate-modal');
		if (backdrop) backdrop.classList.remove('open');
	}

	function renderCandidateChipsHtml(plan, owner, candidates, resolvedSelectedKey, { fromSheet = false } = {}) {
		if (!candidates.length) {
			return '<span style="font-size:12.5px; color:var(--ym-color-text-muted);">候補は空です。「おすすめスポット」のしおりマークまたは「＋ 予定追加」から追加できます。</span>';
		}
		const sheetAttr = fromSheet ? ' data-from-candidate-sheet="1"' : '';
		const candDurChoices = [15, 30, 45, 60, 90, 120];
		return candidates.map(({ it, key }) => {
			const spot = resolveShioriItemSpot(it);
			const label = String(it.custom_title || '').trim() || (spot ? spot.place_name : '候補の場所');
			const accent = getShioriItemAccentKey(it, spot);
			const genreLabel = getShioriItemGenreLabel(it, spot);
			const dur = resolvePlacementDurationMinutes(it, false);
			const isTapSelected = Boolean(resolvedSelectedKey && String(resolvedSelectedKey) === String(key || ''));
			const isDetailExpanded = Boolean(owner && state.expandedCandidateKey && String(state.expandedCandidateKey) === String(key || ''));
			const defaultCandStart = String(it._prefStartTime || it.custom_time || '12:00');
			const defaultCandEnd = String(it._prefEndTime || '') || computeEndTime(defaultCandStart, dur);
			const candStartOpts = QUARTER_HOURS_OPTIONS.map(t => `<option value="${t}" ${t === defaultCandStart ? 'selected' : ''}>${t}</option>`).join('');
			const candEndOpts = QUARTER_HOURS_OPTIONS.map(t => `<option value="${t}" ${t === defaultCandEnd ? 'selected' : ''}>${t}</option>`).join('');
			const detailBoxHtml = isDetailExpanded ? `
				<div class="ym-candidate-detail-box">
					<div style="margin-bottom:6px;">
						<input type="text" class="ym-cal-inline-title-input" maxlength="80" value="${escapeHtml(it.custom_title || '')}" placeholder="予定内容（空欄で場所名）" data-cand-title-key="${escapeHtml(key)}">
					</div>
					${spot && spot.business_hours ? `<div class="ym-candidate-detail-meta">営業時間: ${escapeHtml(spot.business_hours)}</div>` : ''}
					${spot && spot.address ? `<div class="ym-candidate-detail-meta">住所: ${escapeHtml(spot.address)}</div>` : ''}
					<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-top:6px;">
						<label style="font-size:11px;">開始: <select class="ym-sort-select" data-cand-start-key="${escapeHtml(key)}">${candStartOpts}</select></label>
						<label style="font-size:11px;">終了: <select class="ym-sort-select" data-cand-end-key="${escapeHtml(key)}">${candEndOpts}</select></label>
					</div>
					<div class="ym-duration-pills" style="margin-top:4px;">
						${candDurChoices.map(d => `<button type="button" class="ym-duration-pill ${dur === d ? 'active' : ''}" data-cand-dur-key="${escapeHtml(key)}" data-cand-dur-val="${d}">${d}分</button>`).join('')}
					</div>
					<div style="margin-top:6px;">
						<textarea class="ym-textarea ym-slot-memo-input" rows="2" maxlength="200" placeholder="メモ（集合場所・食べたいメニュー・持ち物など）" data-cand-memo-key="${escapeHtml(key)}">${escapeHtml(it.memo || '')}</textarea>
					</div>
					<div style="display:flex; justify-content:flex-end; gap:6px; margin-top:6px;">
						<button type="button" class="ym-btn-secondary" style="padding:3px 10px; font-size:11px;" data-close-candidate-detail="1">閉じる</button>
						<button type="button" class="ym-btn-primary" style="padding:3px 10px; font-size:11px;" data-cand-schedule-key="${escapeHtml(key)}">予定に追加</button>
					</div>
				</div>
			` : '';
			return `
				<div class="ym-candidate-chip-wrap">
					<div class="ym-candidate-chip ${isTapSelected ? 'selected-for-tap' : ''} ${isDetailExpanded ? 'is-detail-open' : ''}">
						<button type="button" class="ym-candidate-chip-label ym-candidate-chip-trigger" data-toggle-candidate-detail="${escapeHtml(key)}" aria-expanded="${isDetailExpanded ? 'true' : 'false'}">
							<span class="ym-candidate-chip-name" data-cat-accent="${accent}">${escapeHtml(label)}</span>
							<span class="ym-candidate-chip-genre">${escapeHtml(genreLabel)}</span>
						</button>
						<div class="ym-candidate-chip-actions">
							${owner ? `<button type="button" class="ym-btn-secondary" style="padding:2px 6px; font-size:10.5px;" data-cycle-candidate-duration="${escapeHtml(key)}" title="タップで所要時間を変更">${dur}分</button>` : `<span style="font-size:10.5px; color:var(--ym-color-text-muted);">${dur}分</span>`}
							${owner ? `<button type="button" class="${isTapSelected ? 'ym-btn-primary is-active' : 'ym-btn-secondary'}" style="padding:3px 8px; font-size:11px;" data-tap-select-candidate="${escapeHtml(key)}"${sheetAttr}>${isTapSelected ? '枠をタップ' : '配置'}</button>` : ''}
						</div>
					</div>
					${detailBoxHtml}
				</div>
			`;
		}).join('');
	}

	function ensureCandidateBottomSheetEl() {
		let backdrop = document.getElementById('ym-candidate-sheet-backdrop');
		if (!backdrop) {
			backdrop = document.createElement('div');
			backdrop.id = 'ym-candidate-sheet-backdrop';
			backdrop.className = 'ym-candidate-sheet-backdrop';
			backdrop.setAttribute('aria-hidden', 'true');
			backdrop.innerHTML = `
				<div class="ym-candidate-sheet" role="dialog" aria-modal="true" aria-labelledby="ym-candidate-sheet-title">
					<div class="ym-candidate-sheet-head">
						<div class="ym-candidate-sheet-head-left">
							<h3 id="ym-candidate-sheet-title" class="ym-candidate-sheet-title">候補一覧</h3>
							${buildMiniHelpBtn('shiori')}
						</div>
						<div class="ym-candidate-sheet-head-right">
							<button type="button" id="ym-sheet-add-cand-btn" class="ym-btn-secondary ym-sheet-add-cand-btn">＋ 候補を追加</button>
							<button type="button" id="ym-candidate-sheet-close-btn" class="ym-candidate-sheet-close-btn" aria-label="閉じる" title="閉じる">${CLOSE_X_SVG}</button>
						</div>
					</div>
					<div class="ym-candidate-sheet-hint">「配置」→時間枠タップで登録／候補タップで詳細設定も可</div>
					<div id="ym-candidate-sheet-body" class="ym-candidate-sheet-body"></div>
				</div>
			`;
			backdrop.addEventListener('click', e => {
				if (e.target.closest('#ym-sheet-add-cand-btn')) {
					e.stopPropagation();
					closeCandidateBottomSheet({ resetReopenFlag: false });
					openAddCandidateModal('spots');
					return;
				}
				if (e.target.closest('[data-sheet-empty-add]')) {
					e.stopPropagation();
					closeCandidateBottomSheet({ resetReopenFlag: false });
					openAddCandidateModal('spots');
					return;
				}
				if (e.target === backdrop || e.target.closest('#ym-candidate-sheet-close-btn')) {
					closeCandidateBottomSheet({ resetReopenFlag: true });
				}
			});
			document.body.appendChild(backdrop);
		}
		return backdrop;
	}

	function updateCandidateSheetMaxHeight() {
		const sheetEl = document.querySelector('#ym-candidate-sheet-backdrop .ym-candidate-sheet');
		if (!sheetEl) return;
		if (!state.candidateSheetOpen) {
			sheetEl.style.maxHeight = '';
			return;
		}
		const mapWrap = document.getElementById('ym-map-wrap') || document.querySelector('.ym-map-wrap');
		if (!state.mapCollapsed && state.viewMode !== 'mypage' && mapWrap) {
			const rect = mapWrap.getBoundingClientRect();
			if (rect.height > 0 && rect.bottom > 0 && rect.bottom < window.innerHeight) {
				const defaultMax = Math.floor(window.innerHeight * 0.6);
				const available = Math.floor(window.innerHeight - rect.bottom - 8);
				const clamped = Math.min(defaultMax, Math.max(200, available));
				sheetEl.style.maxHeight = `${clamped}px`;
				return;
			}
		}
		sheetEl.style.maxHeight = '';
	}

	window.addEventListener('resize', createRafThrottle(() => {
		if (state.candidateSheetOpen) {
			updateCandidateSheetMaxHeight();
		}
	}));

	function renderCandidateBottomSheet() {
		const backdrop = ensureCandidateBottomSheetEl();
		if (!state.candidateSheetOpen || !isShioriEditing() || !state.activeShiori) {
			backdrop.classList.remove('open');
			backdrop.setAttribute('aria-hidden', 'true');
			document.body.classList.remove('ym-candidate-sheet-open');
			return;
		}
		const plan = state.activeShiori;
		const owner = isShioriOwner(plan);
		const candidates = getUnplacedCandidatesForPlan(plan);
		const linkedQuestions = getLinkedQuestionsForPlan(plan);
		const totalCount = getRemainingCandidateCountForPlan(plan);
		const titleEl = document.getElementById('ym-candidate-sheet-title');
		const bodyEl = document.getElementById('ym-candidate-sheet-body');
		if (titleEl) titleEl.textContent = totalCount > 0 ? `候補一覧 (${totalCount})` : '候補一覧';
		if (bodyEl) {
			if (!candidates.length && !linkedQuestions.length) {
				bodyEl.innerHTML = `
					<div class="ym-candidate-sheet-empty">
						<p>まだ候補がありません。おすすめスポット・お助け募集・地図検索から追加できます。</p>
						<button type="button" class="ym-btn-primary" data-sheet-empty-add="1">＋ 候補を追加</button>
					</div>
				`;
			} else {
				const placingFound = (owner && state.selectedCandidateKey) ? findShioriItemByKey(plan, state.selectedCandidateKey) : null;
				const resolvedKey = (placingFound && isShioriItemCandidate(placingFound.item)) ? getShioriItemKey(placingFound.item) : '';
				bodyEl.innerHTML = renderCandidateSectionsHtml(plan, owner, candidates, resolvedKey, { fromSheet: true });
			}
		}
		backdrop.classList.add('open');
		backdrop.setAttribute('aria-hidden', 'false');
		document.body.classList.add('ym-candidate-sheet-open');
		updateCandidateSheetMaxHeight();
	}

	function openCandidateBottomSheet() {
		if (!isShioriEditing() || !state.activeShiori) return;
		state.candidateSheetOpen = true;
		renderCandidateBottomSheet();
	}

	function syncPlacingBanner() {
		let banner = document.getElementById('ym-placing-banner');
		const active = isShioriEditing() && Boolean(state.activeShiori) && Boolean(state.selectedCandidateKey);
		const found = active ? findShioriItemByKey(state.activeShiori, state.selectedCandidateKey) : null;
		const item = (found && isShioriItemCandidate(found.item)) ? found.item : null;

		if (!item) {
			if (banner) banner.classList.remove('open');
			return;
		}
		if (!banner) {
			banner = document.createElement('div');
			banner.id = 'ym-placing-banner';
			banner.className = 'ym-placing-banner';
			banner.setAttribute('role', 'status');
			banner.setAttribute('aria-live', 'polite');
			banner.addEventListener('click', e => {
				if (e.target.closest('#ym-placing-cancel-btn')) {
					e.preventDefault();
					e.stopPropagation();
					state.selectedCandidateKey = null;
					state.shouldReopenCandidateSheetAfterPlace = false;
					rerenderCurrentShioriHost();
				}
			});
			document.body.appendChild(banner);
		}
		const spot = resolveShioriItemSpot(item);
		const name = String(item.custom_title || '').trim() || (spot ? spot.place_name : '候補の場所');
		const dur = resolvePlacementDurationMinutes(item, false);
		banner.innerHTML = `
			<div class="ym-placing-banner-main">
				<div class="ym-placing-banner-title-row">
					<span class="ym-placing-banner-name">${escapeHtml(name)}</span>
					${dur ? `<span class="ym-placing-banner-dur">${dur}分</span>` : ''}
				</div>
				<div class="ym-placing-banner-sub">入れたい時間枠をタップ</div>
			</div>
			<button type="button" id="ym-placing-cancel-btn" class="ym-placing-cancel-btn" aria-label="配置をキャンセル">キャンセル</button>
		`;
		banner.classList.add('open');
	}

	function closeCandidateBottomSheet({ resetReopenFlag = false } = {}) {
		state.candidateSheetOpen = false;
		if (resetReopenFlag) {
			state.shouldReopenCandidateSheetAfterPlace = false;
		}
		const backdrop = document.getElementById('ym-candidate-sheet-backdrop');
		if (backdrop) {
			backdrop.classList.remove('open');
			backdrop.setAttribute('aria-hidden', 'true');
			const sheetEl = backdrop.querySelector('.ym-candidate-sheet');
			if (sheetEl) sheetEl.style.maxHeight = '';
		}
		document.body.classList.remove('ym-candidate-sheet-open');
	}

	function renderPublicStatusEyeIcon(isPublic) {
		const pub = Boolean(Number(isPublic));
		const label = pub ? '公開中' : '非公開';
		return `<span class="ym-public-eye-icon ${pub ? 'is-public' : 'is-private'}" role="img" aria-label="${label}" title="${label}">${pub ? EYE_OPEN_SVG : EYE_CLOSED_SVG}</span>`;
	}

	function renderShioriWorkspace(panel, plan) {
		const v = getVenueById(plan.venue_id);
		const owner = isShioriOwner(plan);
		const isEditMode = owner && isShioriEditing();
		const isMypageFs = state.viewMode === 'mypage' && state.mypageShioriFullscreen;
		const daysCount = Math.max(1, Number(plan.days_count || 1));
		if (state.activeShioriDay > daysCount) state.activeShioriDay = 1;
		if (daysCount <= 1 && state.shioriViewMode === 'matrix') {
			state.shioriViewMode = 'day';
		}

		const dayTabsHtml = Array.from({ length: daysCount }, (_, i) => {
			const dayNum = i + 1;
			const label = formatPlanDayLabel(plan, dayNum);
			const isLive = isPlanDayLive(plan, dayNum);
			const isActive = state.shioriViewMode === 'day' && state.activeShioriDay === dayNum;
			return `<button type="button" class="ym-day-tab ${isLive ? 'is-live-day' : ''} ${isActive ? 'active' : ''}" data-shiori-day="${dayNum}">${escapeHtml(label)}${isLive ? '<span class="ym-live-day-badge">LIVE</span>' : ''}</button>`;
		}).join('');

		const currentDayDate = getPlanDayIso(plan, state.activeShioriDay);
		const isLiveDay = isPlanDayLive(plan, state.activeShioriDay);
		const openSlot = (v && v.open_time) ? floorToZoomStep(v.open_time, state.shioriZoom) : '';
		const startSlot = (v && v.start_time) ? floorToZoomStep(v.start_time, state.shioriZoom) : '';

		const allItems = plan.items || [];
		const candidates = getUnplacedCandidatesForPlan(plan);

		const dayScheduled = allItems
			.map((it, origIdx) => ({ it, idx: origIdx, origIdx, key: getShioriItemKey(it) }))
			.filter(({ it }) => !isShioriItemCandidate(it) && Number(it.day_number || 1) === state.activeShioriDay && it.custom_time);

		const placingFound = (owner && state.selectedCandidateKey) ? findShioriItemByKey(plan, state.selectedCandidateKey) : null;
		const placingItem = (placingFound && isShioriItemCandidate(placingFound.item)) ? placingFound.item : null;
		const resolvedSelectedKey = placingItem ? getShioriItemKey(placingItem) : '';
		if (resolvedSelectedKey && state.selectedCandidateKey !== resolvedSelectedKey) {
			state.selectedCandidateKey = resolvedSelectedKey;
		}
		const placingSpot = placingItem ? resolveShioriItemSpot(placingItem) : null;
		const placingTarget = (isEditMode && resolvedSelectedKey)
			? resolveSelectedCandidateTarget(plan, resolvedSelectedKey)
			: null;

		const candidatesHtml = renderCandidateSectionsHtml(plan, owner, candidates, resolvedSelectedKey, { fromSheet: false });

		const timelineSlots = buildZoomSlots(state.shioriZoom);
		const slotIndexMap = new Map(timelineSlots.map((s, i) => [s, i]));
		const durChoices = [15, 30, 45, 60, 90, 120];

		const renderInlineItemsHtml = (eventsList, slotKey) => {
			const slotDraft = (state.pendingSlotAddDraft && state.pendingSlotAddDraft.slot === slotKey) ? state.pendingSlotAddDraft : null;
			const draftPlace = slotDraft && slotDraft.selectedPlace ? slotDraft.selectedPlace : null;
			const defaultStartVal = (slotDraft && slotDraft.start) ? slotDraft.start : slotKey;
			const defaultEndVal = (slotDraft && slotDraft.end) ? slotDraft.end : computeEndTime(defaultStartVal, getDefaultSlotDurationMinutes(null));
			const startOptsQuick = QUARTER_HOURS_OPTIONS.map(t => `<option value="${t}" ${t === defaultStartVal ? 'selected' : ''}>${t}</option>`).join('');
			const endOptsQuick = QUARTER_HOURS_OPTIONS.map(t => `<option value="${t}" ${t === defaultEndVal ? 'selected' : ''}>${t}</option>`).join('');

			const quickOptions = [];
			const seenQuickSpotIds = new Set();
			candidates.forEach(({ it, idx }) => {
				if (!isShioriItemCandidate(it)) return;
				const sid = Number(it.spot_id || 0);
				if (sid > 0) {
					if (seenQuickSpotIds.has(sid)) return;
					seenQuickSpotIds.add(sid);
				}
				const sp = resolveShioriItemSpot(it);
				const label = String(it.custom_title || '').trim() || (sp ? sp.place_name : '候補の場所');
				quickOptions.push(`<option value="cand:${idx}">${escapeHtml(label)}</option>`);
			});
			const wishSpots = Array.from(state.wishlistSpotIds)
				.map(id => getSpotById(id))
				.filter(sp => sp && (planVenueId <= 0 || Number(sp.venue_id) === planVenueId));

			const defaultQuickMode = (draftPlace || quickOptions.length) ? 'candidate' : 'free';
			const quickAddHtml = owner
				? `
					<div class="ym-slot-quick-add" style="margin-top:0; padding-top:0; border-top:none;">
						<div class="ym-cal-event-head" style="margin-bottom:8px;">
							<input type="text" class="ym-cal-inline-title-input" data-quick-add-free-title="1" maxlength="80" value="${escapeHtml(slotDraft ? (slotDraft.title || '') : '')}" placeholder="予定内容（空欄で場所名）">
							<div class="ym-cal-event-head-actions">
								<button type="button" class="ym-btn-primary ym-cal-event-edit-btn" data-close-slot-detail="1">閉じる</button>
							</div>
						</div>
						<div class="ym-cat-radio-grid" style="margin-bottom:6px;">
							<label class="ym-cat-radio-card"><input type="radio" name="ym-quick-add-mode-${escapeHtml(slotKey)}" value="candidate" data-quick-add-mode="candidate" ${defaultQuickMode === 'candidate' ? 'checked' : ''}><span>場所を登録する</span></label>
							<label class="ym-cat-radio-card"><input type="radio" name="ym-quick-add-mode-${escapeHtml(slotKey)}" value="free" data-quick-add-mode="free" ${defaultQuickMode === 'free' ? 'checked' : ''}><span>場所を登録しない</span></label>
						</div>
						<div data-quick-add-panel="candidate" ${defaultQuickMode === 'candidate' ? '' : 'hidden'} style="margin-bottom:6px;">
							${draftPlace ? `
								<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 8px; margin-bottom:6px; background:#f0f0f0; border:1px solid #dddddd; border-radius:4px; font-size:11.5px;">
									<span style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">選択中の場所: <strong>${escapeHtml(draftPlace.place_name || '指定した場所')}</strong></span>
									<button type="button" class="ym-btn-secondary" style="padding:2px 8px; font-size:11px; flex-shrink:0;" data-clear-slot-draft-place="1">解除</button>
								</div>
							` : (quickOptions.length ? `
								<select class="ym-sort-select" style="width:100%;" data-quick-add-candidate="1" aria-label="しおり候補から選択">
									${quickOptions.join('')}
								</select>
							` : '<div style="font-size:11.5px; color:var(--ym-color-text-muted); padding:4px 0;">選択できる候補がありません。</div>')}
							<div style="margin-top:6px;">
								<button type="button" class="ym-btn-secondary" style="width:100%;" data-slot-add-item="${escapeHtml(slotKey)}">${draftPlace ? '場所を変更する' : '候補以外の場所を追加する'}</button>
							</div>
						</div>
						<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">
							<label style="font-size:11px;">開始: <select class="ym-sort-select" data-quick-add-start="1">${startOptsQuick}</select></label>
							<label style="font-size:11px;">終了: <select class="ym-sort-select" data-quick-add-end="1">${endOptsQuick}</select></label>
						</div>
						<textarea class="ym-textarea" rows="2" maxlength="200" style="width:100%; margin-bottom:6px; font-size:12px;" data-quick-add-memo="1" placeholder="メモ（任意：集合場所・持ち物など）">${escapeHtml(slotDraft ? (slotDraft.memo || '') : '')}</textarea>
						<button type="button" class="ym-btn-primary" style="width:100%; padding:6px 10px; font-size:12px;" data-quick-add-unified-submit="1" data-current-mode="${defaultQuickMode}">予定を追加</button>
					</div>
				`
				: '';

			const editableSpotMap = new Map();
			candidates.forEach(({ it }) => {
				const sp = resolveShioriItemSpot(it);
				if (sp && Number(sp.id) > 0) editableSpotMap.set(Number(sp.id), sp);
			});
			wishSpots.forEach(sp => {
				if (sp && Number(sp.id) > 0) editableSpotMap.set(Number(sp.id), sp);
			});

			const itemsHtml = eventsList.length
				? eventsList.map(({ it, idx, key }) => {
					const itemKey = key || getShioriItemKey(it);
					const sid = Number(it.spot_id || 0);
					const spot = resolveShioriItemSpot(it);
					if (spot && sid > 0 && !editableSpotMap.has(sid)) editableSpotMap.set(sid, spot);
					const title = String(it.custom_title || '').trim() || (spot ? spot.place_name : '予定');
					const isProtected = isProtectedLiveScheduleItem(it);
					const isGoods = it.item_type === 'goods' || String(it.custom_title || '').trim() === 'グッズ受け取り';
					const hasPrivatePlace = sid === 0 && Boolean(it.place && (it.place.place_name || Number(it.place.lat) || Number(it.place.lng)));
					const isFreeCustom = sid === 0 && !hasPrivatePlace && !isProtected && !isGoods;
					const routeUrl = isFreeCustom ? '' : resolveItemRouteLink(it, spot, v);
					const placeUrl = hasPrivatePlace ? buildGoogleMapsPlaceUrl(it.place) : '';
					const dur = Number(it.duration_minutes || 15);
					const endVal = it.end_time || computeEndTime(it.custom_time, dur);
					const outsideHours = isSpotOutsideHoursAt(spot, currentDayDate, it.custom_time);
					const officialTimeNote = (isLiveDay && v && (String(it.custom_title || '').endsWith('開場') || String(it.custom_title || '').endsWith('開演')))
						? `<div class="ym-official-schedule-note">公式スケジュール：${v.open_time ? '開場 ' + escapeHtml(v.open_time) : ''}${(v.open_time && v.start_time) ? ' / ' : ''}${v.start_time ? '開演 ' + escapeHtml(v.start_time) : ''}</div>`
						: '';
					const startOpts = QUARTER_HOURS_OPTIONS.map(t => `<option value="${t}" ${t === it.custom_time ? 'selected' : ''}>${t}</option>`).join('');
					const endOpts = QUARTER_HOURS_OPTIONS.map(t => `<option value="${t}" ${t === endVal ? 'selected' : ''}>${t}</option>`).join('');
					const spotSelectOpts = [
						`<option value="none" ${(sid === 0 && !hasPrivatePlace) ? 'selected' : ''}>場所なし（自由予定）</option>`,
						...(hasPrivatePlace ? [`<option value="private" selected>${escapeHtml((it.place && it.place.place_name) || '指定した場所')}（しおり限定）</option>`] : []),
						...Array.from(editableSpotMap.values()).map(sp => `<option value="spot:${sp.id}" ${Number(sp.id) === sid ? 'selected' : ''}>${escapeHtml(sp.place_name)}</option>`)
					].join('');
					return `
						<div class="ym-cal-inline-item">
							${(owner && !isProtected && eventsList.length > 1) ? `
								<div style="margin-bottom:6px;">
									<input type="text" class="ym-cal-inline-title-input" maxlength="80" value="${escapeHtml(it.custom_title || '')}" placeholder="予定内容（空欄で場所名）" data-slot-title-idx="${idx}">
								</div>
							` : ''}
							${(owner && !isProtected && !isGoods) ? `
								<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:6px;">
									<label style="font-size:11px; display:flex; align-items:center; gap:6px; flex:1; min-width:160px;">場所:
										<select class="ym-sort-select" style="flex:1; min-width:0;" data-slot-spot-idx="${idx}">${spotSelectOpts}</select>
									</label>
									<button type="button" class="ym-btn-secondary" style="padding:3px 8px; font-size:11px; flex-shrink:0;" data-edit-item-map-idx="${idx}">${(sid > 0 || hasPrivatePlace) ? '地図で変更' : '地図で場所を選ぶ'}</button>
								</div>
							` : ''}
							<div class="ym-cal-event-head">
								${(!owner || isProtected) ? `<strong>${escapeHtml(title)}</strong>` : `<span style="font-size:11px; color:var(--ym-color-text-muted);">${isGoods ? 'グッズ受け取り' : ''}</span>`}
								<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
									${placeUrl ? `<a href="${placeUrl}" target="_blank" rel="noopener noreferrer" class="ym-shiori-route-link" style="margin:0;">Googleマップ ↗</a>` : ''}
									${routeUrl ? `<a href="${routeUrl}" target="_blank" rel="noopener noreferrer" class="ym-shiori-route-link" style="margin:0;">経路 ↗</a>` : ''}
									${buildGcalItemLinkHtml(plan, it, spot, true)}
									${(owner && !isProtected) ? ((sid > 0 || isGoods) ? `<button type="button" class="ym-shiori-cancel-item-btn" data-cancel-shiori-item-key="${escapeHtml(itemKey)}">候補に戻す</button>` : `<button type="button" class="ym-shiori-edit-trash-btn" data-cancel-shiori-item-key="${escapeHtml(itemKey)}" aria-label="予定を削除" title="予定を削除">${TRASH_SVG}</button>`) : ''}
								</div>
							</div>
							${officialTimeNote}
							${outsideHours ? '<div class="ym-hours-warning">営業時間外または定休日の可能性があります</div>' : ''}
							${owner ? `
								<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-top:6px;">
									<label style="font-size:11px;">開始: <select class="ym-sort-select" data-slot-start-idx="${idx}">${startOpts}</select></label>
									<label style="font-size:11px;">終了: <select class="ym-sort-select" data-slot-end-idx="${idx}">${endOpts}</select></label>
								</div>
								<div class="ym-duration-pills">
									${durChoices.map(d => `<button type="button" class="ym-duration-pill ${dur === d ? 'active' : ''}" data-slot-dur-idx="${idx}" data-slot-dur-val="${d}">${d}分</button>`).join('')}
								</div>
								<div style="margin-top:6px;">
									<textarea class="ym-textarea ym-slot-memo-input" rows="2" maxlength="200" placeholder="待ち合わせ場所・予約番号・持ち物などの予定メモ" data-slot-memo-idx="${idx}">${escapeHtml(it.memo || '')}</textarea>
								</div>
							` : `
								<div style="font-size:11.5px; color:var(--ym-color-text-muted); margin-top:4px;">${escapeHtml(it.custom_time)}〜${escapeHtml(endVal)}（${dur}分）</div>
								${it.memo ? `<div style="font-size:11.5px; color:var(--ym-color-text); margin-top:4px; white-space:pre-wrap;">${escapeHtml(it.memo)}</div>` : ''}
							`}
						</div>
					`;
				}).join('')
				: '';

			return `
				<div class="ym-cal-inline-detail">
					${itemsHtml}
					${eventsList.length === 0 ? quickAddHtml : ''}
				</div>
			`;
		};

		const positionedEvents = dayScheduled
			.map(({ it, idx, origIdx, key }) => {
				const resolvedIdx = Number.isInteger(origIdx) ? origIdx : idx;
				const itemKey = key || getShioriItemKey(it);
				const startSlotKey = floorToZoomStep(it.custom_time, state.shioriZoom);
				const startIdx = slotIndexMap.has(startSlotKey) ? slotIndexMap.get(startSlotKey) : 0;
				const startM = timeToMinutes(it.custom_time);
				const dur = Number(it.duration_minutes || 15);
				const endStr = it.end_time || computeEndTime(it.custom_time, dur);
				const parsedEndM = timeToMinutes(endStr);
				const endM = (parsedEndM > startM) ? parsedEndM : (startM + dur);
				const slotStartM = timeToMinutes(timelineSlots[startIdx]);
				const rawSpan = Math.max(1, Math.ceil((endM - slotStartM) / state.shioriZoom));
				const span = Math.min(rawSpan, timelineSlots.length - startIdx);
				return { it, idx: resolvedIdx, origIdx: resolvedIdx, key: itemKey, startIdx, endIdx: startIdx + span, startSlotKey, endStr };
			})
			.sort((a, b) => (a.startIdx - b.startIdx) || String(a.it.custom_time || '').localeCompare(String(b.it.custom_time || '')));

		const eventGroups = [];
		positionedEvents.forEach(ev => {
			const prev = eventGroups[eventGroups.length - 1];
			if (prev && ev.startIdx < prev.endIdx) {
				prev.endIdx = Math.max(prev.endIdx, ev.endIdx);
				prev.items.push(ev);
			} else {
				eventGroups.push({
					key: ev.startSlotKey,
					startIdx: ev.startIdx,
					endIdx: ev.endIdx,
					items: [ev]
				});
			}
		});

		const occupiedSlotIndexes = new Set();
		eventGroups.forEach(g => {
			for (let r = g.startIdx; r < g.endIdx; r++) occupiedSlotIndexes.add(r);
		});

		const isPlacingMode = Boolean(owner && placingItem);
		const zoomStepMin = Number(state.shioriZoom || 60);
		const gridBgHtml = timelineSlots.map((slot, rowIdx) => {
			const gridRow = rowIdx + 1;
			const isHourHead = slot.endsWith(':00');
			const tapReadyClass = isPlacingMode ? 'tap-target-ready' : '';
			const quarterClass = isHourHead ? '' : 'ym-cal-row-quarter';
			let slotHoursStatus = 'unknown';
			if (isPlacingMode && placingSpot && currentDayDate) {
				const slotStartMin = timeToMinutes(slot);
				if (slotStartMin >= 0) {
					slotHoursStatus = getSlotOpenStatusForCandidate(placingSpot, currentDayDate, slotStartMin, slotStartMin + zoomStepMin);
				}
			}
			const slotHoursClass = slotHoursStatus === 'open'
				? 'is-slot-open'
				: (slotHoursStatus === 'closed' ? 'is-slot-closed' : '');
			const slotHoursBadgeHtml = !occupiedSlotIndexes.has(rowIdx)
				? (slotHoursStatus === 'open'
					? '<span class="ym-slot-hours-badge is-open">営業中</span>'
					: (slotHoursStatus === 'closed' ? '<span class="ym-slot-hours-badge is-closed">時間外</span>' : ''))
				: '';
			const isEmptySelected = !isPlacingMode && !occupiedSlotIndexes.has(rowIdx) && state.selectedShioriSlot === slot;
			const hintText = !occupiedSlotIndexes.has(rowIdx)
				? (owner ? (isPlacingMode ? 'タップしてここに配置' : (isHourHead ? '予定を追加' : '')) : '')
				: '';

			return `
				<div class="ym-cal-hour ${quarterClass}" style="grid-row:${gridRow};">
					<span>${slot}</span>
				</div>
				<div class="ym-cal-row ym-cal-slot-bg ${quarterClass} ${tapReadyClass} ${slotHoursClass}" style="grid-row:${gridRow};" data-cal-hour="${slot}">
					${isEmptySelected
						? `<div style="width:100%;">${renderInlineItemsHtml([], slot)}</div>`
						: `${hintText ? `<span class="ym-cal-empty-hint">${hintText}</span>` : ''}${slotHoursBadgeHtml}`}
				</div>
			`;
		}).join('');

		const editNumbering = buildShioriNumberedPinEntries(plan, { showAllDays: false, activeDay: state.activeShioriDay });
		const gridEventsHtml = eventGroups.map(g => {
			const span = Math.max(1, g.endIdx - g.startIdx);
			const isOpen = state.selectedShioriSlot === g.key;
			const first = g.items[0];
			const firstSpot = resolveShioriItemSpot(first.it);
			const firstTitle = String(first.it.custom_title || '').trim() || (firstSpot ? firstSpot.place_name : '予定');
			const step = Number(state.shioriZoom || 60);
			const fStartM = timeToMinutes(first.it.custom_time);
			const fEndM = timeToMinutes(first.endStr);
			const firstIsGoods = first.it.item_type === 'goods' || String(first.it.custom_title || '').trim() === 'グッズ受け取り';
			const alignsToScale = (fStartM >= 0 && fStartM % step === 0) && (fEndM >= 0 && fEndM % step === 0);
			const headerLabel = g.items.length === 1
				? ((alignsToScale || firstIsGoods)
					? escapeHtml(firstTitle)
					: `${escapeHtml(first.it.custom_time)}${first.endStr ? '〜' + escapeHtml(first.endStr) : ''} ${escapeHtml(firstTitle)}`)
				: `${escapeHtml(first.it.custom_time)} ${escapeHtml(firstTitle)} ほか${g.items.length - 1}件`;

			const firstMemoItem = g.items.find(ev => ev.it && String(ev.it.memo || '').trim() !== '');
			const memoPreview = firstMemoItem ? String(firstMemoItem.it.memo).trim() : '';

			const firstAccent = getShioriItemAccentKey(first.it, firstSpot);
			const isInlineTitleEditable = isEditMode && isOpen && g.items.length === 1 && !isProtectedLiveScheduleItem(first.it);
			const editSeqBadgeHtml = renderShioriSeqBadgeHtml(editNumbering.byItemIndex.get(first.idx));
			return `
				<div class="ym-cal-event-card ym-cal-event-block ${isOpen ? 'is-detail-open' : ''}" data-cat-accent="${firstAccent}" style="grid-row:${g.startIdx + 1} / span ${span};" data-open-slot-detail="${g.key}" data-shiori-item-idx="${first.idx}">
					<div class="ym-cal-event-head">
						${isInlineTitleEditable
							? `<span class="ym-shiori-tl-title-wrap">${editSeqBadgeHtml}<input type="text" class="ym-cal-inline-title-input" maxlength="80" value="${escapeHtml(first.it.custom_title || '')}" placeholder="予定内容（空欄で場所名）" data-slot-title-idx="${first.idx}"></span>`
							: `<span class="ym-shiori-tl-title-wrap">${editSeqBadgeHtml}<span class="ym-cal-event-head-title">${headerLabel}</span></span>`}
						<div class="ym-cal-event-head-actions">
							${buildGcalStatusBadgeHtml(getShioriItemGcalStatus(plan, first.it, firstSpot))}
							${(isEditMode && g.items.length === 1)
								? `<button type="button" class="${isOpen ? 'ym-btn-primary' : 'ym-btn-secondary'} ym-cal-event-edit-btn" data-edit-shiori-item-key="${escapeHtml(first.key)}" data-edit-slot-key="${escapeHtml(g.key)}">${isOpen ? '閉じる' : '編集'}</button>`
								: `<span class="ym-cal-event-detail-toggle">${isOpen ? '閉じる ▴' : '詳細 ▾'}</span>`}
							${(isEditMode && !isOpen && g.items.length === 1 && !isProtectedLiveScheduleItem(first.it)) ? `<button type="button" class="ym-cal-event-cancel-btn" data-cancel-shiori-item-key="${escapeHtml(first.key)}" aria-label="予定を取り消す" title="予定を取り消す">×</button>` : ''}
						</div>
					</div>
					${(!isOpen && memoPreview) ? `<div class="ym-cal-event-memo-preview">${escapeHtml(memoPreview)}</div>` : ''}
					${(!isOpen && placingTarget) ? renderPlacingDistHintHtml(first.it, firstSpot, plan, placingTarget) : ''}
					${isOpen ? renderInlineItemsHtml(g.items, g.key) : ''}
				</div>
			`;
		}).join('');

		const sortedDayForDist = dayScheduled
			.slice()
			.sort((a, b) => String(a.it.custom_time || '').localeCompare(String(b.it.custom_time || '')));
		const editDistRows = [];
		for (let i = 1; i < sortedDayForDist.length; i++) {
			const prev = sortedDayForDist[i - 1];
			const curr = sortedDayForDist[i];
			const segHtml = renderTimelineDistanceSegmentHtml(prev.it, resolveShioriItemSpot(prev.it), curr.it, resolveShioriItemSpot(curr.it), plan);
			if (segHtml) {
				const pLabel = String(prev.it.custom_title || '').trim() || (resolveShioriItemSpot(prev.it) ? resolveShioriItemSpot(prev.it).place_name : '予定');
				const cLabel = String(curr.it.custom_title || '').trim() || (resolveShioriItemSpot(curr.it) ? resolveShioriItemSpot(curr.it).place_name : '予定');
				editDistRows.push(`<div class="ym-shiori-edit-dist-item"><span class="ym-shiori-edit-dist-pair">${i}→${i + 1}: ${escapeHtml(pLabel)} → ${escapeHtml(cLabel)}</span>${segHtml}</div>`);
			}
		}
		const editDistStripHtml = editDistRows.length
			? `<div class="ym-shiori-edit-dist-box"><p class="ym-shiori-dist-note">※表示の距離は2点間の直線距離です（実際の道のり・運行状況は「経路」から確認できます）</p>${editDistRows.join('')}</div>`
			: '';

		const calendarRowsHtml = gridBgHtml + gridEventsHtml;
		const slotDetailHtml = '';

		const viewModeDayHtml = renderShioriViewScheduleHtml(plan, {
			mode: 'workspace',
			includeTabs: false,
			viewTab: state.activeShioriDay,
			openDetailKey: state.selectedShioriSlot,
			defaultExpandAll: Boolean(isMypageFs && state.mypageShioriDefaultExpandAll),
			collapsedDetailKeys: state.mypageShioriCollapsedDetailKeys
		});

		const privateSpots = (plan.extra && Array.isArray(plan.extra.private_spots)) ? plan.extra.private_spots : [];
		const privateHtml = privateSpots.length
			? `
				<div class="ym-candidate-box" style="margin-top:10px;">
					<strong style="font-size:12px;">拠点メモ（ホテルは周辺ハブへ自動ぼかし）</strong>
					<ul class="ym-mypage-list">
						${privateSpots.map((ps, pIdx) => `
							<li>
								<span>
									<strong>[${escapeHtml(PRIVATE_TYPE_LABELS[ps.type] || '拠点')}]</strong> ${escapeHtml(ps.name || '')}
									${ps.hub_label ? `<span style="color:var(--ym-color-text-muted);">（${escapeHtml(ps.hub_label)}）</span>` : ''}
								</span>
								<div style="display:flex; gap:8px; align-items:center;">
									${ps.lat && ps.lng ? `<a href="${buildGoogleMapsDirUrl(ps.hub_label || ps.name, '', ps.lat, ps.lng, 'walking')}" target="_blank" rel="noopener" class="ym-shiori-route-link" style="margin:0;">経路 ↗</a>` : ''}
									${isEditMode ? `<button type="button" style="border:none; background:none; color:var(--ym-color-text-muted); cursor:pointer;" data-remove-private-spot="${pIdx}">削除</button>` : ''}
								</div>
							</li>
						`).join('')}
					</ul>
				</div>
			`
			: '';

		const mainScheduleHtml = state.shioriViewMode === 'matrix'
			? (isEditMode
				? renderShioriMatrixHtml(plan, daysCount, true)
				: renderShioriViewScheduleHtml(plan, {
					mode: 'workspace',
					includeTabs: false,
					viewTab: 'matrix',
					openDetailKey: state.selectedShioriSlot,
					defaultExpandAll: Boolean(isMypageFs && state.mypageShioriDefaultExpandAll),
					collapsedDetailKeys: state.mypageShioriCollapsedDetailKeys
				}))
			: (isEditMode
				? `
					${editDistStripHtml}
					<div class="ym-shiori-zoom-bar">
						<span class="ym-count-with-help" style="font-size:11.5px; color:var(--ym-color-text-muted);">時間軸表示: ${buildMiniHelpBtn('shiori')}</span>
						<div class="ym-shiori-zoom-group">
							<button type="button" class="ym-shiori-zoom-btn ${state.shioriZoom === 60 ? 'active' : ''}" data-shiori-zoom="60">1時間</button>
							<button type="button" class="ym-shiori-zoom-btn ${state.shioriZoom === 30 ? 'active' : ''}" data-shiori-zoom="30">30分</button>
							<button type="button" class="ym-shiori-zoom-btn ${state.shioriZoom === 15 ? 'active' : ''}" data-shiori-zoom="15">15分</button>
						</div>
					</div>
					${positionedEvents.length === 0 ? '<p class="ym-shiori-empty-guide">まずは右下の「候補一覧」から場所を選んで配置できます。</p>' : ''}
					<div class="ym-time-calendar ym-time-calendar-grid ${state.shioriZoom < 60 ? 'is-compact-zoom' : ''} ${isPlacingMode ? 'is-placing-candidate' : ''}" id="ym-time-calendar">
						${calendarRowsHtml}
					</div>
					<div class="ym-shiori-bottom-save-bar">
						<button type="button" class="ym-btn-primary ym-shiori-save-btn" data-finish-shiori-edit="1">編集を終える</button>
					</div>
					${slotDetailHtml}
				`
				: viewModeDayHtml);

		const saveBadgeHtml = isEditMode
			? `<span id="ym-shiori-save-badge" class="ym-save-indicator">${escapeHtml(state.shioriSaveState || '変更は自動で保存されます')}</span>`
			: '';

		panel.innerHTML = `
			<div class="ym-shiori-workspace">
				<div class="ym-shiori-top-nav ${isMypageFs ? 'is-mypage-fs' : ''}">
					${isEditMode
						? `
							<div class="ym-shiori-top-actions ym-shiori-top-row-single" style="width:100%;">
								${isMypageFs ? '<button type="button" id="ym-mypage-shiori-back-btn" class="ym-mypage-flat-icon-btn" aria-label="マイページ一覧へ戻る" title="マイページ一覧へ戻る"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg></button>' : ''}
								<div class="ym-shiori-top-actions-main">
									<button type="button" id="ym-shiori-share-preview-btn" class="ym-shiori-flat-icon-btn" aria-label="共有" title="共有・印刷表示">${SHARE_SVG}</button>
									<button type="button" class="ym-btn-secondary" data-open-gcal-export="1" style="padding:6px 10px; font-size:12px;">カレンダー保存 (.ics)</button>
									<button type="button" class="ym-btn-primary ym-shiori-save-btn" style="padding:6px 12px; font-size:12px;" data-finish-shiori-edit="1">編集を終える</button>
									${saveBadgeHtml}
									${Number(plan.id) > 0 ? `<button type="button" class="ym-icon-btn ym-icon-btn-sm ym-plan-trash-btn ym-shiori-delete-icon-btn" data-request-delete-shiori="${plan.id}" data-delete-shiori-code="${escapeHtml(plan.share_code || '')}" data-delete-shiori-title="${escapeHtml(plan.title)}" aria-label="しおりを削除" title="しおりを削除">${TRASH_SVG}</button>` : ''}
								</div>
							</div>
						`
						: `
							<div class="ym-shiori-top-actions ${isMypageFs ? 'ym-shiori-top-row-single' : ''}" style="width:100%;">
								${isMypageFs
									? '<button type="button" id="ym-mypage-shiori-back-btn" class="ym-mypage-flat-icon-btn" aria-label="マイページ一覧へ戻る" title="マイページ一覧へ戻る"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg></button>'
									: '<button type="button" class="ym-btn-secondary" style="padding:5px 10px; font-size:12px;" data-back-to-shiori-list="1">← しおり一覧へ戻る</button>'}
								<div class="ym-shiori-top-actions-main">
									<button type="button" id="ym-shiori-share-preview-btn" class="ym-shiori-flat-icon-btn" aria-label="共有" title="共有・印刷表示">${SHARE_SVG}</button>
									<button type="button" class="ym-btn-secondary" data-open-gcal-export="1" style="padding:6px 10px; font-size:12px;">カレンダー保存 (.ics)</button>
									<button type="button" class="ym-btn-secondary ym-shiori-print-btn" data-print-shiori="1">${PRINT_DOC_SVG}<span>PDF保存 / 印刷</span></button>
									${!owner ? `<button type="button" class="ym-plan-flat-icon-btn ym-plan-like-btn ${state.likedPlanIds.has(Number(plan.id)) ? 'is-active' : ''}" data-like-shiori-code="${escapeHtml(plan.share_code)}" aria-label="${state.likedPlanIds.has(Number(plan.id)) ? 'いいねを解除' : 'いいね'}" title="${state.likedPlanIds.has(Number(plan.id)) ? 'いいねを解除' : 'いいね'}" aria-pressed="${state.likedPlanIds.has(Number(plan.id)) ? 'true' : 'false'}">${state.likedPlanIds.has(Number(plan.id)) ? HEART_FILLED_SVG : HEART_OUTLINE_SVG}${Number(plan.likes_count || 0) > 0 ? `<span class="ym-plan-like-count">${Number(plan.likes_count)}</span>` : ''}</button>` : ''}
									${!owner ? `<button type="button" class="ym-plan-flat-icon-btn ym-plan-copy-btn" data-clone-shiori-code="${escapeHtml(plan.share_code)}" aria-label="コピーして使う" title="コピーして使う">${COPY_SHIORI_SVG}</button>` : ''}
									${owner ? `<button type="button" class="ym-btn-primary ym-shiori-save-btn" style="padding:7px 12px; font-size:12px;" data-enter-shiori-edit="1">編集する</button>` : ''}
									${!isMypageFs ? `<button type="button" id="ym-open-create-shiori-btn" class="ym-btn-secondary" style="padding:7px 12px; font-size:12px;">＋ しおり新規作成</button>` : ''}
								</div>
							</div>
						`}
				</div>

				<div class="ym-shiori-workspace-head">
					<div class="ym-shiori-workspace-title-row">
						<h2 class="ym-shiori-workspace-title">${escapeHtml(plan.title)}</h2>
						${isEditMode
							? ((state.auth && state.auth.token)
								? `<button type="button" id="ym-shiori-toggle-public-btn" class="ym-shiori-public-toggle-btn ${plan.is_public ? 'is-public' : 'is-private'}" aria-pressed="${plan.is_public ? 'true' : 'false'}" aria-label="${plan.is_public ? '公開中（タップで非公開に変更）' : '非公開（タップで公開に変更）'}">${plan.is_public ? EYE_OPEN_SVG : EYE_CLOSED_SVG}<span>${plan.is_public ? '公開中' : '非公開'}</span></button>`
								: `<button type="button" id="ym-shiori-toggle-public-btn" class="ym-shiori-public-toggle-btn is-public is-guest-locked" aria-pressed="true" aria-label="公開中（非公開にするには10秒登録）">${EYE_OPEN_SVG}<span>公開中（非公開は10秒登録）</span></button>`)
							: renderPublicStatusEyeIcon(plan.is_public)}
					</div>
					<div style="font-size:11px; color:var(--ym-color-text-muted);">
						${v ? escapeHtml(getVenueTitle(v)) : ''} / 作成: ${escapeHtml(plan.owner_username)}
					</div>
				</div>

				<div class="ym-day-tabs">
					${daysCount >= 2 ? `<button type="button" class="ym-day-tab ${state.shioriViewMode === 'matrix' ? 'active' : ''}" id="ym-shiori-matrix-mode-btn">全体表</button>` : ''}
					${dayTabsHtml}
				</div>

				${mainScheduleHtml}
				${privateHtml}
			</div>
		`;
		syncEditModeFab();
	}

	function syncEditModeFab() {
		const fabStack = document.getElementById('ym-fab-stack');
		const editing = isShioriEditing();
		if (fabStack) {
			fabStack.style.display = editing ? 'none' : '';
		}
		let fabGroup = document.getElementById('ym-shiori-edit-fab-group');
		if (editing) {
			if (!fabGroup) {
				fabGroup = document.createElement('div');
				fabGroup.id = 'ym-shiori-edit-fab-group';
				fabGroup.className = 'ym-shiori-edit-fab-group';

				const candFab = document.createElement('button');
				candFab.type = 'button';
				candFab.id = 'ym-shiori-edit-candidates-fab';
				candFab.className = 'ym-shiori-edit-fab-btn';
				candFab.setAttribute('aria-label', '候補一覧を開く');
				candFab.innerHTML = `${BOOKMARK_OUTLINE_SVG}<span>候補一覧</span>`;
				candFab.addEventListener('click', () => {
					openCandidateBottomSheet();
				});

				const editFab = document.createElement('button');
				editFab.type = 'button';
				editFab.id = 'ym-shiori-edit-add-fab';
				editFab.className = 'ym-shiori-edit-fab-btn';
				editFab.textContent = '＋ 予定追加';
				editFab.addEventListener('click', () => {
					if (!state.activeShiori) return;
					openAddCandidateModal('spots');
				});

				fabGroup.appendChild(candFab);
				fabGroup.appendChild(editFab);
				document.body.appendChild(fabGroup);
			}
			const candFab = document.getElementById('ym-shiori-edit-candidates-fab');
			if (candFab) {
				const remCount = getRemainingCandidateCountForPlan(state.activeShiori);
				candFab.innerHTML = `${BOOKMARK_OUTLINE_SVG}<span>${remCount > 0 ? `候補一覧 (${remCount})` : '候補一覧'}</span>`;
				candFab.style.display = 'inline-flex';
			}
			fabGroup.style.display = 'inline-flex';
			if (state.candidateSheetOpen) {
				renderCandidateBottomSheet();
			}
			syncPlacingBanner();
		} else {
			if (fabGroup) {
				fabGroup.style.display = 'none';
			}
			if (state.candidateSheetOpen || state.shouldReopenCandidateSheetAfterPlace) {
				closeCandidateBottomSheet({ resetReopenFlag: true });
			}
			syncPlacingBanner();
		}
	}

	function renderActiveShioriDock() {
		syncEditModeFab();
		const wrap = document.getElementById('ym-active-shiori-dock-wrap');
		const fabStack = document.getElementById('ym-fab-stack');
		if (!wrap) return;

		if (!state.activeShiori || state.activeTab === 'plans') {
			wrap.innerHTML = '';
			if (fabStack && !fabStack.dataset.customMoved) {
				fabStack.classList.remove('has-shiori-dock');
			}
			return;
		}

		wrap.innerHTML = `
			<div class="ym-active-shiori-dock">
				<span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">しおり: ${escapeHtml(state.activeShiori.title)}</span>
				<button type="button" id="ym-return-shiori-btn" class="ym-btn-secondary" style="padding:4px 8px; font-size:11px; flex-shrink:0;">開く</button>
			</div>
		`;

		if (fabStack) {
			fabStack.classList.add('has-shiori-dock');
		}
	}

	function initDraggableFab() {
		// 丸い「＋」FABは常にCSSの右下基準位置で固定表示する（旧 ym_fab_pos_v1 復元・長押しドラッグ移動を廃止）
		const fabStack = document.getElementById('ym-fab-stack');
		if (!fabStack) return;
		fabStack.style.left = '';
		fabStack.style.top = '';
		fabStack.style.right = '';
		fabStack.style.bottom = '';
		delete fabStack.dataset.customMoved;
	}

	function openSpotModal({ mode = 'public_spot', targetHour = '', modalTitle = 'スポット登録', venueId = 0 } = {}) {
		state.spotSelectedPlace = null;
		state.spotPrivateType = 'spot';
		state.spotVenuePickerOpen = false;
		document.getElementById('ym-spot-mode').value = mode;
		document.getElementById('ym-spot-target-hour').value = targetHour || '';
		document.getElementById('ym-spot-modal-title').textContent = modalTitle;
		document.getElementById('ym-spot-name').value = '';
		const planTitleEl = document.getElementById('ym-spot-plan-title');
		if (planTitleEl) planTitleEl.value = '';
		document.getElementById('ym-spot-comment').value = '';
		const fileEl = document.getElementById('ym-spot-image-file');
		if (fileEl) fileEl.value = '';
		document.getElementById('ym-spot-selected-badge').textContent = '';
		document.getElementById('ym-spot-venue-grid').style.display = 'none';
		document.getElementById('ym-spot-venue-toggle-btn').textContent = '会場変更 ▾';

		const acList = document.getElementById('ym-spot-autocomplete-list');
		if (acList) acList.classList.remove('open');

		const isShiori = mode !== 'public_spot';
		const isSlotLocationOnly = mode === 'shiori_scheduled' || mode === 'shiori_edit_place';
		document.getElementById('ym-spot-venue-wrap').style.display = isShiori ? 'none' : 'block';
		document.getElementById('ym-spot-cat-wrap').style.display = isShiori ? 'none' : 'block';
		document.getElementById('ym-spot-image-wrap').style.display = isShiori ? 'none' : 'block';
		const planTitleWrap = document.getElementById('ym-spot-plan-title-wrap');
		if (planTitleWrap) planTitleWrap.style.display = (isShiori && !isSlotLocationOnly) ? 'block' : 'none';
		const spotNameEl = document.getElementById('ym-spot-name');
		if (spotNameEl) spotNameEl.required = (!isShiori || isSlotLocationOnly);
		const privateTypeWrap = document.getElementById('ym-spot-private-type-wrap');
		if (privateTypeWrap) privateTypeWrap.style.display = 'none';
		document.getElementById('ym-spot-time-wrap').style.display = (isShiori && !isSlotLocationOnly) ? 'block' : 'none';
		const commentWrap = document.getElementById('ym-spot-comment-wrap');
		if (commentWrap) commentWrap.style.display = isSlotLocationOnly ? 'none' : 'block';
		const hotelBlurNote = document.getElementById('ym-hotel-blur-note');
		if (hotelBlurNote) hotelBlurNote.style.display = 'none';
		document.getElementById('ym-spot-submit-btn').textContent = mode === 'shiori_edit_place' ? '場所を変更' : (isSlotLocationOnly ? '場所を追加' : (isShiori ? 'しおりに追加' : '登録する'));

		document.querySelectorAll('#ym-spot-private-grid .ym-push-btn').forEach(b => {
			b.classList.toggle('selected', b.dataset.ptype === 'spot');
		});

		const effectiveVenueId = venueId || state.selectedVenueId || (state.venues[0] ? state.venues[0].id : 0);
		syncSpotVenueGrid(effectiveVenueId);

		document.getElementById('ym-spot-modal').classList.add('open');
		const v = getVenueById(effectiveVenueId);
		setTimeout(() => initSpotMiniMap(v), 60);
	}

	function openAbuseModal(targetType, targetId) {
		state.abuseTarget = { targetType, targetId: Number(targetId) };
		document.getElementById('ym-abuse-note').value = '';
		document.querySelectorAll('#ym-abuse-reason-grid .ym-push-btn').forEach((b, i) => {
			b.classList.toggle('selected', i === 0);
		});
		document.getElementById('ym-abuse-modal').classList.add('open');
	}

	function getSelectedCreateLiveDates() {
		const chips = Array.from(document.querySelectorAll('#ym-shiori-live-dates-chips .ym-live-date-chip.selected'));
		return chips.map(el => el.dataset.liveDate).filter(Boolean).sort();
	}

	function syncShioriDatesFromLiveChips(preserveExtendedRange = false) {
		const selected = getSelectedCreateLiveDates();
		if (!selected.length) return;
		const firstDate = selected[0];
		const lastDate = selected[selected.length - 1];
		const multiToggle = document.getElementById('ym-shiori-multiday-toggle');
		const multiWrap = document.getElementById('ym-shiori-multiday-wrap');
		const singleWrap = document.getElementById('ym-shiori-single-date-wrap');
		const visitInput = document.getElementById('ym-shiori-visit-date');
		const startInput = document.getElementById('ym-shiori-start-date');
		const endInput = document.getElementById('ym-shiori-end-date');

		if (selected.length >= 2) {
			multiToggle.checked = true;
			multiWrap.style.display = 'block';
			singleWrap.style.display = 'none';
			if (preserveExtendedRange && startInput.value && startInput.value < firstDate) {
				// 前泊設定を維持
			} else {
				startInput.value = firstDate;
			}
			if (preserveExtendedRange && endInput.value && endInput.value > lastDate) {
				// 後泊設定を維持
			} else {
				endInput.value = lastDate;
			}
			visitInput.value = firstDate;
		} else {
			visitInput.value = firstDate;
			if (multiToggle.checked) {
				if (!startInput.value || startInput.value > firstDate) {
					startInput.value = firstDate;
				}
				if (!endInput.value || endInput.value < firstDate) {
					endInput.value = firstDate;
				}
			} else {
				startInput.value = firstDate;
				endInput.value = firstDate;
			}
		}
		updateMultiDayPreview();
	}

	function renderCreateShioriLiveDateChips(venue) {
		const wrap = document.getElementById('ym-shiori-live-dates-wrap');
		const container = document.getElementById('ym-shiori-live-dates-chips');
		if (!wrap || !container) return;
		const dates = (venue && Array.isArray(venue.event_dates)) ? venue.event_dates.filter(Boolean) : [];
		if (dates.length < 2) {
			wrap.style.display = 'none';
			container.innerHTML = '';
			return;
		}
		wrap.style.display = 'block';
		const chipsHtml = dates.map((iso, idx) => {
			const label = formatDateShortWithWeekday(iso) || iso;
			return `<button type="button" class="ym-live-date-chip ${idx === 0 ? 'selected' : ''}" data-live-date="${escapeHtml(iso)}" aria-pressed="${idx === 0 ? 'true' : 'false'}">${escapeHtml(label)}</button>`;
		}).join('');
		const allBtnHtml = `<button type="button" class="ym-live-date-chip ym-live-date-chip-all" data-live-date-all="1">両日</button>`;
		container.innerHTML = chipsHtml + allBtnHtml;
	}

	function openCreateShioriModal() {
		const vSelect = document.getElementById('ym-shiori-venue');
		if (state.selectedVenueId > 0) {
			vSelect.value = String(state.selectedVenueId);
		}
		document.getElementById('ym-shiori-multiday-toggle').checked = false;
		document.getElementById('ym-shiori-multiday-wrap').style.display = 'none';
		document.getElementById('ym-shiori-single-date-wrap').style.display = 'block';
		syncShioriDefaultDateFromVenue();
		document.getElementById('ym-create-shiori-modal').classList.add('open');
	}

	function syncShioriDefaultDateFromVenue() {
		const vid = Number(document.getElementById('ym-shiori-venue').value || 0);
		const v = getVenueById(vid);
		const dates = (v && v.event_dates && v.event_dates.length) ? v.event_dates : [getTodayJstIso()];
		const defaultDate = dates[0];
		const lastEventDate = dates[dates.length - 1];

		renderCreateShioriLiveDateChips(v);
		document.getElementById('ym-shiori-visit-date').value = defaultDate;
		document.getElementById('ym-shiori-start-date').value = defaultDate;
		document.getElementById('ym-shiori-end-date').value = lastEventDate;

		const titleInput = document.getElementById('ym-shiori-title');
		if ((!titleInput.value || titleInput.dataset.autoTitle === '1') && v) {
			titleInput.value = '遠征しおり';
			titleInput.dataset.autoTitle = '1';
		}
		updateMultiDayPreview();
	}

	async function cloneShioriByCode(code) {
		if (shioriCloneInFlight) return;
		shioriCloneInFlight = true;
		try {
			const createRes = await apiFetch(`/shiori/${encodeURIComponent(code)}/duplicate`, {
				method: 'POST',
				body: JSON.stringify({})
			});
			if (createRes && createRes.plan) {
				applyPayload(createRes.payload);
				recordGuestShioriCode(createRes.plan.share_code);
				upsertMyPlanInState(createRes.plan);
				state.activeShiori = createRes.plan;
				const initView = resolveInitialShioriView(createRes.plan, 'day', true);
				state.activeShioriDay = initView.dayNum;
				state.shioriViewMode = initView.viewMode;
				state.shioriMode = 'edit';
				state.plansSubTab = 'mine';
				state.shioriSaveState = '変更は自動で保存されます';
				state.activeTab = 'plans';
				localStorage.setItem(STORAGE_KEYS.activeShioriCode, createRes.plan.share_code);
				syncTabButtons();
				renderActivePanel();
				renderActiveShioriDock();
				showToast('自分用にしおりをコピーしました');
			}
		} catch (err) {
			showToast(err.message, true);
		} finally {
			shioriCloneInFlight = false;
		}
	}

	function updateSaveIndicator(label) {
		state.shioriSaveState = label;
		const el = document.getElementById('ym-shiori-save-badge');
		if (!el) return;
		if (!label) {
			el.style.display = 'none';
			el.textContent = '';
		} else {
			el.style.display = 'inline-block';
			el.textContent = label;
		}
	}

	function rerenderCurrentShioriHost() {
		const isMypageFs = state.viewMode === 'mypage' && state.mypageShioriFullscreen;
		const scrollHost = isMypageFs
			? document.getElementById('ym-mypage-view')
			: document.getElementById('ym-map-view');
		const prevWinY = window.scrollY || window.pageYOffset || 0;
		const prevHostTop = scrollHost ? scrollHost.scrollTop : 0;

		if (isMypageFs) {
			renderMypageView();
		} else if (state.activeTab === 'plans') {
			renderActivePanel();
			if (state.mainMap) {
				refreshMainMapPins();
			}
		} else {
			return;
		}

		// innerHTML 再描画による高さ一時縮小でのスクロール飛びを防止
		const restoreScroll = () => {
			if (scrollHost && prevHostTop > 0) {
				scrollHost.scrollTop = prevHostTop;
			}
			if (prevWinY > 0) {
				window.scrollTo(0, prevWinY);
			}
		};
		restoreScroll();
		requestAnimationFrame(restoreScroll);
	}

	async function persistActiveShioriImmediate() {
		if (!state.activeShiori || !state.activeShiori.share_code) return false;
		if (shioriSaveInFlight && shioriSavePromise) {
			shioriSaveQueued = true;
			await shioriSavePromise;
			if (!state.activeShiori || !state.activeShiori.share_code) return false;
			if (shioriSaveInFlight || shioriSaveQueued) {
				return await persistActiveShioriImmediate();
			}
			return true;
		}
		shioriSaveInFlight = true;
		let savedOk = false;
		const p = state.activeShiori;
		const targetCode = String(p.share_code);
		const saveVersion = shioriMutationVersion;
		updateSaveIndicator('保存中...');
		const runSave = (async () => {
			try {
				const res = await apiFetch('/shiori', {
					method: 'POST',
					body: JSON.stringify({
						share_code: p.share_code,
						title: p.title,
						venue_id: p.venue_id,
						start_date: p.start_date,
						days_count: p.days_count,
						note: p.note || '',
						is_public: (state.auth && state.auth.token) ? (p.is_public ? 1 : 0) : 1,
						extra: p.extra || {},
						items: p.items || []
					})
				});
				if (res && res.plan) {
					applyPayload(res.payload);
					if (!deletedPlanCodes.has(targetCode)) {
						upsertMyPlanInState(res.plan);
					}
					if (res.plan.share_code && !deletedPlanCodes.has(targetCode)) {
						localStorage.setItem(STORAGE_KEYS.activeShioriCode, res.plan.share_code);
					}
					if (
						state.activeShiori
						&& String(state.activeShiori.share_code) === targetCode
						&& shioriMutationVersion === saveVersion
						&& !deletedPlanCodes.has(targetCode)
					) {
						const prevSelectedFound = state.selectedCandidateKey
							? findShioriItemByKey(state.activeShiori, state.selectedCandidateKey)
							: null;
						const prevSelectedItem = prevSelectedFound ? prevSelectedFound.item : null;
						const prevExpandedFound = state.expandedCandidateKey
							? findShioriItemByKey(state.activeShiori, state.expandedCandidateKey)
							: null;
						const prevExpandedItem = prevExpandedFound ? prevExpandedFound.item : null;
						state.activeShiori = res.plan;
						const remapCandidateItem = (prevKey, prevItem) => {
							if (!prevKey || !prevItem) return null;
							let nextFound = findShioriItemByKey(state.activeShiori, prevKey);
							if (!nextFound && Number(prevItem.spot_id) > 0) {
								nextFound = findShioriItemByKey(state.activeShiori, `spot:${Number(prevItem.spot_id)}`);
							}
							if (!nextFound && prevItem.custom_title) {
								const tIdx = (state.activeShiori.items || []).findIndex(
									it => isShioriItemCandidate(it) && String(it.custom_title || '').trim() === String(prevItem.custom_title || '').trim()
								);
								if (tIdx >= 0) nextFound = { item: state.activeShiori.items[tIdx], idx: tIdx };
							}
							if (nextFound && isShioriItemCandidate(nextFound.item)) {
								if (prevItem._prefStartTime) nextFound.item._prefStartTime = prevItem._prefStartTime;
								if (prevItem._prefEndTime) nextFound.item._prefEndTime = prevItem._prefEndTime;
								if (prevItem._manualDuration) nextFound.item._manualDuration = true;
								return getShioriItemKey(nextFound.item);
							}
							return null;
						};
						const remappedSelected = remapCandidateItem(state.selectedCandidateKey, prevSelectedItem);
						if (remappedSelected) state.selectedCandidateKey = remappedSelected;
						const remappedExpanded = remapCandidateItem(state.expandedCandidateKey, prevExpandedItem);
						if (remappedExpanded) state.expandedCandidateKey = remappedExpanded;
						const activeEl = document.activeElement;
						const isTypingMemo = Boolean(activeEl && activeEl.matches && activeEl.matches('[data-slot-memo-idx]'));
						if (!isTypingMemo) {
							rerenderCurrentShioriHost();
						}
					}
					updateSaveIndicator('保存しました');
					savedOk = true;
					setTimeout(() => {
						if (state.shioriSaveState === '保存しました') {
							updateSaveIndicator('保存済み（自動保存）');
						}
					}, 2500);
				}
			} catch (err) {
				updateSaveIndicator('保存に失敗しました（通信環境を確認してください）');
				showToast(err.message, true);
			} finally {
				shioriSaveInFlight = false;
				shioriSavePromise = null;
			}
		})();
		shioriSavePromise = runSave;
		await runSave;
		if (shioriSaveQueued) {
			shioriSaveQueued = false;
			if (state.activeShiori && state.activeShiori.share_code && !deletedPlanCodes.has(String(state.activeShiori.share_code))) {
				return await persistActiveShioriImmediate();
			}
		}
		return savedOk;
	}

	async function flushActiveShioriEdits(rootEl) {
		if (!state.activeShiori) return false;
		if (rootEl) {
			rootEl.querySelectorAll('[data-slot-memo-idx]').forEach(ta => {
				const idx = Number(ta.dataset.slotMemoIdx);
				if (state.activeShiori.items && state.activeShiori.items[idx]) {
					const trimmed = ta.value.trim();
					if (state.activeShiori.items[idx].memo !== trimmed) {
						state.activeShiori.items[idx].memo = trimmed;
						markActiveShioriDirty();
					}
				}
			});
		}
		clearTimeout(shioriSaveTimer);
		shioriSaveTimer = null;
		return await persistActiveShioriImmediate();
	}

	function schedulePersistActiveShiori() {
		if (!state.activeShiori) return;
		markActiveShioriDirty();
		rerenderCurrentShioriHost();
		updateSaveIndicator('保存中...');
		clearTimeout(shioriSaveTimer);
		shioriSaveTimer = setTimeout(() => {
			persistActiveShioriImmediate();
		}, 650);
	}

	function buildAuthEditPermissionHtml() {
		const isLoggedIn = Boolean(state.auth && state.auth.user);
		const plan = state.activeShiori;
		let statusText = '';
		if (isLoggedIn) {
			if (plan) {
				statusText = isShioriOwner(plan)
					? '編集可能（このしおりの作成者）'
					: '権限なし（他のユーザーのしおり・閲覧のみ）';
			} else {
				statusText = '編集可能（ログイン済み）';
			}
		} else {
			if (plan) {
				statusText = isShioriOwner(plan)
					? 'ゲストとして編集可能（公開・引き継ぎはログインが必要）'
					: 'ログインが必要（閲覧のみ）';
			} else {
				statusText = 'ログインが必要（ゲスト作成分のみこの端末で編集可）';
			}
		}
		return `
			<div style="font-size:11.5px; color:#333333; background:#f0f0f0; border:1px solid #dddddd; border-radius:6px; padding:6px 10px; margin-bottom:10px; line-height:1.45;">
				<strong>編集権限:</strong> ${escapeHtml(statusText)}
			</div>
		`;
	}

	let turnstileScriptPromise = null;
	let turnstileWidgetId = null;
	let turnstileToken = '';

	function getTurnstileSiteKey() {
		return (ymConfig && typeof ymConfig.turnstileSiteKey === 'string') ? ymConfig.turnstileSiteKey.trim() : '';
	}

	function loadTurnstileScript() {
		if (!getTurnstileSiteKey()) return Promise.resolve(false);
		if (window.turnstile && typeof window.turnstile.render === 'function') return Promise.resolve(true);
		if (turnstileScriptPromise) return turnstileScriptPromise;
		turnstileScriptPromise = new Promise(resolve => {
			const existing = document.querySelector('script[data-ym-turnstile="1"]');
			if (existing) {
				existing.addEventListener('load', () => resolve(Boolean(window.turnstile && typeof window.turnstile.render === 'function')), { once: true });
				existing.addEventListener('error', () => { turnstileScriptPromise = null; resolve(false); }, { once: true });
				return;
			}
			const s = document.createElement('script');
			s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
			s.async = true;
			s.defer = true;
			s.dataset.ymTurnstile = '1';
			s.onload = () => resolve(Boolean(window.turnstile && typeof window.turnstile.render === 'function'));
			s.onerror = () => { turnstileScriptPromise = null; resolve(false); };
			document.head.appendChild(s);
		});
		return turnstileScriptPromise;
	}

	function resetTurnstileWidget() {
		turnstileToken = '';
		if (turnstileWidgetId !== null && window.turnstile && typeof window.turnstile.reset === 'function') {
			try {
				window.turnstile.reset(turnstileWidgetId);
			} catch (e) {}
		}
	}

	async function mountTurnstileInAuthModal() {
		const siteKey = getTurnstileSiteKey();
		if (!siteKey) return;
		const container = document.getElementById('ym-turnstile-container');
		if (!container) return;
		turnstileToken = '';
		turnstileWidgetId = null;
		const loaded = await loadTurnstileScript();
		const target = document.getElementById('ym-turnstile-container');
		if (!loaded || !window.turnstile || typeof window.turnstile.render !== 'function' || !target) return;
		target.innerHTML = '';
		try {
			turnstileWidgetId = window.turnstile.render(target, {
				sitekey: siteKey,
				theme: 'light',
				callback: token => { turnstileToken = String(token || ''); },
				'expired-callback': () => { turnstileToken = ''; },
				'error-callback': () => { turnstileToken = ''; }
			});
		} catch (e) {
			turnstileWidgetId = null;
			turnstileToken = '';
		}
	}

	function buildPasswordToggleIconSvg(isVisible) {
		if (isVisible) {
			return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
		}
		return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
	}

	function storeCredentialsInPasswordManager(creds) {
		if (!creds || !creds.username || !creds.password) return;
		const key = `${creds.username}\n${creds.password}`;
		if (state.pendingCredentialsStoredKey === key) return;
		if (typeof window.PasswordCredential !== 'function' || !navigator.credentials || typeof navigator.credentials.store !== 'function') {
			return;
		}
		state.pendingCredentialsStoredKey = key;
		try {
			const cred = new window.PasswordCredential({
				id: creds.username,
				password: creds.password,
				name: creds.display_name || creds.username
			});
			Promise.resolve(navigator.credentials.store(cred)).catch(() => {});
		} catch (err) {}
	}

	function syncCredConfirmUi() {
		const checkEl = document.getElementById('ym-cred-confirm-check');
		const doneBtn = document.getElementById('ym-cred-done-btn');
		const checked = Boolean(state.pendingCredentialsCopied);
		if (checkEl && checkEl.checked !== checked) {
			checkEl.checked = checked;
		}
		if (doneBtn) {
			doneBtn.disabled = !checked;
		}
	}

	function markPendingCredentialsSaved() {
		state.pendingCredentialsCopied = true;
		syncCredConfirmUi();
	}

	function drawCanvasRoundedRect(ctx, x, y, w, h, r) {
		ctx.beginPath();
		ctx.moveTo(x + r, y);
		ctx.lineTo(x + w - r, y);
		ctx.quadraticCurveTo(x + w, y, x + w, y + r);
		ctx.lineTo(x + w, y + h - r);
		ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
		ctx.lineTo(x + r, y + h);
		ctx.quadraticCurveTo(x, y + h, x, y + h - r);
		ctx.lineTo(x, y + r);
		ctx.quadraticCurveTo(x, y, x + r, y);
		ctx.closePath();
	}

	function generateCredentialsCardBlob(creds, nick) {
		return new Promise((resolve, reject) => {
			const canvas = document.createElement('canvas');
			const width = 800;
			const height = 520;
			canvas.width = width;
			canvas.height = height;
			const ctx = canvas.getContext('2d');
			if (!ctx) {
				reject(new Error('Canvas not supported'));
				return;
			}

			// ベース背景
			ctx.fillStyle = '#f7f7f7';
			ctx.fillRect(0, 0, width, height);

			// 外枠カード
			drawCanvasRoundedRect(ctx, 24, 24, width - 48, height - 48, 16);
			ctx.fillStyle = '#fafafa';
			ctx.fill();
			ctx.lineWidth = 2;
			ctx.strokeStyle = '#cccccc';
			ctx.stroke();

			// 上部アクセントバー
			ctx.fillStyle = '#333333';
			ctx.fillRect(24, 24, width - 48, 8);

			const sansFont = '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Yu Gothic UI", "Meiryo", sans-serif';
			const monoFont = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

			// 1. サイトタイトル + アカウント控え
			const siteTitle = (ymConfig && ymConfig.siteTitle) ? String(ymConfig.siteTitle) : '寄り道お助けマップ';
			ctx.fillStyle = '#222222';
			ctx.font = `700 24px ${sansFont}`;
			ctx.fillText(`${siteTitle}  アカウント控え`, 56, 82, width - 112);

			// 区切り線
			ctx.strokeStyle = '#dddddd';
			ctx.lineWidth = 1.5;
			ctx.beginPath();
			ctx.moveTo(56, 102);
			ctx.lineTo(width - 56, 102);
			ctx.stroke();

			// 2. ニックネーム
			ctx.fillStyle = '#666666';
			ctx.font = `700 15px ${sansFont}`;
			ctx.fillText('ニックネーム', 56, 138);
			ctx.fillStyle = '#222222';
			ctx.font = `700 22px ${sansFont}`;
			ctx.fillText(nick || '（未設定）', 56, 168, width - 112);

			// 3. ログインID ボックス
			drawCanvasRoundedRect(ctx, 56, 190, width - 112, 82, 10);
			ctx.fillStyle = '#f7f7f7';
			ctx.fill();
			ctx.strokeStyle = '#cccccc';
			ctx.lineWidth = 1.5;
			ctx.stroke();

			ctx.fillStyle = '#666666';
			ctx.font = `700 14px ${sansFont}`;
			ctx.fillText('ログインID', 74, 216);
			ctx.fillStyle = '#222222';
			ctx.font = `700 28px ${monoFont}`;
			ctx.fillText(String(creds.username || ''), 74, 254, width - 148);

			// 4. パスワード ボックス
			drawCanvasRoundedRect(ctx, 56, 288, width - 112, 82, 10);
			ctx.fillStyle = '#f7f7f7';
			ctx.fill();
			ctx.strokeStyle = '#cccccc';
			ctx.lineWidth = 1.5;
			ctx.stroke();

			ctx.fillStyle = '#666666';
			ctx.font = `700 14px ${sansFont}`;
			ctx.fillText('パスワード', 74, 314);
			ctx.fillStyle = '#222222';
			ctx.font = `700 28px ${monoFont}`;
			ctx.fillText(String(creds.password || ''), 74, 352, width - 148);

			// 5. サイトURL
			const siteUrl = `${window.location.origin}${window.location.pathname}`;
			ctx.fillStyle = '#666666';
			ctx.font = `700 13px ${sansFont}`;
			ctx.fillText('サイトURL', 56, 404);
			ctx.fillStyle = '#333333';
			ctx.font = `400 15px ${monoFont}`;
			ctx.fillText(siteUrl, 56, 428, width - 112);

			// 6. 下部注意書き
			ctx.fillStyle = '#666666';
			ctx.font = `400 14px ${sansFont}`;
			ctx.fillText('※この画像は大切に保管し、SNS等への誤投稿にご注意ください。', 56, 468, width - 112);

			canvas.toBlob(blob => {
				if (blob) {
					resolve(blob);
				} else {
					reject(new Error('Failed to create image blob'));
				}
			}, 'image/png');
		});
	}

	async function saveCredentialsAsImage(creds, nick) {
		const blob = await generateCredentialsCardBlob(creds, nick);
		const fileName = 'yorimichi-account.png';
		const file = typeof File === 'function' ? new File([blob], fileName, { type: 'image/png' }) : null;

		if (file && navigator.canShare && typeof navigator.share === 'function') {
			let canShareFile = false;
			try {
				canShareFile = Boolean(navigator.canShare({ files: [file] }));
			} catch (err) {
				canShareFile = false;
			}
			if (canShareFile) {
				try {
					await navigator.share({ files: [file], title: 'アカウント控え' });
					markPendingCredentialsSaved();
					showToast('アカウント控え画像を保存・共有しました');
					return;
				} catch (err) {
					if (err && err.name === 'AbortError') {
						return;
					}
					// Web Share失敗時はダウンロードへフォールバック
				}
			}
		}

		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = fileName;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		markPendingCredentialsSaved();
		showToast('アカウント控え画像を保存しました');
	}

	function renderAuthModalContent() {
		const titleEl = document.getElementById('ym-auth-modal-title');
		const bodyEl = document.getElementById('ym-auth-modal-body');
		if (!bodyEl) return;

		if (state.pendingCredentials) {
			titleEl.textContent = 'ログイン情報の保管（重要）';
			const creds = state.pendingCredentials;
			const nick = creds.display_name || (state.auth && state.auth.user && (state.auth.user.display_name || state.auth.user.username)) || '';
			const isConfirmed = Boolean(state.pendingCredentialsCopied);
			const warnIconSvg = '<svg class="ym-cred-warning-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
			const saveImgIconSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
			bodyEl.innerHTML = `
				<form id="ym-cred-save-form" method="post" action="javascript:void(0)">
					<div class="ym-cred-warning-box" role="alert">
						<div class="ym-cred-warning-head">
							${warnIconSvg}
							<strong>このパスワードは二度と表示されません</strong>
						</div>
						<p class="ym-cred-warning-body">メールアドレス登録がないため、忘れると再ログインできません。閉じる前に必ず保存してください。</p>
					</div>
					<div class="ym-cred-box">
						<div class="ym-cred-mono-block">
							<div class="ym-cred-row">
								<label class="ym-cred-field" for="ym-cred-id-input">
									<span class="ym-cred-field-label">ログインID</span>
									<input type="text" id="ym-cred-id-input" name="username" class="ym-cred-mono-input" value="${escapeHtml(creds.username)}" autocomplete="username" readonly>
								</label>
							</div>
							<div class="ym-cred-row">
								<label class="ym-cred-field" for="ym-cred-pw-input">
									<span class="ym-cred-field-label">パスワード</span>
									<input type="text" id="ym-cred-pw-input" name="password" class="ym-cred-mono-input" value="${escapeHtml(creds.password)}" autocomplete="new-password" readonly>
								</label>
							</div>
							${nick ? `<div class="ym-cred-row ym-cred-row-nick"><span class="ym-cred-field-label">ニックネーム</span><strong class="ym-cred-mono">${escapeHtml(nick)}</strong></div>` : ''}
						</div>
						<div class="ym-cred-actions">
							<button type="button" id="ym-cred-save-image-btn" class="ym-btn-primary ym-cred-save-image-btn">
								<span class="ym-cred-btn-inner">
									${saveImgIconSvg}
									<span>画像で保存</span>
								</span>
							</button>
						</div>
					</div>
					<label class="ym-cred-confirm-label" for="ym-cred-confirm-check">
						<input type="checkbox" id="ym-cred-confirm-check" ${isConfirmed ? 'checked' : ''}>
						<span>ログインIDとパスワードを保管しました（再表示できないことを確認）</span>
					</label>
					<button type="submit" id="ym-cred-done-btn" class="ym-btn-secondary ym-cred-done-btn" ${isConfirmed ? '' : 'disabled'}>控えたので完了する</button>
				</form>
			`;
			return;
		}

		if (state.auth && state.auth.user) {
			titleEl.textContent = 'アカウント設定';
			const u = state.auth.user;

			bodyEl.innerHTML = `
				<div class="ym-account-settings-flat">
					${buildAuthEditPermissionHtml()}
					<form id="ym-profile-form" class="ym-account-section">
						<div class="ym-form-group">
							<label class="ym-label ym-label-stacked" for="ym-profile-nickname">
								<span class="ym-label-main">ニックネーム<span class="ym-required-mark" aria-hidden="true">*</span></span>
								<span class="ym-label-sub">あとで変更可</span>
							</label>
							<input type="text" id="ym-profile-nickname" class="ym-input" maxlength="30" value="${escapeHtml(u.display_name || u.username)}" required>
						</div>
						<div class="ym-form-group">
							<label class="ym-account-check-label" for="ym-profile-anon">
								<input type="checkbox" id="ym-profile-anon" ${u.default_anonymous ? 'checked' : ''}>
								<span>匿名（名無しの遠征民）として投稿する</span>
							</label>
						</div>
						<button type="submit" class="ym-btn-primary" style="width:100%;">保存する</button>
					</form>

					<div class="ym-account-section ym-account-section-sep">
						<div class="ym-account-id-row">
							<span class="ym-account-id-label">ログインID</span>
							<code class="ym-account-id-val">${escapeHtml(u.username)}</code>
						</div>
						<div class="ym-account-btn-stack">
							<button type="button" id="ym-reissue-pw-btn" class="ym-btn-secondary" style="width:100%;">パスワードを再発行する</button>
							<button type="button" id="ym-logout-btn" class="ym-btn-secondary" style="width:100%;">ログアウト</button>
						</div>
					</div>

					<div class="ym-account-section ym-account-section-sep">
						<button type="button" id="ym-delete-account-btn" class="ym-account-danger-btn">アカウントを削除する</button>
					</div>
				</div>
			`;
			return;
		}

		titleEl.textContent = 'ログイン / 新規作成';
		const isSignup = state.authModalTab === 'signup' || state.authModalTab === 'register';
		const hasTurnstile = Boolean(getTurnstileSiteKey());
		const knownAccountId = getKnownAccountId();
		const showDupGuard = Boolean(isSignup && knownAccountId && !state.bypassDuplicateAccountGuard);

		bodyEl.innerHTML = `
			<p class="ym-auth-lead">閲覧・投稿は登録なしでも使えます。メールアドレス不要・10秒で作成できます。</p>
			${buildAuthEditPermissionHtml()}
			<div class="ym-auth-tabs">
				<button type="button" class="ym-auth-tab-btn ${!isSignup ? 'active' : ''}" data-auth-tab="login">ログイン（ID・パスワード）</button>
				<button type="button" class="ym-auth-tab-btn ${isSignup ? 'active' : ''}" data-auth-tab="signup">新規作成（ニックネームだけ）</button>
			</div>
			${isSignup
				? (showDupGuard
					? `
						<div class="ym-dup-account-guard">
							<p class="ym-dup-account-msg">この端末ではすでにアカウント（<code>${escapeHtml(knownAccountId)}</code>）が作成されています。既存のアカウントでログインしてください。</p>
							<button type="button" class="ym-btn-primary" data-auth-tab="login" style="width:100%;">ログイン画面へ</button>
							<div class="ym-dup-recreate-wrap">
								<button type="button" id="ym-dup-recreate-toggle" class="ym-legal-link is-modal-trigger">パスワードを忘れて新しく作り直す場合</button>
								<div id="ym-dup-recreate-panel" class="ym-dup-recreate-panel" hidden>
									<p class="ym-field-hint">※ ブラウザ履歴消去・紛失時は旧アカウントのデータは復旧できません。新しいアカウントを作り直す場合のみ下を押してください。</p>
									<button type="button" id="ym-dup-recreate-confirm" class="ym-btn-secondary" style="width:100%; margin-top:6px;">新しくアカウントを作成する</button>
								</div>
							</div>
						</div>
					`
					: `
						<form id="ym-register-form">
							<p class="ym-required-legend"><span class="ym-required-mark" aria-hidden="true">*</span> は必須項目です（ログインIDとパスワードは自動発行されます）</p>
							<div class="ym-form-group">
								<label class="ym-label ym-label-stacked" for="ym-reg-nickname">
									<span class="ym-label-main">ニックネーム<span class="ym-required-mark" aria-hidden="true">*</span></span>
									<span class="ym-label-sub">あとで変更可・匿名投稿OK</span>
								</label>
								<input type="text" id="ym-reg-nickname" class="ym-input" maxlength="30" autocomplete="nickname" placeholder="例：アピクラ遠征民" required>
							</div>
							${hasTurnstile ? '<div id="ym-turnstile-container" class="ym-turnstile-wrap"></div>' : ''}
							<div class="ym-legal-consent-box">
								<label class="ym-legal-consent-check" for="ym-reg-legal-check">
									<input type="checkbox" id="ym-reg-legal-check">
									<span>${buildLegalLinkHtml('terms', '利用規約・免責事項')}および${buildLegalLinkHtml('privacy', 'プライバシーポリシー')}に同意する</span>
								</label>
								<p id="ym-reg-legal-err" class="ym-legal-consent-err" hidden>アカウントを作成するには利用規約・プライバシーポリシーへの同意が必要です。</p>
								<p class="ym-field-hint" style="margin-top:4px;">※ ID・パスワード紛失かつブラウザ履歴消去時は原則復旧できません。</p>
							</div>
							<button type="submit" class="ym-submit-btn">アカウントを作成する</button>
						</form>
					`)
				: `
					<form id="ym-login-form">
						<p class="ym-required-legend"><span class="ym-required-mark" aria-hidden="true">*</span> は必須項目です</p>
						<div class="ym-form-group">
							<label class="ym-label ym-label-stacked" for="ym-login-username">
								<span class="ym-label-main">ログインID<span class="ym-required-mark" aria-hidden="true">*</span></span>
								<span class="ym-label-sub">変更不可</span>
							</label>
							<input type="text" id="ym-login-username" class="ym-input" maxlength="60" autocomplete="username" placeholder="例：yorimichi_xxxxxxxx" required>
							<p class="ym-field-hint">※ニックネームではなく、登録時に自動発行されたIDです（保存した画像をご確認ください）</p>
						</div>
						<div class="ym-form-group">
							<label class="ym-label ym-label-stacked" for="ym-login-password">
								<span class="ym-label-main">パスワード<span class="ym-required-mark" aria-hidden="true">*</span></span>
							</label>
							<div class="ym-pw-field-wrap">
								<input type="password" id="ym-login-password" class="ym-input ym-pw-input" maxlength="32" autocomplete="current-password" required>
								<button type="button" class="ym-btn-secondary ym-pw-toggle-btn" data-toggle-pw-visibility="ym-login-password" aria-label="パスワードを表示" aria-pressed="false">${buildPasswordToggleIconSvg(false)}</button>
							</div>
						</div>
						${hasTurnstile ? '<div id="ym-turnstile-container" class="ym-turnstile-wrap"></div>' : ''}
						<button type="submit" class="ym-submit-btn">ログイン</button>
					</form>
				`
			}
		`;
		if (hasTurnstile) {
			mountTurnstileInAuthModal();
		}
	}

	async function openAuthModal(initialTab = 'login') {
		state.authModalTab = (initialTab === 'register' || initialTab === 'signup') ? 'signup' : 'login';
		state.pendingCredentials = null;
		state.pendingCredentialsCopied = false;
		if (state.auth && state.auth.token) {
			try {
				const me = await apiFetch('/auth/me', { method: 'GET' });
				state.mypageData = me;
				if (me && me.user) {
					state.auth.user = me.user;
					saveAuth(state.auth);
					state.likedSpotIds = new Set((me.liked_spots || []).map(s => Number(s.id)));
				}
			} catch (e) {}
		}
		renderAuthModalContent();
		document.getElementById('ym-auth-modal').classList.add('open');
	}

	let activeShioriSpotSetCache = null;

	function getActiveShioriSpotIdSet() {
		const items = (state.activeShiori && Array.isArray(state.activeShiori.items)) ? state.activeShiori.items : null;
		if (!items || items.length === 0) return null;
		if (activeShioriSpotSetCache && activeShioriSpotSetCache.itemsRef === items && activeShioriSpotSetCache.len === items.length) {
			return activeShioriSpotSetCache.set;
		}
		const set = new Set();
		for (let i = 0; i < items.length; i++) {
			const sid = Number(items[i] && items[i].spot_id);
			if (sid > 0) set.add(sid);
		}
		activeShioriSpotSetCache = { itemsRef: items, len: items.length, set };
		Promise.resolve().then(() => {
			activeShioriSpotSetCache = null;
		});
		return set;
	}

	function isSpotBookmarkedOrInShiori(spotId) {
		const sid = Number(spotId);
		const shioriSet = getActiveShioriSpotIdSet();
		if (shioriSet && shioriSet.has(sid)) {
			return true;
		}
		return state.wishlistSpotIds.has(sid);
	}

	async function toggleBookmarkSpot(spotId) {
		const sid = Number(spotId);
		if (!sid || pendingBookmarkOps.has(sid)) return;

		const isUnplacedCandidateForSpot = (it) =>
			Number(it && it.spot_id) === sid && (String(it.item_type || '') === 'candidate' || !String(it.custom_time || '').trim());
		const isScheduledForSpot = (it) =>
			Number(it && it.spot_id) === sid && String(it.item_type || '') !== 'candidate' && Boolean(String(it.custom_time || '').trim());

		const wasInWishlist = state.wishlistSpotIds.has(sid);
		const activeItems = (state.activeShiori && Array.isArray(state.activeShiori.items)) ? state.activeShiori.items : null;
		const hasActiveCand = activeItems ? activeItems.some(isUnplacedCandidateForSpot) : false;
		const isScheduledInShiori = activeItems ? activeItems.some(isScheduledForSpot) : false;
		const isCurrentlySaved = wasInWishlist || hasActiveCand;

		if (!isCurrentlySaved && isScheduledInShiori) {
			showToast('すでにしおりのタイムラインに配置済みです');
			return;
		}

		const nextSaved = !isCurrentlySaved;
		const syncMypageWishlist = (saved) => {
			if (state.mypageData && typeof state.mypageData === 'object') {
				state.mypageData.wishlist_spot_ids = Array.from(state.wishlistSpotIds);
				const sp = getSpotById(sid);
				const prevRows = Array.isArray(state.mypageData.wishlist_spots) ? state.mypageData.wishlist_spots : [];
				if (saved && sp && !prevRows.some(r => Number(r.id) === sid)) {
					state.mypageData.wishlist_spots = [sp, ...prevRows];
				} else if (!saved) {
					state.mypageData.wishlist_spots = prevRows.filter(r => Number(r.id) !== sid);
				}
			}
		};
		const syncAllViews = () => {
			syncSpotActionButtonsUi(sid);
			refreshMainMapPins();
			renderActiveShioriDock();
			if (state.activeTab === 'plans') renderActivePanel();
			if (state.viewMode === 'mypage') renderMypageView();
		};

		// 楽観的更新
		if (nextSaved) {
			state.wishlistSpotIds.add(sid);
			unmarkCandidateDismissedAll(sid);
			if (state.activeShiori) {
				state.activeShiori.items = state.activeShiori.items || [];
				if (!state.activeShiori.items.some(it => Number(it.spot_id) === sid)) {
					state.activeShiori.items.push({
						item_type: 'spot',
						status: 'candidate',
						spot_id: sid,
						day_number: state.activeShioriDay,
						custom_time: '',
						end_time: '',
						duration_minutes: 15,
						custom_title: '',
						memo: ''
					});
					schedulePersistActiveShiori();
				}
			}
		} else {
			state.wishlistSpotIds.delete(sid);
			if (activeItems && hasActiveCand) {
				markCandidateDismissedForPlan(state.activeShiori.share_code, sid);
				state.activeShiori.items = activeItems.filter(it => !isUnplacedCandidateForSpot(it));
				schedulePersistActiveShiori();
			}
			// しおり一覧（マイしおり）側のキャッシュ内にある未配置候補も同期除外（配置済み予定は保護）
			if (state.mypageData && Array.isArray(state.mypageData.plans)) {
				state.mypageData.plans.forEach(pl => {
					if (pl && Array.isArray(pl.items)) {
						pl.items = pl.items.filter(it => !isUnplacedCandidateForSpot(it));
					}
				});
			}
		}

		syncMypageWishlist(nextSaved);
		syncAllViews();

		if (state.auth && state.auth.token) {
			// ログイン中：サーバー側のトグルAPI（/spots/{id}/bookmark）を同期実行
			const shouldCallServer = (nextSaved && !wasInWishlist) || (!nextSaved && wasInWishlist);
			if (!shouldCallServer) {
				showToast(nextSaved ? 'しおり候補に追加しました' : 'しおり候補から外しました');
				return;
			}
			const opPromise = (async () => {
				try {
					const res = await apiFetch(`/spots/${sid}/bookmark`, { method: 'POST', body: JSON.stringify({}) });
					const isActive = Boolean(res && res.active);
					if (isActive) {
						state.wishlistSpotIds.add(sid);
						unmarkCandidateDismissedAll(sid);
						showToast('しおり候補に追加しました');
					} else {
						state.wishlistSpotIds.delete(sid);
						showToast('しおり候補から外しました');
					}
					syncMypageWishlist(isActive);
				} catch (err) {
					if (wasInWishlist) state.wishlistSpotIds.add(sid);
					else state.wishlistSpotIds.delete(sid);
					syncMypageWishlist(wasInWishlist);
					showToast(err.message, true);
				} finally {
					pendingBookmarkOps.delete(sid);
					syncAllViews();
				}
			})();
			pendingBookmarkOps.set(sid, opPromise);
			await opPromise;
		} else {
			saveJson(STORAGE_KEYS.guestWishlist, Array.from(state.wishlistSpotIds));
			showToast(nextSaved ? 'しおり候補に追加しました' : 'しおり候補から外しました');
		}
	}

	function shouldShowInitialWelcome(params) {
		if (state.auth && state.auth.token) return false;
		try {
			if (localStorage.getItem(STORAGE_KEYS.welcomeSeen) === '1') return false;
		} catch (e) {}
		if (params.get('view') === 'mypage') return false;
		if (params.get('shiori') || params.get('q') || params.get('picks')) return false;
		return true;
	}

	function markWelcomeSeen() {
		try {
			localStorage.setItem(STORAGE_KEYS.welcomeSeen, '1');
		} catch (e) {}
	}

	const WELCOME_SECTION_IDS = ['basics', 'map', 'shiori', 'privacy'];

	function scrollToWelcomeSection(sectionKey, behavior = 'smooth') {
		const key = WELCOME_SECTION_IDS.includes(sectionKey) ? sectionKey : 'basics';
		const container = document.getElementById('ym-welcome-view');
		if (!container) return;
		container.querySelectorAll('[data-welcome-tab]').forEach(btn => {
			btn.classList.toggle('is-active', btn.dataset.welcomeTab === key);
		});
		const target = document.getElementById(`ym-welcome-sec-${key}`);
		if (target) {
			target.scrollIntoView({ behavior, block: 'start' });
		}
	}

	function enterWelcomeView(fromMap = false, options = {}) {
		state.welcomeOpenedFromMap = Boolean(fromMap);
		state.viewMode = 'welcome';
		closeMainSpotDrawer();
		// 全画面マップ表示中から開いたときに body.ym-map-expanded の固定スタイルが干渉しないよう一時解除する
		document.body.classList.remove('ym-map-expanded');
		const welcomeView = document.getElementById('ym-welcome-view');
		const mapView = document.getElementById('ym-map-view');
		const mypageView = document.getElementById('ym-mypage-view');
		const fabStack = document.getElementById('ym-fab-stack');
		const dockWrap = document.getElementById('ym-active-shiori-dock-wrap');
		if (mapView) mapView.style.display = 'none';
		if (mypageView) mypageView.style.display = 'none';
		if (fabStack) fabStack.style.display = 'none';
		if (dockWrap) dockWrap.style.display = 'none';
		const targetSection = WELCOME_SECTION_IDS.includes(options.section) ? options.section : '';
		if (welcomeView) {
			welcomeView.style.display = 'block';
			renderWelcomeView(targetSection || 'basics');
		}
		if (targetSection) {
			requestAnimationFrame(() => scrollToWelcomeSection(targetSection, 'auto'));
		} else {
			window.scrollTo({ top: 0, behavior: 'auto' });
		}
	}

	const LIGHT_GUIDE_CONFIG = {
		spots: {
			selector: '#ym-venue-select',
			text: 'まずは会場を選ぶと、周辺のお店や距離がすぐ見られます'
		},
		plans: {
			selector: '[data-preview-plan-map], [data-clone-shiori-code], #ym-fab-toggle',
			text: '気になるしおりを地図に表示したり、コピーして自分の予定にできます'
		},
		questions: {
			selector: '#ym-shared-search-input, #ym-panel-content',
			text: '終演後のご飯や移動の相談を見たり、気になった募集を保存できます'
		},
		shiori_edit: {
			selector: '#ym-shiori-edit-candidates-fab, #ym-time-calendar',
			text: '右下の「候補一覧」からお店を選び、入れたい時間枠をタップして配置できます'
		}
	};

	let activeLightGuideTargetEl = null;

	function clearLightGuide() {
		if (activeLightGuideTargetEl) {
			activeLightGuideTargetEl.classList.remove('ym-guide-highlight');
			activeLightGuideTargetEl = null;
		}
		const bar = document.getElementById('ym-light-guide-bar');
		if (bar) {
			bar.classList.remove('open');
		}
	}

	function startLightGuide(purpose) {
		clearLightGuide();
		const cfg = LIGHT_GUIDE_CONFIG[purpose];
		if (!cfg) return;

		let bar = document.getElementById('ym-light-guide-bar');
		if (!bar) {
			bar = document.createElement('div');
			bar.id = 'ym-light-guide-bar';
			bar.className = 'ym-light-guide-bar';
			bar.setAttribute('role', 'status');
			bar.setAttribute('aria-live', 'polite');
			bar.addEventListener('click', e => {
				if (e.target && e.target.closest('#ym-light-guide-close')) {
					clearLightGuide();
				}
			});
			document.body.appendChild(bar);
		}
		bar.innerHTML = `
			<span class="ym-light-guide-text">${escapeHtml(cfg.text)}</span>
			<button type="button" id="ym-light-guide-close" class="ym-light-guide-close" aria-label="ガイドを閉じる">×</button>
		`;
		bar.classList.add('open');

		const targetEl = document.querySelector(cfg.selector);
		if (targetEl) {
			activeLightGuideTargetEl = targetEl;
			targetEl.classList.add('ym-guide-highlight');
			const onInteract = () => clearLightGuide();
			targetEl.addEventListener('click', onInteract, { once: true });
			targetEl.addEventListener('change', onInteract, { once: true });
		}
	}

	async function exitWelcomeView(options = {}) {
		markWelcomeSeen();
		state.viewMode = 'map';
		state.welcomeOpenedFromMap = false;
		const purpose = String(options.purpose || '').trim();
		if (purpose === 'spots' || purpose === 'plans' || purpose === 'questions') {
			state.activeTab = purpose;
			syncTabButtons();
		}
		const welcomeView = document.getElementById('ym-welcome-view');
		const mapView = document.getElementById('ym-map-view');
		const fabStack = document.getElementById('ym-fab-stack');
		const dockWrap = document.getElementById('ym-active-shiori-dock-wrap');
		if (welcomeView) welcomeView.style.display = 'none';
		if (mapView) mapView.style.display = 'block';
		if (fabStack) fabStack.style.display = 'flex';
		if (dockWrap) dockWrap.style.display = 'block';
		syncFilterToggleUi();
		renderActivePanel();
		renderActiveShioriDock();
		if (!state.mapCollapsed && !state.mainMap) {
			await initMainGoogleMap();
		} else if (!state.mapCollapsed && state.mainMap) {
			requestAnimationFrame(() => {
				if (state.mapSizeMode === 'expanded') {
					updateExpandedMapHeightVar();
				}
				if (window.google && window.google.maps && window.google.maps.event) {
					window.google.maps.event.trigger(state.mainMap, 'resize');
				}
				flushDeferredMainMapSync();
			});
		}
		if (purpose === 'spots' || purpose === 'plans' || purpose === 'questions') {
			requestAnimationFrame(() => startLightGuide(purpose));
		}
	}

	function renderWelcomeView(activeSection = 'basics') {
		const container = document.getElementById('ym-welcome-view');
		if (!container) return;
		const isLoggedIn = Boolean(state.auth && state.auth.token);
		const fromMap = Boolean(state.welcomeOpenedFromMap);
		const currentSec = WELCOME_SECTION_IDS.includes(activeSection) ? activeSection : 'basics';

		const iconQuestion = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
		const iconAnswerReply = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
		const iconFabPlus = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
		const iconMapPin = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';
		const iconShiori = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="8" y1="7" x2="16" y2="7"/><line x1="8" y1="11" x2="14" y2="11"/></svg>';
		const miniVenuePinSvg = '<svg width="20" height="26" viewBox="0 0 28 36" aria-hidden="true"><path d="M14 1C7.373 1 2 6.373 2 13c0 8.5 12 21.5 12 21.5S26 21.5 26 13c0-6.627-5.373-12-12-12z" fill="#5CC8B2" stroke="#f7f7f7" stroke-width="2"/><circle cx="14" cy="13" r="4.2" fill="#f7f7f7"/></svg>';
		const miniSeqPinSvg = '<svg width="20" height="26" viewBox="0 0 28 36" aria-hidden="true"><path d="M14 1C7.373 1 2 6.373 2 13c0 8.5 12 21.5 12 21.5S26 21.5 26 13c0-6.627-5.373-12-12-12z" fill="#3B719F" stroke="#f7f7f7" stroke-width="2"/><text x="14" y="16.5" text-anchor="middle" font-size="11" font-weight="700" fill="#f7f7f7">1</text></svg>';
		const miniVenueSeqPinSvg = '<svg width="20" height="26" viewBox="0 0 28 36" aria-hidden="true"><path d="M14 1C7.373 1 2 6.373 2 13c0 8.5 12 21.5 12 21.5S26 21.5 26 13c0-6.627-5.373-12-12-12z" fill="#5CC8B2" stroke="#f7f7f7" stroke-width="2"/><text x="14" y="16.5" text-anchor="middle" font-size="11" font-weight="700" fill="#f7f7f7">2</text></svg>';
		const miniDetailPinSvg = '<svg width="20" height="26" viewBox="0 0 28 36" aria-hidden="true"><path d="M14 1C7.373 1 2 6.373 2 13c0 8.5 12 21.5 12 21.5S26 21.5 26 13c0-6.627-5.373-12-12-12z" fill="#dc2626" stroke="#f7f7f7" stroke-width="2"/><circle cx="14" cy="13" r="4.2" fill="#f7f7f7"/></svg>';

		const buildPurposeButtonsHtml = (includeFreeBtn = true) => `
			<div class="ym-welcome-purpose-list" aria-label="目的から始める">
				<button type="button" class="ym-welcome-purpose-btn is-spots" data-welcome-purpose="spots">
					<span class="ym-welcome-purpose-title">おすすめスポットを探す</span>
					<span class="ym-welcome-purpose-sub">会場周辺のカフェやご飯屋さんを地図から探せます</span>
				</button>
				<button type="button" class="ym-welcome-purpose-btn is-plans" data-welcome-purpose="plans">
					<span class="ym-welcome-purpose-title">旅のしおりを見る・真似する</span>
					<span class="ym-welcome-purpose-sub">みんなの遠征プランを見たり、コピーして自分の予定にできます</span>
				</button>
				<button type="button" class="ym-welcome-purpose-btn is-questions" data-welcome-purpose="questions">
					<span class="ym-welcome-purpose-title">地元勢の相談・回答を見る</span>
					<span class="ym-welcome-purpose-sub">終演後のご飯や移動の相談・おすすめ回答を見られます</span>
				</button>
				${includeFreeBtn ? `
					<button type="button" class="ym-welcome-purpose-btn is-free" data-welcome-purpose="free">
						<span class="ym-welcome-purpose-title">とりあえず地図をひらく</span>
						<span class="ym-welcome-purpose-sub">ガイドなしでそのまま地図画面へ</span>
					</button>
				` : ''}
			</div>
		`;

		const buildCtaGroup = (isBottom = false) => {
			if (fromMap) {
				if (isBottom) return '';
				return `
					<div class="ym-welcome-guide-heading">操作ガイドを試す</div>
					${buildPurposeButtonsHtml(false)}
					${!isLoggedIn ? `
						<div class="ym-welcome-cta-group" style="margin-top:10px;">
							<div class="ym-welcome-cta-row">
								<button type="button" class="ym-btn-secondary ym-welcome-btn-sub" data-welcome-action="register">10秒で新規作成</button>
								<button type="button" class="ym-btn-secondary ym-welcome-btn-sub" data-welcome-action="login">ログイン</button>
							</div>
						</div>
					` : ''}
				`;
			}
			if (isBottom) {
				return `
					<div class="ym-welcome-cta-group">
						<button type="button" class="ym-btn-primary ym-welcome-btn-main" data-welcome-purpose="free">とりあえず地図をひらく</button>
					</div>
				`;
			}
			return `
				${buildPurposeButtonsHtml(true)}
				${!isLoggedIn ? `
					<div class="ym-welcome-cta-group" style="margin-top:10px;">
						<div class="ym-welcome-cta-row">
							<button type="button" class="ym-btn-secondary ym-welcome-btn-sub" data-welcome-action="register">10秒で新規作成（メアド不要）</button>
							<button type="button" class="ym-btn-secondary ym-welcome-btn-sub" data-welcome-action="login">ログイン</button>
						</div>
					</div>
				` : ''}
			`;
		};

		container.innerHTML = `
			<div class="ym-welcome-inner">
				${fromMap ? `
					<div class="ym-welcome-topbar">
						<button type="button" class="ym-btn-secondary ym-welcome-back-btn" data-welcome-action="enter-map">← マップへ戻る</button>
					</div>
				` : ''}

				<header class="ym-welcome-hero">
					<h1 class="ym-welcome-title">${escapeHtml(ymConfig.siteTitle)}の使い方</h1>
					<p class="ym-welcome-catch">ずっと真夜中でいいのに。ファンによる非公式・個人運営</p>
					<div class="ym-welcome-hero-intro">
						<p class="ym-welcome-hero-concept">『ずっと真夜中でいいのに。』Hall Tour 2027「アピクラ電機」（全23会場）に遠征する人・地元勢のための、お店探しと旅のしおり共有マップです。</p>
						<ul class="ym-welcome-pillars">
							<li class="ym-welcome-pillar-item">
								<span class="ym-welcome-pillar-icon" aria-hidden="true">${iconMapPin}</span>
								<div class="ym-welcome-pillar-body">
									<div class="ym-welcome-pillar-title">おすすめスポットを探す・登録する</div>
									<p class="ym-welcome-pillar-desc">会場周辺のカフェやご飯屋さんを地図から探せます。地元のおすすめや好きなお店を登録して、遠征勢やみんなに知ってもらうこともできます。</p>
								</div>
							</li>
							<li class="ym-welcome-pillar-item">
								<span class="ym-welcome-pillar-icon" aria-hidden="true">${iconShiori}</span>
								<div class="ym-welcome-pillar-body">
									<div class="ym-welcome-pillar-title">旅のしおりを作る</div>
									<p class="ym-welcome-pillar-desc">行きたい場所を時間枠に並べて、地図・PDF・カレンダーで当日持ち歩けます。</p>
								</div>
							</li>
							<li class="ym-welcome-pillar-item">
								<span class="ym-welcome-pillar-icon" aria-hidden="true">${iconQuestion}</span>
								<div class="ym-welcome-pillar-body">
									<div class="ym-welcome-pillar-title">地元勢に聞く・教える</div>
									<p class="ym-welcome-pillar-desc">終演後のご飯や移動の相談を募集したり、おすすめ店を教え合えます。</p>
								</div>
							</li>
						</ul>
						<p class="ym-welcome-hero-easy">見るだけ・お店探し・投稿は登録不要です。まずは地図を眺めるだけでも使えます。</p>
					</div>
					${buildCtaGroup(false)}
				</header>

				<nav class="ym-welcome-anchor-tabs" aria-label="使い方セクション">
					<button type="button" class="ym-welcome-anchor-tab ${currentSec === 'basics' ? 'is-active' : ''}" data-welcome-tab="basics">基本</button>
					<button type="button" class="ym-welcome-anchor-tab ${currentSec === 'map' ? 'is-active' : ''}" data-welcome-tab="map">地図・ピン</button>
					<button type="button" class="ym-welcome-anchor-tab ${currentSec === 'shiori' ? 'is-active' : ''}" data-welcome-tab="shiori">旅のしおり</button>
					<button type="button" class="ym-welcome-anchor-tab ${currentSec === 'privacy' ? 'is-active' : ''}" data-welcome-tab="privacy">公開情報</button>
				</nav>

				<section id="ym-welcome-sec-basics" class="ym-welcome-section">
					<h2 class="ym-welcome-h2">1. 基本（まずはここから）</h2>
					<table class="ym-welcome-auth-table" aria-label="登録なしと10秒登録の機能比較">
						<thead>
							<tr>
								<th>できること</th>
								<th>登録なし</th>
								<th>10秒登録</th>
							</tr>
						</thead>
						<tbody>
							<tr><td>地図を見る・お店を探す・絞り込む</td><td>○</td><td>○</td></tr>
							<tr><td>お助け募集の投稿・回答、スポット登録</td><td>○</td><td>○</td></tr>
							<tr><td>公開しおりの閲覧・作成・コピー</td><td>○</td><td>○</td></tr>
							<tr><td>旅のしおりの非公開管理</td><td>—</td><td>○</td></tr>
							<tr><td>お店や募集の保存（候補連携）・いいね</td><td>—</td><td>○</td></tr>
							<tr><td>複数端末での引き継ぎ・自分の投稿管理</td><td>—</td><td>○</td></tr>
						</tbody>
					</table>
					<p class="ym-welcome-auth-note">※ 10秒登録はメールアドレス不要・<code>yorimichi_</code> IDの発行のみで利用できます。</p>
					<ul class="ym-welcome-legend-rows">
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample"><span class="ym-welcome-fab-chip" aria-hidden="true">${iconFabPlus}</span></span>
							<span class="ym-welcome-legend-desc"><strong>右下の「＋」ボタン：</strong>新規の募集投稿・スポット登録・しおり作成はすべて画面右下の「＋」ボタンから行います。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-icon-chip">${iconQuestion}</span>
							<span class="ym-welcome-legend-desc"><strong>お助け募集・回答：</strong>会場を選んで知りたいこと（終演後の食事・ホテル周辺・移動手段など）を「＋」→「お助け質問をする」から投稿できます。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-icon-chip">${iconAnswerReply}</span>
							<span class="ym-welcome-legend-desc"><strong>募集への回答の仕方：</strong>募集一覧で気になる募集の「回答する」を押し、地図や検索でおすすめのお店を選んでカテゴリや一言メモを添えて投稿します。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-icon-chip">${iconMapPin}</span>
							<span class="ym-welcome-legend-desc"><strong>おすすめスポットの登録・共有（登録不要）：</strong>右下の「＋」→「スポットを登録する」から地図や場所検索でお店を選び、カテゴリやひとことメモ（推しポイント・混雑の目安など）を添えて投稿できます。登録されたお店はみんなの地図に載り、遠征勢のしおり候補としても使ってもらえます。すでに載っているお店も「追記レポを書く」や「⋯」→「＋ レポを追記」からコメント・写真を足せます。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-icon-chip">${iconShiori}</span>
							<span class="ym-welcome-legend-desc"><strong>旅のしおり：</strong>「＋」→「旅のしおりを作る」から会場・日程・タイトルを決めて作成し、候補を集めて時間枠へ並べられます。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-icon-chip">${BOOKMARK_OUTLINE_SVG}</span>
							<span class="ym-welcome-legend-desc"><strong>保存（ブックマーク）：</strong>おすすめスポットを保存してあとで見返したり旅のしおりの候補にできます。お助け募集を保存すると、自分のしおり編集画面の「候補一覧」へ自動で連携されます（要10秒登録）。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample"><span class="ym-welcome-help-chip" aria-hidden="true">${getHelpIconSvg(17)}</span></span>
							<span class="ym-welcome-legend-desc"><strong>各所のヘルプボタン：</strong>画面上部や各タブの青い <code>?</code> ボタンから、その画面の操作ヒントをすぐ開けます。</span>
						</li>
					</ul>
					<div class="ym-welcome-example-box">
						<div class="ym-welcome-example-label">回答の例</div>
						<p class="ym-welcome-example-line"><strong>募集：</strong>「終演後に1人で入れるご飯屋さんは？」</p>
						<p class="ym-welcome-example-line"><strong>回答：</strong>「回答する」から地図で駅前の店舗を選び、「22時まで営業・カウンター席あり」と一言添えて投稿。</p>
					</div>
				</section>

				<section id="ym-welcome-sec-map" class="ym-welcome-section">
					<h2 class="ym-welcome-h2">2. 地図・ピン</h2>
					<ul class="ym-welcome-legend-rows">
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-legend-pair">${miniVenuePinSvg}${miniSeqPinSvg}${miniVenueSeqPinSvg}</span>
							<span class="ym-welcome-legend-desc"><strong>会場ピン／しおり予定ピン：</strong>ミント色がライブ会場、青の連番がしおり配置済み予定（会場が予定にある場合はミント連番）です。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-legend-pair">
								<span class="ym-welcome-cand-dot" aria-hidden="true"></span>
								<span class="ym-welcome-placing-dot" aria-hidden="true"></span>
								${miniDetailPinSvg}
							</span>
							<span class="ym-welcome-legend-desc"><strong>候補／配置待機／詳細選択ピン：</strong>未配置の候補はアンバー小丸、配置待機中は赤の強調丸ピン、スポット詳細表示中は赤しずくピンが強調され会場との2点が収まるよう自動調整されます。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-legend-pair">
								<span class="ym-welcome-cluster-badge is-venue-ring" aria-hidden="true">4</span>
								<span class="ym-welcome-alpha-dot" aria-hidden="true">A</span>
								<span class="ym-welcome-shiori-pill-badge" aria-hidden="true">1–4</span>
							</span>
							<span class="ym-welcome-legend-desc"><strong>ピンが重なったとき：</strong>2〜3個は先端固定の花びら展開、4個以上はまとめピン（会場含む場合はミント枠）になります。タップで通常マップは <code>A, B, C…</code> 丸ピン＋下部リスト、しおり時は横長ピル <code>1–4</code> と無地ドット＋下部リストを表示し、選んだ1件だけしずく型ピンが立ちます。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample"><span class="ym-mh-pill-badge">地図 全画面</span></span>
							<span class="ym-welcome-legend-desc"><strong>地図サイズ切替：</strong>地図上部のボタンで「たたむ（リスト集中）／ふつう／全画面（地図から探す）」の3段階を切り替えられます。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample"><span class="ym-mh-pill-badge">絞込 ▾</span></span>
							<span class="ym-welcome-legend-desc"><strong>絞り込み・検索：</strong>上部バーの会場選択や「絞込 ▾」（共通検索・カテゴリ・時間帯）で地図と一覧をまとめて絞れます。さらに各タブで「営業中」「ライブ日営業」・並び替え（おすすめスポット）、募集状況・並び替え（お助け募集）、「マイしおり」切替・並び替え（旅のしおり）が使えます。</span>
						</li>
					</ul>
				</section>

				<section id="ym-welcome-sec-shiori" class="ym-welcome-section">
					<h2 class="ym-welcome-h2">3. 旅のしおり</h2>
					<p class="ym-welcome-note-line" style="margin:0 0 10px;">新しいしおりの作成は、画面右下の「＋」ボタン →「旅のしおりを作る」から始められます。自分の遠征計画だけでなく、地元の方のおすすめモデルコースをしおりで作って公開することもできます。</p>
					<ol class="ym-welcome-steps">
						<li><strong>候補を集める：</strong>編集画面右下の「候補一覧」→「＋ 候補を追加」から、おすすめスポット・お助け募集・地図検索の3ルートで追加。</li>
						<li><strong>時間枠へ連続配置する：</strong>編集画面右下の「候補一覧」を開いて「配置」を押し、時間枠をタップするだけで残りの候補もそのまま連続で並べていけます。</li>
						<li><strong>当日に使う：</strong>PDF保存またはカレンダー保存でそのまま持ち歩けます。</li>
					</ol>
					<ul class="ym-welcome-legend-rows">
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-icon-chip">${MAP_PIN_SVG}</span>
							<span class="ym-welcome-legend-desc"><strong>地図に反映：</strong>しおりの予定を上の地図へ番号付きで表示します。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-icon-chip">${COPY_SHIORI_SVG}</span>
							<span class="ym-welcome-legend-desc"><strong>コピー：</strong>公開しおりを自分のしおりとして複製できます。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-icon-chip">${HEART_OUTLINE_SVG}</span>
							<span class="ym-welcome-legend-desc"><strong>いいね：</strong>参考になったしおりを保存・評価できます。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-legend-pair">${EDIT_PEN_SVG}<span class="ym-mh-danger-icon">${TRASH_SVG}</span></span>
							<span class="ym-welcome-legend-desc"><strong>編集／削除：</strong>自分のしおりの編集や、不要な予定・しおりの削除を行います。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-legend-pair"><span class="ym-mh-hours-chip is-open">営業</span><span class="ym-mh-hours-chip is-closed">時間外</span></span>
							<span class="ym-welcome-legend-desc"><strong>営業時間の色分け：</strong>配置待機中、営業時間に合わせて時間枠が薄緑（営業中）／薄赤（時間外）で表示されます。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-icon-chip">${EXT_LINK_SVG}</span>
							<span class="ym-welcome-legend-desc"><strong>経路リンク：</strong>直線距離の横からGoogleマップの徒歩（1km未満）／電車・バス（1km以上）ルートを直接開けます。</span>
						</li>
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-legend-pair">${CAL_CHECK_SVG}${PRINT_DOC_SVG}</span>
							<span class="ym-welcome-legend-desc"><strong>カレンダー保存 (.ics)／PDF保存：</strong>スマホカレンダーへの一括登録や、淡色地図・リンク付きPDFを出力できます。</span>
						</li>
					</ul>
				</section>

				<section id="ym-welcome-sec-privacy" class="ym-welcome-section">
					<h2 class="ym-welcome-h2">4. 公開情報について</h2>
					<ul class="ym-welcome-legend-rows">
						<li class="ym-welcome-legend-row">
							<span class="ym-welcome-legend-sample ym-welcome-legend-pair">
								<span class="ym-welcome-eye-chip" aria-hidden="true">${EYE_OPEN_SVG}</span>
								<span class="ym-welcome-eye-chip is-private" aria-hidden="true">${EYE_CLOSED_SVG}</span>
							</span>
							<span class="ym-welcome-legend-desc"><strong>公開／非公開の状態：</strong>開いた目（<code>#666666</code>）＝公開中、閉じた目（<code>#979f9a</code>）＝非公開です。</span>
						</li>
					</ul>
					<p class="ym-welcome-note-line"><strong>初期状態と公開ルール：</strong>10秒登録後に新しく作ったしおりは最初は非公開で、編集画面の手動切替でのみ公開されます。未ログイン（登録なし）で作成・コピーしたしおりは公開状態のみ利用でき、後から10秒登録するとそのまま引き継いで非公開にも切り替えられます。</p>
					<p class="ym-welcome-note-line"><strong>ホテル等の自動マスク：</strong>宿泊先などのプライベート地点は本人の画面・PDFだけ正確に表示され、公開しおりや他人が見るPDFでは正確な場所が自動で隠れます。</p>
					<p class="ym-welcome-unofficial-note">※ 本ツールは『ずっと真夜中でいいのに。』ファンによる非公式・個人運営の遠征共有ツールです。公式・関係各所とは一切関係ありません。</p>
				</section>

				<section class="ym-welcome-closing">
					${buildCtaGroup(true)}
					<div class="ym-welcome-legal-links">${buildLegalLinksRowHtml()}</div>
				</section>
			</div>
		`;
	}

	async function enterMypageView(pushHistory = true) {
		markWelcomeSeen();
		state.returnToSpotContext = null;
		state.mapPreviewPlanId = 0;
		state.viewMode = 'mypage';
		closeMainSpotDrawer();
		if (pushHistory) {
			const url = new URL(window.location.href);
			url.searchParams.set('view', 'mypage');
			window.history.pushState({ ymView: 'mypage' }, '', url.toString());
		}
		const welcomeView = document.getElementById('ym-welcome-view');
		const mapView = document.getElementById('ym-map-view');
		const mypageView = document.getElementById('ym-mypage-view');
		const fabStack = document.getElementById('ym-fab-stack');
		const dockWrap = document.getElementById('ym-active-shiori-dock-wrap');
		if (welcomeView) welcomeView.style.display = 'none';
		if (mapView) mapView.style.display = 'none';
		if (fabStack) fabStack.style.display = 'none';
		if (dockWrap) dockWrap.style.display = 'none';
		if (mypageView) mypageView.style.display = 'block';

		if (state.auth && state.auth.token) {
			try {
				const me = await apiFetch('/auth/me', { method: 'GET' });
				if (me && me.user) {
					state.auth.user = me.user;
					saveAuth(state.auth);
					applyMypageDataToState(me);
				}
			} catch (e) {}
		}
		renderMypageView();
	}

	async function exitMypageView(pushHistory = true) {
		state.viewMode = 'map';
		state.mypageShioriFullscreen = false;
		if (state.activeShiori && state.shioriMode === 'view' && isShioriOwner(state.activeShiori)) {
			state.activeShiori = null;
			state.selectedShioriSlot = '';
		}
		if (pushHistory) {
			const url = new URL(window.location.href);
			url.searchParams.delete('view');
			window.history.pushState({ ymView: 'map' }, '', url.toString());
		}
		const mapView = document.getElementById('ym-map-view');
		const mypageView = document.getElementById('ym-mypage-view');
		const fabStack = document.getElementById('ym-fab-stack');
		const dockWrap = document.getElementById('ym-active-shiori-dock-wrap');
		if (mypageView) mypageView.style.display = 'none';
		if (mapView) mapView.style.display = 'block';
		if (fabStack) fabStack.style.display = 'flex';
		if (dockWrap) dockWrap.style.display = 'block';

		renderActivePanel();
		renderActiveShioriDock();
		if (!state.mapCollapsed && !state.mainMap) {
			await initMainGoogleMap();
		} else if (!state.mapCollapsed && state.mainMap) {
			await flushDeferredMainMapSync();
		}
	}

	function renderMypageView() {
		const container = document.getElementById('ym-mypage-view');
		if (!container) return;
		if (state.mypageShioriFullscreen && state.activeShiori) {
			container.innerHTML = '<div class="ym-mypage-page"><div id="ym-mypage-shiori-host" class="ym-mypage-shiori-fullscreen"></div></div>';
			const host = document.getElementById('ym-mypage-shiori-host');
			if (host) renderShioriWorkspace(host, state.activeShiori);
			return;
		}
		if (!state.auth || !state.auth.user) {
			container.innerHTML = `
				<div class="ym-mypage-topbar">
					<button type="button" id="ym-mypage-back-btn" class="ym-btn-secondary">← マップへ戻る</button>
					<strong style="font-size:14px;">マイページ</strong>
					<span></span>
				</div>
				<div class="ym-mypage-card" style="text-align:center;">
					<p style="font-size:13px; margin:0 0 12px;">ログインまたはニックネーム登録すると、行きたいリスト・いいね・しおりを引き継げます。</p>
					<button type="button" id="ym-mypage-open-login-btn" class="ym-btn-primary">ログイン / 新規登録</button>
				</div>
			`;
			return;
		}

		const u = state.auth.user;
		const mp = state.mypageData || { plans: [], spots: [], questions: [], liked_spots: [], wishlist_spots: [], visited_spots: [] };
		const resolveSpotRows = (idsSet, fallbackRows) => {
			if (idsSet instanceof Set) {
				const out = [];
				idsSet.forEach(id => {
					const sp = getSpotById(id) || (fallbackRows || []).find(r => Number(r.id) === Number(id));
					if (sp) out.push(sp);
				});
				return out;
			}
			return fallbackRows || [];
		};

		const wishlistList = resolveSpotRows(state.wishlistSpotIds, mp.wishlist_spots);
		const likedList = resolveSpotRows(state.likedSpotIds, mp.liked_spots);
		const myPlansList = dedupePlansList(mp.plans || []);

		const expandedKey = String(state.mypageExpandedKey || '');
		const PENCIL_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';
		const renderMypageSpotDetail = (spotRow) => {
			const fullSpot = (state.snapshot && Array.isArray(state.snapshot.spots))
				? (state.snapshot.spots.find(item => Number(item.id) === Number(spotRow.id)) || spotRow)
				: spotRow;
			const hoursHtml = renderBusinessHoursHtml(fullSpot);
			const photosHtml = renderSpotPhotoGalleryHtml(fullSpot);
			const commentText = fullSpot.comment ? `<p class="ym-mp-flat-detail-text">${escapeHtml(fullSpot.comment)}</p>` : '';
			const addrText = fullSpot.address ? `<div class="ym-mp-flat-detail-meta">${escapeHtml(fullSpot.address)}</div>` : '';
			return `
				<div class="ym-mp-flat-detail">
					${addrText}
					${hoursHtml}
					${commentText}
					${photosHtml}
				</div>
			`;
		};

		let tabBodyHtml = '';
		if (state.mypageTab === 'plans') {
			tabBodyHtml = `
				<div class="ym-mp-flat-list">
					${myPlansList.length
						? myPlansList.map(pl => {
							const v = getVenueById(pl.venue_id);
							const rowKey = `plan:${pl.id}`;
							const isExp = expandedKey === rowKey;
							const daysCnt = Math.max(1, Number(pl.days_count || 1));
							const daysAccent = daysCnt >= 3 ? '3plus' : String(daysCnt);
							return `
								<article class="ym-mp-flat-row ym-mp-plan-clickable-row" data-mypage-open-shiori="${escapeHtml(pl.share_code)}" role="button" tabindex="0" aria-label="${escapeHtml(pl.title)} を開く">
									<div class="ym-mp-flat-row-head">
										<div class="ym-mypage-item-main">
											<span class="ym-mypage-item-title ym-plan-flat-title" data-days-accent="${daysAccent}">${escapeHtml(pl.title)}</span>
											<span class="ym-mypage-item-meta">${v ? escapeHtml(getVenueTitle(v)) + ' / ' : ''}${daysCnt}日間</span>
										</div>
										<div class="ym-mp-flat-actions" data-stop-card-click="1">
											${renderPublicStatusEyeIcon(pl.is_public)}
											<button type="button" class="ym-activity-icon-btn is-delete" data-request-delete-shiori="${pl.id}" data-delete-shiori-title="${escapeHtml(pl.title)}" data-stop-card-click="1" aria-label="しおりを削除" title="しおりを削除">${TRASH_SVG}</button>
										</div>
									</div>
								</article>
							`;
						}).join('')
						: '<div style="padding:18px 0; font-size:12.5px; color:var(--ym-color-text-muted); text-align:center;">作成したしおりはありません</div>'}
				</div>
			`;
		} else if (state.mypageTab === 'wishlist') {
			const savedQuestions = (mp && Array.isArray(mp.saved_questions)) ? mp.saved_questions.slice().sort((a, b) => {
				const fullA = (state.snapshot && Array.isArray(state.snapshot.questions))
					? (state.snapshot.questions.find(item => Number(item.id) === Number(a.id)) || a)
					: a;
				const fullB = (state.snapshot && Array.isArray(state.snapshot.questions))
					? (state.snapshot.questions.find(item => Number(item.id) === Number(b.id)) || b)
					: b;
				const closedA = (Number(a.is_closed) === 1 || isQuestionDeadlinePassed(fullA)) ? 1 : 0;
				const closedB = (Number(b.is_closed) === 1 || isQuestionDeadlinePassed(fullB)) ? 1 : 0;
				if (closedA !== closedB) return closedA - closedB;
				return Number(b.id) - Number(a.id);
			}) : [];
			tabBodyHtml = `
				<h3 class="ym-mypage-subhead">しおり候補（${wishlistList.length}件）</h3>
				<div class="ym-mp-flat-list">
					${wishlistList.length
						? wishlistList.map(s => {
							const v = getVenueById(s.venue_id);
							const rowKey = `wish:${s.id}`;
							const isExp = expandedKey === rowKey;
							return `
								<article class="ym-mp-flat-row ${isExp ? 'is-expanded' : ''}" data-mypage-toggle-expand="${rowKey}">
									<div class="ym-mp-flat-row-head">
										<div class="ym-mypage-item-main">
											<span class="ym-mypage-item-title ym-cat-accent-title" data-cat-accent="${getCategoryAccentKey(s.category)}">${escapeHtml(s.place_name)}</span>
											${v ? `<span class="ym-mypage-item-meta">${escapeHtml(getVenueTitle(v))}</span>` : ''}
										</div>
										<div class="ym-mp-flat-actions" data-stop-card-click="1">
											<button type="button" class="ym-activity-icon-btn" data-mypage-focus-spot="${s.id}" data-stop-card-click="1" aria-label="マップで見る" title="マップで見る">${MAP_LINK_SVG}</button>
											<button type="button" class="ym-activity-icon-btn is-active" data-toggle-bookmark-spot="${s.id}" data-stop-card-click="1" aria-label="行きたい解除" title="行きたい解除">${BOOKMARK_FILLED_SVG}</button>
										</div>
									</div>
									${isExp ? renderMypageSpotDetail(s) : ''}
								</article>
							`;
						}).join('')
						: '<div style="padding:14px 0; font-size:12.5px; color:var(--ym-color-text-muted); text-align:center;">「行きたい」に保存したお店はまだありません</div>'}
				</div>
				<h3 class="ym-mypage-subhead" style="margin-top:16px;">保存したお助け募集（${savedQuestions.length}件）</h3>
				<div class="ym-mp-flat-list">
					${savedQuestions.length
						? savedQuestions.map(sq => {
							const rowKey = `savedq:${sq.id}`;
							const isExp = expandedKey === rowKey;
							const fullQ = (state.snapshot && Array.isArray(state.snapshot.questions))
								? (state.snapshot.questions.find(item => Number(item.id) === Number(sq.id)) || sq)
								: sq;
							const sqManuallyClosed = Number(sq.is_closed) === 1;
							const sqExpired = !sqManuallyClosed && isQuestionDeadlinePassed(fullQ);
							const sqClosed = sqManuallyClosed || sqExpired;
							const sqUrgent = !sqClosed && Number(fullQ.is_urgent) === 1;
							const sqStatusLabel = sqManuallyClosed ? '解決済' : (sqExpired ? '受付終了' : (sqUrgent ? '募集中・当日急募' : '募集中'));
							return `
								<article class="ym-mp-flat-row ${isExp ? 'is-expanded' : ''}" data-mypage-toggle-expand="${rowKey}">
									<div class="ym-mp-flat-row-head">
										<div class="ym-mypage-item-main">
											<span class="ym-q-status-flat ${sqClosed ? 'is-closed' : ''}" style="margin-bottom:2px;"><span class="ym-q-status-dot" aria-hidden="true"></span>${sqStatusLabel}</span>
											<span class="ym-mypage-item-title ym-cat-accent-title" data-cat-accent="${getCategoryAccentKey(sq.category)}">${escapeHtml(sq.title)}</span>
										</div>
										<div class="ym-mp-flat-actions" data-stop-card-click="1">
											<button type="button" class="ym-activity-icon-btn is-active" data-save-question="${sq.id}" data-stop-card-click="1" aria-label="保存解除" title="保存解除">${BOOKMARK_FILLED_SVG}</button>
										</div>
									</div>
									${isExp ? `<div class="ym-mp-flat-detail" data-stop-card-click="1">${renderQuestionAccordionHtml(fullQ)}</div>` : ''}
								</article>
							`;
						}).join('')
						: '<div style="padding:14px 0; font-size:12.5px; color:var(--ym-color-text-muted); text-align:center;">保存したお助け募集はまだありません</div>'}
				</div>
			`;
		} else if (state.mypageTab === 'liked') {
			tabBodyHtml = `
				<h3 class="ym-mypage-subhead">いいね（${likedList.length}件）</h3>
				<div class="ym-mp-flat-list">
					${likedList.length
						? likedList.map(s => {
							const isBm = isSpotBookmarkedOrInShiori(s.id);
							const v = getVenueById(s.venue_id);
							const rowKey = `liked:${s.id}`;
							const isExp = expandedKey === rowKey;
							return `
								<article class="ym-mp-flat-row ${isExp ? 'is-expanded' : ''}" data-mypage-toggle-expand="${rowKey}">
									<div class="ym-mp-flat-row-head">
										<div class="ym-mypage-item-main">
											<span class="ym-mypage-item-title ym-cat-accent-title" data-cat-accent="${getCategoryAccentKey(s.category)}">${escapeHtml(s.place_name)}</span>
											${v ? `<span class="ym-mypage-item-meta">${escapeHtml(getVenueTitle(v))}</span>` : ''}
										</div>
										<div class="ym-mp-flat-actions" data-stop-card-click="1">
											<button type="button" class="ym-activity-icon-btn" data-mypage-focus-spot="${s.id}" data-stop-card-click="1" aria-label="マップで見る" title="マップで見る">${MAP_LINK_SVG}</button>
											<button type="button" class="ym-activity-icon-btn ${isBm ? 'is-active' : ''}" data-toggle-bookmark-spot="${s.id}" data-stop-card-click="1" aria-label="行きたいに追加" title="行きたいに追加">${isBm ? BOOKMARK_FILLED_SVG : BOOKMARK_OUTLINE_SVG}</button>
											<button type="button" class="ym-activity-icon-btn is-active" data-like-spot="${s.id}" data-stop-card-click="1" aria-label="いいね解除" title="いいね解除">${HEART_FILLED_SVG}</button>
										</div>
									</div>
									${isExp ? renderMypageSpotDetail(s) : ''}
								</article>
							`;
						}).join('')
						: '<div style="padding:18px 0; font-size:12.5px; color:var(--ym-color-text-muted); text-align:center;">いいねしたお店はまだありません</div>'}
				</div>
			`;
		} else {
			const mySpots = mp.spots || [];
			const myReports = mp.reports || [];
			const myQuestions = mp.questions || [];
			let activeFilter = state.mypageActivityFilter || 'questions';
			if (!['questions', 'spots', 'reports'].includes(activeFilter)) {
				activeFilter = 'questions';
			}

			const pills = [
				{ key: 'questions', label: `お助け募集 (${myQuestions.length})` },
				{ key: 'spots', label: `おすすめスポット (${mySpots.length})` },
				{ key: 'reports', label: `コメント (${myReports.length})` }
			];

			let rowsHtml = '';
			let statusFilterBarHtml = '';
			if (activeFilter === 'questions') {
				const mpQFilter = state.mypageQuestionStatusFilter || 'all';
				statusFilterBarHtml = `
					<div style="display:flex; justify-content:flex-end; margin-bottom:8px;">
						<select id="ym-mp-filter-q-status" class="ym-sort-select" aria-label="募集状況で絞り込み">
							<option value="all" ${mpQFilter === 'all' ? 'selected' : ''}>すべて</option>
							<option value="open" ${mpQFilter === 'open' ? 'selected' : ''}>募集中</option>
							<option value="closed" ${mpQFilter === 'closed' ? 'selected' : ''}>解決済み</option>
						</select>
					</div>
				`;
				const filteredMyQ = myQuestions.filter(q => {
					if (mpQFilter === 'all') return true;
					const fullQ = (state.snapshot && Array.isArray(state.snapshot.questions))
						? (state.snapshot.questions.find(item => Number(item.id) === Number(q.id)) || q)
						: q;
					const isClosed = Number(q.is_closed) === 1 || isQuestionDeadlinePassed(fullQ);
					return mpQFilter === 'closed' ? isClosed : !isClosed;
				}).slice().sort((a, b) => {
					const fullA = (state.snapshot && Array.isArray(state.snapshot.questions))
						? (state.snapshot.questions.find(item => Number(item.id) === Number(a.id)) || a)
						: a;
					const fullB = (state.snapshot && Array.isArray(state.snapshot.questions))
						? (state.snapshot.questions.find(item => Number(item.id) === Number(b.id)) || b)
						: b;
					const closedA = (Number(a.is_closed) === 1 || isQuestionDeadlinePassed(fullA)) ? 1 : 0;
					const closedB = (Number(b.is_closed) === 1 || isQuestionDeadlinePassed(fullB)) ? 1 : 0;
					if (closedA !== closedB) return closedA - closedB;
					return Number(b.id) - Number(a.id);
				});
				rowsHtml = filteredMyQ.length
					? filteredMyQ.map(q => {
						const rowKey = `actq:${q.id}`;
						const isExp = expandedKey === rowKey;
						const fullQ = (state.snapshot && Array.isArray(state.snapshot.questions))
							? (state.snapshot.questions.find(item => Number(item.id) === Number(q.id)) || q)
							: q;
						const isManuallyClosed = Number(q.is_closed) === 1;
						const isDeadlineClosed = !isManuallyClosed && isQuestionDeadlinePassed(fullQ);
						const isAnyClosed = isManuallyClosed || isDeadlineClosed;
						const isUrgentOpen = !isAnyClosed && Number(q.is_urgent || fullQ.is_urgent) === 1;
						const statusLabel = isManuallyClosed ? '解決済' : (isDeadlineClosed ? '受付終了' : (isUrgentOpen ? '募集中・当日急募' : '募集中'));
						const metaParts = [];
						if (q.created_at) metaParts.push(String(q.created_at).slice(0, 10));
						if (Number(q.answers_count || 0) > 0) metaParts.push(`回答 ${Number(q.answers_count)}件`);
						const metaStr = metaParts.join(' / ');
						return `
							<article class="ym-mp-flat-row ${isExp ? 'is-expanded' : ''}" data-mypage-toggle-expand="${rowKey}">
								<div class="ym-mp-flat-row-head">
									<div class="ym-mypage-item-main">
										<span class="ym-q-status-flat ${isAnyClosed ? 'is-closed' : ''}" style="margin-bottom:2px;"><span class="ym-q-status-dot" aria-hidden="true"></span>${statusLabel}</span>
										<span class="ym-mypage-item-title ym-cat-accent-title" data-cat-accent="${getCategoryAccentKey(q.category)}">${escapeHtml(q.title || 'お助け募集')}</span>
										${metaStr ? `<span class="ym-mypage-item-meta">${escapeHtml(metaStr)}</span>` : ''}
									</div>
									<div class="ym-mp-flat-actions" data-stop-card-click="1">
										<button type="button" class="ym-activity-icon-btn" data-mypage-edit-question="${q.id}" data-stop-card-click="1" aria-label="編集" title="編集">${PENCIL_SVG}</button>
										<button type="button" class="ym-activity-icon-btn is-delete" data-mypage-delete-question="${q.id}" data-stop-card-click="1" aria-label="削除" title="削除">${TRASH_SVG}</button>
									</div>
								</div>
								${isExp ? `
									<div class="ym-mp-flat-detail" data-stop-card-click="1">
										${q.body ? `<p class="ym-mp-flat-detail-text">${escapeHtml(q.body)}</p>` : ''}
										<div style="margin:6px 0 8px;">
											<button type="button" class="ym-btn-secondary" style="padding:4px 10px; font-size:11.5px;" data-toggle-close-q="${q.id}" data-reopen="${isManuallyClosed ? '1' : '0'}" data-stop-card-click="1">${isManuallyClosed ? '募集を再開する' : '解決済みにする'}</button>
										</div>
										${renderQuestionAccordionHtml(fullQ, { hideCloseButton: true })}
									</div>
								` : ''}
							</article>
						`;
					}).join('')
					: '<div style="padding:18px 0; font-size:12.5px; color:var(--ym-color-text-muted); text-align:center;">該当するお助け募集はまだありません</div>';
			} else if (activeFilter === 'spots') {
				rowsHtml = mySpots.length
					? mySpots.map(s => {
						const rowKey = `acts:${s.id}`;
						const isExp = expandedKey === rowKey;
						const metaStr = `いいね ${s.likes_count || 0}${Number(s.other_reports_count || 0) > 0 ? ` / 他コメント ${Number(s.other_reports_count)}件` : ''}`;
						return `
							<article class="ym-mp-flat-row ${isExp ? 'is-expanded' : ''}" data-mypage-toggle-expand="${rowKey}">
								<div class="ym-mp-flat-row-head">
									<div class="ym-mypage-item-main">
										<span class="ym-mypage-item-title ym-cat-accent-title" data-cat-accent="${getCategoryAccentKey(s.category)}">${escapeHtml(s.place_name || 'スポット')}</span>
										<span class="ym-mypage-item-meta">${s.created_at ? escapeHtml(String(s.created_at).slice(0, 10)) + ' / ' : ''}${escapeHtml(metaStr)}</span>
									</div>
									<div class="ym-mp-flat-actions" data-stop-card-click="1">
										<button type="button" class="ym-activity-icon-btn" data-mypage-focus-spot="${s.id}" data-stop-card-click="1" aria-label="マップで見る" title="マップで見る">${MAP_LINK_SVG}</button>
										<button type="button" class="ym-activity-icon-btn" data-mypage-edit-spot="${s.id}" data-stop-card-click="1" aria-label="編集" title="編集">${PENCIL_SVG}</button>
										<button type="button" class="ym-activity-icon-btn is-delete" data-mypage-delete-spot="${s.id}" data-stop-card-click="1" aria-label="削除" title="削除">${TRASH_SVG}</button>
									</div>
								</div>
								${isExp ? renderMypageSpotDetail(s) : ''}
							</article>
						`;
					}).join('')
					: '<div style="padding:18px 0; font-size:12.5px; color:var(--ym-color-text-muted); text-align:center;">登録したおすすめスポットはまだありません</div>';
			} else {
				rowsHtml = myReports.length
					? myReports.map(r => {
						const rowKey = `actr:${r.id}`;
						const isExp = expandedKey === rowKey;
						const linkedSpot = (state.snapshot && Array.isArray(state.snapshot.spots))
							? state.snapshot.spots.find(item => Number(item.id) === Number(r.spot_id))
							: null;
						return `
							<article class="ym-mp-flat-row ${isExp ? 'is-expanded' : ''}" data-mypage-toggle-expand="${rowKey}">
								<div class="ym-mp-flat-row-head">
									<div class="ym-mypage-item-main">
										<span class="ym-mypage-item-title ym-cat-accent-title" data-cat-accent="${getCategoryAccentKey(linkedSpot ? linkedSpot.category : 'other')}">${escapeHtml(r.place_name || 'スポット')}</span>
										<span class="ym-mypage-item-meta">${r.created_at ? escapeHtml(String(r.created_at).slice(0, 10)) : ''}</span>
									</div>
									<div class="ym-mp-flat-actions" data-stop-card-click="1">
										${r.spot_id ? `<button type="button" class="ym-activity-icon-btn" data-mypage-focus-spot="${r.spot_id}" data-stop-card-click="1" aria-label="マップで見る" title="マップで見る">${MAP_LINK_SVG}</button>` : ''}
										<button type="button" class="ym-activity-icon-btn" data-mypage-edit-report="${r.id}" data-stop-card-click="1" aria-label="編集" title="編集">${PENCIL_SVG}</button>
										<button type="button" class="ym-activity-icon-btn is-delete" data-mypage-delete-report="${r.id}" data-stop-card-click="1" aria-label="削除" title="削除">${TRASH_SVG}</button>
									</div>
								</div>
								${isExp ? `
									<div class="ym-mp-flat-detail">
										${r.comment ? `<p class="ym-mp-flat-detail-text">${escapeHtml(r.comment)}</p>` : ''}
										${linkedSpot ? renderBusinessHoursHtml(linkedSpot) : ''}
										${linkedSpot ? renderSpotPhotoGalleryHtml(linkedSpot) : ''}
									</div>
								` : ''}
							</article>
						`;
					}).join('')
					: '<div style="padding:18px 0; font-size:12.5px; color:var(--ym-color-text-muted); text-align:center;">投稿したコメントはまだありません</div>';
			}

			tabBodyHtml = `
				<div class="ym-activity-pills" role="tablist" aria-label="投稿履歴フィルター">
					${pills.map(p => `<button type="button" class="ym-activity-pill ${activeFilter === p.key ? 'active' : ''}" data-mypage-activity-filter="${p.key}">${escapeHtml(p.label)}</button>`).join('')}
				</div>
				${statusFilterBarHtml}
				<div class="ym-mp-flat-list">
					${rowsHtml}
				</div>
			`;
		}

		const backArrowIconSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>';
		const gearIconSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
		container.innerHTML = `
			<div class="ym-mypage-topbar">
				<button type="button" id="ym-mypage-back-btn" class="ym-mypage-flat-icon-btn" aria-label="マップへ戻る" title="マップへ戻る">${backArrowIconSvg}</button>
				<strong class="ym-mypage-topbar-title">${escapeHtml(u.display_name || u.username)} のマイページ ${buildMiniHelpBtn('mypage')}</strong>
				<button type="button" id="ym-mypage-settings-btn" class="ym-mypage-flat-icon-btn" aria-label="アカウント設定" title="アカウント設定">${gearIconSvg}</button>
			</div>

			<div class="ym-mypage-main-card">
				<div class="ym-mypage-tabs">
					<button type="button" class="ym-mypage-tab-btn ${state.mypageTab === 'plans' ? 'active' : ''}" data-mypage-tab="plans">マイしおり</button>
					<button type="button" class="ym-mypage-tab-btn ym-mypage-tab-icon ${state.mypageTab === 'wishlist' ? 'active' : ''}" data-mypage-tab="wishlist" aria-label="しおり候補" title="しおり候補">${state.mypageTab === 'wishlist' ? BOOKMARK_FILLED_SVG : BOOKMARK_OUTLINE_SVG}</button>
					<button type="button" class="ym-mypage-tab-btn ym-mypage-tab-icon ${state.mypageTab === 'liked' ? 'active' : ''}" data-mypage-tab="liked" aria-label="いいね" title="いいね">${state.mypageTab === 'liked' ? HEART_FILLED_SVG : HEART_OUTLINE_SVG}</button>
					<button type="button" class="ym-mypage-tab-btn ${state.mypageTab === 'activity' ? 'active' : ''}" data-mypage-tab="activity">投稿履歴</button>
				</div>
				<div class="ym-mypage-main-body">
					${tabBodyHtml}
				</div>
			</div>
		`;
	}

	let pendingConfirmHandler = null;
	let pendingConfirmRequiresCheck = false;

	function resetConfirmModalState() {
		const checkWrap = document.getElementById('ym-confirm-check-wrap');
		const checkInput = document.getElementById('ym-confirm-check-input');
		const okBtn = document.getElementById('ym-confirm-ok-btn');
		pendingConfirmRequiresCheck = false;
		if (checkInput) checkInput.checked = false;
		if (checkWrap) checkWrap.style.display = 'none';
		if (okBtn) {
			okBtn.disabled = false;
			okBtn.classList.remove('is-danger');
		}
	}

	function openConfirmModal({ title = '確認', message = '', okLabel = '実行する', requireCheckLabel = '', danger = false, onConfirm = null } = {}) {
		const modal = document.getElementById('ym-confirm-modal');
		const titleEl = document.getElementById('ym-confirm-modal-title');
		const bodyEl = document.getElementById('ym-confirm-modal-body');
		const okBtn = document.getElementById('ym-confirm-ok-btn');
		const checkWrap = document.getElementById('ym-confirm-check-wrap');
		const checkInput = document.getElementById('ym-confirm-check-input');
		const checkText = document.getElementById('ym-confirm-check-text');
		if (!modal || !titleEl || !bodyEl || !okBtn) return;

		resetConfirmModalState();
		titleEl.textContent = title;
		bodyEl.innerHTML = message;
		okBtn.textContent = okLabel;
		okBtn.classList.toggle('is-danger', Boolean(danger));
		pendingConfirmHandler = onConfirm;

		const hasCheck = Boolean(requireCheckLabel);
		pendingConfirmRequiresCheck = hasCheck;
		if (checkWrap && checkInput && checkText) {
			checkInput.checked = false;
			checkText.textContent = hasCheck ? String(requireCheckLabel) : '';
			checkWrap.style.display = hasCheck ? '' : 'none';
		}
		okBtn.disabled = hasCheck;
		modal.classList.add('open');
	}

	function requestDeleteShiori(planId, planTitle) {
		const pid = Number(planId);
		if (!pid) return;
		const safeTitle = escapeHtml(planTitle || '無題のしおり');
		openConfirmModal({
			title: 'しおりを削除しますか？',
			message: `<div><strong>${safeTitle}</strong></div><div style="margin-top:6px; font-size:12px; color:var(--ym-color-text-muted);">※削除するとスケジュール・拠点メモを含め元に戻せません。</div>`,
			okLabel: '削除する',
			onConfirm: async () => {
				clearTimeout(shioriSaveTimer);
				shioriSaveTimer = null;
				shioriSaveQueued = false;
				const res = await apiFetch(`/shiori/${pid}/delete`, {
					method: 'POST',
					body: JSON.stringify({})
				});
				if (res && res.deleted) {
					if (res.payload) applyPayload(res.payload);
					if (res.share_code) {
						deletedPlanCodes.add(String(res.share_code));
						removeGuestShioriCode(res.share_code);
					}
					if (state.activeShiori && (Number(state.activeShiori.id) === pid || state.activeShiori.share_code === res.share_code)) {
						state.activeShiori = null;
						state.shioriMode = 'view';
						state.mypageShioriFullscreen = false;
						state.selectedShioriSlot = '';
						state.selectedCandidateKey = null;
		state.expandedCandidateKey = null;
						localStorage.removeItem(STORAGE_KEYS.activeShioriCode);
						const url = new URL(window.location.href);
						if (url.searchParams.has('myshiori')) {
							url.searchParams.delete('myshiori');
							window.history.replaceState({ ymView: state.viewMode }, '', url.toString());
						}
					}
					if (state.mypageData && Array.isArray(state.mypageData.plans)) {
						state.mypageData.plans = state.mypageData.plans.filter(pl => Number(pl.id) !== pid && (!res.share_code || pl.share_code !== res.share_code));
					}
					if (state.viewMode === 'mypage') {
						renderMypageView();
					} else {
						renderActivePanel();
					}
					renderActiveShioriDock();
					showToast('しおりを削除しました');
				}
			}
		});
	}

	function formatShioriAsPlainText(plan) {
		if (!plan) return '';
		const v = getVenueById(plan.venue_id);
		const daysCount = Math.max(1, Number(plan.days_count || 1));
		const lines = [];
		lines.push(`【${plan.title || '遠征しおり'}】`);
		if (v) lines.push(`会場: ${getVenueTitle(v)}`);
		if (plan.start_date) lines.push(`日程: ${plan.start_date}〜（${daysCount}日間）`);
		lines.push('');

		const allItems = plan.items || [];
		for (let i = 0; i < daysCount; i++) {
			const dayNum = i + 1;
			const dayLabel = formatPlanDayLabel(plan, dayNum);
			const isLive = isPlanDayLive(plan, dayNum);
			lines.push(`■ ${dayLabel}${isLive ? ' [LIVE]' : ''}`);
			const dayItems = allItems
				.filter(it => it.item_type !== 'candidate' && Number(it.day_number || 1) === dayNum && it.custom_time)
				.slice()
				.sort((a, b) => String(a.custom_time || '').localeCompare(String(b.custom_time || '')));
			if (!dayItems.length) {
				lines.push('  （予定なし）');
			} else {
				dayItems.forEach(it => {
					const spot = it.spot_id ? getSpotById(it.spot_id) : null;
					const title = spot ? spot.place_name : (it.custom_title || '予定');
					const dur = Number(it.duration_minutes || 15);
					const endStr = it.end_time || computeEndTime(it.custom_time, dur);
					const timePart = endStr ? `${it.custom_time}〜${endStr}` : it.custom_time;
					lines.push(`  ${timePart} ${title}${it.memo ? `（${it.memo}）` : ''}`);
				});
			}
			lines.push('');
		}

		const priv = (plan.extra && Array.isArray(plan.extra.private_spots)) ? plan.extra.private_spots : [];
		if (priv.length) {
			lines.push('■ 拠点メモ');
			priv.forEach(ps => {
				lines.push(`  [${PRIVATE_TYPE_LABELS[ps.type] || '拠点'}] ${ps.name || ''}`);
			});
		}
		return lines.join('\n').trim();
	}

	function openShioriSharePreview(plan) {
		const modal = document.getElementById('ym-shiori-share-modal');
		const bodyEl = document.getElementById('ym-shiori-share-body');
		if (!modal || !bodyEl || !plan) return;
		const v = getVenueById(plan.venue_id);
		const daysCount = Math.max(1, Number(plan.days_count || 1));
		const priv = (plan.extra && Array.isArray(plan.extra.private_spots)) ? plan.extra.private_spots : [];
		const privHtml = priv.length
			? `
				<div style="margin-top:10px; font-size:12px;">
					<strong>拠点メモ</strong>
					<ul class="ym-mypage-list" style="margin-top:4px;">
						${priv.map(ps => `<li><span><strong>[${escapeHtml(PRIVATE_TYPE_LABELS[ps.type] || '拠点')}]</strong> ${escapeHtml(ps.name || '')}</span></li>`).join('')}
					</ul>
				</div>
			`
			: '';

		bodyEl.innerHTML = `
			<div class="ym-share-meta-head">
				<div style="font-size:11.5px; color:var(--ym-color-text-muted);">
					${v ? escapeHtml(getVenueTitle(v)) + ' / ' : ''}${daysCount}日間${plan.start_date ? ' / ' + escapeHtml(plan.start_date) + '〜' : ''}
				</div>
				<h3 style="margin:2px 0 0; font-size:16px;">${escapeHtml(plan.title || '遠征しおり')}</h3>
			</div>
			${renderShioriMatrixHtml(plan, daysCount, false, true)}
			${privHtml}
		`;
		modal.classList.add('open');
	}

	function bindGlobalEvents() {
		// 絞り込み・共通検索・地図の折りたたみトグル
		document.getElementById('ym-toggle-filter-btn').addEventListener('click', () => {
			state.filterOpen = !state.filterOpen;
			syncFilterToggleUi();
		});

		const sharedSearchInput = document.getElementById('ym-shared-search-input');
		const sharedSearchClear = document.getElementById('ym-shared-search-clear-btn');
		let sharedSearchTimer = null;
		sharedSearchInput.addEventListener('input', e => {
			state.searchQuery = e.target.value;
			state.returnToSpotContext = null;
			if (sharedSearchClear) {
				sharedSearchClear.style.display = state.searchQuery ? 'inline-flex' : 'none';
			}
			syncFilterToggleUi();
			// 1文字ごとの全ピン再計算・一覧再描画を避け、入力が落ち着いた時点で1回だけ反映する
			clearTimeout(sharedSearchTimer);
			sharedSearchTimer = setTimeout(async () => {
				sharedSearchTimer = null;
				await refreshMainMapPins();
				renderActivePanel();
			}, SHARED_SEARCH_DEBOUNCE_MS);
		});
		sharedSearchClear.addEventListener('click', async () => {
			clearTimeout(sharedSearchTimer);
			sharedSearchTimer = null;
			state.searchQuery = '';
			sharedSearchInput.value = '';
			sharedSearchClear.style.display = 'none';
			syncFilterToggleUi();
			await refreshMainMapPins();
			renderActivePanel();
		});

		document.getElementById('ym-toggle-map-btn').addEventListener('click', async () => {
			const nextMode = state.mapSizeMode === 'normal'
				? 'expanded'
				: (state.mapSizeMode === 'expanded' ? 'collapsed' : 'normal');
			await setMapSizeMode(nextMode);
		});

		const mapRestoreBtn = document.getElementById('ym-map-restore-btn');
		if (mapRestoreBtn) {
			mapRestoreBtn.addEventListener('click', async () => {
				await setMapSizeMode('normal');
			});
		}

		window.addEventListener('resize', createRafThrottle(() => {
			if (state.mapSizeMode === 'expanded' && state.viewMode !== 'mypage') {
				updateExpandedMapHeightVar();
			}
		}));

		// 開いている「⋯」メニューを外側タップで閉じる
		document.addEventListener('keydown', e => {
			if (e.key === 'Escape') {
				const legalModal = document.getElementById('ym-legal-modal');
				if (legalModal && legalModal.classList.contains('open')) {
					legalModal.classList.remove('open');
				}
			}
		});

		document.addEventListener('click', e => {
			const legalTrigger = e.target.closest('[data-open-legal-modal]');
			if (legalTrigger) {
				e.preventDefault();
				e.stopPropagation();
				openLegalModal(legalTrigger.dataset.openLegalModal || 'terms');
				return;
			}
			if (e.target && e.target.id === 'ym-dup-recreate-toggle') {
				e.preventDefault();
				const panel = document.getElementById('ym-dup-recreate-panel');
				if (panel) panel.hidden = !panel.hidden;
				return;
			}
			if (e.target && e.target.id === 'ym-dup-recreate-confirm') {
				e.preventDefault();
				state.bypassDuplicateAccountGuard = true;
				renderAuthModalContent();
				mountTurnstileIfNeeded();
				return;
			}
			document.querySelectorAll('details.ym-more-menu[open]').forEach(d => {
				if (!d.contains(e.target)) d.removeAttribute('open');
			});
		});

		bindPlacesAutocompleteInput(
			'ym-helper-place-search',
			'ym-helper-autocomplete-list',
			() => {
				const q = getQuestionById(state.helperQuestionId);
				return q ? getVenueById(q.venue_id) : getVenueById(state.selectedVenueId);
			},
			async placeData => {
				state.helperSelectedPlace = placeData;
				if (placeData.business_hours && !document.getElementById('ym-helper-hours').value) {
					document.getElementById('ym-helper-hours').value = placeData.business_hours;
				}
				renderHelperSelectedPlaceCard(placeData, '検索候補から選択中');
				document.querySelectorAll('.ym-helper-pin-chip').forEach(c => c.classList.remove('active'));
				if (placeData.lat && placeData.lng) {
					await setHelperSelectionMarker(placeData.lat, placeData.lng, placeData.place_name);
					if (state.helperMap) state.helperMap.setZoom(16);
				}
			},
			'ym-helper-search-exec-btn'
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
				const badgeEl = document.getElementById('ym-spot-selected-badge');
				if (badgeEl) {
					badgeEl.textContent = `選択済: ${placeData.place_name}`;
				}
				if (placeData.lat && placeData.lng) {
					await setSpotSelectionMarker(placeData.lat, placeData.lng, placeData.place_name);
				}
			}
		);

		document.getElementById('ym-cluster-list-panel').addEventListener('click', e => {
			if (e.target.closest('[data-close-cluster-list]')) {
			const selectVenueBtn = e.target.closest('[data-drawer-select-venue]');
			if (selectVenueBtn) {
				const vid = Number(selectVenueBtn.dataset.drawerSelectVenue || 0);
				state.selectedVenueId = vid;
				const venueSelect = document.getElementById('ym-venue-select');
				if (venueSelect) venueSelect.value = String(vid);
				const v = getVenueById(vid);
				if (v) {
					showMainVenueDrawer(v);
					if (state.mainMap && v.lat && v.lng) {
						state.mainMap.panTo({ lat: Number(v.lat), lng: Number(v.lng) });
						state.mainMap.setZoom(14);
					}
				}
				await refreshMainMapPins();
				renderActivePanel();
				return;
			}
			const jumpSpotBtn = e.target.closest('[data-drawer-jump-spot]');
			if (jumpSpotBtn) {
				const sid = Number(jumpSpotBtn.dataset.drawerJumpSpot || 0);
				closeMainSpotDrawer();
				state.activeTab = 'spots';
				state.expandedSpotId = sid;
				syncTabButtons();
				await refreshMainMapPins();
				renderActivePanel();
				setTimeout(() => {
					const cardEl = document.querySelector(`[data-open-spot-card="${sid}"]`);
					if (cardEl) cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
				}, 80);
				return;
			}
			const drawerLikeBtn = e.target.closest('[data-like-spot]');
			if (drawerLikeBtn) {
				e.stopPropagation();
				await handleLikeSpot(Number(drawerLikeBtn.dataset.likeSpot));
				return;
			}
			const drawerBmBtn = e.target.closest('[data-toggle-bookmark-spot]');
			if (drawerBmBtn) {
				e.preventDefault();
				e.stopPropagation();
				await toggleBookmarkSpot(Number(drawerBmBtn.dataset.toggleBookmarkSpot));
				return;
			}
			const drawerShareBtn = e.target.closest('[data-share-spot]');
			if (drawerShareBtn) {
				e.stopPropagation();
				await shareSpot(Number(drawerShareBtn.dataset.shareSpot));
				return;
			}
			const drawerReportBtn = e.target.closest('[data-open-report-spot]');
			if (drawerReportBtn) {
				e.stopPropagation();
				const parentMenu = drawerReportBtn.closest('details.ym-more-menu');
				if (parentMenu) parentMenu.removeAttribute('open');
				document.getElementById('ym-report-spot-id').value = drawerReportBtn.dataset.openReportSpot;
				document.getElementById('ym-report-question-id').value = drawerReportBtn.dataset.openReportQ || '0';
				document.getElementById('ym-report-comment').value = '';
				resetReportModalExtras();
				if (state.auth && state.auth.user) {
					document.getElementById('ym-report-nickname').value = state.auth.user.display_name || state.auth.user.username;
				}
				document.getElementById('ym-report-modal').classList.add('open');
				return;
			}
			const drawerAbuseBtn = e.target.closest('[data-abuse-type][data-abuse-id]');
			if (drawerAbuseBtn) {
				e.stopPropagation();
				const parentMenu = drawerAbuseBtn.closest('details.ym-more-menu');
				if (parentMenu) parentMenu.removeAttribute('open');
				openAbuseModal(drawerAbuseBtn.dataset.abuseType, drawerAbuseBtn.dataset.abuseId);
				return;
			}
			if (e.target.id === 'ym-drawer-add-poi-shiori') {
				const drawer = document.getElementById('ym-selected-spot-drawer');
				const poi = drawer ? drawer._poiDetail : null;
				if (!poi || !state.activeShiori || !isShioriOwner(state.activeShiori)) return;
				state.activeShiori.items = state.activeShiori.items || [];
				state.activeShiori.items.push({
					item_type: 'custom',
					status: 'candidate',
					spot_id: 0,
					day_number: state.activeShioriDay,
					custom_time: '',
					end_time: '',
					duration_minutes: 60,
					custom_title: '',
					memo: '',
					place: {
						place_name: poi.place_name || '指定した場所',
						address: poi.address || '',
						business_hours: poi.business_hours || '',
						google_place_id: poi.place_id || '',
						lat: Number(poi.lat || 0),
						lng: Number(poi.lng || 0)
					}
				});
				closeMainSpotDrawer();
				schedulePersistActiveShiori();
				refreshMainMapPins();
				showToast(`「${poi.place_name || '指定した場所'}」をしおり候補に追加しました`);
				return;
			}
			if (e.target.id === 'ym-drawer-register-poi') {
				const drawer = document.getElementById('ym-selected-spot-drawer');
				const poi = drawer ? drawer._poiDetail : null;
				if (!poi) return;
				openSpotModal({ mode: 'public_spot', modalTitle: 'スポット登録', venueId: state.selectedVenueId });
				state.spotSelectedPlace = {
					existing_spot_id: 0,
					place_name: poi.place_name,
					address: poi.address || '',
					business_hours: poi.business_hours || '',
					weekday_descriptions: poi.weekday_descriptions || [],
					rating: poi.rating || 0,
					user_rating_count: poi.user_rating_count || 0,
					google_place_id: poi.place_id || '',
					lat: Number(poi.lat || 0),
					lng: Number(poi.lng || 0)
				};
				document.getElementById('ym-spot-name').value = poi.place_name;
				document.getElementById('ym-spot-selected-badge').textContent = `選択済: ${poi.place_name}`;
			}
		});

		window.addEventListener('popstate', async () => {
			const params = new URLSearchParams(window.location.search);
			const qId = Number(params.get('q') || 0);
			state.expandedQuestionId = qId > 0 ? qId : 0;
			if (state.activeTab === 'questions') {
				await refreshMainMapPins();
				renderActivePanel();
			}
		});

		document.getElementById('ym-venue-select').addEventListener('change', async e => {
			state.selectedVenueId = Number(e.target.value || 0);
			state.returnToSpotContext = null;
			state.mapPreviewPlanId = 0;
			closeMainSpotDrawer();
			const v = getVenueById(state.selectedVenueId);
			if (state.mainMap && v && v.lat) {
				state.mainMap.panTo({ lat: Number(v.lat), lng: Number(v.lng) });
				state.mainMap.setZoom(14);
			}
			await refreshMainMapPins();
			renderActivePanel();
		});

		document.getElementById('ym-cat-filter-row').addEventListener('click', async e => {
			const btn = e.target.closest('[data-filter-cat]');
			if (!btn) return;
			state.selectedCategory = btn.dataset.filterCat;
			document.querySelectorAll('#ym-cat-filter-row .ym-filter-chip').forEach(c => c.classList.remove('active'));
			btn.classList.add('active');
			syncFilterToggleUi();
			await refreshMainMapPins();
			renderActivePanel();
		});

		document.getElementById('ym-time-filter-row').addEventListener('click', async e => {
			const btn = e.target.closest('[data-filter-time]');
			if (!btn) return;
			state.selectedTimeSlot = btn.dataset.filterTime;
			document.querySelectorAll('#ym-time-filter-row .ym-filter-chip').forEach(c => c.classList.remove('active'));
			btn.classList.add('active');
			syncFilterToggleUi();
			await refreshMainMapPins();
			renderActivePanel();
		});

		document.querySelector('.ym-tabs').addEventListener('click', async e => {
			const btn = e.target.closest('.ym-tab-btn');
			if (!btn) return;
			const nextTab = btn.dataset.tab;
			if (nextTab === 'plans' && state.activeTab === 'plans' && state.activeShiori) {
				if (isShioriEditing()) {
					const pEl = document.getElementById('ym-panel-content');
					await flushActiveShioriEdits(pEl);
					state.plansSubTab = 'mine';
				}
				state.activeShiori = null;
				state.shioriMode = 'view';
				state.selectedShioriSlot = '';
				state.selectedCandidateKey = null;
		state.expandedCandidateKey = null;
				localStorage.removeItem(STORAGE_KEYS.activeShioriCode);
			}
			state.activeTab = nextTab;
			state.returnToSpotContext = null;
			state.mapPreviewPlanId = 0;
			closeMainSpotDrawer();
			syncTabButtons();
			await refreshMainMapPins();
			renderActivePanel();
			renderActiveShioriDock();
		});

		document.getElementById('ym-gps-btn').addEventListener('click', async () => {
			if (!navigator.geolocation || !state.mainMap) return;
			navigator.geolocation.getCurrentPosition(async pos => {
				const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
				state.userCoords = coords;
				state.mainMap.panTo(coords);
				state.mainMap.setZoom(15);

				const ready = await waitForGoogleMaps(3000);
				if (ready) {
					const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
					if (state.currentLocationMarker) {
						state.currentLocationMarker.map = null;
					}
					state.currentLocationMarker = new AdvancedMarkerElement({
						position: coords,
						map: state.mainMap,
						title: '現在地',
						content: createCurrentLocationBadge()
					});
				}
				if (state.activeTab === 'spots' && state.sortBy.spots === 'near_gps') {
					renderActivePanel();
				}
			});
		});

		document.getElementById('ym-open-help-btn').addEventListener('click', () => {
			enterWelcomeView(true);
		});
		const welcomeEl = document.getElementById('ym-welcome-view');
		if (welcomeEl) {
			welcomeEl.addEventListener('click', async e => {
				const tabBtn = e.target.closest('[data-welcome-tab]');
				if (tabBtn) {
					scrollToWelcomeSection(tabBtn.dataset.welcomeTab, 'smooth');
					return;
				}
				const purposeBtn = e.target.closest('[data-welcome-purpose]');
				if (purposeBtn) {
					await exitWelcomeView({ purpose: purposeBtn.dataset.welcomePurpose });
					return;
				}
				const actionBtn = e.target.closest('[data-welcome-action]');
				if (!actionBtn) return;
				const act = actionBtn.dataset.welcomeAction;
				if (act === 'register') {
					openAuthModal('register');
				} else if (act === 'login') {
					openAuthModal('login');
				} else if (act === 'enter-map') {
					await exitWelcomeView();
				}
			});
		}
		const fallbackOpenBtn = document.getElementById('ym-map-fallback-open-btn');
		if (fallbackOpenBtn) {
			fallbackOpenBtn.addEventListener('click', async () => {
				state.mapCollapsed = false;
				syncFilterToggleUi();
				if (!state.mainMap) {
					await initMainGoogleMap();
				} else {
					await flushDeferredMainMapSync();
				}
			});
		}
		document.getElementById('ym-open-auth-btn').addEventListener('click', () => {
			if (state.auth && state.auth.token) {
				enterMypageView(true);
			} else {
				openAuthModal('login');
			}
		});
		window.addEventListener('popstate', () => {
			const params = new URLSearchParams(window.location.search);
			const isMypage = params.get('view') === 'mypage';
			const myShiori = params.get('myshiori') || '';
			if (isMypage && state.viewMode !== 'mypage') {
				enterMypageView(false);
			} else if (!isMypage && state.viewMode === 'mypage') {
				state.mypageShioriFullscreen = false;
				state.shioriMode = 'view';
				exitMypageView(false);
			} else if (isMypage && !myShiori && state.mypageShioriFullscreen) {
				state.mypageShioriFullscreen = false;
				state.shioriMode = 'view';
				state.selectedShioriSlot = '';
				renderMypageView();
			}
		});
		document.getElementById('ym-nudge-open-signup-btn').addEventListener('click', () => {
			document.getElementById('ym-guest-nudge-modal').classList.remove('open');
			openAuthModal('signup');
		});

		const fabStackEl = document.getElementById('ym-fab-stack');
		const fabToggleBtn = document.getElementById('ym-fab-toggle');
		const fabMenuEl = document.getElementById('ym-fab-menu');
		const closeFabMenu = () => {
			if (fabMenuEl) fabMenuEl.hidden = true;
			if (fabToggleBtn) {
				fabToggleBtn.classList.remove('is-open');
				fabToggleBtn.setAttribute('aria-expanded', 'false');
				fabToggleBtn.setAttribute('aria-label', '作成メニューを開く');
			}
		};
		const toggleFabMenu = () => {
			if (!fabMenuEl || !fabToggleBtn) return;
			const willOpen = fabMenuEl.hidden;
			if (willOpen) {
				const shioriItem = document.getElementById('ym-fab-shiori');
				if (shioriItem) {
					const titleEl = shioriItem.querySelector('.ym-fab-menu-title');
					const subEl = shioriItem.querySelector('.ym-fab-menu-sub');
					if (state.activeShiori && isShioriEditing()) {
						if (titleEl) titleEl.textContent = '編集中のしおりを開く';
						if (subEl) subEl.textContent = '現在の編集画面へ戻る';
					} else {
						if (titleEl) titleEl.textContent = '旅のしおりを作る';
						if (subEl) subEl.textContent = '1日〜複数日の遠征予定を組み立てる';
					}
				}
				fabMenuEl.hidden = false;
				fabToggleBtn.classList.add('is-open');
				fabToggleBtn.setAttribute('aria-expanded', 'true');
				fabToggleBtn.setAttribute('aria-label', '作成メニューを閉じる');
			} else {
				closeFabMenu();
			}
		};
		if (fabToggleBtn) {
			fabToggleBtn.addEventListener('click', e => {
				e.stopPropagation();
				toggleFabMenu();
			});
		}
		document.addEventListener('click', e => {
			if (fabMenuEl && !fabMenuEl.hidden && fabStackEl && !fabStackEl.contains(e.target)) {
				closeFabMenu();
			}
		});
		document.addEventListener('keydown', e => {
			if (e.key === 'Escape' && fabMenuEl && !fabMenuEl.hidden) {
				closeFabMenu();
			}
		});

		document.getElementById('ym-fab-question').addEventListener('click', e => {
			e.stopPropagation();
			closeFabMenu();
			if (state.selectedVenueId > 0) {
				document.getElementById('ym-q-venue').value = String(state.selectedVenueId);
			}
			if (state.auth && state.auth.user) {
				document.getElementById('ym-q-nickname').value = state.auth.user.display_name || state.auth.user.username;
				document.getElementById('ym-q-anonymous').checked = Boolean(state.auth.user.default_anonymous);
			}
			document.getElementById('ym-question-modal').classList.add('open');
		});
		document.getElementById('ym-fab-spot').addEventListener('click', e => {
			e.stopPropagation();
			closeFabMenu();
			openSpotModal({ mode: 'public_spot', modalTitle: 'スポット登録', venueId: state.selectedVenueId });
		});
		document.getElementById('ym-fab-shiori').addEventListener('click', e => {
			e.stopPropagation();
			closeFabMenu();
			if (state.activeShiori && isShioriEditing()) {
				state.activeTab = 'plans';
				syncTabButtons();
				renderActivePanel();
				renderActiveShioriDock();
			} else {
				state.pendingCandidateSpotId = 0;
				openCreateShioriModal();
			}
		});

		document.body.addEventListener('click', e => {
			const gcalAddLink = e.target.closest('[data-gcal-add-key]');
			if (gcalAddLink) {
				e.stopPropagation();
				markGcalItemAdded(
					gcalAddLink.dataset.gcalAddShare || '',
					gcalAddLink.dataset.gcalAddKey || '',
					gcalAddLink.dataset.gcalAddHash || ''
				);
				setTimeout(() => {
					if (state.viewMode === 'mypage') renderMypageView();
					else renderActivePanel();
				}, 0);
				return;
			}
			const openGcalBtn = e.target.closest('[data-open-gcal-export]');
			if (openGcalBtn) {
				e.preventDefault();
				e.stopPropagation();
				if (state.activeShiori) openGcalExportModal(state.activeShiori);
				return;
			}
			const execGcalBtn = e.target.closest('[data-exec-gcal-export]');
			if (execGcalBtn) {
				e.preventDefault();
				e.stopPropagation();
				const ctx = state._gcalExportCtx;
				if (!ctx) return;
				const mode = execGcalBtn.dataset.execGcalExport;
				const targetEvents = (mode === 'diff' && ctx.diffEvents.length) ? ctx.diffEvents : ctx.events;
				const icsText = buildIcsContent(ctx.plan, targetEvents, ctx.nextSeq);
				const safeTitle = String(ctx.plan.title || 'shiori').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
				downloadIcsFile(`${safeTitle}${mode === 'diff' ? '_diff' : ''}.ics`, icsText);
				saveGcalExportHistory(ctx.shareCode, ctx.events, ctx.nextSeq);
				const gm = document.getElementById('ym-gcal-export-modal');
				if (gm) gm.classList.remove('open');
				if (state.viewMode === 'mypage') renderMypageView();
				else renderActivePanel();
				showToast(`カレンダーファイル（${targetEvents.length}件）を保存しました`);
				return;
			}
			if (e.target && e.target.id === 'ym-gcal-export-modal') {
				e.target.classList.remove('open');
				return;
			}
			const execPdfBtn = e.target.closest('[data-exec-pdf-export]');
			if (execPdfBtn) {
				e.preventDefault();
				e.stopPropagation();
				const pm = document.getElementById('ym-pdf-export-modal');
				if (pm) pm.classList.remove('open');
				if (state._pdfExportPlan) {
					printShioriPlan(state._pdfExportPlan);
				}
				return;
			}
			if (e.target && e.target.id === 'ym-pdf-export-modal') {
				e.target.classList.remove('open');
				return;
			}
			const miniHelpBtn = e.target.closest('[data-mini-help]');
			if (miniHelpBtn) {
				e.preventDefault();
				e.stopPropagation();
				openMiniHelpModal(miniHelpBtn.dataset.miniHelp);
				return;
			}
			if (e.target && e.target.id === 'ym-mini-help-modal') {
				e.target.classList.remove('open');
				return;
			}
			if (e.target && e.target.id === 'ym-mini-help-try-guide-btn') {
				const purpose = String(e.target.dataset.guidePurpose || '').trim();
				const mh = document.getElementById('ym-mini-help-modal');
				if (mh) mh.classList.remove('open');
				if (state.candidateSheetOpen) {
					closeCandidateBottomSheet({ resetReopenFlag: false });
				}
				if ((purpose === 'spots' || purpose === 'plans' || purpose === 'questions') && state.activeTab !== purpose) {
					state.activeTab = purpose;
					syncTabButtons();
					renderActivePanel();
				}
				if (purpose) {
					requestAnimationFrame(() => startLightGuide(purpose));
				}
				return;
			}
			if (e.target && e.target.id === 'ym-mini-help-open-guide-btn') {
				const targetSection = e.target.dataset.welcomeSection || 'basics';
				if (state.expandedClusterId) {
					closeExpandedCluster();
				}
				const mh = document.getElementById('ym-mini-help-modal');
				if (mh) mh.classList.remove('open');
				enterWelcomeView(true, { section: targetSection });
				return;
			}
			const closeBtn = e.target.closest('[data-close-modal]');
			if (closeBtn) {
				const modalId = closeBtn.dataset.closeModal;
				if (modalId === 'ym-auth-modal' && state.pendingCredentials) {
					const finishCredsClose = async () => {
						state.pendingCredentials = null;
						state.pendingCredentialsCopied = false;
						document.getElementById('ym-auth-modal').classList.remove('open');
						await enterMypageView(true);
						renderActivePanel();
					};
					if (!state.pendingCredentialsCopied) {
						openConfirmModal({
							title: '保管の確認',
							message: 'IDとパスワードを控えましたか？<br>この画面を閉じるとパスワードは再表示できません。',
							okLabel: '控えたので閉じる',
							onConfirm: finishCredsClose
						});
						return;
					}
					finishCredsClose();
					return;
				}
				document.getElementById(modalId).classList.remove('open');
			}
		});

		document.addEventListener('keydown', e => {
			if (e.key === 'Escape') {
				if (state.candidateSheetOpen) {
					closeCandidateBottomSheet({ resetReopenFlag: true });
					return;
				}
				if (state.expandedClusterId) {
					closeExpandedCluster();
					return;
				}
				const mh = document.getElementById('ym-mini-help-modal');
				if (mh && mh.classList.contains('open')) {
					mh.classList.remove('open');
				}
				const pm = document.getElementById('ym-pdf-export-modal');
				if (pm && pm.classList.contains('open')) {
					pm.classList.remove('open');
				}
				const gm = document.getElementById('ym-gcal-export-modal');
				if (gm && gm.classList.contains('open')) {
					gm.classList.remove('open');
				}
			}
		});

		// スポット登録モーダルの会場選択折りたたみ
		document.getElementById('ym-spot-venue-toggle-btn').addEventListener('click', () => {
			state.spotVenuePickerOpen = !state.spotVenuePickerOpen;
			document.getElementById('ym-spot-venue-grid').style.display = state.spotVenuePickerOpen ? 'grid' : 'none';
			document.getElementById('ym-spot-venue-toggle-btn').textContent = state.spotVenuePickerOpen ? '閉じる ▴' : '会場変更 ▾';
		});

		document.getElementById('ym-spot-venue-grid').addEventListener('click', e => {
			const btn = e.target.closest('[data-spot-venue-val]');
			if (!btn) return;
			const vid = Number(btn.dataset.spotVenueVal || 0);
			syncSpotVenueGrid(vid);
			state.spotVenuePickerOpen = false;
			document.getElementById('ym-spot-venue-grid').style.display = 'none';
			document.getElementById('ym-spot-venue-toggle-btn').textContent = '会場変更 ▾';
			const v = getVenueById(vid);
			if (v && state.spotMap && v.lat && v.lng) {
				state.spotMap.panTo({ lat: Number(v.lat), lng: Number(v.lng) });
			}
		});

		const spotPrivateGridEl = document.getElementById('ym-spot-private-grid');
		if (spotPrivateGridEl) {
			spotPrivateGridEl.addEventListener('click', e => {
				const btn = e.target.closest('[data-ptype]');
				if (!btn) return;
				state.spotPrivateType = btn.dataset.ptype;
				document.querySelectorAll('#ym-spot-private-grid .ym-push-btn').forEach(b => b.classList.remove('selected'));
				btn.classList.add('selected');
				const blurNoteEl = document.getElementById('ym-hotel-blur-note');
				if (blurNoteEl) blurNoteEl.style.display = (state.spotPrivateType === 'hotel') ? 'block' : 'none';
			});
		}

		document.getElementById('ym-abuse-reason-grid').addEventListener('click', e => {
			const btn = e.target.closest('[data-abuse-reason]');
			if (!btn) return;
			document.querySelectorAll('#ym-abuse-reason-grid .ym-push-btn').forEach(b => b.classList.remove('selected'));
			btn.classList.add('selected');
		});

		document.getElementById('ym-abuse-form').addEventListener('submit', async e => {
			e.preventDefault();
			if (!state.abuseTarget) return;
			const submitBtn = e.target.querySelector('button[type="submit"]');
			const reasonBtn = document.querySelector('#ym-abuse-reason-grid .ym-push-btn.selected');
			const baseReason = reasonBtn ? reasonBtn.dataset.abuseReason : '';
			const extraNote = document.getElementById('ym-abuse-note').value.trim();
			const reason = [baseReason, extraNote].filter(Boolean).join(' / ');

			await withSubmitLock(submitBtn, async () => {
				try {
					const res = await apiFetch('/report', {
						method: 'POST',
						body: JSON.stringify({
							target_type: state.abuseTarget.targetType,
							target_id: state.abuseTarget.targetId,
							reason
						})
					});
					if (res && res.payload) applyPayload(res.payload);
					document.getElementById('ym-abuse-modal').classList.remove('open');
					renderActivePanel();
					showToast('通報を受け付けました');
				} catch (err) {
					showToast(err.message, true);
				}
			});
		});

		document.getElementById('ym-helper-cat-grid').addEventListener('click', e => {
			const btn = e.target.closest('.ym-push-btn');
			if (!btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;
			const val = btn.dataset.val;
			const locked = state.helperLockedCategory || '';
			const lockedLocal = Boolean(state.helperLockedLocalFood);
			if (val === 'local_food') {
				if (!lockedLocal) {
					state.helperLocalFoodSelected = !state.helperLocalFoodSelected;
					syncHelperCategoryButtons();
				}
				return;
			}
			if (locked && locked !== 'local_food') {
				return;
			}
			if (locked === 'local_food') {
				state.helperExtraCategory = (state.helperExtraCategory === val) ? '' : val;
				syncHelperCategoryButtons();
				return;
			}
			state.helperExtraCategory = val;
			syncHelperCategoryButtons();
		});

		['ym-q-cat-grid', 'ym-q-time-grid', 'ym-spot-cat-grid'].forEach(gridId => {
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

		// 認証・マイページモーダルイベント
		const authBody = document.getElementById('ym-auth-modal-body');
		authBody.addEventListener('change', e => {
			if (e.target && e.target.id === 'ym-cred-confirm-check') {
				state.pendingCredentialsCopied = Boolean(e.target.checked);
				syncCredConfirmUi();
			}
		});

		authBody.addEventListener('click', async e => {
			const tabBtn = e.target.closest('[data-auth-tab]');
			if (tabBtn) {
				resetTurnstileWidget();
				state.authModalTab = tabBtn.dataset.authTab;
				renderAuthModalContent();
				return;
			}
			const saveImgBtn = e.target.closest('#ym-cred-save-image-btn');
			if (saveImgBtn) {
				if (!state.pendingCredentials) return;
				const creds = state.pendingCredentials;
				const nick = creds.display_name || (state.auth && state.auth.user && (state.auth.user.display_name || state.auth.user.username)) || '';
				try {
					await saveCredentialsAsImage(creds, nick);
				} catch (err) {
					showToast('画像の保存に失敗しました。画面のスクリーンショット等で保管してください。', true);
				}
				return;
			}
			const copyBtn = e.target.closest('[data-copy-text]');
			if (copyBtn) {
				try {
					await navigator.clipboard.writeText(copyBtn.dataset.copyText);
					showToast('コピーしました');
				} catch (err) {}
				return;
			}
			const pwToggleBtn = e.target.closest ? e.target.closest('[data-toggle-pw-visibility]') : null;
			if (pwToggleBtn) {
				e.preventDefault();
				const targetInput = document.getElementById(pwToggleBtn.dataset.togglePwVisibility);
				if (targetInput) {
					const isHidden = targetInput.type === 'password';
					targetInput.type = isHidden ? 'text' : 'password';
					pwToggleBtn.innerHTML = buildPasswordToggleIconSvg(isHidden);
					pwToggleBtn.setAttribute('aria-label', isHidden ? 'パスワードを隠す' : 'パスワードを表示');
					pwToggleBtn.setAttribute('aria-pressed', isHidden ? 'true' : 'false');
				}
				return;
			}
			if (e.target.id === 'ym-reissue-pw-btn') {
				openConfirmModal({
					title: 'パスワードの再発行',
					message: 'パスワードを再発行しますか？<br>以前のパスワードは使えなくなります。',
					okLabel: '再発行する',
					onConfirm: async () => {
						const res = await apiFetch('/auth/reissue-password', { method: 'POST', body: JSON.stringify({}) });
						if (res && res.token) {
							saveAuth({ token: res.token, user: res.user });
							state.pendingCredentials = {
								username: res.username,
								password: res.generated_password,
								display_name: (res.user && res.user.display_name) || ''
							};
							state.pendingCredentialsCopied = false;
							state.pendingCredentialsStoredKey = '';
							storeCredentialsInPasswordManager(state.pendingCredentials);
							renderAuthModalContent();
							document.getElementById('ym-auth-modal').classList.add('open');
						}
					}
				});
				return;
			}
			if (e.target.id === 'ym-logout-btn') {
				openConfirmModal({
					title: 'ログアウトの確認',
					message: 'ログアウトしますか？<br>再ログインにはログインIDとパスワードが必要です。',
					okLabel: 'ログアウトする',
					onConfirm: async () => {
						try {
							await apiFetch('/auth/logout', { method: 'POST', body: JSON.stringify({}) });
						} catch (err) {}
						saveAuth(null);
						document.getElementById('ym-auth-modal').classList.remove('open');
						if (state.viewMode === 'mypage') {
							await exitMypageView(true);
						} else {
							renderActivePanel();
						}
						await refreshMainMapPins();
						syncAllSpotActionButtonsUi();
						renderActiveShioriDock();
						showToast('ログアウトしました');
					}
				});
				return;
			}
			if (e.target.id === 'ym-delete-account-btn') {
				openConfirmModal({
					title: 'アカウントの削除',
					message: 'アカウントを削除しますか？保存したマイしおり・しおり候補・いいねはすべて削除され、元に戻せません。（公開済みのスポットやコメントは匿名で残ります）',
					okLabel: 'アカウントを削除する',
					requireCheckLabel: 'マイしおり・いいねがすべて削除され、元に戻せないことを確認しました',
					danger: true,
					onConfirm: async () => {
						if (state.deletingAccount) return;
						state.deletingAccount = true;
						try {
							const res = await apiFetch('/auth/delete-account', {
								method: 'POST',
								body: JSON.stringify({})
							});
							saveAuth(null);
							clearKnownAccountId();
							state.bypassDuplicateAccountGuard = false;
							state.mypageData = null;
							state.pendingCredentials = null;
							state.pendingCredentialsCopied = false;
							state.pendingCredentialsStoredKey = '';
							if (res && res.payload) applyPayload(res.payload);
							document.getElementById('ym-auth-modal').classList.remove('open');
							if (state.viewMode === 'mypage') {
								await exitMypageView(true);
							} else {
								renderActivePanel();
							}
							await refreshMainMapPins();
							syncAllSpotActionButtonsUi();
							renderActiveShioriDock();
							showToast('アカウントを削除しました');
						} catch (err) {
							showToast(err.message || 'アカウントの削除に失敗しました', true);
						} finally {
							state.deletingAccount = false;
						}
					}
				});
				return;
			}
			const openMyShiori = e.target.closest('[data-mypage-open-shiori]');
			if (openMyShiori) {
				const code = openMyShiori.dataset.mypageOpenShiori;
				document.getElementById('ym-auth-modal').classList.remove('open');
				await openShioriByCode(code, 'day');
			}
		});

		authBody.addEventListener('submit', async e => {
			e.preventDefault();
			const claimGuestDataAfterAuth = async () => {
				try {
					const rawCodes = loadSavedJson(STORAGE_KEYS.guestShioriCodes, []);
					const guestToken = getOrCreateGuestToken();
					const guestPlans = Array.isArray(rawCodes)
						? rawCodes.map(c => (typeof c === 'string' ? { share_code: c, guest_token: guestToken } : c)).filter(item => item && item.share_code)
						: [];
					const guestSpotIds = loadSavedJson(STORAGE_KEYS.guestWishlist, []).map(Number).filter(n => n > 0);
					if (!guestPlans.length && !guestSpotIds.length) return;
					const claimRes = await apiFetch('/auth/claim-guest-data', {
						method: 'POST',
						body: JSON.stringify({ guest_plans: guestPlans, guest_spot_ids: guestSpotIds })
					});
					if (claimRes) {
						saveJson(STORAGE_KEYS.guestShioriCodes, []);
						saveJson(STORAGE_KEYS.guestWishlist, []);
						if (claimRes.mypage) applyMypageDataToState(claimRes.mypage);
						refreshMainMapPins();
						syncAllSpotActionButtonsUi();
						renderActivePanel();
						const cp = Number(claimRes.claimed_plans_count || 0);
						const cs = Number(claimRes.claimed_spots_count || 0);
						if (cp > 0 || cs > 0) {
							showToast(`ログイン前のデータをアカウントに引き継ぎました（しおり ${cp}件 / しおり候補 ${cs}件）`);
						}
					}
				} catch (claimErr) {
					// 引き継ぎ失敗時もログイン自体は継続
				}
			};
			const submitBtn = e.target.querySelector('button[type="submit"]');
			if (e.target.id === 'ym-cred-save-form') {
				if (!state.pendingCredentials) return;
				const finishCreds = async () => {
					storeCredentialsInPasswordManager(state.pendingCredentials);
					state.pendingCredentials = null;
					state.pendingCredentialsCopied = false;
					state.pendingCredentialsStoredKey = '';
					document.getElementById('ym-auth-modal').classList.remove('open');
					await enterMypageView(true);
					renderActivePanel();
				};
				if (!state.pendingCredentialsCopied) {
					openConfirmModal({
						title: '保管の確認',
						message: 'ログインIDとパスワードを控えましたか？<br>この画面を閉じるとパスワードは再表示できません。',
						okLabel: '控えたので閉じる',
						onConfirm: finishCreds
					});
					return;
				}
				await finishCreds();
				return;
			}
			if (e.target.id === 'ym-register-form') {
				const nickname = document.getElementById('ym-reg-nickname').value.trim();
				const regLegalCheck = document.getElementById('ym-reg-legal-check');
				const regLegalErr = document.getElementById('ym-reg-legal-err');
				if (regLegalCheck && !regLegalCheck.checked) {
					if (regLegalErr) regLegalErr.hidden = false;
					regLegalCheck.focus();
					return;
				}
				if (regLegalErr) regLegalErr.hidden = true;
				const hasTurnstile = Boolean(getTurnstileSiteKey());
				if (hasTurnstile && !turnstileToken) {
					showToast('ボット対策の確認を完了してから送信してください。', true);
					return;
				}
				await withSubmitLock(submitBtn, async () => {
					try {
						const payload = { nickname };
						if (hasTurnstile) payload.turnstile_token = turnstileToken;
						const res = await apiFetch('/auth/register', {
							method: 'POST',
							body: JSON.stringify(payload)
						});
						if (res && res.token) {
							markLegalAgreed();
							syncAllPostConsentSlots();
							saveKnownAccountId(res.generated_username || (res.user && res.user.username) || '');
							state.bypassDuplicateAccountGuard = false;
							saveAuth({ token: res.token, user: res.user });
							state.pendingCredentials = {
								username: res.generated_username,
								password: res.generated_password,
								display_name: (res.user && res.user.display_name) || nickname
							};
							state.pendingCredentialsCopied = false;
							state.pendingCredentialsStoredKey = '';
							storeCredentialsInPasswordManager(state.pendingCredentials);
							await claimGuestDataAfterAuth();
							renderAuthModalContent();
							renderActivePanel();
						}
					} catch (err) {
						resetTurnstileWidget();
						showToast(err.message, true);
					}
				});
			} else if (e.target.id === 'ym-login-form') {
				const username = document.getElementById('ym-login-username').value.trim();
				const password = document.getElementById('ym-login-password').value;
				const hasTurnstile = Boolean(getTurnstileSiteKey());
				if (hasTurnstile && !turnstileToken) {
					showToast('ボット対策の確認を完了してから送信してください。', true);
					return;
				}
				await withSubmitLock(submitBtn, async () => {
					try {
						const payload = { username, password };
						if (hasTurnstile) payload.turnstile_token = turnstileToken;
						const res = await apiFetch('/auth/login', {
							method: 'POST',
							body: JSON.stringify(payload)
						});
						if (res && res.token) {
							markWelcomeSeen();
							saveKnownAccountId((res.user && res.user.username) || username);
							state.bypassDuplicateAccountGuard = false;
							saveAuth({ token: res.token, user: res.user });
							applyMypageDataToState(res);
							await claimGuestDataAfterAuth();
							document.getElementById('ym-auth-modal').classList.remove('open');
							if (new URLSearchParams(window.location.search).get('view') === 'mypage') {
								await enterMypageView(false);
							} else if (state.viewMode === 'welcome') {
								await exitWelcomeView();
							} else {
								renderActivePanel();
							}
							showToast('ログインしました');
						}
					} catch (err) {
						resetTurnstileWidget();
						showToast(err.message, true);
					}
				});
			} else if (e.target.id === 'ym-profile-form') {
				const display_name = document.getElementById('ym-profile-nickname').value.trim();
				if (!display_name) {
					showToast('ニックネームを入力してください', true);
					return;
				}
				const default_anonymous = document.getElementById('ym-profile-anon').checked ? 1 : 0;
				await withSubmitLock(submitBtn, async () => {
					try {
						const res = await apiFetch('/auth/profile', {
							method: 'POST',
							body: JSON.stringify({ display_name, default_anonymous })
						});
						if (res && res.user && state.auth) {
							state.auth.user = res.user;
							saveAuth(state.auth);
							if (res.payload) applyPayload(res.payload);
							if (res.mypage) state.mypageData = res.mypage;
							showToast('設定を保存しました');
							renderAuthModalContent();
							if (state.viewMode === 'mypage') renderMypageView();
							renderActivePanel();
						}
					} catch (err) {
						showToast(err.message, true);
					}
				});
			}
		});

		// フルページマイページ内イベント
		const mypageEl = document.getElementById('ym-mypage-view');
		if (mypageEl) {
			mypageEl.addEventListener('change', e => {
				if (e.target && e.target.id === 'ym-mp-filter-q-status') {
					state.mypageQuestionStatusFilter = e.target.value || 'all';
					state.mypageExpandedKey = '';
					renderMypageView();
				}
			});
			mypageEl.addEventListener('keydown', e => {
				if (e.key !== 'Enter' && e.key !== ' ') return;
				if (e.key !== 'Enter' && e.key !== ' ') return;
				const rowEl = e.target.closest('.ym-mp-plan-clickable-row[data-mypage-open-shiori]');
				if (rowEl && !e.target.closest('button') && !e.target.closest('a')) {
					e.preventDefault();
					rowEl.click();
				}
			});
			mypageEl.addEventListener('click', async e => {
				if (e.target.closest('#ym-mypage-back-btn')) {
					await exitMypageView(true);
					return;
				}
				if (e.target.closest('#ym-mypage-settings-btn')) {
					renderAuthModalContent();
					document.getElementById('ym-auth-modal').classList.add('open');
					return;
				}
				if (e.target.id === 'ym-mypage-open-login-btn') {
					openAuthModal('login');
					return;
				}
				const tabBtn = e.target.closest('[data-mypage-tab]');
				if (tabBtn) {
					state.mypageTab = tabBtn.dataset.mypageTab;
					renderMypageView();
					return;
				}
				const bmBtn = e.target.closest('[data-toggle-bookmark-spot]');
				if (bmBtn) {
					e.preventDefault();
					e.stopPropagation();
					await toggleBookmarkSpot(Number(bmBtn.dataset.toggleBookmarkSpot));
					return;
				}
				const mpCloseQBtn = e.target.closest('[data-toggle-close-q]');
				if (mpCloseQBtn) {
					e.preventDefault();
					e.stopPropagation();
					const qid = Number(mpCloseQBtn.dataset.toggleCloseQ || 0);
					const reopen = Number(mpCloseQBtn.dataset.reopen || 0);
					await withSubmitLock(mpCloseQBtn, async () => {
						try {
							const res = await apiFetch(`/questions/${qid}/close`, {
								method: 'POST',
								body: JSON.stringify({ reopen })
							});
							const nextClosed = (res && typeof res.is_closed !== 'undefined') ? Number(res.is_closed) : (reopen ? 0 : 1);
							if (res && res.payload) applyPayload(res.payload);
							if (res && res.mypage) state.mypageData = res.mypage;
							const targetQ = state.questions.find(item => Number(item.id) === qid);
							if (targetQ) targetQ.is_closed = nextClosed;
							renderMypageView();
							renderActivePanel();
							showToast(nextClosed ? '解決済みにしました' : '募集を再開しました');
						} catch (err) {
							showToast(err.message, true);
						}
					});
					return;
				}
				const likeBtn = e.target.closest('[data-like-spot]');
				if (likeBtn) {
					e.stopPropagation();
					await handleLikeSpot(Number(likeBtn.dataset.likeSpot));
					renderMypageView();
					return;
				}
				if (e.target.closest('#ym-mypage-shiori-back-btn')) {
					e.stopPropagation();
					if (isShioriEditing()) {
						await flushActiveShioriEdits(mypageEl);
					}
					state.mypageShioriFullscreen = false;
					state.mypageShioriDefaultExpandAll = false;
					state.mypageShioriCollapsedDetailKeys = new Set();
					state.shioriMode = 'view';
					state.selectedShioriSlot = '';
					const url = new URL(window.location.href);
					url.searchParams.delete('myshiori');
					window.history.replaceState({ ymView: 'mypage' }, '', url.toString());
					renderMypageView();
					return;
				}
				const mpPreviewTabBtn = e.target.closest('[data-plan-preview-tab]');
				if (mpPreviewTabBtn) {
					e.stopPropagation();
					const code = mpPreviewTabBtn.dataset.planPreviewCode || '';
					const tabVal = mpPreviewTabBtn.dataset.planPreviewTab || 'all';
					if (code) {
						state.planPreviewTabByCode[code] = tabVal;
						state.planPreviewOpenDetailKey = '';
						renderMypageView();
					}
					return;
				}
				const mpClosePreviewBtn = e.target.closest('[data-close-preview-detail]');
				if (mpClosePreviewBtn) {
					e.stopPropagation();
					state.planPreviewOpenDetailKey = '';
					renderMypageView();
					return;
				}
				const mpOpenPreviewEl = e.target.closest('[data-open-preview-detail]');
				if (mpOpenPreviewEl && !e.target.closest('button') && !e.target.closest('a') && !e.target.closest('.ym-cal-inline-detail')) {
					e.stopPropagation();
					const key = mpOpenPreviewEl.dataset.openPreviewDetail || '';
					state.planPreviewOpenDetailKey = (state.planPreviewOpenDetailKey === key) ? '' : key;
					renderMypageView();
					return;
				}
				if (state.mypageShioriFullscreen) {
					const mpCloseSlotBtn = e.target.closest('[data-close-slot-detail]');
					if (mpCloseSlotBtn) {
						e.stopPropagation();
						state.selectedShioriSlot = '';
						renderMypageView();
						return;
					}
					const mpOpenSlotEl = e.target.closest('[data-open-slot-detail]');
					if (mpOpenSlotEl && !e.target.closest('button') && !e.target.closest('a') && !e.target.closest('.ym-cal-inline-detail')) {
						e.stopPropagation();
						const slotKey = mpOpenSlotEl.dataset.openSlotDetail || '';
						if (state.mypageShioriDefaultExpandAll && slotKey) {
							if (state.mypageShioriCollapsedDetailKeys.has(slotKey)) {
								state.mypageShioriCollapsedDetailKeys.delete(slotKey);
							} else {
								state.mypageShioriCollapsedDetailKeys.add(slotKey);
							}
						} else {
							state.selectedShioriSlot = (state.selectedShioriSlot === slotKey) ? '' : slotKey;
						}
						renderMypageView();
						return;
					}
				}
				const togglePublicBtn = e.target.closest('[data-mypage-toggle-public]');
				if (togglePublicBtn) {
					e.stopPropagation();
					const code = String(togglePublicBtn.dataset.mypageTogglePublic || '').trim();
					if (!code) return;
					await withSubmitLock(togglePublicBtn, async () => {
						try {
							const detailRes = await apiFetch(`/shiori/${encodeURIComponent(code)}`, { method: 'GET' });
							if (!detailRes || !detailRes.plan) return;
							const targetPlan = detailRes.plan;
							const nextPublic = targetPlan.is_public ? 0 : 1;
							const saveRes = await apiFetch('/shiori', {
								method: 'POST',
								body: JSON.stringify({
									share_code: targetPlan.share_code,
									title: targetPlan.title,
									venue_id: targetPlan.venue_id,
									start_date: targetPlan.start_date,
									days_count: targetPlan.days_count,
									note: targetPlan.note || '',
									is_public: nextPublic,
									extra: targetPlan.extra || {},
									items: targetPlan.items || []
								})
							});
							if (saveRes && saveRes.plan) {
								applyPayload(saveRes.payload);
								upsertMyPlanInState(saveRes.plan);
								if (state.mypageData && Array.isArray(state.mypageData.plans)) {
									state.mypageData.plans = state.mypageData.plans.map(mp =>
										String(mp.share_code) === code ? { ...mp, is_public: nextPublic } : mp
									);
								}
								renderMypageView();
								showToast(nextPublic ? 'しおり一覧へ公開しました' : '非公開に変更しました');
							}
						} catch (err) {
							showToast(err.message, true);
						}
					});
					return;
				}
				const openShioriBtn = e.target.closest('[data-mypage-open-shiori]');
				if (openShioriBtn && !e.target.closest('button') && !e.target.closest('a')) {
					e.stopPropagation();
					const code = openShioriBtn.dataset.mypageOpenShiori;
					try {
						const res = await apiFetch(`/shiori/${encodeURIComponent(code)}`, { method: 'GET' });
						if (res && res.plan) {
							state.activeShiori = res.plan;
							const initView = resolveInitialShioriView(res.plan, 'matrix', false);
							state.activeShioriDay = initView.dayNum;
							state.shioriViewMode = initView.viewMode;
							state.shioriMode = 'view';
							state.selectedShioriSlot = '';
							state.mypageShioriDefaultExpandAll = true;
							state.mypageShioriCollapsedDetailKeys = new Set();
							state.selectedCandidateKey = null;
		state.expandedCandidateKey = null;
							state.mypageShioriFullscreen = true;
							localStorage.setItem(STORAGE_KEYS.activeShioriCode, code);
							const url = new URL(window.location.href);
							url.searchParams.set('view', 'mypage');
							url.searchParams.set('myshiori', code);
							window.history.pushState({ ymView: 'mypage', myshiori: code }, '', url.toString());
							renderMypageView();
						}
					} catch (err) {
						showToast(err.message, true);
					}
					return;
				}
				if (state.mypageShioriFullscreen && state.activeShiori) {
					const host = document.getElementById('ym-mypage-shiori-host');
					if (host && host.contains(e.target)) {
						await handlePanelClickEvent(mypageEl, e);
						return;
					}
				}
				const delShioriBtn = e.target.closest('[data-request-delete-shiori]');
				if (delShioriBtn) {
					e.stopPropagation();
					requestDeleteShiori(
						Number(delShioriBtn.dataset.requestDeleteShiori),
						delShioriBtn.dataset.deleteShioriTitle || ''
					);
					return;
				}
				if (e.target.id === 'ym-reissue-pw-btn') {
					openConfirmModal({
						title: 'パスワードの再発行',
						message: 'パスワードを再発行しますか？<br>以前のパスワードは使えなくなります。',
						okLabel: '再発行する',
						onConfirm: async () => {
							const res = await apiFetch('/auth/reissue-password', { method: 'POST', body: JSON.stringify({}) });
							if (res && res.token) {
								saveAuth({ token: res.token, user: res.user });
								state.pendingCredentials = {
									username: res.username,
									password: res.generated_password,
									display_name: (res.user && res.user.display_name) || ''
								};
								state.pendingCredentialsCopied = false;
								state.pendingCredentialsStoredKey = '';
								storeCredentialsInPasswordManager(state.pendingCredentials);
								renderAuthModalContent();
								document.getElementById('ym-auth-modal').classList.add('open');
							}
						}
					});
					return;
				}
				if (e.target.id === 'ym-logout-btn') {
					openConfirmModal({
						title: 'ログアウトの確認',
						message: 'ログアウトしますか？<br>再ログインにはログインIDとパスワードが必要です。',
						okLabel: 'ログアウトする',
						onConfirm: async () => {
							try {
								await apiFetch('/auth/logout', { method: 'POST', body: JSON.stringify({}) });
							} catch (err) {}
							saveAuth(null);
							await exitMypageView(true);
							await refreshMainMapPins();
							syncAllSpotActionButtonsUi();
							renderActiveShioriDock();
							showToast('ログアウトしました');
						}
					});
				}
			});
			mypageEl.addEventListener('change', e => {
				if (state.mypageShioriFullscreen && state.activeShiori) {
					handlePanelChangeEvent(e);
				}
			});
			mypageEl.addEventListener('input', e => {
				if (state.mypageShioriFullscreen && state.activeShiori) {
					handlePanelInputEvent(e);
				}
			});
			mypageEl.addEventListener('submit', async e => {
				if (e.target.id !== 'ym-profile-form') return;
				e.preventDefault();
				const submitBtn = e.target.querySelector('button[type="submit"]');
				const display_name = document.getElementById('ym-profile-nickname').value.trim();
				const default_anonymous = document.getElementById('ym-profile-anon').checked ? 1 : 0;
				await withSubmitLock(submitBtn, async () => {
					try {
						const res = await apiFetch('/auth/profile', {
							method: 'POST',
							body: JSON.stringify({ display_name, default_anonymous })
						});
						if (res && res.user && state.auth) {
							state.auth.user = res.user;
							saveAuth(state.auth);
							if (res.payload) applyPayload(res.payload);
							if (res.mypage) state.mypageData = res.mypage;
							showToast('設定を保存しました');
							renderMypageView();
							renderActivePanel();
						}
					} catch (err) {
						showToast(err.message, true);
					}
				});
			});
		}

		// 確認モーダル＆共有プレビューモーダル
		const confirmCheckInput = document.getElementById('ym-confirm-check-input');
		if (confirmCheckInput) {
			confirmCheckInput.addEventListener('change', e => {
				const okBtn = document.getElementById('ym-confirm-ok-btn');
				if (okBtn && pendingConfirmRequiresCheck) {
					okBtn.disabled = !e.target.checked;
				}
			});
		}

		document.getElementById('ym-confirm-ok-btn').addEventListener('click', async e => {
			const checkInput = document.getElementById('ym-confirm-check-input');
			if (pendingConfirmRequiresCheck && (!checkInput || !checkInput.checked)) {
				return;
			}
			const fn = pendingConfirmHandler;
			if (!fn) {
				resetConfirmModalState();
				document.getElementById('ym-confirm-modal').classList.remove('open');
				return;
			}
			await withSubmitLock(e.currentTarget, async () => {
				try {
					await fn();
					pendingConfirmHandler = null;
					resetConfirmModalState();
					document.getElementById('ym-confirm-modal').classList.remove('open');
				} catch (err) {
					showToast(err.message, true);
				}
			});
		});

		document.getElementById('ym-share-copy-text-btn').addEventListener('click', async () => {
			if (!state.activeShiori) return;
			const text = formatShioriAsPlainText(state.activeShiori);
			try {
				await navigator.clipboard.writeText(text);
				showToast('しおりテキストをコピーしました');
			} catch (err) {
				showToast('コピーに失敗しました', true);
			}
		});

		document.getElementById('ym-share-print-btn').addEventListener('click', () => {
			if (state.activeShiori) {
				openPdfExportModal(state.activeShiori);
				return;
			}
			document.body.classList.add('ym-printing-shiori');
			const cleanup = () => {
				document.body.classList.remove('ym-printing-shiori');
			};
			window.addEventListener('afterprint', cleanup, { once: true });
			window.print();
			setTimeout(cleanup, 1500);
		});

		document.addEventListener('click', e => {
			const printBtn = e.target && e.target.closest ? e.target.closest('[data-print-shiori]') : null;
			if (printBtn && state.activeShiori) {
				e.preventDefault();
				e.stopPropagation();
				openPdfExportModal(state.activeShiori);
			}
		});

		// メインパネル内イベント
		const panelEl = document.getElementById('ym-panel-content');

		// マイページ：おすすめスポット・コメントの編集／削除ハンドラ
		function openMypageEditModal({ title = '編集', bodyHtml = '', onSave = null } = {}) {
			let modal = document.getElementById('ym-mypage-edit-modal');
			if (!modal) {
				modal = document.createElement('div');
				modal.id = 'ym-mypage-edit-modal';
				modal.className = 'ym-modal-backdrop';
				modal.setAttribute('role', 'dialog');
				modal.setAttribute('aria-modal', 'true');
				document.body.appendChild(modal);
			}
			modal.innerHTML = `
				<div class="ym-modal" style="max-width:420px;">
					<div class="ym-modal-header">
						<h3 style="margin:0; font-size:15px;">${escapeHtml(title)}</h3>
						<button type="button" class="ym-close-btn" data-close-mp-edit="1" aria-label="閉じる">×</button>
					</div>
					<div class="ym-modal-body" style="display:flex; flex-direction:column; gap:10px;">
						${bodyHtml}
						<div style="display:flex; gap:8px; justify-content:flex-end; margin-top:4px;">
							<button type="button" class="ym-btn-secondary" data-close-mp-edit="1">キャンセル</button>
							<button type="button" class="ym-btn-primary" id="ym-mp-edit-save-btn">保存する</button>
						</div>
					</div>
				</div>
			`;
			modal.classList.add('open');
			const close = () => modal.classList.remove('open');
			modal.onclick = ev => {
				if (ev.target === modal || (ev.target.closest && ev.target.closest('[data-close-mp-edit]'))) close();
			};
			const saveBtn = modal.querySelector('#ym-mp-edit-save-btn');
			if (saveBtn && typeof onSave === 'function') {
				saveBtn.onclick = async () => {
					await withSubmitLock(saveBtn, async () => {
						const ok = await onSave(modal);
						if (ok) close();
					});
				};
			}
		}

		document.addEventListener('click', async e => {
			const focusSpotBtn = e.target && e.target.closest ? e.target.closest('[data-mypage-focus-spot]') : null;
			if (focusSpotBtn) {
				e.preventDefault();
				e.stopPropagation();
				const sid = Number(focusSpotBtn.dataset.mypageFocusSpot || 0);
				if (sid <= 0) return;
				state.activeTab = 'spots';
				await exitMypageView(true);
				syncTabButtons();
				await refreshMainMapPins();
				renderActivePanel();
				const targetSpot = (state.snapshot && Array.isArray(state.snapshot.spots))
					? state.snapshot.spots.find(item => Number(item.id) === sid)
					: null;
				if (targetSpot) {
					focusSpotOnMap(targetSpot);
					openSpotDrawer(targetSpot);
				}
				return;
			}
			const actFilterBtn = e.target && e.target.closest ? e.target.closest('[data-mypage-activity-filter]') : null;
			if (actFilterBtn) {
				e.preventDefault();
				e.stopPropagation();
				state.mypageActivityFilter = actFilterBtn.dataset.mypageActivityFilter || 'questions';
				state.mypageExpandedKey = '';
				renderMypageView();
				return;
			}
			const expandRow = e.target && e.target.closest ? e.target.closest('[data-mypage-toggle-expand]') : null;
			if (expandRow && !e.target.closest('[data-stop-card-click], button, a, input, select, textarea, label')) {
				const key = String(expandRow.dataset.mypageToggleExpand || '');
				state.mypageExpandedKey = (state.mypageExpandedKey === key) ? '' : key;
				renderMypageView();
				return;
			}
			const editQBtn = e.target && e.target.closest ? e.target.closest('[data-mypage-edit-question]') : null;
			if (editQBtn && state.mypageData) {
				e.preventDefault();
				e.stopPropagation();
				const qid = Number(editQBtn.dataset.mypageEditQuestion || 0);
				const q = (state.mypageData.questions || []).find(item => Number(item.id) === qid);
				if (!q) return;
				const v = getVenueById(q.venue_id);
				const venueLabel = v ? getVenueTitle(v) : '指定なし';
				const curCat = normalizeCatKey(q.category);
				const mainCat = curCat === 'local_food' ? 'other' : (curCat || 'other');
				const alsoLocal = Boolean(curCat === 'local_food' || (q.extra && q.extra.also_local_food));
				const mainCats = [
					{ k: 'other', label: '指定なし' },
					{ k: 'ramen', label: 'ラーメン・麺類' },
					{ k: 'cafe', label: '喫茶店・カフェ' },
					{ k: 'dining', label: 'ご飯・居酒屋' },
					{ k: 'sightseeing', label: '観光・暇つぶし' }
				];
				const timeOpts = Object.entries(TIME_SLOTS)
					.map(([k, tv]) => `<option value="${k}" ${k === q.time_slot ? 'selected' : ''}>${escapeHtml(tv.label)}</option>`)
					.join('');
				openMypageEditModal({
					title: 'お助け募集の編集',
					bodyHtml: `
						<p class="ym-required-legend"><span class="ym-required-mark" aria-hidden="true">*</span> は必須項目です</p>
						<div style="font-size:11.5px; color:var(--ym-color-text-muted);">会場: <strong>${escapeHtml(venueLabel)}</strong>（変更不可）</div>
						<div>
							<label class="ym-label">タイトル<span class="ym-required-mark" aria-hidden="true">*</span></label>
							<input type="text" id="ym-mp-edit-q-title" class="ym-input" maxlength="60" value="${escapeHtml(q.title || '')}" required>
						</div>
						<div>
							<label class="ym-label"><span class="ym-label-main">希望内容</span><span class="ym-label-sub">任意・140字以内</span></label>
							<textarea id="ym-mp-edit-q-body" class="ym-textarea" rows="3" maxlength="140">${escapeHtml(q.body || '')}</textarea>
						</div>
						<div>
							<label class="ym-label"><span class="ym-label-main">主ジャンル</span><span class="ym-label-sub">1つ選択</span></label>
							<div class="ym-cat-radio-grid">
								${mainCats.map(c => `<label class="ym-cat-radio-card"><input type="radio" name="ym-mp-edit-q-cat" value="${c.k}" ${mainCat === c.k ? 'checked' : ''}><span>${escapeHtml(c.label)}</span></label>`).join('')}
							</div>
							<label class="ym-local-food-bar">
								<input type="checkbox" id="ym-mp-edit-q-local" ${alsoLocal ? 'checked' : ''}>
								<span><strong>名物・ご当地グルメ</strong> <span style="font-size:11px; color:var(--ym-color-text-muted);">（上のジャンルと併用できます）</span></span>
							</label>
						</div>
						<div>
							<label class="ym-label">時間帯</label>
							<select id="ym-mp-edit-q-time" class="ym-select">${timeOpts}</select>
						</div>
						<label style="display:flex; align-items:center; gap:6px; font-size:12px; cursor:pointer;">
							<input type="checkbox" id="ym-mp-edit-q-anon" ${Number(q.post_anonymous) ? 'checked' : ''}> 匿名で表示する
						</label>
					`,
					onSave: async (modal) => {
						const title = (modal.querySelector('#ym-mp-edit-q-title')?.value || '').trim();
						const body = (modal.querySelector('#ym-mp-edit-q-body')?.value || '').trim();
						const checkedRadio = modal.querySelector('input[name="ym-mp-edit-q-cat"]:checked');
						const pickedMain = checkedRadio ? checkedRadio.value : 'other';
						const isLocalOn = Boolean(modal.querySelector('#ym-mp-edit-q-local')?.checked);
						const finalCat = (pickedMain === 'other' && isLocalOn) ? 'local_food' : pickedMain;
						const timeSlot = modal.querySelector('#ym-mp-edit-q-time')?.value || q.time_slot;
						const postAnon = Boolean(modal.querySelector('#ym-mp-edit-q-anon')?.checked) ? 1 : 0;
						if (!title) {
							showToast('タイトルを入力してください', true);
							return false;
						}
						try {
							const res = await apiFetch(`/questions/${qid}/update`, {
								method: 'POST',
								body: JSON.stringify({
									title,
									body,
									category: finalCat,
									also_local_food: isLocalOn,
									time_slot: timeSlot,
									post_anonymous: postAnon
								})
							});
							if (res.payload) applyPayload(res.payload);
							if (res.mypage) state.mypageData = res.mypage;
							renderMypageView();
							showToast('お助け募集を更新しました');
							return true;
						} catch (err) {
							showToast(err.message, true);
							return false;
						}
					}
				});
				return;
			}

			const delQBtn = e.target && e.target.closest ? e.target.closest('[data-mypage-delete-question]') : null;
			if (delQBtn && state.mypageData) {
				e.preventDefault();
				e.stopPropagation();
				const qid = Number(delQBtn.dataset.mypageDeleteQuestion || 0);
				const q = (state.mypageData.questions || []).find(item => Number(item.id) === qid);
				if (!q) return;
				const ansCnt = Number(q.answers_count || 0);
				const msg = ansCnt > 0
					? `「${q.title}」を削除しますか？\n削除すると元に戻せません。寄せられた回答のお店自体は、おすすめスポットに残ります。`
					: `「${q.title}」を削除しますか？\n削除すると元に戻せません。`;
				openConfirmModal({
					title: 'お助け募集の削除',
					message: msg,
					okLabel: '削除する',
					onConfirm: async () => {
						try {
							const res = await apiFetch(`/questions/${qid}/delete`, { method: 'POST' });
							if (res.payload) applyPayload(res.payload);
							if (res.mypage) state.mypageData = res.mypage;
							if (Number(state.expandedQuestionId) === qid) state.expandedQuestionId = 0;
							renderMypageView();
							showToast('お助け募集を削除しました');
						} catch (err) {
							showToast(err.message, true);
						}
					}
				});
				return;
			}

			const editSpotBtn = e.target && e.target.closest ? e.target.closest('[data-mypage-edit-spot]') : null;
			if (editSpotBtn && state.mypageData) {
				e.preventDefault();
				e.stopPropagation();
				const sid = Number(editSpotBtn.dataset.mypageEditSpot || 0);
				const spot = (state.mypageData.spots || []).find(s => Number(s.id) === sid);
				if (!spot) return;
				const catOpts = Object.entries(CATEGORIES)
					.map(([k, v]) => `<option value="${k}" ${k === spot.category ? 'selected' : ''}>${escapeHtml(v.label || v.shortLabel || k)}</option>`)
					.join('');
				openMypageEditModal({
					title: 'おすすめスポットを編集',
					bodyHtml: `
						<div>
							<label class="ym-label">店名・スポット名</label>
							<input type="text" id="ym-mp-edit-spot-name" class="ym-input" maxlength="120" value="${escapeHtml(spot.place_name || '')}">
						</div>
						<div>
							<label class="ym-label">カテゴリー</label>
							<select id="ym-mp-edit-spot-cat" class="ym-select">${catOpts}</select>
						</div>
						<div>
							<label class="ym-label">一言メモ</label>
							<textarea id="ym-mp-edit-spot-comment" class="ym-textarea" rows="3" maxlength="500">${escapeHtml(spot.comment || '')}</textarea>
						</div>
					`,
					onSave: async (modal) => {
						const placeName = (modal.querySelector('#ym-mp-edit-spot-name')?.value || '').trim();
						const category = modal.querySelector('#ym-mp-edit-spot-cat')?.value || spot.category;
						const comment = (modal.querySelector('#ym-mp-edit-spot-comment')?.value || '').trim();
						if (!placeName) {
							showToast('店名・スポット名を入力してください', true);
							return false;
						}
						try {
							const res = await apiFetch(`/spots/${sid}/update`, {
								method: 'POST',
								body: JSON.stringify({ place_name: placeName, category, comment })
							});
							if (res.payload) applyPayload(res.payload);
							if (res.mypage) state.mypageData = res.mypage;
							renderMypageView();
							showToast('スポットを更新しました');
							return true;
						} catch (err) {
							showToast(err.message, true);
							return false;
						}
					}
				});
				return;
			}

			const delSpotBtn = e.target && e.target.closest ? e.target.closest('[data-mypage-delete-spot]') : null;
			if (delSpotBtn && state.mypageData) {
				e.preventDefault();
				e.stopPropagation();
				const sid = Number(delSpotBtn.dataset.mypageDeleteSpot || 0);
				const spot = (state.mypageData.spots || []).find(s => Number(s.id) === sid);
				if (!spot) return;
				const hasOtherComments = Number(spot.other_reports_count || 0) > 0;
				const msg = hasOtherComments
					? `「${spot.place_name}」を削除しますか？\n他のユーザーのコメントがあるため、スポット自体は残され、最初のコメント投稿者へ引き継がれます。この操作は元に戻せません。`
					: `「${spot.place_name}」を削除しますか？\nこの操作は元に戻せません。`;
				openConfirmModal({
					title: 'おすすめスポットの削除',
					message: msg,
					okLabel: hasOtherComments ? '引き継いで削除' : '削除する',
					onConfirm: async () => {
						try {
							const res = await apiFetch(`/spots/${sid}/delete`, { method: 'POST' });
							if (res.payload) applyPayload(res.payload);
							if (res.mypage) state.mypageData = res.mypage;
							renderMypageView();
							showToast(res.transferred ? '他のコメントがあるため、最初のコメント投稿者へ引き継ぎました' : 'スポットを削除しました');
						} catch (err) {
							showToast(err.message, true);
						}
					}
				});
				return;
			}

			const editRepBtn = e.target && e.target.closest ? e.target.closest('[data-mypage-edit-report]') : null;
			if (editRepBtn && state.mypageData) {
				e.preventDefault();
				e.stopPropagation();
				const rid = Number(editRepBtn.dataset.mypageEditReport || 0);
				const rep = (state.mypageData.reports || []).find(r => Number(r.id) === rid);
				if (!rep) return;
				openMypageEditModal({
					title: `コメントを編集（${rep.place_name || 'スポット'}）`,
					bodyHtml: `
						<div>
							<label class="ym-label">コメント内容</label>
							<textarea id="ym-mp-edit-rep-comment" class="ym-textarea" rows="3" maxlength="500">${escapeHtml(rep.comment || '')}</textarea>
						</div>
					`,
					onSave: async (modal) => {
						const comment = (modal.querySelector('#ym-mp-edit-rep-comment')?.value || '').trim();
						if (!comment) {
							showToast('コメント内容を入力してください', true);
							return false;
						}
						try {
							const res = await apiFetch(`/reports/${rid}/update`, {
								method: 'POST',
								body: JSON.stringify({ comment })
							});
							if (res.payload) applyPayload(res.payload);
							if (res.mypage) state.mypageData = res.mypage;
							renderMypageView();
							showToast('コメントを更新しました');
							return true;
						} catch (err) {
							showToast(err.message, true);
							return false;
						}
					}
				});
				return;
			}

			const delRepBtn = e.target && e.target.closest ? e.target.closest('[data-mypage-delete-report]') : null;
			if (delRepBtn && state.mypageData) {
				e.preventDefault();
				e.stopPropagation();
				const rid = Number(delRepBtn.dataset.mypageDeleteReport || 0);
				const rep = (state.mypageData.reports || []).find(r => Number(r.id) === rid);
				if (!rep) return;
				openConfirmModal({
					title: 'コメントの削除',
					message: `「${rep.place_name || 'スポット'}」へのコメントを削除しますか？\nこの操作は元に戻せません。`,
					okLabel: '削除する',
					onConfirm: async () => {
						try {
							const res = await apiFetch(`/reports/${rid}/delete`, { method: 'POST' });
							if (res.payload) applyPayload(res.payload);
							if (res.mypage) state.mypageData = res.mypage;
							if (rep && Number(rep.spot_id) > 0) {
								state.reportedSpotIds.delete(Number(rep.spot_id));
								saveReportedSpotIds();
							}
							renderMypageView();
							showToast('コメントを削除しました（再投稿も可能です）');
						} catch (err) {
							showToast(err.message, true);
						}
					}
				});
			}
		}, true);

		// お助け募集の「参考になった」「保存」「マイページから開く」ハンドラ
		document.addEventListener('click', async e => {
			const helpfulBtn = e.target && e.target.closest ? e.target.closest('[data-helpful-question]') : null;
			if (helpfulBtn) {
				e.preventDefault();
				e.stopPropagation();
				if (!(state.auth && state.auth.token)) {
					showToast('「参考になった」を送るにはニックネーム登録（10秒）が必要です', true);
					openAuthModal('signup');
					return;
				}
				const qid = Number(helpfulBtn.dataset.helpfulQuestion || 0);
				if (qid <= 0) return;
				try {
					const res = await apiFetch(`/questions/${qid}/helpful`, { method: 'POST', body: JSON.stringify({}) });
					if (res.payload) applyPayload(res.payload);
					if (res.mypage) state.mypageData = res.mypage;
					renderActivePanel();
					showToast(res.helpful ? '「参考になった」を送りました' : '「参考になった」を取り消しました');
				} catch (err) {
					showToast(err.message, true);
				}
				return;
			}
			const saveQBtn = e.target && e.target.closest ? e.target.closest('[data-save-question]') : null;
			if (saveQBtn) {
				e.preventDefault();
				e.stopPropagation();
				if (!(state.auth && state.auth.token)) {
					showToast('お助け募集を保存するにはニックネーム登録（10秒）が必要です', true);
					openAuthModal('signup');
					return;
				}
				const qid = Number(saveQBtn.dataset.saveQuestion || 0);
				if (qid <= 0) return;
				try {
					const res = await apiFetch(`/questions/${qid}/save`, { method: 'POST', body: JSON.stringify({}) });
					if (res.mypage) state.mypageData = res.mypage;
					if (state.viewMode === 'mypage') {
						renderMypageView();
					} else {
						renderActivePanel();
					}
					showToast(res.saved ? 'お助け募集を保存しました' : '保存を解除しました');
				} catch (err) {
					showToast(err.message, true);
				}
				return;
			}
			const openSavedQBtn = e.target && e.target.closest ? e.target.closest('[data-mypage-open-question]') : null;
			if (openSavedQBtn) {
				e.preventDefault();
				e.stopPropagation();
				const qid = Number(openSavedQBtn.dataset.mypageOpenQuestion || 0);
				if (qid <= 0) return;
				state.expandedQuestionId = qid;
				state.activeTab = 'questions';
				await exitMypageView(true);
				updateUrlParam('q', String(qid), false);
				syncTabButtons();
				await refreshMainMapPins();
				renderActivePanel();
			}
		}, true);

		// ユーザー投稿写真の拡大プレビューモーダル起動
		document.addEventListener('click', e => {
			const photoBtn = e.target && e.target.closest ? e.target.closest('[data-open-photo-viewer-spot]') : null;
			if (!photoBtn) return;
			e.preventDefault();
			e.stopPropagation();
			const sid = Number(photoBtn.dataset.openPhotoViewerSpot || 0);
			const idx = Number(photoBtn.dataset.openPhotoViewerIdx || 0);
			const spot = getSpotById(sid);
			if (spot) {
				openPhotoViewerModal(getSpotUserPhotos(spot), idx);
			}
		}, true);

		// 候補リストの「配置 / 枠をタップ」ボタン（募集回答枠の配置・決定済募集の開閉を含む）を document レベル（capture）で最優先捕捉
		document.addEventListener('click', e => {
			const toggleDecidedBtn = e.target && e.target.closest ? e.target.closest('[data-toggle-decided-question]') : null;
			if (toggleDecidedBtn && state.activeShiori) {
				e.preventDefault();
				e.stopPropagation();
				const qid = Number(toggleDecidedBtn.dataset.toggleDecidedQuestion || 0);
				if (qid > 0) {
					if (state.expandedDecidedQuestionIds.has(qid)) {
						state.expandedDecidedQuestionIds.delete(qid);
					} else {
						state.expandedDecidedQuestionIds.add(qid);
					}
					rerenderCurrentShioriHost();
				}
				return;
			}
			const tapQSpotBtn = e.target && e.target.closest ? e.target.closest('[data-tap-select-question-spot]') : null;
			if (tapQSpotBtn && state.activeShiori) {
				e.preventDefault();
				e.stopPropagation();
				const spotId = Number(tapQSpotBtn.dataset.tapSelectQuestionSpot || 0);
				const spot = getSpotById(spotId);
				if (!spot) return;
				if (!Array.isArray(state.activeShiori.items)) state.activeShiori.items = [];
				let candItem = state.activeShiori.items.find(it => it && isShioriItemCandidate(it) && Number(it.spot_id || 0) === spotId);
				if (!candItem) {
					candItem = {
						item_type: 'spot',
						status: 'candidate',
						spot_id: spotId,
						day_number: state.activeShioriDay || 1,
						custom_time: '',
						duration_minutes: 60,
						custom_title: spot.place_name || '',
						memo: ''
					};
					state.activeShiori.items.push(candItem);
				}
				const key = getShioriItemKey(candItem);
				const fromSheet = tapQSpotBtn.dataset.fromCandidateSheet === '1';
				const isSame = String(state.selectedCandidateKey || '') === String(key);
				state.selectedCandidateKey = isSame ? null : key;
				if (state.selectedCandidateKey) {
					state.selectedShioriSlot = '';
					state.expandedCandidateKey = null;
					if (fromSheet) {
						state.shouldReopenCandidateSheetAfterPlace = true;
						closeCandidateBottomSheet({ resetReopenFlag: false });
					} else {
						state.shouldReopenCandidateSheetAfterPlace = false;
					}
				} else {
					state.shouldReopenCandidateSheetAfterPlace = false;
				}
				rerenderCurrentShioriHost();
				if (state.selectedCandidateKey) {
					focusMapOnSelectedCandidate(state.activeShiori, state.selectedCandidateKey);
				}
				return;
			}
			const tapCandBtn = e.target && e.target.closest ? e.target.closest('[data-tap-select-candidate]') : null;
			if (!tapCandBtn || !state.activeShiori || !Array.isArray(state.activeShiori.items)) return;
			const key = String(tapCandBtn.dataset.tapSelectCandidate || '').trim();
			if (!key) return;
			e.preventDefault();
			e.stopPropagation();
			const fromSheet = tapCandBtn.dataset.fromCandidateSheet === '1';
			const isSame = String(state.selectedCandidateKey || '') === key;
			state.selectedCandidateKey = isSame ? null : key;
			if (state.selectedCandidateKey) {
				state.selectedShioriSlot = '';
				state.expandedCandidateKey = null;
				if (fromSheet) {
					state.shouldReopenCandidateSheetAfterPlace = true;
					closeCandidateBottomSheet({ resetReopenFlag: false });
				} else {
					state.shouldReopenCandidateSheetAfterPlace = false;
				}
			} else {
				state.shouldReopenCandidateSheetAfterPlace = false;
			}
			rerenderCurrentShioriHost();
			if (state.selectedCandidateKey) {
				focusMapOnSelectedCandidate(state.activeShiori, state.selectedCandidateKey);
			}
		}, true);

		// 候補リストの店名・行本体タップで詳細設定パネルを開閉（配置モードとは分離）
		document.addEventListener('click', e => {
			const toggleBtn = e.target && e.target.closest ? e.target.closest('[data-toggle-candidate-detail]') : null;
			if (toggleBtn && state.activeShiori) {
				e.preventDefault();
				e.stopPropagation();
				const key = String(toggleBtn.dataset.toggleCandidateDetail || '').trim();
				if (!key) return;
				state.expandedCandidateKey = (String(state.expandedCandidateKey || '') === key) ? null : key;
				rerenderCurrentShioriHost();
				return;
			}
			const closeCandBtn = e.target && e.target.closest ? e.target.closest('[data-close-candidate-detail]') : null;
			if (closeCandBtn && state.activeShiori) {
				e.preventDefault();
				e.stopPropagation();
				state.expandedCandidateKey = null;
				rerenderCurrentShioriHost();
				return;
			}
			const candScheduleBtn = e.target && e.target.closest ? e.target.closest('[data-cand-schedule-key]') : null;
			if (candScheduleBtn && state.activeShiori) {
				e.preventDefault();
				e.stopPropagation();
				const key = String(candScheduleBtn.dataset.candScheduleKey || '').trim();
				const found = findShioriItemByKey(state.activeShiori, key);
				if (found && found.item) {
					const item = found.item;
					const dur = resolvePlacementDurationMinutes(item, false);
					const spot = resolveShioriItemSpot(item);
					const label = String(item.custom_title || '').trim() || (spot ? spot.place_name : '予定');
					const isGoods = item.item_type === 'goods' || String(item.custom_title || '').trim() === 'グッズ受け取り';
					const startTime = String(item._prefStartTime || item.custom_time || '12:00');
					const endTime = String(item._prefEndTime || '') || computeEndTime(startTime, dur);
					item.status = 'scheduled';
					item.item_type = Number(item.spot_id) > 0 ? 'spot' : (isGoods ? 'goods' : 'custom');
					item.day_number = state.activeShioriDay;
					item.custom_time = startTime;
					item.end_time = endTime;
					item.duration_minutes = dur;
					delete item._prefStartTime;
					delete item._prefEndTime;
					state.selectedCandidateKey = null;
					state.expandedCandidateKey = null;
					state.selectedShioriSlot = '';
					schedulePersistActiveShiori();
					showToast(`「${label}」を ${startTime} に追加しました`);
				}
				return;
			}
			const candDurBtn = e.target && e.target.closest ? e.target.closest('[data-cand-dur-key]') : null;
			if (candDurBtn && state.activeShiori) {
				e.preventDefault();
				e.stopPropagation();
				const key = String(candDurBtn.dataset.candDurKey || '').trim();
				const dur = Number(candDurBtn.dataset.candDurVal || 60);
				const found = findShioriItemByKey(state.activeShiori, key);
				if (found && found.item) {
					found.item.duration_minutes = dur;
					found.item._manualDuration = true;
					if (found.item._prefStartTime) {
						found.item._prefEndTime = computeEndTime(found.item._prefStartTime, dur);
					}
					schedulePersistActiveShiori();
				}
				return;
			}
		}, true);

		// 候補詳細パネル内の予定内容・メモ入力、インライン予定の予定名・地点変更を即時反映・自動保存
		document.addEventListener('change', e => {
			const candTitleEl = e.target && e.target.matches && e.target.matches('[data-cand-title-key]') ? e.target : null;
			if (candTitleEl && state.activeShiori) {
				const key = String(candTitleEl.dataset.candTitleKey || '').trim();
				const found = findShioriItemByKey(state.activeShiori, key);
				if (found && found.item) {
					const nextTitle = candTitleEl.value.trim();
					const sid = Number(found.item.spot_id || 0);
					found.item.custom_title = nextTitle || (sid > 0 ? '' : (found.item.item_type === 'goods' ? 'グッズ受け取り' : '候補の場所'));
					schedulePersistActiveShiori();
				}
				return;
			}
			const candStartEl = e.target && e.target.matches && e.target.matches('[data-cand-start-key]') ? e.target : null;
			if (candStartEl && state.activeShiori) {
				const key = String(candStartEl.dataset.candStartKey || '').trim();
				const found = findShioriItemByKey(state.activeShiori, key);
				if (found && found.item) {
					const val = String(candStartEl.value || '').trim();
					const dur = resolvePlacementDurationMinutes(found.item, false);
					found.item._prefStartTime = val;
					found.item._prefEndTime = val ? computeEndTime(val, dur) : '';
					rerenderCurrentShioriHost();
				}
				return;
			}
			const candEndEl = e.target && e.target.matches && e.target.matches('[data-cand-end-key]') ? e.target : null;
			if (candEndEl && state.activeShiori) {
				const key = String(candEndEl.dataset.candEndKey || '').trim();
				const found = findShioriItemByKey(state.activeShiori, key);
				if (found && found.item) {
					const baseStart = String(found.item._prefStartTime || found.item.custom_time || '12:00');
					const sM = timeToMinutes(baseStart);
					let eM = timeToMinutes(candEndEl.value);
					if (eM <= sM) eM = Math.min(24 * 60, sM + 15);
					const newDur = Math.max(15, Math.round((eM - sM) / 15) * 15);
					found.item.duration_minutes = newDur;
					found.item._manualDuration = true;
					found.item._prefStartTime = baseStart;
					found.item._prefEndTime = computeEndTime(baseStart, newDur);
					schedulePersistActiveShiori();
				}
				return;
			}
			const memoEl = e.target && e.target.matches && e.target.matches('[data-cand-memo-key]') ? e.target : null;
			if (memoEl && state.activeShiori) {
				const key = String(memoEl.dataset.candMemoKey || '').trim();
				const found = findShioriItemByKey(state.activeShiori, key);
				if (found && found.item) {
					found.item.memo = memoEl.value.trim();
					schedulePersistActiveShiori();
				}
				return;
			}
			const titleEl = e.target && e.target.matches && e.target.matches('[data-slot-title-idx]') ? e.target : null;
			if (titleEl && state.activeShiori && Array.isArray(state.activeShiori.items)) {
				const idx = Number(titleEl.dataset.slotTitleIdx);
				if (Number.isInteger(idx) && state.activeShiori.items[idx]) {
					const it = state.activeShiori.items[idx];
					const nextTitle = titleEl.value.trim();
					it.custom_title = nextTitle || (Number(it.spot_id) > 0 ? '' : '予定');
					schedulePersistActiveShiori();
				}
				return;
			}
			const spotSel = e.target && e.target.matches && e.target.matches('[data-slot-spot-idx]') ? e.target : null;
			if (spotSel && state.activeShiori && Array.isArray(state.activeShiori.items)) {
				const idx = Number(spotSel.dataset.slotSpotIdx);
				const rawVal = String(spotSel.value || 'none');
				if (Number.isInteger(idx) && state.activeShiori.items[idx] && !isProtectedLiveScheduleItem(state.activeShiori.items[idx])) {
					const it = state.activeShiori.items[idx];
					if (rawVal === 'private') return;
					it.status = 'scheduled';
					if (rawVal.startsWith('spot:')) {
						const nextSid = Number(rawVal.slice(5) || 0);
						it.spot_id = nextSid;
						delete it.place;
						it.item_type = nextSid > 0 ? 'spot' : 'custom';
					} else {
						it.spot_id = 0;
						delete it.place;
						it.item_type = (String(it.custom_title || '').trim() === 'グッズ受け取り') ? 'goods' : 'custom';
						if (!String(it.custom_title || '').trim()) {
							it.custom_title = '予定';
						}
					}
					schedulePersistActiveShiori();
				}
			}
		}, true);

		// 配置済み予定の「編集」ボタンを document レベル（capture）で最優先捕捉（インライン展開・排他制御）
		document.addEventListener('click', e => {
			const editItemBtn = e.target && e.target.closest ? e.target.closest('[data-edit-shiori-item-key]') : null;
			if (!editItemBtn || !state.activeShiori || !Array.isArray(state.activeShiori.items)) return;
			e.preventDefault();
			e.stopPropagation();
			const slotKey = String(editItemBtn.dataset.editSlotKey || '').trim();
			const key = String(editItemBtn.dataset.editShioriItemKey || '').trim();
			const found = findShioriItemByKey(state.activeShiori, key);
			const targetSlot = slotKey || (found && found.item && found.item.custom_time ? floorToZoomStep(found.item.custom_time, state.shioriZoom) : '');
			if (targetSlot) {
				state.selectedCandidateKey = null;
				state.expandedCandidateKey = null;
				state.selectedShioriSlot = (state.selectedShioriSlot === targetSlot) ? '' : targetSlot;
				rerenderCurrentShioriHost();
			}
		}, true);

		// 配置済み予定の「×」ボタン（候補へ戻す / 削除）を document レベル（capture）で最優先捕捉
		document.addEventListener('click', e => {
			const cancelItemBtn = e.target && e.target.closest ? e.target.closest('[data-cancel-shiori-item-key]') : null;
			if (!cancelItemBtn || !state.activeShiori || !Array.isArray(state.activeShiori.items)) return;
			e.preventDefault();
			e.stopPropagation();
			const key = cancelItemBtn.dataset.cancelShioriItemKey || '';
			const found = findShioriItemByKey(state.activeShiori, key);
			if (!found || !found.item || isProtectedLiveScheduleItem(found.item)) return;
			state.selectedCandidateKey = null;
			state.expandedCandidateKey = null;
			state.selectedShioriSlot = '';
			state.shouldReopenCandidateSheetAfterPlace = false;
			const target = found.item;
			const sid = Number(target.spot_id || 0);
			const spot = resolveShioriItemSpot(target);
			const label = spot ? spot.place_name : (target.custom_title || '予定');
			const isRestorable = sid > 0 || target.item_type === 'goods' || String(target.custom_title || '').trim() === 'グッズ受け取り';
			if (isRestorable) {
				if (sid > 0) unmarkCandidateDismissedAll(sid);
				target.status = 'candidate';
				target.item_type = sid > 0 ? 'spot' : 'goods';
				target.custom_time = '';
				target.end_time = '';
				schedulePersistActiveShiori();
				showToast(`「${label}」を候補に戻しました`);
			} else {
				state.activeShiori.items.splice(found.idx, 1);
				schedulePersistActiveShiori();
				showToast(`「${label}」を削除しました`);
			}
		}, true);

		async function handlePanelClickEvent(rootEl, e) {
			if (e.target.id === 'ym-sort-questions' || e.target.id === 'ym-sort-spots') return;

			const createQQueryBtn = e.target.closest('[data-create-q-with-query]');
			if (createQQueryBtn) {
				const query = createQQueryBtn.dataset.createQWithQuery || '';
				if (state.selectedVenueId > 0) {
					document.getElementById('ym-q-venue').value = String(state.selectedVenueId);
				}
				document.getElementById('ym-q-title').value = query.slice(0, 60);
				if (state.auth && state.auth.user) {
					document.getElementById('ym-q-nickname').value = state.auth.user.display_name || state.auth.user.username;
				}
				document.getElementById('ym-question-modal').classList.add('open');
				return;
			}

			if (e.target.id === 'ym-clear-picks-btn') {
				state.picksSpotIds = [];
				updateUrlParam('picks', null, false);
				await refreshMainMapPins();
				renderActivePanel();
				return;
			}

			if (e.target.id === 'ym-import-picks-shiori-btn') {
				if (!state.activeShiori) {
					state.pendingCandidateSpotId = state.picksSpotIds[0] || 0;
					openCreateShioriModal();
					return;
				}
				state.activeShiori.items = state.activeShiori.items || [];
				state.picksSpotIds.forEach(sid => {
					if (!state.activeShiori.items.some(it => Number(it.spot_id) === sid)) {
						state.activeShiori.items.push({
							item_type: 'spot',
							status: 'candidate',
							spot_id: sid,
							day_number: state.activeShioriDay,
							custom_time: '',
							custom_title: '',
							memo: ''
						});
					}
				});
				schedulePersistActiveShiori();
				renderActiveShioriDock();
				showToast('しおり候補へ追加しました');
				return;
			}

			if (e.target.id === 'ym-copy-picks-url-btn') {
				const ids = getFilteredSpots().slice(0, 20).map(s => s.id);
				if (!ids.length) return;
				const url = `${window.location.origin}${window.location.pathname}?picks=${ids.join(',')}`;
				try {
					await navigator.clipboard.writeText(url);
					showToast('店舗リストURLをコピーしました');
				} catch (err) {
					showToast('コピーに失敗しました', true);
				}
				return;
			}

			const copyPicksBtn = e.target.closest('[data-copy-picks]');
			if (copyPicksBtn) {
				const url = `${window.location.origin}${window.location.pathname}?picks=${copyPicksBtn.dataset.copyPicks}`;
				try {
					await navigator.clipboard.writeText(url);
					showToast('店舗リストURLをコピーしました');
				} catch (err) {
					showToast('コピーに失敗しました', true);
				}
				return;
			}

			const abuseBtn = e.target.closest('[data-abuse-type][data-abuse-id]');
			if (abuseBtn) {
				e.stopPropagation();
				const parentMenu = abuseBtn.closest('details.ym-more-menu');
				if (parentMenu) parentMenu.removeAttribute('open');
				openAbuseModal(abuseBtn.dataset.abuseType, abuseBtn.dataset.abuseId);
				return;
			}

			const reportOpenBtn = e.target.closest('[data-open-report-spot]');
			if (reportOpenBtn) {
				e.stopPropagation();
				const parentMenu = reportOpenBtn.closest('details.ym-more-menu');
				if (parentMenu) parentMenu.removeAttribute('open');
				const targetSpotId = Number(reportOpenBtn.dataset.openReportSpot || 0);
				if (isOwnRegisteredSpot(targetSpotId)) {
					showToast('登録者本人のためコメント追加は不要です（マイページの投稿履歴から編集できます）', true);
					return;
				}
				if (hasReportedSpot(targetSpotId)) {
					showToast('このスポットへの感想は投稿済みです（マイページの投稿履歴から編集・削除できます）', true);
					return;
				}
				document.getElementById('ym-report-spot-id').value = reportOpenBtn.dataset.openReportSpot;
				document.getElementById('ym-report-question-id').value = reportOpenBtn.dataset.openReportQ || '0';
				document.getElementById('ym-report-comment').value = '';
				resetReportModalExtras();
				if (state.auth && state.auth.user) {
					document.getElementById('ym-report-nickname').value = state.auth.user.display_name || state.auth.user.username;
				}
				document.getElementById('ym-report-modal').classList.add('open');
				return;
			}

			const cloneBtn = e.target.closest('[data-clone-shiori-code]');
			if (cloneBtn) {
				e.stopPropagation();
				await withSubmitLock(cloneBtn, () => cloneShioriByCode(cloneBtn.dataset.cloneShioriCode));
				return;
			}

			const likeShioriBtn = e.target.closest('[data-like-shiori-code]');
			if (likeShioriBtn) {
				e.stopPropagation();
				if (!state.auth || !state.auth.token) {
					showToast('「いいね」を押すにはログインまたは登録が必要です');
					openAuthModal('signup');
					return;
				}
				const code = likeShioriBtn.dataset.likeShioriCode;
				try {
					const res = await apiFetch(`/shiori/${encodeURIComponent(code)}/like`, {
						method: 'POST',
						body: JSON.stringify({})
					});
					const pl = state.publicPlans.find(p => p.share_code === code);
					if (pl && res) {
						pl.likes_count = res.likes_count;
						if (res.liked) state.likedPlanIds.add(Number(pl.id));
						else state.likedPlanIds.delete(Number(pl.id));
					}
					if (state.activeShiori && state.activeShiori.share_code === code && res) {
						state.activeShiori.likes_count = res.likes_count;
						if (res.liked) state.likedPlanIds.add(Number(state.activeShiori.id));
						else state.likedPlanIds.delete(Number(state.activeShiori.id));
					}
					syncShioriLikeButtonsUi(pl || state.activeShiori);
					showToast(res && res.liked ? '「いいね」しました' : '「いいね」を解除しました');
				} catch (err) {
					showToast(err.message, true);
				}
				return;
			}

			if (e.target.id === 'ym-toggle-shiori-public-btn' && state.activeShiori) {
				state.activeShiori.is_public = state.activeShiori.is_public ? 0 : 1;
				markActiveShioriDirty();
				await persistActiveShioriImmediate();
				showToast(state.activeShiori.is_public ? 'しおり一覧へ公開しました' : '非公開に変更しました');
				return;
			}

			if (e.target.id === 'ym-toggle-open-now-btn') {
				state.onlyOpenNow = !state.onlyOpenNow;
				await refreshMainMapPins();
				renderActivePanel();
				return;
			}

			if (e.target.id === 'ym-live-day-open-toggle') {
				state.onlyLiveDayOpen = !state.onlyLiveDayOpen;
				await refreshMainMapPins();
				renderActivePanel();
				return;
			}

			if (e.target.id === 'ym-toggle-my-questions-btn') {
				e.stopPropagation();
				state.onlyMyQuestions = !state.onlyMyQuestions;
				await refreshMainMapPins();
				renderActivePanel();
				return;
			}

			const answerBtn = e.target.closest('[data-answer-question]');
			if (answerBtn) {
				e.stopPropagation();
				openHelperAnswerModal(Number(answerBtn.dataset.answerQuestion));
				return;
			}

			const shareQBtn = e.target.closest('[data-share-question]');
			if (shareQBtn) {
				e.stopPropagation();
				const parentMenu = shareQBtn.closest('details.ym-more-menu');
				if (parentMenu) parentMenu.removeAttribute('open');
				const q = getQuestionById(Number(shareQBtn.dataset.shareQuestion));
				if (q) {
					const shareUrl = `${window.location.origin}${window.location.pathname}?q=${q.id}`;
					const text = `【お助け募集】${q.title}\n${shareUrl}\n${ymConfig.hashtag}`;
					window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
				}
				return;
			}

			if (e.target.closest('[data-stop-card-click]')) {
				e.stopPropagation();
				return;
			}

			const toggleCloseBtn = e.target.closest('[data-toggle-close-q]');
			if (toggleCloseBtn) {
				e.stopPropagation();
				const qid = Number(toggleCloseBtn.dataset.toggleCloseQ);
				const reopen = Number(toggleCloseBtn.dataset.reopen || 0);
				await withSubmitLock(toggleCloseBtn, async () => {
					try {
						const res = await apiFetch(`/questions/${qid}/close`, {
							method: 'POST',
							body: JSON.stringify({ reopen })
						});
						const nextClosed = (res && typeof res.is_closed !== 'undefined') ? Number(res.is_closed) : (reopen ? 0 : 1);
						if (res && res.payload) applyPayload(res.payload);
						if (res && res.mypage) state.mypageData = res.mypage;
						const targetQ = state.questions.find(item => Number(item.id) === qid);
						if (targetQ) targetQ.is_closed = nextClosed;
						renderActivePanel();
						await refreshMainMapPins();
						showToast(nextClosed ? '解決済みに変更しました' : '募集を再開しました');
					} catch (err) {
						showToast(err.message, true);
					}
				});
				return;
			}

			const focusBtn = e.target.closest('[data-focus-spot]');
			if (focusBtn) {
				e.stopPropagation();
				const s = getSpotById(Number(focusBtn.dataset.focusSpot));
				if (s) {
					closeMainSpotDrawer();
					await ensureMapVisible({ openMapIfCollapsed: true });
					if (state.mainMap && s.lat && s.lng) {
						state.mainMap.panTo({ lat: Number(s.lat), lng: Number(s.lng) });
						state.mainMap.setZoom(16);
					}
				}
				return;
			}

			const shareSpotBtn = e.target.closest('[data-share-spot]');
			if (shareSpotBtn) {
				e.stopPropagation();
				await shareSpot(Number(shareSpotBtn.dataset.shareSpot));
				return;
			}

			const toggleBmBtn = e.target.closest('[data-toggle-bookmark-spot]');
			if (toggleBmBtn) {
				e.preventDefault();
				e.stopPropagation();
				await toggleBookmarkSpot(Number(toggleBmBtn.dataset.toggleBookmarkSpot));
				return;
			}

			const likeBtn = e.target.closest('[data-like-spot]');
			if (likeBtn) {
				e.stopPropagation();
				await handleLikeSpot(Number(likeBtn.dataset.likeSpot));
				return;
			}

			const jumpQBtn = e.target.closest('[data-jump-question]');
			if (jumpQBtn) {
				e.stopPropagation();
				const qId = Number(jumpQBtn.dataset.jumpQuestion || 0);
				const fromSpotId = Number(jumpQBtn.dataset.fromSpot || 0);
				const targetQ = getQuestionById(qId);
				const fromSpot = getSpotById(fromSpotId);
				if (targetQ) {
					state.returnToSpotContext = {
						spotId: fromSpotId,
						spotName: (fromSpot && fromSpot.place_name) ? fromSpot.place_name : '元のスポット',
						questionId: qId
					};
					if (state.searchQuery.trim()) {
						state.searchQuery = '';
						const sInput = document.getElementById('ym-search-input');
						if (sInput) sInput.value = '';
					}
					if (state.questionStatusFilter && state.questionStatusFilter !== 'all') {
						state.questionStatusFilter = 'all';
					}
					if (state.selectedCategory && state.selectedCategory !== 'all') {
						state.selectedCategory = 'all';
						document.querySelectorAll('#ym-cat-filter-row .ym-filter-chip').forEach(c => {
							c.classList.toggle('active', c.dataset.filterCat === 'all');
						});
					}
					if (state.selectedTimeSlot && state.selectedTimeSlot !== 'all') {
						state.selectedTimeSlot = 'all';
						document.querySelectorAll('#ym-time-filter-row .ym-filter-chip').forEach(c => {
							c.classList.toggle('active', c.dataset.filterTime === 'all');
						});
					}
					if (Number(state.selectedVenueId) > 0 && Number(targetQ.venue_id) > 0 && Number(state.selectedVenueId) !== Number(targetQ.venue_id)) {
						state.selectedVenueId = Number(targetQ.venue_id);
						const vSel = document.getElementById('ym-venue-select');
						if (vSel) vSel.value = String(state.selectedVenueId);
					}
					syncFilterToggleUi();
					state.activeTab = 'questions';
					state.expandedQuestionId = qId;
					updateUrlParam('q', qId, false);
					closeMainSpotDrawer();
					syncTabButtons();
					await ensureMapVisible();
					await refreshMainMapPins();
					renderActivePanel();
					renderActiveShioriDock();
					requestAnimationFrame(() => {
						const el = document.querySelector(`[data-open-question="${qId}"]`);
						if (el) {
							el.scrollIntoView({ behavior: 'smooth', block: 'center' });
							el.classList.add('ym-jump-highlight');
							setTimeout(() => el.classList.remove('ym-jump-highlight'), 1500);
						}
					});
				}
				return;
			}

			const returnSpotBtn = e.target.closest('[data-return-to-spot]');
			if (returnSpotBtn) {
				e.stopPropagation();
				const backSpotId = Number(returnSpotBtn.dataset.returnToSpot || 0);
				state.returnToSpotContext = null;
				state.activeTab = 'spots';
				state.expandedSpotId = backSpotId;
				closeMainSpotDrawer();
				syncTabButtons();
				await ensureMapVisible();
				await refreshMainMapPins();
				renderActivePanel();
				renderActiveShioriDock();
				requestAnimationFrame(() => {
					const el = document.querySelector(`[data-open-spot-card="${backSpotId}"]`);
					if (el) {
						el.scrollIntoView({ behavior: 'smooth', block: 'center' });
						el.classList.add('ym-jump-highlight');
						setTimeout(() => el.classList.remove('ym-jump-highlight'), 1500);
					}
				});
				return;
			}

			const spotCard = e.target.closest('[data-open-spot-card]');
			if (spotCard && !e.target.closest('button') && !e.target.closest('a') && !e.target.closest('details') && !e.target.closest('.ym-spot-accordion-panel')) {
				const sid = Number(spotCard.dataset.openSpotCard);
				state.expandedSpotId = (Number(state.expandedSpotId) === sid) ? 0 : sid;
				closeMainSpotDrawer();
				const s = getSpotById(sid);
				if (s && state.expandedSpotId === sid) {
					state.selectedPin = { type: 'spot', id: Number(s.id) };
					setSpotDetailFocusState(s);
					const mapVisible = await ensureMapVisible({ openMapIfCollapsed: false });
					if (mapVisible && state.mainMap) {
						applyMainMapPinClustering();
						syncSelectedMapPinUi();
						focusMapOnSpotWithVenue(s);
					}
				}
				renderActivePanel();
				return;
			}

			const focusCard = e.target.closest('[data-focus-spot-card]');
			if (focusCard && !e.target.closest('button') && !e.target.closest('a')) {
				e.stopPropagation();
				const s = getSpotById(Number(focusCard.dataset.focusSpotCard));
				if (s) {
					closeMainSpotDrawer();
					const mapVisible = await ensureMapVisible({ openMapIfCollapsed: false });
					if (mapVisible && state.mainMap && s.lat && s.lng) {
						state.mainMap.panTo({ lat: Number(s.lat), lng: Number(s.lng) });
						state.mainMap.setZoom(16);
					}
				}
				return;
			}

			const relQBtn = e.target.closest('[data-jump-related-question]');
			if (relQBtn) {
				e.stopPropagation();
				const targetId = Number(relQBtn.dataset.jumpRelatedQuestion || 0);
				const targetQ = getQuestionById(targetId);
				if (targetQ) {
					if (state.searchQuery.trim()) {
						state.searchQuery = '';
						const sInput = document.getElementById('ym-search-input');
						if (sInput) sInput.value = '';
					}
					if (state.questionStatusFilter && state.questionStatusFilter !== 'all') {
						state.questionStatusFilter = 'all';
					}
					if (state.selectedCategory && state.selectedCategory !== 'all') {
						state.selectedCategory = 'all';
						document.querySelectorAll('#ym-cat-filter-row .ym-filter-chip').forEach(c => {
							c.classList.toggle('active', c.dataset.filterCat === 'all');
						});
					}
					if (state.selectedTimeSlot && state.selectedTimeSlot !== 'all') {
						state.selectedTimeSlot = 'all';
						document.querySelectorAll('#ym-time-filter-row .ym-filter-chip').forEach(c => {
							c.classList.toggle('active', c.dataset.filterTime === 'all');
						});
					}
					syncFilterToggleUi();
					state.expandedQuestionId = targetId;
					updateUrlParam('q', targetId, false);
					closeMainSpotDrawer();
					await ensureMapVisible();
					await refreshMainMapPins();
					renderActivePanel();
					requestAnimationFrame(() => {
						const el = document.querySelector(`[data-open-question="${targetId}"]`);
						if (el) {
							el.scrollIntoView({ behavior: 'smooth', block: 'center' });
							el.classList.add('ym-jump-highlight');
							setTimeout(() => el.classList.remove('ym-jump-highlight'), 1500);
						}
					});
				}
				return;
			}

			if (e.target.closest('.ym-q-accordion-panel')) {
				return;
			}

			const qCard = e.target.closest('[data-open-question]');
			if (qCard && !e.target.closest('button') && !e.target.closest('a') && !e.target.closest('details')) {
				const qid = Number(qCard.dataset.openQuestion);
				const nextId = Number(state.expandedQuestionId) === qid ? 0 : qid;
				state.expandedQuestionId = nextId;
				updateUrlParam('q', nextId > 0 ? nextId : null, false);
				closeMainSpotDrawer();
				if (nextId > 0) await ensureMapVisible();
				await refreshMainMapPins();
				renderActivePanel();
				return;
			}

			if (e.target.id === 'ym-open-create-shiori-btn') {
				state.pendingCandidateSpotId = 0;
				openCreateShioriModal();
				return;
			}

			const mapPreviewBtn = e.target.closest('[data-map-preview-plan-id]');
			if (mapPreviewBtn) {
				e.preventDefault();
				e.stopPropagation();
				const pid = Number(mapPreviewBtn.dataset.mapPreviewPlanId || 0);
				const code = String(mapPreviewBtn.dataset.mapPreviewPlanCode || '').trim();
				if (pid <= 0) return;
				if (Number(state.mapPreviewPlanId) === pid) {
					state.mapPreviewPlanId = 0;
					await refreshMainMapPins();
					renderActivePanel();
					return;
				}
				state.mapPreviewPlanId = pid;
				const targetPlan = getMapPreviewPlanById(pid);
				if (targetPlan && !Array.isArray(targetPlan.items) && Number(targetPlan.item_count || 0) > 0 && code) {
					try {
						const res = await apiFetch(`/shiori/${encodeURIComponent(code)}`, { method: 'GET' });
						if (res && res.plan) {
							upsertMyPlanInState(res.plan);
						}
					} catch (err) {}
				}
				await ensureMapVisible({ openMapIfCollapsed: true });
				await refreshMainMapPins();
				renderActivePanel();
				return;
			}

			const editShioriBtn = e.target.closest('[data-edit-shiori-code]');
			if (editShioriBtn) {
				e.stopPropagation();
				await openShioriByCode(editShioriBtn.dataset.editShioriCode, 'day', 'edit');
				return;
			}

			const openShioriBtn = e.target.closest('[data-open-shiori-code]');
			if (openShioriBtn) {
				e.stopPropagation();
				await openShioriByCode(openShioriBtn.dataset.openShioriCode, 'matrix');
				return;
			}

			const previewTabBtn = e.target.closest('[data-preview-plan-tab]');
			if (previewTabBtn) {
				e.stopPropagation();
				const code = previewTabBtn.dataset.planCode || '';
				const rawTab = previewTabBtn.dataset.previewPlanTab;
				if (code) {
					state.planPreviewTabByCode[code] = rawTab === 'matrix' ? 'matrix' : Number(rawTab || 1);
					state.planPreviewOpenDetailKey = '';
					renderActivePanel();
				}
				return;
			}

			if (e.target.closest('[data-close-preview-detail]')) {
				e.stopPropagation();
				state.planPreviewOpenDetailKey = '';
				renderActivePanel();
				return;
			}

			const openPreviewDetailEl = e.target.closest('[data-open-preview-detail]');
			if (openPreviewDetailEl && !e.target.closest('button') && !e.target.closest('a') && !e.target.closest('.ym-cal-inline-detail')) {
				e.stopPropagation();
				const key = openPreviewDetailEl.dataset.openPreviewDetail || '';
				const isOpening = state.planPreviewOpenDetailKey !== key;
				state.planPreviewOpenDetailKey = isOpening ? key : '';
				renderActivePanel();
				if (isOpening) {
					const planCode = openPreviewDetailEl.dataset.shioriPlanCode || '';
					const itemIdx = Number(openPreviewDetailEl.dataset.shioriItemIdx);
					const myPlansAll = (state.mypageData && Array.isArray(state.mypageData.plans)) ? state.mypageData.plans : [];
					const targetPlan = state.publicPlans.find(p => p.share_code === planCode)
						|| myPlansAll.find(p => p.share_code === planCode)
						|| getMapPreviewPlanById(state.mapPreviewPlanId);
					if (targetPlan && Number.isFinite(itemIdx)) {
						focusMapOnShioriItem(targetPlan, itemIdx);
					}
				} else {
					focusMapOnShioriItem(null, null);
				}
				return;
			}

			const zoomBtn = e.target.closest('[data-shiori-zoom]');
			if (zoomBtn) {
				e.stopPropagation();
				state.shioriZoom = Number(zoomBtn.dataset.shioriZoom || 60);
				state.selectedShioriSlot = '';
				rerenderCurrentShioriHost();
				return;
			}

			const cycleDurBtn = e.target.closest('[data-cycle-candidate-duration]');
			if (cycleDurBtn && state.activeShiori) {
				e.stopPropagation();
				const key = cycleDurBtn.dataset.cycleCandidateDuration || '';
				const found = findShioriItemByKey(state.activeShiori, key);
				const item = found ? found.item : null;
				if (item) {
					const steps = [15, 30, 45, 60, 90, 120];
					const cur = resolvePlacementDurationMinutes(item, false);
					const nextIdx = (steps.indexOf(cur) + 1) % steps.length;
					item.duration_minutes = steps[nextIdx];
					item._manualDuration = true;
					schedulePersistActiveShiori();
				}
				return;
			}

			const toggleMyPlansBtn = e.target.closest('#ym-toggle-my-plans-btn');
			if (toggleMyPlansBtn) {
				e.stopPropagation();
				const nextTab = state.plansSubTab === 'mine' ? 'public' : 'mine';
				state.plansSubTab = nextTab;
				state.plansSubTabManuallyChosen = true;
				if (nextTab === 'mine' && state.auth && state.auth.token) {
					ensureMyPlansLoaded(false);
				}
				renderActivePanel();
				return;
			}

			const plansSubTabBtn = e.target.closest('[data-plans-subtab]');
			if (plansSubTabBtn) {
				e.stopPropagation();
				const nextTab = plansSubTabBtn.dataset.plansSubtab === 'mine' ? 'mine' : 'public';
				state.plansSubTab = nextTab;
				state.plansSubTabManuallyChosen = true;
				if (nextTab === 'mine' && state.auth && state.auth.token) {
					ensureMyPlansLoaded(false);
				}
				renderActivePanel();
				return;
			}

			if (e.target.closest('[data-reload-my-plans]')) {
				e.stopPropagation();
				ensureMyPlansLoaded(true);
				return;
			}

			if (e.target.closest('[data-open-auth-from-plans]')) {
				e.stopPropagation();
				openAuthModal('login');
				return;
			}

			if (e.target.closest('[data-clear-plan-search]')) {
				e.stopPropagation();
				state.searchQuery = '';
				const sInput = document.getElementById('ym-shared-search-input');
				if (sInput) sInput.value = '';
				const sClear = document.getElementById('ym-shared-search-clear-btn');
				if (sClear) sClear.style.display = 'none';
				syncFilterToggleUi();
				await refreshMainMapPins();
				renderActivePanel();
				return;
			}

			const backToListBtn = e.target.closest('[data-back-to-shiori-list]');
			if (backToListBtn) {
				e.stopPropagation();
				await withSubmitLock(backToListBtn, async () => {
					const wasEditing = isShioriEditing();
					const prevCode = state.activeShiori ? String(state.activeShiori.share_code || '') : '';
					if (wasEditing) {
						await flushActiveShioriEdits(rootEl);
					}
					if (wasEditing && prevCode) {
						state.plansSubTab = 'mine';
						state.myPlansCollapsedCodes.delete(prevCode);
						state.myPlansExpandedCodes.add(prevCode);
					}
					state.activeShiori = null;
					state.shioriMode = 'view';
					state.selectedShioriSlot = '';
					state.selectedCandidateKey = null;
		state.expandedCandidateKey = null;
					localStorage.removeItem(STORAGE_KEYS.activeShioriCode);
					await ensureMyPlansLoaded(true);
					renderActivePanel();
					renderActiveShioriDock();
					await refreshMainMapPins();
				});
				return;
			}

			const enterEditBtn = e.target.closest('[data-enter-shiori-edit]');
			if (enterEditBtn && state.activeShiori) {
				e.stopPropagation();
				if (shioriSaveInFlight && shioriSavePromise) {
					await shioriSavePromise;
				}
				if (pendingBookmarkOps.size > 0) {
					await Promise.allSettled(Array.from(pendingBookmarkOps.values()));
				}
				state.shioriMode = 'edit';
				state.selectedShioriSlot = '';
				state.shioriSaveState = '変更は自動で保存されます';
				if (syncWishlistCandidatesIntoPlan(state.activeShiori) > 0) {
					schedulePersistActiveShiori();
				} else {
					rerenderCurrentShioriHost();
				}
				if (state.viewMode !== 'map') {
					state.mainMapPinsDirty = true;
				}
				return;
			}

			const finishEditBtn = e.target.closest('[data-finish-shiori-edit]');
			if (finishEditBtn && state.activeShiori) {
				e.stopPropagation();
				const completeExitEdit = async (editedCode, toastMsg) => {
					if (state.viewMode === 'mypage' && state.mypageShioriFullscreen) {
						state.shioriMode = 'view';
						state.selectedShioriSlot = '';
						state.selectedCandidateKey = null;
						state.expandedCandidateKey = null;
						syncEditModeFab();
						state.mainMapPinsDirty = true;
						rerenderCurrentShioriHost();
						showToast(toastMsg);
					} else {
						if (editedCode) {
							state.myPlansCollapsedCodes.delete(editedCode);
							state.myPlansExpandedCodes.add(editedCode);
						}
						state.activeShiori = null;
						state.shioriMode = 'view';
						state.plansSubTab = 'mine';
						state.selectedShioriSlot = '';
						state.selectedCandidateKey = null;
						state.expandedCandidateKey = null;
						localStorage.removeItem(STORAGE_KEYS.activeShioriCode);
						syncEditModeFab();
						await ensureMyPlansLoaded(true);
						renderActivePanel();
						renderActiveShioriDock();
						await refreshMainMapPins();
						showToast(toastMsg);
					}
				};

				await withSubmitLock(finishEditBtn, async () => {
					const editedCode = state.activeShiori ? String(state.activeShiori.share_code || '') : '';
					const ok = await flushActiveShioriEdits(rootEl);
					if (!ok) return;
					await completeExitEdit(editedCode, '編集を終了しました（保存済み）');
				});
				return;
			}

			if (e.target.closest('[data-close-slot-detail]')) {
				e.stopPropagation();
				state.pendingSlotAddDraft = null;
				state.selectedShioriSlot = '';
				rerenderCurrentShioriHost();
				return;
			}

			if (e.target.closest('[data-clear-slot-draft-place]')) {
				e.stopPropagation();
				if (state.pendingSlotAddDraft) {
					state.pendingSlotAddDraft.selectedPlace = null;
				}
				rerenderCurrentShioriHost();
				return;
			}

			const quickModeBtn = e.target.closest('[data-quick-add-mode]');
			if (quickModeBtn) {
				e.stopPropagation();
				const mode = quickModeBtn.dataset.quickAddMode === 'free' ? 'free' : 'candidate';
				if (mode === 'free' && state.pendingSlotAddDraft) {
					state.pendingSlotAddDraft.selectedPlace = null;
				}
				const box = quickModeBtn.closest('.ym-slot-quick-add');
				if (box) {
					box.querySelectorAll('[data-quick-add-mode]').forEach(btn => {
						const isActive = btn.dataset.quickAddMode === mode;
						btn.classList.toggle('ym-btn-primary', isActive);
						btn.classList.toggle('ym-btn-secondary', !isActive);
					});
					const candPanel = box.querySelector('[data-quick-add-panel="candidate"]');
					const freePanel = box.querySelector('[data-quick-add-panel="free"]');
					if (candPanel) candPanel.hidden = (mode !== 'candidate');
					if (freePanel) freePanel.hidden = (mode !== 'free');
					const submitBtn = box.querySelector('[data-quick-add-unified-submit]');
					if (submitBtn) submitBtn.dataset.currentMode = mode;
				}
				return;
			}

			const quickUnifiedBtn = e.target.closest('[data-quick-add-unified-submit]');
			if (quickUnifiedBtn && state.activeShiori) {
				e.preventDefault();
				e.stopPropagation();
				const box = quickUnifiedBtn.closest('.ym-slot-quick-add');
				const mode = quickUnifiedBtn.dataset.currentMode === 'free' ? 'free' : 'candidate';
				const startSel = box ? box.querySelector('[data-quick-add-start]') : null;
				const endSel = box ? box.querySelector('[data-quick-add-end]') : null;
				const memoEl = box ? box.querySelector('[data-quick-add-memo]') : null;
				const memoVal = memoEl ? memoEl.value.trim() : '';
				const startVal = startSel ? startSel.value : (state.selectedShioriSlot || '12:00');
				const startM = timeToMinutes(startVal);
				let endM = endSel ? timeToMinutes(endSel.value) : (startM + 15);
				if (endM <= startM) endM = Math.min(24 * 60 + 45, startM + 15);
				const dur = Math.max(15, Math.round((endM - startM) / 15) * 15);
				const endVal = computeEndTime(startVal, dur);

				const titleInput = box ? box.querySelector('[data-quick-add-free-title]') : null;
				const rawTitle = titleInput ? titleInput.value.trim() : '';
				const activeDraft = (state.pendingSlotAddDraft && state.pendingSlotAddDraft.slot === (state.selectedShioriSlot || startVal))
					? state.pendingSlotAddDraft
					: state.pendingSlotAddDraft;
				const draftPlace = (activeDraft && activeDraft.selectedPlace) ? activeDraft.selectedPlace : null;
				state.activeShiori.items = state.activeShiori.items || [];
				if (mode === 'candidate') {
					if (draftPlace) {
						const existingSid = Number(draftPlace.existing_spot_id || 0);
						const placeName = String(draftPlace.place_name || '').trim() || '指定した場所';
						const newItem = {
							item_type: existingSid > 0 ? 'spot' : 'custom',
							status: 'scheduled',
							spot_id: existingSid,
							day_number: state.activeShioriDay,
							custom_time: startVal,
							end_time: endVal,
							duration_minutes: dur,
							custom_title: rawTitle,
							memo: memoVal
						};
						if (existingSid === 0) {
							newItem.place = {
								place_name: placeName,
								address: draftPlace.address || '',
								business_hours: draftPlace.business_hours || '',
								google_place_id: draftPlace.google_place_id || '',
								lat: Number(draftPlace.lat || 0),
								lng: Number(draftPlace.lng || 0)
							};
						}
						state.activeShiori.items.push(newItem);
					} else {
						const candSel = box ? box.querySelector('[data-quick-add-candidate]') : null;
						if (!candSel || !candSel.value) {
							showToast('追加できる候補がありません', true);
							return;
						}
						if (candSel.value.startsWith('cand:')) {
							const idx = Number(candSel.value.slice(5));
							const item = state.activeShiori.items[idx];
							if (item) {
								const isGoods = item.item_type === 'goods' || String(item.custom_title || '').trim() === 'グッズ受け取り';
								item.status = 'scheduled';
								item.item_type = Number(item.spot_id) > 0 ? 'spot' : (isGoods ? 'goods' : 'custom');
								item.day_number = state.activeShioriDay;
								item.custom_time = startVal;
								item.end_time = endVal;
								item.duration_minutes = dur;
								if (rawTitle) item.custom_title = rawTitle;
								if (memoVal) item.memo = memoVal;
							}
						} else if (candSel.value.startsWith('spot:')) {
							const sid = Number(candSel.value.slice(5));
							if (sid > 0) {
								state.activeShiori.items.push({
									item_type: 'spot',
									status: 'scheduled',
									spot_id: sid,
									day_number: state.activeShioriDay,
									custom_time: startVal,
									end_time: endVal,
									duration_minutes: dur,
									custom_title: rawTitle,
									memo: memoVal
								});
							}
						}
					}
				} else {
					const title = rawTitle || '予定';
					state.activeShiori.items.push({
						item_type: 'custom',
						status: 'scheduled',
						spot_id: 0,
						day_number: state.activeShioriDay,
						custom_time: startVal,
						end_time: endVal,
						duration_minutes: dur,
						custom_title: title,
						memo: memoVal
					});
				}
				state.pendingSlotAddDraft = null;
				state.selectedShioriSlot = '';
				state.selectedCandidateKey = null;
				state.expandedCandidateKey = null;
				schedulePersistActiveShiori();
				refreshMainMapPins();
				showToast('予定を追加しました');
				return;
			}

			const quickAddBtn = e.target.closest('[data-quick-add-submit]');
			if (quickAddBtn && state.activeShiori) {
				e.stopPropagation();
				const box = quickAddBtn.closest('.ym-slot-quick-add');
				const startSel = box ? box.querySelector('[data-quick-add-start]') : null;
				const endSel = box ? box.querySelector('[data-quick-add-end]') : null;
				const candSel = box ? box.querySelector('[data-quick-add-candidate]') : null;
				if (!startSel || !endSel || !candSel || !candSel.value) return;

				const startVal = startSel.value;
				const startM = timeToMinutes(startVal);
				let endM = timeToMinutes(endSel.value);
				if (endM <= startM) endM = Math.min(24 * 60 + 45, startM + 15);
				const dur = Math.max(15, Math.round((endM - startM) / 15) * 15);
				const endVal = computeEndTime(startVal, dur);

				state.activeShiori.items = state.activeShiori.items || [];
				if (candSel.value.startsWith('cand:')) {
					const idx = Number(candSel.value.slice(5));
					const item = state.activeShiori.items[idx];
					if (item) {
						item.item_type = item.spot_id ? 'spot' : 'custom';
						item.day_number = state.activeShioriDay;
						item.custom_time = startVal;
						item.end_time = endVal;
						item.duration_minutes = dur;
					}
				} else if (candSel.value.startsWith('spot:')) {
					const sid = Number(candSel.value.slice(5));
					if (sid > 0) {
						state.activeShiori.items.push({
							item_type: 'spot',
							spot_id: sid,
							day_number: state.activeShioriDay,
							custom_time: startVal,
							end_time: endVal,
							duration_minutes: dur,
							custom_title: '',
							memo: ''
						});
					}
				}
				state.selectedShioriSlot = floorToZoomStep(startVal, state.shioriZoom);
				schedulePersistActiveShiori();
				showToast('予定を追加しました');
				return;
			}

			const quickAddFreeBtn = e.target.closest('[data-quick-add-free-submit]');
			if (quickAddFreeBtn && state.activeShiori) {
				e.stopPropagation();
				const box = quickAddFreeBtn.closest('.ym-slot-quick-add');
				const startSel = box ? box.querySelector('[data-quick-add-start]') : null;
				const endSel = box ? box.querySelector('[data-quick-add-end]') : null;
				const titleInput = box ? box.querySelector('[data-quick-add-free-title]') : null;
				const title = titleInput ? titleInput.value.trim() : '';
				if (!title) {
					showToast('予定名を入力してください', true);
					return;
				}
				const startVal = startSel ? startSel.value : (state.selectedShioriSlot || '12:00');
				const startM = timeToMinutes(startVal);
				let endM = endSel ? timeToMinutes(endSel.value) : (startM + 15);
				if (endM <= startM) endM = Math.min(24 * 60 + 45, startM + 15);
				const dur = Math.max(15, Math.round((endM - startM) / 15) * 15);
				const endVal = computeEndTime(startVal, dur);

				state.activeShiori.items = state.activeShiori.items || [];
				state.activeShiori.items.push({
					item_type: 'custom',
					spot_id: 0,
					day_number: state.activeShioriDay,
					custom_time: startVal,
					end_time: endVal,
					duration_minutes: dur,
					custom_title: title,
					memo: ''
				});
				state.selectedShioriSlot = floorToZoomStep(startVal, state.shioriZoom);
				schedulePersistActiveShiori();
				showToast('予定を追加しました');
				return;
			}

			const editItemMapBtn = e.target.closest('[data-edit-item-map-idx]');
			if (editItemMapBtn && state.activeShiori) {
				e.stopPropagation();
				const idx = Number(editItemMapBtn.dataset.editItemMapIdx);
				if (Number.isInteger(idx) && state.activeShiori.items && state.activeShiori.items[idx]) {
					state.editingItemMapIdx = idx;
					openSpotModal({
						mode: 'shiori_edit_place',
						modalTitle: '地点を地図から選択',
						venueId: state.activeShiori.venue_id
					});
				}
				return;
			}

			const slotAddBtn = e.target.closest('[data-slot-add-item]');
			if (slotAddBtn && state.activeShiori) {
				const slot = slotAddBtn.dataset.slotAddItem;
				const box = slotAddBtn.closest('.ym-slot-quick-add');
				const titleEl = box ? box.querySelector('[data-quick-add-free-title]') : null;
				const startEl = box ? box.querySelector('[data-quick-add-start]') : null;
				const endEl = box ? box.querySelector('[data-quick-add-end]') : null;
				const memoEl = box ? box.querySelector('[data-quick-add-memo]') : null;
				state.pendingSlotAddDraft = {
					slot,
					title: titleEl ? titleEl.value.trim() : '',
					start: startEl ? startEl.value : slot,
					end: endEl ? endEl.value : '',
					memo: memoEl ? memoEl.value.trim() : ''
				};
				openSpotModal({
					mode: 'shiori_scheduled',
					targetHour: slot,
					modalTitle: `${slot} の場所を追加`,
					venueId: state.activeShiori.venue_id
				});
				return;
			}

			const slotDurBtn = e.target.closest('[data-slot-dur-idx][data-slot-dur-val]');
			if (slotDurBtn && state.activeShiori) {
				const idx = Number(slotDurBtn.dataset.slotDurIdx);
				const dur = Number(slotDurBtn.dataset.slotDurVal || 60);
				const item = state.activeShiori.items[idx];
				if (item) {
					item.duration_minutes = dur;
					item.end_time = computeEndTime(item.custom_time, dur);
					schedulePersistActiveShiori();
				}
				return;
			}

			// 配置モード（候補の「配置」ボタン選択中）時は、詳細開閉より最優先で1タップ即配置する
			if (state.activeShiori && isShioriOwner(state.activeShiori) && state.selectedCandidateKey) {
				const placingTarget = e.target.closest('[data-cal-hour], [data-open-slot-detail]');
				if (placingTarget && !e.target.closest('button') && !e.target.closest('a') && !e.target.closest('select') && !e.target.closest('textarea') && !e.target.closest('input') && !e.target.closest('.ym-placing-dist-hint')) {
					e.preventDefault();
					e.stopPropagation();
					const hour = placingTarget.dataset.calHour || placingTarget.dataset.openSlotDetail || '';
					const found = findShioriItemByKey(state.activeShiori, state.selectedCandidateKey);
					const item = found ? found.item : null;
					if (item && hour) {
						const dur = resolvePlacementDurationMinutes(item, false);
						const spot = resolveShioriItemSpot(item);
						const label = String(item.custom_title || '').trim() || (spot ? spot.place_name : '予定');
						const isGoods = item.item_type === 'goods' || String(item.custom_title || '').trim() === 'グッズ受け取り';
						const effectiveStart = String(item._prefStartTime || '').trim() || hour;
						const effectiveEnd = String(item._prefEndTime || '').trim() || computeEndTime(effectiveStart, dur);
						item.status = 'scheduled';
						item.item_type = Number(item.spot_id) > 0 ? 'spot' : (isGoods ? 'goods' : 'custom');
						item.day_number = state.activeShioriDay;
						item.custom_time = effectiveStart;
						item.duration_minutes = dur;
						item.end_time = effectiveEnd;
						delete item._prefStartTime;
						delete item._prefEndTime;
						state.selectedCandidateKey = null;
						state.expandedCandidateKey = null;
						state.selectedShioriSlot = '';
						schedulePersistActiveShiori();
						showToast(`「${label}」を ${effectiveStart} に配置しました`);
						if (state.shouldReopenCandidateSheetAfterPlace) {
							if (hasUnplacedCandidatesForPlan(state.activeShiori)) {
								openCandidateBottomSheet();
							} else {
								closeCandidateBottomSheet({ resetReopenFlag: true });
							}
						}
					} else {
						state.selectedCandidateKey = null;
						state.expandedCandidateKey = null;
						state.shouldReopenCandidateSheetAfterPlace = false;
						rerenderCurrentShioriHost();
					}
					return;
				}
			}

			const openSlotDetailEl = e.target.closest('[data-open-slot-detail]');
			if (openSlotDetailEl && state.activeShiori && !e.target.closest('button') && !e.target.closest('a') && !e.target.closest('select') && !e.target.closest('textarea') && !e.target.closest('input') && !e.target.closest('.ym-cal-inline-detail') && !e.target.closest('.ym-placing-dist-hint')) {
				e.stopPropagation();
				const slot = openSlotDetailEl.dataset.openSlotDetail;
				const isOpening = state.selectedShioriSlot !== slot;
				state.selectedShioriSlot = isOpening ? slot : '';
				rerenderCurrentShioriHost();
				if (isOpening) {
					const itemIdx = Number(openSlotDetailEl.dataset.shioriItemIdx);
					if (Number.isFinite(itemIdx)) {
						focusMapOnShioriItem(state.activeShiori, itemIdx);
					}
				} else {
					focusMapOnShioriItem(null, null);
				}
				return;
			}

			if (e.target.id === 'ym-shiori-copy-text-btn' && state.activeShiori) {
				rootEl.querySelectorAll('[data-slot-memo-idx]').forEach(ta => {
					const idx = Number(ta.dataset.slotMemoIdx);
					if (state.activeShiori.items && state.activeShiori.items[idx]) {
						state.activeShiori.items[idx].memo = ta.value.trim();
					}
				});
				const text = formatShioriAsPlainText(state.activeShiori);
				try {
					await navigator.clipboard.writeText(text);
					showToast('しおりテキストをコピーしました');
				} catch (err) {
					showToast('コピーに失敗しました', true);
				}
				return;
			}

			if (e.target.closest('#ym-shiori-toggle-public-btn') && state.activeShiori && isShioriEditing()) {
				e.stopPropagation();
				if (!(state.auth && state.auth.token)) {
					showToast('10秒登録すると非公開にでき、このしおりもそのまま引き継げます');
					return;
				}
				state.activeShiori.is_public = state.activeShiori.is_public ? 0 : 1;
				rerenderCurrentShioriHost();
				queueShioriAutoSave();
				showToast(state.activeShiori.is_public ? 'しおり一覧へ公開しました' : '非公開に変更しました');
				return;
			}

			if (e.target.closest('#ym-shiori-share-preview-btn') && state.activeShiori) {
				rootEl.querySelectorAll('[data-slot-memo-idx]').forEach(ta => {
					const idx = Number(ta.dataset.slotMemoIdx);
					if (state.activeShiori.items && state.activeShiori.items[idx]) {
						state.activeShiori.items[idx].memo = ta.value.trim();
					}
				});
				openShioriSharePreview(state.activeShiori);
				return;
			}

			const delShioriInPanelBtn = e.target.closest('[data-request-delete-shiori]');
			if (delShioriInPanelBtn) {
				e.stopPropagation();
				requestDeleteShiori(
					Number(delShioriInPanelBtn.dataset.requestDeleteShiori),
					delShioriInPanelBtn.dataset.deleteShioriTitle || ''
				);
				return;
			}

			if (e.target.id === 'ym-shiori-add-point-btn' || e.target.id === 'ym-shiori-add-candidate-btn') {
				if (state.activeShiori) {
					openAddCandidateModal('spots');
				}
				return;
			}

			if (e.target.id === 'ym-shiori-matrix-mode-btn') {
				state.shioriViewMode = 'matrix';
				state.selectedCandidateKey = null;
		state.expandedCandidateKey = null;
				state.selectedShioriSlot = '';
				rerenderCurrentShioriHost();
				return;
			}

			const dayBtn = e.target.closest('[data-shiori-day]');
			if (dayBtn) {
				state.shioriViewMode = 'day';
				state.activeShioriDay = Number(dayBtn.dataset.shioriDay);
				state.selectedCandidateKey = null;
		state.expandedCandidateKey = null;
				state.selectedShioriSlot = '';
				rerenderCurrentShioriHost();
				return;
			}

			const tapCandBtn = e.target.closest('[data-tap-select-candidate]');
			if (tapCandBtn) {
				return;
			}

			const rmItemBtn = e.target.closest('[data-remove-shiori-item]');
			if (rmItemBtn && state.activeShiori) {
				const idx = Number(rmItemBtn.dataset.removeShioriItem);
				const removed = state.activeShiori.items[idx];
				if (isProtectedLiveScheduleItem(removed)) return;
				if (removed && Number(removed.spot_id) > 0 && (removed.item_type === 'candidate' || !removed.custom_time)) {
					markCandidateDismissedForPlan(state.activeShiori.share_code, Number(removed.spot_id));
				}
				state.activeShiori.items.splice(idx, 1);
				schedulePersistActiveShiori();
				return;
			}

			const rmPrivBtn = e.target.closest('[data-remove-private-spot]');
			if (rmPrivBtn && state.activeShiori && state.activeShiori.extra && Array.isArray(state.activeShiori.extra.private_spots)) {
				const pIdx = Number(rmPrivBtn.dataset.removePrivateSpot);
				state.activeShiori.extra.private_spots.splice(pIdx, 1);
				schedulePersistActiveShiori();
				return;
			}

			const matrixCell = e.target.closest('[data-matrix-day][data-matrix-hour]');
			if (matrixCell && state.activeShiori && isShioriOwner(state.activeShiori) && !e.target.closest('button') && !e.target.closest('a')) {
				const dayNum = Number(matrixCell.dataset.matrixDay);
				const hour = matrixCell.dataset.matrixHour;
				state.activeShioriDay = dayNum;
				openSpotModal({
					mode: 'shiori_scheduled',
					targetHour: hour,
					modalTitle: `${formatPlanDayLabel(state.activeShiori, dayNum)} ${hour} の予定追加`,
					venueId: state.activeShiori.venue_id
				});
				return;
			}

			const calRow = e.target.closest('[data-cal-hour]');
			if (calRow && state.activeShiori && isShioriOwner(state.activeShiori) && !e.target.closest('.ym-cal-inline-detail') && !e.target.closest('button') && !e.target.closest('a') && !e.target.closest('textarea') && !e.target.closest('select') && !e.target.closest('input')) {
				const hour = calRow.dataset.calHour;
				if (!e.target.closest('.ym-cal-event-card')) {
					state.selectedShioriSlot = (state.selectedShioriSlot === hour) ? '' : hour;
					rerenderCurrentShioriHost();
				}
			}
		}

		function handlePanelChangeEvent(e) {
			if (e.target.id === 'ym-filter-q-status') {
				state.questionStatusFilter = e.target.value || 'all';
				renderActivePanel();
			} else if (e.target.id === 'ym-mp-filter-q-status') {
				state.mypageQuestionStatusFilter = e.target.value || 'all';
				state.mypageExpandedKey = '';
				renderMypageView();
			} else if (e.target.id === 'ym-sort-questions') {
				state.sortBy.questions = e.target.value;
				renderActivePanel();
			} else if (e.target.id === 'ym-sort-spots') {
				state.sortBy.spots = e.target.value;
				renderActivePanel();
			} else if (e.target.id === 'ym-sort-plans') {
				state.sortBy.plans = e.target.value;
				renderActivePanel();
			} else if (e.target.id === 'ym-sort-my-plans') {
				state.sortBy.myPlans = e.target.value;
				renderActivePanel();
			} else if (e.target.dataset && e.target.dataset.quickAddStart !== undefined) {
				const box = e.target.closest('.ym-slot-quick-add');
				const endSel = box ? box.querySelector('[data-quick-add-end]') : null;
				if (endSel) {
					const startM = timeToMinutes(e.target.value);
					const endM = timeToMinutes(endSel.value);
					if (endM <= startM) {
						endSel.value = computeEndTime(e.target.value, 15);
					}
				}
			} else if (e.target.dataset && e.target.dataset.slotStartIdx !== undefined && state.activeShiori) {
				const idx = Number(e.target.dataset.slotStartIdx);
				const item = state.activeShiori.items[idx];
				if (item) {
					const oldStartM = timeToMinutes(item.custom_time);
					const oldEndM = timeToMinutes(item.end_time);
					const newStartM = timeToMinutes(e.target.value);
					const dur = Number(item.duration_minutes || 15);
					item.custom_time = e.target.value;
					if (oldEndM > newStartM && oldStartM >= 0) {
						item.duration_minutes = Math.max(15, Math.round((oldEndM - newStartM) / 15) * 15);
					} else {
						item.end_time = computeEndTime(item.custom_time, dur);
						item.duration_minutes = dur;
					}
					state.selectedShioriSlot = floorToZoomStep(item.custom_time, state.shioriZoom);
					schedulePersistActiveShiori();
				}
			} else if (e.target.dataset && e.target.dataset.slotEndIdx !== undefined && state.activeShiori) {
				const idx = Number(e.target.dataset.slotEndIdx);
				const item = state.activeShiori.items[idx];
				if (item) {
					const startM = timeToMinutes(item.custom_time);
					let endM = timeToMinutes(e.target.value);
					if (endM <= startM) {
						endM = Math.min(24 * 60 + 45, startM + 15);
					}
					const diff = Math.max(15, endM - startM);
					item.duration_minutes = Math.round(diff / 15) * 15;
					item.end_time = computeEndTime(item.custom_time, item.duration_minutes);
					schedulePersistActiveShiori();
				}
			} else if (e.target.dataset && e.target.dataset.slotMemoIdx !== undefined && state.activeShiori) {
				const idx = Number(e.target.dataset.slotMemoIdx);
				const item = state.activeShiori.items[idx];
				if (item) {
					item.memo = e.target.value.trim();
					schedulePersistActiveShiori();
				}
			}
		}

		function handlePanelInputEvent(e) {
			if (e.target.dataset && e.target.dataset.slotMemoIdx !== undefined && state.activeShiori) {
				const idx = Number(e.target.dataset.slotMemoIdx);
				const item = state.activeShiori.items[idx];
				if (item) {
					item.memo = e.target.value;
					markActiveShioriDirty();
				}
			}
		}

		panelEl.addEventListener('click', e => handlePanelClickEvent(panelEl, e));
		panelEl.addEventListener('change', handlePanelChangeEvent);
		panelEl.addEventListener('input', handlePanelInputEvent);

		document.getElementById('ym-active-shiori-dock-wrap').addEventListener('click', e => {
			if (e.target.id === 'ym-return-shiori-btn') {
				state.activeTab = 'plans';
				syncTabButtons();
				renderActivePanel();
				renderActiveShioriDock();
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
			if (!validatePostLegalConsent(e.target)) return;
			const q = getQuestionById(state.helperQuestionId);
			if (!q) return;

			const primaryCat = state.helperLockedCategory || (() => {
				const btn = document.querySelector('#ym-helper-cat-grid .ym-push-btn.selected');
				return btn ? btn.dataset.val : 'ramen';
			})();

			const tags = Array.from(document.querySelectorAll('#ym-helper-tags-grid .ym-push-btn.selected')).map(b => b.dataset.tag);
			const categories = [primaryCat];
			if (state.helperLocalFoodSelected && primaryCat !== 'local_food') {
				categories.push('local_food');
				tags.push('名物・ご当地');
			}

			const budget = document.getElementById('ym-helper-budget').value;
			const typedName = document.getElementById('ym-helper-place-search').value.trim();
			const placeName = typedName || (state.helperSelectedPlace ? state.helperSelectedPlace.place_name : '');
			if (!placeName || !state.helperSelectedPlace) {
				showToast('地図・候補チップ・検索候補からお店を選択してください', true);
				return;
			}

			const selRating = Number(state.helperSelectedPlace.rating || 0);
			const selRatingCount = Number(state.helperSelectedPlace.user_rating_count || 0);
			const selWeekdays = Array.isArray(state.helperSelectedPlace.weekday_descriptions)
				? state.helperSelectedPlace.weekday_descriptions
				: [];

			const submitBtn = e.target.querySelector('button[type="submit"]');
			await withSubmitLock(submitBtn, async () => {
				try {
					const hpVal = e.target.querySelector('[name="website"]').value;
					const res = await apiFetch('/spots', {
						method: 'POST',
						body: JSON.stringify({
							website: hpVal,
							existing_spot_id: state.helperSelectedPlace.existing_spot_id || 0,
							venue_id: q.venue_id,
							question_id: q.id,
							spot_type: 'local_rec',
							category: primaryCat,
							categories,
							time_slot: q.time_slot || 'anytime',
							place_name: placeName,
							address: state.helperSelectedPlace.address || '',
							business_hours: document.getElementById('ym-helper-hours').value.trim(),
							google_place_id: state.helperSelectedPlace.google_place_id || '',
							lat: state.helperSelectedPlace.lat || 0,
							lng: state.helperSelectedPlace.lng || 0,
							comment: document.getElementById('ym-helper-comment').value.trim(),
							nickname: document.getElementById('ym-helper-nickname').value.trim(),
							tags,
							extra: Object.assign(
								{},
								budget ? { budget } : {},
								selRating ? { rating: selRating, user_rating_count: selRatingCount } : {},
								selWeekdays.length ? { weekday_descriptions: selWeekdays } : {}
							)
						})
					});
					applyPayload(res.payload);
					document.getElementById('ym-helper-modal').classList.remove('open');
					state.expandedQuestionId = q.id;
					await refreshMainMapPins();
					renderActivePanel();
					showToast('回答を投稿しました！');
					maybeShowGuestSignupNudge();
				} catch (err) {
					showToast(err.message, true);
				}
			});
		});

		let reportPreviewObjectUrl = '';
		function resetReportModalExtras() {
			const countEl = document.getElementById('ym-report-comment-count');
			const commentEl = document.getElementById('ym-report-comment');
			if (countEl) {
				const len = commentEl ? commentEl.value.length : 0;
				countEl.textContent = `${len} / 140`;
			}
			const rFile = document.getElementById('ym-report-image-file');
			if (rFile) rFile.value = '';
			if (reportPreviewObjectUrl) {
				URL.revokeObjectURL(reportPreviewObjectUrl);
				reportPreviewObjectUrl = '';
			}
			const wrap = document.getElementById('ym-report-image-preview-wrap');
			const img = document.getElementById('ym-report-image-preview-img');
			if (img) img.removeAttribute('src');
			if (wrap) wrap.hidden = true;
		}

		const reportCommentEl = document.getElementById('ym-report-comment');
		if (reportCommentEl) {
			reportCommentEl.addEventListener('input', () => {
				const countEl = document.getElementById('ym-report-comment-count');
				if (countEl) countEl.textContent = `${reportCommentEl.value.length} / 140`;
			});
		}

		const reportFileEl = document.getElementById('ym-report-image-file');
		if (reportFileEl) {
			reportFileEl.addEventListener('change', () => {
				if (reportPreviewObjectUrl) {
					URL.revokeObjectURL(reportPreviewObjectUrl);
					reportPreviewObjectUrl = '';
				}
				const file = reportFileEl.files && reportFileEl.files[0];
				const wrap = document.getElementById('ym-report-image-preview-wrap');
				const img = document.getElementById('ym-report-image-preview-img');
				if (!file || !wrap || !img) {
					if (wrap) wrap.hidden = true;
					return;
				}
				reportPreviewObjectUrl = URL.createObjectURL(file);
				img.src = reportPreviewObjectUrl;
				wrap.hidden = false;
			});
		}

		const reportClearImgBtn = document.getElementById('ym-report-image-clear-btn');
		if (reportClearImgBtn) {
			reportClearImgBtn.addEventListener('click', () => {
				const rFile = document.getElementById('ym-report-image-file');
				if (rFile) rFile.value = '';
				if (reportPreviewObjectUrl) {
					URL.revokeObjectURL(reportPreviewObjectUrl);
					reportPreviewObjectUrl = '';
				}
				const wrap = document.getElementById('ym-report-image-preview-wrap');
				const img = document.getElementById('ym-report-image-preview-img');
				if (img) img.removeAttribute('src');
				if (wrap) wrap.hidden = true;
			});
		}

		document.getElementById('ym-report-form').addEventListener('submit', async e => {
			e.preventDefault();
			if (!validatePostLegalConsent(e.target)) return;
			const spotId = Number(document.getElementById('ym-report-spot-id').value || 0);
			const questionId = Number(document.getElementById('ym-report-question-id').value || 0);
			const comment = document.getElementById('ym-report-comment').value.trim();
			const shareX = document.getElementById('ym-report-share-x').checked;
			if (!spotId) return;
			if (containsUrlText(comment)) {
				showToast('追記レポにURLは含められません', true);
				return;
			}
			const submitBtn = e.target.querySelector('button[type="submit"]');
			await withSubmitLock(submitBtn, async () => {
				try {
					let imageUrl = '';
					const fileInput = document.getElementById('ym-report-image-file');
					if (fileInput && fileInput.files && fileInput.files[0]) {
						imageUrl = await uploadImageFile(fileInput.files[0]);
					}
					const hpVal = e.target.querySelector('[name="website"]').value;
					const res = await apiFetch(`/spots/${spotId}/reports`, {
						method: 'POST',
						body: JSON.stringify({
							website: hpVal,
							question_id: questionId,
							comment,
							image_url: imageUrl,
							nickname: document.getElementById('ym-report-nickname').value.trim()
						})
					});
					applyPayload(res.payload);
					if (res.mypage) state.mypageData = res.mypage;
					state.reportedSpotIds.add(Number(spotId));
					saveReportedSpotIds();
					document.getElementById('ym-report-modal').classList.remove('open');
					resetReportModalExtras();
					renderActivePanel();
					if (state.selectedPin && state.selectedPin.type === 'spot' && Number(state.selectedPin.id) === spotId) {
						const freshSpot = getSpotById(spotId);
						if (freshSpot) showMainSpotDrawer(freshSpot);
					}
					showToast('レポを追記しました！');

					if (shareX) {
						const sp = getSpotById(spotId);
						const xText = `${sp ? sp.place_name + ' ' : ''}${comment}\n${window.location.origin}${window.location.pathname}\n${ymConfig.hashtag}`;
						window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}`, '_blank', 'noopener');
					}
					maybeShowGuestSignupNudge();
				} catch (err) {
					showToast(err.message, true);
				}
			});
		});

		document.getElementById('ym-question-form').addEventListener('submit', async e => {
			e.preventDefault();
			if (!validatePostLegalConsent(e.target)) return;
			const catRadio = document.querySelector('#ym-q-cat-grid input[name="ym-q-cat"]:checked');
			const pickedMain = catRadio ? String(catRadio.value || '') : '';
			const isLocalOn = Boolean(document.getElementById('ym-q-local-food') && document.getElementById('ym-q-local-food').checked);
			const finalCategory = (pickedMain === '' && isLocalOn) ? 'local_food' : (pickedMain || 'other');
			const alsoLocalFood = Boolean(pickedMain !== '' && isLocalOn);
			const timeSel = document.getElementById('ym-q-time');
			const submitBtn = e.target.querySelector('button[type="submit"]');
			const qVenueId = Number(document.getElementById('ym-q-venue').value || 0);
			const qTitle = document.getElementById('ym-q-title').value.trim();
			await withSubmitLock(submitBtn, async () => {
				try {
					const hpVal = e.target.querySelector('[name="website"]').value;
					const res = await apiFetch('/questions', {
						method: 'POST',
						body: JSON.stringify({
							website: hpVal,
							venue_id: qVenueId,
							category: finalCategory,
							also_local_food: alsoLocalFood,
							time_slot: timeSel ? timeSel.value : 'before_live',
							party_size: document.getElementById('ym-q-party').value,
							transport: document.getElementById('ym-q-transport').value,
							title: qTitle,
							body: document.getElementById('ym-q-body').value.trim(),
							is_urgent: document.getElementById('ym-q-urgent').checked ? 1 : 0,
							nickname: document.getElementById('ym-q-nickname').value.trim(),
							post_anonymous: document.getElementById('ym-q-anonymous').checked ? 1 : 0
						})
					});
					if (res && res.question_id) {
						recordGuestQuestionId(res.question_id);
						if (state.mypageData && Array.isArray(state.mypageData.questions) && !state.mypageData.questions.some(mq => Number(mq.id) === Number(res.question_id))) {
							state.mypageData.questions.push({
								id: Number(res.question_id),
								venue_id: qVenueId,
								title: qTitle,
								is_closed: 0
							});
						}
					}
					applyPayload(res.payload);
					document.getElementById('ym-question-modal').classList.remove('open');
					e.target.reset();
					state.activeTab = 'questions';
					syncTabButtons();
					renderActivePanel();
					showToast('お助け募集を投稿しました！');
					maybeShowGuestSignupNudge();
				} catch (err) {
					handlePostSubmitError(err, submitBtn);
				}
			});
		});

		document.getElementById('ym-shiori-title').addEventListener('input', e => {
			e.target.dataset.autoTitle = '0';
		});
		document.getElementById('ym-shiori-venue').addEventListener('change', syncShioriDefaultDateFromVenue);
		const liveChipsContainer = document.getElementById('ym-shiori-live-dates-chips');
		if (liveChipsContainer) {
			liveChipsContainer.addEventListener('click', e => {
				const allBtn = e.target.closest('[data-live-date-all]');
				if (allBtn) {
					const dateChips = Array.from(liveChipsContainer.querySelectorAll('[data-live-date]'));
					dateChips.forEach(c => {
						c.classList.add('selected');
						c.setAttribute('aria-pressed', 'true');
					});
					allBtn.classList.add('selected');
					syncShioriDatesFromLiveChips(true);
					return;
				}
				const chip = e.target.closest('[data-live-date]');
				if (!chip) return;
				const dateChips = Array.from(liveChipsContainer.querySelectorAll('[data-live-date]'));
				const selectedCount = dateChips.filter(c => c.classList.contains('selected')).length;
				if (chip.classList.contains('selected') && selectedCount <= 1) {
					return; // 最低1日は選択状態を維持
				}
				chip.classList.toggle('selected');
				chip.setAttribute('aria-pressed', chip.classList.contains('selected') ? 'true' : 'false');
				const allBtnEl = liveChipsContainer.querySelector('[data-live-date-all]');
				if (allBtnEl) {
					const allSelected = dateChips.every(c => c.classList.contains('selected'));
					allBtnEl.classList.toggle('selected', allSelected);
				}
				syncShioriDatesFromLiveChips(true);
			});
		}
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
			const addedSpotIds = new Set();
			if (state.pendingCandidateSpotId > 0) {
				initialItems.push({
					item_type: 'spot',
					status: 'candidate',
					spot_id: state.pendingCandidateSpotId,
					day_number: 1,
					custom_time: '',
					end_time: '',
					duration_minutes: 60,
					custom_title: '',
					memo: ''
				});
				addedSpotIds.add(Number(state.pendingCandidateSpotId));
				state.pendingCandidateSpotId = 0;
			}
			// しおり未作成時にキープ済み（行きたいリスト）の同会場のお店を候補へ自動追加
			state.wishlistSpotIds.forEach(sid => {
				if (addedSpotIds.has(Number(sid))) return;
				const sp = getSpotById(sid);
				if (!sp) return;
				if (Number(venueId) > 0 && Number(sp.venue_id) !== Number(venueId)) return;
				initialItems.push({
					item_type: 'spot',
					status: 'candidate',
					spot_id: Number(sid),
					day_number: 1,
					custom_time: '',
					end_time: '',
					duration_minutes: 0,
					custom_title: '',
					memo: ''
				});
				addedSpotIds.add(Number(sid));
			});

			// 選択された参加公演日（live_dates）を確定し、各ライブ日に公式予定（開場・開演・グッズ受け取り）を配置
			const targetVenue = getVenueById(venueId);
			let selectedLiveDates = getSelectedCreateLiveDates();
			if (!selectedLiveDates.length && targetVenue && Array.isArray(targetVenue.event_dates) && startDate) {
				const baseD = new Date(startDate + 'T00:00:00');
				if (!isNaN(baseD.getTime())) {
					for (let dIdx = 0; dIdx < daysCount; dIdx++) {
						const cur = new Date(baseD.getTime() + dIdx * 86400000);
						const dateIso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
						if (targetVenue.event_dates.includes(dateIso)) {
							selectedLiveDates.push(dateIso);
						}
					}
				}
			}
			if (targetVenue && selectedLiveDates.length && startDate) {
				const baseDate = new Date(startDate + 'T00:00:00');
				if (!isNaN(baseDate.getTime())) {
					for (let dIdx = 0; dIdx < daysCount; dIdx++) {
						const cur = new Date(baseDate.getTime() + dIdx * 86400000);
						const yyyy = cur.getFullYear();
						const mm = String(cur.getMonth() + 1).padStart(2, '0');
						const dd = String(cur.getDate()).padStart(2, '0');
						const dateIso = `${yyyy}-${mm}-${dd}`;
						if (selectedLiveDates.includes(dateIso)) {
							const dayNum = dIdx + 1;
							const liveDayLabel = formatDateShortWithWeekday(dateIso);
							initialItems.push({
								item_type: 'goods',
								status: 'candidate',
								spot_id: 0,
								day_number: dayNum,
								custom_time: '',
								end_time: '',
								duration_minutes: 15,
								custom_title: 'グッズ受け取り',
								memo: ''
							});
							initialItems.push({
								item_type: 'custom',
								spot_id: 0,
								day_number: dayNum,
								custom_time: targetVenue.open_time || '17:00',
								end_time: computeEndTime(targetVenue.open_time || '17:00', 60),
								duration_minutes: 60,
								custom_title: `${getVenueTitle(targetVenue)} 開場`,
								memo: ''
							});
							initialItems.push({
								item_type: 'custom',
								spot_id: 0,
								day_number: dayNum,
								custom_time: targetVenue.start_time || '18:00',
								end_time: computeEndTime(targetVenue.start_time || '18:00', 120),
								duration_minutes: 120,
								custom_title: `${getVenueTitle(targetVenue)} 開演`,
								memo: ''
							});
						}
					}
				}
			}

			const submitBtn = e.target.querySelector('button[type="submit"]');
			if (shioriCreateInFlight) return;
			shioriCreateInFlight = true;
			await withSubmitLock(submitBtn, async () => {
				try {
					const createExtra = selectedLiveDates.length ? { live_dates: selectedLiveDates } : {};
					const res = await apiFetch('/shiori', {
						method: 'POST',
						body: JSON.stringify({
							title,
							venue_id: venueId,
							start_date: startDate,
							days_count: daysCount,
							is_public: (state.auth && state.auth.token) ? 0 : 1,
							extra: createExtra,
							items: initialItems
						})
					});
					if (res && res.plan) {
						applyPayload(res.payload);
						recordGuestShioriCode(res.plan.share_code);
						upsertMyPlanInState(res.plan);
						state.activeShiori = res.plan;
						const initView = resolveInitialShioriView(res.plan, 'day', true);
						state.activeShioriDay = initView.dayNum;
						state.shioriViewMode = initView.viewMode;
						state.shioriMode = 'edit';
						state.plansSubTab = 'mine';
						state.shioriSaveState = '変更は自動で保存されます';
						state.activeTab = 'plans';
						localStorage.setItem(STORAGE_KEYS.activeShioriCode, res.plan.share_code);
						document.getElementById('ym-create-shiori-modal').classList.remove('open');
						const planVid = Number(res.plan.venue_id || 0);
						if (planVid > 0 && Number(state.selectedVenueId) !== planVid) {
							state.selectedVenueId = planVid;
							const venueSelect = document.getElementById('ym-venue-select');
							if (venueSelect) venueSelect.value = String(planVid);
							const planVenue = getVenueById(planVid);
							if (state.mainMap && planVenue && planVenue.lat && planVenue.lng) {
								state.mainMap.panTo({ lat: Number(planVenue.lat), lng: Number(planVenue.lng) });
								state.mainMap.setZoom(14);
							}
							await refreshMainMapPins();
						}
						syncTabButtons();
						renderActivePanel();
						renderActiveShioriDock();
						showToast('しおりを作成しました');
					}
				} catch (err) {
					showToast(err.message, true);
				} finally {
					shioriCreateInFlight = false;
				}
			});
		});

		document.getElementById('ym-spot-form').addEventListener('submit', async e => {
			e.preventDefault();
			if (!validatePostLegalConsent(e.target)) return;
			const mode = document.getElementById('ym-spot-mode').value;
			const targetHour = document.getElementById('ym-spot-target-hour').value;
			const venueId = Number(document.getElementById('ym-spot-venue').value || 0);
			const catRadio = document.querySelector('#ym-spot-cat-grid input[name="ym-spot-cat"]:checked');
			const spotLocalOn = Boolean(document.getElementById('ym-spot-local-food') && document.getElementById('ym-spot-local-food').checked);
			const catVal = catRadio ? catRadio.value : 'ramen';
			const name = document.getElementById('ym-spot-name').value.trim();
			const comment = document.getElementById('ym-spot-comment').value.trim();

			// 配置済み予定のインライン編集からの地点変更モード
			if (mode === 'shiori_edit_place' && state.activeShiori && Number.isInteger(state.editingItemMapIdx)) {
				const idx = state.editingItemMapIdx;
				state.editingItemMapIdx = null;
				const item = state.activeShiori.items && state.activeShiori.items[idx];
				const selectedName = (state.spotSelectedPlace && state.spotSelectedPlace.place_name) || name;
				if (!item || !selectedName) {
					showToast('場所名を入力するか地図から選択してください', true);
					return;
				}
				const existingSid = state.spotSelectedPlace ? Number(state.spotSelectedPlace.existing_spot_id || 0) : 0;
				if (existingSid > 0) {
					item.spot_id = existingSid;
					item.item_type = 'spot';
					delete item.place;
				} else {
					item.spot_id = 0;
					item.item_type = 'custom';
					item.place = {
						place_name: selectedName,
						address: state.spotSelectedPlace ? (state.spotSelectedPlace.address || '') : '',
						business_hours: state.spotSelectedPlace ? (state.spotSelectedPlace.business_hours || '') : '',
						google_place_id: state.spotSelectedPlace ? (state.spotSelectedPlace.google_place_id || '') : '',
						lat: state.spotSelectedPlace ? Number(state.spotSelectedPlace.lat || 0) : 0,
						lng: state.spotSelectedPlace ? Number(state.spotSelectedPlace.lng || 0) : 0
					};
				}
				document.getElementById('ym-spot-modal').classList.remove('open');
				e.target.reset();
				schedulePersistActiveShiori();
				refreshMainMapPins();
				showToast(`地点を「${selectedName}」に変更しました`);
				return;
			}

			// しおりの空き枠からの地点指定モード：予定は即確定せずドラフトへ地点をセットして元の空き枠フォームへ戻す
			if (mode === 'shiori_scheduled' && state.activeShiori) {
				const selectedName = (state.spotSelectedPlace && state.spotSelectedPlace.place_name) || name;
				if (!selectedName) {
					showToast('場所名を入力するか地図から選択してください', true);
					return;
				}
				const baseDraft = state.pendingSlotAddDraft || {
					slot: targetHour || state.selectedShioriSlot || '12:00',
					title: '',
					start: targetHour || state.selectedShioriSlot || '12:00',
					end: '',
					memo: ''
				};
				baseDraft.selectedPlace = {
					existing_spot_id: state.spotSelectedPlace ? Number(state.spotSelectedPlace.existing_spot_id || 0) : 0,
					place_name: selectedName,
					address: state.spotSelectedPlace ? (state.spotSelectedPlace.address || '') : '',
					business_hours: state.spotSelectedPlace ? (state.spotSelectedPlace.business_hours || '') : '',
					google_place_id: state.spotSelectedPlace ? (state.spotSelectedPlace.google_place_id || '') : '',
					lat: state.spotSelectedPlace ? Number(state.spotSelectedPlace.lat || 0) : 0,
					lng: state.spotSelectedPlace ? Number(state.spotSelectedPlace.lng || 0) : 0
				};
				state.pendingSlotAddDraft = baseDraft;
				state.selectedShioriSlot = baseDraft.slot;
				document.getElementById('ym-spot-modal').classList.remove('open');
				e.target.reset();
				rerenderCurrentShioriHost();
				showToast(`「${selectedName}」を地点にセットしました`);
				return;
			}

			// しおりモード（二重登録バグ解消：時間指定が無くホテル・駅・ロッカー種別の場合は拠点メモのみへ保存、時間指定があればスケジュール枠へ保存）
			if (mode !== 'public_spot' && state.activeShiori) {
				const draft = (mode === 'shiori_scheduled' && state.pendingSlotAddDraft) ? state.pendingSlotAddDraft : null;
				state.pendingSlotAddDraft = null;
				const planTitleEl = document.getElementById('ym-spot-plan-title');
				const planTitle = draft ? draft.title : (planTitleEl ? planTitleEl.value.trim() : '');
				const resolvedTitle = planTitle || name;
				if (!resolvedTitle) {
					showToast('予定内容または場所名を入力してください', true);
					return;
				}
				const isBasePrivateType = ['hotel', 'station', 'locker'].includes(state.spotPrivateType);
				if (isBasePrivateType && !targetHour) {
					state.activeShiori.extra = state.activeShiori.extra || {};
					const pList = Array.isArray(state.activeShiori.extra.private_spots) ? state.activeShiori.extra.private_spots : [];
					pList.push({
						type: state.spotPrivateType,
						name: resolvedTitle || PRIVATE_TYPE_LABELS[state.spotPrivateType],
						lat: state.spotSelectedPlace ? Number(state.spotSelectedPlace.lat || 0) : 0,
						lng: state.spotSelectedPlace ? Number(state.spotSelectedPlace.lng || 0) : 0
					});
					state.activeShiori.extra.private_spots = pList;
				} else {
					state.activeShiori.items = state.activeShiori.items || [];
					const labelPrefix = (isBasePrivateType && resolvedTitle) ? `[${PRIVATE_TYPE_LABELS[state.spotPrivateType].split('（')[0]}] ` : '';
					const effectiveMemo = draft ? draft.memo : comment;
					const combinedMemo = (planTitle && name && planTitle !== name)
						? (effectiveMemo ? `${name} / ${effectiveMemo}` : name)
						: effectiveMemo;
					const effectiveStart = (draft && draft.start) ? draft.start : (targetHour || '');
					const startM = effectiveStart ? timeToMinutes(effectiveStart) : -1;
					const rawEndM = (draft && draft.end) ? timeToMinutes(draft.end) : -1;
					const effectiveDur = (startM >= 0 && rawEndM > startM)
						? Math.max(15, Math.round((rawEndM - startM) / 15) * 15)
						: 60;
					const effectiveEnd = effectiveStart ? computeEndTime(effectiveStart, effectiveDur) : '';
					state.activeShiori.items.push({
						item_type: 'custom',
						status: effectiveStart ? 'scheduled' : 'candidate',
						spot_id: 0,
						day_number: state.activeShioriDay,
						custom_time: effectiveStart,
						end_time: effectiveEnd,
						duration_minutes: effectiveDur,
						custom_title: labelPrefix + resolvedTitle,
						memo: combinedMemo
					});
					if (effectiveStart) state.selectedShioriSlot = '';
				}
				document.getElementById('ym-spot-modal').classList.remove('open');
				e.target.reset();
				if (state.spotPrivateType === 'hotel') {
					markActiveShioriDirty();
					await persistActiveShioriImmediate();
				} else {
					schedulePersistActiveShiori();
				}
				showToast('しおりへ追加しました');
				return;
			}

			if (!state.spotSelectedPlace || (!state.spotSelectedPlace.google_place_id && (!state.spotSelectedPlace.lat || !state.spotSelectedPlace.lng))) {
				showToast('地図タップまたは検索候補から実在する店舗を選択してください', true);
				return;
			}

			const selRating = Number(state.spotSelectedPlace.rating || 0);
			const selRatingCount = Number(state.spotSelectedPlace.user_rating_count || 0);
			const selWeekdays = Array.isArray(state.spotSelectedPlace.weekday_descriptions)
				? state.spotSelectedPlace.weekday_descriptions
				: [];

			const submitBtn = e.target.querySelector('button[type="submit"]');
			await withSubmitLock(submitBtn, async () => {
				try {
					let imageUrl = '';
					const fileInput = document.getElementById('ym-spot-image-file');
					if (fileInput && fileInput.files && fileInput.files[0]) {
						imageUrl = await uploadImageFile(fileInput.files[0]);
					}
					const hpVal = e.target.querySelector('[name="website"]').value;
					const res = await apiFetch('/spots', {
						method: 'POST',
						body: JSON.stringify({
							website: hpVal,
							venue_id: venueId,
							category: catVal,
							place_name: state.spotSelectedPlace.place_name || name,
							address: state.spotSelectedPlace.address || '',
							business_hours: state.spotSelectedPlace.business_hours || '',
							google_place_id: state.spotSelectedPlace.google_place_id || '',
							lat: state.spotSelectedPlace.lat || 0,
							lng: state.spotSelectedPlace.lng || 0,
							comment: comment || 'おすすめスポット',
							image_url: imageUrl,
							extra: Object.assign(
								{},
								spotLocalOn ? { also_local_food: true } : {},
								selRating ? { rating: selRating, user_rating_count: selRatingCount } : {},
								selWeekdays.length ? { weekday_descriptions: selWeekdays } : {}
							)
						})
					});
					applyPayload(res.payload);
					state.spotSelectedPlace = null;
					document.getElementById('ym-spot-modal').classList.remove('open');
					e.target.reset();
					await refreshMainMapPins();
					renderActivePanel();
					showToast('スポットを登録しました！');
					maybeShowGuestSignupNudge();
				} catch (err) {
					showToast(err.message, true);
				}
			});
		});
	}

	async function shareSpot(spotId) {
		const s = getSpotById(Number(spotId));
		if (!s) return;
		const v = getVenueById(s.venue_id);
		const venueTitle = v ? getVenueTitle(v) : '';
		const shareUrl = `${window.location.origin}${window.location.pathname}?picks=${s.id}`;
		const title = s.place_name || '寄り道スポット';
		const text = venueTitle ? `${title}（${venueTitle}周辺）` : title;
		if (navigator.share) {
			try {
				await navigator.share({ title, text, url: shareUrl });
			} catch (err) {
				if (err && err.name === 'AbortError') return;
				try {
					await navigator.clipboard.writeText(`${text}\n${shareUrl}`);
					showToast('共有リンクをコピーしました');
				} catch (copyErr) {
					showToast('共有できませんでした', true);
				}
			}
		} else {
			try {
				await navigator.clipboard.writeText(`${text}\n${shareUrl}`);
				showToast('共有リンクをコピーしました');
			} catch (copyErr) {
				showToast('コピーに失敗しました', true);
			}
		}
	}

	function syncSpotActionButtonsUi(spotId) {
		const sid = Number(spotId);
		if (!sid) return;
		const sp = getSpotById(sid);
		const isLiked = state.likedSpotIds.has(sid);
		const isBookmarked = isSpotBookmarkedOrInShiori(sid);
		const likesCount = sp ? (sp.likes_count || 0) : 0;

		document.querySelectorAll(`[data-like-spot="${sid}"]`).forEach(btn => {
			btn.classList.toggle('is-active', isLiked);
			const countSpan = btn.querySelector('span');
			const svgHtml = isLiked ? HEART_FILLED_SVG : HEART_OUTLINE_SVG;
			btn.innerHTML = countSpan ? `${svgHtml} <span>${likesCount}</span>` : svgHtml;
		});

		document.querySelectorAll(`[data-toggle-bookmark-spot="${sid}"]`).forEach(btn => {
			btn.classList.toggle('is-active', isBookmarked);
			btn.setAttribute('aria-pressed', isBookmarked ? 'true' : 'false');
			btn.innerHTML = isBookmarked ? BOOKMARK_FILLED_SVG : BOOKMARK_OUTLINE_SVG;
		});
	}

	function syncAllSpotActionButtonsUi() {
		const seen = new Set();
		document.querySelectorAll('[data-like-spot], [data-toggle-bookmark-spot]').forEach(btn => {
			const sid = Number(btn.dataset.likeSpot || btn.dataset.toggleBookmarkSpot || 0);
			if (sid > 0 && !seen.has(sid)) {
				seen.add(sid);
				syncSpotActionButtonsUi(sid);
			}
		});
	}

	function syncShioriLikeButtonsUi(plan) {
		if (!plan || !plan.share_code) return;
		const pid = Number(plan.id || 0);
		const isLiked = pid > 0 && state.likedPlanIds.has(pid);
		const likesCount = plan.likes_count || 0;
		const svgHtml = isLiked ? HEART_FILLED_SVG : HEART_OUTLINE_SVG;

		document.querySelectorAll('[data-like-shiori-code]').forEach(btn => {
			if (btn.dataset.likeShioriCode !== String(plan.share_code)) return;
			btn.classList.toggle('is-active', isLiked);
			const nextLabel = isLiked ? 'いいねを解除' : 'いいね';
			btn.setAttribute('aria-pressed', isLiked ? 'true' : 'false');
			btn.setAttribute('aria-label', nextLabel);
			btn.setAttribute('title', nextLabel);
			btn.innerHTML = likesCount > 0 ? `${svgHtml}<span class="ym-plan-like-count">${likesCount}</span>` : svgHtml;
		});

		if (pid > 0) {
			document.querySelectorAll(`[data-plan-like-badge="${pid}"]`).forEach(badge => {
				badge.innerHTML = `${svgHtml} ${likesCount}`;
			});
		}
	}

	async function handleLikeSpot(sid) {
		if (!state.auth || !state.auth.token) {
			showToast('「いいね」を押すにはログインまたは登録が必要です');
			openAuthModal('signup');
			return;
		}
		try {
			const res = await apiFetch(`/spots/${sid}/like`, { method: 'POST', body: JSON.stringify({}) });
			const sp = getSpotById(sid);
			if (sp && res) sp.likes_count = res.likes_count;
			if (res && res.liked) {
				state.likedSpotIds.add(Number(sid));
			} else {
				state.likedSpotIds.delete(Number(sid));
			}
			syncSpotActionButtonsUi(sid);
			showToast(res && res.liked ? '「いいね」しました' : '「いいね」を解除しました');
		} catch (err) {
			showToast(err.message, true);
		}
	}

	async function openShioriByCode(code, defaultView = 'matrix', initialMode = 'view') {
		try {
			const targetCode = String(code || '').trim();
			if (!targetCode) return;
			if (state.activeShiori && String(state.activeShiori.share_code || '') === targetCode && (shioriSaveTimer || shioriSaveInFlight)) {
				clearTimeout(shioriSaveTimer);
				shioriSaveTimer = null;
				await persistActiveShioriImmediate();
			} else if (shioriSaveInFlight && shioriSavePromise) {
				await shioriSavePromise;
			}
			if (pendingBookmarkOps.size > 0) {
				await Promise.allSettled(Array.from(pendingBookmarkOps.values()));
			}
			const res = await apiFetch(`/shiori/${encodeURIComponent(targetCode)}`, { method: 'GET' });
			if (res && res.plan) {
				state.activeShiori = res.plan;
				const isEditMode = initialMode === 'edit';
				const initView = resolveInitialShioriView(res.plan, defaultView, isEditMode);
				state.activeShioriDay = initView.dayNum;
				state.shioriViewMode = initView.viewMode;
				state.shioriMode = isEditMode ? 'edit' : 'view';
				let syncedAdded = 0;
				if (state.shioriMode === 'edit') {
					state.plansSubTab = 'mine';
					state.shioriSaveState = '変更は自動で保存されます';
					syncedAdded = syncWishlistCandidatesIntoPlan(state.activeShiori);
				}
				upsertMyPlanInState(state.activeShiori);
				state.selectedShioriSlot = '';
				state.selectedCandidateKey = null;
				state.expandedCandidateKey = null;
				// 一覧の「地図に反映」プレビュー状態を解除し、開いたしおり専用のピン描画へ確実に切り替える
				state.mapPreviewPlanId = 0;
				state.activeTab = 'plans';
				localStorage.setItem(STORAGE_KEYS.activeShioriCode, targetCode);
				syncTabButtons();
				if (syncedAdded > 0) {
					schedulePersistActiveShiori();
				} else {
					renderActivePanel();
				}
				renderActiveShioriDock();
				await refreshMainMapPins();
			}
		} catch (err) {
			showToast(err.message, true);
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
