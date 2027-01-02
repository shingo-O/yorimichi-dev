(function (global) {
	'use strict';

	function createWelcomeLegalTools(deps) {
		const {
			state,
			ymConfig,
			STORAGE_KEYS,
			escapeHtml,
			getHelpIconSvg,
			isShioriEditing,
			BOOKMARK_OUTLINE_SVG,
			HEART_OUTLINE_SVG,
			TRASH_SVG,
			MAP_PIN_SVG,
			COPY_SHIORI_SVG,
			EDIT_PEN_SVG,
			EXT_LINK_SVG,
			CAL_CHECK_SVG,
			PRINT_DOC_SVG,
			EYE_OPEN_SVG,
			EYE_CLOSED_SVG,
			enterWelcomeView
		} = deps;

		const WELCOME_SECTION_IDS = ['basics', 'map', 'shiori', 'privacy'];

		const LIGHT_GUIDE_COURSE_TITLES = {
			spots: 'おすすめスポットを探す',
			plans: '旅のしおりを見る・真似する',
			questions: 'お助け募集・回答を使う',
			shiori_edit: '旅のしおりを編集する'
		};

		const LIGHT_GUIDE_STEPS = {
			spots: [
				{
					targetSelector: '#ym-venue-select',
					placement: 'below',
					completeEvent: 'change',
					message: 'まずは会場を選ぶと周辺のお店が表示されます'
				},
				{
					targetSelector: '#ym-toggle-filter-btn, #ym-shared-search-input',
					placement: 'below',
					completeEvent: 'click',
					message: '絞り込みや検索で気になるジャンルを探せます'
				},
				{
					targetSelector: '#ym-fab-toggle',
					placement: 'above',
					completeEvent: 'click',
					message: '右下の「＋」からおすすめのお店を登録できます'
				}
			],
			plans: [
				{
					targetSelector: '[data-preview-plan-map], [data-clone-shiori-code], #ym-panel-content',
					placement: 'auto',
					completeEvent: 'click',
					message: '気になるしおりを地図に表示したりコピーできます'
				},
				{
					targetSelector: '#ym-toggle-map-btn',
					placement: 'below',
					completeEvent: 'click',
					message: '地図サイズは「たたむ／ふつう／全画面」で切替できます'
				},
				{
					targetSelector: '#ym-fab-toggle',
					placement: 'above',
					completeEvent: 'click',
					message: '右下の「＋」から自分の旅のしおりを作れます'
				}
			],
			questions: [
				{
					targetSelector: '#ym-venue-select',
					placement: 'below',
					completeEvent: 'change',
					message: 'まずは参加する会場をここで切り替えられます。選んだ会場周辺のお助け募集やおすすめスポットが表示されます。'
				},
				{
					targetSelector: '#ym-filter-collapsible, #ym-toggle-filter-btn',
					placement: 'below',
					autoExpandFilter: true,
					completeEvent: 'input',
					message: 'キーワードや種類・時間などの条件で、自分の状況に合う募集だけを絞り込んで探せます。'
				},
				{
					targetSelector: '#ym-panel-content .ym-q-card, #ym-panel-content',
					placement: 'auto',
					completeEvent: 'click',
					message: '気になる募集をタップして地元民の回答を確認できます。保存しておくと「旅のしおり」の候補にも自動で入ります。'
				},
				{
					targetSelector: '#ym-fab-toggle',
					placement: 'above',
					completeEvent: 'click',
					message: '見つからないときは右下の「＋」から、時間帯・人数・移動手段を選んで地元民や遠征民へ気軽に募集を出せます。'
				}
			],
			shiori_edit: [
				{
					targetSelector: '#ym-shiori-edit-candidates-fab',
					placement: 'above',
					completeEvent: 'click',
					message: 'ここをタップして候補一覧を開きます'
				},
				{
					targetSelector: '[data-tap-select-candidate], #ym-candidate-sheet-body',
					placement: 'above',
					completeEvent: 'click',
					message: '入れたいお店の「配置」を押します'
				},
				{
					targetSelector: '#ym-time-calendar',
					placement: 'below',
					completeEvent: 'click',
					message: '入れたい時間枠をタップすると予定に追加されます'
				}
			]
		};

		const LIGHT_GUIDE_CONFIG = Object.fromEntries(
			Object.entries(LIGHT_GUIDE_STEPS).map(([k, steps]) => [
				k,
				{
					selector: steps[0].targetSelector,
					placement: steps[0].placement,
					text: steps[0].message
				}
			])
		);

		const GUIDE_GAP_PX = 10;
		const GUIDE_VIEWPORT_MARGIN_PX = 10;
		const GUIDE_BOTTOM_THRESHOLD_RATIO = 0.68;
		const GUIDE_ARROW_CLAMP_PX = 20;
		const GUIDE_STEP_ADVANCE_DELAY_MS = 180;
		const GUIDE_DONE_CLOSE_DELAY_MS = 2200;

		const GUIDE_ARROW_UP_SVG = '<svg class="ym-light-guide-arrow-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="6 11 12 5 18 11"/></svg>';
		const GUIDE_ARROW_DOWN_SVG = '<svg class="ym-light-guide-arrow-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="6 13 12 19 18 13"/></svg>';

		let activeLightGuideTargetEl = null;
		let activeLightGuideConfig = null;
		let activeLightGuidePurpose = '';
		let activeLightGuideSteps = [];
		let activeLightGuideIndex = 0;
		let activeLightGuideRafId = 0;
		let activeLightGuideAdvanceTimer = 0;
		let activeLightGuideDoneTimer = 0;
		let activeLightGuideScrollTimer = 0;
		let activeLightGuideRepositionHandler = null;
		let activeLightGuideTargetCleanup = null;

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
						<input type="checkbox" data-post-legal-check="${escapeHtml(formKey)}" required>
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
				return true;
			}
			if (errEl) errEl.hidden = false;
			if (typeof showToast === 'function') {
				showToast('利用規約・プライバシーポリシーへの同意にチェックを入れてください', true);
			}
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
						<p>本ツールはメールアドレス等の個人情報を取得しません。サービス提供のため、自動発行されるログインID（<code>yorimichi_</code>）・ニックネーム・投稿データ・投稿画像・不正対策用のアクセス情報（IPアドレス等）を取り扱います。</p>
					</section>
					<section class="ym-legal-sec">
						<h3>Cookie・ローカルストレージ（localStorage）の利用</h3>
						<p>アプリの設定・ログイン状態・利用規約への同意状態の保持には、主にブラウザの <code>localStorage</code> を使用しています。また、システムの動作や外部サービスの提供に伴い、Cookie が使用される場合があります。</p>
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
						<h3>利用規約（禁止事項）</h3>
						<p>公式ロゴ・イラスト・写真・MV等の無断転載および公式著作物を用いた生成AIコンテンツの投稿、ライブ会場内撮影・ステージセット写真・公演ネタバレの投稿、FC「ZUTOMAYO PREMIUM」限定情報や公式からの個別回答の転載を禁止します。不適切な投稿を見かけた場合は、コメントで言い争わず通報機能をご利用ください。</p>
						<p>誹謗中傷・プライバシー侵害・グルメサイト等からの画像無断転載を禁止します。店舗・企業からのPR依頼は一切受け付けておらず、関係者による一般客なりすまし宣伝や営業目的の連投は削除対象とします。</p>
						<p>スクレイピング・クローラー・Bot等による自動収集、ユーザー投稿・写真のAI学習利用、DDoS・過剰な連続リクエスト・不正アクセス・脆弱性の悪用等の実害行為を禁止します。</p>
					</section>
					<section class="ym-legal-sec">
						<h3>免責事項</h3>
						<ol class="ym-legal-disclaimer-list">
							<li>
								<strong>非公式・個人運営について</strong>
								<p>本ツールは『ずっと真夜中でいいのに。』のファン個人による非公式・非営利の個人運営ツールであり、アーティスト・公式・所属事務所・各会場・掲載店舗とは一切関係ありません。公式からの要請があった場合は速やかに従います。</p>
							</li>
							<li>
								<strong>情報の正確性・最新性について</strong>
								<p>本ツールに掲載される店舗情報・営業時間・定休日・位置情報・直線距離、ならびにユーザー投稿のスポット・追記レポ・写真・お助け募集・回答・旅のしおりについて、正確性・完全性・最新性・有用性を一切保証しません。移転・閉店・臨時休業・誤りが含まれる可能性があるため、必ず公式情報や現地にてご確認ください。</p>
							</li>
							<li>
								<strong>事故・損害・トラブルに関する免責</strong>
								<p>本ツールの利用または利用不能によって生じた一切の損害・事故・不利益（交通遅延、公演への遅刻や不参加、金銭的損害、端末・ブラウザの不具合、店舗や利用者間のトラブル等を含みます）について、運営者は一切の責任を負いません。本ツールの利用および行動判断はすべて利用者の自己責任とします。</p>
							</li>
							<li>
								<strong>外部サービス・外部リンクについて</strong>
								<p>本ツールからリンクまたは連携する外部サービス（Googleマップ、Googleカレンダー、SNS、国土地理院タイル等）の内容・正確性・利用規約・障害等について、運営者は一切の責任を負いません。</p>
							</li>
							<li>
								<strong>投稿内容の責任と管理権限</strong>
								<p>投稿された文章・写真等の著作権・肖像権・プライバシーその他の法的責任はすべて投稿者本人に帰属します。運営者は、規約違反または運営上不適切と判断した投稿・しおり等を、事前通知なく非表示・削除できるものとします。</p>
							</li>
							<li>
								<strong>サービスの中断・変更・終了およびデータ消失</strong>
								<p>システム障害・メンテナンス・仕様変更・サービス終了等による利用中断やデータ消失、およびログインID・パスワードの紛失（メールアドレス非収集のため原則復旧不可）について、運営者は一切の責任を負いません。大切な予定はPDF保存やスクリーンショット等で手元に控えておくことを推奨します。</p>
							</li>
							<li>
								<strong>免責事項の変更</strong>
								<p>本免責事項は、運営者の判断により予告なく変更できるものとし、本ツール上に掲載した時点から効力を生じるものとします。</p>
							</li>
						</ol>
					</section>
				`;
			}
			backdrop.classList.add('open');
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

		function detachActiveLightGuideTarget() {
			if (activeLightGuideTargetCleanup) {
				activeLightGuideTargetCleanup();
				activeLightGuideTargetCleanup = null;
			}
			if (activeLightGuideTargetEl) {
				activeLightGuideTargetEl.classList.remove('ym-guide-highlight');
				activeLightGuideTargetEl = null;
			}
		}

		function clearLightGuide() {
			if (activeLightGuideRafId) {
				cancelAnimationFrame(activeLightGuideRafId);
				activeLightGuideRafId = 0;
			}
			if (activeLightGuideAdvanceTimer) {
				clearTimeout(activeLightGuideAdvanceTimer);
				activeLightGuideAdvanceTimer = 0;
			}
			if (activeLightGuideDoneTimer) {
				clearTimeout(activeLightGuideDoneTimer);
				activeLightGuideDoneTimer = 0;
			}
			if (activeLightGuideScrollTimer) {
				clearTimeout(activeLightGuideScrollTimer);
				activeLightGuideScrollTimer = 0;
			}
			if (activeLightGuideRepositionHandler) {
				window.removeEventListener('scroll', activeLightGuideRepositionHandler, true);
				window.removeEventListener('resize', activeLightGuideRepositionHandler);
				activeLightGuideRepositionHandler = null;
			}
			detachActiveLightGuideTarget();
			activeLightGuideConfig = null;
			activeLightGuidePurpose = '';
			activeLightGuideSteps = [];
			activeLightGuideIndex = 0;
			const bar = document.getElementById('ym-light-guide-bar');
			if (bar) {
				bar.classList.remove('open', 'is-above', 'is-below', 'is-fallback');
				bar.style.left = '';
				bar.style.top = '';
			}
		}

		function ensureLightGuideBarEl() {
			let bar = document.getElementById('ym-light-guide-bar');
			if (bar) return bar;
			bar = document.createElement('div');
			bar.id = 'ym-light-guide-bar';
			bar.className = 'ym-light-guide-bar';
			bar.setAttribute('role', 'status');
			bar.setAttribute('aria-live', 'polite');
			bar.addEventListener('click', e => {
				if (!e.target) return;
				if (e.target.closest('#ym-light-guide-close')) {
					clearLightGuide();
					return;
				}
				if (e.target.closest('#ym-light-guide-prev')) {
					if (activeLightGuideIndex > 0) {
						activeLightGuideIndex -= 1;
						renderActiveLightGuideStep();
					}
					return;
				}
				if (e.target.closest('#ym-light-guide-others')) {
					clearLightGuide();
					if (typeof enterWelcomeView === 'function') {
						enterWelcomeView(true);
					}
					return;
				}
				if (e.target.closest('#ym-light-guide-next')) {
					advanceLightGuideStep();
				}
			});
			document.body.appendChild(bar);
			return bar;
		}

		function finishLightGuideWithMessage() {
			detachActiveLightGuideTarget();
			activeLightGuideConfig = null;
			activeLightGuideSteps = [];
			activeLightGuideIndex = 0;
			const bar = ensureLightGuideBarEl();
			bar.classList.remove('is-above', 'is-below');
			bar.classList.add('open', 'is-fallback');
			bar.style.left = '';
			bar.style.top = '';
			bar.innerHTML = `
				<span class="ym-light-guide-badge">完了</span>
				<span class="ym-light-guide-text">ガイド完了です。そのまま操作を続けられます</span>
				<button type="button" id="ym-light-guide-close" class="ym-light-guide-close" aria-label="ガイドを閉じる">閉じる</button>
			`;
			activeLightGuideDoneTimer = setTimeout(() => {
				clearLightGuide();
			}, GUIDE_DONE_CLOSE_DELAY_MS);
		}

		function renderActiveLightGuideStep() {
			if (!activeLightGuideSteps.length || activeLightGuideIndex >= activeLightGuideSteps.length) {
				finishLightGuideWithMessage();
				return;
			}
			detachActiveLightGuideTarget();
			const step = activeLightGuideSteps[activeLightGuideIndex];
			const total = activeLightGuideSteps.length;
			const isFirst = activeLightGuideIndex === 0;
			const isLast = activeLightGuideIndex === total - 1;
			const courseTitle = LIGHT_GUIDE_COURSE_TITLES[activeLightGuidePurpose] || '操作ガイド';
			activeLightGuideConfig = step;

			// 絞り込みパネルが折りたたまれている場合は、絞り込みステップ表示時に自動展開して対象を視認可能にする
			if (step.autoExpandFilter) {
				const filterPanel = document.getElementById('ym-filter-collapsible');
				const filterToggleBtn = document.getElementById('ym-toggle-filter-btn');
				if (filterPanel && filterToggleBtn && !filterPanel.classList.contains('open')) {
					filterToggleBtn.click();
				}
			}

			const dotsHtml = Array.from({ length: total }, (_, idx) => {
				const cls = idx === activeLightGuideIndex ? 'is-active' : (idx < activeLightGuideIndex ? 'is-done' : '');
				return `<span class="ym-light-guide-dot ${cls}" aria-hidden="true"></span>`;
			}).join('');

			const bar = ensureLightGuideBarEl();
			bar.innerHTML = `
				<span class="ym-light-guide-arrow" aria-hidden="true">${GUIDE_ARROW_UP_SVG}</span>
				<div class="ym-light-guide-head">
					<span class="ym-light-guide-course">${escapeHtml(courseTitle)}</span>
					<span class="ym-light-guide-progress">
						<span class="ym-light-guide-badge">${activeLightGuideIndex + 1} / ${total}</span>
						<span class="ym-light-guide-dots">${dotsHtml}</span>
					</span>
				</div>
				<div class="ym-light-guide-text">${escapeHtml(step.message)}</div>
				<div class="ym-light-guide-footer">
					<span class="ym-light-guide-actions-left">
						<button type="button" id="ym-light-guide-close" class="ym-light-guide-close" aria-label="ガイドを終了">終了</button>
						${isLast ? '<button type="button" id="ym-light-guide-others" class="ym-light-guide-others">他のチュートリアルを見る</button>' : ''}
					</span>
					<span class="ym-light-guide-actions">
						${!isFirst ? '<button type="button" id="ym-light-guide-prev" class="ym-light-guide-prev">戻る</button>' : ''}
						<button type="button" id="ym-light-guide-next" class="ym-light-guide-next">${isLast ? '完了して使う' : '次へ'}</button>
					</span>
				</div>
			`;
			bar.classList.add('open');

			const targetEl = document.querySelector(step.targetSelector);
			if (targetEl) {
				activeLightGuideTargetEl = targetEl;
				targetEl.classList.add('ym-guide-highlight');
				const eventName = step.completeEvent || 'click';
				const onComplete = () => {
					if (activeLightGuideAdvanceTimer) clearTimeout(activeLightGuideAdvanceTimer);
					activeLightGuideAdvanceTimer = setTimeout(() => {
						activeLightGuideAdvanceTimer = 0;
						advanceLightGuideStep();
					}, GUIDE_STEP_ADVANCE_DELAY_MS);
				};
				targetEl.addEventListener(eventName, onComplete, { once: true });
				activeLightGuideTargetCleanup = () => {
					targetEl.removeEventListener(eventName, onComplete);
				};

				const rect = targetEl.getBoundingClientRect();
				const vh = window.innerHeight || document.documentElement.clientHeight || 640;
				if (rect.top < 16 || rect.bottom > vh - 16) {
					targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
					if (activeLightGuideScrollTimer) clearTimeout(activeLightGuideScrollTimer);
					activeLightGuideScrollTimer = setTimeout(() => {
						activeLightGuideScrollTimer = 0;
						positionLightGuideBar(bar);
					}, 260);
				}
			}

			requestAnimationFrame(() => positionLightGuideBar(bar));
		}

		function advanceLightGuideStep() {
			if (!activeLightGuideSteps.length) {
				clearLightGuide();
				return;
			}
			activeLightGuideIndex += 1;
			renderActiveLightGuideStep();
		}

		function positionLightGuideBar(bar) {
			if (!bar || !bar.classList.contains('open')) return;
			if (!activeLightGuideTargetEl || !document.body.contains(activeLightGuideTargetEl)) {
				bar.classList.remove('is-above', 'is-below');
				bar.classList.add('is-fallback');
				bar.style.left = '';
				bar.style.top = '';
				return;
			}

			const rect = activeLightGuideTargetEl.getBoundingClientRect();
			const vh = window.innerHeight || document.documentElement.clientHeight || 640;
			const vw = window.innerWidth || document.documentElement.clientWidth || 375;

			// 対象要素が非表示または画面外へ消えた場合はフォールバック表示へ退避する
			if ((rect.width === 0 && rect.height === 0) || rect.bottom < 0 || rect.top > vh) {
				bar.classList.remove('is-above', 'is-below');
				bar.classList.add('is-fallback');
				bar.style.left = '';
				bar.style.top = '';
				return;
			}

			bar.classList.remove('is-fallback');
			const barRect = bar.getBoundingClientRect();
			const barWidth = Math.max(180, barRect.width || Math.min(340, vw - GUIDE_VIEWPORT_MARGIN_PX * 2));
			const barHeight = Math.max(44, barRect.height || 52);

			const preferred = activeLightGuideTargetEl.dataset.guidePlacement
				|| (activeLightGuideConfig && activeLightGuideConfig.placement)
				|| 'auto';
			const spaceBelow = vh - rect.bottom - GUIDE_VIEWPORT_MARGIN_PX;
			const spaceAbove = rect.top - GUIDE_VIEWPORT_MARGIN_PX;
			const isNearBottom = rect.bottom > vh * GUIDE_BOTTOM_THRESHOLD_RATIO;
			const needsAbove = preferred === 'top'
				|| preferred === 'above'
				|| (preferred === 'auto' && isNearBottom)
				|| (spaceBelow < barHeight + GUIDE_GAP_PX && spaceAbove > spaceBelow);

			bar.classList.toggle('is-above', needsAbove);
			bar.classList.toggle('is-below', !needsAbove);

			const arrowEl = bar.querySelector('.ym-light-guide-arrow');
			if (arrowEl) {
				arrowEl.innerHTML = needsAbove ? GUIDE_ARROW_DOWN_SVG : GUIDE_ARROW_UP_SVG;
			}

			const targetCenterX = rect.left + rect.width / 2;
			const clampedLeft = Math.max(
				GUIDE_VIEWPORT_MARGIN_PX,
				Math.min(targetCenterX - barWidth / 2, vw - GUIDE_VIEWPORT_MARGIN_PX - barWidth)
			);
			const rawTop = needsAbove
				? rect.top - barHeight - GUIDE_GAP_PX
				: rect.bottom + GUIDE_GAP_PX;
			const clampedTop = Math.max(
				GUIDE_VIEWPORT_MARGIN_PX,
				Math.min(rawTop, vh - GUIDE_VIEWPORT_MARGIN_PX - barHeight)
			);
			const arrowX = Math.max(
				GUIDE_ARROW_CLAMP_PX,
				Math.min(targetCenterX - clampedLeft, barWidth - GUIDE_ARROW_CLAMP_PX)
			);

			bar.style.left = `${Math.round(clampedLeft)}px`;
			bar.style.top = `${Math.round(clampedTop)}px`;
			bar.style.setProperty('--ym-guide-arrow-x', `${Math.round(arrowX)}px`);
		}

		function startLightGuide(purpose) {
			clearLightGuide();
			const steps = LIGHT_GUIDE_STEPS[purpose];
			if (!Array.isArray(steps) || steps.length === 0) return;

			activeLightGuidePurpose = purpose;
			activeLightGuideSteps = steps;
			activeLightGuideIndex = 0;

			const bar = ensureLightGuideBarEl();
			activeLightGuideRepositionHandler = () => {
				if (activeLightGuideRafId) return;
				activeLightGuideRafId = requestAnimationFrame(() => {
					activeLightGuideRafId = 0;
					positionLightGuideBar(bar);
				});
			};
			window.addEventListener('scroll', activeLightGuideRepositionHandler, { capture: true, passive: true });
			window.addEventListener('resize', activeLightGuideRepositionHandler, { passive: true });

			renderActiveLightGuideStep();
		}

		function buildPurposeButtonsHtml(includeFreeBtn = true) {
			return `
				<div class="ym-welcome-purpose-list" aria-label="チュートリアルから始める">
					<button type="button" class="ym-welcome-purpose-btn is-spots" data-welcome-purpose="spots">
						<span class="ym-welcome-purpose-title">おすすめスポットを探す（チュートリアル）</span>
						<span class="ym-welcome-purpose-sub">会場の選び方からお店探しまで画面上で案内します</span>
					</button>
					<button type="button" class="ym-welcome-purpose-btn is-plans" data-welcome-purpose="plans">
						<span class="ym-welcome-purpose-title">旅のしおりを見る・真似する（チュートリアル）</span>
						<span class="ym-welcome-purpose-sub">みんなの遠征プランの地図表示・コピー手順を案内します</span>
					</button>
					<button type="button" class="ym-welcome-purpose-btn is-questions" data-welcome-purpose="questions">
						<span class="ym-welcome-purpose-title">地元勢の相談・回答を見る（チュートリアル）</span>
						<span class="ym-welcome-purpose-sub">条件検索やお助け募集の使い方を画面上で案内します</span>
					</button>
					${includeFreeBtn ? `
						<button type="button" class="ym-welcome-purpose-btn is-free" data-welcome-purpose="free">
							<span class="ym-welcome-purpose-title">チュートリアルなしで地図をひらく</span>
							<span class="ym-welcome-purpose-sub">操作ガイドを使わず、そのまま地図画面へ進みます</span>
						</button>
					` : ''}
				</div>
			`;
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

			const buildCtaGroup = (isBottom = false) => {
				if (fromMap) {
					if (isBottom) return '';
					return `
						<div class="ym-welcome-start-block">
							<h2 class="ym-welcome-start-h2">チュートリアルをもう一度試す</h2>
							<h3 class="ym-welcome-tutorial-h3">やりたいことを選ぶと画面上で操作手順を案内します</h3>
							${buildPurposeButtonsHtml(false)}
						</div>
					`;
				}
				if (isBottom) {
					return `
						<div class="ym-welcome-cta-group">
							<button type="button" class="ym-btn-primary ym-welcome-btn-main" data-welcome-purpose="free">チュートリアルなしで地図をひらく</button>
						</div>
					`;
				}
				return `
					<div class="ym-welcome-start-block">
						<h2 class="ym-welcome-start-h2">登録なしですぐに始められます</h2>
						<h3 class="ym-welcome-tutorial-h3">チュートリアルから試す</h3>
						<p class="ym-welcome-tutorial-lead">やりたいことを選ぶと、地図画面上で操作手順をステップ案内します。</p>
						${buildPurposeButtonsHtml(true)}
					</div>
				`;
			};

			const buildBasicsAuthAreaHtml = () => `
				<div class="ym-welcome-auth-guide">
					<ul class="ym-welcome-auth-guide-list">
						<li>登録時に入力するのは <strong>ニックネームのみ</strong> です（メールアドレス不要）。</li>
						<li><strong>ログインID（<code>yorimichi_</code>）とパスワードは自動で生成</strong> されます。</li>
						<li>次回ログインや機種変更に備え、ブラウザや端末の <strong>パスワードマネージャーに保存しておくことを推奨</strong> します。</li>
					</ul>
					${!isLoggedIn
						? `
							<div class="ym-welcome-cta-row">
								<button type="button" class="ym-btn-primary ym-welcome-btn-sub" data-welcome-action="register">10秒で新規作成</button>
								<button type="button" class="ym-btn-secondary ym-welcome-btn-sub" data-welcome-action="login">ログイン</button>
							</div>
						`
						: `
							<div class="ym-welcome-cta-row">
								<button type="button" class="ym-btn-secondary ym-welcome-btn-sub" data-welcome-action="open-mypage">マイページをひらく</button>
							</div>
						`}
				</div>
			`;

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
						${buildBasicsAuthAreaHtml()}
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

		return {
			WELCOME_SECTION_IDS,
			LIGHT_GUIDE_STEPS,
			LIGHT_GUIDE_CONFIG,
			MINI_HELP_CONTENTS,
			isLegalAgreed,
			markLegalAgreed,
			getKnownAccountId,
			saveKnownAccountId,
			clearKnownAccountId,
			buildLegalLinkHtml,
			buildLegalLinksRowHtml,
			buildPostConsentHtml,
			syncAllPostConsentSlots,
			validatePostLegalConsent,
			openLegalModal,
			buildMiniHelpBtn,
			openMiniHelpModal,
			scrollToWelcomeSection,
			clearLightGuide,
			startLightGuide,
			buildPurposeButtonsHtml,
			renderWelcomeView
		};
	}

	global.YM_WELCOME_LEGAL = {
		create: createWelcomeLegalTools
	};
}(typeof window !== 'undefined' ? window : this));
