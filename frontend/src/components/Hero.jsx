import { Row, Col, Button } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { useGetTopProductsQuery } from '../slices/productsApiSlice';
import { formatPrice } from '../utils/format';

const Hero = () => {
  const { data: top } = useGetTopProductsQuery();
  const featured = top?.[0];

  return (
    <section className='hero' aria-labelledby='hero-title'>
      <Row className='align-items-center gy-4'>
        <Col lg={6}>
          <p className='eyebrow mb-2'>
            Keyboards · switches · keycaps · desk gear
          </p>
          <h1 id='hero-title' className='display-title mb-3'>
            Tactile gear for people who{' '}
            <span className='accent'>type for a living.</span>
          </h1>
          <p className='lead text-body-secondary mb-4'>
            Hot-swap boards, hand-tuned switches and the small things that make
            eight hours at a keyboard feel good.
          </p>
          <div className='d-flex gap-2 flex-wrap'>
            <Button as='a' href='#catalogue' size='lg'>
              Shop the catalogue
            </Button>
            {featured && (
              <Button
                as={Link}
                to={`/product/${featured._id}`}
                size='lg'
                variant='outline-light'
              >
                Top rated: {featured.name.split(' ').slice(0, 2).join(' ')}
              </Button>
            )}
          </div>
        </Col>
        <Col lg={6}>
          {featured && (
            <Link
              to={`/product/${featured._id}`}
              className='d-block position-relative'
            >
              <img
                src={featured.image}
                alt={featured.name}
                className='product-hero-img'
                width='800'
                height='600'
              />
              <span className='position-absolute bottom-0 start-0 m-3 badge bg-dark border border-secondary'>
                {featured.name} · {formatPrice(featured.price)}
              </span>
            </Link>
          )}
        </Col>
      </Row>
    </section>
  );
};

export default Hero;
