import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const TESTS_DIR = path.join(ROOT_DIR, 'tests');

function buildJsTestRunnerSource() {
	return `import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const JS_FILES = [
	'assets/map-export.js',
	'assets/map-welcome-legal.js',
	'assets/map-pins.js',
	'assets/map-mypage.js',
	'assets/map-shiori.js',
	'assets/map.js'
];

const MODULE_SPECS = [
	{ name: 'YM_EXPORT', file: 'assets/map-export.js', marker: 'window.YM_EXPORT.create(' },
	{ name: 'YM_WELCOME_LEGAL', file: 'assets/map-welcome-legal.js', marker: 'window.YM_WELCOME_LEGAL.create(' },
	{ name: 'YM_PINS', file: 'assets/map-pins.js', marker: 'window.YM_PINS.create(' },
	{ name: 'YM_MYPAGE', file: 'assets/map-mypage.js', marker: 'window.YM_MYPAGE.create(' },
	{ name: 'YM_SHIORI', file: 'assets/map-shiori.js', marker: 'window.YM_SHIORI.create(' }
];

let passCount = 0;
let failCount = 0;

function recordPass(name, detail = '') {
	passCount += 1;
	console.log(\`[PASS] \${name}\${detail ? ' - ' + detail : ''}\`);
}

function recordFail(name, detail = '') {
	failCount += 1;
	console.error(\`[FAIL] \${name}\${detail ? ' - ' + detail : ''}\`);
}

function assert(cond, name, detail = '') {
	if (cond) {
		recordPass(name, detail);
	} else {
		recordFail(name, detail);
	}
}

function runSyntaxChecks() {
	for (const relPath of JS_FILES) {
		const absPath = path.join(ROOT_DIR, relPath);
		try {
			execFileSync(process.execPath, ['--check', absPath], { stdio: 'pipe' });
			recordPass(\`node --check \${relPath}\`);
		} catch (err) {
			recordFail(\`node --check \${relPath}\`, String(err.stderr || err.message || '').trim());
		}
	}
}

function runCssForbiddenColorCheck() {
	const cssPath = path.join(ROOT_DIR, 'assets/map.css');
	const cssSrc = fs.readFileSync(cssPath, 'utf8');
	const matches = cssSrc.match(/#(?:000000|ffffff|000|fff)\\b/gi) || [];
	assert(
		matches.length === 0,
		'assets/map.css forbidden colors (#000000/#ffffff/#000/#fff)',
		\`found=\${matches.length}\`
	);
}

function extractPassedEntries(src, marker) {
	const idx = src.indexOf(marker);
	if (idx < 0) return [];
	const braceStart = src.indexOf('{', idx);
	const braceEnd = src.indexOf('}', braceStart);
	return src
		.slice(braceStart + 1, braceEnd)
		.split(',')
		.map(s => s.trim())
		.filter(Boolean)
		.map(entry => {
			const colonIdx = entry.indexOf(':');
			if (colonIdx < 0) return { key: entry, expr: entry, isGetter: false };
			return { key: entry.slice(0, colonIdx).trim(), expr: entry.slice(colonIdx + 1).trim(), isGetter: true };
		});
}

function extractDestructuredKeys(src) {
	const m = src.match(/const\\s*\\{([\\s\\S]*?)\\}\\s*=\\s*deps;/);
	if (!m) return [];
	return m[1].split(',').map(s => s.trim().split(':')[0].trim()).filter(Boolean);
}

function runDepsAlignmentChecks() {
	const mapSrc = fs.readFileSync(path.join(ROOT_DIR, 'assets/map.js'), 'utf8');
	const mapTopDefs = new Set();
	mapSrc.split(/\\r?\\n/).forEach(line => {
		const m = line.match(/^\\t(?:const|let|var|(?:async\\s+)?function)\\s+([A-Za-z_$][A-Za-z0-9_$]*)/);
		if (m) mapTopDefs.add(m[1]);
	});

	for (const mod of MODULE_SPECS) {
		const modSrc = fs.readFileSync(path.join(ROOT_DIR, mod.file), 'utf8');
		const passedEntries = extractPassedEntries(mapSrc, mod.marker);
		const passedKeys = passedEntries.map(e => e.key);
		const expectedKeys = extractDestructuredKeys(modSrc);
		const missing = expectedKeys.filter(k => !passedKeys.includes(k));
		const extra = passedKeys.filter(k => !expectedKeys.includes(k));
		const notFound = passedEntries
			.filter(e => {
				if (!e.isGetter) return !mapTopDefs.has(e.expr);
				const idMatch = e.expr.match(/=>\\s*([A-Za-z_$][A-Za-z0-9_$]*)$/);
				return idMatch ? !mapTopDefs.has(idMatch[1]) : false;
			})
			.map(e => e.key);

		const ok = missing.length === 0 && extra.length === 0 && notFound.length === 0;
		assert(
			ok,
			\`deps alignment: \${mod.name}\`,
			\`passed=\${passedKeys.length}, expected=\${expectedKeys.length}, missing=\${missing.length}, extra=\${extra.length}, notFound=\${notFound.length}\`
		);
	}
}

function extractTopLevelFunction(src, fnName) {
	const lines = src.split(/\\r?\\n/);
	const startIdx = lines.findIndex(l => l.startsWith(\`\\tfunction \${fnName}(\`));
	if (startIdx < 0) return null;
	const out = [];
	for (let i = startIdx; i < lines.length; i += 1) {
		out.push(lines[i]);
		if (i > startIdx && lines[i] === '\\t}') {
			return out.join('\\n');
		}
	}
	return null;
}

function runPureLogicChecks() {
	const mapSrc = fs.readFileSync(path.join(ROOT_DIR, 'assets/map.js'), 'utf8');
	const fnNames = [
		'calcStraightDistanceMeters',
		'buildVenueGoogleMapsQuery',
		'buildGoogleMapsRouteEndpoint',
		'buildGoogleMapsDirectionsUrl',
		'getWeekdayDescriptions',
		'getFullBusinessHoursText',
		'parseHoursRangesFromLine',
		'extractDayHoursLineForSpot',
		'getSlotOpenStatusForCandidate'
	];

	const extracted = [];
	for (const name of fnNames) {
		const code = extractTopLevelFunction(mapSrc, name);
		if (!code) {
			recordFail(\`extract pure function: \${name}\`, 'function not found in assets/map.js');
			return;
		}
		extracted.push(code);
	}

	const sandbox = {
		Math,
		Date,
		Number,
		String,
		Array,
		Object,
		RegExp,
		URLSearchParams,
		encodeURIComponent,
		getVenueTitle: v => (v && v.venue_name) || ''
	};
	vm.createContext(sandbox);
	vm.runInContext(extracted.join('\\n\\n'), sandbox);

	// 1. 距離計算
	const dZero = sandbox.calcStraightDistanceMeters(35.6812, 139.7671, 35.6812, 139.7671);
	assert(dZero === 0, 'calcStraightDistanceMeters: same point is 0m', \`got=\${dZero}\`);
	const dShort = sandbox.calcStraightDistanceMeters(35.6812, 139.7671, 35.6751, 139.7633);
	assert(dShort > 600 && dShort < 950, 'calcStraightDistanceMeters: Tokyo->Yurakucho ~760m', \`got=\${dShort}m\`);
	const dInvalid = sandbox.calcStraightDistanceMeters(NaN, 139.7671, 35.6751, 139.7633);
	assert(dInvalid === null, 'calcStraightDistanceMeters: invalid coords returns null', \`got=\${dInvalid}\`);

	// 2. 1km切替URL
	const urlWalk = sandbox.buildGoogleMapsDirectionsUrl(
		{ lat: 35.6812, lng: 139.7671, name: '東京駅' },
		{ lat: 35.6751, lng: 139.7633, name: '有楽町駅' },
		750
	);
	assert(urlWalk.includes('travelmode=walking'), 'buildGoogleMapsDirectionsUrl: <1km uses walking', urlWalk);
	const urlTransit = sandbox.buildGoogleMapsDirectionsUrl(
		{ lat: 35.6812, lng: 139.7671, name: '東京駅' },
		{ lat: 35.6581, lng: 139.7017, name: '渋谷駅' },
		1500
	);
	assert(urlTransit.includes('travelmode=transit'), 'buildGoogleMapsDirectionsUrl: >=1km uses transit', urlTransit);

	// 3. 営業時間判定（中休み / 日跨ぎ / 定休日 / unknown）
	// 2027-01-15 は金曜日
	const spotSplitHours = {
		weekday_descriptions: ['金曜日: 11時30分～14時30分, 17時30分～22時00分']
	};
	assert(
		sandbox.getSlotOpenStatusForCandidate(spotSplitHours, '2027-01-15', 12 * 60, 13 * 60) === 'open',
		'getSlotOpenStatusForCandidate: lunch open'
	);
	assert(
		sandbox.getSlotOpenStatusForCandidate(spotSplitHours, '2027-01-15', 15 * 60, 16 * 60) === 'closed',
		'getSlotOpenStatusForCandidate: break time (中休み) closed'
	);

	const spotOvernight = {
		weekday_descriptions: ['金曜日: 18時00分～2時00分']
	};
	assert(
		sandbox.getSlotOpenStatusForCandidate(spotOvernight, '2027-01-15', 23 * 60, 24 * 60) === 'open',
		'getSlotOpenStatusForCandidate: overnight open at 23:00'
	);

	const spotClosedDay = {
		weekday_descriptions: ['金曜日: 定休日']
	};
	assert(
		sandbox.getSlotOpenStatusForCandidate(spotClosedDay, '2027-01-15', 12 * 60, 13 * 60) === 'closed',
		'getSlotOpenStatusForCandidate: regular holiday (定休日) closed'
	);

	const spotUnknown = { weekday_descriptions: [] };
	assert(
		sandbox.getSlotOpenStatusForCandidate(spotUnknown, '2027-01-15', 12 * 60, 13 * 60) === 'unknown',
		'getSlotOpenStatusForCandidate: empty hours returns unknown'
	);

	// 4. 会場/グッズ座標フォールバック（map-shiori.js を実ロードして検証）
	const shioriSrc = fs.readFileSync(path.join(ROOT_DIR, 'assets/map-shiori.js'), 'utf8');
	const shioriGlobal = { addEventListener: () => {} };
	vm.runInNewContext(shioriSrc, { window: shioriGlobal, Math, Number, String, Array, Object, Set, Map, Date });
	assert(
		Boolean(shioriGlobal.YM_SHIORI && typeof shioriGlobal.YM_SHIORI.create === 'function'),
		'YM_SHIORI module loads in sandbox'
	);
	const mockVenue = { id: 1, venue_name: 'テストホール', lat: 35.68, lng: 139.76, google_place_id: '' };
	const shioriTools = shioriGlobal.YM_SHIORI.create({
		state: { selectedVenueId: 1, spots: [], venues: [mockVenue] },
		createRafThrottle: fn => fn,
		getVenueById: id => (Number(id) === 1 ? mockVenue : null),
		getVenueTitle: v => (v ? v.venue_name : ''),
		buildVenueGoogleMapsQuery: v => (v ? v.venue_name : ''),
		escapeHtml: s => String(s || '')
	});

	const venueItem = { custom_title: 'ライブ会場入場', spot_id: 0 };
	const goodsItem = { custom_title: 'グッズ受け取り', spot_id: 0 };
	const memoItem = { custom_title: '駅で集合', spot_id: 0 };
	assert(
		shioriTools.isVenueLocationShioriItem(venueItem) === true,
		'isVenueLocationShioriItem: live venue item is true'
	);
	assert(
		shioriTools.isVenueLocationShioriItem(goodsItem) === true,
		'isVenueLocationShioriItem: goods pickup item falls back to venue'
	);
	assert(
		shioriTools.isVenueLocationShioriItem(memoItem) === false,
		'isVenueLocationShioriItem: generic memo item is false'
	);
	const venueCoords = shioriTools.resolveShioriItemCoords(venueItem, null, { venue_id: 1 });
	assert(
		Boolean(venueCoords && venueCoords.isVenueFallback && venueCoords.lat === 35.68),
		'resolveShioriItemCoords: venue item falls back to venue coords'
	);
	const goodsCoords = shioriTools.resolveShioriItemCoords(goodsItem, null, { venue_id: 1 });
	assert(
		Boolean(goodsCoords && goodsCoords.isVenueFallback && goodsCoords.lat === 35.68),
		'resolveShioriItemCoords: goods item falls back to venue coords'
	);
	const memoCoords = shioriTools.resolveShioriItemCoords(memoItem, null, { venue_id: 1 });
	assert(
		memoCoords === null,
		'resolveShioriItemCoords: generic memo item without place returns null'
	);

	// 5. しおり連番採番（連続会場統合・再訪問別連番）
	const mockSpot = { id: 10, place_name: '駅前カフェ', lat: 35.682, lng: 139.765, google_place_id: '' };
	const shioriNumTools = shioriGlobal.YM_SHIORI.create({
		state: { selectedVenueId: 1, spots: [mockSpot], venues: [mockVenue] },
		createRafThrottle: fn => fn,
		getVenueById: id => (Number(id) === 1 ? mockVenue : null),
		getVenueTitle: v => (v ? v.venue_name : ''),
		getSpotById: id => (Number(id) === 10 ? mockSpot : null),
		buildVenueGoogleMapsQuery: v => (v ? v.venue_name : ''),
		escapeHtml: s => String(s || '')
	});
	const samplePlanForNum = {
		id: 99,
		venue_id: 1,
		days_count: 1,
		items: [
			{ day_number: 1, custom_time: '15:00', custom_title: '会場到着', spot_id: 0 },
			{ day_number: 1, custom_time: '16:00', custom_title: '開場・ライブ', spot_id: 0 },
			{ day_number: 1, custom_time: '19:30', custom_title: '駅前カフェ', spot_id: 10 },
			{ day_number: 1, custom_time: '21:00', custom_title: '会場へ戻る', spot_id: 0 }
		]
	};
	const numbering = shioriNumTools.buildShioriNumberedPinEntries(samplePlanForNum, { showAllDays: true, activeDay: 1 });
	assert(
		numbering.entries.length === 3,
		'buildShioriNumberedPinEntries: consecutive venue stays merge into 1 pin, revisit gets new seq',
		\`entries=\${numbering.entries.length}\`
	);

	// 6. YM_PINS クラスタリング・Web Mercator 2点フィット
	const pinsSrc = fs.readFileSync(path.join(ROOT_DIR, 'assets/map-pins.js'), 'utf8');
	const pinsGlobal = {};
	vm.runInNewContext(pinsSrc, { window: pinsGlobal, Math, Number, String, Array, Object, Set, Map, Date });
	const pinsTools = pinsGlobal.YM_PINS.create({ state: {} });
	const clusterGroups = pinsTools.groupDenseMapPins([
		{ key: 'a', lat: 35.6812, lng: 139.7671 },
		{ key: 'b', lat: 35.68125, lng: 139.76715 },
		{ key: 'c', lat: 35.68122, lng: 139.76712 },
		{ key: 'd', lat: 35.68128, lng: 139.76718 },
		{ key: 'far', lat: 35.75, lng: 139.85 }
	], 14, 52);
	const groupSizes = clusterGroups.map(g => g.items.length).sort((a, b) => a - b);
	assert(
		groupSizes.length === 2 && groupSizes[0] === 1 && groupSizes[1] === 4,
		'YM_PINS groupDenseMapPins: merges 4 dense pins and isolates 1 far pin',
		\`sizes=\${groupSizes.join(',')}\`
	);
	const petals2 = pinsTools.computePetalOffsets(2, false);
	const petals3 = pinsTools.computePetalOffsets(3, false);
	assert(
		petals2.length === 2 && petals2[0].angle !== petals2[1].angle && petals3.length === 3,
		'YM_PINS computePetalOffsets: generates distinct rotation angles for 2 and 3 pins'
	);
	const worldPt = pinsTools.latLngToMercatorWorld(35.6812, 139.7671);
	const backLatLng = pinsTools.mercatorWorldToLatLng(worldPt.x, worldPt.y);
	assert(
		Math.abs(backLatLng.lat - 35.6812) < 0.0001 && Math.abs(backLatLng.lng - 139.7671) < 0.0001,
		'YM_PINS Mercator round-trip precision < 0.0001 deg'
	);
	const offsetCenter = pinsTools.computeMercatorOffsetCenter(worldPt.x, worldPt.y, 15, { top: 44, right: 44, bottom: 200, left: 44 });
	assert(
		offsetCenter.lat < 35.6812,
		'YM_PINS computeMercatorOffsetCenter shifts center south when bottom drawer padding is larger'
	);

	// 7. YM_EXPORT .ics 生成・エスケープ
	const expSrc = fs.readFileSync(path.join(ROOT_DIR, 'assets/map-export.js'), 'utf8');
	const expGlobal = {};
	vm.runInNewContext(expSrc, { window: expGlobal, Math, Number, String, Array, Object, Set, Map, Date });
	const expTools = expGlobal.YM_EXPORT.create({
		state: {},
		getVenueById: () => mockVenue,
		getVenueTitle: v => (v ? v.venue_name : ''),
		escapeHtml: s => String(s || '')
	});
	const escapedIcs = expTools.escapeIcsText('A,B;C\\nD');
	assert(
		escapedIcs.includes('\\\\,') && escapedIcs.includes('\\\\;') && escapedIcs.includes('\\\\n'),
		'YM_EXPORT escapeIcsText escapes comma, semicolon, and newline',
		escapedIcs
	);
	const icsOut = expTools.buildIcsContent(
		{ id: 1, share_code: 'abc', title: '東京遠征', venue_id: 1 },
		[{
			stableKey: 'test-1',
			dateIso: '2027-01-15',
			startHm: '18:00',
			endHm: '20:30',
			title: 'ライブ開演',
			location: 'テストホール',
			details: 'メモ'
		}],
		1
	);
	assert(
		icsOut.includes('BEGIN:VCALENDAR') && icsOut.includes('BEGIN:VEVENT') && icsOut.includes('END:VCALENDAR') && icsOut.includes('\\r\\n'),
		'YM_EXPORT buildIcsContent outputs valid CRLF VCALENDAR with VEVENT'
	);

	// 8. YM_EXPORT OS自動判定・折りたたみガイド・PDF印刷HTML XSSエスケープ
	const osCases = [
		{ name: 'iPhone', nav: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 }, expected: 'ios' },
		{ name: 'iPadOS desktop UA', nav: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 }, expected: 'ios' },
		{ name: 'Android', nav: { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)', platform: 'Linux armv8l', maxTouchPoints: 5 }, expected: 'android' },
		{ name: 'Windows', nav: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', platform: 'Win32', maxTouchPoints: 0 }, expected: 'windows' },
		{ name: 'macOS', nav: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 }, expected: 'macos' },
		{ name: 'Unknown', nav: { userAgent: 'CustomBot/1.0', platform: 'unknown', maxTouchPoints: 0 }, expected: 'other' }
	];
	for (const tc of osCases) {
		const osGlobal = {};
		vm.runInNewContext(expSrc, { window: osGlobal, navigator: tc.nav, Math, Number, String, Array, Object, Set, Map, Date });
		const osTools = osGlobal.YM_EXPORT.create({
			state: {},
			escapeHtml: s => String(s || '')
		});
		const got = osTools.detectClientOs();
		assert(got === tc.expected, \`YM_EXPORT detectClientOs: \${tc.name}\`, \`expected=\${tc.expected}, got=\${got}\`);
		if (tc.expected === 'ios') {
			const guideHtml = osTools.buildOsAdaptiveGuideHtml({
				ios: 'iOS手順',
				android: 'Android手順',
				windows: 'Windows手順',
				macos: 'Mac手順'
			});
			assert(
				guideHtml.includes('iOS手順') && guideHtml.includes('ym-other-os-guide'),
				'YM_EXPORT buildOsAdaptiveGuideHtml renders detected OS primary + collapsible other OS guide'
			);
		}
	}

	const xssPrintTools = expGlobal.YM_EXPORT.create({
		state: { selectedVenueId: 1, spots: [], venues: [mockVenue] },
		getVenueById: () => mockVenue,
		getVenueTitle: v => (v ? v.venue_name : ''),
		resolveShioriItemSpot: () => null,
		resolveShioriItemCoords: () => ({ lat: 35.68, lng: 139.76, name: 'テストホール', isVenueFallback: true }),
		buildShioriNumberedPinEntries: () => ({ entries: [{ seqNum: 1, lat: 35.68, lng: 139.76, name: 'テストホール', isVenue: true, item: { custom_time: '18:00' } }], byItemIndex: new Map([[0, { seqNum: 1, isVenue: true }]]), markerKeyByItemIndex: new Map() }),
		buildGoogleMapsDirectionsUrl: () => 'https://www.google.com/maps/dir/?api=1',
		buildGoogleMapsSearchUrl: () => 'https://www.google.com/maps/search/?api=1',
		buildGoogleMapsFullRouteUrl: () => ({ url: 'https://www.google.com/maps/dir/?api=1', truncated: false }),
		calcStraightDistanceMeters: () => 500,
		formatStraightDistanceLabel: () => '直線 500m',
		getShioriItemKey: () => 'k1',
		isShioriItemCandidate: () => false,
		getShioriItemGenreLabel: () => 'ライブ',
		isProtectedLiveScheduleItem: () => false,
		latLngToWorldPixel: (lat, lng, z) => ({ x: 100 * z, y: 100 * z }),
		WEEKDAY_JA: ['日', '月', '火', '水', '木', '金', '土'],
		getTodayJstIso: () => '2027-01-15',
		getPlanDayIso: () => '2027-01-15',
		computeEndTime: () => '20:00',
		escapeHtml: s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
	});
	const printDocHtml = xssPrintTools.buildShioriPrintDocumentHtml({
		id: 1,
		venue_id: 1,
		days_count: 1,
		title: '<script>alert(1)</script>遠征しおり',
		note: '<img src=x onerror=alert(1)>',
		items: [{ day_number: 1, custom_time: '18:00', custom_title: '<b>開演</b>', spot_id: 0 }]
	});
	assert(
		!printDocHtml.includes('<script>alert(1)</script>') && printDocHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'),
		'YM_EXPORT buildShioriPrintDocumentHtml escapes XSS payloads'
	);
	assert(
		printDocHtml.includes('cyberjapandata.gsi.go.jp'),
		'YM_EXPORT buildShioriPrintDocumentHtml includes GSI pale map tile URL'
	);

	// 9. YM_WELCOME_LEGAL ステップガイド定義整合性
	const wlSrc = fs.readFileSync(path.join(ROOT_DIR, 'assets/map-welcome-legal.js'), 'utf8');
	const wlGlobal = {};
	vm.runInNewContext(wlSrc, { window: wlGlobal, Math, Number, String, Array, Object, Set, Map, Date });
	const wlTools = wlGlobal.YM_WELCOME_LEGAL.create({
		state: {},
		ymConfig: {},
		STORAGE_KEYS: {},
		escapeHtml: s => String(s || ''),
		getHelpIconSvg: () => '',
		isShioriEditing: () => false
	});
	const guidePurposes = ['spots', 'plans', 'questions', 'shiori_edit'];
	const validPlacements = new Set(['auto', 'below', 'above', 'top']);
	let allGuideStepsValid = true;
	let totalGuideSteps = 0;
	for (const p of guidePurposes) {
		const steps = wlTools.LIGHT_GUIDE_STEPS && wlTools.LIGHT_GUIDE_STEPS[p];
		if (!Array.isArray(steps) || steps.length < 2) {
			allGuideStepsValid = false;
			break;
		}
		for (const st of steps) {
			totalGuideSteps += 1;
			if (!st || !st.targetSelector || !st.message || !validPlacements.has(st.placement)) {
				allGuideStepsValid = false;
			}
		}
	}
	assert(
		allGuideStepsValid,
		'YM_WELCOME_LEGAL LIGHT_GUIDE_STEPS all 4 purposes have valid multi-step definitions',
		\`totalSteps=\${totalGuideSteps}\`
	);
}

function runVenuesSeedCheck() {
	const raw = fs.readFileSync(path.join(ROOT_DIR, 'data/tour-2027-venues.json'), 'utf8');
	const parsed = JSON.parse(raw);
	const venues = Array.isArray(parsed && parsed.venues) ? parsed.venues : [];
	assert(venues.length === 23, 'data/tour-2027-venues.json has 23 venues', \`count=\${venues.length}\`);
	const invalidVenues = venues.filter(v => {
		const lat = Number(v && v.lat);
		const lng = Number(v && v.lng);
		return !v || !v.title || !v.dates || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < 24 || lat > 46 || lng < 122 || lng > 146;
	});
	assert(invalidVenues.length === 0, 'data/tour-2027-venues.json all 23 venues have valid title/dates/Japan coords', \`invalid=\${invalidVenues.length}\`);
}

function runUiEventWiringCheck() {
	const allJs = JS_FILES.map(f => fs.readFileSync(path.join(ROOT_DIR, f), 'utf8')).join('\\n');
	const requiredHandlers = [
		{ name: 'welcome purpose buttons', pattern: /closest\\(['"]\\[data-welcome-purpose\\]['"]\\)/ },
		{ name: 'welcome anchor tabs', pattern: /closest\\(['"]\\[data-welcome-tab\\]['"]\\)/ },
		{ name: 'welcome action buttons', pattern: /closest\\(['"]\\[data-welcome-action\\]['"]\\)/ },
		{ name: 'mini-help try guide button', pattern: /ym-mini-help-try-guide-btn/ },
		{ name: 'mini-help open guide button', pattern: /ym-mini-help-open-guide-btn/ },
		{ name: 'mypage open shiori row', pattern: /closest\\(['"]\\[data-mypage-open-shiori\\]['"]\\)/ },
		{ name: 'legal modal trigger', pattern: /closest\\(['"]\\[data-open-legal-modal\\]['"]\\)/ }
	];
	for (const item of requiredHandlers) {
		assert(item.pattern.test(allJs), \`UI event wiring present: \${item.name}\`);
	}
}

runSyntaxChecks();
runCssForbiddenColorCheck();
runDepsAlignmentChecks();
runPureLogicChecks();
runVenuesSeedCheck();
runUiEventWiringCheck();

console.log(\`\\n=== JS TEST SUMMARY: PASS=\${passCount}, FAIL=\${failCount} ===\`);
process.exit(failCount > 0 ? 1 : 0);
`;
}

