import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Form, Button } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import FormContainer from '../components/FormContainer';
import Meta from '../components/Meta';
import { useLoginMutation } from '../slices/usersApiSlice';
import { setCredentials } from '../slices/authSlice';
import { errorMessage } from '../utils/format';
import { safeRedirect } from '../utils/redirect';

const LoginScreen = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [login, { isLoading }] = useLoginMutation();
  const { userInfo } = useSelector((state) => state.auth);
  const { search } = useLocation();
  const redirect = safeRedirect(new URLSearchParams(search).get('redirect'));

  useEffect(() => {
    if (userInfo) navigate(redirect);
  }, [navigate, redirect, userInfo]);

  const submitHandler = async (e) => {
    e.preventDefault();
    try {
      const res = await login({ email, password }).unwrap();
      dispatch(setCredentials({ ...res }));
      navigate(redirect);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <FormContainer>
      <Meta title='Sign in' />
      <h1 className='h3 mb-4'>Sign in</h1>
      <Form onSubmit={submitHandler}>
        <Form.Group className='mb-3' controlId='email'>
          <Form.Label>Email address</Form.Label>
          <Form.Control
            type='email'
            autoComplete='email'
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Form.Group>
        <Form.Group className='mb-3' controlId='password'>
          <Form.Label>Password</Form.Label>
          <Form.Control
            type='password'
            autoComplete='current-password'
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Form.Group>
        <div className='d-grid'>
          <Button disabled={isLoading} type='submit' size='lg'>
            {isLoading ? 'Signing in…' : 'Sign in'}
          </Button>
        </div>
      </Form>
      <p className='mt-3 mb-0 text-body-secondary'>
        New here?{' '}
        <Link to={`/register?redirect=${encodeURIComponent(redirect)}`}>
          Create an account
        </Link>
      </p>
    </FormContainer>
  );
};

export default LoginScreen;
