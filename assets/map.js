document.addEventListener('DOMContentLoaded', () => {
	const rootElement = document.getElementById('ym-app');
	if (!rootElement || typeof ymConfig === 'undefined') {
		return;
	}

	const MAP_CONSTANTS = {
		DEFAULT_CENTER: { lat: 35.6812, lng: 136.7671 },
		ZOOM_OVERVIEW: 5,
		ZOOM_VENUE_FOCUS: 14,
		MAX_COMMENT_LENGTH: 140
	};

	const CATEGORIES = {
		ramen: '🍜 ラーメン・麺類',
		meibutsu: '🍱 名物・ご当地グルメ',
		cafe: '☕ 喫茶店・カフェ',
		food: '🍽️ ご飯・居酒屋',
		sightseeing: '⛩️ 観光・暇つぶし',
		other: '✨ その他'
	};

	const SPOT_TYPE_META = {
		yorimichi: { label: '🎒 今回の寄り道', badgeClass: 'ym-badge-yorimichi', sharePrefix: '🎒【遠征の寄り道】' },
		past_best: { label: '✨ 過去遠征の推し店', badgeClass: 'ym-badge-past', sharePrefix: '✨【過去遠征の推し店】' },
		local_rec: { label: '🏠 地元民のおすすめ！', badgeClass: 'ym-badge-local', sharePrefix: '🏠【地元民のおすすめ！】' }
	};

	const MODAL_COPY = {
		yorimichi: {
			title: '🎒 遠征の寄り道を記録する',
			description: '開演前の腹ごしらえや暇つぶしなど、遠征の思い出をピン留めしよう！',
			placeholder: '例：開演1時間前に駆け込んだ！回転が早くて遠征民に優しいラーメン屋。',
			showPastToggle: true
		},
		local: {
			title: '🏠 地元民のおすすめを教える',
			description: '遠征してくるずとまよファンに、地元民ならではの推し店や名物を教えてあげよう！',
			placeholder: '例：地元民が通う純喫茶！会場から徒歩10分で、名物の〇〇が絶品です。',
			showPastToggle: false
		}
	};

	const state = {
		venues: [],
		spots: [],
		blogs: [],
		selectedVenueId: 0,
		activeTab: 'spots',
		modalMode: 'yorimichi',
		selectedPlace: null,
		googleMap: null,
		activeMarkers: []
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
			initGoogleMap();
			renderActiveTabPanel();
		} catch (error) {
			document.getElementById('ym-panel-content').innerHTML =
				'<p style="text-align:center; padding:20px;">データの読み込みに失敗しました。</p>';
		}
	}

	function initGoogleMap() {
		const mapContainer = document.getElementById('ym-google-map');
		const isGoogleMapsReady = ymConfig.hasApiKey && typeof google !== 'undefined' && google.maps;

		if (!isGoogleMapsReady) {
			mapContainer.innerHTML = `
				<div class="ym-map-placeholder">
					<strong>🗺️ Google Maps プレビュー待機中</strong><br>
					管理画面「設定 ＞ 寄り道マップ設定」で Google Maps API キーを保存すると地図と店名検索が有効になります。<br>
					下のリスト表示や投稿フォームの動作確認はこのまま行えます！
				</div>
			`;
			return;
		}

		state.googleMap = new google.maps.Map(mapContainer, {
			center: MAP_CONSTANTS.DEFAULT_CENTER,
			zoom: MAP_CONSTANTS.ZOOM_OVERVIEW,
			mapTypeControl: false,
			streetViewControl: false
		});

		initPlaceAutocomplete();
		refreshMapMarkers();
	}

	function initPlaceAutocomplete() {
		if (!google.maps.places) {
			return;
		}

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

			const lat = place.geometry.location.lat();
			const lng = place.geometry.location.lng();

			state.selectedPlace = {
				place_name: place.name,
				address: place.formatted_address || '',
				google_place_id: place.place_id || '',
				lat,
				lng
			};

			document.getElementById('ym-selected-place-info').textContent =
				`📍 座標取得済み: ${place.name}（${place.formatted_address || ''}）`;

			selectNearestVenueInForm(lat, lng);
		});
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

			const infoWindow = new google.maps.InfoWindow({
				content: `<div style="color:#111;"><strong>⚡ ${escapeHtml(venue.name)}</strong><br><small>${escapeHtml(venue.dates)}</small></div>`
			});

			marker.addListener('click', () => infoWindow.open(state.googleMap, marker));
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

			const googleMapsUrl = buildGoogleMapsSearchUrl(spot);
			const infoWindow = new google.maps.InfoWindow({
				content: `
					<div style="color:#111; max-width:220px;">
						<strong>${escapeHtml(spot.place_name)}</strong><br>
						<small>${CATEGORIES[spot.category] || ''}</small>
						<p style="margin:6px 0; font-size:12px;">${escapeHtml(spot.comment)}</p>
						<a href="${googleMapsUrl}" target="_blank" rel="noopener">📍 Googleマップで開く</a>
					</div>
				`
			});

			marker.addListener('click', () => infoWindow.open(state.googleMap, marker));
			state.activeMarkers.push(marker);
		});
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
		const selectedCategory = document.getElementById('ym-cat-filter').value;

		return state.spots.filter(spot => {
			const matchesVenue = state.selectedVenueId === 0 || spot.venue_id === state.selectedVenueId;
			const matchesCategory = selectedCategory === 'all' || spot.category === selectedCategory;
			return matchesVenue && matchesCategory;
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
		if (filteredSpots.length === 0) {
			container.innerHTML =
				'<p style="text-align:center; color:#94a3b8; padding:24px 0;">まだスポットが登録されていません。下のボタンから最初のピンを立てよう！</p>';
			return;
		}

		container.innerHTML = filteredSpots.map(createSpotCardHtml).join('');
	}

	function createSpotCardHtml(spot) {
		const typeMeta = SPOT_TYPE_META[spot.spot_type] || SPOT_TYPE_META.yorimichi;
		const categoryLabel = CATEGORIES[spot.category] || '✨ その他';
		const googleMapsUrl = buildGoogleMapsSearchUrl(spot);

		return `
			<article class="ym-card">
				<div class="ym-card-badges">
					<span class="ym-badge ${typeMeta.badgeClass}">${typeMeta.label}</span>
					<span class="ym-badge">${categoryLabel}</span>
				</div>
				<h3 class="ym-place-name">${escapeHtml(spot.place_name)}</h3>
				<p class="ym-comment">${escapeHtml(spot.comment)}</p>
				<div class="ym-card-footer">
					<span>by ${escapeHtml(spot.nickname)}</span>
					<a href="${googleMapsUrl}" target="_blank" rel="noopener" class="ym-gmap-btn">📍 Googleマップで開く</a>
				</div>
			</article>
		`;
	}

	function renderBlogsList(container) {
		const filteredBlogs = state.blogs.filter(
			blog => state.selectedVenueId === 0 || blog.venue_id === 0 || blog.venue_id === state.selectedVenueId
		);

		const emptyNoticeHtml = filteredBlogs.length === 0
			? '<p style="text-align:center; color:#94a3b8; padding:16px 0;">この会場の遠征記はまだ登録されていません。</p>'
			: '';

		const blogCardsHtml = filteredBlogs.map(createBlogCardHtml).join('');
		const dmUrl = ymConfig.adminXId ? `https://x.com/${encodeURIComponent(ymConfig.adminXId)}` : 'https://x.com/';
		const dmLabel = ymConfig.adminXId ? `@${escapeHtml(ymConfig.adminXId)}` : 'X';

		container.innerHTML = `
			${emptyNoticeHtml}
			${blogCardsHtml}
			<div class="ym-card" style="text-align:center; border-style:dashed;">
				<p style="font-size:13px; margin:0 0 8px;">📖 あなたの遠征記（note・ブログ等）も載せませんか？</p>
				<a href="${dmUrl}" target="_blank" rel="noopener" class="ym-gmap-btn">管理人のX（${dmLabel}）へDMで掲載申請する</a>
			</div>
		`;
	}

	function createBlogCardHtml(blog) {
		const badgeHtml = blog.is_admin
			? '<span class="ym-badge ym-badge-local">👑 管理人の濃厚遠征記</span>'
			: '<span class="ym-badge ym-badge-yorimichi">📖 遠征民の記録</span>';

		return `
			<article class="ym-card">
				<div class="ym-card-badges">${badgeHtml}</div>
				<h3 class="ym-place-name">
					<a href="${escapeHtml(blog.url)}" target="_blank" rel="noopener" style="color:#22d3ee; text-decoration:none;">
						${escapeHtml(blog.title)} ↗
					</a>
				</h3>
				<div class="ym-card-footer">
					<span>著者: ${escapeHtml(blog.author || '遠征民')}</span>
				</div>
			</article>
		`;
	}

	function bindEventListeners() {
		document.getElementById('ym-venue-select').addEventListener('change', event => {
			state.selectedVenueId = parseInt(event.target.value, 10) || 0;
			focusMapOnVenue(state.selectedVenueId);
			refreshMapMarkers();
			renderActiveTabPanel();
		});

		document.getElementById('ym-cat-filter').addEventListener('change', () => {
			refreshMapMarkers();
			renderActiveTabPanel();
		});

		document.querySelectorAll('.ym-tab-btn').forEach(tabButton => {
			tabButton.addEventListener('click', () => switchTab(tabButton));
		});

		document.getElementById('ym-open-yorimichi').addEventListener('click', () => openPostModal('yorimichi'));
		document.getElementById('ym-open-local').addEventListener('click', () => openPostModal('local'));
		document.getElementById('ym-close-modal').addEventListener('click', closePostModal);

		document.getElementById('ym-form-comment').addEventListener('input', event => {
			document.getElementById('ym-char-count').textContent =
				`${event.target.value.length} / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}`;
		});

		document.getElementById('ym-spot-form').addEventListener('submit', handleSpotSubmit);
	}

	function switchTab(clickedButton) {
		document.querySelectorAll('.ym-tab-btn').forEach(button => button.classList.remove('active'));
		clickedButton.classList.add('active');
		state.activeTab = clickedButton.dataset.tab;
		renderActiveTabPanel();
	}

	function openPostModal(mode) {
		state.modalMode = mode;
		state.selectedPlace = null;

		const formElement = document.getElementById('ym-spot-form');
		formElement.reset();
		formElement.style.display = 'block';

		document.getElementById('ym-complete-box').style.display = 'none';
		document.getElementById('ym-selected-place-info').textContent = '';
		document.getElementById('ym-char-count').textContent = `0 / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}`;

		if (state.selectedVenueId > 0) {
			document.getElementById('ym-form-venue').value = state.selectedVenueId;
		}

		const copy = MODAL_COPY[mode] || MODAL_COPY.yorimichi;
		document.getElementById('ym-modal-title').textContent = copy.title;
		document.getElementById('ym-modal-desc').textContent = copy.description;
		document.getElementById('ym-form-comment').placeholder = copy.placeholder;
		document.getElementById('ym-past-toggle-wrap').style.display = copy.showPastToggle ? 'block' : 'none';

		document.getElementById('ym-post-modal').classList.add('open');
	}

	function closePostModal() {
		document.getElementById('ym-post-modal').classList.remove('open');
	}

	async function handleSpotSubmit(event) {
		event.preventDefault();

		const submitButton = document.getElementById('ym-submit-btn');
		const payload = buildSpotPayloadFromForm();

		submitButton.disabled = true;
		submitButton.textContent = '登録中...';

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
			refreshMapMarkers();
			renderActiveTabPanel();
			showPostCompleteView(result.spot);
		} catch (error) {
			alert('通信エラーが発生しました。');
		} finally {
			submitButton.disabled = false;
			submitButton.textContent = 'マップにピンを立てる';
		}
	}

	function buildSpotPayloadFromForm() {
		const venueId = parseInt(document.getElementById('ym-form-venue').value, 10) || 0;
		const selectedVenue = state.venues.find(venue => venue.id === venueId);
		const isPastChecked = document.getElementById('ym-is-past').checked;

		// Placesオートコンプリート未使用時は選択会場の座標をフォールバックする
		const locationData = state.selectedPlace || {
			place_name: document.getElementById('ym-place-search').value.trim(),
			address: '',
			google_place_id: '',
			lat: selectedVenue ? selectedVenue.lat : MAP_CONSTANTS.DEFAULT_CENTER.lat,
			lng: selectedVenue ? selectedVenue.lng : MAP_CONSTANTS.DEFAULT_CENTER.lng
		};

		return {
			...locationData,
			venue_id: venueId,
			spot_type: determineSpotType(state.modalMode, isPastChecked),
			category: document.getElementById('ym-form-category').value,
			comment: document.getElementById('ym-form-comment').value.trim(),
			nickname: document.getElementById('ym-form-nickname').value.trim()
		};
	}

	function determineSpotType(modalMode, isPastChecked) {
		if (modalMode === 'local') {
			return 'local_rec';
		}
		return isPastChecked ? 'past_best' : 'yorimichi';
	}

	function showPostCompleteView(createdSpot) {
		document.getElementById('ym-x-share-link').href = buildXShareIntentUrl(createdSpot);
		document.getElementById('ym-spot-form').style.display = 'none';
		document.getElementById('ym-complete-box').style.display = 'block';
	}

	function buildXShareIntentUrl(spot) {
		const typeMeta = SPOT_TYPE_META[spot.spot_type] || SPOT_TYPE_META.yorimichi;
		const tweetLines = [
			`${typeMeta.sharePrefix}『${spot.place_name}』`,
			`「${spot.comment}」`,
			'ずとまよ寄り道マップに登録しました！🗺️',
			ymConfig.pageUrl,
			ymConfig.hashtag
		];

		return `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetLines.join('\n'))}`;
	}

	function selectNearestVenueInForm(targetLat, targetLng) {
		if (state.venues.length === 0) {
			return;
		}

		let shortestDistance = Infinity;
		let nearestVenueId = state.venues[0].id;

		state.venues.forEach(venue => {
			if (!venue.lat || !venue.lng) {
				return;
			}
			const distance = Math.hypot(venue.lat - targetLat, venue.lng - targetLng);
			if (distance < shortestDistance) {
				shortestDistance = distance;
				nearestVenueId = venue.id;
			}
		});

		document.getElementById('ym-form-venue').value = nearestVenueId;
	}

	function buildGoogleMapsSearchUrl(spot) {
		const searchQuery = encodeURIComponent(`${spot.place_name} ${spot.address || ''}`.trim());
		let url = `https://www.google.com/maps/search/?api=1&query=${searchQuery}`;

		if (spot.google_place_id) {
			url += `&query_place_id=${encodeURIComponent(spot.google_place_id)}`;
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
		const categoryOptionsHtml = Object.entries(CATEGORIES)
			.map(([key, label]) => `<option value="${key}">${label}</option>`)
			.join('');

		container.innerHTML = `
			<div class="ym-app-shell">
				<header class="ym-header">
					<div class="ym-header-top">
						<h1 class="ym-title">⚡ ずとまよ寄り道マップ</h1>
						<a href="${escapeHtml(ymConfig.mainBlogUrl)}" class="ym-blog-link" target="_blank" rel="noopener">📖 管理人の遠征記へ</a>
					</div>
					<div class="ym-controls">
						<select id="ym-cat-filter" class="ym-select">
							<option value="all">全カテゴリー表示</option>
							${categoryOptionsHtml}
						</select>
						<select id="ym-venue-select" class="ym-select">
							<option value="0">全23会場（全国表示）</option>
						</select>
					</div>
				</header>

				<div class="ym-map-wrap">
					<div id="ym-google-map"></div>
				</div>

				<div class="ym-tabs">
					<button type="button" class="ym-tab-btn active" data-tab="spots">📍 寄り道スポット</button>
					<button type="button" class="ym-tab-btn" data-tab="blogs">📖 みんなの遠征記</button>
				</div>

				<main id="ym-panel-content" class="ym-panel"></main>

				<footer class="ym-footer-note">
					※本サイトは『ずっと真夜中でいいのに。』を応援する個人の非公式ファンサイトです。公式とは一切関係ありません。
				</footer>

				<div class="ym-bottom-bar">
					<div class="ym-bottom-inner">
						<button type="button" id="ym-open-yorimichi" class="ym-action-btn ym-btn-yorimichi">🎒 寄り道を記録する</button>
						<button type="button" id="ym-open-local" class="ym-action-btn ym-btn-local">🏠 地元のおすすめを教える</button>
					</div>
				</div>
			</div>

			<div id="ym-post-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 id="ym-modal-title" class="ym-modal-title"></h2>
						<button type="button" id="ym-close-modal" class="ym-close-btn">×</button>
					</div>
					<p id="ym-modal-desc" style="font-size:12px; color:#94a3b8; margin:0 0 12px;"></p>

					<form id="ym-spot-form">
						<div id="ym-past-toggle-wrap" class="ym-form-group" style="background:#1f253a; padding:8px 10px; border-radius:8px;">
							<label style="font-size:13px; display:flex; align-items:center; gap:6px; cursor:pointer;">
								<input type="checkbox" id="ym-is-past">
								<span>✨ 前行ったときによかった名店（過去遠征の実績）として登録</span>
							</label>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">① お店・スポット検索（必須）</label>
							<input type="text" id="ym-place-search" class="ym-input" placeholder="店名や施設名を入力（例：広島 ラーメン 〇〇）" required>
							<div id="ym-selected-place-info" style="font-size:11px; color:#22d3ee; margin-top:4px;"></div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">② 最寄り会場</label>
							<select id="ym-form-venue" class="ym-select"></select>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">③ カテゴリー</label>
							<select id="ym-form-category" class="ym-select">${categoryOptionsHtml}</select>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">④ 一言コメント（必須・${MAP_CONSTANTS.MAX_COMMENT_LENGTH}文字以内）</label>
							<textarea id="ym-form-comment" class="ym-textarea" rows="3" maxlength="${MAP_CONSTANTS.MAX_COMMENT_LENGTH}" required></textarea>
							<div id="ym-char-count" style="font-size:11px; text-align:right; color:#94a3b8;">0 / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}</div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">⑤ ニックネーム（任意）</label>
							<input type="text" id="ym-form-nickname" class="ym-input" maxlength="40" placeholder="未入力時は自動設定されます">
						</div>

						<button type="submit" id="ym-submit-btn" class="ym-submit-btn">マップにピンを立てる</button>
					</form>

					<div id="ym-complete-box" style="display:none; text-align:center; padding:10px 0;">
						<div style="font-size:32px; margin-bottom:6px;">🎉</div>
						<h3 style="margin:0 0 8px; font-size:16px;">マップに登録しました！</h3>
						<p style="font-size:13px; color:#cbd5e1;">Xにポストして遠征仲間にシェアしよう！</p>
						<a id="ym-x-share-link" href="#" target="_blank" rel="noopener" class="ym-x-share-btn">𝕏 でポストしてみんなに教える</a>
					</div>
				</div>
			</div>
		`;
	}
});