function buildPhpTestRunnerSource() {
	return `<?php
if (PHP_SAPI !== 'cli') {
	http_response_code(403);
	exit;
}

$root = dirname(__DIR__);
$pass = 0;
$fail = 0;

function ym_test_assert(bool $cond, string $name, string $detail = ''): void {
	global $pass, $fail;
	if ($cond) {
		$pass++;
		echo "[PASS] {$name}" . ($detail !== '' ? " - {$detail}" : '') . PHP_EOL;
	} else {
		$fail++;
		fwrite(STDERR, "[FAIL] {$name}" . ($detail !== '' ? " - {$detail}" : '') . PHP_EOL);
	}
}

// 1. コアPHP群の php -l 構文チェック
$phpFiles = [
	'yorimichi-map.php',
	'includes/class-config.php',
	'includes/class-db.php',
	'includes/class-security.php',
	'includes/class-snapshot-cache.php',
	'includes/class-places-client.php',
	'includes/class-image-storage.php',
	'includes/class-api.php',
	'templates/map-page.php',
];

foreach ($phpFiles as $rel) {
	$abs = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $rel);
	if (!file_exists($abs)) {
		ym_test_assert(false, "php -l {$rel}", 'file not found');
		continue;
	}
	$out = [];
	$code = 0;
	exec(escapeshellarg(PHP_BINARY) . ' -l ' . escapeshellarg($abs) . ' 2>&1', $out, $code);
	ym_test_assert($code === 0, "php -l {$rel}", trim(implode(' ', $out)));
}

// 2. 最小限の WordPress スタブを定義して YM_API を読み込む
if (!defined('ABSPATH')) {
	define('ABSPATH', $root . DIRECTORY_SEPARATOR);
}
if (!function_exists('absint')) {
	function absint($maybeint): int {
		return abs((int) $maybeint);
	}
}
if (!function_exists('sanitize_key')) {
	function sanitize_key(string $key): string {
		return preg_replace('/[^a-z0-9_\\-]/', '', strtolower($key)) ?? '';
	}
}
if (!function_exists('sanitize_text_field')) {
	function sanitize_text_field(string $str): string {
		return trim(strip_tags($str));
	}
}
if (!function_exists('wp_strip_all_tags')) {
	function wp_strip_all_tags(string $text): string {
		return strip_tags($text);
	}
}
if (!function_exists('get_post_meta')) {
	function get_post_meta(int $post_id, string $key = '', bool $single = false) {
		return $single ? '' : [];
	}
}
if (!function_exists('wp_date')) {
	function wp_date(string $format, ?int $timestamp = null): string {
		return date($format, $timestamp ?? time());
	}
}
if (!function_exists('home_url')) {
	function home_url(string $path = '/'): string {
		return 'https://example.test' . $path;
	}
}
if (!function_exists('wp_json_encode')) {
	function wp_json_encode($data, int $options = 0, int $depth = 512) {
		return json_encode($data, $options, $depth);
	}
}
if (!class_exists('WP_Error')) {
	class WP_Error {
		public string $code;
		public string $message;
		public $data;
		public function __construct(string $code = '', string $message = '', $data = '') {
			$this->code = $code;
			$this->message = $message;
			$this->data = $data;
		}
		public function get_error_code(): string { return $this->code; }
		public function get_error_message(): string { return $this->message; }
	}
}
if (!function_exists('is_wp_error')) {
	function is_wp_error($thing): bool {
		return $thing instanceof WP_Error;
	}
}
if (!class_exists('WP_REST_Request')) {
	class WP_REST_Request {
		private array $headers;
		private array $params;
		public function __construct(array $headers = [], array $params = []) {
			$this->headers = [];
			foreach ($headers as $k => $v) {
				$this->headers[strtolower($k)] = $v;
			}
			$this->params = $params;
		}
		public function get_header(string $key): string {
			$norm = strtolower(str_replace('-', '_', $key));
			foreach ($this->headers as $hk => $hv) {
				if (str_replace('-', '_', $hk) === $norm) {
					return (string) $hv;
				}
			}
			return '';
		}
		public function get_param(string $key) {
			return $this->params[$key] ?? null;
		}
	}
}

$ym_test_options = [];
$ym_test_usage_count = 0;
$ym_test_remote_post_calls = 0;

if (!function_exists('wp_remote_post')) {
	function wp_remote_post(string $url, array $args = []) {
		global $ym_test_remote_post_calls;
		$ym_test_remote_post_calls++;
		return new WP_Error('blocked_in_test', 'External HTTP is blocked in unit test');
	}
}
if (!function_exists('get_option')) {
	function get_option(string $name, $default = false) {
		global $ym_test_options;
		if (array_key_exists($name, $ym_test_options)) {
			return $ym_test_options[$name];
		}
		if ($name === 'ym_ng_words' && class_exists('YM_API')) {
			return implode("\\n", YM_API::get_default_ng_words_preset());
		}
		return $default;
	}
}

$wpdb = new class {
	public string $prefix = 'wp_';
	public function prepare(string $query, ...$args): string {
		return $query;
	}
	public function get_var(string $query) {
		global $ym_test_usage_count;
		return $ym_test_usage_count;
	}
};

require_once $root . '/includes/class-config.php';
require_once $root . '/includes/class-security.php';
require_once $root . '/includes/class-places-client.php';
require_once $root . '/includes/class-snapshot-cache.php';
require_once $root . '/includes/class-api.php';

// 3. YM_API::mask_plan_private_locations_for_public() のホテル座標マスク検証
$samplePlan = [
	'id' => 1,
	'venue_id' => 0,
	'title' => 'テスト遠征しおり',
	'is_public' => 1,
	'extra' => [
		'private_spots' => [
			[
				'type' => 'hotel',
				'name' => 'テスト駅前ホテル',
				'lat' => 35.6812,
				'lng' => 139.7671,
				'blurred_lat' => 35.6800,
				'blurred_lng' => 139.7650,
				'hub_label' => '東京駅周辺',
			],
		],
	],
	'items' => [
		[
			'spot_id' => 0,
			'custom_title' => 'ホテルチェックイン',
			'place' => [
				'place_name' => 'テスト駅前ホテル',
				'address' => '東京都千代田区丸の内1-1-1',
				'google_place_id' => 'ChIJ_secret_hotel',
				'lat' => 35.6812,
				'lng' => 139.7671,
				'is_private' => 1,
			],
		],
	],
];

$masked = YM_API::mask_plan_private_locations_for_public($samplePlan);
$maskedPrivateSpot = $masked['extra']['private_spots'][0] ?? [];
$privateSpotMasked = !empty($maskedPrivateSpot['is_blurred'])
	&& ($maskedPrivateSpot['name'] ?? '') === '東京駅周辺'
	&& !isset($maskedPrivateSpot['blurred_lat'])
	&& abs((float) ($maskedPrivateSpot['lat'] ?? 0) - 35.6800) < 0.0001;
ym_test_assert($privateSpotMasked, 'mask_plan_private_locations_for_public blurs private_spots hotel to hub');

$maskedItem = $masked['items'][0] ?? [];
$maskedPlace = $maskedItem['place'] ?? [];
$itemMasked = !empty($maskedPlace['is_blurred'])
	&& ($maskedPlace['address'] ?? 'x') === ''
	&& ($maskedPlace['google_place_id'] ?? 'x') === ''
	&& ($maskedItem['custom_title'] ?? '') === '宿泊先（周辺エリア）';
ym_test_assert($itemMasked, 'mask_plan_private_locations_for_public masks private lodging item address/place_id/title');

// 4. NGワード正規化・誤爆防止検証
$norm = YM_API::normalize_for_ng_check('  テ ス ト　ＡＢＣ  ');
ym_test_assert($norm !== '', 'normalize_for_ng_check returns normalized string', "got={$norm}");

$safeWords = ['まんじゅう', 'ちんすこう', '会場周辺の美味しいカフェ'];
foreach ($safeWords as $word) {
	$res = YM_API::test_ng_words_text($word);
	$matched = !empty($res['matched']);
	ym_test_assert(!$matched, "NG word false-positive guard: {$word}");
}

$preset = YM_API::get_default_ng_words_preset();
if (!empty($preset)) {
	$firstNg = (string) $preset[0];
	$ngRes = YM_API::test_ng_words_text($firstNg);
	ym_test_assert(!empty($ngRes['matched']), 'NG word detection hits default preset entry');
} else {
	ym_test_assert(false, 'get_default_ng_words_preset returns non-empty array');
}

// 5. 23会場シードJSON検証
$venuesPath = $root . '/data/tour-2027-venues.json';
$venuesJson = file_exists($venuesPath) ? json_decode((string) file_get_contents($venuesPath), true) : null;
$venuesList = is_array($venuesJson) && isset($venuesJson['venues']) && is_array($venuesJson['venues']) ? $venuesJson['venues'] : [];
ym_test_assert(count($venuesList) === 23, 'data/tour-2027-venues.json decodes to 23 venues', 'count=' . count($venuesList));

// 6. YM_Security 認証トークン抽出（ヘッダーのみ・クエリ拒否）＆距離計算
$reqBearer = new WP_REST_Request(['Authorization' => 'Bearer tok_abc123'], ['token' => 'query_should_ignore']);
ym_test_assert(
	YM_Security::extract_request_token($reqBearer) === 'tok_abc123',
	'YM_Security::extract_request_token reads Bearer header'
);
$reqCustom = new WP_REST_Request(['X-YM-Auth-Token' => 'custom_tok_456'], []);
ym_test_assert(
	YM_Security::extract_request_token($reqCustom) === 'custom_tok_456',
	'YM_Security::extract_request_token reads X-YM-Auth-Token header'
);
$reqQueryOnly = new WP_REST_Request([], ['token' => 'leak_in_url_999', 'auth_token' => 'leak_in_url_999']);
ym_test_assert(
	YM_Security::extract_request_token($reqQueryOnly) === '',
	'YM_Security::extract_request_token ignores URL query params'
);
$distKm = YM_Security::haversine_km(35.6812, 139.7671, 35.6751, 139.7633);
ym_test_assert(
	$distKm > 0.6 && $distKm < 0.95,
	'YM_Security::haversine_km calculates Tokyo->Yurakucho ~0.76km',
	'got=' . round($distKm, 3) . 'km'
);

// 7. YM_Places_Client 日次クォータ上限ロック（課金ゼロ保証）
$ym_test_options['ym_google_maps_server_api_key'] = 'TEST_SERVER_KEY';
$ym_test_options['ym_daily_api_limit'] = 30;
$ym_test_usage_count = 10; // 3バケット合計 = 30（上限到達）
$ym_test_remote_post_calls = 0;
ym_test_assert(
	YM_Places_Client::can_consume_quota(1) === false,
	'YM_Places_Client::can_consume_quota returns false when daily limit reached'
);
$quotaRes = YM_Places_Client::autocomplete('東京駅');
ym_test_assert(
	is_wp_error($quotaRes) && $quotaRes->get_error_code() === 'daily_quota_exceeded' && $ym_test_remote_post_calls === 0,
	'YM_Places_Client::autocomplete blocks request with daily_quota_exceeded without external HTTP'
);
$ym_test_options = [];
$ym_test_usage_count = 0;

// 8. YM_Snapshot_Cache 匿名投稿（post_anonymous=1）の user_id 非露出＆ニックネーム秘匿
$anonSpot = YM_Snapshot_Cache::map_spot_public([
	'id' => 101,
	'venue_id' => 1,
	'user_id' => 42,
	'post_anonymous' => 1,
	'user_display_name' => '実名ユーザー太郎',
	'nickname' => '実名ユーザー太郎',
	'spot_type' => 'normal',
	'category' => 'cafe',
	'time_slot' => 'before',
	'status' => 'verified',
	'place_name' => '駅前カフェ',
	'address' => '東京都千代田区',
	'business_hours' => '',
	'google_place_id' => '',
	'image_url' => '',
	'image_status' => 'none',
	'lat' => 35.68,
	'lng' => 139.76,
	'comment' => 'おいしかった',
	'likes_count' => 3,
	'created_at' => '2027-01-15 12:00:00',
]);
ym_test_assert(
	!array_key_exists('user_id', $anonSpot) && $anonSpot['is_anonymous'] === true && $anonSpot['nickname'] === '名無しの遠征民',
	'YM_Snapshot_Cache::map_spot_public strips user_id and masks nickname when post_anonymous=1'
);

$anonQuestion = YM_Snapshot_Cache::map_question_public([
	'id' => 201,
	'venue_id' => 1,
	'user_id' => 42,
	'post_anonymous' => 1,
	'user_display_name' => '実名ユーザー太郎',
	'nickname' => '実名ユーザー太郎',
	'category' => 'dining',
	'time_slot' => 'after',
	'party_size' => 'solo',
	'transport' => 'train',
	'is_urgent' => 0,
	'is_closed' => 0,
	'is_official' => 0,
	'title' => '終演後のご飯',
	'body' => '一人でも入りやすい店',
	'created_at' => '2027-01-15 12:00:00',
]);
ym_test_assert(
	!array_key_exists('user_id', $anonQuestion) && $anonQuestion['is_anonymous'] === true && $anonQuestion['nickname'] === '名無しの遠征民',
	'YM_Snapshot_Cache::map_question_public strips user_id and masks nickname when post_anonymous=1'
);

$anonReport = YM_Snapshot_Cache::map_report_public([
	'id' => 301,
	'spot_id' => 101,
	'question_id' => 0,
	'user_id' => 42,
	'post_anonymous' => 1,
	'user_display_name' => '実名ユーザー太郎',
	'nickname' => '実名ユーザー太郎',
	'image_url' => '',
	'image_status' => 'none',
	'comment' => '追記レポ',
	'created_at' => '2027-01-15 13:00:00',
]);
ym_test_assert(
	!array_key_exists('user_id', $anonReport) && $anonReport['is_anonymous'] === true && $anonReport['nickname'] === '名無しの遠征民',
	'YM_Snapshot_Cache::map_report_public strips user_id and masks nickname when post_anonymous=1'
);

echo PHP_EOL . "=== PHP TEST SUMMARY: PASS={$pass}, FAIL={$fail} ===" . PHP_EOL;
exit($fail > 0 ? 1 : 0);
`;
}

function main() {
	fs.mkdirSync(TESTS_DIR, { recursive: true });
	const jsTestPath = path.join(TESTS_DIR, 'run-js-tests.mjs');
	const phpTestPath = path.join(TESTS_DIR, 'run-php-tests.php');

	fs.writeFileSync(jsTestPath, buildJsTestRunnerSource(), 'utf8');
	fs.writeFileSync(phpTestPath, buildPhpTestRunnerSource(), 'utf8');

	console.log('Generated:', path.relative(ROOT_DIR, jsTestPath));
	console.log('Generated:', path.relative(ROOT_DIR, phpTestPath));
}

main();
