import { Card, Badge } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import Rating from './Rating';
import { formatPrice } from '../utils/format';

const Product = ({ product }) => (
  <Card className='product-card'>
    <Card.Img
      variant='top'
      src={product.image}
      alt=''
      loading='lazy'
      width='400'
      height='300'
    />
    <Card.Body className='d-flex flex-column gap-2'>
      <div className='d-flex justify-content-between align-items-center'>
        <span className='eyebrow'>{product.category}</span>
        {product.countInStock === 0 ? (
          <Badge bg='secondary'>sold out</Badge>
        ) : product.countInStock <= 5 ? (
          <Badge bg='warning' text='dark'>
            {product.countInStock} left
          </Badge>
        ) : null}
      </div>
      <Link to={`/product/${product._id}`} className='product-title'>
        {product.name}
      </Link>
      <Rating value={product.rating} text={`${product.numReviews} reviews`} />
      <div className='price mt-auto'>{formatPrice(product.price)}</div>
    </Card.Body>
  </Card>
);

export default Product;
