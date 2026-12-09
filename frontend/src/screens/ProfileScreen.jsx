import { useEffect, useState } from 'react';
import { Form, Button, Row, Col } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { FaReceipt } from 'react-icons/fa';
import { toast } from 'react-toastify';
import Message from '../components/Message';
import Loader from '../components/Loader';
import Meta from '../components/Meta';
import Paginate from '../components/Paginate';
import EmptyState from '../components/EmptyState';
import OrdersTable from '../components/OrdersTable';
import { useProfileMutation } from '../slices/usersApiSlice';
import { useGetMyOrdersQuery } from '../slices/ordersApiSlice';
import { setCredentials } from '../slices/authSlice';
import { errorMessage } from '../utils/format';
import { passwordProblems } from '../utils/redirect';

const ProfileScreen = () => {
  const { userInfo } = useSelector((state) => state.auth);
  const [name, setName] = useState(userInfo.name);
  const [email, setEmail] = useState(userInfo.email);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [page, setPage] = useState(1);
  const dispatch = useDispatch();
  const { data, isLoading, error } = useGetMyOrdersQuery({ page });
  const [updateProfile, { isLoading: saving }] = useProfileMutation();

  useEffect(() => {
    setName(userInfo.name);
    setEmail(userInfo.email);
  }, [userInfo.email, userInfo.name]);

  const submitHandler = async (e) => {
    e.preventDefault();
    if (password) {
      const problems = passwordProblems(password);
      if (problems.length)
        return toast.error(`Password needs ${problems.join(', ')}`);
      if (password !== confirmPassword)
        return toast.error('Passwords do not match');
    }
    try {
      const res = await updateProfile({
        name,
        email,
        ...(password && { password }),
      }).unwrap();
      dispatch(setCredentials({ ...res }));
      setPassword('');
      setConfirmPassword('');
      toast.success('Profile updated');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <Meta title='Your account' />
      <Row className='gy-4'>
        <Col lg={4}>
          <div className='panel'>
            <h1 className='h4 mb-3'>Your account</h1>
            <Form onSubmit={submitHandler}>
              <Form.Group className='mb-3' controlId='name'>
                <Form.Label>Name</Form.Label>
                <Form.Control
                  required
                  maxLength={80}
                  autoComplete='name'
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Form.Group>
              <Form.Group className='mb-3' controlId='email'>
                <Form.Label>Email address</Form.Label>
                <Form.Control
                  type='email'
                  required
                  autoComplete='email'
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Form.Group>
              <Form.Group className='mb-3' controlId='password'>
                <Form.Label>New password</Form.Label>
                <Form.Control
                  type='password'
                  autoComplete='new-password'
                  placeholder='Leave blank to keep'
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Form.Group>
              <Form.Group className='mb-3' controlId='confirmPassword'>
                <Form.Label>Confirm new password</Form.Label>
                <Form.Control
                  type='password'
                  autoComplete='new-password'
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </Form.Group>
              <div className='d-grid'>
                <Button type='submit' disabled={saving}>
                  {saving ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            </Form>
          </div>
        </Col>
        <Col lg={8}>
          <h2 className='h4 mb-3'>Your orders</h2>
          {isLoading ? (
            <Loader />
          ) : error ? (
            <Message variant='danger'>{errorMessage(error)}</Message>
          ) : data.orders.length === 0 ? (
            <EmptyState icon={<FaReceipt />} title='No orders yet'>
              <Link to='/'>Find your next keyboard</Link>
            </EmptyState>
          ) : (
            <>
              <OrdersTable orders={data.orders} />
              <Paginate
                pages={data.pages}
                page={data.page}
                onSelect={setPage}
              />
            </>
          )}
        </Col>
      </Row>
    </>
  );
};

export default ProfileScreen;
