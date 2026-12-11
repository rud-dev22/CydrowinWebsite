<?php
// Set defaults once. Let the shop owner keep all subsequent changes.
if ( PHP_SAPI !== 'cli' || ! defined( 'WP_CLI' ) || ! WP_CLI ) {
    exit;
}
if ( wp_get_environment_type() !== 'local' || ! class_exists( 'WooCommerce' ) ) {
    WP_CLI::error( 'Wymagany jest lokalny WordPress z WooCommerce.' );
}
if ( ! get_option( 'cydrowin_catalog_initialized' ) ) {
    foreach ( [
        'WPLANG'                               => 'pl_PL',
        'timezone_string'                      => 'Europe/Warsaw',
        'blog_public'                          => '0',
        'woocommerce_default_country'          => 'PL',
        'woocommerce_currency'                 => 'PLN',
        'woocommerce_currency_pos'             => 'right_space',
        'woocommerce_price_decimal_sep'        => ',',
        'woocommerce_price_thousand_sep'       => ' ',
        'woocommerce_price_num_decimals'       => '2',
        'woocommerce_calc_taxes'               => 'no',
        'woocommerce_prices_include_tax'       => 'yes',
        'woocommerce_manage_stock'             => 'yes',
        'woocommerce_allow_tracking'           => 'no',
        'woocommerce_enable_marketplace_suggestions' => 'no',
        'woocommerce_onboarding_profile'       => [ 'skipped' => true ],
    ] as $option => $value ) {
        update_option( $option, $value );
    }
    delete_transient( '_wc_activation_redirect' );
    update_option( 'cydrowin_catalog_initialized', 1 );
}
WP_CLI::success( 'Katalog Cydrowin, waluta ' . get_woocommerce_currency() . '.' );
