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
		ZOOM_MINI_VENUE: 14,
		ZOOM_MINI_PLACE: 16,
		NEARBY_SEARCH_RADIUS_METERS: 1500,
		MAX_NEARBY_CANDIDATES: 8,
		MAX_COMMENT_LENGTH: 140,
		MAX_QUEUE_ITEMS: 10,
		MAX_GOOGLE_ROUTE_WAYPOINTS: 8
	};

	const CATEGORIES = {
		ramen: { label: '🍜 ラーメン・麺類', keyword: 'ラーメン 麺', placeType: 'restaurant' },
		meibutsu: { label: '🍱 名物・ご当地グルメ', keyword: '名物 郷土料理 お土産', placeType: 'restaurant' },
		cafe: { label: '☕ 喫茶店・カフェ', keyword: '喫茶店 カフェ', placeType: 'cafe' },
		food: { label: '🍽️ ご飯・居酒屋', keyword: '食堂 居酒屋 定食', placeType: 'restaurant' },
		sightseeing: { label: '⛩️ 観光・暇つぶし', keyword: '観光 神社 公園 商業施設', placeType: 'tourist_attraction' },
		other: { label: '✨ その他', keyword: '', placeType: '' }
	};

	const SPOT_STYLES = {
		yorimichi: { label: '🎒 今回の寄り道', badgeClass: '', sharePrefix: '🎒【遠征の寄り道】' },
		past_best: { label: '✨ 過去遠征の推し店', badgeClass: 'ym-badge-past', sharePrefix: '✨【過去遠征の推し店】' },
		local_rec: { label: '🏠 地元民のおすすめ！', badgeClass: 'ym-badge-local', sharePrefix: '🏠【地元民のおすすめ！】' },
		night_bus: { label: '🚌 夜行バス・弾丸遠征勢', badgeClass: '', sharePrefix: '🚌【弾丸遠征の寄り道】' },
		ramen_squad: { label: '🍜 ラーメン・麺類遠征隊', badgeClass: '', sharePrefix: '🍜【遠征ラーメン記録】' },
		cafe_hunter: { label: '☕ 純喫茶・カフェ巡り勢', badgeClass: '', sharePrefix: '☕【遠征カフェ記録】' }
	};

	const TIME_SLOTS = {
		before_live: '☀️ 開演前（昼・ランチ）',
		right_before: '🌆 開演直前（サクッと・暇つぶし）',
		after_live: '🌙 終演後（夜・打ち上げ）',
		anytime: '🕰️ 終日・いつでも'
	};

	const state = {
		venues: [],
		spots: [],
		blogs: [],
		selectedVenueId: 0,
		selectedCategory: 'all',
		selectedTimeSlot: 'all',
		isAutoLiveTimeApplied: false,
		activeTab: 'spots',
		selectedPlace: null,
		queuedSpots: [],
		pickedSpotIds: new Set(),
		googleMap: null,
		spotMarkerMap: new Map(),
		activeMarkers: [],
		activeInfoWindow: null,
		miniMap: null,
		miniVenueMarker: null,
		miniPlaceMarker: null,
		miniCandidateMarkers: [],
		miniAutocomplete: null,
		nearbyCache: new Map(),
		directionsService: null
	};

	initApp();

	function initApp() {
		renderAppShell(rootElement);
		bindEventListeners();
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
			state.selectedVenueId = resolveInitialVenueId(state.venues, ymConfig.serverToday);
			syncUrlVenueParam(state.selectedVenueId);
			document.getElementById('ym-venue-select').value = String(state.selectedVenueId);

			applyLiveDayTimeSlotDefault();

			initGoogleMap();
			focusMapOnVenue(state.selectedVenueId);
			refreshMapMarkers();
			renderActiveTabPanel();
		} catch (error) {
			document.getElementById('ym-panel-content').innerHTML =
				'<p style="text-align:center; padding:20px;">データの読み込みに失敗しました。</p>';
		}
	}

	/* ==========================================================================
	 * URLパラメータ検証（例外安全処理）＆ デフォルト会場自動判定
	 * ========================================================================== */

	function resolveInitialVenueId(venues, todayIsoString) {
		const urlVenueId = extractSafeVenueIdFromUrl(venues);
		if (urlVenueId !== null) {
			return urlVenueId;
		}
		return determineDateBasedDefaultVenueId(venues, todayIsoString);
	}

	function extractSafeVenueIdFromUrl(venues) {
		const params = new URLSearchParams(window.location.search);
		if (!params.has('venue')) {
			return null;
		}

		const rawParam = params.get('venue');
		if (!/^\d+$/.test(rawParam || '')) {
			return null;
		}

		const parsedId = parseInt(rawParam, 10);
		if (parsedId === 0) {
			return 0;
		}

		const exists = venues.some(venue => venue.id === parsedId);
		return exists ? parsedId : null;
	}

	function syncUrlVenueParam(venueId) {
		if (!window.history || !window.history.replaceState) {
			return;
		}

		const url = new URL(window.location.href);
		if (venueId > 0) {
			url.searchParams.set('venue', String(venueId));
		} else {
			url.searchParams.delete('venue');
		}
		window.history.replaceState(null, '', url.toString());
	}

	function determineDateBasedDefaultVenueId(venues, todayIsoString) {
		if (!venues.length || !todayIsoString) {
			return 0;
		}

		const todayDate = parseIsoDate(todayIsoString);
		const tomorrowIsoString = formatIsoDate(addDays(todayDate, 1));

		const todayVenue = venues.find(venue => (venue.event_dates || []).includes(todayIsoString));
		if (todayVenue) {
			return todayVenue.id;
		}

		const tomorrowVenue = venues.find(venue => (venue.event_dates || []).includes(tomorrowIsoString));
		if (tomorrowVenue) {
			return tomorrowVenue.id;
		}

		let nearestFutureVenueId = 0;
		let earliestFutureDate = '9999-12-31';

		venues.forEach(venue => {
			(venue.event_dates || []).forEach(dateStr => {
				if (dateStr > todayIsoString && dateStr < earliestFutureDate) {
					earliestFutureDate = dateStr;
					nearestFutureVenueId = venue.id;
				}
			});
		});

		return nearestFutureVenueId;
	}

	function applyLiveDayTimeSlotDefault() {
		const selectedVenue = state.venues.find(venue => venue.id === state.selectedVenueId);
		if (!selectedVenue || !(selectedVenue.event_dates || []).includes(ymConfig.serverToday)) {
			return;
		}

		const now = new Date();
		const totalMinutes = now.getHours() * 60 + now.getMinutes();

		let autoSlot = 'after_live';
		if (totalMinutes < 14 * 60 + 30) {
			autoSlot = 'before_live';
		} else if (totalMinutes < 18 * 60 + 30) {
			autoSlot = 'right_before';
		}

		state.selectedTimeSlot = autoSlot;
		state.isAutoLiveTimeApplied = true;
		document.getElementById('ym-time-filter').value = autoSlot;
	}

	function parseIsoDate(isoStr) {
		const [year, month, day] = isoStr.split('-').map(Number);
		return new Date(year, month - 1, day);
	}

	function addDays(dateObj, days) {
		const next = new Date(dateObj);
		next.setDate(next.getDate() + days);
		return next;
	}

	function formatIsoDate(dateObj) {
		const y = dateObj.getFullYear();
		const m = String(dateObj.getMonth() + 1).padStart(2, '0');
		const d = String(dateObj.getDate()).padStart(2, '0');
		return `${y}-${m}-${d}`;
	}

	/* ==========================================================================
	 * メイン Google Maps ＆ 誤タップ防止吹き出し ＆ 双方向ジャンプ
	 * ========================================================================== */

	function isGoogleMapsAvailable() {
		return ymConfig.hasApiKey && typeof google !== 'undefined' && Boolean(google.maps);
	}

	function initGoogleMap() {
		const mapContainer = document.getElementById('ym-google-map');

		if (!isGoogleMapsAvailable()) {
			mapContainer.innerHTML = `
				<div class="ym-map-placeholder">
					<strong>🗺️ Google Maps プレビュー待機中</strong><br>
					管理画面「設定 ＞ 寄り道マップ設定」で Google Maps API キーを保存すると地図・店舗自動候補・徒歩距離取得が有効になります。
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

		state.directionsService = new google.maps.DirectionsService();
	}

	function moveToUserCurrentLocation() {
		if (!navigator.geolocation) {
			alert('お使いのブラウザは現在地取得に対応していません。');
			return;
		}

		const gpsButton = document.getElementById('ym-gps-btn');
		gpsButton.textContent = '📍 取得中...';

		navigator.geolocation.getCurrentPosition(
			position => {
				gpsButton.textContent = '📍 現在地';
				const userPos = { lat: position.coords.latitude, lng: position.coords.longitude };

				if (state.googleMap) {
					state.googleMap.panTo(userPos);
					state.googleMap.setZoom(MAP_CONSTANTS.ZOOM_VENUE_FOCUS);
				} else {
					alert(`現在地を取得しました（緯度: ${userPos.lat.toFixed(4)}, 経度: ${userPos.lng.toFixed(4)}）`);
				}
			},
			() => {
				gpsButton.textContent = '📍 現在地';
				alert('現在地を取得できませんでした。端末の位置情報設定をご確認ください。');
			},
			{ enableHighAccuracy: true, timeout: 8000 }
		);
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
		state.spotMarkerMap.clear();
		if (state.activeInfoWindow) {
			state.activeInfoWindow.close();
			state.activeInfoWindow = null;
		}
	}

	function plotVenueMarkers() {
		state.venues.forEach(venue => {
			if (!venue.lat || !venue.lng) {
				return;
			}

			const marker = new google.maps.Marker({
				position: { lat: venue.lat, lng: venue.lng },
				map: state.googleMap,
				title: `⚡ 会場: ${venue.name}`,
				label: '⚡'
			});

			marker.addListener('click', () => {
				openSingleInfoWindow(
					marker,
					`<div class="ym-info-window"><strong>⚡ ${escapeHtml(venue.name)}</strong><br><small>${escapeHtml(venue.dates)}</small></div>`
				);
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

			const openSpotPreview = () => {
				openSingleInfoWindow(marker, buildSpotInfoWindowHtml(spot));
			};

			marker.addListener('click', openSpotPreview);
			state.activeMarkers.push(marker);
			state.spotMarkerMap.set(spot.id, { marker, openSpotPreview });
		});
	}

	function openSingleInfoWindow(marker, htmlContent) {
		if (state.activeInfoWindow) {
			state.activeInfoWindow.close();
		}
		state.activeInfoWindow = new google.maps.InfoWindow({ content: htmlContent });
		state.activeInfoWindow.open(state.googleMap, marker);
	}

	function buildSpotInfoWindowHtml(spot) {
		const categoryLabel = CATEGORIES[spot.category]?.label || '';
		const ratingText = formatRatingBadgeText(spot.google_rating, spot.google_ratings_total);
		const ratingHtml = ratingText ? `<span style="font-weight:700; margin-left:4px;">${ratingText}</span>` : '';
		const walkHtml = spot.walk_info ? `<div style="font-size:11px; color:#334155; margin-top:3px;">🚶 ${escapeHtml(spot.walk_info)}</div>` : '';
		const routeUrl = buildGoogleMapsDirectionsUrl(spot, null);

		return `
			<div class="ym-info-window">
				<div style="font-weight:800; font-size:13px;">${escapeHtml(spot.place_name)}${ratingHtml}</div>
				<div style="font-size:11px; color:#64748b;">${categoryLabel}</div>
				${walkHtml}
				<p style="margin:6px 0 0; font-size:12px; line-height:1.45;">${escapeHtml(spot.comment)}</p>
				<a href="${routeUrl}" target="_blank" rel="noopener" class="ym-info-route-btn">
					🚶 Googleマップで経路を見る ↗
				</a>
			</div>
		`;
	}

	function jumpToSpotOnMap(spotId) {
		const spot = state.spots.find(item => item.id === spotId);
		if (!spot) {
			return;
		}

		if (!state.googleMap) {
			alert('Google Maps APIキー設定後に地図へのジャンプが有効になります。');
			return;
		}

		state.googleMap.panTo({ lat: spot.lat, lng: spot.lng });
		state.googleMap.setZoom(MAP_CONSTANTS.ZOOM_SPOT_FOCUS);

		const entry = state.spotMarkerMap.get(spotId);
		if (entry) {
			entry.openSpotPreview();
		}
	}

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

	/* ==========================================================================
	 * リスト描画・フィルタリング・マイリスト（経路出力 / PDF / Xシェア）
	 * ========================================================================== */

	function populateVenueDropdowns() {
		const headerSelect = document.getElementById('ym-venue-select');
		const modalSelect = document.getElementById('ym-form-venue');

		const optionsHtml = state.venues
			.map(venue => {
				const datePrefix = venue.dates ? `${venue.dates} ` : '';
				const label = `${datePrefix}${venue.name}（${venue.prefecture}）`;
				return `<option value="${venue.id}">${escapeHtml(label)}</option>`;
			})
			.join('');

		headerSelect.insertAdjacentHTML('beforeend', optionsHtml);
		modalSelect.insertAdjacentHTML('beforeend', optionsHtml);
	}

	function getFilteredSpots() {
		return state.spots.filter(spot => {
			const matchesVenue = state.selectedVenueId === 0 || spot.venue_id === state.selectedVenueId;
			const matchesCategory = state.selectedCategory === 'all' || spot.category === state.selectedCategory;
			const matchesTime =
				state.selectedTimeSlot === 'all' ||
				spot.time_slot === state.selectedTimeSlot ||
				spot.time_slot === 'anytime';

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
		const timeBannerHtml = state.isAutoLiveTimeApplied && state.selectedTimeSlot !== 'all'
			? `
				<div class="ym-live-time-banner">
					<span>⚡ ライブ当日モード：現在時刻に合う「${TIME_SLOTS[state.selectedTimeSlot]}」と終日営業を表示中</span>
					<button type="button" id="ym-show-all-times-btn" class="ym-reset-time-btn">全時間帯を見る</button>
				</div>
			`
			: '';

		if (filteredSpots.length === 0) {
			container.innerHTML = `
				${timeBannerHtml}
				<div style="text-align:center; color:#64748b; padding:24px 12px;">
					${createMascotHtml('手描きイラスト')}
					<p style="margin:0; font-size:13px;">該当するスポットはまだ登録されていません。<br>右下の「＋ 寄り道を投稿」から最初のピンを立てよう！</p>
				</div>
			`;
			return;
		}

		container.innerHTML = timeBannerHtml + filteredSpots.map(createSpotCardHtml).join('');
	}

	function createSpotCardHtml(spot) {
		const styleMeta = SPOT_STYLES[spot.spot_type] || SPOT_STYLES.yorimichi;
		const categoryLabel = CATEGORIES[spot.category]?.label || '✨ その他';
		const timeLabel = TIME_SLOTS[spot.time_slot] || TIME_SLOTS.anytime;
		const isPicked = state.pickedSpotIds.has(spot.id);

		const ratingText = formatRatingBadgeText(spot.google_rating, spot.google_ratings_total);
		const ratingHtml = ratingText ? `<span class="ym-rating-pill">${ratingText}</span>` : '';

		const chips = [];
		if (spot.walk_info) {
			chips.push(`<span class="ym-meta-chip">🚶 ${escapeHtml(spot.walk_info)}</span>`);
		}
		if (spot.business_hours) {
			chips.push(`<span class="ym-meta-chip">🕒 ${escapeHtml(spot.business_hours)}</span>`);
		}
		chips.push(`<span class="ym-meta-chip">${timeLabel}</span>`);

		const venue = state.venues.find(item => item.id === spot.venue_id);
		const venueRouteUrl = buildGoogleMapsDirectionsUrl(spot, venue || null);

		return `
			<article class="ym-card ${isPicked ? 'is-picked' : ''}" data-spot-id="${spot.id}">
				<div class="ym-card-top-row">
					<div class="ym-card-badges">
						<span class="ym-badge ${styleMeta.badgeClass}">${styleMeta.label}</span>
						<span class="ym-badge">${categoryLabel}</span>
					</div>
					<button type="button" class="ym-pick-btn ${isPicked ? 'active' : ''}" data-pick-id="${spot.id}">
						${isPicked ? '★ リスト保存中' : '☆ リストに追加'}
					</button>
				</div>
				<div class="ym-place-header-row">
					<h3 class="ym-place-name">${escapeHtml(spot.place_name)}</h3>
					${ratingHtml}
				</div>
				<div class="ym-meta-chips">${chips.join('')}</div>
				<p class="ym-comment">${escapeHtml(spot.comment)}</p>
				<div class="ym-card-footer">
					<button type="button" class="ym-card-link-btn" data-jump-spot-id="${spot.id}">🗺️ 地図で見る</button>
					<a href="${venueRouteUrl}" target="_blank" rel="noopener" class="ym-card-link-btn ym-card-link-btn-primary">
						🚶 ${venue ? '会場からの道順' : 'Googleマップ経路'} ↗
					</a>
				</div>
			</article>
		`;
	}

	function formatRatingBadgeText(rating, total) {
		if (!rating) {
			return '';
		}
		const countPart = total ? ` (${total}件)` : '';
		return `★ ${Number(rating).toFixed(1)}${countPart}`;
	}

	function toggleSpotPick(spotId) {
		if (state.pickedSpotIds.has(spotId)) {
			state.pickedSpotIds.delete(spotId);
		} else {
			state.pickedSpotIds.add(spotId);
		}

		renderActiveTabPanel();
		updatePickedFloatingBar();
	}

	function updatePickedFloatingBar() {
		const bar = document.getElementById('ym-picked-bar');
		const fabBtn = document.getElementById('ym-fab-post');
		const count = state.pickedSpotIds.size;

		if (count === 0) {
			bar.classList.remove('visible');
			fabBtn.classList.remove('shifted-up');
			return;
		}

		const pickedSpots = state.spots.filter(spot => state.pickedSpotIds.has(spot.id));
		document.getElementById('ym-picked-count-text').textContent = `★ ${count}件選択中`;
		document.getElementById('ym-picked-gmap-route').href = buildMultiWaypointGoogleMapsUrl(pickedSpots);
		document.getElementById('ym-picked-share-link').href = buildMultiSpotXShareUrl(pickedSpots, '行ったところ記録');

		bar.classList.add('visible');
		fabBtn.classList.add('shifted-up');
	}

	function buildMultiWaypointGoogleMapsUrl(spots) {
		if (!spots.length) {
			return 'https://www.google.com/maps';
		}

		const limitedSpots = spots.slice(0, MAP_CONSTANTS.MAX_GOOGLE_ROUTE_WAYPOINTS);
		const formatPoint = spot => `${spot.lat},${spot.lng}`;

		if (limitedSpots.length === 1) {
			return buildGoogleMapsDirectionsUrl(limitedSpots[0], null);
		}

		const destination = formatPoint(limitedSpots[limitedSpots.length - 1]);
		const waypoints = limitedSpots.slice(0, -1).map(formatPoint).join('|');

		return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&waypoints=${encodeURIComponent(waypoints)}&travelmode=walking`;
	}

	function renderBlogsList(container) {
		const filteredBlogs = state.blogs.filter(
			blog => state.selectedVenueId === 0 || blog.venue_id === 0 || blog.venue_id === state.selectedVenueId
		);

		const emptyNoticeHtml = filteredBlogs.length === 0
			? '<p style="text-align:center; color:#64748b; padding:16px 0; font-size:13px;">この会場の遠征記はまだ登録されていません。</p>'
			: '';

		const blogCardsHtml = filteredBlogs.map(createBlogCardHtml).join('');
		const dmUrl = ymConfig.adminXId ? `https://x.com/${encodeURIComponent(ymConfig.adminXId)}` : 'https://x.com/';
		const dmLabel = ymConfig.adminXId ? `@${escapeHtml(ymConfig.adminXId)}` : 'X';

		container.innerHTML = `
			${emptyNoticeHtml}
			${blogCardsHtml}
			<div class="ym-card" style="text-align:center; border-style:dashed;">
				<p style="font-size:13px; margin:0 0 8px;">📖 あなたの遠征記（note・ブログ等）も載せませんか？</p>
				<a href="${dmUrl}" target="_blank" rel="noopener" class="ym-card-link-btn">管理人のX（${dmLabel}）へDMで掲載申請する</a>
			</div>
		`;
	}

	function createBlogCardHtml(blog) {
		const badgeHtml = blog.is_admin
			? '<span class="ym-badge ym-badge-local">👑 管理人の濃厚遠征記</span>'
			: '<span class="ym-badge">📖 遠征民の記録</span>';

		return `
			<article class="ym-card">
				<div class="ym-card-badges">${badgeHtml}</div>
				<h3 class="ym-place-name" style="margin-top:6px;">
					<a href="${escapeHtml(blog.url)}" target="_blank" rel="noopener" class="ym-blog-title-link">
						${escapeHtml(blog.title)} ↗
					</a>
				</h3>
				<div class="ym-card-footer" style="justify-content:flex-start;">
					<span style="font-size:12px; color:#64748b;">著者: ${escapeHtml(blog.author || '遠征民')}</span>
				</div>
			</article>
		`;
	}

	/* ==========================================================================
	 * オフライン用「旅のしおりPDF」出力
	 * ========================================================================== */

	function exportBookmarkPdf(pickedOnly) {
		const venue = state.venues.find(item => item.id === state.selectedVenueId);
		const venueTitle = venue ? `${venue.name}（${venue.dates}）` : '全会場 寄り道リスト';
		const suffix = pickedOnly ? '【マイリスト厳選】' : '';
		const now = new Date();
		const issuedStamp = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} ISSUED`;

		document.getElementById('ym-print-venue-title').textContent = `⚡ ずとまよ遠征 旅のしおり：${venueTitle}${suffix}`;
		document.getElementById('ym-print-issued-time').textContent = `${issuedStamp} / ${buildShareableVenueUrl()}`;

		if (state.activeTab !== 'spots') {
			switchTab(document.querySelector('.ym-tab-btn[data-tab="spots"]'));
		}

		if (pickedOnly) {
			document.body.classList.add('ym-print-picked-only');
		} else {
			document.body.classList.remove('ym-print-picked-only');
		}

		window.print();
		document.body.classList.remove('ym-print-picked-only');
	}

	/* ==========================================================================
	 * イベント登録・投稿モーダル（会場 → カテゴリー → もしかしてミニマップ）
	 * ========================================================================== */

	function bindEventListeners() {
		document.getElementById('ym-venue-select').addEventListener('change', event => {
			state.selectedVenueId = parseInt(event.target.value, 10) || 0;
			state.isAutoLiveTimeApplied = false;
			syncUrlVenueParam(state.selectedVenueId);
			focusMapOnVenue(state.selectedVenueId);
			refreshMapMarkers();
			renderActiveTabPanel();
		});

		document.getElementById('ym-cat-filter').addEventListener('change', event => {
			state.selectedCategory = event.target.value;
			refreshMapMarkers();
			renderActiveTabPanel();
		});

		document.getElementById('ym-time-filter').addEventListener('change', event => {
			state.selectedTimeSlot = event.target.value;
			state.isAutoLiveTimeApplied = false;
			refreshMapMarkers();
			renderActiveTabPanel();
		});

		document.getElementById('ym-gps-btn').addEventListener('click', moveToUserCurrentLocation);
		document.getElementById('ym-pdf-btn').addEventListener('click', () => exportBookmarkPdf(false));
		document.getElementById('ym-picked-pdf-btn').addEventListener('click', () => exportBookmarkPdf(true));

		document.querySelectorAll('.ym-tab-btn').forEach(tabButton => {
			tabButton.addEventListener('click', () => switchTab(tabButton));
		});

		document.getElementById('ym-panel-content').addEventListener('click', event => {
			const pickButton = event.target.closest('.ym-pick-btn');
			if (pickButton) {
				toggleSpotPick(parseInt(pickButton.dataset.pickId, 10));
				return;
			}

			const jumpButton = event.target.closest('[data-jump-spot-id]');
			if (jumpButton) {
				jumpToSpotOnMap(parseInt(jumpButton.dataset.jumpSpotId, 10));
				return;
			}

			if (event.target.id === 'ym-show-all-times-btn') {
				state.selectedTimeSlot = 'all';
				state.isAutoLiveTimeApplied = false;
				document.getElementById('ym-time-filter').value = 'all';
				refreshMapMarkers();
				renderActiveTabPanel();
			}
		});

		document.getElementById('ym-picked-clear-btn').addEventListener('click', () => {
			state.pickedSpotIds.clear();
			renderActiveTabPanel();
			updatePickedFloatingBar();
		});

		document.getElementById('ym-fab-post').addEventListener('click', openPostModal);
		document.getElementById('ym-close-modal').addEventListener('click', closePostModal);

		document.getElementById('ym-form-venue').addEventListener('change', () => {
			syncMiniMapToSelectedVenue();
			triggerNearbyCandidatesSearch();
		});

		document.getElementById('ym-form-category').addEventListener('change', () => {
			triggerNearbyCandidatesSearch();
		});

		document.getElementById('ym-candidates-grid').addEventListener('click', event => {
			const chip = event.target.closest('.ym-candidate-chip');
			if (!chip) {
				return;
			}
			const candidateIndex = parseInt(chip.dataset.candidateIndex, 10);
			selectNearbyCandidateByIndex(candidateIndex);
		});

		document.getElementById('ym-place-search').addEventListener('input', event => {
			handlePlaceSearchManualTyping(event.target.value);
		});

		document.getElementById('ym-form-comment').addEventListener('input', event => {
			document.getElementById('ym-char-count').textContent =
				`${event.target.value.length} / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}`;
		});

		document.getElementById('ym-add-queue-btn').addEventListener('click', handleAddCurrentSpotToQueue);
		document.getElementById('ym-queue-list').addEventListener('click', event => {
			const removeBtn = event.target.closest('.ym-queue-remove');
			if (!removeBtn) {
				return;
			}
			const idx = parseInt(removeBtn.dataset.queueIndex, 10);
			state.queuedSpots.splice(idx, 1);
			renderQueuedSpotsList();
			updateSubmitButtonState();
		});

		document.getElementById('ym-spot-form').addEventListener('submit', handleBatchSpotSubmit);
	}

	function switchTab(clickedButton) {
		document.querySelectorAll('.ym-tab-btn').forEach(button => button.classList.remove('active'));
		clickedButton.classList.add('active');
		state.activeTab = clickedButton.dataset.tab;
		renderActiveTabPanel();
	}

	function openPostModal() {
		state.selectedPlace = null;
		state.queuedSpots = [];

		const formElement = document.getElementById('ym-spot-form');
		formElement.reset();
		formElement.style.display = 'block';

		document.getElementById('ym-complete-box').style.display = 'none';
		resetSinglePlaceInputs();
		renderQueuedSpotsList();

		if (state.selectedVenueId > 0) {
			document.getElementById('ym-form-venue').value = String(state.selectedVenueId);
		}

		document.getElementById('ym-post-modal').classList.add('open');
		initOrResizeModalMiniMap();
		syncMiniMapToSelectedVenue();
		updateSubmitButtonState();
	}

	function closePostModal() {
		document.getElementById('ym-post-modal').classList.remove('open');
	}

	function resetSinglePlaceInputs() {
		state.selectedPlace = null;
		document.getElementById('ym-place-search').value = '';
		document.getElementById('ym-form-hours').value = '';
		document.getElementById('ym-form-comment').value = '';
		document.getElementById('ym-char-count').textContent = `0 / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}`;
		document.getElementById('ym-selected-place-info').innerHTML = '';

		if (state.miniPlaceMarker) {
			state.miniPlaceMarker.setMap(null);
			state.miniPlaceMarker = null;
		}
	}

	/* ==========================================================================
	 * ミニマップ ＆ 「もしかして」周辺候補検索 ＆ 徒歩道のり算出
	 * ========================================================================== */

	function initOrResizeModalMiniMap() {
		const miniMapContainer = document.getElementById('ym-modal-mini-map');
		if (!isGoogleMapsAvailable()) {
			miniMapContainer.innerHTML =
				'<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:12px;color:#64748b;padding:10px;text-align:center;">Google Maps APIキー設定後に会場周辺マップと「もしかして」候補が表示されます</div>';
			return;
		}

		if (!state.miniMap) {
			state.miniMap = new google.maps.Map(miniMapContainer, {
				center: MAP_CONSTANTS.DEFAULT_CENTER,
				zoom: MAP_CONSTANTS.ZOOM_MINI_VENUE,
				mapTypeControl: false,
				streetViewControl: false,
				fullscreenControl: false,
				clickableIcons: false
			});

			initModalAutocomplete();
		}

		google.maps.event.trigger(state.miniMap, 'resize');
	}

	function initModalAutocomplete() {
		if (!google.maps.places || state.miniAutocomplete) {
			return;
		}

		const searchInput = document.getElementById('ym-place-search');
		state.miniAutocomplete = new google.maps.places.Autocomplete(searchInput, {
			componentRestrictions: { country: 'jp' },
			fields: ['name', 'formatted_address', 'geometry', 'place_id', 'opening_hours', 'rating', 'user_ratings_total']
		});

		state.miniAutocomplete.addListener('place_changed', () => {
			const place = state.miniAutocomplete.getPlace();
			if (!place.geometry || !place.geometry.location) {
				return;
			}

			applyConfirmedPlaceSelection({
				place_name: place.name,
				address: place.formatted_address || '',
				google_place_id: place.place_id || '',
				lat: place.geometry.location.lat(),
				lng: place.geometry.location.lng(),
				google_rating: place.rating || null,
				google_ratings_total: place.user_ratings_total || null,
				extractedHours: extractSimpleHoursSummary(place.opening_hours)
			});
		});
	}

	function extractSimpleHoursSummary(openingHours) {
		if (!openingHours || !Array.isArray(openingHours.weekday_text) || openingHours.weekday_text.length === 0) {
			return '';
		}
		const firstLine = openingHours.weekday_text[0] || '';
		const timePart = firstLine.replace(/^[^:：]+[:：]\s*/, '').trim();
		return timePart ? `目安: ${timePart}` : '';
	}

	function syncMiniMapToSelectedVenue() {
		const venueId = parseInt(document.getElementById('ym-form-venue').value, 10) || 0;
		const venue = state.venues.find(item => item.id === venueId);

		if (!state.miniMap || !venue || !venue.lat || !venue.lng) {
			return;
		}

		const venuePosition = { lat: venue.lat, lng: venue.lng };
		state.miniMap.setCenter(venuePosition);
		state.miniMap.setZoom(MAP_CONSTANTS.ZOOM_MINI_VENUE);

		if (state.miniVenueMarker) {
			state.miniVenueMarker.setMap(null);
		}
		state.miniVenueMarker = new google.maps.Marker({
			position: venuePosition,
			map: state.miniMap,
			label: '⚡',
			title: venue.name
		});

		if (state.miniAutocomplete) {
			const circle = new google.maps.Circle({ center: venuePosition, radius: 5000 });
			state.miniAutocomplete.setBounds(circle.getBounds());
		}
	}

	function triggerNearbyCandidatesSearch() {
		const venueId = parseInt(document.getElementById('ym-form-venue').value, 10) || 0;
		const categoryKey = document.getElementById('ym-form-category').value;
		const candidatesWrap = document.getElementById('ym-candidates-wrap');

		clearMiniCandidateMarkers();

		if (!isGoogleMapsAvailable() || !google.maps.places || !venueId || !categoryKey || categoryKey === 'other') {
			candidatesWrap.style.display = 'none';
			return;
		}

		const venue = state.venues.find(item => item.id === venueId);
		const catMeta = CATEGORIES[categoryKey];
		if (!venue || !catMeta || !catMeta.keyword) {
			candidatesWrap.style.display = 'none';
			return;
		}

		const cacheKey = `${venueId}_${categoryKey}`;
		if (state.nearbyCache.has(cacheKey)) {
			renderNearbyCandidates(state.nearbyCache.get(cacheKey));
			return;
		}

		candidatesWrap.style.display = 'block';
		document.getElementById('ym-candidates-status').textContent = '💡 会場周辺の「もしかして」候補を検索中...';
		document.getElementById('ym-candidates-grid').innerHTML = '';

		const service = new google.maps.places.PlacesService(state.miniMap);
		service.nearbySearch(
			{
				location: { lat: venue.lat, lng: venue.lng },
				radius: MAP_CONSTANTS.NEARBY_SEARCH_RADIUS_METERS,
				keyword: catMeta.keyword
			},
			(results, status) => {
				if (status !== google.maps.places.PlacesServiceStatus.OK || !Array.isArray(results)) {
					document.getElementById('ym-candidates-status').textContent =
						'周辺候補が見つかりませんでした。下の検索ボックスから店名を入力してください。';
					return;
				}

				const normalizedCandidates = results
					.filter(item => item.geometry && item.geometry.location)
					.slice(0, MAP_CONSTANTS.MAX_NEARBY_CANDIDATES)
					.map(item => ({
						place_name: item.name,
						address: item.vicinity || '',
						google_place_id: item.place_id || '',
						lat: item.geometry.location.lat(),
						lng: item.geometry.location.lng(),
						google_rating: item.rating || null,
						google_ratings_total: item.user_ratings_total || null
					}));

				state.nearbyCache.set(cacheKey, normalizedCandidates);
				renderNearbyCandidates(normalizedCandidates);
			}
		);
	}

	function renderNearbyCandidates(candidates) {
		const candidatesWrap = document.getElementById('ym-candidates-wrap');
		const grid = document.getElementById('ym-candidates-grid');
		state.currentCandidates = candidates;

		if (!candidates.length) {
			candidatesWrap.style.display = 'none';
			return;
		}

		candidatesWrap.style.display = 'block';
		document.getElementById('ym-candidates-status').textContent = '💡 もしかしてこのお店？（タップで一発確定）';

		grid.innerHTML = candidates
			.map((item, idx) => {
				const starPart = item.google_rating ? ` ★${Number(item.google_rating).toFixed(1)}` : '';
				return `<button type="button" class="ym-candidate-chip" data-candidate-index="${idx}">${escapeHtml(item.place_name)}${starPart}</button>`;
			})
			.join('');

		clearMiniCandidateMarkers();
		candidates.forEach((item, idx) => {
			const marker = new google.maps.Marker({
				position: { lat: item.lat, lng: item.lng },
				map: state.miniMap,
				title: item.place_name,
				opacity: 0.75
			});
			marker.addListener('click', () => selectNearbyCandidateByIndex(idx));
			state.miniCandidateMarkers.push(marker);
		});
	}

	function clearMiniCandidateMarkers() {
		state.miniCandidateMarkers.forEach(marker => marker.setMap(null));
		state.miniCandidateMarkers = [];
	}

	function selectNearbyCandidateByIndex(index) {
		const candidate = (state.currentCandidates || [])[index];
		if (!candidate) {
			return;
		}

		document.querySelectorAll('.ym-candidate-chip').forEach((chip, chipIdx) => {
			chip.classList.toggle('selected', chipIdx === index);
		});

		document.getElementById('ym-place-search').value = candidate.place_name;
		applyConfirmedPlaceSelection({ ...candidate, extractedHours: '' });
	}

	function applyConfirmedPlaceSelection(placeObj) {
		state.selectedPlace = {
			place_name: placeObj.place_name,
			address: placeObj.address || '',
			google_place_id: placeObj.google_place_id || '',
			lat: placeObj.lat,
			lng: placeObj.lng,
			google_rating: placeObj.google_rating || null,
			google_ratings_total: placeObj.google_ratings_total || null,
			walk_info: ''
		};

		if (placeObj.extractedHours) {
			document.getElementById('ym-form-hours').value = placeObj.extractedHours;
		}

		plotVerifiedPlaceOnMiniMap(placeObj.lat, placeObj.lng, placeObj.place_name);
		computeWalkingRouteFromVenue(state.selectedPlace);
		renderVerifiedPlacePreview(state.selectedPlace);
		updateSubmitButtonState();
	}

	function computeWalkingRouteFromVenue(placeObj) {
		const venueId = parseInt(document.getElementById('ym-form-venue').value, 10) || 0;
		const venue = state.venues.find(item => item.id === venueId);
		if (!venue || !venue.lat || !venue.lng) {
			return;
		}

		// 直線距離ベースのフォールバック値を先にセット
		const fallbackWalkInfo = estimateFallbackWalkInfo(venue.lat, venue.lng, placeObj.lat, placeObj.lng);
		placeObj.walk_info = fallbackWalkInfo;

		if (!state.directionsService) {
			renderVerifiedPlacePreview(placeObj);
			return;
		}

		state.directionsService.route(
			{
				origin: { lat: venue.lat, lng: venue.lng },
				destination: { lat: placeObj.lat, lng: placeObj.lng },
				travelMode: google.maps.TravelMode.WALKING
			},
			(result, status) => {
				if (status === google.maps.DirectionsStatus.OK && result.routes?.[0]?.legs?.[0]) {
					const leg = result.routes[0].legs[0];
					placeObj.walk_info = `会場から徒歩${leg.duration.text}（${leg.distance.text}）`;
					renderVerifiedPlacePreview(placeObj);
				}
			}
		);
	}

	function estimateFallbackWalkInfo(lat1, lng1, lat2, lng2) {
		const toRad = deg => (deg * Math.PI) / 180;
		const earthRadiusMeters = 6371000;
		const dLat = toRad(lat2 - lat1);
		const dLng = toRad(lng2 - lng1);
		const a =
			Math.sin(dLat / 2) ** 2 +
			Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
		const straightMeters = earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
		const walkingMeters = Math.round(straightMeters * 1.25);
		const walkingMinutes = Math.max(1, Math.round(walkingMeters / 80));

		return `会場から徒歩約${walkingMinutes}分（約${walkingMeters}m）`;
	}

	function plotVerifiedPlaceOnMiniMap(lat, lng, title) {
		if (!state.miniMap) {
			return;
		}

		const placePos = { lat, lng };
		state.miniMap.panTo(placePos);
		state.miniMap.setZoom(MAP_CONSTANTS.ZOOM_MINI_PLACE);

		if (state.miniPlaceMarker) {
			state.miniPlaceMarker.setMap(null);
		}
		state.miniPlaceMarker = new google.maps.Marker({
			position: placePos,
			map: state.miniMap,
			title
		});
	}

	function handlePlaceSearchManualTyping(rawValue) {
		const trimmed = rawValue.trim();

		if (isGoogleMapsAvailable()) {
			if (state.selectedPlace && state.selectedPlace.place_name !== trimmed) {
				state.selectedPlace = null;
				document.getElementById('ym-selected-place-info').innerHTML =
					'<span style="color:#b91c1c; font-size:11px;">※上の「もしかして」ボタンまたはGoogle検索候補をタップして確定してください</span>';
				updateSubmitButtonState();
			}
			return;
		}

		if (!trimmed) {
			state.selectedPlace = null;
			updateSubmitButtonState();
			return;
		}

		const venueId = parseInt(document.getElementById('ym-form-venue').value, 10) || 0;
		const venue = state.venues.find(item => item.id === venueId);
		state.selectedPlace = {
			place_name: trimmed,
			address: 'テスト環境仮座標',
			google_place_id: '',
			lat: venue ? venue.lat : MAP_CONSTANTS.DEFAULT_CENTER.lat,
			lng: venue ? venue.lng : MAP_CONSTANTS.DEFAULT_CENTER.lng,
			google_rating: null,
			google_ratings_total: null,
			walk_info: '会場から徒歩約5分（テスト）'
		};
		updateSubmitButtonState();
	}

	function renderVerifiedPlacePreview(place) {
		const routeUrl = buildGoogleMapsDirectionsUrl(place, null);
		const ratingText = formatRatingBadgeText(place.google_rating, place.google_ratings_total);
		const ratingPart = ratingText ? ` / ${ratingText}` : '';
		const walkPart = place.walk_info ? `<div style="color:#334155;">🚶 ${escapeHtml(place.walk_info)}</div>` : '';

		document.getElementById('ym-selected-place-info').innerHTML = `
			<div style="background:#f7f8fa; border:1px solid #cbd5e1; border-radius:6px; padding:7px 9px; margin-top:5px; font-size:11px;">
				<div style="font-weight:700; color:#1a1a1a;">✓ 店舗確定：${escapeHtml(place.place_name)}${ratingPart}</div>
				${walkPart}
				<div style="color:#475569;">${escapeHtml(place.address)}</div>
				<a href="${routeUrl}" target="_blank" rel="noopener" style="color:#1a1a1a; font-weight:700; text-decoration:underline;">Googleマップで実在・経路確認する ↗</a>
			</div>
		`;
	}

	function updateSubmitButtonState() {
		const submitBtn = document.getElementById('ym-submit-btn');
		const totalReadyCount = state.queuedSpots.length + (state.selectedPlace ? 1 : 0);

		submitBtn.disabled = totalReadyCount === 0;
		submitBtn.textContent = totalReadyCount > 1
			? `まとめて ${totalReadyCount} 件のピンを立てる`
			: 'マップにピンを立てる';
	}

	/* ==========================================================================
	 * 複数連続追加（カート）＆ 一括登録送信
	 * ========================================================================== */

	function buildCurrentInputSpotObject() {
		if (!state.selectedPlace) {
			alert('「もしかして」候補または検索候補から店舗を確定してください。');
			return null;
		}

		const category = document.getElementById('ym-form-category').value;
		if (!category) {
			alert('Step 2 のカテゴリーを選択してください。');
			return null;
		}

		const comment = document.getElementById('ym-form-comment').value.trim();
		if (!comment) {
			alert('一言コメントを入力してください。');
			return null;
		}

		const venueId = parseInt(document.getElementById('ym-form-venue').value, 10) || 0;

		return {
			...state.selectedPlace,
			venue_id: venueId,
			spot_type: document.getElementById('ym-form-style').value,
			category,
			time_slot: document.getElementById('ym-form-timeslot').value,
			business_hours: document.getElementById('ym-form-hours').value.trim(),
			comment
		};
	}

	function handleAddCurrentSpotToQueue() {
		if (state.queuedSpots.length >= MAP_CONSTANTS.MAX_QUEUE_ITEMS - 1) {
			alert(`一度にまとめて登録できるのは最大${MAP_CONSTANTS.MAX_QUEUE_ITEMS}件までです。`);
			return;
		}

		const currentSpot = buildCurrentInputSpotObject();
		if (!currentSpot) {
			return;
		}

		state.queuedSpots.push(currentSpot);
		resetSinglePlaceInputs();
		renderQueuedSpotsList();
		updateSubmitButtonState();
	}

	function renderQueuedSpotsList() {
		const queueBox = document.getElementById('ym-queue-list');
		if (state.queuedSpots.length === 0) {
			queueBox.style.display = 'none';
			queueBox.innerHTML = '';
			return;
		}

		queueBox.style.display = 'block';
		queueBox.innerHTML = `
			<div style="font-size:12px; font-weight:700; color:#1a1a1a;">📦 登録予定リスト（${state.queuedSpots.length}件追加済み）</div>
			${state.queuedSpots.map((item, idx) => `
				<div class="ym-queue-item">
					<div>
						<strong>${idx + 1}. ${escapeHtml(item.place_name)}</strong>
						<div style="color:#64748b; font-size:11px;">${escapeHtml(item.comment)}</div>
					</div>
					<button type="button" class="ym-queue-remove" data-queue-index="${idx}">削除</button>
				</div>
			`).join('')}
		`;
	}

	async function handleBatchSpotSubmit(event) {
		event.preventDefault();

		const spotsToSubmit = [...state.queuedSpots];
		const hasCurrentInput = Boolean(state.selectedPlace || document.getElementById('ym-form-comment').value.trim());

		if (hasCurrentInput) {
			const currentSpot = buildCurrentInputSpotObject();
			if (!currentSpot) {
				return;
			}
			spotsToSubmit.push(currentSpot);
		}

		if (spotsToSubmit.length === 0) {
			alert('登録するお店を1件以上選択してください。');
			return;
		}

		const submitBtn = document.getElementById('ym-submit-btn');
		submitBtn.disabled = true;
		submitBtn.textContent = '登録中...';

		try {
			const response = await fetch(`${ymConfig.restUrl}spots`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'X-WP-Nonce': ymConfig.nonce
				},
				body: JSON.stringify({ spots: spotsToSubmit })
			});

			const result = await response.json();
			if (!response.ok) {
				alert(result.message || '登録に失敗しました。');
				updateSubmitButtonState();
				return;
			}

			const createdSpots = result.spots || [];
			state.spots = [...createdSpots.reverse(), ...state.spots];

			refreshMapMarkers();
			renderActiveTabPanel();
			showPostCompleteView(createdSpots);
		} catch (error) {
			alert('通信エラーが発生しました。');
			updateSubmitButtonState();
		}
	}

	function showPostCompleteView(createdSpots) {
		const shareTitle = createdSpots.length > 1 ? 'アピクラ遠征の寄り道記録' : null;
		document.getElementById('ym-x-share-link').href = buildMultiSpotXShareUrl(createdSpots, shareTitle);
		document.getElementById('ym-complete-heading').textContent =
			createdSpots.length > 1 ? `${createdSpots.length}件まとめてマップに登録しました！` : 'マップに登録しました！';

		document.getElementById('ym-spot-form').style.display = 'none';
		document.getElementById('ym-complete-box').style.display = 'block';
	}

	function buildShareableVenueUrl() {
		const baseUrl = new URL(ymConfig.pageUrl);
		if (state.selectedVenueId > 0) {
			baseUrl.searchParams.set('venue', String(state.selectedVenueId));
		}
		return baseUrl.toString();
	}

	function buildMultiSpotXShareUrl(spots, customHeading) {
		const shareUrl = buildShareableVenueUrl();

		if (!spots.length) {
			return 'https://twitter.com/intent/tweet';
		}

		if (spots.length === 1) {
			const spot = spots[0];
			const styleMeta = SPOT_STYLES[spot.spot_type] || SPOT_STYLES.yorimichi;
			const lines = [
				`${styleMeta.sharePrefix}『${spot.place_name}』`,
				`「${spot.comment}」`,
				'ずとまよ寄り道マップに記録しました！🗺️',
				shareUrl,
				ymConfig.hashtag
			];
			return `https://twitter.com/intent/tweet?text=${encodeURIComponent(lines.join('\n'))}`;
		}

		const circledNumbers = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];
		const heading = customHeading || 'アピクラ遠征の寄り道記録';
		const spotLines = spots.map((spot, idx) => {
			const bullet = circledNumbers[idx] || `${idx + 1}.`;
			return `${bullet} ${spot.place_name}「${spot.comment}」`;
		});

		const tweetLines = [
			`🎒【${heading}（${spots.length}件）】`,
			...spotLines,
			'ずとまよ寄り道マップで共有中！🗺️',
			shareUrl,
			ymConfig.hashtag
		];

		return `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetLines.join('\n'))}`;
	}

	/* ==========================================================================
	 * ユーティリティ & 初期シェルHTML
	 * ========================================================================== */

	function buildGoogleMapsDirectionsUrl(spot, originVenue) {
		const destination = `${spot.lat},${spot.lng}`;
		let url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=walking`;

		if (originVenue && originVenue.lat && originVenue.lng) {
			const origin = `${originVenue.lat},${originVenue.lng}`;
			url += `&origin=${encodeURIComponent(origin)}`;
		}

		if (spot.google_place_id) {
			url += `&destination_place_id=${encodeURIComponent(spot.google_place_id)}`;
		}

		return url;
	}

	function createMascotHtml(altText) {
		if (!ymConfig.mascotImageUrl) {
			return '';
		}
		return `
			<div class="ym-mascot-wrap">
				<img src="${escapeHtml(ymConfig.mascotImageUrl)}" alt="${escapeHtml(altText)}" class="ym-mascot-img" loading="lazy">
			</div>
		`;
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
		const categoryOptionsHtml = Object.entries(CATEGORIES)
			.map(([key, item]) => `<option value="${key}">${item.label}</option>`)
			.join('');

		const styleOptionsHtml = Object.entries(SPOT_STYLES)
			.map(([key, item]) => `<option value="${key}">${item.label}</option>`)
			.join('');

		const timeOptionsHtml = Object.entries(TIME_SLOTS)
			.map(([key, label]) => `<option value="${key}">${label}</option>`)
			.join('');

		const completeMascotHtml = createMascotHtml('ありがとうイラスト') || '<div style="font-size:28px; margin-bottom:6px;">📍</div>';

		container.innerHTML = `
			<div class="ym-app-shell">
				<!-- 印刷（旅のしおりPDF）専用ヘッダー -->
				<div class="ym-print-header">
					<div>
						<div id="ym-print-venue-title" style="font-size:16px; font-weight:800;"></div>
						<div id="ym-print-issued-time" class="ym-print-meta"></div>
					</div>
					${createMascotHtml('しおりイラスト')}
				</div>

				<!-- タイトルバー（スクロールで自然に上へ流れる） -->
				<header class="ym-brand-bar">
					<h1 class="ym-title">⚡ ずとまよ寄り道マップ</h1>
					<div class="ym-header-tools">
						<button type="button" id="ym-gps-btn" class="ym-tool-btn">📍 現在地</button>
						<button type="button" id="ym-pdf-btn" class="ym-tool-btn">📄 しおりPDF</button>
						<a href="${escapeHtml(ymConfig.mainBlogUrl)}" class="ym-tool-btn" target="_blank" rel="noopener">📖 遠征記へ</a>
					</div>
				</header>

				<!-- スクロール時に最上部へ固定される絞り込みバー -->
				<div class="ym-sticky-filter-bar">
					<div class="ym-controls">
						<select id="ym-cat-filter" class="ym-select">
							<option value="all">全カテゴリー</option>
							${categoryOptionsHtml}
						</select>
						<select id="ym-time-filter" class="ym-select">
							<option value="all">全時間帯</option>
							${timeOptionsHtml}
						</select>
						<select id="ym-venue-select" class="ym-select">
							<option value="0">全22会場（全国）</option>
						</select>
					</div>
				</div>

				<!-- 固定表示される地図エリア -->
				<div class="ym-sticky-map-wrap">
					<div id="ym-google-map"></div>
				</div>

				<div class="ym-tabs">
					<button type="button" class="ym-tab-btn active" data-tab="spots">📍 寄り道スポット</button>
					<button type="button" class="ym-tab-btn" data-tab="blogs">📖 みんなの遠征記</button>
				</div>

				<main id="ym-panel-content" class="ym-panel"></main>

				<footer class="ym-footer-note">
					※本サイトは『ずっと真夜中でいいのに。』を応援する個人の非公式ファンサイトです。公式とは一切関係ありません。 / Place data © Google
				</footer>

				<!-- マイリスト選択アクションバー -->
				<div id="ym-picked-bar" class="ym-picked-bar">
					<div class="ym-picked-inner">
						<span id="ym-picked-count-text" style="font-weight:700;"></span>
						<div class="ym-picked-actions">
							<a id="ym-picked-gmap-route" href="#" target="_blank" rel="noopener" class="ym-picked-action-btn">🗺️ 経路表示</a>
							<button type="button" id="ym-picked-pdf-btn" class="ym-picked-action-btn">📄 しおりPDF</button>
							<a id="ym-picked-share-link" href="#" target="_blank" rel="noopener" class="ym-picked-action-btn">𝕏 シェア</a>
							<button type="button" id="ym-picked-clear-btn" class="ym-picked-clear-btn">解除</button>
						</div>
					</div>
				</div>

				<!-- 単一フローティング投稿ボタン -->
				<button type="button" id="ym-fab-post" class="ym-fab-post-btn">＋ 寄り道を投稿</button>
			</div>

			<div id="ym-post-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">📍 寄り道スポットを投稿する</h2>
						<button type="button" id="ym-close-modal" class="ym-close-btn">×</button>
					</div>
					<p style="font-size:12px; color:#64748b; margin:0 0 10px;">
						会場とカテゴリーを選ぶと周辺候補が表示されます。複数まとめて記録もOK！
					</p>

					<!-- 複数連続追加リスト -->
					<div id="ym-queue-list" class="ym-queue-box" style="display:none;"></div>

					<form id="ym-spot-form">
						<div class="ym-form-group">
							<label class="ym-label">Step 1. 最寄り会場を選択</label>
							<select id="ym-form-venue" class="ym-select"></select>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">Step 2. カテゴリーを選択（周辺候補が自動表示されます）</label>
							<select id="ym-form-category" class="ym-select">
								<option value="">-- カテゴリーを選択してください --</option>
								${categoryOptionsHtml}
							</select>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">Step 3. ミニマップ ＆「もしかして」からお店を確定</label>
							<div class="ym-mini-map-box">
								<div id="ym-modal-mini-map"></div>
							</div>
							<div id="ym-candidates-wrap" class="ym-candidates-box" style="display:none;">
								<div id="ym-candidates-status" style="font-size:11px; font-weight:700; color:#1a1a1a;"></div>
								<div id="ym-candidates-grid" class="ym-candidates-grid"></div>
							</div>
							<input type="text" id="ym-place-search" class="ym-input" style="margin-top:7px;" placeholder="候補にない場合は店名を入力してGoogle候補を選択" autocomplete="off">
							<div id="ym-selected-place-info"></div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">Step 4. 遠征スタイル（投稿スタンス）</label>
							<select id="ym-form-style" class="ym-select">${styleOptionsHtml}</select>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">Step 5. おすすめの時間帯</label>
							<select id="ym-form-timeslot" class="ym-select">
								<option value="anytime">🕰️ 終日・いつでも</option>
								<option value="before_live">☀️ 開演前（昼・ランチ）</option>
								<option value="right_before">🌆 開演直前（サクッと・暇つぶし）</option>
								<option value="after_live">🌙 終演後（夜・打ち上げ）</option>
							</select>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">Step 6. 営業時間・定休日メモ（任意・自動取得）</label>
							<input type="text" id="ym-form-hours" class="ym-input" maxlength="120" placeholder="例：11:30〜14:30 / 17:30〜22:00（水曜定休）">
						</div>

						<div class="ym-form-group">
							<label class="ym-label">Step 7. 一言コメント（必須・${MAP_CONSTANTS.MAX_COMMENT_LENGTH}文字以内）</label>
							<textarea id="ym-form-comment" class="ym-textarea" rows="3" maxlength="${MAP_CONSTANTS.MAX_COMMENT_LENGTH}" placeholder="例：開演1時間前にサクッと入れた！回転が早くて遠征民に優しい。"></textarea>
							<div id="ym-char-count" style="font-size:11px; text-align:right; color:#64748b;">0 / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}</div>
						</div>

						<div class="ym-modal-btn-row">
							<button type="button" id="ym-add-queue-btn" class="ym-secondary-btn">＋ 続けてもう1軒追加</button>
							<button type="submit" id="ym-submit-btn" class="ym-submit-btn" disabled>マップにピンを立てる</button>
						</div>
					</form>

					<div id="ym-complete-box" style="display:none; text-align:center; padding:10px 0;">
						${completeMascotHtml}
						<h3 id="ym-complete-heading" style="margin:0 0 8px; font-size:16px;">マップに登録しました！</h3>
						<p style="font-size:13px; color:#64748b;">Xにポストして遠征仲間にシェアしよう！</p>
						<a id="ym-x-share-link" href="#" target="_blank" rel="noopener" class="ym-x-share-btn">𝕏 でポストしてみんなに教える</a>
					</div>
				</div>
			</div>
		`;
	}
});