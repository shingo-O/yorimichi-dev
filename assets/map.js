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

	const TIME_SLOTS = {
		before_live: '☀️ 開演前（昼〜夕方）',
		after_live: '🌙 終演後（夜）',
		next_day: '🌅 翌日・観光',
		anytime: '🕒 いつでも'
	};

	const SPOT_TYPE_META = {
		yorimichi: { label: '🎒 今回の寄り道', badgeClass: 'ym-badge-yorimichi', sharePrefix: '🎒【遠征の寄り道】' },
		past_best: { label: '✨ 過去遠征の推し店', badgeClass: 'ym-badge-past', sharePrefix: '✨【過去遠征の推し店】' },
		local_rec: { label: '🏠 地元民のおすすめ！', badgeClass: 'ym-badge-local', sharePrefix: '🏠【地元民のおすすめ！】' }
	};

	const VISIT_STATUS_META = {
		visited_now: { label: '🎒 今回行ってきた！', sharePrefix: '🎒【行ってきたレポ】' },
		visited_past: { label: '✨ 前に行ったことある！', sharePrefix: '✨【行ったことあるレポ】' }
	};

	const MODAL_COPY = {
		yorimichi: {
			title: '🎒 寄り道スポットを登録する',
			description: '遠征先の「旅のしおり」や、終演後の1行余韻メモを気軽にピン留めしよう！',
			placeholder: '例：16時時点で待ちなし！回転が早くて開演前に助かるラーメン屋。',
			showPastToggle: true
		},
		local: {
			title: '🏠 地元民のおすすめを教える',
			description: '遠征してくるずとまろに、地元ならではの推し店や名物を「おせっかい」で教えてあげよう！',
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
		activeDetailSpotId: null,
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
			selectDefaultActiveVenue();
			initGoogleMap();
			renderActiveTabPanel();
		} catch (error) {
			document.getElementById('ym-panel-content').innerHTML =
				'<p style="text-align:center; padding:20px;">データの読み込みに失敗しました。</p>';
		}
	}

	/**
	 * 開催当日・前日の会場があれば自動で初期選択する
	 */
	function selectDefaultActiveVenue() {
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
					<strong>🗺️ Google Maps プレビュー待機中</strong><br>
					管理画面「設定 ＞ 寄り道マップ設定」で Google Maps API キーを保存すると地図と店名検索が有効になります。<br>
					下のリスト表示・感想追記・投稿フォームの動作確認はこのまま行えます！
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
		if (state.selectedVenueId > 0) {
			focusMapOnVenue(state.selectedVenueId);
		}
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

			// ピンタップでもリストタップと同じ統合詳細モーダルを開く
			marker.addListener('click', () => openSpotDetailModal(spot.id));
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

	/**
	 * 会場プルダウンに「会場名 (〇件)」の登録件数バッジを反映
	 */
	function populateVenueDropdowns() {
		const headerSelect = document.getElementById('ym-venue-select');
		const modalSelect = document.getElementById('ym-form-venue');

		const countByVenue = {};
		state.spots.forEach(spot => {
			countByVenue[spot.venue_id] = (countByVenue[spot.venue_id] || 0) + 1;
		});

		headerSelect.innerHTML = `<option value="0">全会場表示 (${state.spots.length}件)</option>`;
		modalSelect.innerHTML = '';

		state.venues.forEach(venue => {
			const count = countByVenue[venue.id] || 0;
			const datePrefix = venue.dates ? `${venue.dates} ` : '';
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
		const selectedCategory = document.getElementById('ym-cat-filter').value;
		const selectedTimeSlot = document.getElementById('ym-time-filter').value;

		return state.spots.filter(spot => {
			const matchesVenue = state.selectedVenueId === 0 || spot.venue_id === state.selectedVenueId;
			const matchesCategory = selectedCategory === 'all' || spot.category === selectedCategory;
			const matchesTime = selectedTimeSlot === 'all' || spot.time_slot === selectedTimeSlot || spot.time_slot === 'anytime';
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
		const guideHtml = `
			<div class="ym-guide-banner">
				💡 <strong>「16時時点で待ちなし」「電源席あり」</strong>など1行の現地メモでも大歓迎！カードをタップすると<strong>「実際に行った感想」</strong>を追記できます。
			</div>
		`;

		if (filteredSpots.length === 0) {
			container.innerHTML = `
				${guideHtml}
				<div style="text-align:center; color:#64748b; padding:28px 12px;">
					<p style="margin:0; font-size:13px;">まだスポットが登録されていません。<br>下のボタンから最初の1件をメモしてみませんか？</p>
				</div>
			`;
			return;
		}

		container.innerHTML = guideHtml + filteredSpots.map(createSpotCardHtml).join('');
	}

	function createSpotCardHtml(spot) {
		const typeMeta = SPOT_TYPE_META[spot.spot_type] || SPOT_TYPE_META.yorimichi;
		const categoryLabel = CATEGORIES[spot.category] || '✨ その他';
		const timeLabel = TIME_SLOTS[spot.time_slot] || '';
		const reportCount = Array.isArray(spot.reports) ? spot.reports.length : 0;
		const isLiked = isSpotLikedLocally(spot.id);

		return `
			<article class="ym-card ym-card-clickable" data-spot-id="${spot.id}">
				<div class="ym-card-badges">
					<span class="ym-badge ${typeMeta.badgeClass}">${typeMeta.label}</span>
					<span class="ym-badge">${categoryLabel}</span>
					${timeLabel ? `<span class="ym-badge">${timeLabel}</span>` : ''}
					${reportCount > 0 ? `<span class="ym-badge ym-badge-report-count">💬 感想 ${reportCount}件</span>` : ''}
				</div>
				<h3 class="ym-place-name">${escapeHtml(spot.place_name)}</h3>
				<p class="ym-comment">${escapeHtml(spot.comment)}</p>
				<div class="ym-card-footer">
					<span>by ${escapeHtml(spot.nickname)}</span>
					<div class="ym-card-actions">
						<button type="button" class="ym-like-btn ${isLiked ? 'liked' : ''}" data-like-spot-id="${spot.id}">
							👍 助かった！ <span>${spot.likes_count || 0}</span>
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
				<a href="${dmUrl}" target="_blank" rel="noopener" class="ym-gmap-btn">管理人のX（${dmLabel}）へDMで掲載申請する</a>
			</div>
		`;
	}

	function createBlogCardHtml(blog) {
		const badgeHtml = blog.is_admin
			? '<span class="ym-badge ym-badge-local">👑 管理人の遠征記</span>'
			: '<span class="ym-badge ym-badge-yorimichi">📖 遠征民の記録</span>';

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

	/**
	 * 統合スポット詳細モーダル（ピンタップ・カードタップ共通）
	 */
	function openSpotDetailModal(spotId) {
		const spot = state.spots.find(item => item.id === spotId);
		if (!spot) {
			return;
		}

		state.activeDetailSpotId = spot.id;
		const typeMeta = SPOT_TYPE_META[spot.spot_type] || SPOT_TYPE_META.yorimichi;
		const categoryLabel = CATEGORIES[spot.category] || '✨ その他';
		const timeLabel = TIME_SLOTS[spot.time_slot] || '';
		const googleMapsUrl = buildGoogleMapsSearchUrl(spot);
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
					<span class="ym-badge">${categoryLabel}</span>
					${timeLabel ? `<span class="ym-badge">${timeLabel}</span>` : ''}
				</div>
				<h3 style="margin:6px 0; font-size:17px; color:#0f172a;">${escapeHtml(spot.place_name)}</h3>
				${spot.address ? `<p style="margin:0 0 8px; font-size:11px; color:#64748b;">📍 ${escapeHtml(spot.address)}</p>` : ''}
				<p style="margin:0 0 10px; font-size:13px; color:#1e293b; line-height:1.55;">${escapeHtml(spot.comment)}</p>
				<div class="ym-card-footer">
					<span>最初の投稿: ${escapeHtml(spot.nickname)}</span>
					<div class="ym-card-actions">
						<button type="button" class="ym-like-btn ${isLiked ? 'liked' : ''}" id="ym-detail-like-btn" data-like-spot-id="${spot.id}">
							👍 助かった！ / 行きたい！ <span id="ym-detail-like-count">${spot.likes_count || 0}</span>
						</button>
						<a href="${googleMapsUrl}" target="_blank" rel="noopener" class="ym-gmap-btn">Googleマップで開く ↗</a>
					</div>
				</div>
			</div>

			<div class="ym-reports-section-title">
				<span>💬 みんなの実際に行った感想（${reports.length}件）</span>
			</div>
			<div id="ym-detail-reports-list">${reportsHtml}</div>

			<div class="ym-report-form-box">
				<h4 style="margin:0 0 8px; font-size:13px; color:#0369a1;">✍️ 実際に行った感想・現地レポを1行追記する</h4>
				<form id="ym-report-form">
					<div class="ym-form-group" style="display:flex; gap:12px; font-size:12px;">
						<label style="cursor:pointer;"><input type="radio" name="ym_visit_status" value="visited_now" checked> 🎒 今回行ってきた！</label>
						<label style="cursor:pointer;"><input type="radio" name="ym_visit_status" value="visited_past"> ✨ 前に行ったことある！</label>
					</div>
					<div class="ym-form-group">
						<textarea id="ym-report-comment" class="ym-textarea" rows="2" maxlength="${MAP_CONSTANTS.MAX_COMMENT_LENGTH}" placeholder="例：終演後でも並ばず入れた！名物の〇〇が最高でした（140字以内）" required></textarea>
					</div>
					<div class="ym-form-group">
						<input type="text" id="ym-report-nickname" class="ym-input" maxlength="40" placeholder="ニックネーム（任意・未入力時は名無しの遠征民）">
					</div>
					<button type="submit" id="ym-report-submit-btn" class="ym-submit-btn">感想を追記する</button>
				</form>
				<div id="ym-report-complete-box" style="display:none; text-align:center; padding-top:8px;">
					<p style="font-size:12px; font-weight:700; color:#0369a1; margin:0 0 6px;">🎉 感想を追記しました！</p>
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
			`${ymConfig.siteTitle}に感想を追記しました！🗺️`,
			ymConfig.pageUrl,
			ymConfig.hashtag
		];
		return `https://twitter.com/intent/tweet?text=${encodeURIComponent(lines.join('\n'))}`;
	}

	/**
	 * ワンタップ応援ボタン（👍 助かった！ / 行きたい！）
	 */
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
			// ネットワーク失敗時はローカル表示のみ維持
		}
	}

	function isSpotLikedLocally(spotId) {
		try {
			const liked = JSON.parse(localStorage.getItem('ym_liked_spots') || '[]');
			return liked.includes(spotId);
		} catch (e) {
			return false;
		}
	}

	function markSpotLikedLocally(spotId) {
		try {
			const liked = JSON.parse(localStorage.getItem('ym_liked_spots') || '[]');
			if (!liked.includes(spotId)) {
				liked.push(spotId);
				localStorage.setItem('ym_liked_spots', JSON.stringify(liked));
			}
		} catch (e) {
			// ignore storage errors
		}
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

		document.getElementById('ym-time-filter').addEventListener('change', () => {
			refreshMapMarkers();
			renderActiveTabPanel();
		});

		document.querySelectorAll('.ym-tab-btn').forEach(tabButton => {
			tabButton.addEventListener('click', () => switchTab(tabButton));
		});

		// パネル内のカードクリック・いいねボタンクリックのイベント委譲
		document.getElementById('ym-panel-content').addEventListener('click', event => {
			const likeBtn = event.target.closest('[data-like-spot-id]');
			if (likeBtn) {
				event.stopPropagation();
				handleLikeSpot(parseInt(likeBtn.dataset.likeSpotId, 10));
				return;
			}

			const cardEl = event.target.closest('[data-spot-id]');
			if (cardEl && !event.target.closest('a')) {
				openSpotDetailModal(parseInt(cardEl.dataset.spotId, 10));
			}
		});

		// 詳細モーダル内のいいねボタン
		document.getElementById('ym-detail-modal').addEventListener('click', event => {
			const likeBtn = event.target.closest('[data-like-spot-id]');
			if (likeBtn) {
				handleLikeSpot(parseInt(likeBtn.dataset.likeSpotId, 10));
			}
		});

		document.getElementById('ym-close-detail-modal').addEventListener('click', closeSpotDetailModal);
		document.getElementById('ym-open-yorimichi').addEventListener('click', () => openPostModal('yorimichi'));
		document.getElementById('ym-open-local').addEventListener('click', () => openPostModal('local'));
		document.getElementById('ym-close-modal').addEventListener('click', closePostModal);
		document.getElementById('ym-print-shiori').addEventListener('click', () => window.print());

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
			populateVenueDropdowns();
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
			time_slot: document.getElementById('ym-form-time').value,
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
			`${ymConfig.siteTitle}に登録しました！🗺️`,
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

		const timeSlotOptionsHtml = Object.entries(TIME_SLOTS)
			.map(([key, label]) => `<option value="${key}">${label}</option>`)
			.join('');

		container.innerHTML = `
			<div class="ym-app-shell">
				<header class="ym-header">
					<div class="ym-header-top">
						<h1 class="ym-title">⚡ ${escapeHtml(ymConfig.siteTitle)}</h1>
						<div class="ym-header-actions">
							<button type="button" id="ym-print-shiori" class="ym-shiori-btn">🖨️ しおり出力</button>
							<a href="${escapeHtml(ymConfig.mainBlogUrl)}" class="ym-blog-link" target="_blank" rel="noopener">📖 管理人の遠征記</a>
						</div>
					</div>
					<p class="ym-unofficial-note">※『ずっと真夜中でいいのに。』ファンによる非公式・個人運営の共有マップです</p>
					<p class="ym-tagline">ライブ前の「旅のしおり」から、終演後の「余韻の寄り道」まで。地元ずとまろのおせっかいと、遠征民の体験でつくる共有マップ</p>

					<!-- 絞り込みバー：左から「会場 (1.35fr) ＞ カテゴリー ＞ 時間帯」 -->
					<div class="ym-controls">
						<select id="ym-venue-select" class="ym-select">
							<option value="0">全会場表示 (0件)</option>
						</select>
						<select id="ym-cat-filter" class="ym-select">
							<option value="all">全カテゴリー</option>
							${categoryOptionsHtml}
						</select>
						<select id="ym-time-filter" class="ym-select">
							<option value="all">全時間帯</option>
							${timeSlotOptionsHtml}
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

			<!-- 新規スポット登録モーダル -->
			<div id="ym-post-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 id="ym-modal-title" class="ym-modal-title"></h2>
						<button type="button" id="ym-close-modal" class="ym-close-btn">×</button>
					</div>
					<p id="ym-modal-desc" style="font-size:12px; color:#64748b; margin:0 0 12px;"></p>

					<form id="ym-spot-form">
						<div id="ym-past-toggle-wrap" class="ym-form-group" style="background:#f8fafc; border:1px solid #e2e8f0; padding:8px 10px; border-radius:8px;">
							<label style="font-size:13px; display:flex; align-items:center; gap:6px; cursor:pointer;">
								<input type="checkbox" id="ym-is-past">
								<span>✨ 前行ったときによかった名店（過去遠征の実績）として登録</span>
							</label>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">① お店・スポット検索（必須）</label>
							<input type="text" id="ym-place-search" class="ym-input" placeholder="店名や施設名を入力（例：広島 ラーメン 〇〇）" required>
							<div id="ym-selected-place-info" style="font-size:11px; color:#0284c7; font-weight:600; margin-top:4px;"></div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">② 最寄り会場</label>
							<select id="ym-form-venue" class="ym-select"></select>
						</div>

						<div class="ym-form-group" style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
							<div>
								<label class="ym-label">③ カテゴリー</label>
								<select id="ym-form-category" class="ym-select">${categoryOptionsHtml}</select>
							</div>
							<div>
								<label class="ym-label">④ おすすめ時間帯</label>
								<select id="ym-form-time" class="ym-select">${timeSlotOptionsHtml}</select>
							</div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">⑤ 一言コメント・現地メモ（必須・${MAP_CONSTANTS.MAX_COMMENT_LENGTH}文字以内）</label>
							<textarea id="ym-form-comment" class="ym-textarea" rows="3" maxlength="${MAP_CONSTANTS.MAX_COMMENT_LENGTH}" required></textarea>
							<div id="ym-char-count" style="font-size:11px; text-align:right; color:#64748b;">0 / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}</div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">⑥ ニックネーム（任意）</label>
							<input type="text" id="ym-form-nickname" class="ym-input" maxlength="40" placeholder="未入力時は自動設定されます">
						</div>

						<button type="submit" id="ym-submit-btn" class="ym-submit-btn">マップにピンを立てる</button>
					</form>

					<div id="ym-complete-box" style="display:none; text-align:center; padding:12px 0;">
						<div style="font-size:32px; margin-bottom:6px;">🎉</div>
						<h3 style="margin:0 0 8px; font-size:16px;">マップに登録しました！</h3>
						<p style="font-size:13px; color:#64748b;">Xにポストして遠征仲間にシェアしよう！</p>
						<a id="ym-x-share-link" href="#" target="_blank" rel="noopener" class="ym-x-share-btn">𝕏 でポストしてみんなに教える</a>
					</div>
				</div>
			</div>

			<!-- 統合スポット詳細＆感想追記モーダル -->
			<div id="ym-detail-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 class="ym-modal-title">📍 スポット詳細・みんなの感想</h2>
						<button type="button" id="ym-close-detail-modal" class="ym-close-btn">×</button>
					</div>
					<div id="ym-detail-body"></div>
				</div>
			</div>
		`;
	}
});