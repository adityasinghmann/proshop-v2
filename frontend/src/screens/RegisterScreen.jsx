import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Form, Button } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import FormContainer from '../components/FormContainer';
import Meta from '../components/Meta';
import { useRegisterMutation } from '../slices/usersApiSlice';
import { setCredentials } from '../slices/authSlice';
import { errorMessage } from '../utils/format';
import { passwordProblems, safeRedirect } from '../utils/redirect';

const RegisterScreen = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [register, { isLoading }] = useRegisterMutation();
  const { userInfo } = useSelector((state) => state.auth);
  const { search } = useLocation();
  const redirect = safeRedirect(new URLSearchParams(search).get('redirect'));
  const problems = passwordProblems(password);

  useEffect(() => {
    if (userInfo) navigate(redirect);
  }, [navigate, redirect, userInfo]);

  const submitHandler = async (e) => {
    e.preventDefault();
    if (problems.length)
      return toast.error(`Password needs ${problems.join(', ')}`);
    if (password !== confirmPassword)
      return toast.error('Passwords do not match');
    try {
      const res = await register({ name, email, password }).unwrap();
      dispatch(setCredentials({ ...res }));
      navigate(redirect);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <FormContainer>
      <Meta title='Create account' />
      <h1 className='h3 mb-4'>Create your account</h1>
      <Form onSubmit={submitHandler} noValidate={false}>
        <Form.Group className='mb-3' controlId='name'>
          <Form.Label>Name</Form.Label>
          <Form.Control
            type='text'
            autoComplete='name'
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Form.Group>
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
            autoComplete='new-password'
            required
            minLength={8}
            maxLength={72}
            value={password}
            aria-describedby='password-help'
            isInvalid={password.length > 0 && problems.length > 0}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Form.Text
            id='password-help'
            className={problems.length && password ? 'text-warning' : ''}
          >
            8–72 characters with at least one letter and one number.
          </Form.Text>
        </Form.Group>
        <Form.Group className='mb-3' controlId='confirmPassword'>
          <Form.Label>Confirm password</Form.Label>
          <Form.Control
            type='password'
            autoComplete='new-password'
            required
            value={confirmPassword}
            isInvalid={
              confirmPassword.length > 0 && confirmPassword !== password
            }
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          <Form.Control.Feedback type='invalid'>
            Passwords do not match.
          </Form.Control.Feedback>
        </Form.Group>
        <div className='d-grid'>
          <Button disabled={isLoading} type='submit' size='lg'>
            {isLoading ? 'Creating account…' : 'Create account'}
          </Button>
        </div>
      </Form>
      <p className='mt-3 mb-0 text-body-secondary'>
        Already have an account?{' '}
        <Link to={`/login?redirect=${encodeURIComponent(redirect)}`}>
          Sign in
        </Link>
      </p>
    </FormContainer>
  );
};

export default RegisterScreen;
