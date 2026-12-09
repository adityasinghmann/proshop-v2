import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Form, Button } from 'react-bootstrap';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import Message from '../../components/Message';
import Loader from '../../components/Loader';
import FormContainer from '../../components/FormContainer';
import Meta from '../../components/Meta';
import {
  useGetUserDetailsQuery,
  useUpdateUserMutation,
} from '../../slices/usersApiSlice';
import { errorMessage } from '../../utils/format';

const UserEditScreen = () => {
  const { id: userId } = useParams();
  const navigate = useNavigate();
  const { userInfo } = useSelector((state) => state.auth);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const { data: user, isLoading, error } = useGetUserDetailsQuery(userId);
  const [updateUser, { isLoading: saving }] = useUpdateUserMutation();
  const isSelf = userInfo?._id === userId;

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
      setIsAdmin(user.isAdmin);
    }
  }, [user]);

  const submitHandler = async (e) => {
    e.preventDefault();
    try {
      await updateUser({ userId, name, email, isAdmin }).unwrap();
      toast.success('User updated');
      navigate('/admin/userlist');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <Meta title='Edit user · Admin' />
      <Link
        to='/admin/userlist'
        className='btn btn-link px-0 mb-3 text-body-secondary'
      >
        ← Back to users
      </Link>
      <FormContainer>
        <h1 className='h3 mb-4'>Edit user</h1>
        {isLoading ? (
          <Loader />
        ) : error ? (
          <Message variant='danger'>{errorMessage(error)}</Message>
        ) : (
          <Form onSubmit={submitHandler}>
            <Form.Group className='mb-3' controlId='name'>
              <Form.Label>Name</Form.Label>
              <Form.Control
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
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Form.Group>
            <Form.Group className='mb-4' controlId='isadmin'>
              <Form.Check
                type='switch'
                label='Administrator'
                checked={isAdmin}
                disabled={isSelf}
                onChange={(e) => setIsAdmin(e.target.checked)}
              />
              {isSelf && (
                <Form.Text>
                  You can&apos;t remove your own admin rights.
                </Form.Text>
              )}
            </Form.Group>
            <div className='d-grid'>
              <Button type='submit' size='lg' disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </Form>
        )}
      </FormContainer>
    </>
  );
};

export default UserEditScreen;
