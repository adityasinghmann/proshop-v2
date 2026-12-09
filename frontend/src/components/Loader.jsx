import { Spinner } from 'react-bootstrap';

const Loader = ({ size = 'lg', label = 'Loading…' }) => (
  <div
    className={`d-flex justify-content-center ${size === 'lg' ? 'py-5' : 'py-2'}`}
  >
    <Spinner
      animation='border'
      role='status'
      variant='primary'
      style={size === 'lg' ? { width: '3rem', height: '3rem' } : undefined}
      size={size === 'sm' ? 'sm' : undefined}
    >
      <span className='visually-hidden'>{label}</span>
    </Spinner>
  </div>
);

export default Loader;
