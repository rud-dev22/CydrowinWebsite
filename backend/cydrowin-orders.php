<?php
/**
 * Plugin Name: Cydrowin – zamówienia testowe
 * Description: Zapisuje próby zamówienia z lokalnego sklepu bez uruchamiania bramek i wysyłki.
 */
namespace Cydrowin;

defined( 'ABSPATH' ) || exit;
if ( wp_get_environment_type() !== 'local' || ! defined( 'WP_HOME' ) || WP_HOME !== 'http://127.0.0.1:18780/zaplecze' ) {
    return;
}
const LOCAL_ORDERS = true;

add_filter( 'woocommerce_register_shop_order_post_statuses', static function ( $statuses ) {
    $label = 'Test lokalny <span class="count">(%s)</span>';
    $statuses['wc-cw-test'] = [
        'label'                     => 'Test lokalny',
        'label_count'               => _n_noop( $label, $label ),
        'public'                    => false,
        'exclude_from_search'       => false,
        'show_in_admin_all_list'    => true,
        'show_in_admin_status_list' => true,
    ];
    return $statuses;
} );
add_filter( 'wc_order_statuses', static function ( $statuses ) {
    $statuses['wc-cw-test'] = 'Test lokalny';
    return $statuses;
} );
add_filter( 'woocommerce_analytics_excluded_order_statuses', static function ( $statuses ) {
    $statuses[] = 'cw-test';
    return $statuses;
} );
// Even if someone later edits the order's status in the admin panel, don't reduce stock.
add_filter( 'woocommerce_can_reduce_order_stock', static function ( $allow, $order ) {
    return $allow && $order->get_created_via() !== 'cydrowin-test';
}, 10, 2 );

function order_error( $message, $code = 'invalid_order', $status = 400 ) {
    return new \WP_Error( $code, $message, [ 'status' => $status ] );
}

function test_order_customer( $customer, $delivery ) {
    $limits = [ 'firstName' => 40, 'lastName' => 60, 'email' => 100, 'phone' => 20 ];
    if ( $delivery === 'locker' ) {
        $limits['locker'] = 12;
    } elseif ( $delivery !== 'pickup' ) {
        $limits += [ 'address' => 100, 'postcode' => 6, 'city' => 60 ];
    }

    $fields = [];
    foreach ( $limits as $key => $limit ) {
        $value = $customer[ $key ] ?? null;
        if ( ! is_string( $value ) || trim( $value ) === '' || mb_strlen( $value ) > $limit
            || sanitize_text_field( $value ) !== trim( $value ) ) {
            return order_error( 'Sprawdź dane kontaktowe i pola wymagane dla wybranej dostawy.' );
        }
        $fields[ $key ] = trim( $value );
    }
    if ( ! is_email( $fields['email'] ) ) {
        return order_error( 'Podaj poprawny adres e-mail.' );
    }
    $phone = str_replace( [ ' ', '-' ], '', $fields['phone'] );
    if ( ! preg_match( '/^(?:\+48)?[0-9]{9}$/D', $phone ) ) {
        return order_error( 'Podaj polski numer telefonu złożony z 9 cyfr, opcjonalnie z prefiksem +48.' );
    }
    if ( isset( $fields['locker'] ) && ! preg_match( '/^[a-zA-Z0-9]{3,12}$/D', $fields['locker'] ) ) {
        return order_error( 'Kod Paczkomatu powinien zawierać od 3 do 12 liter lub cyfr.' );
    }
    if ( isset( $fields['postcode'] ) && ! preg_match( '/^[0-9]{2}-[0-9]{3}$/D', $fields['postcode'] ) ) {
        return order_error( 'Podaj kod pocztowy w formacie 00-000.' );
    }
    return $fields;
}

