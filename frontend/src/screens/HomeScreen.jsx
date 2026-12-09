import { Row, Col } from 'react-bootstrap';
import { Link, useParams } from 'react-router-dom';
import { FaSearch } from 'react-icons/fa';
import { useGetProductsQuery } from '../slices/productsApiSlice';
import Product from '../components/Product';
import Loader from '../components/Loader';
import Message from '../components/Message';
import Paginate from '../components/Paginate';
import Hero from '../components/Hero';
import Meta from '../components/Meta';
import EmptyState from '../components/EmptyState';
import { errorMessage } from '../utils/format';

const HomeScreen = () => {
  const { pageNumber, keyword } = useParams();
  const { data, isLoading, isFetching, error } = useGetProductsQuery({
    keyword,
    pageNumber,
  });

  return (
    <>
      <Meta title={keyword ? `Search: ${keyword}` : undefined} />
      {!keyword && !pageNumber && <Hero />}

      <section
        id='catalogue'
        aria-labelledby='catalogue-title'
        className='pt-3'
      >
        <div className='d-flex justify-content-between align-items-end mb-3 flex-wrap gap-2'>
          <div>
            <p className='eyebrow mb-1'>
              {keyword ? 'Search results' : 'Catalogue'}
            </p>
            <h2 id='catalogue-title' className='h3 mb-0'>
              {keyword ? <>“{keyword}”</> : 'Latest gear'}
            </h2>
          </div>
          {keyword && (
            <Link to='/' className='btn btn-outline-light btn-sm'>
              Clear search
            </Link>
          )}
        </div>

        {isLoading ? (
          <Loader />
        ) : error ? (
          <Message variant='danger'>{errorMessage(error)}</Message>
        ) : data.products.length === 0 ? (
          <EmptyState icon={<FaSearch />} title='Nothing matched'>
            Try “keyboard”, “switches” or “keycaps”.
          </EmptyState>
        ) : (
          <>
            <Row
              xs={1}
              sm={2}
              lg={3}
              xl={4}
              className='g-4'
              aria-busy={isFetching}
            >
              {data.products.map((product) => (
                <Col key={product._id}>
                  <Product product={product} />
                </Col>
              ))}
            </Row>
            <Paginate
              pages={data.pages}
              page={data.page}
              keyword={keyword || ''}
            />
          </>
        )}
      </section>
    </>
  );
};

export default HomeScreen;
