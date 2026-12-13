document.addEventListener('DOMContentLoaded', () => {
	const rootElement = document.getElementById('ym-app');
	if (!rootElement || typeof ymConfig === 'undefined') {
		return;
	}

	const MAP_CONSTANTS = {
		DEFAULT_CENTER: { lat: 35.6812, lng: 136.7671 },
		ZOOM_OVERVIEW: 5,
		ZOOM_VENUE_FOCUS: 14,
		ZOOM_SPOT_FOCUS: 16,
		ZOOM_MINI_MAP: 15,
		NEARBY_RADIUS_METERS: 1500,
		MAX_CANDIDATES: 8,
		MAX_COMMENT_LENGTH: 140
	};

	const JAPANESE_WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

	const CATEGORIES = {
		ramen: { label: 'ラーメン・麺類', shortLabel: 'ラーメン', icon: '🍜' },
		meibutsu: { label: '名物・ご当地', shortLabel: '名物・ご当地', icon: '🍱' },
		cafe: { label: '喫茶・カフェ', shortLabel: 'カフェ', icon: '☕' },
		food: { label: 'ご飯・居酒屋', shortLabel: 'ご飯・居酒屋', icon: '🍽️' },
		sightseeing: { label: '観光・暇つぶし', shortLabel: '観光', icon: '⛩️' },
		other: { label: 'その他', shortLabel: 'その他', icon: '・' }
	};

	const CATEGORY_SEARCH_KEYWORDS = {
		ramen: 'ラーメン 麺',
		meibutsu: '名物 郷土料理 お土産',
		cafe: '喫茶店 カフェ',
		food: '食堂 レストラン 居酒屋',
		sightseeing: '観光 神社 公園 商業施設',
		other: ''
	};

	const TIME_SLOTS = {
		before_live: { label: '開演前（昼〜夕方）', shortLabel: '開演前' },
		after_live: { label: '終演後（夜）', shortLabel: '終演後' },
		next_day: { label: '翌日・観光', shortLabel: '翌日' },
		anytime: { label: 'いつでも', shortLabel: 'いつでも' }
	};

	const SPOT_TYPE_META = {
		yorimichi: {
			label: '今回の寄り道',
			badgeClass: 'ym-badge-yorimichi',
			sharePrefix: '【遠征の寄り道】',
			placeholder: '例：16時時点で待ちなし。回転が早くて開演前に助かるラーメン屋。'
		},
		past_best: {
			label: '過去遠征の推し店',
			badgeClass: 'ym-badge-past',
			sharePrefix: '【過去遠征の推し店】',
			placeholder: '例：前回の遠征で行って最高だったお店。会場から歩いて行けます。'
		},
		local_rec: {
			label: '地元民のおすすめ',
			badgeClass: 'ym-badge-local',
			sharePrefix: '【地元民のおすすめ】',
			placeholder: '例：地元民が通う純喫茶。会場から徒歩10分で時間つぶしにも最適です。'
		}
	};

	const VISIT_STATUS_META = {
		visited_now: { label: '今回行ってきた', sharePrefix: '【行ってきたレポ】' },
		visited_past: { label: '前に行ったことある', sharePrefix: '【行ったことあるレポ】' }
	};

	const STORAGE_KEYS = {
		LIKED_SPOTS: 'ym_liked_spots',
		PICKED_SPOTS: 'ym_picked_spots'
	};

	const state = {
		venues: [],
		spots: [],
		blogs: [],
		selectedVenueId: 0,
		filterCategory: 'all',
		filterTimeSlot: 'all',
		activeTab: 'spots',
		focusedSpotId: null,
		selectedSpotType: 'yorimichi',
		selectedFormCategory: '',
		selectedFormTimeSlot: 'before_live',
		selectedPlace: null,
		activeDetailSpotId: null,
		pickedSpotIds: loadPickedSpotIds(),
		sharedPickIds: parsePicksFromUrl(),
		googleMap: null,
		activeMarkers: [],
		spotMarkerMap: {},
		activeInfoWindow: null,
		miniMap: null,
		miniMarkers: [],
		miniSelectedMarker: null,
		nearbyCache: {}
	};

	initApp();

	function initApp() {
		renderAppShell(rootElement);
		bindEventListeners();
		updatePickBarUi();
		loadInitialData();
	}

	async function loadInitialData() {
		try {
			const response = await fetch(`${ymConfig.restUrl}data`);
			const data = await response.json();

			state.venues = data.venues || [];
			state.spots = data.spots || [];
			state.blogs = data.blogs || [];

			populateVenueDropdowns();
			selectInitialVenueFromUrlOrDate();
			initGoogleMap();
			renderActiveTabPanel();
		} catch (error) {
			document.getElementById('ym-panel-content').innerHTML =
				'<p style="text-align:center; padding:20px;">データの読み込みに失敗しました。</p>';
		}
	}

	function selectInitialVenueFromUrlOrDate() {
		const params = new URLSearchParams(window.location.search);
		const urlVenueId = parseInt(params.get('venue') || '0', 10);
		if (urlVenueId > 0 && state.venues.some(v => v.id === urlVenueId)) {
			state.selectedVenueId = urlVenueId;
			document.getElementById('ym-venue-select').value = String(urlVenueId);
			return;
		}

		if (!ymConfig.serverToday || state.venues.length === 0) {
			return;
		}
		const today = ymConfig.serverToday;
		const matched = state.venues.find(venue => Array.isArray(venue.event_dates) && venue.event_dates.includes(today));
		if (matched) {
			state.selectedVenueId = matched.id;
			document.getElementById('ym-venue-select').value = String(matched.id);
		}
	}

	function initGoogleMap() {
		const mapContainer = document.getElementById('ym-google-map');
		const isGoogleMapsReady = ymConfig.hasApiKey && typeof google !== 'undefined' && google.maps;

		if (!isGoogleMapsReady) {
			mapContainer.innerHTML = `
				<div class="ym-map-placeholder">
					<strong>Google Maps プレビュー待機中</strong><br>
					管理画面「設定 ＞ 寄り道マップ設定」で Google Maps API キーを保存すると地図と店名検索が有効になります。
				</div>
			`;
			return;
		}

		state.googleMap = new google.maps.Map(mapContainer, {
			center: MAP_CONSTANTS.DEFAULT_CENTER,
			zoom: MAP_CONSTANTS.ZOOM_OVERVIEW,
			mapTypeControl: false,
			streetViewControl: false,
			clickableIcons: false
		});

		state.activeInfoWindow = new google.maps.InfoWindow();

		if (state.selectedVenueId > 0) {
			focusMapOnVenue(state.selectedVenueId);
		}
		refreshMapMarkers();
	}

	function refreshMapMarkers() {
		if (!state.googleMap) {
			return;
		}

		clearMarkers();
		plotVenueMarkers();
		plotSpotMarkers();
	}

	function clearMarkers() {
		state.activeMarkers.forEach(marker => marker.setMap(null));
		state.activeMarkers = [];
		state.spotMarkerMap = {};
		if (state.activeInfoWindow) {
			state.activeInfoWindow.close();
		}
	}

	function plotVenueMarkers() {
		state.venues.forEach(venue => {
			if (!venue.lat || !venue.lng) {
				return;
			}

			const dateLabel = formatVenueDateLabel(venue);
			const marker = new google.maps.Marker({
				position: { lat: venue.lat, lng: venue.lng },
				map: state.googleMap,
				title: `${venue.name}`,
				label: '⚡'
			});

			marker.addListener('click', () => {
				state.activeInfoWindow.setContent(
					`<div style="color:#111;"><strong>⚡ ${escapeHtml(venue.name)}</strong><br><small>${escapeHtml(dateLabel)}</small></div>`
				);
				state.activeInfoWindow.open(state.googleMap, marker);
			});
			state.activeMarkers.push(marker);
		});
	}

	function plotSpotMarkers() {
		getFilteredSpots().forEach(spot => {
			const marker = new google.maps.Marker({
				position: { lat: spot.lat, lng: spot.lng },
				map: state.googleMap,
				title: spot.place_name
			});

			marker.addListener('click', () => {
				openMapPinPreview(spot, marker);
			});

			state.activeMarkers.push(marker);
			state.spotMarkerMap[spot.id] = marker;
		});
	}

	function focusSpotOnMap(spotId) {
		const spot = state.spots.find(s => s.id === spotId);
		if (!spot) {
			return;
		}

		state.focusedSpotId = spot.id;
		renderActiveTabPanel();

		if (!state.googleMap) {
			return;
		}

		state.googleMap.panTo({ lat: spot.lat, lng: spot.lng });
		if (state.googleMap.getZoom() < MAP_CONSTANTS.ZOOM_SPOT_FOCUS) {
			state.googleMap.setZoom(MAP_CONSTANTS.ZOOM_SPOT_FOCUS);
		}

		const marker = state.spotMarkerMap[spot.id];
		if (marker) {
			marker.setAnimation(google.maps.Animation.BOUNCE);
			setTimeout(() => marker.setAnimation(null), 1400);
			openMapPinPreview(spot, marker);
		}
	}

	function openMapPinPreview(spot, marker) {
		if (!state.activeInfoWindow || !state.googleMap) {
			return;
		}

		const gmapDirUrl = buildGoogleMapsDirectionUrl(spot);
		const catObj = CATEGORIES[spot.category] || CATEGORIES.other;

		const contentHtml = `
			<div style="color:#0f172a; max-width:230px; font-family:sans-serif;">
				<div style="font-size:11px; color:#64748b; margin-bottom:2px;">${catObj.icon} ${escapeHtml(catObj.label)}</div>
				<strong style="font-size:14px; display:block; margin-bottom:4px;">${escapeHtml(spot.place_name)}</strong>
				<p style="margin:0 0 8px; font-size:12px; color:#334155; line-height:1.4;">${escapeHtml(spot.comment)}</p>
				<div style="display:flex; gap:6px; flex-wrap:wrap;">
					<a href="${gmapDirUrl}" target="_blank" rel="noopener" style="display:inline-block; padding:6px 10px; background:#0f172a; color:#fff; font-size:11.5px; font-weight:700; border-radius:6px; text-decoration:none;">
						Googleマップで経路 ↗
					</a>
					<button type="button" onclick="window.ymOpenDetailFromMap(${spot.id})" style="padding:6px 10px; background:#f1f5f9; color:#0f172a; border:1px solid #cbd5e1; font-size:11.5px; font-weight:700; border-radius:6px; cursor:pointer;">
						感想を見る・書く
					</button>
				</div>
			</div>
		`;

		state.activeInfoWindow.setContent(contentHtml);
		state.activeInfoWindow.open(state.googleMap, marker);
	}

	window.ymOpenDetailFromMap = spotId => openSpotDetailModal(spotId);

	function focusMapOnVenue(venueId) {
		if (!state.googleMap) {
			return;
		}

		const selectedVenue = state.venues.find(venue => venue.id === venueId);
		if (selectedVenue && selectedVenue.lat && selectedVenue.lng) {
			state.googleMap.panTo({ lat: selectedVenue.lat, lng: selectedVenue.lng });
			state.googleMap.setZoom(MAP_CONSTANTS.ZOOM_VENUE_FOCUS);
			return;
		}

		state.googleMap.setCenter(MAP_CONSTANTS.DEFAULT_CENTER);
		state.googleMap.setZoom(MAP_CONSTANTS.ZOOM_OVERVIEW);
	}

	// ==========================================================================
	// 会場プルダウンのラベル生成（日付＋曜日自動計算・「会場：」なし）
	// ==========================================================================

	function parseIsoDateLocal(isoStr) {
		const parts = String(isoStr || '').trim().split('-').map(Number);
		if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
			return null;
		}
		return new Date(parts[0], parts[1] - 1, parts[2]);
	}

	function extractIsoDatesFromVenue(venue) {
		if (Array.isArray(venue.event_dates) && venue.event_dates.length > 0) {
			return venue.event_dates.filter(Boolean);
		}

		// フォールバック：venue.dates（例: "2027/01/26-27, 03/04-05"）からYYYY-MM-DDを復元
		const raw = String(venue.dates || '').trim();
		if (!raw) {
			return [];
		}

		const yearMatch = raw.match(/^(\d{4})[/-]/);
		const baseYear = yearMatch ? parseInt(yearMatch[1], 10) : 2027;
		const results = [];

		raw.split(',').forEach(segment => {
			const clean = segment.trim().replace(/^\d{4}[/-]/, '');
			const rangeMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})\s*[-〜~]\s*(?:(\d{1,2})[/-])?(\d{1,2})/);
			if (rangeMatch) {
				const m1 = parseInt(rangeMatch[1], 10);
				const d1 = parseInt(rangeMatch[2], 10);
				const m2 = rangeMatch[3] ? parseInt(rangeMatch[3], 10) : m1;
				const d2 = parseInt(rangeMatch[4], 10);
				results.push(`${baseYear}-${String(m1).padStart(2, '0')}-${String(d1).padStart(2, '0')}`);
				results.push(`${baseYear}-${String(m2).padStart(2, '0')}-${String(d2).padStart(2, '0')}`);
				return;
			}
			const singleMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})/);
			if (singleMatch) {
				const m = parseInt(singleMatch[1], 10);
				const d = parseInt(singleMatch[2], 10);
				results.push(`${baseYear}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
			}
		});

		return results;
	}

	function formatVenueDateLabel(venue) {
		const isoList = extractIsoDatesFromVenue(venue);
		if (isoList.length === 0) {
			return String(venue.dates || '').trim();
		}

		const parsedDates = isoList
			.map(iso => ({ iso, dateObj: parseIsoDateLocal(iso) }))
			.filter(item => item.dateObj !== null);

		if (parsedDates.length === 0) {
			return String(venue.dates || '').trim();
		}

		const groups = [];
		parsedDates.forEach(item => {
			const prevGroup = groups[groups.length - 1];
			if (prevGroup) {
				const lastDate = prevGroup[prevGroup.length - 1].dateObj;
				const diffDays = Math.round((item.dateObj - lastDate) / 86400000);
				if (diffDays === 1) {
					prevGroup.push(item);
					return;
				}
			}
			groups.push([item]);
		});

		return groups.map(group => {
			const first = group[0].dateObj;
			const firstStr = `${first.getMonth() + 1}/${first.getDate()}(${JAPANESE_WEEKDAYS[first.getDay()]})`;
			if (group.length === 1) {
				return firstStr;
			}
			const last = group[group.length - 1].dateObj;
			const lastPart = first.getMonth() === last.getMonth()
				? `${last.getDate()}(${JAPANESE_WEEKDAYS[last.getDay()]})`
				: `${last.getMonth() + 1}/${last.getDate()}(${JAPANESE_WEEKDAYS[last.getDay()]})`;
			return `${firstStr}-${lastPart}`;
		}).join(', ');
	}

	function populateVenueDropdowns() {
		const headerSelect = document.getElementById('ym-venue-select');
		const modalSelect = document.getElementById('ym-form-venue');

		const countByVenue = {};
		state.spots.forEach(spot => {
			countByVenue[spot.venue_id] = (countByVenue[spot.venue_id] || 0) + 1;
		});

		headerSelect.innerHTML = `<option value="0">全会場表示 (${state.spots.length}件)</option>`;
		modalSelect.innerHTML = '<option value="0">-- まず会場を選択してください --</option>';

		state.venues.forEach(venue => {
			const count = countByVenue[venue.id] || 0;
			const dateLabel = formatVenueDateLabel(venue);
			const datePrefix = dateLabel ? `${dateLabel} ` : '';
			const headerLabel = `${datePrefix}${venue.name} (${count}件)`;
			const modalLabel = `${datePrefix}${venue.name}（${venue.prefecture}）`;

			headerSelect.insertAdjacentHTML('beforeend', `<option value="${venue.id}">${escapeHtml(headerLabel)}</option>`);
			modalSelect.insertAdjacentHTML('beforeend', `<option value="${venue.id}">${escapeHtml(modalLabel)}</option>`);
		});

		if (state.selectedVenueId > 0) {
			headerSelect.value = String(state.selectedVenueId);
		}
	}

	function getFilteredSpots() {
		if (state.sharedPickIds.length > 0) {
			return state.spots.filter(spot => state.sharedPickIds.includes(spot.id));
		}

		return state.spots.filter(spot => {
			const matchesVenue = state.selectedVenueId === 0 || spot.venue_id === state.selectedVenueId;
			const matchesCategory = state.filterCategory === 'all' || spot.category === state.filterCategory;
			const matchesTime = state.filterTimeSlot === 'all' || spot.time_slot === state.filterTimeSlot || spot.time_slot === 'anytime';
			return matchesVenue && matchesCategory && matchesTime;
		});
	}

	function renderActiveTabPanel() {
		const panelContainer = document.getElementById('ym-panel-content');
		if (state.activeTab === 'spots') {
			renderSpotsList(panelContainer);
			return;
		}
		renderBlogsList(panelContainer);
	}

	function renderSpotsList(container) {
		const filteredSpots = getFilteredSpots();
		const sharedBannerHtml = state.sharedPickIds.length > 0
			? `
				<div class="ym-picks-filter-banner">
					<span>共有されたマイリスト（${filteredSpots.length}件）を表示中</span>
					<button type="button" id="ym-clear-shared-picks" class="ym-gmap-btn">すべて表示に戻す</button>
				</div>
			`
			: '';

		if (filteredSpots.length === 0) {
			container.innerHTML = `
				${sharedBannerHtml}
				<div style="text-align:center; color:#64748b; padding:32px 12px;">
					<p style="margin:0; font-size:13px;">まだスポットが登録されていません。<br>右下の「＋ 寄り道を登録」から最初の1件をメモしてみませんか？</p>
				</div>
			`;
			return;
		}

		container.innerHTML = sharedBannerHtml + filteredSpots.map(createSpotCardHtml).join('');
	}

	function createSpotCardHtml(spot) {
		const typeMeta = SPOT_TYPE_META[spot.spot_type] || SPOT_TYPE_META.yorimichi;
		const catObj = CATEGORIES[spot.category] || CATEGORIES.other;
		const timeObj = TIME_SLOTS[spot.time_slot];
		const reportCount = Array.isArray(spot.reports) ? spot.reports.length : 0;
		const isLiked = isSpotLikedLocally(spot.id);
		const isPicked = state.pickedSpotIds.includes(spot.id);
		const isFocused = state.focusedSpotId === spot.id;

		return `
			<article class="ym-card ym-card-clickable ${isFocused ? 'is-focused' : ''}" data-spot-id="${spot.id}">
				<div class="ym-card-top-row">
					<div class="ym-card-badges">
						<span class="ym-badge ${typeMeta.badgeClass}">${typeMeta.label}</span>
						<span class="ym-badge">${catObj.icon} ${catObj.label}</span>
						${timeObj ? `<span class="ym-badge">${timeObj.shortLabel}</span>` : ''}
						${reportCount > 0 ? `<span class="ym-badge ym-badge-report-count">感想 ${reportCount}件</span>` : ''}
					</div>
					<button type="button" class="ym-pick-btn ${isPicked ? 'picked' : ''}" data-pick-spot-id="${spot.id}">
						${isPicked ? '★ リスト済' : '☆ リスト'}
					</button>
				</div>
				<h3 class="ym-place-name">${escapeHtml(spot.place_name)}</h3>
				<p class="ym-comment">${escapeHtml(spot.comment)}</p>
				<div class="ym-card-footer">
					<span>by ${escapeHtml(spot.nickname)}</span>
					<div class="ym-card-actions">
						<button type="button" class="ym-like-btn ${isLiked ? 'liked' : ''}" data-like-spot-id="${spot.id}">
							👍 助かった <span>${spot.likes_count || 0}</span>
						</button>
						<button type="button" class="ym-detail-open-btn" data-detail-spot-id="${spot.id}">
							詳細・感想追記
						</button>
					</div>
				</div>
			</article>
		`;
	}

	function renderBlogsList(container) {
		const filteredBlogs = state.blogs.filter(
			blog => state.selectedVenueId === 0 || blog.venue_id === 0 || blog.venue_id === state.selectedVenueId
		);

		const adminBlogCardHtml = ymConfig.mainBlogUrl
			? `
				<article class="ym-card" style="border-color:#94a3b8; background:#f8fafc;">
					<div class="ym-card-badges">
						<span class="ym-badge ym-badge-local">管理人の遠征記</span>
					</div>
					<h3 class="ym-place-name">
						<a href="${escapeHtml(ymConfig.mainBlogUrl)}" target="_blank" rel="noopener" class="ym-blog-title-link">
							寄り道遠征隊（管理人のライブ遠征・街歩き記録） ↗
						</a>
					</h3>
					<div class="ym-card-footer">
						<span>本館ブログにて過去の遠征記を公開中</span>
					</div>
				</article>
			`
			: '';

		const emptyNoticeHtml = filteredBlogs.length === 0
			? '<p style="text-align:center; color:#64748b; padding:12px 0; font-size:13px;">この会場の遠征記リンクはまだ登録されていません。</p>'
			: '';

		const blogCardsHtml = filteredBlogs.map(createBlogCardHtml).join('');
		const dmUrl = ymConfig.adminXId ? `https://x.com/${encodeURIComponent(ymConfig.adminXId)}` : 'https://x.com/';
		const dmLabel = ymConfig.adminXId ? `@${escapeHtml(ymConfig.adminXId)}` : 'X';

		container.innerHTML = `
			${adminBlogCardHtml}
			${emptyNoticeHtml}
			${blogCardsHtml}
			<div class="ym-card" style="text-align:center; border-style:dashed;">
				<p style="font-size:13px; margin:0 0 8px;">あなたの遠征記（note・ブログ等）も載せませんか？</p>
				<a href="${dmUrl}" target="_blank" rel="noopener" class="ym-gmap-btn">管理人のX（${dmLabel}）へDMで掲載申請する</a>
			</div>
		`;
	}

	function createBlogCardHtml(blog) {
		const badgeHtml = blog.is_admin
			? '<span class="ym-badge ym-badge-local">管理人の遠征記</span>'
			: '<span class="ym-badge ym-badge-yorimichi">遠征民の記録</span>';

		return `
			<article class="ym-card">
				<div class="ym-card-badges">${badgeHtml}</div>
				<h3 class="ym-place-name">
					<a href="${escapeHtml(blog.url)}" target="_blank" rel="noopener" class="ym-blog-title-link">
						${escapeHtml(blog.title)} ↗
					</a>
				</h3>
				<div class="ym-card-footer">
					<span>著者: ${escapeHtml(blog.author || '遠征民')}</span>
				</div>
			</article>
		`;
	}

	// ==========================================================================
	// マイリスト（★）選択・共有URLコピー・Googleマイマップ用CSVダウンロード
	// ==========================================================================

	function togglePickSpot(spotId) {
		const idx = state.pickedSpotIds.indexOf(spotId);
		if (idx >= 0) {
			state.pickedSpotIds.splice(idx, 1);
		} else {
			state.pickedSpotIds.push(spotId);
		}
		savePickedSpotIds(state.pickedSpotIds);
		updatePickBarUi();
		renderActiveTabPanel();
	}

	function clearAllPicks() {
		state.pickedSpotIds = [];
		savePickedSpotIds([]);
		updatePickBarUi();
		renderActiveTabPanel();
	}

	function updatePickBarUi() {
		const pickBar = document.getElementById('ym-pick-bar');
		const fabBtn = document.getElementById('ym-open-post-fab');
		const countLabel = document.getElementById('ym-pick-count-label');
		if (!pickBar || !fabBtn || !countLabel) {
			return;
		}

		const count = state.pickedSpotIds.length;
		if (count > 0) {
			countLabel.textContent = `★ ${count}件選択中`;
			pickBar.classList.add('open');
			fabBtn.classList.add('has-pick-bar');
		} else {
			pickBar.classList.remove('open');
			fabBtn.classList.remove('has-pick-bar');
		}
	}

	async function copyPickedShareUrl() {
		if (state.pickedSpotIds.length === 0) {
			return;
		}
		const baseUrl = ymConfig.pageUrl || window.location.href.split('?')[0];
		const shareUrl = `${baseUrl}?picks=${state.pickedSpotIds.join(',')}`;

		try {
			await navigator.clipboard.writeText(shareUrl);
			alert(`選んだ${state.pickedSpotIds.length}件のマイリストURLをコピーしました！\nLINEやXでそのまま共有できます。`);
		} catch (e) {
			prompt('以下のマイリストURLをコピーしてください：', shareUrl);
		}
	}

	function downloadPickedMyMapsCsv() {
		const pickedSpots = state.spots.filter(spot => state.pickedSpotIds.includes(spot.id));
		if (pickedSpots.length === 0) {
			return;
		}

		const headers = ['店舗名', '住所', '緯度', '経度', 'カテゴリー', 'おすすめメモ'];
		const rows = pickedSpots.map(spot => {
			const catObj = CATEGORIES[spot.category] || CATEGORIES.other;
			return [
				spot.place_name,
				spot.address || '',
				spot.lat,
				spot.lng,
				catObj.label,
				spot.comment
			].map(csvEscape).join(',');
		});

		const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
		const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
		const url = URL.createObjectURL(blob);

		const link = document.createElement('a');
		link.href = url;
		link.download = `yorimichi-mymaps-${pickedSpots.length}spots.csv`;
		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);
		URL.revokeObjectURL(url);
	}

	function csvEscape(val) {
		const str = String(val ?? '').replace(/"/g, '""');
		return `"${str}"`;
	}

	function loadPickedSpotIds() {
		try {
			const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.PICKED_SPOTS) || '[]');
			return Array.isArray(raw) ? raw.map(Number).filter(n => n > 0) : [];
		} catch (e) {
			return [];
		}
	}

	function savePickedSpotIds(ids) {
		try {
			localStorage.setItem(STORAGE_KEYS.PICKED_SPOTS, JSON.stringify(ids));
		} catch (e) {
			// ignore
		}
	}

	function parsePicksFromUrl() {
		const params = new URLSearchParams(window.location.search);
		const picksParam = params.get('picks');
		if (!picksParam) {
			return [];
		}
		return picksParam
			.split(',')
			.map(v => parseInt(v, 10))
			.filter(n => Number.isInteger(n) && n > 0);
	}

	// ==========================================================================
	// スポット詳細モーダル & 感想追記
	// ==========================================================================

	function openSpotDetailModal(spotId) {
		const spot = state.spots.find(item => item.id === spotId);
		if (!spot) {
			return;
		}

		state.activeDetailSpotId = spot.id;
		const typeMeta = SPOT_TYPE_META[spot.spot_type] || SPOT_TYPE_META.yorimichi;
		const catObj = CATEGORIES[spot.category] || CATEGORIES.other;
		const timeObj = TIME_SLOTS[spot.time_slot];
		const googleMapsUrl = buildGoogleMapsDirectionUrl(spot);
		const isLiked = isSpotLikedLocally(spot.id);
		const reports = Array.isArray(spot.reports) ? spot.reports : [];

		const reportsHtml = reports.length === 0
			? '<p style="font-size:12px; color:#64748b; margin:6px 0;">まだ感想レポはありません。行ったことがあれば最初の1行を残してみませんか？</p>'
			: reports.map(rep => {
				const vMeta = VISIT_STATUS_META[rep.visit_status] || VISIT_STATUS_META.visited_now;
				return `
					<div class="ym-report-item">
						<div class="ym-report-meta">
							<span class="ym-badge ym-badge-yorimichi">${vMeta.label}</span>
							<span>by ${escapeHtml(rep.nickname)}</span>
						</div>
						<div style="color:#1e293b; line-height:1.5;">${escapeHtml(rep.comment)}</div>
					</div>
				`;
			}).join('');

		const detailBody = document.getElementById('ym-detail-body');
		detailBody.innerHTML = `
			<div class="ym-detail-box">
				<div class="ym-card-badges">
					<span class="ym-badge ${typeMeta.badgeClass}">${typeMeta.label}</span>
					<span class="ym-badge">${catObj.icon} ${catObj.label}</span>
					${timeObj ? `<span class="ym-badge">${timeObj.label}</span>` : ''}
				</div>
				<h3 style="margin:6px 0; font-size:17px; color:#0f172a;">${escapeHtml(spot.place_name)}</h3>
				${spot.address ? `<p style="margin:0 0 8px; font-size:11px; color:#64748b;">${escapeHtml(spot.address)}</p>` : ''}
				<p style="margin:0 0 10px; font-size:13px; color:#1e293b; line-height:1.55;">${escapeHtml(spot.comment)}</p>
				<div class="ym-card-footer">
					<span>最初の投稿: ${escapeHtml(spot.nickname)}</span>
					<div class="ym-card-actions">
						<button type="button" class="ym-like-btn ${isLiked ? 'liked' : ''}" id="ym-detail-like-btn" data-like-spot-id="${spot.id}">
							👍 助かった <span id="ym-detail-like-count">${spot.likes_count || 0}</span>
						</button>
						<a href="${googleMapsUrl}" target="_blank" rel="noopener" class="ym-gmap-btn">Googleマップで経路を見る ↗</a>
					</div>
				</div>
			</div>

			<div class="ym-reports-section-title">
				<span>みんなの実際に行った感想（${reports.length}件）</span>
			</div>
			<div id="ym-detail-reports-list">${reportsHtml}</div>

			<div class="ym-report-form-box">
				<h4 style="margin:0 0 8px; font-size:13px; color:#0f172a;">実際に行った感想・現地レポを1行追記する</h4>
				<form id="ym-report-form">
					<div class="ym-form-group" style="display:flex; gap:12px; font-size:12px;">
						<label style="cursor:pointer;"><input type="radio" name="ym_visit_status" value="visited_now" checked> 今回行ってきた</label>
						<label style="cursor:pointer;"><input type="radio" name="ym_visit_status" value="visited_past"> 前に行ったことある</label>
					</div>
					<div class="ym-form-group">
						<textarea id="ym-report-comment" class="ym-textarea" rows="2" maxlength="${MAP_CONSTANTS.MAX_COMMENT_LENGTH}" placeholder="例：終演後でも並ばず入れた。名物の〇〇が最高でした（140字以内）" required></textarea>
					</div>
					<div class="ym-form-group">
						<input type="text" id="ym-report-nickname" class="ym-input" maxlength="40" placeholder="ニックネーム（任意・未入力時は名無しの遠征民）">
					</div>
					<button type="submit" id="ym-report-submit-btn" class="ym-submit-btn">感想を追記する</button>
				</form>
				<div id="ym-report-complete-box" style="display:none; text-align:center; padding-top:8px;">
					<p style="font-size:12px; font-weight:700; color:#0f172a; margin:0 0 6px;">感想を追記しました！</p>
					<a id="ym-report-x-share" href="#" target="_blank" rel="noopener" class="ym-x-share-btn">𝕏 で感想をシェアする</a>
				</div>
			</div>
		`;

		document.getElementById('ym-report-form').addEventListener('submit', handleReportSubmit);
		document.getElementById('ym-detail-modal').classList.add('open');
	}

	function closeSpotDetailModal() {
		document.getElementById('ym-detail-modal').classList.remove('open');
		state.activeDetailSpotId = null;
	}

	async function handleReportSubmit(event) {
		event.preventDefault();
		const spotId = state.activeDetailSpotId;
		if (!spotId) {
			return;
		}

		const submitBtn = document.getElementById('ym-report-submit-btn');
		const visitStatus = document.querySelector('input[name="ym_visit_status"]:checked').value;
		const comment = document.getElementById('ym-report-comment').value.trim();
		const nickname = document.getElementById('ym-report-nickname').value.trim();

		submitBtn.disabled = true;
		submitBtn.textContent = '送信中...';

		try {
			const response = await fetch(`${ymConfig.restUrl}spots/${spotId}/reports`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'X-WP-Nonce': ymConfig.nonce
				},
				body: JSON.stringify({
					visit_status: visitStatus,
					comment,
					nickname
				})
			});

			const result = await response.json();
			if (!response.ok) {
				alert(result.message || '感想の追記に失敗しました。');
				return;
			}

			const targetSpot = state.spots.find(s => s.id === spotId);
			if (targetSpot) {
				if (!Array.isArray(targetSpot.reports)) {
					targetSpot.reports = [];
				}
				targetSpot.reports.push(result.report);
				renderActiveTabPanel();
				openSpotDetailModal(spotId);

				const shareBox = document.getElementById('ym-report-complete-box');
				const shareLink = document.getElementById('ym-report-x-share');
				if (shareBox && shareLink) {
					shareLink.href = buildReportXShareUrl(targetSpot, result.report);
					shareBox.style.display = 'block';
				}
			}
		} catch (error) {
			alert('通信エラーが発生しました。');
		} finally {
			if (submitBtn) {
				submitBtn.disabled = false;
				submitBtn.textContent = '感想を追記する';
			}
		}
	}

	function buildReportXShareUrl(spot, report) {
		const vMeta = VISIT_STATUS_META[report.visit_status] || VISIT_STATUS_META.visited_now;
		const lines = [
			`${vMeta.sharePrefix}『${spot.place_name}』`,
			`「${report.comment}」`,
			`${ymConfig.siteTitle}に感想を追記しました`,
			ymConfig.pageUrl,
			ymConfig.hashtag
		];
		return `https://twitter.com/intent/tweet?text=${encodeURIComponent(lines.join('\n'))}`;
	}

	async function handleLikeSpot(spotId) {
		if (isSpotLikedLocally(spotId)) {
			return;
		}
		markSpotLikedLocally(spotId);

		const targetSpot = state.spots.find(s => s.id === spotId);
		if (targetSpot) {
			targetSpot.likes_count = (targetSpot.likes_count || 0) + 1;
			renderActiveTabPanel();
			const detailCountEl = document.getElementById('ym-detail-like-count');
			const detailBtnEl = document.getElementById('ym-detail-like-btn');
			if (detailCountEl && detailBtnEl) {
				detailCountEl.textContent = String(targetSpot.likes_count);
				detailBtnEl.classList.add('liked');
			}
		}

		try {
			const response = await fetch(`${ymConfig.restUrl}spots/${spotId}/like`, {
				method: 'POST',
				headers: {
					'X-WP-Nonce': ymConfig.nonce
				}
			});
			const result = await response.json();
			if (response.ok && targetSpot && typeof result.likes_count === 'number') {
				targetSpot.likes_count = result.likes_count;
				renderActiveTabPanel();
			}
		} catch (error) {
			// ignore
		}
	}

	function isSpotLikedLocally(spotId) {
		try {
			const liked = JSON.parse(localStorage.getItem(STORAGE_KEYS.LIKED_SPOTS) || '[]');
			return liked.includes(spotId);
		} catch (e) {
			return false;
		}
	}

	function markSpotLikedLocally(spotId) {
		try {
			const liked = JSON.parse(localStorage.getItem(STORAGE_KEYS.LIKED_SPOTS) || '[]');
			if (!liked.includes(spotId)) {
				liked.push(spotId);
				localStorage.setItem(STORAGE_KEYS.LIKED_SPOTS, JSON.stringify(liked));
			}
		} catch (e) {
			// ignore
		}
	}

	// ==========================================================================
	// 投稿モーダル：プッシュボタン選択 + 会場 → カテゴリー → ミニマップ候補検索
	// ==========================================================================

	function initModalMiniMap() {
		const miniMapEl = document.getElementById('ym-modal-mini-map');
		const isGoogleMapsReady = ymConfig.hasApiKey && typeof google !== 'undefined' && google.maps;

		if (!isGoogleMapsReady) {
			miniMapEl.innerHTML = '<div style="padding:20px; text-align:center; font-size:12px; color:#64748b;">APIキー設定後にミニマップと周辺候補が表示されます</div>';
			return;
		}

		if (!state.miniMap) {
			state.miniMap = new google.maps.Map(miniMapEl, {
				center: MAP_CONSTANTS.DEFAULT_CENTER,
				zoom: MAP_CONSTANTS.ZOOM_MINI_MAP,
				mapTypeControl: false,
				streetViewControl: false,
				fullscreenControl: false
			});

			if (google.maps.places) {
				const searchInput = document.getElementById('ym-place-search');
				const autocomplete = new google.maps.places.Autocomplete(searchInput, {
					componentRestrictions: { country: 'jp' },
					fields: ['name', 'formatted_address', 'geometry', 'place_id']
				});

				autocomplete.addListener('place_changed', () => {
					const place = autocomplete.getPlace();
					if (!place.geometry || !place.geometry.location) {
						return;
					}
					selectPlaceCandidate({
						place_name: place.name,
						address: place.formatted_address || '',
						google_place_id: place.place_id || '',
						lat: place.geometry.location.lat(),
						lng: place.geometry.location.lng()
					});
				});
			}
		}

		setTimeout(() => {
			google.maps.event.trigger(state.miniMap, 'resize');
			updateMiniMapAndCandidates();
		}, 100);
	}

	function clearMiniMapMarkers() {
		state.miniMarkers.forEach(m => m.setMap(null));
		state.miniMarkers = [];
		if (state.miniSelectedMarker) {
			state.miniSelectedMarker.setMap(null);
			state.miniSelectedMarker = null;
		}
	}

	function updateMiniMapAndCandidates() {
		const venueId = parseInt(document.getElementById('ym-form-venue').value, 10) || 0;
		const category = state.selectedFormCategory;
		const candidatesWrap = document.getElementById('ym-candidates-wrap');
		const candidatesGrid = document.getElementById('ym-candidates-grid');

		clearMiniMapMarkers();

		const venue = state.venues.find(v => v.id === venueId);
		if (!venue || !venue.lat || !venue.lng) {
			candidatesWrap.style.display = 'none';
			return;
		}

		if (state.miniMap) {
			const venuePos = { lat: venue.lat, lng: venue.lng };
			state.miniMap.setCenter(venuePos);
			state.miniMap.setZoom(MAP_CONSTANTS.ZOOM_MINI_MAP);

			const venueMarker = new google.maps.Marker({
				position: venuePos,
				map: state.miniMap,
				label: '⚡',
				title: venue.name
			});
			state.miniMarkers.push(venueMarker);
		}

		if (!category || category === 'other' || !state.miniMap || !google.maps.places) {
			candidatesWrap.style.display = 'none';
			return;
		}

		const cacheKey = `${venue.id}_${category}`;
		if (state.nearbyCache[cacheKey]) {
			renderNearbyCandidates(state.nearbyCache[cacheKey]);
			return;
		}

		candidatesWrap.style.display = 'block';
		candidatesGrid.innerHTML = '<span style="font-size:11px; color:#64748b;">周辺の候補を探しています...</span>';

		const service = new google.maps.places.PlacesService(state.miniMap);
		service.nearbySearch(
			{
				location: { lat: venue.lat, lng: venue.lng },
				radius: MAP_CONSTANTS.NEARBY_RADIUS_METERS,
				keyword: CATEGORY_SEARCH_KEYWORDS[category] || ''
			},
			(results, status) => {
				if (status !== google.maps.places.PlacesServiceStatus.OK || !Array.isArray(results) || results.length === 0) {
					candidatesGrid.innerHTML = '<span style="font-size:11px; color:#64748b;">周辺候補が見つかりませんでした。下の検索ボックスから店名を入力してください。</span>';
					return;
				}

				const formatted = results.slice(0, MAP_CONSTANTS.MAX_CANDIDATES).map(item => ({
					place_name: item.name,
					address: item.vicinity || '',
					google_place_id: item.place_id || '',
					lat: item.geometry.location.lat(),
					lng: item.geometry.location.lng()
				}));

				state.nearbyCache[cacheKey] = formatted;
				renderNearbyCandidates(formatted);
			}
		);
	}

	function renderNearbyCandidates(candidates) {
		const candidatesWrap = document.getElementById('ym-candidates-wrap');
		const candidatesGrid = document.getElementById('ym-candidates-grid');

		candidatesWrap.style.display = 'block';
		candidatesGrid.innerHTML = '';

		candidates.forEach(item => {
			const chip = document.createElement('button');
			chip.type = 'button';
			chip.className = 'ym-candidate-chip';
			chip.textContent = item.place_name;
			chip.addEventListener('click', () => {
				document.querySelectorAll('.ym-candidate-chip').forEach(c => c.classList.remove('selected'));
				chip.classList.add('selected');
				selectPlaceCandidate(item);
			});
			candidatesGrid.appendChild(chip);

			if (state.miniMap) {
				const marker = new google.maps.Marker({
					position: { lat: item.lat, lng: item.lng },
					map: state.miniMap,
					title: item.place_name,
					opacity: 0.85
				});
				marker.addListener('click', () => {
					chip.click();
				});
				state.miniMarkers.push(marker);
			}
		});
	}

	function selectPlaceCandidate(placeObj) {
		state.selectedPlace = placeObj;
		document.getElementById('ym-place-search').value = placeObj.place_name;

		const infoBox = document.getElementById('ym-selected-place-info');
		infoBox.innerHTML = `
			<div class="ym-selected-place-card">
				<strong>選択中: ${escapeHtml(placeObj.place_name)}</strong><br>
				<small>${escapeHtml(placeObj.address || '座標取得済み')}</small>
			</div>
		`;

		if (state.miniMap && placeObj.lat && placeObj.lng) {
			const pos = { lat: placeObj.lat, lng: placeObj.lng };
			state.miniMap.panTo(pos);
			if (state.miniSelectedMarker) {
				state.miniSelectedMarker.setMap(null);
			}
			state.miniSelectedMarker = new google.maps.Marker({
				position: pos,
				map: state.miniMap,
				title: placeObj.place_name
			});
		}
	}

	// ==========================================================================
	// イベントバインド & フォーム送信
	// ==========================================================================

	function openHelpModal() {
		document.getElementById('ym-help-modal').classList.add('open');
	}

	function closeHelpModal() {
		document.getElementById('ym-help-modal').classList.remove('open');
	}

	function bindEventListeners() {
		document.getElementById('ym-venue-select').addEventListener('change', event => {
			state.selectedVenueId = parseInt(event.target.value, 10) || 0;
			state.focusedSpotId = null;
			focusMapOnVenue(state.selectedVenueId);
			refreshMapMarkers();
			renderActiveTabPanel();
		});

		// カテゴリーチップ行
		document.getElementById('ym-cat-filter-row').addEventListener('click', event => {
			const catBtn = event.target.closest('[data-filter-cat]');
			if (!catBtn) {
				return;
			}
			state.filterCategory = catBtn.dataset.filterCat;
			document.querySelectorAll('[data-filter-cat]').forEach(b => b.classList.remove('active'));
			catBtn.classList.add('active');
			refreshMapMarkers();
			renderActiveTabPanel();
		});

		// 時間帯チップ行
		document.getElementById('ym-time-filter-row').addEventListener('click', event => {
			const timeBtn = event.target.closest('[data-filter-time]');
			if (!timeBtn) {
				return;
			}
			state.filterTimeSlot = timeBtn.dataset.filterTime;
			document.querySelectorAll('[data-filter-time]').forEach(b => b.classList.remove('active'));
			timeBtn.classList.add('active');
			refreshMapMarkers();
			renderActiveTabPanel();
		});

		// 使い方ヘルプモーダル（ヘッダーボタン＆会場横補助ボタン）
		document.getElementById('ym-open-help').addEventListener('click', openHelpModal);
		document.getElementById('ym-open-help-sub').addEventListener('click', openHelpModal);
		document.getElementById('ym-close-help-modal').addEventListener('click', closeHelpModal);

		document.querySelectorAll('.ym-tab-btn').forEach(btn => {
			btn.addEventListener('click', () => {
				document.querySelectorAll('.ym-tab-btn').forEach(b => b.classList.remove('active'));
				btn.classList.add('active');
				state.activeTab = btn.dataset.tab;
				renderActiveTabPanel();
			});
		});

		document.getElementById('ym-panel-content').addEventListener('click', event => {
			if (event.target.id === 'ym-clear-shared-picks') {
				state.sharedPickIds = [];
				window.history.replaceState({}, '', window.location.pathname);
				refreshMapMarkers();
				renderActiveTabPanel();
				return;
			}

			const pickBtn = event.target.closest('.ym-pick-btn');
			if (pickBtn) {
				event.stopPropagation();
				const spotId = parseInt(pickBtn.dataset.pickSpotId, 10);
				if (spotId) {
					togglePickSpot(spotId);
				}
				return;
			}

			const likeBtn = event.target.closest('.ym-like-btn');
			if (likeBtn) {
				event.stopPropagation();
				const spotId = parseInt(likeBtn.dataset.likeSpotId, 10);
				if (spotId) {
					handleLikeSpot(spotId);
				}
				return;
			}

			const detailBtn = event.target.closest('.ym-detail-open-btn');
			if (detailBtn) {
				event.stopPropagation();
				const spotId = parseInt(detailBtn.dataset.detailSpotId, 10);
				if (spotId) {
					focusSpotOnMap(spotId);
					openSpotDetailModal(spotId);
				}
				return;
			}

			const card = event.target.closest('.ym-card-clickable');
			if (card) {
				const spotId = parseInt(card.dataset.spotId, 10);
				if (spotId) {
					focusSpotOnMap(spotId);
				}
			}
		});

		// 下部マイリストバー操作
		document.getElementById('ym-copy-picks-url').addEventListener('click', copyPickedShareUrl);
		document.getElementById('ym-export-mymaps-csv').addEventListener('click', downloadPickedMyMapsCsv);
		document.getElementById('ym-clear-picks-btn').addEventListener('click', clearAllPicks);

		// 右下フローティング投稿ボタン
		document.getElementById('ym-open-post-fab').addEventListener('click', openPostModal);
		document.getElementById('ym-close-modal').addEventListener('click', closePostModal);
		document.getElementById('ym-close-detail-modal').addEventListener('click', closeSpotDetailModal);

		document.getElementById('ym-detail-body').addEventListener('click', event => {
			const likeBtn = event.target.closest('#ym-detail-like-btn');
			if (likeBtn) {
				const spotId = parseInt(likeBtn.dataset.likeSpotId, 10);
				if (spotId) {
					handleLikeSpot(spotId);
				}
			}
		});

		// モーダル内のプッシュボタン（投稿タイプ）
		document.getElementById('ym-type-push-group').addEventListener('click', event => {
			const btn = event.target.closest('.ym-push-btn');
			if (!btn) {
				return;
			}
			document.querySelectorAll('#ym-type-push-group .ym-push-btn').forEach(b => b.classList.remove('selected'));
			btn.classList.add('selected');
			state.selectedSpotType = btn.dataset.spotType;
			const meta = SPOT_TYPE_META[state.selectedSpotType] || SPOT_TYPE_META.yorimichi;
			document.getElementById('ym-form-comment').placeholder = meta.placeholder;
		});

		// モーダル内のプッシュボタン（カテゴリー）
		document.getElementById('ym-cat-push-group').addEventListener('click', event => {
			const btn = event.target.closest('.ym-push-btn');
			if (!btn) {
				return;
			}
			document.querySelectorAll('#ym-cat-push-group .ym-push-btn').forEach(b => b.classList.remove('selected'));
			btn.classList.add('selected');
			state.selectedFormCategory = btn.dataset.category;
			updateMiniMapAndCandidates();
		});

		// モーダル内のプッシュボタン（時間帯）
		document.getElementById('ym-time-push-group').addEventListener('click', event => {
			const btn = event.target.closest('.ym-push-btn');
			if (!btn) {
				return;
			}
			document.querySelectorAll('#ym-time-push-group .ym-push-btn').forEach(b => b.classList.remove('selected'));
			btn.classList.add('selected');
			state.selectedFormTimeSlot = btn.dataset.timeSlot;
		});

		document.getElementById('ym-form-venue').addEventListener('change', updateMiniMapAndCandidates);

		document.getElementById('ym-form-comment').addEventListener('input', event => {
			document.getElementById('ym-char-count').textContent =
				`${event.target.value.length} / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}`;
		});

		document.getElementById('ym-spot-form').addEventListener('submit', handleCreateSpotSubmit);
	}

	function openPostModal() {
		state.selectedPlace = null;
		state.selectedSpotType = 'yorimichi';
		state.selectedFormCategory = '';
		state.selectedFormTimeSlot = 'before_live';

		const formEl = document.getElementById('ym-spot-form');
		formEl.reset();
		formEl.style.display = 'block';
		document.getElementById('ym-complete-box').style.display = 'none';
		document.getElementById('ym-selected-place-info').innerHTML = '';
		document.getElementById('ym-candidates-wrap').style.display = 'none';
		document.getElementById('ym-char-count').textContent = `0 / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}`;

		document.querySelectorAll('#ym-type-push-group .ym-push-btn').forEach(b => {
			b.classList.toggle('selected', b.dataset.spotType === 'yorimichi');
		});
		document.querySelectorAll('#ym-cat-push-group .ym-push-btn').forEach(b => b.classList.remove('selected'));
		document.querySelectorAll('#ym-time-push-group .ym-push-btn').forEach(b => {
			b.classList.toggle('selected', b.dataset.timeSlot === 'before_live');
		});
		document.getElementById('ym-form-comment').placeholder = SPOT_TYPE_META.yorimichi.placeholder;

		if (state.selectedVenueId > 0) {
			document.getElementById('ym-form-venue').value = String(state.selectedVenueId);
		}

		document.getElementById('ym-post-modal').classList.add('open');
		initModalMiniMap();
	}

	function closePostModal() {
		document.getElementById('ym-post-modal').classList.remove('open');
	}

	async function handleCreateSpotSubmit(event) {
		event.preventDefault();
		const submitBtn = document.getElementById('ym-submit-btn');
		const venueId = parseInt(document.getElementById('ym-form-venue').value, 10) || 0;
		const category = state.selectedFormCategory;

		if (!venueId) {
			alert('最寄り会場を選択してください。');
			return;
		}
		if (!category) {
			alert('カテゴリーのボタンを選択してください。');
			return;
		}

		const venue = state.venues.find(v => v.id === venueId);
		const typedName = document.getElementById('ym-place-search').value.trim();

		const placeData = state.selectedPlace || {
			place_name: typedName,
			address: '',
			google_place_id: '',
			lat: venue ? venue.lat : MAP_CONSTANTS.DEFAULT_CENTER.lat,
			lng: venue ? venue.lng : MAP_CONSTANTS.DEFAULT_CENTER.lng
		};

		if (!placeData.place_name) {
			alert('お店・スポットを候補から選ぶか店名を入力してください。');
			return;
		}

		const payload = {
			...placeData,
			venue_id: venueId,
			spot_type: state.selectedSpotType,
			category,
			time_slot: state.selectedFormTimeSlot,
			comment: document.getElementById('ym-form-comment').value.trim(),
			nickname: document.getElementById('ym-form-nickname').value.trim()
		};

		submitBtn.disabled = true;
		submitBtn.textContent = '登録中...';

		try {
			const response = await fetch(`${ymConfig.restUrl}spots`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'X-WP-Nonce': ymConfig.nonce
				},
				body: JSON.stringify(payload)
			});

			const result = await response.json();
			if (!response.ok) {
				alert(result.message || '登録に失敗しました。');
				return;
			}

			state.spots.unshift(result.spot);
			populateVenueDropdowns();
			refreshMapMarkers();
			renderActiveTabPanel();

			const typeMeta = SPOT_TYPE_META[state.selectedSpotType] || SPOT_TYPE_META.yorimichi;
			const tweetLines = [
				`${typeMeta.sharePrefix}『${result.spot.place_name}』`,
				`「${result.spot.comment}」`,
				`${ymConfig.siteTitle}に登録しました`,
				ymConfig.pageUrl,
				ymConfig.hashtag
			];
			document.getElementById('ym-x-share-link').href =
				`https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetLines.join('\n'))}`;

			document.getElementById('ym-spot-form').style.display = 'none';
			document.getElementById('ym-complete-box').style.display = 'block';
		} catch (error) {
			alert('通信エラーが発生しました。');
		} finally {
			submitBtn.disabled = false;
			submitBtn.textContent = 'マップにピンを立てる';
		}
	}

	function buildGoogleMapsDirectionUrl(spot) {
		const dest = encodeURIComponent(`${spot.place_name} ${spot.address || ''}`.trim());
		let url = `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=walking`;
		if (spot.google_place_id) {
			url += `&destination_place_id=${encodeURIComponent(spot.google_place_id)}`;
		}
		return url;
	}

	function escapeHtml(value) {
		return String(value || '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	function renderAppShell(container) {
		const categoryFilterChipsHtml = Object.entries(CATEGORIES)
			.map(([key, obj]) => `<button type="button" class="ym-filter-chip" data-filter-cat="${key}">${obj.icon} ${obj.shortLabel}</button>`)
			.join('');

		const timeFilterChipsHtml = Object.entries(TIME_SLOTS)
			.map(([key, obj]) => `<button type="button" class="ym-filter-chip" data-filter-time="${key}">${obj.shortLabel}</button>`)
			.join('');

		const categoryPushButtonsHtml = Object.entries(CATEGORIES)
			.map(([key, obj]) => `<button type="button" class="ym-push-btn" data-category="${key}">${obj.icon} ${obj.label}</button>`)
			.join('');

		const timeSlotPushButtonsHtml = Object.entries(TIME_SLOTS)
			.map(([key, obj]) => `<button type="button" class="ym-push-btn ${key === 'before_live' ? 'selected' : ''}" data-time-slot="${key}">${obj.label}</button>`)
			.join('');

		container.innerHTML = `
			<div class="ym-app-shell">
				<div class="ym-scroll-body">
					<!-- タイトル行：スクロールすると自然に上へ消えて画面から外れる -->
					<header class="ym-brand-header">
						<div class="ym-brand-title-group">
							<h1 class="ym-title">⚡ ${escapeHtml(ymConfig.siteTitle)}</h1>
							<p class="ym-unofficial-sub">※ファンによる非公式・個人運営の共有マップです</p>
						</div>
						<button type="button" id="ym-open-help" class="ym-help-btn">？ 使い方</button>
					</header>

					<!-- タイトルが消えた後、画面最上部にピタッと固定される「絞り込み＋地図」 -->
					<div class="ym-sticky-dock">
						<div class="ym-filter-area">
							<div class="ym-venue-row">
								<select id="ym-venue-select" class="ym-select">
									<option value="0">全会場表示</option>
								</select>
								<button type="button" id="ym-open-help-sub" class="ym-mini-help-btn" aria-label="使い方を開く">？</button>
							</div>
							<div class="ym-chip-row-wrap">
								<div id="ym-cat-filter-row" class="ym-chip-scroll-row">
									<span class="ym-row-tag">種類:</span>
									<button type="button" class="ym-filter-chip active" data-filter-cat="all">すべて</button>
									${categoryFilterChipsHtml}
								</div>
							</div>
							<div class="ym-chip-row-wrap">
								<div id="ym-time-filter-row" class="ym-chip-scroll-row">
									<span class="ym-row-tag">時間:</span>
									<button type="button" class="ym-filter-chip active" data-filter-time="all">すべて</button>
									${timeFilterChipsHtml}
								</div>
							</div>
						</div>

						<div class="ym-map-wrap">
							<div id="ym-google-map"></div>
						</div>
					</div>

					<!-- 下部リスト領域（固定された地図の下をスクロール） -->
					<div class="ym-tabs">
						<button type="button" class="ym-tab-btn active" data-tab="spots">みんなの寄り道</button>
						<button type="button" class="ym-tab-btn" data-tab="blogs">遠征記リンク集</button>
					</div>

					<main id="ym-panel-content" class="ym-panel"></main>

					<footer class="ym-footer-note">
						※本サイトは『ずっと真夜中でいいのに。』を応援するファンによる非公式・個人運営の共有マップです。公式とは一切関係ありません。
					</footer>
				</div>
			</div>

			<!-- 右下フローティング投稿ボタン -->
			<button type="button" id="ym-open-post-fab" class="ym-fab-btn">＋ 寄り道を登録</button>

			<!-- ★マイリスト選択時に下部に出現するバー -->
			<div id="ym-pick-bar" class="ym-pick-bar">
				<div class="ym-pick-bar-inner">
					<span id="ym-pick-count-label" class="ym-pick-count-label">★ 0件選択中</span>
					<div class="ym-pick-bar-actions">
						<button type="button" id="ym-copy-picks-url" class="ym-pick-action-btn">共有URLをコピー</button>
						<button type="button" id="ym-export-mymaps-csv" class="ym-pick-action-btn">マイマップ用CSV保存</button>
						<button type="button" id="ym-clear-picks-btn" class="ym-pick-clear-btn">解除</button>
					</div>
				</div>
			</div>

			<!-- 使い方モーダル（？ボタンから開く） -->
			<div id="ym-help-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">このマップの使い方</h2>
						<button type="button" id="ym-close-help-modal" class="ym-close-btn">×</button>
					</div>
					<ul class="ym-help-list">
						<li><strong>ログイン不要・誰でも10秒で追加OK：</strong>右下の「＋ 寄り道を登録」から、開演前の腹ごしらえや暇つぶしスポットを1行メモ感覚でピン留めできます。</li>
						<li><strong>リストをタップして地図で確認：</strong>気になるお店をタップすると上の地図にピンが立ち、そのままGoogleマップで徒歩経路を開けます。</li>
						<li><strong>行った感想を追記できる：</strong>「詳細・感想追記」から、実際に行った人のリアルな現地レポをぶら下げられます。</li>
						<li><strong>★ マイリスト機能：</strong>気になるお店の「☆ リスト」を押すと、専用URLのコピーやGoogleマイマップ用CSVの書き出しができます。</li>
					</ul>
					<p style="margin:12px 0 0; font-size:11px; color:#64748b; border-top:1px solid #e2e8f0; padding-top:10px;">
						※『ずっと真夜中でいいのに。』を応援するファンによる非公式・個人運営サイトです。公式とは一切関係ありません。
					</p>
				</div>
			</div>

			<!-- 新規スポット投稿モーダル -->
			<div id="ym-post-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">寄り道スポットを登録する</h2>
						<button type="button" id="ym-close-modal" class="ym-close-btn">×</button>
					</div>

					<form id="ym-spot-form">
						<div class="ym-form-group">
							<label class="ym-label">1. 投稿タイプを選択</label>
							<div id="ym-type-push-group" class="ym-push-grid-3">
								<button type="button" class="ym-push-btn selected" data-spot-type="yorimichi">今回の寄り道</button>
								<button type="button" class="ym-push-btn" data-spot-type="past_best">過去遠征の推し店</button>
								<button type="button" class="ym-push-btn" data-spot-type="local_rec">地元民のおすすめ</button>
							</div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">2. 最寄り会場を選択（必須）</label>
							<select id="ym-form-venue" class="ym-select" required></select>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">3. カテゴリーを選択（必須・周辺候補がミニマップに出ます）</label>
							<div id="ym-cat-push-group" class="ym-push-grid-3">
								${categoryPushButtonsHtml}
							</div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">4. お店・スポットを選択または検索（必須）</label>
							<div class="ym-mini-map-box">
								<div id="ym-modal-mini-map"></div>
							</div>

							<div id="ym-candidates-wrap" class="ym-candidates-box" style="display:none;">
								<div style="font-size:11.5px; font-weight:700; color:#0f172a;">もしかしてこのお店？（タップで確定）</div>
								<div id="ym-candidates-grid" class="ym-candidates-grid"></div>
							</div>

							<div style="margin-top:8px;">
								<input type="text" id="ym-place-search" class="ym-input" placeholder="候補にない場合は店名を入力して検索" required>
							</div>
							<div id="ym-selected-place-info"></div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">5. おすすめ時間帯</label>
							<div id="ym-time-push-group" class="ym-push-grid-2">
								${timeSlotPushButtonsHtml}
							</div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">6. 一言メモ（必須・${MAP_CONSTANTS.MAX_COMMENT_LENGTH}文字以内）</label>
							<textarea id="ym-form-comment" class="ym-textarea" rows="3" maxlength="${MAP_CONSTANTS.MAX_COMMENT_LENGTH}" required></textarea>
							<div id="ym-char-count" style="font-size:11px; text-align:right; color:#64748b;">0 / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}</div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">7. ニックネーム（任意）</label>
							<input type="text" id="ym-form-nickname" class="ym-input" maxlength="40" placeholder="未入力時は「名無しの遠征民」になります">
						</div>

						<button type="submit" id="ym-submit-btn" class="ym-submit-btn">マップにピンを立てる</button>
					</form>

					<div id="ym-complete-box" style="display:none; text-align:center; padding:16px 0;">
						<h3 style="margin:0 0 6px; font-size:16px;">マップに登録しました！</h3>
						<p style="font-size:12.5px; color:#475569;">Xにポストして遠征仲間にシェアしよう！</p>
						<a id="ym-x-share-link" href="#" target="_blank" rel="noopener" class="ym-x-share-btn">𝕏 でポストしてみんなに教える</a>
					</div>
				</div>
			</div>

			<!-- スポット詳細＆感想追記モーダル -->
			<div id="ym-detail-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">スポット詳細・現地レポ</h2>
						<button type="button" id="ym-close-detail-modal" class="ym-close-btn">×</button>
					</div>
					<div id="ym-detail-body"></div>
				</div>
			</div>
		`;
	}
});