// Build the entire order in memory. Nothing is written until all checks pass.
function build_test_order( $data ) {
    $delivery = $data['delivery'] ?? null;
    $payment = $data['payment'] ?? null;
    if ( ! is_string( $delivery ) || ! in_array( $payment, [ 'online', 'cod' ], true )
        || ! isset( DELIVERY[ $delivery ][ $payment ] ) ) {
        return order_error( 'Wybierz sposób dostawy i płatności.' );
    }
    if ( ( $data['adult'] ?? null ) !== true || ( $data['terms'] ?? null ) !== true ) {
        return order_error( 'Potwierdź pełnoletność i akceptację regulaminu.' );
    }
    $customer = test_order_customer( $data['customer'] ?? [], $delivery );
    if ( is_wp_error( $customer ) ) {
        return $customer;
    }
    $items = $data['items'] ?? null;
    if ( ! is_array( $items ) || ! array_is_list( $items ) || ! $items || count( $items ) > 100 ) {
        return order_error( 'Sprawdź zawartość koszyka.' );
    }
    $order = new \WC_Order();
    $order->set_created_via( 'cydrowin-test' );
    $order->set_status( 'cw-test' );
    $order->set_currency( 'PLN' );
    $subtotal = 0;
    $seen = [];
    foreach ( $items as $line ) {
        $sku = $line['sku'] ?? null;
        $quantity = $line['quantity'] ?? null;
        if ( ! is_string( $sku ) || ! preg_match( '/^[a-z_]{1,100}$/D', $sku ) || isset( $seen[ $sku ] )
            || ! is_int( $quantity ) || $quantity < 1 || $quantity > 999 ) {
            return order_error( 'Sprawdź pozycje w koszyku i liczbę butelek.' );
        }
        $seen[ $sku ] = true;
        $id = wc_get_product_id_by_sku( $sku );
        $wine = $id ? wc_get_product( $id ) : false;
        $offer = $wine ? catalog_offer( $wine ) : null;
        if ( ! $offer || $offer['sku'] !== $sku || ! $offer['available']
            || $quantity > ( $offer['stock'] ?? 999 ) || ( $wine->is_sold_individually() && $quantity > 1 ) ) {
            return order_error( 'Zmieniono dostępność wina. Sprawdź liczbę butelek w koszyku.', 'stock_changed', 409 );
        }
        if ( ( $line['price'] ?? null ) !== $offer['price'] ) {
            return order_error( 'Cena wina uległa zmianie. Sprawdź nową kwotę zamówienia.', 'price_changed', 409 );
        }
        $amount = $offer['price'] * $quantity;
        $subtotal += $amount;
        $item = new \WC_Order_Item_Product();
        $item->set_product( $wine );
        $item->set_quantity( $quantity );
        $item->set_subtotal( $amount / 100 );
        $item->set_total( $amount / 100 );
        $order->add_item( $item );
    }
    $cost = $subtotal >= FREE_SHIPPING ? 0 : DELIVERY[ $delivery ][ $payment ];
    if ( ( $data['shippingCost'] ?? null ) !== $cost || ( $data['total'] ?? null ) !== $subtotal + $cost ) {
        return order_error( 'Kwota zamówienia uległa zmianie. Sprawdź podsumowanie.', 'price_changed', 409 );
    }

    $order->set_billing_first_name( $customer['firstName'] );
    $order->set_billing_last_name( $customer['lastName'] );
    $order->set_billing_email( $customer['email'] );
    $order->set_billing_phone( $customer['phone'] );
    $order->set_billing_country( 'PL' );
    $shipping = new \WC_Order_Item_Shipping();
    $shipping->set_method_id( 'cw_test_' . $delivery );
    $shipping->set_method_title( DELIVERY[ $delivery ]['label'] );
    $shipping->set_total( $cost / 100 );
    if ( $delivery !== 'pickup' ) {
        $order->set_shipping_country( 'PL' );
        $order->set_shipping_first_name( $customer['firstName'] );
        $order->set_shipping_last_name( $customer['lastName'] );
        $order->set_shipping_phone( $customer['phone'] );
        if ( $delivery === 'locker' ) {
            $code = strtoupper( $customer['locker'] );
            $order->set_shipping_address_1( 'Paczkomat ' . $code );
            $shipping->add_meta_data( 'Kod Paczkomatu', $code );
        } else {
            $order->set_shipping_address_1( $customer['address'] );
            $order->set_shipping_city( $customer['city'] );
            $order->set_shipping_postcode( $customer['postcode'] );
        }
    }
    $order->add_item( $shipping );
    $order->set_shipping_total( $cost / 100 );
    $order->set_total( ( $subtotal + $cost ) / 100 );
    $order->set_payment_method( 'cw_test_' . $payment );
    $order->set_payment_method_title( $payment === 'online' ? 'PayU Sandbox (test)' : 'Przy odbiorze (test)' );
    return $order;
}

