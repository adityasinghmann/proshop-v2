import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Row, Col, ListGroup, Form, Button } from 'react-bootstrap';
import { FaTrash, FaShoppingCart } from 'react-icons/fa';
import EmptyState from '../components/EmptyState';
import Meta from '../components/Meta';
import { addToCart, removeFromCart } from '../slices/cartSlice';
import { formatPrice } from '../utils/format';

const MAX_QTY = 10;

const CartScreen = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { cartItems, itemsPrice } = useSelector((state) => state.cart);
  const count = cartItems.reduce((acc, item) => acc + item.qty, 0);

  return (
    <>
      <Meta title='Cart' />
      <h1 className='h2 mb-4'>Your cart</h1>
      {cartItems.length === 0 ? (
        <EmptyState icon={<FaShoppingCart />} title='Your cart is empty'>
          <Link to='/'>Browse the catalogue</Link>
        </EmptyState>
      ) : (
        <Row className='gy-4'>
          <Col lg={8}>
            <ListGroup variant='flush'>
              {cartItems.map((item) => (
                <ListGroup.Item key={item._id} className='px-0'>
                  <Row className='align-items-center g-3'>
                    <Col xs={3} sm={2}>
                      <img
                        src={item.image}
                        alt=''
                        className='thumb w-100 h-auto'
                      />
                    </Col>
                    <Col xs={9} sm={5}>
                      <Link to={`/product/${item._id}`}>{item.name}</Link>
                      <div className='price fs-6'>
                        {formatPrice(item.price)}
                      </div>
                    </Col>
                    <Col xs={6} sm={3}>
                      <Form.Select
                        aria-label={`Quantity for ${item.name}`}
                        value={item.qty}
                        onChange={(e) =>
                          dispatch(
                            addToCart({ ...item, qty: Number(e.target.value) })
                          )
                        }
                      >
                        {[
                          ...Array(
                            Math.max(1, Math.min(item.countInStock, MAX_QTY))
                          ).keys(),
                        ].map((x) => (
                          <option key={x + 1} value={x + 1}>
                            {x + 1}
                          </option>
                        ))}
                      </Form.Select>
                    </Col>
                    <Col xs={6} sm={2} className='text-end'>
                      <Button
                        type='button'
                        variant='outline-danger'
                        size='sm'
                        aria-label={`Remove ${item.name}`}
                        onClick={() => dispatch(removeFromCart(item._id))}
                      >
                        <FaTrash aria-hidden='true' />
                      </Button>
                    </Col>
                  </Row>
                </ListGroup.Item>
              ))}
            </ListGroup>
          </Col>
          <Col lg={4}>
            <div className='panel'>
              <h2 className='h5'>Summary</h2>
              <div className='summary-row'>
                <span>Items ({count})</span>
                <span className='font-mono'>{formatPrice(itemsPrice)}</span>
              </div>
              <p className='small text-body-secondary'>
                Shipping and tax are calculated at checkout.
              </p>
              <div className='d-grid'>
                <Button
                  size='lg'
                  type='button'
                  onClick={() => navigate('/login?redirect=/shipping')}
                >
                  Checkout
                </Button>
              </div>
            </div>
          </Col>
        </Row>
      )}
    </>
  );
};

export default CartScreen;
