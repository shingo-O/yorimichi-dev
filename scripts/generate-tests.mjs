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
}

runSyntaxChecks();
runCssForbiddenColorCheck();
runDepsAlignmentChecks();
runPureLogicChecks();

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
if (!class_exists('YM_Places_Client')) {
	class YM_Places_Client {
		public static function find_nearest_blur_hub(float $lat, float $lng, float $radius_m = 2000.0): ?array {
			return null;
		}
	}
}
if (!function_exists('get_option')) {
	function get_option(string $name, $default = false) {
		if ($name === 'ym_ng_words' && class_exists('YM_API')) {
			return implode("\\n", YM_API::get_default_ng_words_preset());
		}
		return $default;
	}
}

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
