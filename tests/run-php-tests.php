<?php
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
		return preg_replace('/[^a-z0-9_\-]/', '', strtolower($key)) ?? '';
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
			return implode("\n", YM_API::get_default_ng_words_preset());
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

// 5. 23会場シードJSON検証
$venuesPath = $root . '/data/tour-2027-venues.json';
$venuesJson = file_exists($venuesPath) ? json_decode((string) file_get_contents($venuesPath), true) : null;
$venuesList = is_array($venuesJson) && isset($venuesJson['venues']) && is_array($venuesJson['venues']) ? $venuesJson['venues'] : [];
ym_test_assert(count($venuesList) === 23, 'data/tour-2027-venues.json decodes to 23 venues', 'count=' . count($venuesList));

// 6. セキュリティ・課金ゼロの静的構造ガード
$secSrc = (string) file_get_contents($root . '/includes/class-security.php');
$usesHeaderOnlyAuth = strpos($secSrc, 'X-YM-Auth-Token') !== false && strpos($secSrc, 'Authorization') !== false;
ym_test_assert($usesHeaderOnlyAuth, 'class-security.php reads auth token from HTTP headers');

$placesSrc = (string) file_get_contents($root . '/includes/class-places-client.php');
$hasQuotaLock = stripos($placesSrc, 'quota') !== false || stripos($placesSrc, 'limit') !== false;
ym_test_assert($hasQuotaLock, 'class-places-client.php contains daily quota/limit guard');

$snapSrc = (string) file_get_contents($root . '/includes/class-snapshot-cache.php');
$handlesAnon = strpos($snapSrc, 'post_anonymous') !== false;
ym_test_assert($handlesAnon, 'class-snapshot-cache.php handles post_anonymous stripping');

echo PHP_EOL . "=== PHP TEST SUMMARY: PASS={$pass}, FAIL={$fail} ===" . PHP_EOL;
exit($fail > 0 ? 1 : 0);
