<?php
/**
 * Plugin Name: Cydrowin – PayU Sandbox
 * Description: Testuje przekierowanie i odczyt stanu płatności bez przyjmowania pieniędzy.
 */
namespace Cydrowin;

defined( 'ABSPATH' ) || exit;
if ( wp_get_environment_type() !== 'local' || ! defined( __NAMESPACE__ . '\LOCAL_ORDERS' ) || ! LOCAL_ORDERS ) {
    return;
}

// These are the public PLN demo POS values published by PayU, never a merchant account.
// https://developers.payu.com/europe/pl/docs/testing/sandbox/
const SANDBOX_POS = '300746';
const SANDBOX_ORIGIN = 'https://secure.snd.payu.com';
const PAYMENT_META = '_cydrowin_payu_sandbox';
const PAYMENT_LABELS = [
    'NEW'                      => 'Oczekuje na płatność',
    'PENDING'                  => 'Przetwarzanie płatności',
    'WAITING_FOR_CONFIRMATION' => 'Oczekuje na odbiór płatności',
    'COMPLETED'                => 'Płatność testowa potwierdzona',
    'CANCELED'                 => 'Płatność testowa anulowana',
];

// The ticket stays in the shopper's tab. Neither the order key nor the ticket goes to PayU.
function payment_ticket( $order ) {
    $id = $order->get_id();
    return [
        'id'    => $id,
        'token' => hash_hmac( 'sha256', "payu:$id:" . $order->get_order_key(), wp_salt() ),
    ];
}

function sandbox_request( $path, $token = '', $payload = null ) {
    $args = [
        'method'      => $payload === null ? 'GET' : 'POST',
        'timeout'     => 10,
        'redirection' => 0, // A 302 creation response contains the payment URL in its JSON.
        'user-agent'  => 'Local shop sandbox test',
        'headers'     => [ 'Accept' => 'application/json' ],
    ];
    if ( $token !== '' ) {
        $args['headers']['Authorization'] = 'Bearer ' . $token;
        if ( $payload !== null ) {
            $args['headers']['Content-Type'] = 'application/json';
            $args['body'] = wp_json_encode( $payload );
        }
    } else {
        $args['body'] = $payload;
    }

    $response = wp_safe_remote_request( SANDBOX_ORIGIN . $path, $args );
    $code = wp_remote_retrieve_response_code( $response );
    $body = json_decode( wp_remote_retrieve_body( $response ), true );
    $expected = $path === '/api/v2_1/orders' ? [ 201, 302 ] : [ 200 ];
    if ( ! in_array( $code, $expected, true ) || ! is_array( $body ) ) {
        // Never log tokens, redirect links or the public POS's response body.
        $reason = is_wp_error( $response ) ? $response->get_error_code() : (string) $code;
        error_log( 'PayU sandbox: ' . $reason . ' ' . sanitize_key( $body['status']['statusCode'] ?? '' ) );
        throw new \RuntimeException( 'PayU unavailable' );
    }
    return $body;
}

function sandbox_token() {
    $auth = sandbox_request( '/pl/standard/user/oauth/authorize', '', [
        'grant_type'    => 'client_credentials',
        'client_id'     => SANDBOX_POS,
        'client_secret' => '2ee86a66e5d97e3fadc400c9f19b065d',
    ] );
    if ( empty( $auth['access_token'] ) || ! is_string( $auth['access_token'] ) ) {
        throw new \RuntimeException( 'Missing access token' );
    }
    return $auth['access_token'];
}

function start_sandbox_payment( $total ) {
    // The shared test POS must never receive the customer's details, SKU or store order number.
    $reference = wp_generate_uuid4();
    $result = sandbox_request( '/api/v2_1/orders', sandbox_token(), [
        'continueUrl'   => 'http://127.0.0.1:18780/zamowienie.html?payu=powrot',
        'customerIp'    => '127.0.0.1',
        'merchantPosId' => SANDBOX_POS,
        'description'   => 'Zamówienie testowe',
        'currencyCode'  => 'PLN',
        'totalAmount'   => (string) $total,
        'extOrderId'    => $reference,
        'products'      => [ [ 'name' => 'Test', 'unitPrice' => (string) $total, 'quantity' => '1' ] ],
    ] );
    $redirect = $result['redirectUri'] ?? '';
    $id = $result['orderId'] ?? '';
    if ( ( $result['status']['statusCode'] ?? '' ) !== 'SUCCESS'
        || ( $result['extOrderId'] ?? $reference ) !== $reference
        || ! preg_match( '/^[A-Za-z0-9_-]{1,100}$/D', $id )
        || ! preg_match( '~^https://(?:merch-prod|secure)\.snd\.payu\.com/pay/\?~D', $redirect ) ) {
        error_log( 'PayU sandbox: unexpected response ' . sanitize_key( $result['status']['statusCode'] ?? '' )
            . ' host=' . wp_parse_url( $redirect, PHP_URL_HOST ) . ' id_length=' . strlen( $id ) );
        throw new \RuntimeException( 'Invalid sandbox order' );
    }
    return [ 'id' => $id, 'reference' => $reference, 'redirect' => $redirect, 'status' => 'NEW', 'total' => $total ];
}

function sandbox_status( $result, $payment ) {
    $remote = $result['orders'][0] ?? [];
    if ( ( $result['status']['statusCode'] ?? '' ) !== 'SUCCESS'
        || count( $result['orders'] ?? [] ) !== 1
        || ( $remote['orderId'] ?? '' ) !== $payment['id']
        || ( $remote['extOrderId'] ?? '' ) !== $payment['reference']
        || (string) ( $remote['merchantPosId'] ?? '' ) !== SANDBOX_POS
        || ( $remote['currencyCode'] ?? '' ) !== 'PLN'
        || (string) ( $remote['totalAmount'] ?? '' ) !== (string) $payment['total']
        || ! isset( PAYMENT_LABELS[ $remote['status'] ?? '' ] ) ) {
        throw new \RuntimeException( 'Unverified sandbox status' );
    }
    return $remote['status'];
}

