(function (global) {
	'use strict';

	function createMapPinsTools(deps) {
		const {
			state,
			escapeHtml,
			getCategoryObj,
			getMarkerCollisionBehavior,
			createAdvMarkerPin,
			waitForGoogleMaps,
			getVenueById,
			getVenueTitle,
			getSpotById,
			getQuestionById,
			getAnswersForQuestion,
			getFilteredSpots,
			getMapPreviewPlanById,
			isShioriEditing,
			resolveShioriItemSpot,
			resolveShioriItemCoords,
			buildShioriNumberedPinEntries,
			resolveSelectedCandidateTarget,
			getUnplacedCandidatesForPlan,
			getLinkedQuestionsForPlan,
			isSpotBookmarkedOrInShiori,
			calcStraightDistanceMeters,
			formatStraightDistanceLabel,
			buildVenueGoogleMapsQuery,
			buildGoogleMapsDirectionsUrl,
			showMainVenueDrawer,
			showMainSpotDrawer
		} = deps;

		const CLUSTER_PIXEL_RADIUS = 52;
		const CLUSTER_ZOOM_DEBOUNCE_MS = 130;
		const CLUSTER_MIN_COUNT = 4;
		const PETAL_PAIR_ANGLE_DEG = 36;
		const PETAL_CAND_FALLBACK_RADIUS_PX = 18;
		const CLUSTER_EXPAND_INNER_LIMIT = 8;
		const PETAL_CLUSTER_RADIAL_OFFSET_PX = 8;
		const PETAL_OUTER_RING_RADIUS_PX = 48;

		const PLACING_FOCUS_PADDING_PX = 52;
		const MAX_PLACING_FOCUS_ZOOM = 16;
		const SPOT_DETAIL_FOCUS_PADDING_PX = 44;
		const MAX_SPOT_DETAIL_FOCUS_ZOOM = 16;
		const SPOT_DETAIL_MIN_PAIR_DISTANCE_M = 10;
		const SPOT_DETAIL_FOCUS_Z_INDEX = 550;
		const MERCATOR_TILE_SIZE = 256;
		const MIN_SPOT_DETAIL_FOCUS_ZOOM = 3;
		const MIN_SINGLE_PLACING_ZOOM = 14;

		let refreshPinsSeq = 0;
		let clusterApplyCount = 0;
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
				state.expandedClusterId = null;
				state.expandedClusterSelectedKey = '';
				state.expandedClusterMembers = [];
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

		return {
			CLUSTER_PIXEL_RADIUS,
			CLUSTER_ZOOM_DEBOUNCE_MS,
			CLUSTER_MIN_COUNT,
			PETAL_PAIR_ANGLE_DEG,
			PETAL_CAND_FALLBACK_RADIUS_PX,
			CLUSTER_EXPAND_INNER_LIMIT,
			PETAL_CLUSTER_RADIAL_OFFSET_PX,
			PETAL_OUTER_RING_RADIUS_PX,
			PLACING_FOCUS_PADDING_PX,
			MAX_PLACING_FOCUS_ZOOM,
			SPOT_DETAIL_FOCUS_PADDING_PX,
			MAX_SPOT_DETAIL_FOCUS_ZOOM,
			SPOT_DETAIL_MIN_PAIR_DISTANCE_M,
			SPOT_DETAIL_FOCUS_Z_INDEX,
			MERCATOR_TILE_SIZE,
			MIN_SPOT_DETAIL_FOCUS_ZOOM,
			MIN_SINGLE_PLACING_ZOOM,
			latLngToWorldPixel,
			groupDenseMapPins,
			computePetalOffsets,
			buildClusterPinLabel,
			createClusterPinEl,
			setMarkerPetalOffset,
			indexToAlphaLabel,
			isShioriClusterMapMode,
			getClusterMemberToneClass,
			buildClusterMemberDisplayEntries,
			createClusterMemberDotEl,
			renderClusterListPanel,
			closeExpandedCluster,
			selectExpandedClusterMember,
			clearMainClusterMarkers,
			applyMainMapPinClustering,
			scheduleMainMapClusterRefresh,
			syncSelectedMapPinUi,
			focusMapOnShioriItem,
			createShioriEditPinEl,
			resolveSpotTargetVenue,
			setSpotDetailFocusState,
			clearSpotDetailFocusState,
			buildVenueDistanceInfo,
			buildVenueDistanceLabel,
			computeSpotDetailFitPadding,
			latLngToMercatorWorld,
			mercatorWorldToLatLng,
			computeMercatorOffsetCenter,
			focusMapOnSpotWithVenue,
			collectPlacingFocusCoords,
			focusMapOnSelectedCandidate,
			refreshMainMapPins,
			flushDeferredMainMapSync
		};
	}

	global.YM_PINS = {
		create: createMapPinsTools
	};
}(typeof window !== 'undefined' ? window : this));
