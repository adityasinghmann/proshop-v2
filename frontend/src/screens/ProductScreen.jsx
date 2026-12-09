import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Row, Col, ListGroup, Button, Form, Badge } from 'react-bootstrap';
import { FaArrowLeft } from 'react-icons/fa';
import { toast } from 'react-toastify';
import {
  useGetProductDetailsQuery,
  useCreateReviewMutation,
} from '../slices/productsApiSlice';
import Rating from '../components/Rating';
import Loader from '../components/Loader';
import Message from '../components/Message';
import Meta from '../components/Meta';
import { addToCart } from '../slices/cartSlice';
import { errorMessage, formatDate, formatPrice } from '../utils/format';

const MAX_QTY = 10;

const ProductScreen = () => {
  const { id: productId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [qty, setQty] = useState(1);
  const [rating, setRating] = useState('');
  const [comment, setComment] = useState('');

  const {
    data: product,
    isLoading,
    error,
  } = useGetProductDetailsQuery(productId);
  const { userInfo } = useSelector((state) => state.auth);
  const [createReview, { isLoading: loadingReview }] =
    useCreateReviewMutation();

  const addToCartHandler = () => {
    dispatch(addToCart({ ...product, qty }));
    navigate('/cart');
  };

  const submitHandler = async (e) => {
    e.preventDefault();
    try {
      await createReview({
        productId,
        rating: Number(rating),
        comment,
      }).unwrap();
      setRating('');
      setComment('');
      toast.success('Thanks for the review!');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (isLoading) return <Loader />;
  if (error) return <Message variant='danger'>{errorMessage(error)}</Message>;

  const inStock = product.countInStock > 0;
  const maxQty = Math.min(product.countInStock, MAX_QTY);
  const alreadyReviewed = product.reviews.some((r) => r.user === userInfo?._id);

  return (
    <>
      <Meta
        title={product.name}
        description={product.description.slice(0, 160)}
        image={product.image}
      />
      <Link className='btn btn-link px-0 mb-3 text-body-secondary' to='/'>
        <FaArrowLeft aria-hidden='true' /> Back to catalogue
      </Link>
      <Row className='gy-4'>
        <Col lg={7}>
          <img
            src={product.image}
            alt={product.name}
            className='product-hero-img'
            width='800'
            height='600'
          />
        </Col>
        <Col lg={5}>
          <p className='eyebrow mb-1'>
            {product.brand} · {product.category}
          </p>
          <h1 className='h2'>{product.name}</h1>
          <Rating
            value={product.rating}
            text={`${product.numReviews} reviews`}
          />
          <p className='price fs-3 my-3'>{formatPrice(product.price)}</p>
          <p className='text-body-secondary'>{product.description}</p>

          <div className='panel mt-4'>
            <div className='d-flex justify-content-between align-items-center mb-3'>
              <span>Availability</span>
              {inStock ? (
                <Badge bg='success' text='dark'>
                  {product.countInStock <= 5
                    ? `Only ${product.countInStock} left`
                    : 'In stock'}
                </Badge>
              ) : (
                <Badge bg='secondary'>Sold out</Badge>
              )}
            </div>
            {inStock && (
              <Form.Group
                controlId='qty'
                className='d-flex justify-content-between align-items-center mb-3'
              >
                <Form.Label className='mb-0'>Quantity</Form.Label>
                <Form.Select
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                  style={{ maxWidth: 100 }}
                >
                  {[...Array(maxQty).keys()].map((x) => (
                    <option key={x + 1} value={x + 1}>
                      {x + 1}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            )}
            <div className='d-grid'>
              <Button
                size='lg'
                type='button'
                disabled={!inStock}
                onClick={addToCartHandler}
              >
                {inStock ? 'Add to cart' : 'Sold out'}
              </Button>
            </div>
          </div>
        </Col>
      </Row>

      <Row className='mt-5'>
        <Col lg={7}>
          <h2 className='h4 mb-3'>Reviews</h2>
          {product.reviews.length === 0 && <Message>No reviews yet.</Message>}
          <ListGroup variant='flush' className='mb-4'>
            {product.reviews.map((review) => (
              <ListGroup.Item key={review._id} className='px-0'>
                <div className='d-flex justify-content-between'>
                  <strong>{review.name}</strong>
                  <span className='small text-body-secondary'>
                    {formatDate(review.createdAt)}
                  </span>
                </div>
                <Rating value={review.rating} />
                <p className='mb-0 mt-1'>{review.comment}</p>
              </ListGroup.Item>
            ))}
          </ListGroup>

          <div className='panel'>
            <h3 className='h5'>Write a review</h3>
            {!userInfo ? (
              <Message className='mb-0'>
                Please{' '}
                <Link to={`/login?redirect=/product/${productId}`}>
                  sign in
                </Link>{' '}
                to write a review.
              </Message>
            ) : alreadyReviewed ? (
              <p className='mb-0 text-body-secondary'>
                You already reviewed this product.
              </p>
            ) : (
              <Form onSubmit={submitHandler}>
                <p className='small text-body-secondary'>
                  Reviews are open to customers who bought this item.
                </p>
                <Form.Group className='my-2' controlId='rating'>
                  <Form.Label>Rating</Form.Label>
                  <Form.Select
                    required
                    value={rating}
                    onChange={(e) => setRating(e.target.value)}
                  >
                    <option value=''>Select…</option>
                    <option value='1'>1 · Poor</option>
                    <option value='2'>2 · Fair</option>
                    <option value='3'>3 · Good</option>
                    <option value='4'>4 · Very good</option>
                    <option value='5'>5 · Excellent</option>
                  </Form.Select>
                </Form.Group>
                <Form.Group className='my-2' controlId='comment'>
                  <Form.Label>Comment</Form.Label>
                  <Form.Control
                    as='textarea'
                    rows={3}
                    required
                    maxLength={1000}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </Form.Group>
                <Button disabled={loadingReview} type='submit' className='mt-2'>
                  {loadingReview ? 'Submitting…' : 'Submit review'}
                </Button>
              </Form>
            )}
          </div>
        </Col>
      </Row>
    </>
  );
};

export default ProductScreen;