function handle_sandbox_payment( $request ) {
    return process_sandbox_payment( $request->get_json_params() );
}

function process_sandbox_payment( $data ) {
    global $wpdb;
    $id = $data['id'] ?? null;
    $action = $data['action'] ?? null;
    $denied = order_error( 'Nie można otworzyć tej płatności testowej.', 'payment_denied', 403 );
    if ( ! is_int( $id ) || $id < 1 || ! is_string( $data['token'] ?? null )
        || ! in_array( $action, [ 'start', 'status' ], true ) ) {
        return $denied;
    }
    $lock = 'cydrowin_payu_' . $id;
    if ( (int) $wpdb->get_var( $wpdb->prepare( 'SELECT GET_LOCK(%s, 2)', $lock ) ) !== 1 ) {
        return order_error( 'Płatność jest już sprawdzana. Spróbuj ponownie za chwilę.', 'payment_busy', 409 );
    }
    try {
        $order = wc_get_order( $id );
        if ( ! $order || $order->get_created_via() !== 'cydrowin-test' || ! $order->has_status( 'cw-test' )
            || $order->get_payment_method() !== 'cw_test_online' || $order->get_currency() !== 'PLN'
            || ! hash_equals( payment_ticket( $order )['token'], $data['token'] ) ) {
            return $denied;
        }
        $total = (int) round( (float) $order->get_total() * 100 );
        $payment = $order->get_meta( PAYMENT_META );
        $previous = $payment['status'] ?? null;
        if ( $total < 1 || ( $payment && $payment['total'] !== $total ) ) {
            return order_error( 'Kwota zamówienia uległa zmianie. Sprawdź ją w panelu.', 'payment_amount', 409 );
        }
        if ( $action === 'start' && ( ! $payment || $previous === 'CANCELED' ) ) {
            $payment = start_sandbox_payment( $total );
        } elseif ( $action === 'status' && $payment && ! in_array( $previous, [ 'COMPLETED', 'CANCELED' ], true ) ) {
            $result = sandbox_request( '/api/v2_1/orders/' . rawurlencode( $payment['id'] ), sandbox_token() );
            $payment['status'] = sandbox_status( $result, $payment );
        }
        $status = $payment['status'] ?? 'NOT_STARTED';
        if ( $payment && $status !== $previous ) {
            // Deliberately leave WC payment, fulfilment and stock untouched.
            $order->update_meta_data( PAYMENT_META, $payment );
            $order->save_meta_data();
            $order->add_order_note( 'PayU Sandbox · ' . PAYMENT_LABELS[ $status ] . ' (' . $status . ')' );
        }
        $response = [ 'status' => $status, 'total' => $total, 'number' => (string) $order->get_order_number() ];
        if ( $action === 'start' && in_array( $status, [ 'NEW', 'PENDING' ], true ) ) {
            $response['redirect'] = $payment['redirect'];
        }
        return new \WP_REST_Response( $response, 200, [ 'Cache-Control' => 'no-store' ] );
    } catch ( \Throwable $error ) {
        error_log( 'PayU sandbox: ' . get_class( $error ) . ' line ' . $error->getLine() );
        return order_error( 'Nie udało się potwierdzić stanu w PayU Sandbox. Zamówienie pozostaje zapisane.', 'payment_unavailable', 503 );
    } finally {
        $wpdb->get_var( $wpdb->prepare( 'SELECT RELEASE_LOCK(%s)', $lock ) );
    }
}

add_action( 'rest_api_init', static function () {
    register_rest_route( 'cydrowin/v1', '/payu', [
        'methods'             => \WP_REST_Server::CREATABLE,
        'permission_callback' => __NAMESPACE__ . '\local_checkout_request',
        'callback'            => __NAMESPACE__ . '\handle_sandbox_payment',
    ] );
} );

add_action( 'woocommerce_admin_order_data_after_order_details', static function ( $order ) {
    if ( $order->get_created_via() === 'cydrowin-test' && $order->get_payment_method() === 'cw_test_online' ) {
        $payment = $order->get_meta( PAYMENT_META );
        $label = PAYMENT_LABELS[ $payment['status'] ?? '' ] ?? 'Nie rozpoczęto płatności';
        echo '<p class="form-field form-field-wide"><strong>PayU Sandbox</strong><br>' . esc_html( $label ) . '</p>';
    }
} );

// Localhost has no public notifyUrl. Allow a shop manager to reconcile a closed tab.
add_filter( 'woocommerce_order_actions', static function ( $actions, $order ) {
    if ( $order && $order->has_status( 'cw-test' ) && $order->get_created_via() === 'cydrowin-test'
        && $order->get_payment_method() === 'cw_test_online' && $order->get_meta( PAYMENT_META ) ) {
        $actions['cw_check_payu'] = 'Sprawdź płatność w PayU Sandbox';
    }
    return $actions;
}, 10, 2 );

add_action( 'woocommerce_order_action_cw_check_payu', static function ( $order ) {
    // WooCommerce verifies the editor's nonce and order permissions before this hook.
    if ( ! current_user_can( 'edit_shop_order', $order->get_id() ) ) {
        return;
    }
    $result = process_sandbox_payment( payment_ticket( $order ) + [ 'action' => 'status' ] );
    if ( is_wp_error( $result ) ) {
        \WC_Admin_Meta_Boxes::add_error( $result->get_error_message() );
    }
} );
