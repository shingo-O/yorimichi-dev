document.addEventListener('DOMContentLoaded', () => {
	const rootEl = document.getElementById('ym-app');
	if (!rootEl || typeof ymConfig === 'undefined') {
		return;
	}

	const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

	const CATEGORIES = {
		ramen: { label: 'ラーメン・麺類', short: 'ラーメン', icon: '🍜', kw: 'ラーメン 麺' },
		meibutsu: { label: '名物・ご当地', short: '名物', icon: '🍱', kw: '名物 郷土料理' },
		cafe: { label: '喫茶・カフェ', short: 'カフェ', icon: '☕', kw: '喫茶店 カフェ' },
		food: { label: 'ご飯・居酒屋', short: 'ご飯・夜', icon: '🍽️', kw: '食堂 レストラン 居酒屋' },
		sightseeing: { label: '観光・暇つぶし', short: '観光', icon: '⛩️', kw: '観光 神社 公園' },
		other: { label: 'その他', short: 'その他', icon: '・', kw: '' }
	};

	const TIME_SLOTS = {
		before_live: { label: '開演前（昼〜夕方）', short: '開演前', startHour: 11, endHour: 17 },
		after_live: { label: '終演後（夜）', short: '終演後', startHour: 20, endHour: 23 },
		next_day: { label: '翌日・観光', short: '翌日・観光', startHour: 10, endHour: 16 },
		anytime: { label: 'いつでも', short: 'いつでも', startHour: 12, endHour: 14 }
	};

	const HELP_TAGS = {
		power: '🔌 充電・電源あり',
		sit: '🪑 座って時間つぶせる',
		fast: '⚡ 回転早い・サクッと',
		station: '🧳 駅近・荷物OK'
	};

	const SPOT_TYPES = {
		yorimichi: { label: '今回の寄り道', badge: 'ym-badge-yorimichi' },
		past_best: { label: '過去遠征の推し店', badge: 'ym-badge-past' },
		local_rec: { label: '地元民のおすすめ', badge: 'ym-badge-local' }
	};

	const state = {
		venues: [],
		spots: [],
		questions: [],
		publicPlans: [],
		blogs: [],
		selectedVenueId: 0,
		filterCategory: 'all',
		filterTimeSlot: 'all',
		activeTab: 'questions',
		focusedSpotId: null,
		pickedSpotIds: loadLocalJson('ym_picked_spots_v2', []),
		activeShioriCode: '',
		activeShioriPlan: null,
		userPos: null,
		// フォーム一時状態
		selectedSpotType: 'yorimichi',
		selectedFormCat: '',
		selectedFormTime: 'before_live',
		selectedPlace: null,
		answeringQuestionId: 0,
		activeDetailSpotId: null,
		editingShioriPlan: null,
		// Google Maps インスタンス
		googleMap: null,
		markers: [],
		spotMarkerMap: {},
		infoWindow: null,
		miniMap: null,
		miniMarkers: [],
		nearbyCache: {}
	};

	init();

	function init() {
		parseUrlRouting();
		renderShell(rootEl);
		bindEvents();
		updatePickBar();
		loadData();
	}

	function parseUrlRouting() {
		const params = new URLSearchParams(window.location.search);
		const shiori = params.get('shiori');
		const view = params.get('view');
		if (shiori) {
			state.activeShioriCode = shiori;
		} else if (view === 'plans') {
			state.activeTab = 'plans';
		}
	}

	async function loadData() {
		try {
			const res = await fetch(`${ymConfig.restUrl}data`);
			const data = await res.json();
			state.venues = data.venues || [];
			state.spots = data.spots || [];
			state.questions = data.questions || [];
			state.publicPlans = data.public_plans || [];
			state.blogs = data.blogs || [];

			populateVenueSelects();
			autoSelectVenueByUrlOrDate();
			initMainMap();

			if (state.activeShioriCode) {
				await loadShioriView(state.activeShioriCode);
			} else {
				syncTabButtons();
				renderCurrentView();
			}
		} catch (e) {
			document.getElementById('ym-panel-content').innerHTML =
				'<p style="text-align:center; padding:24px; color:#64748b;">データの読み込みに失敗しました。</p>';
		}
	}

	function autoSelectVenueByUrlOrDate() {
		const params = new URLSearchParams(window.location.search);
		const urlVenue = parseInt(params.get('venue') || '0', 10);
		if (urlVenue > 0 && state.venues.some(v => v.id === urlVenue)) {
			state.selectedVenueId = urlVenue;
			document.getElementById('ym-venue-select').value = String(urlVenue);
			return;
		}
		if (ymConfig.serverToday) {
			const hit = state.venues.find(v => Array.isArray(v.event_dates) && v.event_dates.includes(ymConfig.serverToday));
			if (hit) {
				state.selectedVenueId = hit.id;
				document.getElementById('ym-venue-select').value = String(hit.id);
			}
		}
	}

	// ==========================================================================
	// 地図初期化・ピン描画（Google Maps API 未設定時は節約モードで待機）
	// ==========================================================================

	function initMainMap() {
		const wrap = document.getElementById('ym-map-wrap');
		const box = document.getElementById('ym-google-map');
		const ready = ymConfig.hasApiKey && typeof google !== 'undefined' && google.maps;

		if (!ready) {
			wrap.classList.add('is-standby');
			box.innerHTML = `
				<div class="ym-map-placeholder">
					<strong>🗺️ 地図API節約テストモード稼働中</strong>（Google Maps APIキー設定後に地図が表示されます。募集・回答・しおり作成・カレンダー連携はすべて動作確認できます）
				</div>
			`;
			return;
		}

		wrap.classList.remove('is-standby');
		state.googleMap = new google.maps.Map(box, {
			center: { lat: 35.6812, lng: 136.7671 },
			zoom: 5,
			mapTypeControl: false,
			streetViewControl: false,
			clickableIcons: false
		});
		state.infoWindow = new google.maps.InfoWindow();

		if (state.selectedVenueId > 0) {
			focusVenueOnMap(state.selectedVenueId);
		}
		refreshMapMarkers();
	}

	function refreshMapMarkers() {
		if (!state.googleMap) {
			return;
		}
		state.markers.forEach(m => m.setMap(null));
		state.markers = [];
		state.spotMarkerMap = {};
		if (state.infoWindow) {
			state.infoWindow.close();
		}

		// しおり専用画面なら「しおりに入っているスポット」だけピン表示
		if (state.activeShioriPlan) {
			const ids = state.activeShioriPlan.items.map(it => it.spot_id);
			const planSpots = state.spots.filter(s => ids.includes(s.id));
			planSpots.forEach(spot => addSpotMarker(spot));
			if (planSpots.length > 0 && planSpots[0].lat) {
				state.googleMap.panTo({ lat: planSpots[0].lat, lng: planSpots[0].lng });
				state.googleMap.setZoom(14);
			}
			return;
		}

		// 通常ホーム画面：会場ピン＋絞り込み済みスポットピン
		state.venues.forEach(v => {
			if (!v.lat || !v.lng) {
				return;
			}
			const m = new google.maps.Marker({
				position: { lat: v.lat, lng: v.lng },
				map: state.googleMap,
				title: v.name,
				label: '⚡'
			});
			m.addListener('click', () => {
				state.infoWindow.setContent(`<strong>⚡ ${escapeHtml(v.name)}</strong><br><small>${escapeHtml(formatVenueDates(v))}</small>`);
				state.infoWindow.open(state.googleMap, m);
			});
			state.markers.push(m);
		});

		getFilteredSpots().forEach(spot => addSpotMarker(spot));
	}

	function addSpotMarker(spot) {
		if (!spot.lat || !spot.lng) {
			return;
		}
		const m = new google.maps.Marker({
			position: { lat: spot.lat, lng: spot.lng },
			map: state.googleMap,
			title: spot.place_name
		});
		m.addListener('click', () => openPinPopup(spot, m));
		state.markers.push(m);
		state.spotMarkerMap[spot.id] = m;
	}

	function openPinPopup(spot, marker) {
		const gmapUrl = buildGmapDirUrl(spot);
		state.infoWindow.setContent(`
			<div style="max-width:220px; font-family:sans-serif; color:#0f172a;">
				<strong style="font-size:13.5px;">${escapeHtml(spot.place_name)}</strong>
				<p style="margin:4px 0 8px; font-size:12px;">${escapeHtml(spot.comment)}</p>
				<div style="display:flex; gap:5px; flex-wrap:wrap;">
					<a href="${gmapUrl}" target="_blank" rel="noopener" style="padding:5px 8px; background:#0f172a; color:#fff; border-radius:5px; font-size:11px; text-decoration:none;">経路 ↗</a>
					<button type="button" onclick="window.ymOpenSpotDetail(${spot.id})" style="padding:5px 8px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:5px; font-size:11px; cursor:pointer;">詳細・レポ</button>
				</div>
			</div>
		`);
		state.infoWindow.open(state.googleMap, marker);
	}

	window.ymOpenSpotDetail = id => openDetailModal(id);

	function focusVenueOnMap(venueId) {
		if (!state.googleMap) {
			return;
		}
		const v = state.venues.find(item => item.id === venueId);
		if (v && v.lat && v.lng) {
			state.googleMap.panTo({ lat: v.lat, lng: v.lng });
			state.googleMap.setZoom(14);
		} else {
			state.googleMap.setCenter({ lat: 35.6812, lng: 136.7671 });
			state.googleMap.setZoom(5);
		}
	}

	// ==========================================================================
	// 会場日程フォーマット（「・」区切り）＆ 会場からの徒歩分数計算
	// ==========================================================================

	function formatVenueDates(venue) {
		const list = Array.isArray(venue.event_dates) ? venue.event_dates : [];
		if (list.length === 0) {
			return venue.dates || '';
		}
		const parsed = list.map(iso => {
			const [y, m, d] = iso.split('-').map(Number);
			return y && m && d ? new Date(y, m - 1, d) : null;
		}).filter(Boolean);

		return parsed.map((dt, idx) => {
			const m = dt.getMonth() + 1;
			const d = dt.getDate();
			const w = WEEKDAYS[dt.getDay()];
			const sameMonth = idx > 0 && (parsed[idx - 1].getMonth() + 1) === m;
			return sameMonth ? `${d}(${w})` : `${m}/${d}(${w})`;
		}).join('・');
	}

	function calcDistanceMeters(lat1, lng1, lat2, lng2) {
		if (!lat1 || !lng1 || !lat2 || !lng2) {
			return null;
		}
		const R = 6371000;
		const toRad = deg => deg * Math.PI / 180;
		const dLat = toRad(lat2 - lat1);
		const dLng = toRad(lng2 - lng1);
		const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
		return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
	}

	function formatWalkFromVenue(spot) {
		const v = state.venues.find(item => item.id === spot.venue_id);
		if (!v) {
			return '';
		}
		const meters = calcDistanceMeters(v.lat, v.lng, spot.lat, spot.lng);
		if (meters === null || meters === 0) {
			return '';
		}
		const mins = Math.max(1, Math.round((meters * 1.25) / 80));
		return `会場から徒歩約${mins}分`;
	}

	function populateVenueSelects() {
		const mainSel = document.getElementById('ym-venue-select');
		const spotSel = document.getElementById('ym-form-venue');
		const askSel = document.getElementById('ym-ask-venue');

		const countMap = {};
		state.spots.forEach(s => {
			countMap[s.venue_id] = (countMap[s.venue_id] || 0) + 1;
		});

		mainSel.innerHTML = `<option value="0">全会場表示 (${state.spots.length}件)</option>`;
		spotSel.innerHTML = '<option value="0">-- 会場を選択してください --</option>';
		askSel.innerHTML = '<option value="0">-- 会場を選択してください --</option>';

		state.venues.forEach(v => {
			const dLabel = formatVenueDates(v);
			const prefix = dLabel ? `${dLabel} ` : '';
			const cnt = countMap[v.id] || 0;
			mainSel.insertAdjacentHTML('beforeend', `<option value="${v.id}">${escapeHtml(`${prefix}${v.name} (${cnt}件)`)}</option>`);
			const optHtml = `<option value="${v.id}">${escapeHtml(`${prefix}${v.name}（${v.prefecture}）`)}</option>`;
			spotSel.insertAdjacentHTML('beforeend', optHtml);
			askSel.insertAdjacentHTML('beforeend', optHtml);
		});
	}

	// ==========================================================================
	// メイン表示切り替え（ホーム3タブ vs しおり専用ページ ?shiori=xxxxx）
	// ==========================================================================

	function syncTabButtons() {
		document.querySelectorAll('.ym-tab-btn').forEach(btn => {
			btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
		});
	}

	function renderCurrentView() {
		const panel = document.getElementById('ym-panel-content');
		if (state.activeShioriPlan) {
			renderShioriPage(panel, state.activeShioriPlan);
			return;
		}
		if (state.activeTab === 'questions') {
			renderQuestionsTab(panel);
		} else if (state.activeTab === 'spots') {
			renderSpotsTab(panel);
		} else {
			renderPlansAndBlogsTab(panel);
		}
	}

	// --------------------------------------------------------------------------
	// タブ①：おせっかい募集掲示板（事前募集 ＋ 当日急募 ＋ 複数人店舗回答）
	// --------------------------------------------------------------------------

	function renderQuestionsTab(container) {
		const list = state.questions.filter(q => {
			const vOk = state.selectedVenueId === 0 || q.venue_id === state.selectedVenueId;
			const cOk = state.filterCategory === 'all' || q.category === state.filterCategory;
			const tOk = state.filterTimeSlot === 'all' || q.time_slot === state.filterTimeSlot || q.time_slot === 'anytime';
			return vOk && cOk && tOk;
		});

		const intro = `
			<div class="ym-card" style="background:#f0f9ff; border-color:#bae6fd;">
				<div style="font-size:13px; font-weight:800; color:#0369a1; margin-bottom:4px;">🙋 遠征民のおせっかい募集掲示板</div>
				<p style="margin:0 0 8px; font-size:12px; color:#334155; line-height:1.5;">
					「福岡で美味しいもつ鍋教えて！」「今現地で入れるカフェ急募！」と質問すると、地元ずとまろがおすすめ店舗を回答して<strong>自動で地図にピンが立ちます</strong>。
				</p>
				<button type="button" id="ym-inline-ask-btn" class="ym-answer-btn">＋ 地元民におせっかいを募集する</button>
			</div>
		`;

		if (list.length === 0) {
			container.innerHTML = intro + '<p style="text-align:center; color:#64748b; padding:24px 0; font-size:13px;">この条件の募集はまだありません。最初の質問を投げてみませんか？</p>';
			return;
		}

		const cardsHtml = list.map(q => {
			const venue = state.venues.find(v => v.id === q.venue_id);
			const cat = CATEGORIES[q.category] || CATEGORIES.other;
			const time = TIME_SLOTS[q.time_slot];
			const answers = state.spots.filter(s => s.question_id === q.id);

			const answersHtml = answers.length === 0
				? '<div class="ym-note-muted">まだ回答店舗がありません。地元の有識者の方、1軒目をおせっかいしませんか？</div>'
				: answers.map(ans => {
					const isPicked = state.pickedSpotIds.includes(ans.id);
					return `
						<div class="ym-answer-row">
							<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
								<strong>📍 ${escapeHtml(ans.place_name)}</strong>
								<button type="button" class="ym-pick-btn ${isPicked ? 'picked' : ''}" data-pick-spot-id="${ans.id}">
									${isPicked ? '★ しおり済' : '☆ しおりへ'}
								</button>
							</div>
							<div style="color:#334155; margin:3px 0;">${escapeHtml(ans.comment)}</div>
							<div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; color:#64748b;">
								<span>回答: ${escapeHtml(ans.nickname)}</span>
								<button type="button" class="ym-gmap-btn" style="padding:2px 7px; font-size:10.5px;" data-detail-spot-id="${ans.id}">詳細・レポ</button>
							</div>
						</div>
					`;
				}).join('');

			return `
				<article class="ym-card ${q.is_urgent ? 'ym-card-urgent' : ''}">
					<div class="ym-card-badges" style="margin-bottom:6px;">
						${q.is_urgent ? '<span class="ym-badge ym-badge-urgent">🚨 当日急募！</span>' : '<span class="ym-badge ym-badge-yorimichi">🙋 事前募集</span>'}
						${venue ? `<span class="ym-badge">${escapeHtml(venue.name)}</span>` : ''}
						<span class="ym-badge">${cat.icon} ${cat.short}</span>
						${time ? `<span class="ym-badge">${time.short}</span>` : ''}
					</div>
					<h3 class="ym-place-name">${escapeHtml(q.title)}</h3>
					<p class="ym-comment">${escapeHtml(q.body)}</p>

					<div class="ym-answers-box">
						<div style="font-size:11px; font-weight:800; color:#0f172a; margin-bottom:4px;">地元ずとまろのおすすめ回答（${answers.length}軒）</div>
						${answersHtml}
					</div>

					<div class="ym-card-footer">
						<span>質問者: ${escapeHtml(q.nickname)}</span>
						<div class="ym-card-actions">
							<a href="${buildQuestionXShareUrl(q)}" target="_blank" rel="noopener" class="ym-gmap-btn">𝕏 で助っ人募集</a>
							<button type="button" class="ym-answer-btn" data-answer-qid="${q.id}" data-answer-vid="${q.venue_id}">＋ お店を回答する</button>
						</div>
					</div>
				</article>
			`;
		}).join('');

		container.innerHTML = intro + cardsHtml;
	}

	function buildQuestionXShareUrl(q) {
		const venue = state.venues.find(v => v.id === q.venue_id);
		const vName = venue ? `【${venue.name}】` : '';
		const tag = q.is_urgent ? '【当日急募】' : '【おせっかい募集】';
		const lines = [
			`${tag}${vName}${q.title}`,
			`「${q.body}」`,
			'知っている地元ずとまろがいたら、マップからお店を教えてもらえると嬉しいです！',
			ymConfig.pageUrl,
			ymConfig.hashtag
		];
		return `https://twitter.com/intent/tweet?text=${encodeURIComponent(lines.join('\n'))}`;
	}

	// --------------------------------------------------------------------------
	// タブ②：みんなの寄り道（全スポット一覧 ＋ 混雑組数バッジ ＋ 徒歩目安）
	// --------------------------------------------------------------------------

	function getFilteredSpots() {
		return state.spots.filter(s => {
			const vOk = state.selectedVenueId === 0 || s.venue_id === state.selectedVenueId;
			const cOk = state.filterCategory === 'all' || s.category === state.filterCategory;
			const tOk = state.filterTimeSlot === 'all' || s.time_slot === state.filterTimeSlot || s.time_slot === 'anytime';
			return vOk && cOk && tOk;
		});
	}

	function renderSpotsTab(container) {
		const list = getFilteredSpots();
		const disclaimer = `
			<div class="ym-note-muted" style="margin-bottom:10px; background:#f8fafc; padding:7px 10px; border-radius:6px; border:1px solid #e2e8f0;">
				※「予定中〇組」は本マップのしおり登録組数をもとにした混雑緩和用の目安であり、実際の混雑や営業状況を保証するものではありません。
			</div>
		`;

		if (list.length === 0) {
			container.innerHTML = disclaimer + '<p style="text-align:center; color:#64748b; padding:24px 0; font-size:13px;">まだスポットが登録されていません。「＋ お店を登録」から1件目を追加できます。</p>';
			return;
		}

		container.innerHTML = disclaimer + list.map(createSpotCardHtml).join('');
	}

	function createSpotCardHtml(spot) {
		const typeMeta = SPOT_TYPES[spot.spot_type] || SPOT_TYPES.yorimichi;
		const cat = CATEGORIES[spot.category] || CATEGORIES.other;
		const time = TIME_SLOTS[spot.time_slot];
		const walkText = formatWalkFromVenue(spot);
		const isPicked = state.pickedSpotIds.includes(spot.id);
		const isLiked = loadLocalJson('ym_liked_spots_v2', []).includes(spot.id);
		const repCount = Array.isArray(spot.reports) ? spot.reports.length : 0;

		// 混雑緩和の組数バッジ
		const totalGroups = spot.crowd_stats ? (spot.crowd_stats.total_groups || 0) : 0;
		let crowdBadge = '';
		if (totalGroups > 0) {
			const isBusy = totalGroups >= 4;
			crowdBadge = `<span class="ym-badge ${isBusy ? 'ym-badge-crowd-warn' : 'ym-badge-crowd'}">👥 しおり予定 ${totalGroups}組${isBusy ? '（分散おすすめ）' : ''}</span>`;
		}

		const crowdTodayWarn = spot.crowd_today_count > 0
			? `<span class="ym-badge ym-badge-urgent">⚠️ 本日混雑・休業報告 ${spot.crowd_today_count}件</span>`
			: '';

		const tagsHtml = Array.isArray(spot.tags) && spot.tags.length > 0
			? `<div class="ym-tag-list">${spot.tags.map(t => HELP_TAGS[t] ? `<span class="ym-help-tag">${HELP_TAGS[t]}</span>` : '').join('')}</div>`
			: '';

		return `
			<article class="ym-card ym-card-clickable ${state.focusedSpotId === spot.id ? 'is-focused' : ''}" data-spot-id="${spot.id}">
				<div class="ym-card-top-row">
					<div class="ym-card-badges">
						<span class="ym-badge ${typeMeta.badge}">${typeMeta.label}</span>
						<span class="ym-badge">${cat.icon} ${cat.short}</span>
						${time ? `<span class="ym-badge">${time.short}</span>` : ''}
						${walkText ? `<span class="ym-badge ym-badge-walk">🚶 ${walkText}</span>` : ''}
						${crowdBadge}
						${crowdTodayWarn}
					</div>
					<button type="button" class="ym-pick-btn ${isPicked ? 'picked' : ''}" data-pick-spot-id="${spot.id}">
						${isPicked ? '★ しおり済' : '☆ しおりへ'}
					</button>
				</div>
				<h3 class="ym-place-name">${escapeHtml(spot.place_name)}</h3>
				<p class="ym-comment">${escapeHtml(spot.comment)}</p>
				${tagsHtml}
				<div class="ym-card-footer">
					<span>by ${escapeHtml(spot.nickname)}${repCount > 0 ? ` ・ 感想${repCount}件` : ''}</span>
					<div class="ym-card-actions">
						<button type="button" class="ym-like-btn ${isLiked ? 'liked' : ''}" data-like-spot-id="${spot.id}">
							👍 助かった <span>${spot.likes_count || 0}</span>
						</button>
						<button type="button" class="ym-detail-open-btn" data-detail-spot-id="${spot.id}">詳細・感想追記</button>
					</div>
				</div>
			</article>
		`;
	}

	// --------------------------------------------------------------------------
	// タブ③：みんなの公開プラン（閲覧専用）＆ 遠征記リンク集
	// --------------------------------------------------------------------------

	function renderPlansAndBlogsTab(container) {
		const plans = state.publicPlans.filter(p => state.selectedVenueId === 0 || p.venue_id === 0 || p.venue_id === state.selectedVenueId);
		const blogs = state.blogs.filter(b => state.selectedVenueId === 0 || b.venue_id === 0 || b.venue_id === state.selectedVenueId);

		const plansHtml = plans.length === 0
			? '<p class="ym-note-muted">まだ公開されている旅のしおりはありません。マイしおり作成時に「みんなに公開」を選ぶとここに載ります。</p>'
			: plans.map(pl => {
				const v = state.venues.find(item => item.id === pl.venue_id);
				const shioriUrl = `${ymConfig.pageUrl}?shiori=${encodeURIComponent(pl.share_code)}`;
				return `
					<article class="ym-card">
						<div class="ym-card-badges" style="margin-bottom:5px;">
							<span class="ym-badge ym-badge-yorimichi">📖 公開しおり（閲覧専用）</span>
							${v ? `<span class="ym-badge">${escapeHtml(v.name)}</span>` : ''}
							<span class="ym-badge">${pl.days_count}日間 / ${pl.item_count}スポット</span>
						</div>
						<h3 class="ym-place-name">${escapeHtml(pl.title)}</h3>
						${pl.note ? `<p class="ym-comment">${escapeHtml(pl.note)}</p>` : ''}
						<div class="ym-card-footer">
							<span>作成: ${escapeHtml(pl.owner_username)}</span>
							<a href="${shioriUrl}" class="ym-detail-open-btn">このしおりを見る →</a>
						</div>
					</article>
				`;
			}).join('');

		const adminBlogHtml = ymConfig.mainBlogUrl
			? `
				<article class="ym-card" style="background:#f8fafc; border-color:#94a3b8;">
					<span class="ym-badge ym-badge-local">管理人の遠征記</span>
					<h3 class="ym-place-name" style="margin-top:5px;">
						<a href="${escapeHtml(ymConfig.mainBlogUrl)}" target="_blank" rel="noopener" style="color:#0f172a;">寄り道遠征隊（管理人の遠征・街歩き記録） ↗</a>
					</h3>
				</article>
			`
			: '';

		const blogsHtml = blogs.map(b => `
			<article class="ym-card">
				<span class="ym-badge ${b.is_admin ? 'ym-badge-local' : 'ym-badge-yorimichi'}">${b.is_admin ? '管理人の遠征記' : '遠征民の記録'}</span>
				<h3 class="ym-place-name" style="margin-top:5px;">
					<a href="${escapeHtml(b.url)}" target="_blank" rel="noopener" style="color:#0f172a;">${escapeHtml(b.title)} ↗</a>
				</h3>
				<div class="ym-card-footer"><span>著者: ${escapeHtml(b.author || '遠征民')}</span></div>
			</article>
		`).join('');

		const dmUrl = ymConfig.adminXId ? `https://x.com/${encodeURIComponent(ymConfig.adminXId)}` : 'https://x.com/';

		container.innerHTML = `
			<h3 style="margin:0 0 8px; font-size:14px; color:#0f172a;">📖 みんなの公開旅のしおり（閲覧専用）</h3>
			${plansHtml}
			<h3 style="margin:18px 0 8px; font-size:14px; color:#0f172a;">✍️ 遠征記リンク集</h3>
			${adminBlogHtml}
			${blogsHtml}
			<div class="ym-card" style="text-align:center; border-style:dashed;">
				<p style="font-size:12px; margin:0 0 6px;">あなたの遠征記（note・ブログ等）も載せませんか？</p>
				<a href="${dmUrl}" target="_blank" rel="noopener" class="ym-gmap-btn">運営のXへDMで掲載申請する</a>
			</div>
		`;
	}

	// ==========================================================================
	// 独自URL（?shiori=xxxxx）の旅のしおり専用ページ（当日ナビ・カレンダー追加・合言葉編集）
	// ==========================================================================

	async function loadShioriView(code) {
		const panel = document.getElementById('ym-panel-content');
		panel.innerHTML = '<p style="text-align:center; padding:24px; color:#64748b;">旅のしおりを読み込み中...</p>';
		try {
			const res = await fetch(`${ymConfig.restUrl}shiori/${encodeURIComponent(code)}`);
			const data = await res.json();
			if (!res.ok || !data.plan) {
				panel.innerHTML = `
					<div class="ym-card" style="text-align:center;">
						<p>指定された旅のしおりが見つかりませんでした。</p>
						<button type="button" id="ym-back-home-btn" class="ym-detail-open-btn">ホーム画面へ戻る</button>
					</div>
				`;
				return;
			}
			state.activeShioriPlan = data.plan;
			document.getElementById('ym-main-tabs').style.display = 'none';
			refreshMapMarkers();
			renderShioriPage(panel, data.plan);
		} catch (e) {
			panel.innerHTML = '<p style="text-align:center; padding:24px;">しおりの取得に失敗しました。</p>';
		}
	}

	function exitShioriView() {
		state.activeShioriCode = '';
		state.activeShioriPlan = null;
		window.history.replaceState({}, '', ymConfig.pageUrl);
		document.getElementById('ym-main-tabs').style.display = 'grid';
		refreshMapMarkers();
		renderCurrentView();
	}

	function renderShioriPage(container, plan) {
		const venue = state.venues.find(v => v.id === plan.venue_id);
		const shareUrl = `${ymConfig.pageUrl}?shiori=${encodeURIComponent(plan.share_code)}`;
		const xText = `【遠征の旅のしおり】『${plan.title}』\n${shareUrl}\n${ymConfig.hashtag}`;
		const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}`;

		// Dayごとにグループ化
		const byDay = {};
		for (let d = 1; d <= plan.days_count; d++) {
			byDay[d] = [];
		}
		plan.items.forEach(it => {
			const d = it.day_number || 1;
			if (!byDay[d]) {
				byDay[d] = [];
			}
			byDay[d].push(it);
		});

		let daysHtml = '';
		Object.keys(byDay).forEach(dayKey => {
			const dayNum = parseInt(dayKey, 10);
			const dayItems = byDay[dayNum];
			daysHtml += `<div class="ym-day-header">📅 Day ${dayNum}（${dayItems.length}スポット）</div>`;

			if (dayItems.length === 0) {
				daysHtml += '<p class="ym-note-muted" style="padding-left:6px;">この日の予定はまだ登録されていません。</p>';
				return;
			}

			dayItems.forEach(it => {
				const spot = state.spots.find(s => s.id === it.spot_id);
				if (!spot) {
					return;
				}
				const cat = CATEGORIES[spot.category] || CATEGORIES.other;
				const timeObj = TIME_SLOTS[it.time_slot] || TIME_SLOTS.anytime;
				const gmapDir = buildGmapDirUrl(spot);
				const gcalUrl = buildGoogleCalendarUrl(plan, it, spot);
				const crowdWarn = spot.crowd_today_count > 0
					? `<span class="ym-badge ym-badge-urgent">⚠️ 本日混雑・休業報告あり</span>`
					: '';

				daysHtml += `
					<article class="ym-card">
						<div class="ym-card-badges" style="margin-bottom:5px;">
							<span class="ym-badge ym-badge-yorimichi">${it.custom_time ? escapeHtml(it.custom_time) : timeObj.short}</span>
							<span class="ym-badge">${cat.icon} ${cat.short}</span>
							${crowdWarn}
						</div>
						<h3 class="ym-place-name">${escapeHtml(spot.place_name)}</h3>
						<p class="ym-comment">${escapeHtml(it.memo || spot.comment)}</p>
						<div class="ym-card-footer">
							<div class="ym-card-actions">
								<a href="${gmapDir}" target="_blank" rel="noopener" class="ym-gmap-btn">経路 ↗</a>
								<a href="${gcalUrl}" target="_blank" rel="noopener" class="ym-gmap-btn">📅 カレンダー追加</a>
								<button type="button" class="ym-detail-open-btn" data-detail-spot-id="${spot.id}">感想・混雑報告</button>
							</div>
						</div>
					</article>
				`;
			});
		});

		container.innerHTML = `
			<div style="margin-bottom:8px;">
				<button type="button" id="ym-back-home-btn" class="ym-gmap-btn">← ホーム広場（全体マップ）へ戻る</button>
			</div>

			<div class="ym-shiori-hero">
				<div style="font-size:11px; color:#fde047; font-weight:700;">
					${plan.is_public ? '🌐 公開しおり' : '🔒 限定公開しおり'} ／ 作成: ${escapeHtml(plan.owner_username)}
				</div>
				<h2>📖 ${escapeHtml(plan.title)}</h2>
				${venue ? `<div style="font-size:12px; color:#cbd5e1;">会場: ${escapeHtml(venue.name)}</div>` : ''}
				${plan.note ? `<p style="margin:6px 0 0; font-size:12px; color:#e2e8f0;">${escapeHtml(plan.note)}</p>` : ''}

				<div class="ym-shiori-toolbar">
					<button type="button" id="ym-shiori-copy-url" class="ym-shiori-tool-btn primary">🔗 共有URLコピー</button>
					<button type="button" id="ym-shiori-copy-line" class="ym-shiori-tool-btn">💬 LINE用テキストコピー</button>
					<button type="button" id="ym-shiori-csv-btn" class="ym-shiori-tool-btn">🗺️ マイマップCSV</button>
					<a href="${xUrl}" target="_blank" rel="noopener" class="ym-shiori-tool-btn">𝕏 シェア</a>
					<button type="button" id="ym-shiori-edit-open" class="ym-shiori-tool-btn">🔑 合言葉で編集</button>
				</div>
			</div>

			<div class="ym-live-radar-box">
				<div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
					<strong>🧭 当日ハプニング救済ナビ</strong>
					<button type="button" id="ym-detect-nearby-btn" class="ym-answer-btn" style="font-size:11px;">現在地・今の時間から代替候補を探す</button>
				</div>
				<div id="ym-live-radar-result" style="margin-top:6px;">
					臨時休業や満席で入れない時、現在地と現在時刻から「今から徒歩で行ける他のずとまろおすすめ店」を提案します。
				</div>
			</div>

			${daysHtml}
		`;
	}

	function buildGoogleCalendarUrl(plan, item, spot) {
		const baseDate = (item.target_date || plan.start_date || ymConfig.serverToday || '2027-01-15').replace(/-/g, '');
		const slot = TIME_SLOTS[item.time_slot] || TIME_SLOTS.anytime;
		let startH = slot.startHour;
		let startM = 0;

		if (item.custom_time && /^\d{1,2}:\d{2}$/.test(item.custom_time)) {
			const [hh, mm] = item.custom_time.split(':').map(Number);
			startH = hh;
			startM = mm;
		}
		const endH = Math.min(23, startH + 1);
		const pad = n => String(n).padStart(2, '0');
		const datesParam = `${baseDate}T${pad(startH)}${pad(startM)}00/${baseDate}T${pad(endH)}${pad(startM)}00`;

		const title = encodeURIComponent(`【遠征寄り道】${spot.place_name}`);
		const details = encodeURIComponent(`${item.memo || spot.comment}\n\nしおりURL: ${ymConfig.pageUrl}?shiori=${plan.share_code}`);
		const location = encodeURIComponent(`${spot.place_name} ${spot.address || ''}`.trim());

		return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${datesParam}&details=${details}&location=${location}`;
	}

	function detectNearbyAlternatives() {
		const resBox = document.getElementById('ym-live-radar-result');
		if (!resBox) {
			return;
		}
		const nowHour = new Date().getHours();
		let currentSlot = 'anytime';
		if (nowHour >= 10 && nowHour < 17) {
			currentSlot = 'before_live';
		} else if (nowHour >= 17 || nowHour < 2) {
			currentSlot = 'after_live';
		}
		const slotLabel = TIME_SLOTS[currentSlot].short;
		const planSpotIds = state.activeShioriPlan ? state.activeShioriPlan.items.map(i => i.spot_id) : [];
		const targetVenueId = state.activeShioriPlan ? state.activeShioriPlan.venue_id : state.selectedVenueId;

		const renderCandidates = coords => {
			let candidates = state.spots.filter(s => {
				if (planSpotIds.includes(s.id)) {
					return false;
				}
				if (s.crowd_today_count > 0) {
					return false;
				}
				const venueMatch = !targetVenueId || s.venue_id === targetVenueId;
				const timeMatch = s.time_slot === currentSlot || s.time_slot === 'anytime';
				return venueMatch && timeMatch;
			});

			if (coords) {
				candidates = candidates.map(s => ({
					...s,
					_dist: calcDistanceMeters(coords.lat, coords.lng, s.lat, s.lng) ?? 999999
				})).sort((a, b) => a._dist - b._dist);
			}

			const top3 = candidates.slice(0, 3);
			if (top3.length === 0) {
				resBox.innerHTML = `現在時刻（${nowHour}時台・${slotLabel}）に合う未登録の代替候補が見つかりませんでした。全体マップから全時間帯のお店をご確認ください。`;
				return;
			}

			resBox.innerHTML = `
				<div style="font-weight:800; margin-bottom:4px;">✨ 現在時刻（${nowHour}時台・${slotLabel}）におすすめの代替候補：</div>
				${top3.map(s => {
					const distStr = s._dist && s._dist < 50000 ? `（現在地から約${s._dist}m）` : '';
					return `<div style="padding:4px 0; border-top:1px dashed #67e8f9;">
						<strong>${escapeHtml(s.place_name)}</strong> ${distStr} - <a href="${buildGmapDirUrl(s)}" target="_blank" rel="noopener">経路 ↗</a><br>
						<small>${escapeHtml(s.comment)}</small>
					</div>`;
				}).join('')}
			`;
		};

		if (!navigator.geolocation) {
			renderCandidates(null);
			return;
		}
		resBox.textContent = '現在地と時間帯を判定中...';
		navigator.geolocation.getCurrentPosition(
			pos => renderCandidates({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
			() => renderCandidates(null),
			{ timeout: 5000 }
		);
	}

	// ==========================================================================
	// マイリスト選択（☆）＆ しおり作成・編集モーダル（ユニークユーザー名＋4〜16文字合言葉）
	// ==========================================================================

	function togglePickSpot(spotId) {
		const idx = state.pickedSpotIds.indexOf(spotId);
		if (idx >= 0) {
			state.pickedSpotIds.splice(idx, 1);
		} else {
			state.pickedSpotIds.push(spotId);
		}
		saveLocalJson('ym_picked_spots_v2', state.pickedSpotIds);
		updatePickBar();
		renderCurrentView();
	}

	function updatePickBar() {
		const bar = document.getElementById('ym-pick-bar');
		const fab = document.getElementById('ym-fab-group');
		const label = document.getElementById('ym-pick-count-label');
		const cnt = state.pickedSpotIds.length;
		if (cnt > 0) {
			label.textContent = `★ ${cnt}軒選択中`;
			bar.classList.add('open');
			fab.classList.add('has-pick-bar');
		} else {
			bar.classList.remove('open');
			fab.classList.remove('has-pick-bar');
		}
	}

	function openShioriBuilderModal(existingPlan = null) {
		state.editingShioriPlan = existingPlan;
		const titleEl = document.getElementById('ym-shiori-modal-title');
		const itemsBox = document.getElementById('ym-shiori-builder-items');
		const savedAuth = loadLocalJson('ym_shiori_auth_v2', { username: '', password: '' });

		document.getElementById('ym-shiori-username').value = existingPlan ? existingPlan.owner_username : (savedAuth.username || '');
		document.getElementById('ym-shiori-password').value = savedAuth.password || '';
		document.getElementById('ym-shiori-title').value = existingPlan ? existingPlan.title : '';
		document.getElementById('ym-shiori-days').value = existingPlan ? String(existingPlan.days_count) : '1';
		document.getElementById('ym-shiori-public').checked = existingPlan ? Boolean(existingPlan.is_public) : true;
		document.getElementById('ym-shiori-note').value = existingPlan ? (existingPlan.note || '') : '';

		let rowsData = [];
		if (existingPlan) {
			titleEl.textContent = '📖 旅のしおりを編集する';
			rowsData = existingPlan.items.map(it => ({
				spot_id: it.spot_id,
				day_number: it.day_number,
				time_slot: it.time_slot,
				custom_time: it.custom_time || '',
				memo: it.memo || ''
			}));
		} else {
			titleEl.textContent = '📖 旅のしおりURLを発行する';
			rowsData = state.pickedSpotIds.map(sid => {
				const sp = state.spots.find(s => s.id === sid);
				return {
					spot_id: sid,
					day_number: 1,
					time_slot: sp ? sp.time_slot : 'before_live',
					custom_time: '',
					memo: ''
				};
			});
		}

		itemsBox.innerHTML = rowsData.map((row, idx) => {
			const sp = state.spots.find(s => s.id === row.spot_id);
			if (!sp) {
				return '';
			}
			return `
				<div class="ym-shiori-edit-row" data-builder-spot-id="${sp.id}">
					<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
						<strong>${idx + 1}. ${escapeHtml(sp.place_name)}</strong>
						<button type="button" class="ym-pick-clear-btn ym-remove-builder-row" style="color:#dc2626; border-color:#fca5a5;">外す</button>
					</div>
					<div style="display:grid; grid-template-columns: 85px 1fr 85px; gap:5px; margin-bottom:5px;">
						<select class="ym-select ym-b-day" style="padding:5px;">
							${[1, 2, 3, 4, 5].map(d => `<option value="${d}" ${row.day_number === d ? 'selected' : ''}>Day ${d}</option>`).join('')}
						</select>
						<select class="ym-select ym-b-slot" style="padding:5px;">
							${Object.entries(TIME_SLOTS).map(([k, o]) => `<option value="${k}" ${row.time_slot === k ? 'selected' : ''}>${o.short}</option>`).join('')}
						</select>
						<input type="text" class="ym-input ym-b-time" value="${escapeHtml(row.custom_time)}" placeholder="15:00" style="padding:5px;">
					</div>
					<input type="text" class="ym-input ym-b-memo" value="${escapeHtml(row.memo)}" maxlength="100" placeholder="集合時間やメモ（任意）" style="padding:5px;">
				</div>
			`;
		}).join('');

		document.getElementById('ym-shiori-builder-modal').classList.add('open');
	}

	async function handleSaveShioriSubmit(e) {
		e.preventDefault();
		const btn = document.getElementById('ym-shiori-save-btn');
		const username = document.getElementById('ym-shiori-username').value.trim();
		const password = document.getElementById('ym-shiori-password').value.trim();
		const title = document.getElementById('ym-shiori-title').value.trim();
		const daysCount = parseInt(document.getElementById('ym-shiori-days').value, 10) || 1;
		const isPublic = document.getElementById('ym-shiori-public').checked;
		const note = document.getElementById('ym-shiori-note').value.trim();

		const items = [];
		document.querySelectorAll('#ym-shiori-builder-items [data-builder-spot-id]').forEach(rowEl => {
			items.push({
				spot_id: parseInt(rowEl.dataset.builderSpotId, 10),
				day_number: parseInt(rowEl.querySelector('.ym-b-day').value, 10) || 1,
				time_slot: rowEl.querySelector('.ym-b-slot').value,
				custom_time: rowEl.querySelector('.ym-b-time').value.trim(),
				memo: rowEl.querySelector('.ym-b-memo').value.trim()
			});
		});

		const firstSpot = items.length > 0 ? state.spots.find(s => s.id === items[0].spot_id) : null;
		const venueId = state.editingShioriPlan ? state.editingShioriPlan.venue_id : (state.selectedVenueId || (firstSpot ? firstSpot.venue_id : 0));
		const venue = state.venues.find(v => v.id === venueId);
		const startDate = (venue && Array.isArray(venue.event_dates) && venue.event_dates[0]) ? venue.event_dates[0] : ymConfig.serverToday;

		btn.disabled = true;
		btn.textContent = '発行・保存中...';

		try {
			const res = await fetch(`${ymConfig.restUrl}shiori`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': ymConfig.nonce },
				body: JSON.stringify({
					share_code: state.editingShioriPlan ? state.editingShioriPlan.share_code : '',
					username,
					password,
					title,
					venue_id: venueId,
					start_date: startDate,
					days_count: daysCount,
					is_public: isPublic,
					note,
					items
				})
			});
			const data = await res.json();
			if (!res.ok) {
				alert(data.message || '保存に失敗しました。');
				return;
			}

			saveLocalJson('ym_shiori_auth_v2', { username, password });
			if (!state.editingShioriPlan) {
				state.pickedSpotIds = [];
				saveLocalJson('ym_picked_spots_v2', []);
				updatePickBar();
			}

			document.getElementById('ym-shiori-builder-modal').classList.remove('open');
			state.activeShioriCode = data.plan.share_code;
			state.activeShioriPlan = data.plan;
			window.history.pushState({}, '', `${ymConfig.pageUrl}?shiori=${encodeURIComponent(data.plan.share_code)}`);
			document.getElementById('ym-main-tabs').style.display = 'none';
			await loadData();
		} catch (err) {
			alert('通信エラーが発生しました。');
		} finally {
			btn.disabled = false;
			btn.textContent = 'この内容でしおりURLを発行・保存';
		}
	}

	// ==========================================================================
	// ユーザー名＋合言葉で過去のプラン一覧を呼び出すモーダル
	// ==========================================================================

	function openMyPlansModal() {
		const saved = loadLocalJson('ym_shiori_auth_v2', { username: '', password: '' });
		document.getElementById('ym-auth-username').value = saved.username || '';
		document.getElementById('ym-auth-password').value = saved.password || '';
		document.getElementById('ym-my-plans-list').innerHTML = '';
		document.getElementById('ym-myplans-modal').classList.add('open');
	}

	async function handleAuthMyPlans(e) {
		e.preventDefault();
		const username = document.getElementById('ym-auth-username').value.trim();
		const password = document.getElementById('ym-auth-password').value.trim();
		const listEl = document.getElementById('ym-my-plans-list');
		listEl.innerHTML = '<p class="ym-note-muted">照会中...</p>';

		try {
			const res = await fetch(`${ymConfig.restUrl}shiori/auth`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': ymConfig.nonce },
				body: JSON.stringify({ username, password })
			});
			const data = await res.json();
			if (!res.ok) {
				listEl.innerHTML = `<p style="color:#dc2626; font-size:12px;">${escapeHtml(data.message || '照会に失敗しました。')}</p>`;
				return;
			}

			saveLocalJson('ym_shiori_auth_v2', { username, password });
			const plans = data.plans || [];
			if (plans.length === 0) {
				listEl.innerHTML = '<p class="ym-note-muted">まだ作成したしおりがありません。</p>';
				return;
			}

			listEl.innerHTML = plans.map(pl => {
				const url = `${ymConfig.pageUrl}?shiori=${encodeURIComponent(pl.share_code)}`;
				return `
					<div class="ym-report-item" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
						<div>
							<strong>${escapeHtml(pl.title)}</strong><br>
							<small style="color:#64748b;">${pl.days_count}日間 / ${pl.item_count}スポット / ${pl.is_public ? '公開' : '限定公開'}</small>
						</div>
						<a href="${url}" class="ym-detail-open-btn">開く →</a>
					</div>
				`;
			}).join('');
		} catch (err) {
			listEl.innerHTML = '<p style="color:#dc2626; font-size:12px;">通信エラーが発生しました。</p>';
		}
	}

	// ==========================================================================
	// スポット詳細・感想追記（XポストURL連携）・当日混雑/休業報告モーダル
	// ==========================================================================

	function openDetailModal(spotId) {
		const spot = state.spots.find(s => s.id === spotId);
		if (!spot) {
			return;
		}
		state.activeDetailSpotId = spot.id;
		const cat = CATEGORIES[spot.category] || CATEGORIES.other;
		const walk = formatWalkFromVenue(spot);
		const reports = Array.isArray(spot.reports) ? spot.reports : [];

		const reportsHtml = reports.length === 0
			? '<p class="ym-note-muted">まだ感想・余韻レポはありません。</p>'
			: reports.map(r => `
				<div class="ym-report-item">
					<div style="display:flex; justify-content:space-between; font-size:11px; color:#64748b; margin-bottom:3px;">
						<span>${r.visit_status === 'visited_past' ? '✨ 前に行ったことある' : '🎒 今回行ってきた'}</span>
						<span>by ${escapeHtml(r.nickname)}</span>
					</div>
					<div style="color:#0f172a; line-height:1.5;">${escapeHtml(r.comment)}</div>
					${r.x_post_url ? `<div style="margin-top:5px;"><a href="${escapeHtml(r.x_post_url)}" target="_blank" rel="noopener" class="ym-gmap-btn" style="font-size:11px;">📷 Xの現地ポスト（写真）を見る ↗</a></div>` : ''}
				</div>
			`).join('');

		document.getElementById('ym-detail-body').innerHTML = `
			<div class="ym-card" style="background:#f8fafc;">
				<div class="ym-card-badges" style="margin-bottom:5px;">
					<span class="ym-badge">${cat.icon} ${cat.label}</span>
					${walk ? `<span class="ym-badge ym-badge-walk">🚶 ${walk}</span>` : ''}
				</div>
				<h3 style="margin:0 0 6px; font-size:16px;">${escapeHtml(spot.place_name)}</h3>
				<p style="margin:0 0 10px; font-size:13px;">${escapeHtml(spot.comment)}</p>
				<div style="display:flex; gap:6px; flex-wrap:wrap;">
					<a href="${buildGmapDirUrl(spot)}" target="_blank" rel="noopener" class="ym-detail-open-btn">Googleマップで経路 ↗</a>
					<button type="button" id="ym-report-crowd-btn" class="ym-gmap-btn" style="color:#b91c1c; border-color:#fca5a5;">
						⚠️ 本日混雑・休業かも（${spot.crowd_today_count || 0}）
					</button>
				</div>
			</div>

			<h4 style="margin:12px 0 6px; font-size:13px;">みんなの現地感想・余韻レポ（${reports.length}件）</h4>
			${reportsHtml}

			<form id="ym-report-form" style="background:#f8fafc; padding:10px; border-radius:8px; border:1px solid #cbd5e1; margin-top:12px;">
				<div style="font-size:12.5px; font-weight:800; margin-bottom:6px;">感謝・感想レポを1行追記する</div>
				<div class="ym-form-group" style="display:flex; gap:12px; font-size:12px;">
					<label><input type="radio" name="ym_v_status" value="visited_now" checked> 今回行ってきた</label>
					<label><input type="radio" name="ym_v_status" value="visited_past"> 前に行ったことある</label>
				</div>
				<div class="ym-form-group">
					<textarea id="ym-rep-comment" class="ym-textarea" rows="2" maxlength="140" placeholder="例：紹介してもらって行きました！最高でした（140字以内）" required></textarea>
				</div>
				<div class="ym-form-group">
					<input type="url" id="ym-rep-xurl" class="ym-input" placeholder="XポストURL（任意・写真付きポストを紐づけられます）">
				</div>
				<div class="ym-form-group">
					<input type="text" id="ym-rep-nick" class="ym-input" maxlength="30" placeholder="ニックネーム（任意）">
				</div>
				<button type="submit" class="ym-submit-btn">感想・感謝を追記する</button>
			</form>
		`;

		document.getElementById('ym-report-form').addEventListener('submit', handleReportSubmit);
		document.getElementById('ym-detail-modal').classList.add('open');
	}

	async function handleReportSubmit(e) {
		e.preventDefault();
		const spotId = state.activeDetailSpotId;
		if (!spotId) {
			return;
		}
		const visitStatus = document.querySelector('input[name="ym_v_status"]:checked').value;
		const comment = document.getElementById('ym-rep-comment').value.trim();
		const xPostUrl = document.getElementById('ym-rep-xurl').value.trim();
		const nickname = document.getElementById('ym-rep-nick').value.trim();

		const res = await fetch(`${ymConfig.restUrl}spots/${spotId}/reports`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': ymConfig.nonce },
			body: JSON.stringify({ visit_status: visitStatus, comment, x_post_url: xPostUrl, nickname })
		});
		const data = await res.json();
		if (!res.ok) {
			alert(data.message || '投稿に失敗しました。');
			return;
		}
		const target = state.spots.find(s => s.id === spotId);
		if (target) {
			target.reports.push(data.report);
			renderCurrentView();
			openDetailModal(spotId);
		}
	}

	// ==========================================================================
	// 新規スポット投稿 / 質問への店舗回答モーダル
	// ==========================================================================

	function openPostModal(questionId = 0, presetVenueId = 0) {
		state.answeringQuestionId = questionId;
		state.selectedPlace = null;
		state.selectedFormCat = '';
		state.selectedFormTime = 'before_live';
		state.selectedSpotType = questionId > 0 ? 'local_rec' : 'yorimichi';

		const form = document.getElementById('ym-spot-form');
		form.reset();
		document.getElementById('ym-post-modal-title').textContent =
			questionId > 0 ? 'おせっかい募集におすすめ店舗を回答する' : '寄り道スポットを登録する';

		const vid = presetVenueId || state.selectedVenueId;
		if (vid > 0) {
			document.getElementById('ym-form-venue').value = String(vid);
		}

		document.querySelectorAll('#ym-type-push-group .ym-push-btn').forEach(b => {
			b.classList.toggle('selected', b.dataset.spotType === state.selectedSpotType);
		});
		document.querySelectorAll('#ym-cat-push-group .ym-push-btn').forEach(b => b.classList.remove('selected'));
		document.querySelectorAll('#ym-time-push-group .ym-push-btn').forEach(b => {
			b.classList.toggle('selected', b.dataset.timeSlot === 'before_live');
		});

		const miniBox = document.getElementById('ym-mini-map-box');
		if (!ymConfig.hasApiKey) {
			miniBox.classList.add('is-hidden');
		} else {
			miniBox.classList.remove('is-hidden');
		}

		document.getElementById('ym-post-modal').classList.add('open');
	}

	async function handleCreateSpot(e) {
		e.preventDefault();
		const venueId = parseInt(document.getElementById('ym-form-venue').value, 10) || 0;
		const placeName = document.getElementById('ym-place-search').value.trim();
		const address = document.getElementById('ym-place-area').value.trim();
		const comment = document.getElementById('ym-form-comment').value.trim();
		const nickname = document.getElementById('ym-form-nickname').value.trim();

		if (!venueId || !state.selectedFormCat || !placeName || !comment) {
			alert('会場・カテゴリー・店名・一言メモを入力してください。');
			return;
		}

		const tags = [];
		document.querySelectorAll('input[name="ym_help_tag"]:checked').forEach(cb => tags.push(cb.value));

		const venue = state.venues.find(v => v.id === venueId);
		const placeData = state.selectedPlace || {
			place_name: placeName,
			address,
			google_place_id: '',
			lat: venue ? venue.lat : 0,
			lng: venue ? venue.lng : 0
		};

		const btn = document.getElementById('ym-submit-btn');
		btn.disabled = true;

		try {
			const res = await fetch(`${ymConfig.restUrl}spots`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': ymConfig.nonce },
				body: JSON.stringify({
					...placeData,
					venue_id: venueId,
					question_id: state.answeringQuestionId,
					spot_type: state.selectedSpotType,
					category: state.selectedFormCat,
					time_slot: state.selectedFormTime,
					tags,
					comment,
					nickname
				})
			});
			const data = await res.json();
			if (!res.ok) {
				alert(data.message || '登録に失敗しました。');
				return;
			}
			state.spots.unshift(data.spot);
			populateVenueSelects();
			refreshMapMarkers();
			renderCurrentView();
			document.getElementById('ym-post-modal').classList.remove('open');
		} finally {
			btn.disabled = false;
		}
	}

	// ==========================================================================
	// おせっかい募集投稿モーダル
	// ==========================================================================

	function openAskModal() {
		document.getElementById('ym-ask-form').reset();
		if (state.selectedVenueId > 0) {
			document.getElementById('ym-ask-venue').value = String(state.selectedVenueId);
		}
		document.getElementById('ym-ask-modal').classList.add('open');
	}

	async function handleCreateQuestion(e) {
		e.preventDefault();
		const venueId = parseInt(document.getElementById('ym-ask-venue').value, 10) || 0;
		const isUrgent = document.querySelector('input[name="ym_ask_urgent"]:checked').value === '1';
		const category = document.getElementById('ym-ask-cat').value;
		const timeSlot = document.getElementById('ym-ask-time').value;
		const title = document.getElementById('ym-ask-title').value.trim();
		const body = document.getElementById('ym-ask-body').value.trim();
		const nickname = document.getElementById('ym-ask-nick').value.trim();

		const res = await fetch(`${ymConfig.restUrl}questions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': ymConfig.nonce },
			body: JSON.stringify({ venue_id: venueId, is_urgent: isUrgent, category, time_slot: timeSlot, title, body, nickname })
		});
		const data = await res.json();
		if (!res.ok) {
			alert(data.message || '投稿に失敗しました。');
			return;
		}
		state.questions.unshift(data.question);
		state.activeTab = 'questions';
		syncTabButtons();
		renderCurrentView();
		document.getElementById('ym-ask-modal').classList.remove('open');
	}

	// ==========================================================================
	// イベントバインド
	// ==========================================================================

	function bindEvents() {
		document.getElementById('ym-venue-select').addEventListener('change', e => {
			state.selectedVenueId = parseInt(e.target.value, 10) || 0;
			focusVenueOnMap(state.selectedVenueId);
			refreshMapMarkers();
			renderCurrentView();
		});

		document.getElementById('ym-cat-filter-row').addEventListener('click', e => {
			const btn = e.target.closest('[data-filter-cat]');
			if (!btn) {
				return;
			}
			state.filterCategory = btn.dataset.filterCat;
			document.querySelectorAll('[data-filter-cat]').forEach(b => b.classList.remove('active'));
			btn.classList.add('active');
			refreshMapMarkers();
			renderCurrentView();
		});

		document.getElementById('ym-time-filter-row').addEventListener('click', e => {
			const btn = e.target.closest('[data-filter-time]');
			if (!btn) {
				return;
			}
			state.filterTimeSlot = btn.dataset.filterTime;
			document.querySelectorAll('[data-filter-time]').forEach(b => b.classList.remove('active'));
			btn.classList.add('active');
			refreshMapMarkers();
			renderCurrentView();
		});

		document.getElementById('ym-main-tabs').addEventListener('click', e => {
			const btn = e.target.closest('.ym-tab-btn');
			if (!btn) {
				return;
			}
			state.activeTab = btn.dataset.tab;
			syncTabButtons();
			renderCurrentView();
		});

		// ヘッダー＆フローティングボタン
		document.getElementById('ym-open-help').addEventListener('click', () => document.getElementById('ym-help-modal').classList.add('open'));
		document.getElementById('ym-open-myplans').addEventListener('click', openMyPlansModal);
		document.getElementById('ym-open-ask-fab').addEventListener('click', openAskModal);
		document.getElementById('ym-open-post-fab').addEventListener('click', () => openPostModal(0, 0));

		// 下部しおり作成バー
		document.getElementById('ym-open-shiori-builder').addEventListener('click', () => openShioriBuilderModal(null));
		document.getElementById('ym-clear-picks-btn').addEventListener('click', () => {
			state.pickedSpotIds = [];
			saveLocalJson('ym_picked_spots_v2', []);
			updatePickBar();
			renderCurrentView();
		});

		// パネル内クリック委譲
		document.getElementById('ym-panel-content').addEventListener('click', async e => {
			if (e.target.id === 'ym-inline-ask-btn') {
				openAskModal();
				return;
			}
			if (e.target.id === 'ym-back-home-btn') {
				exitShioriView();
				return;
			}
			if (e.target.id === 'ym-detect-nearby-btn') {
				detectNearbyAlternatives();
				return;
			}
			if (e.target.id === 'ym-shiori-edit-open' && state.activeShioriPlan) {
				openShioriBuilderModal(state.activeShioriPlan);
				return;
			}
			if (e.target.id === 'ym-shiori-copy-url' && state.activeShioriPlan) {
				const u = `${ymConfig.pageUrl}?shiori=${encodeURIComponent(state.activeShioriPlan.share_code)}`;
				try {
					await navigator.clipboard.writeText(u);
					alert('しおりの共有URLをコピーしました！友達やXにそのまま貼れます。');
				} catch (err) {
					prompt('共有URLをコピーしてください：', u);
				}
				return;
			}
			if (e.target.id === 'ym-shiori-copy-line' && state.activeShioriPlan) {
				const pl = state.activeShioriPlan;
				const u = `${ymConfig.pageUrl}?shiori=${encodeURIComponent(pl.share_code)}`;
				const lines = [`⚡ ${pl.title}`];
				pl.items.forEach(it => {
					const sp = state.spots.find(s => s.id === it.spot_id);
					if (sp) {
						lines.push(`\n[Day${it.day_number}] ${sp.place_name}\n${it.memo || sp.comment}\n📍 ${buildGmapDirUrl(sp)}`);
					}
				});
				lines.push(`\n📖 しおりページ：\n${u}`);
				try {
					await navigator.clipboard.writeText(lines.join('\n'));
					alert('LINE用のテキストしおりをコピーしました！');
				} catch (err) {
					prompt('テキストをコピーしてください：', lines.join('\n'));
				}
				return;
			}
			if (e.target.id === 'ym-shiori-csv-btn' && state.activeShioriPlan) {
				exportMyMapsCsv(state.activeShioriPlan.items.map(i => i.spot_id));
				return;
			}

			const ansBtn = e.target.closest('[data-answer-qid]');
			if (ansBtn) {
				openPostModal(parseInt(ansBtn.dataset.answerQid, 10), parseInt(ansBtn.dataset.answerVid, 10));
				return;
			}

			const pickBtn = e.target.closest('[data-pick-spot-id]');
			if (pickBtn) {
				e.stopPropagation();
				togglePickSpot(parseInt(pickBtn.dataset.pickSpotId, 10));
				return;
			}

			const likeBtn = e.target.closest('[data-like-spot-id]');
			if (likeBtn) {
				e.stopPropagation();
				const sid = parseInt(likeBtn.dataset.likeSpotId, 10);
				const liked = loadLocalJson('ym_liked_spots_v2', []);
				if (!liked.includes(sid)) {
					liked.push(sid);
					saveLocalJson('ym_liked_spots_v2', liked);
					const sp = state.spots.find(s => s.id === sid);
					if (sp) {
						sp.likes_count++;
						renderCurrentView();
					}
					fetch(`${ymConfig.restUrl}spots/${sid}/like`, { method: 'POST', headers: { 'X-WP-Nonce': ymConfig.nonce } });
				}
				return;
			}

			const detBtn = e.target.closest('[data-detail-spot-id]');
			if (detBtn) {
				e.stopPropagation();
				openDetailModal(parseInt(detBtn.dataset.detailSpotId, 10));
				return;
			}

			const card = e.target.closest('.ym-card-clickable');
			if (card) {
				const sid = parseInt(card.dataset.spotId, 10);
				state.focusedSpotId = sid;
				renderCurrentView();
				const sp = state.spots.find(s => s.id === sid);
				if (sp && state.googleMap && sp.lat) {
					state.googleMap.panTo({ lat: sp.lat, lng: sp.lng });
					state.googleMap.setZoom(16);
				}
			}
		});

		// モーダル閉じる系
		document.querySelectorAll('[data-close-modal]').forEach(btn => {
			btn.addEventListener('click', () => {
				document.getElementById(btn.dataset.closeModal).classList.remove('open');
			});
		});

		// 詳細モーダル内の「本日混雑・休業かも」報告
		document.getElementById('ym-detail-body').addEventListener('click', async e => {
			if (e.target.id === 'ym-report-crowd-btn' && state.activeDetailSpotId) {
				const sid = state.activeDetailSpotId;
				const res = await fetch(`${ymConfig.restUrl}spots/${sid}/crowd`, {
					method: 'POST',
					headers: { 'X-WP-Nonce': ymConfig.nonce }
				});
				const data = await res.json();
				if (res.ok) {
					const sp = state.spots.find(s => s.id === sid);
					if (sp) {
						sp.crowd_today_count = data.crowd_today_count;
						renderCurrentView();
						openDetailModal(sid);
					}
				}
			}
		});

		// スポットフォーム内のプッシュボタン
		document.getElementById('ym-type-push-group').addEventListener('click', e => {
			const b = e.target.closest('.ym-push-btn');
			if (!b) {
				return;
			}
			document.querySelectorAll('#ym-type-push-group .ym-push-btn').forEach(x => x.classList.remove('selected'));
			b.classList.add('selected');
			state.selectedSpotType = b.dataset.spotType;
		});

		document.getElementById('ym-cat-push-group').addEventListener('click', e => {
			const b = e.target.closest('.ym-push-btn');
			if (!b) {
				return;
			}
			document.querySelectorAll('#ym-cat-push-group .ym-push-btn').forEach(x => x.classList.remove('selected'));
			b.classList.add('selected');
			state.selectedFormCat = b.dataset.category;
		});

		document.getElementById('ym-time-push-group').addEventListener('click', e => {
			const b = e.target.closest('.ym-push-btn');
			if (!b) {
				return;
			}
			document.querySelectorAll('#ym-time-push-group .ym-push-btn').forEach(x => x.classList.remove('selected'));
			b.classList.add('selected');
			state.selectedFormTime = b.dataset.timeSlot;
		});

		document.getElementById('ym-shiori-builder-items').addEventListener('click', e => {
			if (e.target.classList.contains('ym-remove-builder-row')) {
				e.target.closest('[data-builder-spot-id]').remove();
			}
		});

		document.getElementById('ym-spot-form').addEventListener('submit', handleCreateSpot);
		document.getElementById('ym-ask-form').addEventListener('submit', handleCreateQuestion);
		document.getElementById('ym-shiori-builder-form').addEventListener('submit', handleSaveShioriSubmit);
		document.getElementById('ym-auth-form').addEventListener('submit', handleAuthMyPlans);
	}

	function exportMyMapsCsv(spotIds) {
		const list = state.spots.filter(s => spotIds.includes(s.id));
		if (list.length === 0) {
			return;
		}
		const header = ['店舗名', '住所・エリア', '緯度', '経度', 'メモ'];
		const rows = list.map(s => [s.place_name, s.address || '', s.lat, s.lng, s.comment].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
		const blob = new Blob(['\uFEFF' + [header.join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8;' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `yorimichi-shiori-${list.length}.csv`;
		a.click();
	}

	function buildGmapDirUrl(spot) {
		const dest = encodeURIComponent(`${spot.place_name} ${spot.address || ''}`.trim());
		let u = `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=walking`;
		if (spot.google_place_id) {
			u += `&destination_place_id=${encodeURIComponent(spot.google_place_id)}`;
		}
		return u;
	}

	function loadLocalJson(key, fallback) {
		try {
			const val = JSON.parse(localStorage.getItem(key) || 'null');
			return val ?? fallback;
		} catch (e) {
			return fallback;
		}
	}

	function saveLocalJson(key, val) {
		try {
			localStorage.setItem(key, JSON.stringify(val));
		} catch (e) {
			// ignore
		}
	}

	function escapeHtml(v) {
		return String(v ?? '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	// ==========================================================================
	// 画面全体のHTMLシェル描画
	// ==========================================================================

	function renderShell(container) {
		const catChips = Object.entries(CATEGORIES)
			.map(([k, o]) => `<button type="button" class="ym-filter-chip" data-filter-cat="${k}">${o.icon} ${o.short}</button>`)
			.join('');

		const timeChips = Object.entries(TIME_SLOTS)
			.map(([k, o]) => `<button type="button" class="ym-filter-chip" data-filter-time="${k}">${o.short}</button>`)
			.join('');

		const catPushBtns = Object.entries(CATEGORIES)
			.map(([k, o]) => `<button type="button" class="ym-push-btn" data-category="${k}">${o.icon} ${o.short}</button>`)
			.join('');

		const timePushBtns = Object.entries(TIME_SLOTS)
			.map(([k, o]) => `<button type="button" class="ym-push-btn ${k === 'before_live' ? 'selected' : ''}" data-time-slot="${k}">${o.short}</button>`)
			.join('');

		const adminDmHtml = ymConfig.adminXId
			? `<a href="https://x.com/${encodeURIComponent(ymConfig.adminXId)}" target="_blank" rel="noopener">運営のX（@${escapeHtml(ymConfig.adminXId)}）</a>`
			: '運営のX';

		container.innerHTML = `
			<div class="ym-app-shell">
				<div class="ym-scroll-body">
					<header class="ym-brand-header">
						<div class="ym-brand-title-group">
							<h1 class="ym-title">⚡ ${escapeHtml(ymConfig.siteTitle)}</h1>
							<p class="ym-unofficial-sub">※ファンによる非公式・個人運営の共有マップです</p>
						</div>
						<div class="ym-header-btns">
							<button type="button" id="ym-open-myplans" class="ym-myplan-btn">🔑 マイしおり</button>
							<button type="button" id="ym-open-help" class="ym-help-btn">？ 使い方</button>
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
						<div id="ym-map-wrap" class="ym-map-wrap">
							<div id="ym-google-map"></div>
						</div>
					</div>

					<div id="ym-main-tabs" class="ym-tabs">
						<button type="button" class="ym-tab-btn active" data-tab="questions">🙋 おせっかい募集</button>
						<button type="button" class="ym-tab-btn" data-tab="spots">📍 みんなの寄り道</button>
						<button type="button" class="ym-tab-btn" data-tab="plans">📖 公開しおり・遠征記</button>
					</div>

					<main id="ym-panel-content" class="ym-panel"></main>

					<footer class="ym-footer-note">
						※本サイトは『ずっと真夜中でいいのに。』を応援するファンによる非公式・個人運営の共有マップです。公式とは一切関係ありません。
					</footer>
				</div>
			</div>

			<div id="ym-fab-group" class="ym-fab-group">
				<button type="button" id="ym-open-ask-fab" class="ym-fab-btn ask">🙋 おせっかい募集</button>
				<button type="button" id="ym-open-post-fab" class="ym-fab-btn">＋ お店を登録</button>
			</div>

			<div id="ym-pick-bar" class="ym-pick-bar">
				<div class="ym-pick-bar-inner">
					<span id="ym-pick-count-label" class="ym-pick-count-label">★ 0軒選択中</span>
					<div style="display:flex; gap:6px;">
						<button type="button" id="ym-open-shiori-builder" class="ym-pick-action-btn">📖 旅のしおりURLを発行する</button>
						<button type="button" id="ym-clear-picks-btn" class="ym-pick-clear-btn">解除</button>
					</div>
				</div>
			</div>

			<!-- 使い方モーダル（ユースケース物語ガイド） -->
			<div id="ym-help-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">このマップの使い方（遠征シーン別）</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-help-modal">×</button>
					</div>
					<div style="font-size:13px; color:#334155; line-height:1.65;">
						<p style="margin:0 0 8px;"><strong>① 出発前・予定未定のとき：「おせっかい募集」で地元民に聞く</strong><br>
						「福岡で美味しいもつ鍋教えて！」「今から入れる店急募！」と投稿すると、地元のずとまろが複数人でお店を回答して<strong>自動で地図にピンが立ちます</strong>。</p>
						<p style="margin:0 0 8px;"><strong>② 作戦会議：「旅のしおりURL」を発行して友達と共有</strong><br>
						気になるお店の「☆ しおりへ」を選んで<strong>独自URLを発行</strong>。Day1・Day2の予定表や、LINE用テキストコピー・Googleカレンダー追加ができます。何組予定しているかも見えるので混雑回避にも使えます。</p>
						<p style="margin:0 0 8px;"><strong>③ ライブ当日：「当日ハプニング救済ナビ」＆「マイしおり呼び出し」</strong><br>
						ヘッダーの「🔑 マイしおり」にユーザー名＋合言葉を入れると自分の過去・現在プランを即呼び出し。目当ての店が臨時休業でも、現在地と時間から代替候補を提案します。</p>
						<p style="margin:0;"><strong>④ ライブ余韻：感謝とXポスト写真を残す</strong><br>
						行ったお店の「詳細・感想追記」から、紹介してくれた地元民への感謝メッセージやXポストURLを残せます。</p>
					</div>
				</div>
			</div>

			<!-- おせっかい募集モーダル -->
			<div id="ym-ask-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">🙋 地元ずとまろにおせっかいを募集する</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-ask-modal">×</button>
					</div>
					<form id="ym-ask-form">
						<div class="ym-form-group" style="display:flex; gap:12px; font-size:12.5px; font-weight:700;">
							<label><input type="radio" name="ym_ask_urgent" value="0" checked> 🙋 事前の遠征相談</label>
							<label style="color:#dc2626;"><input type="radio" name="ym_ask_urgent" value="1"> 🚨 ライブ当日の急募！</label>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">1. 会場を選択（必須）</label>
							<select id="ym-ask-venue" class="ym-select" required></select>
						</div>
						<div class="ym-form-group" style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
							<div>
								<label class="ym-label">2. 探している種類</label>
								<select id="ym-ask-cat" class="ym-select">
									${Object.entries(CATEGORIES).map(([k, o]) => `<option value="${k}">${o.icon} ${o.label}</option>`).join('')}
								</select>
							</div>
							<div>
								<label class="ym-label">3. 時間帯</label>
								<select id="ym-ask-time" class="ym-select">
									${Object.entries(TIME_SLOTS).map(([k, o]) => `<option value="${k}">${o.label}</option>`).join('')}
								</select>
							</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">4. 募集タイトル（必須・60字以内）</label>
							<input type="text" id="ym-ask-title" class="ym-input" maxlength="60" placeholder="例：終演後に1人でも入りやすい美味しいもつ鍋教えて！" required>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">5. 詳しい希望・人数など（必須・140字以内）</label>
							<textarea id="ym-ask-body" class="ym-textarea" rows="3" maxlength="140" placeholder="例：友人2人で遠征します。博多駅周辺だと嬉しいです！" required></textarea>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">6. ニックネーム（任意）</label>
							<input type="text" id="ym-ask-nick" class="ym-input" maxlength="30" placeholder="未入力時は「名無しの遠征民」">
						</div>
						<button type="submit" class="ym-submit-btn">募集を投稿する</button>
					</form>
				</div>
			</div>

			<!-- スポット登録 / 質問回答モーダル -->
			<div id="ym-post-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 id="ym-post-modal-title" class="ym-modal-title">寄り道スポットを登録する</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-post-modal">×</button>
					</div>
					<form id="ym-spot-form">
						<div class="ym-form-group">
							<label class="ym-label">1. 投稿タイプ</label>
							<div id="ym-type-push-group" class="ym-push-grid-3">
								<button type="button" class="ym-push-btn selected" data-spot-type="yorimichi">今回の寄り道</button>
								<button type="button" class="ym-push-btn" data-spot-type="past_best">過去遠征の推し店</button>
								<button type="button" class="ym-push-btn" data-spot-type="local_rec">地元民のおすすめ</button>
							</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">2. 最寄り会場（必須）</label>
							<select id="ym-form-venue" class="ym-select" required></select>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">3. カテゴリー（必須）</label>
							<div id="ym-cat-push-group" class="ym-push-grid-3">${catPushBtns}</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">4. お店・スポット名（必須）</label>
							<div id="ym-mini-map-box" class="ym-mini-map-box"><div id="ym-modal-mini-map"></div></div>
							<input type="text" id="ym-place-search" class="ym-input" maxlength="80" placeholder="例：〇〇ラーメン 博多本店" required style="margin-top:6px;">
							<input type="text" id="ym-place-area" class="ym-input" maxlength="100" placeholder="最寄り駅・エリアメモ（任意・例：博多駅筑紫口から徒歩5分）" style="margin-top:6px;">
						</div>
						<div class="ym-form-group">
							<label class="ym-label">5. おすすめ時間帯</label>
							<div id="ym-time-push-group" class="ym-push-grid-2">${timePushBtns}</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">6. 遠征民の助かりタグ（複数選択可）</label>
							<div style="display:flex; flex-wrap:wrap; gap:8px; font-size:12px;">
								${Object.entries(HELP_TAGS).map(([k, l]) => `<label><input type="checkbox" name="ym_help_tag" value="${k}"> ${l}</label>`).join('')}
							</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">7. 一言メモ（必須・140字以内）</label>
							<textarea id="ym-form-comment" class="ym-textarea" rows="3" maxlength="140" placeholder="例：16時時点で待ちなし。回転が早くて開演前に助かります。" required></textarea>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">8. ニックネーム（任意）</label>
							<input type="text" id="ym-form-nickname" class="ym-input" maxlength="30" placeholder="未入力時は「名無しの遠征民」">
						</div>
						<button type="submit" id="ym-submit-btn" class="ym-submit-btn">登録して地図にピンを立てる</button>
					</form>
				</div>
			</div>

			<!-- 旅のしおり作成・編集モーダル -->
			<div id="ym-shiori-builder-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 id="ym-shiori-modal-title" class="ym-modal-title">📖 旅のしおりURLを発行する</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-shiori-builder-modal">×</button>
					</div>
					<form id="ym-shiori-builder-form">
						<div class="ym-form-group">
							<label class="ym-label">1. しおりタイトル（必須）</label>
							<input type="text" id="ym-shiori-title" class="ym-input" maxlength="80" placeholder="例：アピクラ福岡 2days遠征しおり" required>
						</div>
						<div class="ym-form-group" style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
							<div>
								<label class="ym-label">2. 日数（数日プラン対応）</label>
								<select id="ym-shiori-days" class="ym-select">
									<option value="1">1日間（日帰り）</option>
									<option value="2">2日間（1泊2日）</option>
									<option value="3">3日間（2泊3日）</option>
									<option value="4">4日間</option>
									<option value="5">5日間</option>
								</select>
							</div>
							<div style="display:flex; align-items:flex-end; padding-bottom:6px;">
								<label style="font-size:12px; font-weight:700;"><input type="checkbox" id="ym-shiori-public" checked> 🌐 みんなのプラン一覧に公開</label>
							</div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">3. 選んだお店・日程振り分け</label>
							<div id="ym-shiori-builder-items"></div>
						</div>
						<div class="ym-form-group">
							<label class="ym-label">4. しおり全体メモ（任意）</label>
							<input type="text" id="ym-shiori-note" class="ym-input" maxlength="140" placeholder="例：13時に博多駅集合！">
						</div>
						<div class="ym-form-group" style="background:#fefce8; padding:10px; border-radius:8px; border:1px solid #fde047;">
							<label class="ym-label">5. 編集・過去プラン呼び出し用の識別情報（必須）</label>
							<div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:5px;">
								<input type="text" id="ym-shiori-username" class="ym-input" maxlength="30" placeholder="ユーザー名（一意）" required>
								<input type="text" id="ym-shiori-password" class="ym-input" minlength="4" maxlength="16" placeholder="合言葉（4〜16文字）" required>
							</div>
							<div class="ym-note-muted">
								※メールアドレス不要！他のサービス（XやGoogle等）とは違う、このマップ専用の合言葉にしてください。忘れた場合は${adminDmHtml}へDMでご連絡ください。
							</div>
						</div>
						<button type="submit" id="ym-shiori-save-btn" class="ym-submit-btn">この内容でしおりURLを発行・保存</button>
					</form>
				</div>
			</div>

			<!-- マイしおり一覧呼び出しモーダル -->
			<div id="ym-myplans-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">🔑 マイしおり・過去プラン一覧を呼び出す</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-myplans-modal">×</button>
					</div>
					<form id="ym-auth-form" style="margin-bottom:12px;">
						<div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:8px;">
							<input type="text" id="ym-auth-username" class="ym-input" placeholder="ユーザー名" required>
							<input type="text" id="ym-auth-password" class="ym-input" placeholder="合言葉（4〜16文字）" required>
						</div>
						<button type="submit" class="ym-submit-btn">自分のしおり一覧を表示する</button>
						<p class="ym-note-muted" style="margin:6px 0 0;">
							※合言葉を忘れた場合は、試験運用中のため${adminDmHtml}へDMでご報告いただければ再設定します。
						</p>
					</form>
					<div id="ym-my-plans-list"></div>
				</div>
			</div>

			<!-- スポット詳細＆感想追記モーダル -->
			<div id="ym-detail-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">スポット詳細・感想レポ</h2>
						<button type="button" class="ym-close-btn" data-close-modal="ym-detail-modal">×</button>
					</div>
					<div id="ym-detail-body"></div>
				</div>
			</div>
		`;
	}
});