(function (global) {
	'use strict';

	function createMypageTools(deps) {
		const {
			CATEGORIES,
			TIME_SLOTS,
			STORAGE_KEYS,
			HEART_OUTLINE_SVG,
			HEART_FILLED_SVG,
			BOOKMARK_OUTLINE_SVG,
			BOOKMARK_FILLED_SVG,
			MAP_LINK_SVG,
			TRASH_SVG,
			state,
			getTurnstileToken,
			loadSavedJson,
			saveJson,
			showToast,
			withSubmitLock,
			dedupePlansList,
			saveAuth,
			escapeHtml,
			normalizeCatKey,
			getCategoryAccentKey,
			saveReportedSpotIds,
			getVenueById,
			getVenueTitle,
			getSpotById,
			isQuestionDeadlinePassed,
			isShioriOwner,
			renderBusinessHoursHtml,
			renderSpotPhotoGalleryHtml,
			apiFetch,
			applyPayload,
			applyMypageDataToState,
			upsertMyPlanInState,
			getKnownAccountId,
			buildLegalLinkHtml,
			buildMiniHelpBtn,
			refreshMainMapPins,
			flushDeferredMainMapSync,
			closeMainSpotDrawer,
			showMainSpotDrawer,
			initMainGoogleMap,
			syncTabButtons,
			renderActivePanel,
			renderQuestionAccordionHtml,
			resolveInitialShioriView,
			isShioriEditing,
			renderPublicStatusEyeIcon,
			renderShioriWorkspace,
			renderActiveShioriDock,
			flushActiveShioriEdits,
			buildAuthEditPermissionHtml,
			getTurnstileSiteKey,
			resetTurnstileWidget,
			mountTurnstileInAuthModal,
			buildPasswordToggleIconSvg,
			storeCredentialsInPasswordManager,
			syncCredConfirmUi,
			saveCredentialsAsImage,
			isSpotBookmarkedOrInShiori,
			toggleBookmarkSpot,
			markWelcomeSeen,
			exitWelcomeView,
			openConfirmModal,
			requestDeleteShiori,
			syncAllSpotActionButtonsUi,
			handleLikeSpot,
			openShioriByCode,
			isLegalAgreed,
			markLegalAgreed,
			syncAllPostConsentSlots
		} = deps;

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
								${isLegalAgreed()
									? `<p class="ym-legal-consent-note">アカウント作成により${buildLegalLinkHtml('terms', '利用規約')}・${buildLegalLinkHtml('privacy', 'プライバシーポリシー')}に同意したものとみなします。</p><p class="ym-field-hint" style="margin-top:4px;">※ ID・パスワード紛失かつブラウザ履歴消去時は原則復旧できません。</p>`
									: `
										<div class="ym-legal-consent-box">
											<label class="ym-legal-consent-check" for="ym-reg-legal-check">
												<input type="checkbox" id="ym-reg-legal-check" required>
												<span>${buildLegalLinkHtml('terms', '利用規約・免責事項')}および${buildLegalLinkHtml('privacy', 'プライバシーポリシー')}に同意する</span>
											</label>
											<p id="ym-reg-legal-err" class="ym-legal-consent-err" hidden>アカウントを作成するには利用規約・プライバシーポリシーへの同意が必要です。</p>
											<p class="ym-field-hint" style="margin-top:4px;">※ ID・パスワード紛失かつブラウザ履歴消去時は原則復旧できません。</p>
										</div>
									`
								}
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

		function bindAuthAndMypageEvents(callbacks = {}) {
			const { handlePanelClickEvent, handlePanelChangeEvent, handlePanelInputEvent } = callbacks;

			// 認証・マイページモーダルイベント
			const authBody = document.getElementById('ym-auth-modal-body');
			if (authBody) {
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
									markLegalAgreed();
									syncAllPostConsentSlots();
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
							const guestToken = '';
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
						if (!isLegalAgreed()) {
							const regLegalChk = document.getElementById('ym-reg-legal-check');
							const regLegalErr = document.getElementById('ym-reg-legal-err');
							if (regLegalChk && !regLegalChk.checked) {
								if (regLegalErr) regLegalErr.hidden = false;
								showToast('利用規約・プライバシーポリシーへの同意にチェックを入れてください', true);
								regLegalChk.focus();
								return;
							}
							if (regLegalErr) regLegalErr.hidden = true;
						}
						const nickname = document.getElementById('ym-reg-nickname').value.trim();
						const hasTurnstile = Boolean(getTurnstileSiteKey());
						const currentTurnstileToken = getTurnstileToken();
						if (hasTurnstile && !currentTurnstileToken) {
							showToast('ボット対策の確認を完了してから送信してください。', true);
							return;
						}
						await withSubmitLock(submitBtn, async () => {
							try {
								const payload = { nickname };
								if (hasTurnstile) payload.turnstile_token = currentTurnstileToken;
								const res = await apiFetch('/auth/register', {
									method: 'POST',
									body: JSON.stringify(payload)
								});
								if (res && res.token) {
									markLegalAgreed();
									syncAllPostConsentSlots();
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
						const currentTurnstileToken = getTurnstileToken();
						if (hasTurnstile && !currentTurnstileToken) {
							showToast('ボット対策の確認を完了してから送信してください。', true);
							return;
						}
						await withSubmitLock(submitBtn, async () => {
							try {
								const payload = { username, password };
								if (hasTurnstile) payload.turnstile_token = currentTurnstileToken;
								const res = await apiFetch('/auth/login', {
									method: 'POST',
									body: JSON.stringify(payload)
								});
								if (res && res.token) {
									markWelcomeSeen();
									markLegalAgreed();
									syncAllPostConsentSlots();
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
			}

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
						if (host && host.contains(e.target) && typeof handlePanelClickEvent === 'function') {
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
									markLegalAgreed();
									syncAllPostConsentSlots();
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
					if (state.mypageShioriFullscreen && state.activeShiori && typeof handlePanelChangeEvent === 'function') {
						handlePanelChangeEvent(e);
					}
				});
				mypageEl.addEventListener('input', e => {
					if (state.mypageShioriFullscreen && state.activeShiori && typeof handlePanelInputEvent === 'function') {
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

			// マイページ：おすすめスポット・コメント・お助け募集の編集／削除・フォーカスハンドラ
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
						showMainSpotDrawer(targetSpot);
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
		}

		return {
			renderAuthModalContent,
			openAuthModal,
			enterMypageView,
			exitMypageView,
			renderMypageView,
			openMypageEditModal,
			bindAuthAndMypageEvents
		};
	}

	global.YM_MYPAGE = {
		create: createMypageTools
	};
}(typeof window !== 'undefined' ? window : this));