function submit_test_order( $request ) {
    global $wpdb;
    $data = $request->get_json_params();
    if ( ! wp_is_uuid( $data['requestId'] ?? null, 4 ) ) {
        return order_error( 'Brakuje poprawnego identyfikatora zamówienia. Odśwież stronę.' );
    }
    $unavailable = order_error( 'Nie udało się potwierdzić zapisu zamówienia. Spróbuj ponownie.', 'orders_unavailable', 503 );
    if ( ! class_exists( 'WC_Order' ) || get_woocommerce_currency() !== 'PLN' || wc_get_price_decimals() !== 2 ) {
        return $unavailable;
    }
    // WC indexes order keys and limits them to 22 characters. Never use a public UUID as the key.
    $key = substr( hash_hmac( 'sha256', $data['requestId'], wp_salt() ), 0, 22 );
    $hash = hash( 'sha256', wp_json_encode( $data, JSON_PRESERVE_ZERO_FRACTION ) );
    $lock = 'cydrowin_' . $key;
    if ( (int) $wpdb->get_var( $wpdb->prepare( 'SELECT GET_LOCK(%s, 5)', $lock ) ) !== 1 ) {
        return $unavailable;
    }
    try {
        $id = wc_get_order_id_by_order_key( $key );
        if ( $id ) {
            $order = wc_get_order( $id );
            if ( ! $order || $order->get_meta( '_cydrowin_request_hash' ) !== $hash ) {
                return order_error( 'Ten identyfikator przypisano już do innego zamówienia.', 'request_conflict', 409 );
            }
        } else {
            $order = build_test_order( $data );
            if ( is_wp_error( $order ) ) {
                return $order;
            }
            $order->set_order_key( $key );
            $order->update_meta_data( '_cydrowin_request_hash', $hash );
            wc_transaction_query( 'start' );
            if ( ! $order->save() || $order->get_last_save_error() ) {
                wc_transaction_query( 'rollback' );
                return $unavailable;
            }
            wc_transaction_query( 'commit' );
        }
        $receipt = [
            'number' => (string) $order->get_order_number(),
            'total'  => (int) round( (float) $order->get_total() * 100 ),
        ];
        if ( $order->get_payment_method() === 'cw_test_online' && function_exists( __NAMESPACE__ . '\\payment_ticket' ) ) {
            $receipt['payment'] = payment_ticket( $order );
        }
        return new \WP_REST_Response( $receipt, 200, [ 'Cache-Control' => 'no-store' ] );
    } catch ( \Throwable $error ) {
        wc_transaction_query( 'rollback' );
        return $unavailable;
    } finally {
        $wpdb->get_var( $wpdb->prepare( 'SELECT RELEASE_LOCK(%s)', $lock ) );
    }
}

function local_checkout_request( $request ) {
    return ( $_SERVER['HTTP_HOST'] ?? '' ) === '127.0.0.1:18780'
        && ( $_SERVER['REQUEST_METHOD'] ?? '' ) === 'POST'
        && $request->get_header( 'origin' ) === 'http://127.0.0.1:18780'
        && $request->is_json_content_type();
}

add_action( 'rest_api_init', static function () {
    register_rest_route( 'cydrowin/v1', '/orders', [
        'methods'             => \WP_REST_Server::CREATABLE,
        'permission_callback' => __NAMESPACE__ . '\\local_checkout_request',
        'callback' => __NAMESPACE__ . '\\submit_test_order',
    ] );
} );
