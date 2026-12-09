import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Button, Row, Col, ListGroup } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import Message from '../components/Message';
import CheckoutSteps from '../components/CheckoutSteps';
import Meta from '../components/Meta';
import { useCreateOrderMutation } from '../slices/ordersApiSlice';
import { clearCartItems } from '../slices/cartSlice';
import { errorMessage, formatPrice } from '../utils/format';

const PlaceOrderScreen = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const cart = useSelector((state) => state.cart);
  const [createOrder, { isLoading, error }] = useCreateOrderMutation();

  useEffect(() => {
    if (!cart.shippingAddress.address) navigate('/shipping');
    else if (!cart.paymentMethod) navigate('/payment');
  }, [cart.paymentMethod, cart.shippingAddress.address, navigate]);

  const placeOrderHandler = async () => {
    try {
      // Only ids and quantities are sent; the server prices the order.
      const res = await createOrder({
        orderItems: cart.cartItems.map((i) => ({ _id: i._id, qty: i.qty })),
        shippingAddress: cart.shippingAddress,
        paymentMethod: cart.paymentMethod,
      }).unwrap();
      dispatch(clearCartItems());
      navigate(`/order/${res._id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const { shippingAddress: a } = cart;

  return (
    <>
      <Meta title='Review order' />
      <CheckoutSteps step1 step2 step3 step4 />
      <Row className='gy-4'>
        <Col lg={8}>
          <div className='panel mb-3'>
            <h2 className='h5'>Shipping to</h2>
            <p className='mb-0'>
              {a.address}, {a.city} {a.postalCode}, {a.country}
            </p>
          </div>
          <div className='panel mb-3'>
            <h2 className='h5'>Payment</h2>
            <p className='mb-0'>
              {cart.paymentMethod === 'PayPal'
                ? 'PayPal or card'
                : 'Cash on delivery'}
            </p>
          </div>
          <div className='panel'>
            <h2 className='h5'>Items</h2>
            {cart.cartItems.length === 0 ? (
              <Message>
                Your cart is empty. <Link to='/'>Go shopping</Link>
              </Message>
            ) : (
              <ListGroup variant='flush'>
                {cart.cartItems.map((item) => (
                  <ListGroup.Item
                    key={item._id}
                    className='px-0 d-flex align-items-center gap-3'
                  >
                    <img src={item.image} alt='' className='thumb' />
                    <Link to={`/product/${item._id}`} className='flex-grow-1'>
                      {item.name}
                    </Link>
                    <span className='font-mono small text-nowrap'>
                      {item.qty} × {formatPrice(item.price)}
                    </span>
                  </ListGroup.Item>
                ))}
              </ListGroup>
            )}
          </div>
        </Col>
        <Col lg={4}>
          <div className='panel'>
            <h2 className='h5'>Order summary</h2>
            <div className='summary-row'>
              <span>Items</span>
              <span className='font-mono'>{formatPrice(cart.itemsPrice)}</span>
            </div>
            <div className='summary-row'>
              <span>Shipping</span>
              <span className='font-mono'>
                {formatPrice(cart.shippingPrice)}
              </span>
            </div>
            <div className='summary-row'>
              <span>Tax (15%)</span>
              <span className='font-mono'>{formatPrice(cart.taxPrice)}</span>
            </div>
            <div className='summary-row total'>
              <span>Total</span>
              <span className='font-mono'>{formatPrice(cart.totalPrice)}</span>
            </div>
            {error && (
              <Message variant='danger' className='mt-3 mb-0'>
                {errorMessage(error)}
              </Message>
            )}
            <div className='d-grid mt-3'>
              <Button
                size='lg'
                type='button'
                disabled={cart.cartItems.length === 0 || isLoading}
                onClick={placeOrderHandler}
              >
                {isLoading ? 'Placing order…' : 'Place order'}
              </Button>
            </div>
            <p className='small text-body-secondary mt-2 mb-0'>
              Stock is reserved for your order while you pay.
            </p>
          </div>
        </Col>
      </Row>
    </>
  );
};

export default PlaceOrderScreen;
