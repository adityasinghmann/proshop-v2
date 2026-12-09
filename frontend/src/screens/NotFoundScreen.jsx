import { Link } from 'react-router-dom';
import Meta from '../components/Meta';

const NotFoundScreen = () => (
  <div className='text-center py-5'>
    <Meta title='Not found' />
    <p className='eyebrow'>404</p>
    <h1 className='h2'>This key isn&apos;t mapped.</h1>
    <p className='text-body-secondary'>
      The page you were looking for doesn&apos;t exist.
    </p>
    <Link to='/' className='btn btn-primary'>
      Back to the shop
    </Link>
  </div>
);

export default NotFoundScreen;
