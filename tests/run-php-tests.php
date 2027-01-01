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
if (!function_exists('get_option')) {
	function get_option(string $name, $default = false) {
		return $default;
	}
}
if (!function_exists('wp_strip_all_tags')) {
	function wp_strip_all_tags(string $text): string {
		return strip_tags($text);
	}
}

require_once $root . '/includes/class-api.php';

// 3. YM_API::mask_plan_private_locations_for_public() のホテル座標マスク検証
$samplePlan = [
	'id' => 1,
	'title' => 'テスト遠征しおり',
	'is_public' => 1,
	'extra' => [
		'private_spots' => [
			[
				'type' => 'hotel',
				'name' => 'テスト駅前ホテル',
				'lat' => 35.6812,
				'lng' => 139.7671,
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
				'lat' => 35.6812,
				'lng' => 139.7671,
				'is_private' => 1,
			],
		],
	],
];

$masked = YM_API::mask_plan_private_locations_for_public($samplePlan);
$maskedPrivateSpots = $masked['extra']['private_spots'] ?? [];
$hasRawHotelCoords = false;
if (is_array($maskedPrivateSpots)) {
	foreach ($maskedPrivateSpots as $ps) {
		if (!empty($ps['lat']) || !empty($ps['lng'])) {
			$hasRawHotelCoords = true;
		}
	}
}
$maskedItemPlace = $masked['items'][0]['place'] ?? null;
$itemHasRawCoords = is_array($maskedItemPlace) && (!empty($maskedItemPlace['lat']) || !empty($maskedItemPlace['lng']));
ym_test_assert(!$hasRawHotelCoords && !$itemHasRawCoords, 'mask_plan_private_locations_for_public hides raw private hotel coords');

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
