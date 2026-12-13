<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
	<title><?php echo esc_html( get_option( 'ym_site_title', 'ずとまよ アピクラ寄り道マップ' ) ); ?></title>
	<?php wp_head(); ?>
</head>
<body class="ym-fullscreen-body">
	<div id="ym-app" class="ym-container">
		<div style="padding:40px; text-align:center; color:#64748b;">マップを読み込み中...</div>
	</div>
	<?php wp_footer(); ?>
</body>
</html>