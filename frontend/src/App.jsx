import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { Container } from 'react-bootstrap';
import { Outlet } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import Header from './components/Header';
import Footer from './components/Footer';
import { logout } from './slices/authSlice';

const App = () => {
  const dispatch = useDispatch();

  useEffect(() => {
    const expirationTime = Number(localStorage.getItem('expirationTime'));
    if (expirationTime && Date.now() > expirationTime) dispatch(logout());
  }, [dispatch]);

  return (
    <>
      <ToastContainer theme='dark' position='bottom-right' />
      <Header />
      <main id='main' className='py-4' tabIndex={-1}>
        <Container>
          <Outlet />
        </Container>
      </main>
      <Footer />
    </>
  );
};

export default App;
