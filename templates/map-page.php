<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<?php if ( ! current_theme_supports( 'title-tag' ) ) : ?>
		<?php
		$ym_page_title = trim( (string) get_option( 'ym_site_title', '寄り道お助けマップ' ) );
		if ( '' === $ym_page_title ) {
			$ym_page_title = '寄り道お助けマップ';
		}
		if ( false === mb_strpos( $ym_page_title, 'アピクラ電機' ) ) {
			$ym_page_title .= '｜ずとまよ「アピクラ電機」非公式';
		}
		?>
		<title><?php echo esc_html( $ym_page_title ); ?></title>
	<?php endif; ?>
	<?php wp_head(); ?>
</head>
<body <?php body_class( 'ym-fullscreen-body' ); ?>>
	<?php wp_body_open(); ?>
	<?php
	while ( have_posts() ) :
		the_post();
		the_content();
	endwhile;
	?>
	<?php wp_footer(); ?>
</body>
</html>