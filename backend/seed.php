<?php
// Uruchamiaj przez wp eval-file z CYDROWIN_PROJECT wskazującym katalog strony.
if ( PHP_SAPI !== 'cli' || ! defined( 'WP_CLI' ) || ! WP_CLI ) {
    exit;
}

if ( ! class_exists( 'WC_Product_Simple' ) ) {
    WP_CLI::error( 'Przed importem włącz WooCommerce.' );
}

require_once ABSPATH . 'wp-admin/includes/file.php';
require_once ABSPATH . 'wp-admin/includes/image.php';
require_once ABSPATH . 'wp-admin/includes/media.php';

$project = getenv( 'CYDROWIN_PROJECT' ) ?: dirname( __DIR__ );
$assets  = trailingslashit( $project ) . 'assets/';

// Dane początkowe z kart produktów. Ceny brutto w PLN, pojemność w litrach.
$volume = '0,75';
$wines  = [
    // SKU => [nazwa, rodzaj, cena, rocznik, alkohol w %].
    'jablko_wytrawne'     => [ 'Jabłko wytrawne',     'białe wytrawne',       '40.00', '2025', '14' ],
    'aronia'              => [ 'Aronia',              'czerwone wytrawne',    '40.00', '2024', '11' ],
    'borowka_amerykanska' => [ 'Borówka amerykańska', 'czerwone półwytrawne', '50.00', '2025', '13' ],
    'czerwona_porzeczka'  => [ 'Czerwona porzeczka',  'różowe słodkie',        '40.00', '2025', '12' ],
    'czarna_porzeczka'    => [ 'Czarna porzeczka',    'czerwone półsłodkie',   '45.00', '2026', '12' ],
    'wisnia_slodka'       => [ 'Wiśnia słodka',       'czerwone słodkie',      '43.00', '2026', '12' ],
    'wisnia_polwytrawna'  => [ 'Wiśnia półwytrawna',  'czerwone półwytrawne',  '43.00', '2026', '12' ],
    'sliwka'              => [ 'Śliwka',              'czerwone słodkie',      '43.00', '2025', '12' ],
    'wieloowocowe'        => [ 'Wieloowocowe',        'czerwone słodkie',      '45.00', '2025', '11' ],
    'jablko_slodkie'      => [ 'Jabłko słodkie',      'białe słodkie',         '40.00', '2025', '11,5' ],
];

// Znacznik importu pozostaje także po zmianie SKU lub przeniesieniu produktu do kosza.
$find_import = static function ( $type, $sku ) {
    $ids = get_posts( [
        'post_type'      => $type,
        'post_status'    => $type === 'attachment' ? 'inherit' : array_keys( get_post_stati() ),
        'meta_key'       => '_cydrowin_seed_sku',
        'meta_value'     => $sku,
        'fields'         => 'ids',
        'posts_per_page' => 1,
    ] );
    return $ids[0] ?? 0;
};

$created = 0;
foreach ( $wines as $sku => [ $name, $style, $price, $vintage, $alcohol ] ) {
    if ( wc_get_product_id_by_sku( $sku ) || $find_import( 'product', $sku ) ) {
        WP_CLI::log( "Pominięto istniejący produkt $sku." );
        continue;
    }

    $image_id = $find_import( 'attachment', $sku );
    if ( ! $image_id ) {
        // WordPress przenosi przekazany plik do biblioteki, dlatego importujemy kopię.
        $file = str_replace( '_', '-', $sku ) . '.png';
        $temp = wp_tempnam( $file );
        if ( ! $temp || ! copy( $assets . $file, $temp ) ) {
            if ( $temp ) {
                wp_delete_file( $temp );
            }
            WP_CLI::error( "Nie udało się skopiować zdjęcia $assets$file." );
        }
        $image_id = media_handle_sideload( [ 'name' => $file, 'tmp_name' => $temp ], 0, $name );
        if ( is_wp_error( $image_id ) ) {
            wp_delete_file( $temp );
            WP_CLI::error( "$sku — " . $image_id->get_error_message() );
        }
        update_post_meta( $image_id, '_cydrowin_seed_sku', $sku );
        update_post_meta( $image_id, '_wp_attachment_image_alt', $name );
    }

    $product = new WC_Product_Simple();
    $product->set_sku( $sku );
    $product->set_name( $name );
    $product->set_description( "Wino owocowe $style, $volume l." );
    $product->set_image_id( $image_id );
    $product->set_regular_price( $price );
    $product->set_price( $price );
    $product->set_manage_stock( false );
    $product->set_stock_status( 'instock' );
    $product->set_status( 'publish' );
    $product->update_meta_data( '_cydrowin_seed_sku', $sku );
    $product->update_meta_data( '_cydrowin_vintage', $vintage );
    $product->update_meta_data( '_cydrowin_alcohol', $alcohol );
    $product->update_meta_data( '_cydrowin_volume', $volume );
    if ( ! $product->save() ) {
        WP_CLI::error( "Nie udało się zapisać produktu $sku." );
    }
    ++$created;
}

WP_CLI::success( sprintf( 'Dodano produktów: %d. Pominięto: %d.', $created, count( $wines ) - $created ) );
