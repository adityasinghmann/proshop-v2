import { Navbar, Nav, Container, NavDropdown, Badge } from 'react-bootstrap';
import { FaShoppingCart, FaUser } from 'react-icons/fa';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate, Link, NavLink } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useLogoutMutation } from '../slices/usersApiSlice';
import { logout } from '../slices/authSlice';
import { resetCart } from '../slices/cartSlice';
import SearchBox from './SearchBox';
import logo from '../assets/logo.svg';

const Header = () => {
  const { cartItems } = useSelector((state) => state.cart);
  const { userInfo } = useSelector((state) => state.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [logoutApiCall] = useLogoutMutation();
  const count = cartItems.reduce((a, c) => a + c.qty, 0);

  const logoutHandler = async () => {
    try {
      await logoutApiCall().unwrap();
    } catch {
      toast.warn('Signed out locally (server unreachable)');
    } finally {
      // reset cart so the next user doesn't inherit it
      dispatch(logout());
      dispatch(resetCart());
      navigate('/login');
    }
  };

  return (
    <header className='site-header'>
      <a href='#main' className='skip-link'>
        Skip to content
      </a>
      <Navbar variant='dark' expand='lg' collapseOnSelect className='py-2'>
        <Container>
          <Navbar.Brand as={Link} to='/' aria-label='Kartel home'>
            <img src={logo} alt='Kartel' width='150' height='28' />
          </Navbar.Brand>
          <Navbar.Toggle aria-controls='main-nav' />
          <Navbar.Collapse id='main-nav'>
            <Nav className='ms-auto align-items-lg-center'>
              <SearchBox />
              <Nav.Link as={NavLink} to='/cart'>
                <FaShoppingCart aria-hidden='true' /> Cart
                {count > 0 && (
                  <Badge
                    pill
                    bg='primary'
                    aria-label={`${count} items in cart`}
                  >
                    {count}
                  </Badge>
                )}
              </Nav.Link>
              {userInfo ? (
                <NavDropdown title={userInfo.name} id='user-menu' align='end'>
                  <NavDropdown.Item as={Link} to='/profile'>
                    Profile & orders
                  </NavDropdown.Item>
                  <NavDropdown.Divider />
                  <NavDropdown.Item onClick={logoutHandler}>
                    Sign out
                  </NavDropdown.Item>
                </NavDropdown>
              ) : (
                <Nav.Link as={NavLink} to='/login'>
                  <FaUser aria-hidden='true' /> Sign in
                </Nav.Link>
              )}
              {userInfo?.isAdmin && (
                <NavDropdown title='Admin' id='admin-menu' align='end'>
                  <NavDropdown.Item as={Link} to='/admin/analytics'>
                    Analytics
                  </NavDropdown.Item>
                  <NavDropdown.Item as={Link} to='/admin/orderlist'>
                    Orders
                  </NavDropdown.Item>
                  <NavDropdown.Item as={Link} to='/admin/productlist'>
                    Products
                  </NavDropdown.Item>
                  <NavDropdown.Item as={Link} to='/admin/userlist'>
                    Users
                  </NavDropdown.Item>
                </NavDropdown>
              )}
            </Nav>
          </Navbar.Collapse>
        </Container>
      </Navbar>
    </header>
  );
};

export default Header;
