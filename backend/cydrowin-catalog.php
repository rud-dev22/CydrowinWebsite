<?php
/**
 * Plugin Name: Cydrowin – katalog win
 * Description: Udostępnia katalog win i blokuje publiczną sprzedaż w WooCommerce.
 */
namespace Cydrowin;

defined( 'ABSPATH' ) || exit;

// The site manages its own basket. Keep the standard checkout and real gateways off.
foreach ( [ 'woocommerce_is_purchasable', 'woocommerce_variation_is_purchasable',
    'woocommerce_add_to_cart_validation', 'woocommerce_allow_tracking', 'xmlrpc_enabled' ] as $hook ) {
    add_filter( $hook, '__return_false', PHP_INT_MAX );
}
add_filter( 'woocommerce_available_payment_gateways', '__return_empty_array', PHP_INT_MAX );
add_action( 'woocommerce_checkout_process', static function () {
    wc_add_notice( 'Zamówienia online nie są jeszcze dostępne.', 'error' );
} );
add_filter( 'rest_endpoints', static function ( $routes ) {
    foreach ( array_keys( $routes ) as $route ) {
        if ( preg_match( '~^/wc/(store|ucp)(/|$)~i', $route ) ) {
            unset( $routes[ $route ] );
        }
    }
    return $routes;
}, PHP_INT_MAX );
add_action( 'template_redirect', static function () {
    $sku = is_singular( 'product' ) ? get_post_meta( get_queried_object_id(), '_cydrowin_seed_sku', true ) : '';
    $slug = preg_match( '/^[a-z_]+$/D', $sku ) ? str_replace( '_', '-', $sku ) : 'sklep';
    wp_safe_redirect( "/$slug.html" );
    exit;
}, 0 );

if ( wp_get_environment_type() === 'local' ) {
    add_filter( 'pre_wp_mail', '__return_false' );
    add_filter( 'pre_option_show_avatars', '__return_zero' );
}

// Display the extra fields in the standard WooCommerce product editor.
const FIELDS = [
    'vintage' => [ 'Rocznik', '/^[0-9]{4}$/D', 'np. 2025' ],
    'alcohol' => [ 'Zawartość alkoholu (%)', '/^[0-9]{1,2}(,[0-9]{1,2})?$/D', 'np. 11,5' ],
    'volume'  => [ 'Pojemność (l)', '/^[0-9]{1,2}(,[0-9]{1,3})?$/D', 'np. 0,75' ],
];
add_action( 'woocommerce_product_options_general_product_data', static function () {
    echo '<div class="options_group show_if_simple">';
    foreach ( FIELDS as $field => [ $label, , $example ] ) {
        woocommerce_wp_text_input( [
            'id'          => '_cydrowin_' . $field,
            'label'       => $label,
            'placeholder' => $example,
            'custom_attributes' => [ 'inputmode' => $field === 'vintage' ? 'numeric' : 'decimal' ],
        ] );
    }
    echo '</div>';
} );

// WooCommerce verifies the edit capability and product nonce before this action.
add_action( 'woocommerce_admin_process_product_object', static function ( $product ) {
    foreach ( FIELDS as $field => [ $label, $pattern, $example ] ) {
        $key = '_cydrowin_' . $field;
        if ( ! isset( $_POST[ $key ] ) || ! is_string( $_POST[ $key ] ) ) {
            continue;
        }
        $value = str_replace( '.', ',', trim( wp_unslash( $_POST[ $key ] ) ) );
        if ( $value !== '' && ( ! preg_match( $pattern, $value ) || (float) str_replace( ',', '.', $value ) <= 0 ) ) {
            \WC_Admin_Meta_Boxes::add_error( "Nie zmieniono pola „$label”. Podaj wartość w formacie takim jak $example." );
            continue;
        }
        $product->update_meta_data( $key, $value );
    }
} );

function local_orders_enabled() {
    return wp_get_environment_type() === 'local' && defined( __NAMESPACE__ . '\\LOCAL_ORDERS' ) && LOCAL_ORDERS;
}

add_action( 'admin_notices', static function () {
    $screen = get_current_screen();
    if ( $screen && in_array( $screen->id, [ 'product', 'edit-product' ], true ) ) {
        echo '<div class="notice notice-info"><p><strong>Cydrowin</strong> · ';
        echo 'Zmień cenę brutto lub stan magazynowy i zapisz produkt. Zachowaj jego kod SKU. ';
        echo local_orders_enabled() ? 'Zamówienia i płatności są testowe. Wysyłka jest wyłączona. ' : 'Zamówienia i płatności są wyłączone. ';
        echo '<a href="/sklep.html#wina" target="_blank" rel="noopener">Zobacz katalog</a></p></div>';
    }
} );

