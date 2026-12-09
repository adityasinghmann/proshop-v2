import { Table, Button } from 'react-bootstrap';
import { FaEdit, FaPlus, FaTrash } from 'react-icons/fa';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import Message from '../../components/Message';
import Loader from '../../components/Loader';
import Paginate from '../../components/Paginate';
import Meta from '../../components/Meta';
import {
  useGetProductsQuery,
  useDeleteProductMutation,
  useCreateProductMutation,
} from '../../slices/productsApiSlice';
import { errorMessage, formatPrice, shortId } from '../../utils/format';

const ProductListScreen = () => {
  const { pageNumber } = useParams();
  const navigate = useNavigate();
  const { data, isLoading, error, refetch } = useGetProductsQuery({
    pageNumber,
  });
  const [deleteProduct, { isLoading: deleting }] = useDeleteProductMutation();
  const [createProduct, { isLoading: creating }] = useCreateProductMutation();

  const deleteHandler = async (product) => {
    if (!window.confirm(`Delete "${product.name}"? This cannot be undone.`))
      return;
    try {
      await deleteProduct(product._id).unwrap();
      toast.success('Product deleted');
      refetch();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const createHandler = async () => {
    try {
      const created = await createProduct().unwrap();
      navigate(`/admin/product/${created._id}/edit`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <Meta title='Products · Admin' />
      <div className='d-flex justify-content-between align-items-center mb-3'>
        <h1 className='h3 mb-0'>Products</h1>
        <Button onClick={createHandler} disabled={creating}>
          <FaPlus aria-hidden='true' /> New product
        </Button>
      </div>
      {(deleting || creating) && <Loader size='sm' />}
      {isLoading ? (
        <Loader />
      ) : error ? (
        <Message variant='danger'>{errorMessage(error)}</Message>
      ) : (
        <>
          <Table hover responsive className='table-sm'>
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Category</th>
                <th>Brand</th>
                <th>
                  <span className='visually-hidden'>Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.products.map((product) => (
                <tr key={product._id}>
                  <td className='mono'>{shortId(product._id)}</td>
                  <td>{product.name}</td>
                  <td className='mono'>{formatPrice(product.price)}</td>
                  <td
                    className={`mono ${product.countInStock === 0 ? 'text-danger' : ''}`}
                  >
                    {product.countInStock}
                  </td>
                  <td>{product.category}</td>
                  <td>{product.brand}</td>
                  <td className='text-nowrap'>
                    <Button
                      as={Link}
                      to={`/admin/product/${product._id}/edit`}
                      variant='outline-light'
                      size='sm'
                      className='me-2'
                      aria-label={`Edit ${product.name}`}
                    >
                      <FaEdit aria-hidden='true' />
                    </Button>
                    <Button
                      variant='outline-danger'
                      size='sm'
                      onClick={() => deleteHandler(product)}
                      aria-label={`Delete ${product.name}`}
                    >
                      <FaTrash aria-hidden='true' />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Paginate pages={data.pages} page={data.page} isAdmin />
        </>
      )}
    </>
  );
};

export default ProductListScreen;
