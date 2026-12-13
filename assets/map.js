document.addEventListener('DOMContentLoaded', () => {
	const rootElement = document.getElementById('ym-app');
	if (!rootElement || typeof ymConfig === 'undefined') {
		return;
	}

	const MAP_CONSTANTS = {
		DEFAULT_CENTER: { lat: 35.6812, lng: 136.7671 },
		ZOOM_OVERVIEW: 5,
		ZOOM_VENUE_FOCUS: 14,
		ZOOM_MINI_MAP: 15,
		NEARBY_RADIUS_METERS: 1500,
		MAX_CANDIDATES: 8,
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

	const CATEGORY_SEARCH_KEYWORDS = {
		ramen: 'ラーメン 麺',
		meibutsu: '名物 郷土料理 お土産',
		cafe: '喫茶店 カフェ',
		food: '食堂 レストラン 居酒屋',
		sightseeing: '観光 神社 公園 商業施設',
		other: ''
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
			description: '①会場 → ②カテゴリーの順に選ぶと、周辺の「もしかして？」候補がミニマップに出ます！',
			placeholder: '例：16時時点で待ちなし！回転が早くて開演前に助かるラーメン屋。',
			showPastToggle: true
		},
		local: {
			title: '🏠 地元民のおすすめを教える',
			description: '①会場 → ②カテゴリーの順に選ぶと、周辺の候補がミニマップに出ます！',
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
		activeMarkers: [],
		miniMap: null,
		miniMarkers: [],
		miniSelectedMarker: null,
		nearbyCache: {},
		isMapExpanded: false
	};

	initApp();

	function initApp() {
		renderAppShell(rootElement);
		bindEventListeners();
		initScrollMapExpansion();
		loadInitialData();
	}

	/**
	 * 下へスクロールしてブランドヘッダーが隠れたら、マップを大きく広げる
	 */
	function initScrollMapExpansion() {
		const brandHeader = document.getElementById('ym-brand-header');
		const mapWrap = document.getElementById('ym-map-wrap');
		const stickyControls = document.getElementById('ym-sticky-controls');
		if (!brandHeader || !mapWrap || !stickyControls) {
			return;
		}

		const updateStickyOffsetAndSize = () => {
			const controlsHeight = stickyControls.offsetHeight || 52;
			mapWrap.style.top = `${controlsHeight}px`;

			const threshold = Math.max(40, brandHeader.offsetHeight - 10);
			const shouldExpand = window.scrollY >= threshold;

			if (shouldExpand !== state.isMapExpanded) {
				state.isMapExpanded = shouldExpand;
				mapWrap.classList.toggle('is-expanded', shouldExpand);

				if (state.googleMap && typeof google !== 'undefined' && google.maps) {
					setTimeout(() => {
						const currentCenter = state.googleMap.getCenter();
						google.maps.event.trigger(state.googleMap, 'resize');
						if (currentCenter) {
							state.googleMap.setCenter(currentCenter);
						}
					}, 260);
				}
			}
		};

		window.addEventListener('scroll', updateStickyOffsetAndSize, { passive: true });
		window.addEventListener('resize', updateStickyOffsetAndSize, { passive: true });
		updateStickyOffsetAndSize();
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
			// ignore
		}
	}

	// ==========================================================================
	// 投稿モーダル：会場 → カテゴリー → ミニマップ＆「もしかして」候補検索フロー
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
		const category = document.getElementById('ym-form-category').value;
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
		candidatesGrid.innerHTML = '<span style="font-size:11px; color:#64748b;">🔍 周辺の候補を探しています...</span>';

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
				<strong>📍 選択中: ${escapeHtml(placeObj.place_name)}</strong><br>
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

		autoSelectNearestVenueIfUnset(placeObj.lat, placeObj.lng);
	}

	function autoSelectNearestVenueIfUnset(lat, lng) {
		const venueSelect = document.getElementById('ym-form-venue');
		if (parseInt(venueSelect.value, 10) > 0 || state.venues.length === 0) {
			return;
		}
		let minDist = Infinity;
		let nearestId = state.venues[0].id;
		state.venues.forEach(v => {
			if (!v.lat || !v.lng) {
				return;
			}
			const dist = Math.hypot(v.lat - lat, v.lng - lng);
			if (dist < minDist) {
				minDist = dist;
				nearestId = v.id;
			}
		});
		venueSelect.value = String(nearestId);
	}

	// ==========================================================================
	// イベントバインド & フォーム送信
	// ==========================================================================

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

		document.getElementById('ym-shiori-btn').addEventListener('click', () => {
			window.print();
		});

		document.querySelectorAll('.ym-tab-btn').forEach(btn => {
			btn.addEventListener('click', () => {
				document.querySelectorAll('.ym-tab-btn').forEach(b => b.classList.remove('active'));
				btn.classList.add('active');
				state.activeTab = btn.dataset.tab;
				renderActiveTabPanel();
			});
		});

		document.getElementById('ym-panel-content').addEventListener('click', event => {
			const likeBtn = event.target.closest('.ym-like-btn');
			if (likeBtn) {
				event.stopPropagation();
				const spotId = parseInt(likeBtn.dataset.likeSpotId, 10);
				if (spotId) {
					handleLikeSpot(spotId);
				}
				return;
			}

			const card = event.target.closest('.ym-card-clickable');
			if (card) {
				const spotId = parseInt(card.dataset.spotId, 10);
				if (spotId) {
					openSpotDetailModal(spotId);
				}
			}
		});

		document.getElementById('ym-open-yorimichi').addEventListener('click', () => openPostModal('yorimichi'));
		document.getElementById('ym-open-local').addEventListener('click', () => openPostModal('local'));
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

		document.getElementById('ym-form-venue').addEventListener('change', updateMiniMapAndCandidates);
		document.getElementById('ym-form-category').addEventListener('change', updateMiniMapAndCandidates);

		document.getElementById('ym-form-comment').addEventListener('input', event => {
			document.getElementById('ym-char-count').textContent =
				`${event.target.value.length} / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}`;
		});

		document.getElementById('ym-spot-form').addEventListener('submit', handleCreateSpotSubmit);
	}

	function openPostModal(mode) {
		state.modalMode = mode;
		state.selectedPlace = null;

		const formEl = document.getElementById('ym-spot-form');
		formEl.reset();
		formEl.style.display = 'block';
		document.getElementById('ym-complete-box').style.display = 'none';
		document.getElementById('ym-selected-place-info').innerHTML = '';
		document.getElementById('ym-candidates-wrap').style.display = 'none';
		document.getElementById('ym-char-count').textContent = `0 / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}`;

		if (state.selectedVenueId > 0) {
			document.getElementById('ym-form-venue').value = String(state.selectedVenueId);
		}

		const copy = MODAL_COPY[mode] || MODAL_COPY.yorimichi;
		document.getElementById('ym-modal-title').textContent = copy.title;
		document.getElementById('ym-modal-desc').textContent = copy.description;
		document.getElementById('ym-form-comment').placeholder = copy.placeholder;
		document.getElementById('ym-past-toggle-wrap').style.display = copy.showPastToggle ? 'block' : 'none';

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
		const category = document.getElementById('ym-form-category').value;

		if (!venueId) {
			alert('① 最寄り会場を選択してください。');
			return;
		}
		if (!category) {
			alert('② カテゴリーを選択してください。');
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
			alert('③ お店・スポットを候補から選ぶか店名を入力してください。');
			return;
		}

		let spotType = 'yorimichi';
		if (state.modalMode === 'local') {
			spotType = 'local_rec';
		} else if (document.getElementById('ym-is-past').checked) {
			spotType = 'past_best';
		}

		const payload = {
			...placeData,
			venue_id: venueId,
			spot_type: spotType,
			category,
			time_slot: document.getElementById('ym-form-time').value,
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

			const typeMeta = SPOT_TYPE_META[spotType] || SPOT_TYPE_META.yorimichi;
			const tweetLines = [
				`${typeMeta.sharePrefix}『${result.spot.place_name}』`,
				`「${result.spot.comment}」`,
				`${ymConfig.siteTitle}に登録しました！🗺️`,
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

	function buildGoogleMapsSearchUrl(spot) {
		const query = encodeURIComponent(`${spot.place_name} ${spot.address || ''}`.trim());
		let url = `https://www.google.com/maps/search/?api=1&query=${query}`;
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
				<!-- スクロールすると自然に上へ消えるブランドヘッダー -->
				<div id="ym-brand-header" class="ym-brand-header">
					<h1 class="ym-title">⚡ ${escapeHtml(ymConfig.siteTitle)}</h1>
					<p class="ym-unofficial-note">
						※『ずっと真夜中でいいのに。』を応援するファンによる非公式・個人運営サイトです。公式とは一切関係ありません。
					</p>
					<div class="ym-header-actions">
						<a href="${escapeHtml(ymConfig.mainBlogUrl)}" class="ym-blog-link" target="_blank" rel="noopener">📖 管理人の遠征記へ</a>
						<button type="button" id="ym-shiori-btn" class="ym-shiori-btn">🖨️ しおりPDF保存</button>
					</div>
					<p class="ym-tagline">
						ログイン不要・誰でも10秒で追加OK！「駅前のカフェで充電できた」「開演前でも待ちなし」など1行メモも大歓迎です。
					</p>
				</div>

				<!-- 下へスクロールした時、ここだけが画面最上部に固定される -->
				<div id="ym-sticky-controls" class="ym-sticky-controls">
					<div class="ym-controls">
						<select id="ym-venue-select" class="ym-select">
							<option value="0">全会場表示</option>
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
				</div>

				<!-- 下へスクロールすると大きく広がって固定されるメイン地図 -->
				<div id="ym-map-wrap" class="ym-map-wrap">
					<div id="ym-google-map"></div>
				</div>

				<div class="ym-tabs">
					<button type="button" class="ym-tab-btn active" data-tab="spots">📍 みんなの寄り道</button>
					<button type="button" class="ym-tab-btn" data-tab="blogs">📖 遠征記リンク集</button>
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

			<!-- 新規スポット投稿モーダル -->
			<div id="ym-post-modal" class="ym-modal-backdrop">
				<div class="ym-modal">
					<div class="ym-modal-header">
						<h2 id="ym-modal-title" class="ym-modal-title"></h2>
						<button type="button" id="ym-close-modal" class="ym-close-btn">×</button>
					</div>
					<p id="ym-modal-desc" style="font-size:12px; color:#475569; margin:0 0 12px;"></p>

					<form id="ym-spot-form">
						<div id="ym-past-toggle-wrap" class="ym-form-group" style="background:#f8fafc; padding:8px 10px; border-radius:8px; border:1px solid #e2e8f0;">
							<label style="font-size:12.5px; display:flex; align-items:center; gap:6px; cursor:pointer; font-weight:600;">
								<input type="checkbox" id="ym-is-past">
								<span>✨ 前行ったときによかった名店（過去遠征の実績）として登録</span>
							</label>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">① 最寄り会場を選択（必須）</label>
							<select id="ym-form-venue" class="ym-select" required></select>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">② カテゴリーを選択（必須・周辺候補が自動表示されます）</label>
							<select id="ym-form-category" class="ym-select" required>
								<option value="">-- カテゴリーを選択してください --</option>
								${categoryOptionsHtml}
							</select>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">③ お店・スポットを選択または検索（必須）</label>
							<div class="ym-mini-map-box">
								<div id="ym-modal-mini-map"></div>
							</div>

							<div id="ym-candidates-wrap" class="ym-candidates-box" style="display:none;">
								<div style="font-size:11.5px; font-weight:700; color:#0369a1;">💡 もしかしてこのお店？（タップで確定）</div>
								<div id="ym-candidates-grid" class="ym-candidates-grid"></div>
							</div>

							<div style="margin-top:8px;">
								<input type="text" id="ym-place-search" class="ym-input" placeholder="候補にない場合は店名を入力して検索（例：広島 ラーメン 〇〇）" required>
							</div>
							<div id="ym-selected-place-info"></div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">④ おすすめ時間帯</label>
							<select id="ym-form-time" class="ym-select">
								${timeSlotOptionsHtml}
							</select>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">⑤ 一言メモ（必須・${MAP_CONSTANTS.MAX_COMMENT_LENGTH}文字以内）</label>
							<textarea id="ym-form-comment" class="ym-textarea" rows="3" maxlength="${MAP_CONSTANTS.MAX_COMMENT_LENGTH}" required></textarea>
							<div id="ym-char-count" style="font-size:11px; text-align:right; color:#64748b;">0 / ${MAP_CONSTANTS.MAX_COMMENT_LENGTH}</div>
						</div>

						<div class="ym-form-group">
							<label class="ym-label">⑥ ニックネーム（任意）</label>
							<input type="text" id="ym-form-nickname" class="ym-input" maxlength="40" placeholder="未入力時は「名無しの遠征民」になります">
						</div>

						<button type="submit" id="ym-submit-btn" class="ym-submit-btn">マップにピンを立てる</button>
					</form>

					<div id="ym-complete-box" style="display:none; text-align:center; padding:12px 0;">
						<div style="font-size:32px; margin-bottom:6px;">🎉</div>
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
						<h2 class="ym-modal-title">📍 スポット詳細・現地レポ</h2>
						<button type="button" id="ym-close-detail-modal" class="ym-close-btn">×</button>
					</div>
					<div id="ym-detail-body"></div>
				</div>
			</div>
		`;
	}
});