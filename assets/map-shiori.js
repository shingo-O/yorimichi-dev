(function (global) {
	'use strict';

	function createShioriTools(deps) {
		const {
			ymConfig,
			CATEGORIES,
			PRIVATE_TYPE_LABELS,
			HOURS_LIST,
			QUARTER_HOURS_OPTIONS,
			STORAGE_KEYS,
			HEART_OUTLINE_SVG,
			HEART_FILLED_SVG,
			BOOKMARK_OUTLINE_SVG,
			SHARE_SVG,
			EDIT_PEN_SVG,
			TRASH_SVG,
			pendingBookmarkOps,
			createRafThrottle,
			syncWishlistCandidatesIntoPlan,
			state,
			loadSavedJson,
			showToast,
			recordGuestShioriCode,
			removeGuestShioriCode,
			escapeHtml,
			getCategoryObj,
			getCategoryAccentKey,
			getPlanDaysAccentKey,
			getVenueById,
			getVenueTitle,
			getSpotById,
			isQuestionSaved,
			isMyQuestion,
			getWeekdayDescriptions,
			getSlotOpenStatusForCandidate,
			renderBusinessHoursHtml,
			buildGoogleMapsPlaceUrl,
			buildGoogleMapsDirUrl,
			apiFetch,
			applyPayload,
			ensureMyPlansLoaded,
			getShioriItemGcalStatus,
			buildGcalStatusBadgeHtml,
			buildGcalItemLinkHtml,
			buildMiniHelpBtn,
			refreshMainMapPins,
			renderMypageView,
			ARROW_DOWN_SVG,
			EXT_LINK_SVG,
			PRINT_DOC_SVG,
			MAP_PIN_SVG,
			COPY_SHIORI_SVG,
			buildVenueGoogleMapsQuery,
			calcStraightDistanceMeters,
			formatStraightDistanceLabel,
			buildGoogleMapsDirectionsUrl,
			getAnswersForQuestion,
			syncTabButtons,
			renderActivePanel,
			getTodayJstIso,
			getPlanDayIso,
			formatPlanDayLabel,
			isPlanDayLive,
			EYE_OPEN_SVG,
			EYE_CLOSED_SVG,
			CLOSE_X_SVG,
			CHECK_CIRCLE_SVG,
			CHEVRON_DOWN_SVG,
			CHEVRON_UP_SVG,
			openSpotModal,
			openConfirmModal
		} = deps;

		let shioriSaveTimer = null;
		let shioriSaveInFlight = false;
		let shioriSavePromise = null;
		let shioriSaveQueued = false;
		let shioriMutationVersion = 0;
		const deletedPlanCodes = new Set();
		let shioriCloneInFlight = false;

		async function waitForShioriSaveInFlight() {
			if (shioriSaveInFlight && shioriSavePromise) {
				await shioriSavePromise;
			}
		}
		function markActiveShioriDirty() {
			shioriMutationVersion += 1;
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

			const editSubTab = state.shioriEditSubTab === 'route' ? 'route' : 'timeline';
			const editRouteCount = editDistRows.length;
			const editSubTabsHtml = `
				<div class="ym-shiori-edit-subtabs" role="tablist" aria-label="編集表示切替">
					<button type="button" class="ym-shiori-edit-subtab-btn ${editSubTab === 'timeline' ? 'is-active' : ''}" data-shiori-edit-subtab="timeline" role="tab" aria-selected="${editSubTab === 'timeline' ? 'true' : 'false'}">タイムライン</button>
					<button type="button" class="ym-shiori-edit-subtab-btn ${editSubTab === 'route' ? 'is-active' : ''}" data-shiori-edit-subtab="route" role="tab" aria-selected="${editSubTab === 'route' ? 'true' : 'false'}">経路・距離${editRouteCount > 0 ? `<span class="ym-shiori-edit-subtab-count">${editRouteCount}</span>` : ''}</button>
				</div>
			`;
			const editRoutePanelHtml = editDistStripHtml
				|| '<p class="ym-shiori-empty-guide">2件以上の予定を配置すると、区間ごとの直線距離とGoogleマップ経路リンクが表示されます。</p>';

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
						${editSubTabsHtml}
						${editSubTab === 'route'
							? `
								${editRoutePanelHtml}
								<div class="ym-shiori-bottom-save-bar">
									<button type="button" class="ym-btn-primary ym-shiori-save-btn" data-finish-shiori-edit="1">編集を終える</button>
								</div>
							`
							: `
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
							`}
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


		return {
			markActiveShioriDirty,
			waitForShioriSaveInFlight,
			dedupePlansList,
			getShioriItemAccentKey,
			getShioriItemGenreLabel,
			getShioriItemKey,
			isShioriItemCandidate,
			resolveShioriItemSpot,
			findShioriItemByKey,
			isProtectedLiveScheduleItem,
			isShioriOwner,
			upsertMyPlanInState,
			isVenueLocationShioriItem,
			resolveShioriItemCoords,
			renderTimelineDistanceSegmentHtml,
			buildShioriNumberedPinEntries,
			renderShioriSeqBadgeHtml,
			resolveSelectedCandidateTarget,
			renderPlacingDistHintHtml,
			resolveInitialShioriView,
			isShioriEditing,
			renderShioriViewScheduleHtml,
			formatPlanDisplayTitle,
			renderPlanCardHtml,
			renderPlansTab,
			timeToMinutes,
			minutesToTime,
			computeEndTime,
			floorToZoomStep,
			buildZoomSlots,
			isSpotOutsideHoursAt,
			resolveItemRouteLink,
			renderShioriMatrixHtml,
			getDefaultSlotDurationMinutes,
			resolvePlacementDurationMinutes,
			isSpotAlreadyInPlan,
			isSpotScheduledInPlan,
			getLinkedQuestionsForPlan,
			getUnplacedCandidatesForPlan,
			getRemainingCandidateCountForPlan,
			hasUnplacedCandidatesForPlan,
			renderCandidateSectionsHtml,
			addSpotAsCandidateToActivePlan,
			ensureAddCandidateModalEl,
			renderAddCandidateModal,
			openAddCandidateModal,
			closeAddCandidateModal,
			renderCandidateChipsHtml,
			ensureCandidateBottomSheetEl,
			updateCandidateSheetMaxHeight,
			renderCandidateBottomSheet,
			openCandidateBottomSheet,
			syncPlacingBanner,
			closeCandidateBottomSheet,
			renderPublicStatusEyeIcon,
			renderShioriWorkspace,
			syncEditModeFab,
			renderActiveShioriDock,
			cloneShioriByCode,
			updateSaveIndicator,
			rerenderCurrentShioriHost,
			persistActiveShioriImmediate,
			flushActiveShioriEdits,
			schedulePersistActiveShiori,
			getActiveShioriSpotIdSet,
			requestDeleteShiori,
			formatShioriAsPlainText,
			openShioriSharePreview,
			syncShioriLikeButtonsUi,
			openShioriByCode
		};
	}

	global.YM_SHIORI = {
		create: createShioriTools
	};
}(typeof window !== 'undefined' ? window : this));
