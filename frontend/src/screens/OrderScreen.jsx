import { useCallback, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Row, Col, ListGroup, Button } from 'react-bootstrap';
import { PayPalButtons, usePayPalScriptReducer } from '@paypal/react-paypal-js';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import Message from '../components/Message';
import Loader from '../components/Loader';
import Meta from '../components/Meta';
import OrderStatusBadge, { statusLabel } from '../components/OrderStatusBadge';
import ReservationTimer from '../components/ReservationTimer';
import {
  useCancelOrderMutation,
  useCreatePayPalOrderMutation,
  useGetOrderDetailsQuery,
  useGetOrderEventsQuery,
  useGetPaypalClientIdQuery,
  usePayOrderMutation,
  useUpdateOrderStatusMutation,
} from '../slices/ordersApiSlice';
import {
  errorMessage,
  formatDate,
  formatPrice,
  shortId,
} from '../utils/format';

const ADMIN_ACTIONS = {
  shipped: ['Mark shipped', 'primary'],
  delivered: ['Mark delivered', 'success'],
  cancelled: ['Cancel order', 'outline-danger'],
  refunded: ['Refund', 'outline-danger'],
};

const dateTime = { dateStyle: 'medium', timeStyle: 'short' };

const OrderScreen = () => {
  const { id: orderId } = useParams();
  const { userInfo } = useSelector((state) => state.auth);
  const {
    data: order,
    refetch,
    isLoading,
    error,
  } = useGetOrderDetailsQuery(orderId);
  const { data: events } = useGetOrderEventsQuery(orderId);
  const [payOrder, { isLoading: paying }] = usePayOrderMutation();
  const [createPayPalOrder] = useCreatePayPalOrderMutation();
  const [cancelOrder, { isLoading: cancelling }] = useCancelOrderMutation();
  const [updateStatus, { isLoading: updating }] =
    useUpdateOrderStatusMutation();
  const [{ isPending, isRejected }, paypalDispatch] = usePayPalScriptReducer();

  const isOwner =
    order && userInfo && String(order.user?._id) === String(userInfo._id);
  const canPay =
    isOwner && order?.status === 'pending' && order.paymentMethod === 'PayPal';

  const { data: paypal, error: paypalConfigError } = useGetPaypalClientIdQuery(
    undefined,
    { skip: !canPay }
  );

  useEffect(() => {
    if (canPay && paypal?.clientId) {
      paypalDispatch({
        type: 'resetOptions',
        value: {
          clientId: paypal.clientId,
          currency: paypal.currency || 'USD',
        },
      });
      paypalDispatch({ type: 'setLoadingStatus', value: 'pending' });
    }
  }, [canPay, paypal, paypalDispatch]);

  const onExpire = useCallback(() => refetch(), [refetch]);

  // The server creates the PayPal order (amount from the DB) and captures it.
  const createOrder = async () =>
    (await createPayPalOrder(orderId).unwrap()).id;

  const onApprove = async (data) => {
    try {
      await payOrder({ orderId, paypalOrderId: data.orderID }).unwrap();
      toast.success('Payment received, thank you!');
    } catch (err) {
      toast.error(errorMessage(err, 'Payment failed'));
      refetch();
    }
  };

  const changeStatus = async (status) => {
    const reason =
      status === 'cancelled' || status === 'refunded'
        ? window.prompt(
            `Reason for ${status === 'cancelled' ? 'cancelling' : 'refunding'}?`
          )
        : undefined;
    if (reason === null) return;
    try {
      await updateStatus({
        orderId,
        status,
        reason: reason || undefined,
      }).unwrap();
      toast.success(`Order ${status}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const cancelHandler = async () => {
    if (!window.confirm('Cancel this order? Reserved items go back on sale.'))
      return;
    try {
      await cancelOrder(orderId).unwrap();
      toast.info('Order cancelled');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (isLoading) return <Loader />;
  if (error) return <Message variant='danger'>{errorMessage(error)}</Message>;

  const a = order.shippingAddress;
  const adminActions = userInfo?.isAdmin
    ? (order.nextStatuses ?? []).filter((s) => ADMIN_ACTIONS[s])
    : [];

  return (
    <>
      <Meta title={`Order ${shortId(order._id)}`} />
      <div className='d-flex flex-wrap align-items-center gap-3 mb-4'>
        <h1 className='h3 mb-0'>
          Order <span className='font-mono'>{shortId(order._id)}</span>
        </h1>
        <OrderStatusBadge
          status={order.status}
          paymentMethod={order.paymentMethod}
        />
        <span className='text-body-secondary small'>
          placed {formatDate(order.createdAt, dateTime)}
        </span>
      </div>

      <Row className='gy-4'>
        <Col lg={8}>
          <div className='panel mb-3'>
            <h2 className='h5'>Shipping</h2>
            <p className='mb-1'>
              {order.user?.name} ·{' '}
              <a href={`mailto:${order.user?.email}`}>{order.user?.email}</a>
            </p>
            <p className='mb-0'>
              {a.address}, {a.city} {a.postalCode}, {a.country}
            </p>
          </div>

          <div className='panel mb-3'>
            <h2 className='h5'>Items</h2>
            <ListGroup variant='flush'>
              {order.orderItems.map((item) => (
                <ListGroup.Item
                  key={item.product}
                  className='px-0 d-flex align-items-center gap-3'
                >
                  <img src={item.image} alt='' className='thumb' />
                  <Link to={`/product/${item.product}`} className='flex-grow-1'>
                    {item.name}
                  </Link>
                  <span className='font-mono small text-nowrap'>
                    {item.qty} × {formatPrice(item.price)} ={' '}
                    {formatPrice(item.qty * item.price)}
                  </span>
                </ListGroup.Item>
              ))}
            </ListGroup>
          </div>

          <div className='panel'>
            <h2 className='h5 mb-3'>Timeline</h2>
            {!events ? (
              <Loader size='sm' />
            ) : (
              <ol className='timeline'>
                {events.map((ev) => (
                  <li key={ev._id}>
                    <div className='fw-semibold'>
                      {statusLabel(ev.to, order.paymentMethod)}
                    </div>
                    <div className='small text-body-secondary'>
                      {formatDate(ev.createdAt, dateTime)} · by{' '}
                      {ev.actor?.label ?? ev.actor?.type}
                      {ev.reason && <> · {ev.reason}</>}
                      {ev.requestId && userInfo?.isAdmin && (
                        <span className='font-mono'>
                          {' '}
                          · req {ev.requestId.slice(0, 8)}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </Col>

        <Col lg={4}>
          <div className='panel'>
            <h2 className='h5'>Summary</h2>
            <div className='summary-row'>
              <span>Items</span>
              <span className='font-mono'>{formatPrice(order.itemsPrice)}</span>
            </div>
            <div className='summary-row'>
              <span>Shipping</span>
              <span className='font-mono'>
                {formatPrice(order.shippingPrice)}
              </span>
            </div>
            <div className='summary-row'>
              <span>Tax</span>
              <span className='font-mono'>{formatPrice(order.taxPrice)}</span>
            </div>
            <div className='summary-row total'>
              <span>Total</span>
              <span className='font-mono'>{formatPrice(order.totalPrice)}</span>
            </div>
            <p className='small text-body-secondary mt-2 mb-0'>
              {order.paymentMethod === 'PayPal' ? 'PayPal' : 'Cash on delivery'}
              {order.paidAt && (
                <> · paid {formatDate(order.paidAt, dateTime)}</>
              )}
            </p>

            {canPay && (
              <div className='mt-3'>
                {order.reservationExpiresAt && (
                  <Message variant='warning' className='small py-2'>
                    <ReservationTimer
                      expiresAt={order.reservationExpiresAt}
                      onExpire={onExpire}
                    />
                  </Message>
                )}
                {paypalConfigError || (paypal && !paypal.clientId) ? (
                  <Message variant='danger'>
                    PayPal isn&apos;t configured on this server.
                  </Message>
                ) : isRejected ? (
                  <Message variant='danger'>
                    Couldn&apos;t load PayPal. Check your connection or ad
                    blocker.
                  </Message>
                ) : isPending || !paypal ? (
                  <Loader size='sm' label='Loading PayPal…' />
                ) : (
                  <PayPalButtons
                    style={{ color: 'white', shape: 'rect', label: 'pay' }}
                    disabled={paying}
                    createOrder={createOrder}
                    onApprove={onApprove}
                    onError={(err) =>
                      toast.error(err?.message || 'PayPal error')
                    }
                  />
                )}
                {paying && <Loader size='sm' label='Confirming payment…' />}
              </div>
            )}

            {order.status === 'pending' &&
              order.paymentMethod === 'CashOnDelivery' && (
                <Message className='mt-3 mb-0 small'>
                  Pay in cash when your order arrives.
                </Message>
              )}
            {order.status === 'cancelled' && order.cancelReason && (
              <Message variant='secondary' className='mt-3 mb-0 small'>
                {order.cancelReason}
              </Message>
            )}

            {isOwner && order.status === 'pending' && (
              <div className='d-grid mt-3'>
                <Button
                  variant='outline-danger'
                  onClick={cancelHandler}
                  disabled={cancelling}
                >
                  Cancel order
                </Button>
              </div>
            )}

            {adminActions.length > 0 && (
              <div className='mt-4 pt-3 border-top'>
                <p className='eyebrow mb-2'>Admin</p>
                <div className='d-grid gap-2'>
                  {adminActions.map((s) => (
                    <Button
                      key={s}
                      variant={ADMIN_ACTIONS[s][1]}
                      disabled={updating}
                      onClick={() => changeStatus(s)}
                    >
                      {ADMIN_ACTIONS[s][0]}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Col>
      </Row>
    </>
  );
};

export default OrderScreen;
