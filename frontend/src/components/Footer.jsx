import { Container, Row, Col } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { FaGithub } from 'react-icons/fa';

const Footer = () => (
  <footer className='site-footer mt-5'>
    <Container className='py-4'>
      <Row className='gy-3 align-items-center'>
        <Col md={6}>
          <div className='text-white fw-semibold'>Kartel</div>
          <div>Tactile gear for people who type for a living.</div>
        </Col>
        <Col md={6} className='text-md-end'>
          <nav aria-label='Footer'>
            <Link to='/search/keyboard' className='me-3'>
              Keyboards
            </Link>
            <Link to='/search/switches' className='me-3'>
              Switches
            </Link>
            <a
              href='https://github.com/adityasinghmann'
              target='_blank'
              rel='noreferrer'
            >
              <FaGithub aria-hidden='true' /> Built by Aditya
            </a>
          </nav>
          <div className='small mt-1'>
            &copy; {new Date().getFullYear()} Kartel · Demo store, no real
            orders are shipped.
          </div>
        </Col>
      </Row>
    </Container>
  </footer>
);

export default Footer;