// Show the wine parameters at a glance. Other WC columns remain in Screen Options.
add_filter( 'default_hidden_columns', static function ( $hidden, $screen ) {
    if ( $screen->id === 'edit-product' ) {
        $hidden = array_merge( $hidden, [ 'product_cat', 'product_tag', 'product_brand', 'taxonomy-product_brand', 'featured', 'date' ] );
    }
    return $hidden;
}, 20, 2 );
add_filter( 'manage_product_posts_columns', static function ( $columns ) {
    $columns['cw_vintage'] = 'Rocznik';
    $columns['cw_alcohol'] = 'Alkohol';
    $columns['cw_volume']  = 'Pojemność';
    return $columns;
}, 30 );
add_action( 'manage_product_posts_custom_column', static function ( $column, $id ) {
    $units = [ 'cw_vintage' => '', 'cw_alcohol' => '%', 'cw_volume' => ' l' ];
    if ( isset( $units[ $column ] ) ) {
        $value = get_post_meta( $id, '_cydrowin_' . substr( $column, 3 ), true );
        echo esc_html( $value === '' ? '—' : $value . $units[ $column ] );
    }
}, 20, 2 );
add_action( 'load-edit.php', static function () {
    if ( get_current_screen()->id !== 'edit-product' ) {
        return;
    }
    add_action( 'admin_head-edit.php', static function () {
        echo '<style>@media (min-width: 1100px) {
            body.post-type-product table.wp-list-table .column-sku { width: 13em; }
            body.post-type-product table.wp-list-table .column-price { width: 7em; }
        }</style>';
    } );
    // The usual square thumbnail cuts off the upper and lower parts of a bottle.
    add_filter( 'woocommerce_product_get_image', static function ( $image, $product, $size ) {
        if ( $size !== 'thumbnail' || ! $product->get_image_id() ) {
            return $image;
        }
        return wp_get_attachment_image( $product->get_image_id(), 'medium', false, [
            'style' => 'width:40px;height:68px;max-height:none;object-fit:contain',
        ] );
    }, 10, 3 );
} );

// Test rates from dostawa.html in grosze. No parcel weight or dimensions in the catalogue yet.
const FREE_SHIPPING = 100000;
const DELIVERY = [
    'pickup' => [ 'label' => 'Odbiór osobisty', 'online' => 0,    'cod' => 0 ],
    'inpost' => [ 'label' => 'Kurier InPost',   'online' => 1300, 'cod' => 1500 ],
    'dhl'    => [ 'label' => 'Kurier DHL 18+',   'online' => 1500, 'cod' => 1800 ],
    'locker' => [ 'label' => 'Paczkomat InPost', 'online' => 1099, 'cod' => 1299 ],
];

// Use the very same eligibility and pricing rules when an order is submitted.
function catalog_offer( $wine ) {
    if ( ! $wine || ! $wine->is_type( 'simple' ) || $wine->get_status() !== 'publish' ) {
        return null;
    }
    $sku = $wine->get_sku();
    if ( ! $sku || $sku !== $wine->get_meta( '_cydrowin_seed_sku' )
        || $wine->get_catalog_visibility() === 'hidden' || get_post_field( 'post_password', $wine->get_id() ) !== '' ) {
        return null;
    }
    $price = $wine->get_price();
    $stock = $wine->managing_stock() ? max( 0, (int) $wine->get_stock_quantity() ) : null;
    if ( $wine->is_sold_individually() ) {
        $stock = min( $stock ?? 1, 1 );
    }
    return [
        'sku'       => $sku,
        'price'     => $price === '' ? null : (int) round( (float) $price * 100 ),
        'available' => $price !== '' && $wine->get_stock_status() === 'instock' && $stock !== 0,
        'stock'     => $stock,
        'vintage'   => (string) $wine->get_meta( '_cydrowin_vintage' ),
        'alcohol'   => (string) $wine->get_meta( '_cydrowin_alcohol' ),
        'volume'    => (string) $wine->get_meta( '_cydrowin_volume' ),
    ];
}

add_action( 'rest_api_init', static function () {
    register_rest_route( 'cydrowin/v1', '/products', [
        'methods'             => \WP_REST_Server::READABLE,
        'permission_callback' => '__return_true',
        'callback'            => static function () {
            if ( ! function_exists( 'wc_get_products' ) || get_woocommerce_currency() !== 'PLN' || wc_get_price_decimals() !== 2 ) {
                return new \WP_Error( 'catalog_unavailable', 'Sprawdź konfigurację WooCommerce.', [ 'status' => 503 ] );
            }
            $products = [];
            foreach ( wc_get_products( [ 'type' => 'simple', 'status' => 'publish', 'limit' => -1 ] ) as $wine ) {
                $offer = catalog_offer( $wine );
                if ( $offer ) {
                    $products[] = $offer;
                }
            }
            $data = [ 'currency' => 'PLN', 'products' => $products ];
            if ( local_orders_enabled() ) {
                $data['checkout'] = [ 'delivery' => DELIVERY, 'freeShipping' => FREE_SHIPPING ];
            }
            $response = new \WP_REST_Response( $data );
            $response->header( 'Cache-Control', 'no-store' );
            return $response;
        },
    ] );
} );
