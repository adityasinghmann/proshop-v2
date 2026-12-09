import { Table, Button, Badge } from 'react-bootstrap';
import { FaTrash, FaEdit } from 'react-icons/fa';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import Message from '../../components/Message';
import Loader from '../../components/Loader';
import Meta from '../../components/Meta';
import {
  useDeleteUserMutation,
  useGetUsersQuery,
} from '../../slices/usersApiSlice';
import { errorMessage, formatDate, shortId } from '../../utils/format';

const UserListScreen = () => {
  const { data: users, refetch, isLoading, error } = useGetUsersQuery();
  const [deleteUser] = useDeleteUserMutation();
  const { userInfo } = useSelector((state) => state.auth);

  const deleteHandler = async (user) => {
    if (!window.confirm(`Delete ${user.email}?`)) return;
    try {
      await deleteUser(user._id).unwrap();
      toast.success('User deleted');
      refetch();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <Meta title='Users · Admin' />
      <h1 className='h3 mb-3'>Users</h1>
      {isLoading ? (
        <Loader />
      ) : error ? (
        <Message variant='danger'>{errorMessage(error)}</Message>
      ) : (
        <Table hover responsive className='table-sm'>
          <thead>
            <tr>
              <th>ID</th>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Joined</th>
              <th>
                <span className='visually-hidden'>Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user._id}>
                <td className='mono'>{shortId(user._id)}</td>
                <td>{user.name}</td>
                <td>
                  <a href={`mailto:${user.email}`}>{user.email}</a>
                </td>
                <td>
                  {user.isAdmin ? (
                    <Badge bg='primary'>admin</Badge>
                  ) : (
                    <Badge bg='secondary'>customer</Badge>
                  )}
                </td>
                <td className='mono'>{formatDate(user.createdAt)}</td>
                <td className='text-nowrap'>
                  <Button
                    as={Link}
                    to={`/admin/user/${user._id}/edit`}
                    variant='outline-light'
                    size='sm'
                    className='me-2'
                    aria-label={`Edit ${user.email}`}
                  >
                    <FaEdit aria-hidden='true' />
                  </Button>
                  {!user.isAdmin && user._id !== userInfo._id && (
                    <Button
                      variant='outline-danger'
                      size='sm'
                      onClick={() => deleteHandler(user)}
                      aria-label={`Delete ${user.email}`}
                    >
                      <FaTrash aria-hidden='true' />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
};

export default UserListScreen;
