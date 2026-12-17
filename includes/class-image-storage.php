<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_Image_Storage {

	/**
	 * wp_get_image_editor() ベースでEXIF Orientationを反映後に縮小・再保存（GPS EXIF削除）
	 *
	 * @param array $file $_FILES['image']
	 * @return string|WP_Error 保存先公開URL
	 */
	public static function store_uploaded_image( array $file ) {
		if ( ! isset( $file['tmp_name'], $file['error'], $file['size'] ) || UPLOAD_ERR_OK !== (int) $file['error'] ) {
			return new WP_Error( 'upload_error', '画像のアップロードに失敗しました。', array( 'status' => 400 ) );
		}
		if ( (int) $file['size'] <= 0 || (int) $file['size'] > YM_Config::IMAGE_MAX_BYTES ) {
			return new WP_Error( 'file_too_large', '画像サイズは8MB以下にしてください。', array( 'status' => 400 ) );
		}

		$check = wp_check_filetype_and_ext( $file['tmp_name'], (string) ( $file['name'] ?? '' ), array(
			'jpg|jpeg|jpe' => 'image/jpeg',
			'png'          => 'image/png',
			'webp'         => 'image/webp',
		) );
		if ( empty( $check['type'] ) ) {
			return new WP_Error( 'invalid_type', 'JPEG / PNG / WebP 画像のみアップロードできます。', array( 'status' => 400 ) );
		}

		$info = @getimagesize( $file['tmp_name'] );
		if ( ! is_array( $info ) || empty( $info[0] ) || empty( $info[1] ) ) {
			return new WP_Error( 'invalid_image', '有効な画像ファイルではありません。', array( 'status' => 400 ) );
		}

		$editor = wp_get_image_editor( $file['tmp_name'] );
		if ( is_wp_error( $editor ) ) {
			error_log( '[YorimichiMap] Image editor error: ' . $editor->get_error_message() );
			return new WP_Error( 'editor_error', '画像処理に失敗しました。', array( 'status' => 500 ) );
		}

		// スマホ縦写真の回転情報をリサイズ前に正位置へ変換
		if ( method_exists( $editor, 'maybe_exif_rotate' ) ) {
			$editor->maybe_exif_rotate();
		}

		$editor->set_quality( YM_Config::IMAGE_QUALITY );
		$editor->resize( YM_Config::IMAGE_MAX_DIM, YM_Config::IMAGE_MAX_DIM, false );

		$upload_dir = wp_upload_dir();
		$dir        = trailingslashit( $upload_dir['basedir'] ) . YM_Config::IMAGE_DIR_NAME;
		$base_url   = trailingslashit( $upload_dir['baseurl'] ) . YM_Config::IMAGE_DIR_NAME;

		if ( ! wp_mkdir_p( $dir ) ) {
			error_log( '[YorimichiMap] Failed to create image dir: ' . $dir );
			return new WP_Error( 'mkdir_error', '画像保存先の作成に失敗しました。', array( 'status' => 500 ) );
		}

		// 拡張子とMIMEをJPEGに統一して再エンコード（EXIF GPSメタデータ除去を確実化）
		$filename  = wp_unique_filename( $dir, 'ym_' . wp_generate_password( 16, false, false ) . '.jpg' );
		$dest_path = trailingslashit( $dir ) . $filename;
		$saved     = $editor->save( $dest_path, 'image/jpeg' );

		if ( is_wp_error( $saved ) ) {
			error_log( '[YorimichiMap] Image save error: ' . $saved->get_error_message() );
			return new WP_Error( 'save_error', '画像の保存に失敗しました。', array( 'status' => 500 ) );
		}

		@chmod( $saved['path'], 0644 );
		return trailingslashit( $base_url ) . basename( $saved['path'] );
	}

	/**
	 * 管理画面削除時に物理ファイルも安全に削除（ディレクトリ外削除を防止）
	 */
	public static function delete_by_url( string $url ): bool {
		if ( '' === $url || ! YM_Security::is_allowed_local_image_url( $url ) ) {
			return false;
		}
		$upload_dir = wp_upload_dir();
		$base_url   = trailingslashit( $upload_dir['baseurl'] ) . YM_Config::IMAGE_DIR_NAME . '/';
		$base_dir   = realpath( trailingslashit( $upload_dir['basedir'] ) . YM_Config::IMAGE_DIR_NAME );
		if ( false === $base_dir ) {
			return false;
		}

		$rel  = substr( $url, strlen( $base_url ) );
		$path = realpath( trailingslashit( $base_dir ) . basename( $rel ) );
		if ( false === $path || 0 !== strpos( $path, $base_dir . DIRECTORY_SEPARATOR ) ) {
			return false;
		}

		return @unlink( $path );
	}
}